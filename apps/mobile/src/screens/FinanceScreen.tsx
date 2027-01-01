import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TextInput, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { ArrowUpRight, ArrowDownLeft, Users, HandCoins, Camera, Plus, Landmark, Receipt, Wallet, FileText, PlayCircle, Banknote } from 'lucide-react-native';
import { theme, TAB_BAR_HEIGHT, UI_KIEU } from '../theme';
import { Button, Card, Chip, FigureTile, ListRow, LivePulse, ScreenHeader, Sheet, StateView, Skeleton, errorStatus } from '../components/ui';
import { getCash, type CashOnHand } from '../api/cash';
import { cashMoveWords, type CashMoveKind } from '../accounting/cashMove';
import { cashSourceText, OPENING_ACCOUNTANT_HINT, OPENING_TITLE } from '../accounting/cashOpening';
import CashOpeningForm from '../components/CashOpeningForm';
import HubPart from '../components/HubPart';
import { HUB_PARTS } from '../accounting/hub';
import { hubBankSummary, type BankFeed } from '../accounting/bankFeed';
import { getBankFeed } from '../api/bankFeed';
import type { TintName } from '../theme/designTokens';
import type { BloomHue } from '../theme/bloom';
import { hapticFeedback } from '../utils/haptics';
import { formatVnTime } from '../components/DatePickerModal';
import {
  Adjustment, canDecide, cashTotals, CashRow, decideAdjustment, getAccountingTasks, getCashBalance, getMissingDocuments, getMonthSummary, getPendingAdjustments,
  hubKey, MissingDoc, monthKey, OpenFigures, rejectError, seesBalance, signedVnd, TaskGroup, vnd,
} from '../api/finance';
import { forget, peek, share } from '../api/cacheFirst';
import { dayLabel } from '../api/salaryAdvance';
import { getInboxFiles, groupDigits, InboxFile, loadUnsent, QUICK_TEXT, Unsent } from '../api/accountingEntry';
import QuickLineCard from '../components/QuickLineCard';
import { DESK_ONLY, taskAction } from '../accounting/taskActions';
import { MOI, Page, Board, Band, Block, Fig, Head, Key, Keys, Note, Parts, tx, look } from '../components/desk/desk';

const c = theme.colors;
// Kiểu D · Vòng Ngọc (B270-3): each of the four parts is a flat block in its tint (components/HubPart). What lies inside a
// block is a cell on the ground colour (`cell`), and the rows of a cell are cut by a 3 px strip of the block's colour (`cut`).
const KIEU_D = UI_KIEU === 'd';
const cell = KIEU_D ? { backgroundColor: c.canvas, borderColor: c.canvas } : undefined;
const cut = (bg: string) => (KIEU_D ? { borderTopColor: bg } : undefined);
type Me = { id: string | null; role: string | null };
type HubKey = 'tasks' | 'bank' | 'cash' | 'advance' | 'papers';
type Load<T> = { ok: true; value: T } | { ok: false; error: unknown } | null;
const settle = <T,>(p: Promise<T>): Promise<Load<T>> => p.then(value => ({ ok: true as const, value }), error => ({ ok: false as const, error }));

/** One payroll adjustment: who, which period, before → after, reason; Duyệt / Từ chối (with a reason) for SUPER_ADMIN. */
export function AdjustmentCard({ a, me, onDone }: { a: Adjustment; me: Me; onDone: (id: string, msg: string) => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mayDecide = canDecide(a, me);
  const who = `${a.employeeName || 'Nhân viên'}${a.periodName ? ` · ${a.periodName}` : ''}`;
  const act = async (decision: 'approve' | 'reject') => {
    setError(null);
    if (decision === 'reject') {
      if (!rejecting) { setRejecting(true); return; }
      const e = rejectError(note); if (e) { setError(e); return; }
    }
    setBusy(decision);
    try {
      await decideAdjustment(a.id, decision, decision === 'reject' ? note.trim() : undefined);
      hapticFeedback.success();
      onDone(a.id, decision === 'approve' ? `Đã duyệt điều chỉnh của ${a.employeeName || 'nhân viên'}.` : `Đã từ chối điều chỉnh của ${a.employeeName || 'nhân viên'}.`);
    } catch (e: any) {
      setError(e?.response?.data?.error || (errorStatus(e) ? `Máy chủ trả ${errorStatus(e)}.` : 'Không có mạng, thử lại.'));
    } finally { setBusy(null); }
  };
  // Hướng mới (components/desk): one ruled block, the two decisions as two keys of the same size
  if (MOI) return (
    <Block>
      <View style={s.rowBetween}>
        <Text style={[tx.strong, { flex: 1 }]}>{who}</Text>
        <Text style={[tx.amount, { color: a.deltaNetSalary >= 0 ? look.good : look.bad }]}>{signedVnd(a.deltaNetSalary)}</Text>
      </View>
      <Text style={tx.mute}>Thực nhận {vnd(a.originalNetSalary, false)} → {vnd(a.proposedNetSalary, false)} · {a.requesterName || 'kế toán'} lập lúc {formatVnTime(a.createdAt)}</Text>
      <Text style={tx.body}>"{a.reason}"</Text>
      {rejecting ? (
        <TextInput style={[tx.input, tx.area]} value={note} onChangeText={setNote} multiline maxLength={500} placeholder="Lý do từ chối (ít nhất 5 ký tự)" placeholderTextColor={look.mute} accessibilityLabel="Lý do từ chối" />
      ) : null}
      {error ? <Text style={tx.bad} accessibilityRole="alert">{error}</Text> : null}
      {mayDecide ? (
        <Keys>
          <Key label={rejecting ? 'Gửi từ chối' : 'Từ chối'} onPress={() => act('reject')} loading={busy === 'reject'} disabled={!!busy} a11y={`${rejecting ? 'Gửi từ chối' : 'Từ chối'} điều chỉnh của ${a.employeeName || 'nhân viên'}`} />
          <Key tone="main" label="Duyệt" onPress={() => act('approve')} loading={busy === 'approve'} disabled={!!busy} a11y={`Duyệt điều chỉnh của ${a.employeeName || 'nhân viên'}`} />
        </Keys>
      ) : <Text style={tx.mute}>{me.role === 'SUPER_ADMIN' ? 'Bạn lập yêu cầu này nên không tự duyệt được.' : 'Chờ chủ công ty duyệt.'}</Text>}
    </Block>
  );
  return (
    <Card style={s.gap} accessibilityLabel={`Điều chỉnh lương ${who}, ${signedVnd(a.deltaNetSalary)} đồng`}>
      <View style={s.rowBetween}>
        <Text style={[s.strong, { flex: 1 }]}>{who}</Text>
        <Text style={[s.money, { color: a.deltaNetSalary >= 0 ? c.successText : c.dangerText }]}>{signedVnd(a.deltaNetSalary)}</Text>
      </View>
      <Text style={s.hint}>Thực nhận {vnd(a.originalNetSalary, false)} → {vnd(a.proposedNetSalary, false)} · {a.requesterName || 'kế toán'} lập lúc {formatVnTime(a.createdAt)}</Text>
      <Text style={s.body}>"{a.reason}"</Text>
      {rejecting ? (
        <TextInput style={s.input} value={note} onChangeText={setNote} multiline maxLength={500} placeholder="Lý do từ chối (ít nhất 5 ký tự)" placeholderTextColor={c.inkSubtle} accessibilityLabel="Lý do từ chối" />
      ) : null}
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      {mayDecide ? (
        <View style={s.actions}>
          <Button title={rejecting ? 'Gửi từ chối' : 'Từ chối'} variant="outline" style={{ flex: 1 }} onPress={() => act('reject')} loading={busy === 'reject'} disabled={!!busy} accessibilityLabel={`${rejecting ? 'Gửi từ chối' : 'Từ chối'} điều chỉnh của ${a.employeeName || 'nhân viên'}`} />
          <Button title="Duyệt" style={{ flex: 1 }} onPress={() => act('approve')} loading={busy === 'approve'} disabled={!!busy} accessibilityLabel={`Duyệt điều chỉnh của ${a.employeeName || 'nhân viên'}`} />
        </View>
      ) : <Text style={s.hint}>{me.role === 'SUPER_ADMIN' ? 'Bạn lập yêu cầu này nên không tự duyệt được.' : 'Chờ chủ công ty duyệt.'}</Text>}
    </Card>
  );
}

// hướng H draws the same meaning in its own hues (he-thong.md §5): money in mint, money out coral, owed to us sky, we owe sun
const FIG_HUE: Partial<Record<TintName, BloomHue>> = { green: 'mint', slate: 'coral', blue: 'sky', amber: 'sun' };
/** The month in figures, 2 × 2, as the web's tinted tiles (owner 06/11/2026, option 3): the same tint and icon as the web
 *  for the same meaning (Kế toán › Việc của tôi), except money out, which is slate in the app instead of the web's orange.
 *  Each figure rolls once to its value. */
export function MonthTiles({ cash, open }: { cash: CashRow[]; open: OpenFigures | null }) {
  const t = cashTotals(cash);
  const overdue = open?.overdue ? `${open.overdue} quá hạn` : null;
  const tiles: [string, number, TintName, typeof Receipt, string | null][] = [
    ['Thu tháng này', t.in, 'green', ArrowDownLeft, null],
    ['Chi tháng này', t.out, 'slate', ArrowUpRight, null],
    ['Còn phải thu', Number(open?.receivable ?? 0) || 0, 'blue', HandCoins, null],
    ['Còn phải trả', Number(open?.payable ?? 0) || 0, 'amber', Receipt, overdue],
  ];
  if (MOI) return <>{tiles.map(([k, v, tint, , alert]) => <Fig key={k} label={k} value={vnd(v)} good={k === 'Thu tháng này'} note={alert} hue={FIG_HUE[tint]} />)}</>;
  return (
    <View style={s.tiles}>
      {[tiles.slice(0, 2), tiles.slice(2)].map((row, r) => (
        <View key={r} style={s.tileRow}>
          {row.map(([k, v, tint, Icon, alert]) => (
            <FigureTile key={k} label={k} value={Math.round(v)} format={n => vnd(n, false)} tint={tint} icon={Icon} note={alert ?? undefined} noteTone="warn"
              accessibilityLabel={`${k}${alert ? ` · ${alert}` : ''}: ${vnd(v, false)} đồng`} style={s.tileCell} />
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * Việc cần làm (B116 GĐ1): the same list as the web's Việc của tôi, one button per job (taskAction picks the screen and the
 * words). A job the phone has no screen for says it is done on the computer.
 */
export function TaskGroups({ groups, onGo }: { groups: TaskGroup[]; onGo?: (route: string, params?: object) => void }) {
  // Hướng mới (components/desk): a job is a band with its one key; a long label takes the full width under the words
  if (MOI) {
    if (!groups.length) return <Block><Text style={tx.good}>Không có việc kế toán nào đang chờ.</Text></Block>;
    return (
      <>
        {groups.map(g => {
          const desk = g.items.some(it => !taskAction(g.id, it));
          return (
            <View key={g.id} accessibilityLabel={`${g.title}: ${g.total} việc`}>
              <Head right={String(g.total)}>{g.title}</Head>
              {g.items.map(it => {
                const a = taskAction(g.id, it);
                const money = it.amount ? `${vnd(it.amount, false)} đ` : '';
                const wide = !!a && a.label.length > 10, press = a ? () => onGo?.(a.route, a.params) : undefined, say = a ? `${a.label}: ${it.title}${money ? `, ${money}` : ''}` : undefined;
                return (
                  <Band key={it.id} title={it.title} sub={[money, it.party].filter(Boolean).join(' · ') || null} keyLabel={a && !wide ? a.label : null} onKey={press} keyA11y={say}>
                    {a && wide ? <Key label={a.label} onPress={press} a11y={say} /> : null}
                  </Band>
                );
              })}
              {g.total > g.items.length ? <Block><Text style={tx.mute}>Còn {g.total - g.items.length} việc cùng loại.</Text></Block> : null}
              {desk ? <Block><Text style={tx.mute}>{DESK_ONLY}</Text></Block> : null}
            </View>
          );
        })}
      </>
    );
  }
  if (!groups.length) return <Card><Text style={[s.jobTitle, { color: c.successText }]}>Không có việc kế toán nào đang chờ.</Text></Card>;
  return (
    <View style={s.gap}>
      {groups.map(g => {
        const desk = g.items.some(it => !taskAction(g.id, it));
        return (
          <Card key={g.id} padding="xs">
            <View style={s.task} accessible accessibilityRole="header" accessibilityLabel={`${g.title}: ${g.total} việc`}>
              <View style={s.count}><Text style={s.countText}>{g.total}</Text></View>
              <Text style={[s.jobTitle, { flex: 1 }]}>{g.title}</Text>
            </View>
            {g.items.map(it => {
              const a = taskAction(g.id, it);
              const money = it.amount ? `${vnd(it.amount, false)} đ` : '';
              return (
                <View key={it.id} style={[s.job, s.taskLine]}>
                  <Text style={s.jobTitle} numberOfLines={2}>{it.title}</Text>
                  {money || it.party ? <Text style={s.jobText} numberOfLines={1}>{[money, it.party].filter(Boolean).join(' · ')}</Text> : null}
                  {a ? <Button title={a.label} size="lg" variant="secondary" style={{ alignSelf: 'flex-start' }} onPress={() => onGo?.(a.route, a.params)}
                    accessibilityLabel={`${a.label}: ${it.title}${money ? `, ${money}` : ''}`} /> : null}
                </View>
              );
            })}
            {g.total > g.items.length ? <Text style={[s.jobText, s.jobMore]}>Còn {g.total - g.items.length} việc cùng loại.</Text> : null}
            {desk ? <Text style={[s.jobText, s.jobMore]}>{DESK_ONLY}</Text> : null}
          </Card>
        );
      })}
    </View>
  );
}

/** The everyday jobs (Giai đoạn 3), behind the one "Ghi khoản" button. Each opens a one-screen form that writes through the same API as the web. */
export const QUICK_ACTIONS = [
  { key: 'expense', title: 'Ghi khoản chi', hint: 'Tiền ra: mua hàng, trả chi phí', route: 'QuickEntry', params: { kind: 'EXPENSE' }, Icon: ArrowUpRight },
  { key: 'income', title: 'Ghi khoản thu', hint: 'Tiền vào: khách trả, thu khác', route: 'QuickEntry', params: { kind: 'INCOME' }, Icon: ArrowDownLeft },
  { key: 'advance-pay', title: 'Ứng lương', hint: 'Nhập tiền cạnh tên người cần ứng', route: 'AdvancePay', params: undefined, Icon: Users },
  { key: 'work-advance', title: 'Ứng tiền công việc', hint: 'Đưa tiền đi mua hàng, đi làm việc', route: 'QuickEntry', params: { kind: 'ADVANCE' }, Icon: HandCoins },
  { key: 'receipt', title: 'Chụp chứng từ', hint: 'Chụp hóa đơn rồi gắn vào hồ sơ', route: 'Documents', params: undefined, Icon: Camera },
] as const;

/** The rows of the "Ghi khoản" sheet: one row per job, 56 px or taller, a hairline between rows. */
export function QuickActions({ onGo }: { onGo: (route: string, params?: object) => void }) {
  if (MOI) return <View style={s.keyList}>{QUICK_ACTIONS.map(a => <Key key={a.key} big label={a.title} sub={a.hint} onPress={() => onGo(a.route, a.params)} a11y={a.title} haptic={false} />)}</View>;
  return (
    <View style={s.sheetList}>
      {QUICK_ACTIONS.map((a, i) => (
        <ListRow key={a.key} first={i === 0} icon={a.Icon} title={a.title} subtitle={a.hint} onPress={() => onGo(a.route, a.params)} accessibilityLabel={a.title} />
      ))}
    </View>
  );
}

/** Records still waiting for their receipt: tap one to open it, or "Chụp và gắn chứng từ" to photograph first. */
export function MissingDocs({ list, onOpen }: { list: MissingDoc[]; onOpen: (id: string) => void }) {
  if (MOI) {
    if (!list.length) return <Block><Text style={tx.good}>Không có khoản chi nào đang thiếu chứng từ.</Text></Block>;
    return (
      <>
        {list.slice(0, 5).map(d => (
          <Band key={d.id} title={d.title} sub={`${d.party} · ${dayLabel(d.date)}`} value={vnd(d.amount, false)} onPress={() => onOpen(d.id)}
            a11y={`${d.title}, ${vnd(d.amount)}, ngày ${dayLabel(d.date)}, thiếu chứng từ, mở hồ sơ`} />
        ))}
        {list.length > 5 ? <Block><Text style={tx.mute}>Còn {list.length - 5} hồ sơ khác: xem ở “Chụp chứng từ”.</Text></Block> : null}
      </>
    );
  }
  if (!list.length) return <Card style={cell}><Text style={[s.strong, { color: c.successText }]}>Không có khoản chi nào đang thiếu chứng từ.</Text></Card>;
  return (
    <Card padding="xs" style={cell}>
      {list.slice(0, 5).map((d, i) => (
        <ListRow key={d.id} first={i === 0} style={cut(HUB_PARTS.papers.bg)} title={d.title} subtitle={`${d.party} · ${dayLabel(d.date)}`} right={<Text style={s.money}>{vnd(d.amount, false)}</Text>}
          onPress={() => onOpen(d.id)} accessibilityLabel={`${d.title}, ${vnd(d.amount)}, ngày ${dayLabel(d.date)}, thiếu chứng từ, mở hồ sơ`} />
      ))}
      {list.length > 5 ? <Text style={[s.hint, { padding: theme.spacing.s3 }]}>Còn {list.length - 5} hồ sơ khác: xem ở “Chụp chứng từ”.</Text> : null}
    </Card>
  );
}

/**
 * Tiền mặt theo sổ (09/11/2026), the web's cash card: what the books say the cash box holds (cash in − cash out recorded), with
 * "Nộp tiền mặt vào tài khoản" and "Rút tiền mặt từ tài khoản" (each one internal transfer, never income or expense) and the
 * last moves with whether ACB has shown them yet. The holder counts the real cash against this figure.
 */
export function CashCard({ cash, onMove, owner = false, openingForm = null, onOpening }: {
  cash: Load<CashOnHand>; onMove: (kind: CashMoveKind) => void;
  /** Tiền mặt đầu kỳ (09/11/2026): only the SUPER_ADMIN declares it; the form itself is the screen's (it keeps the state) */
  owner?: boolean; openingForm?: React.ReactNode; onOpening?: () => void;
}) {
  if (cash === null) return MOI ? <Block><Skeleton height={88} borderRadius={0} /></Block> : <Skeleton height={124} borderRadius={theme.radius.card} />;
  if (!cash.ok) { const text = errorStatus(cash.error) === 403 ? 'Bạn chưa xem được tiền mặt theo sổ.' : 'Chưa tải được tiền mặt theo sổ. Kéo xuống để tải lại.'; return MOI ? <Block><Text style={tx.bad}>{text}</Text></Block> : <Text style={s.error}>{text}</Text>; }
  const v = cash.value;
  const negative = String(v.balance).startsWith('-');
  const today = v.inToday !== '0' || v.outToday !== '0' ? ` Hôm nay: vào ${vnd(v.inToday)}, ra ${vnd(v.outToday)}.` : '';
  const last = v.lastDeposit ? ` Nộp gần nhất: ${vnd(v.lastDeposit.amount)} ngày ${dayLabel(v.lastDeposit.date)}.` : '';
  // Hướng mới (components/desk): the figure on its own line, then the two moves as two full-width keys
  if (MOI) return (
    <View testID="cash-card">
      <Fig label="Tiền mặt theo sổ" value={vnd(v.balance)} bad={negative} hue={negative ? 'coral' : 'sun'} />
      <Block>
        <Text style={tx.mute}>{cashSourceText(v)} Đếm tiền thực tế để đối chiếu.{today}{last}</Text>
        {v.openingProblem ? <Note text={v.openingProblem} /> : null}
        {negative ? <Note text={`Số âm nghĩa là có khoản chi tiền mặt mà tiền mặt vào chưa được ghi: tiền rút từ tài khoản (bấm “Rút tiền mặt từ tài khoản”), khoản thu tiền mặt${v.opening ? '' : ', hoặc tiền mặt có sẵn từ trước khi dùng sổ (khai ở “Khai tiền mặt đầu kỳ”)'}. Ghi các khoản đó để số khớp với tiền đếm được.`} /> : null}
        {!v.opening && !owner ? <Text style={tx.mute}>{OPENING_ACCOUNTANT_HINT}</Text> : null}
        {owner ? (openingForm ?? <Key label={v.opening ? 'Sửa tiền mặt đầu kỳ' : OPENING_TITLE} onPress={() => onOpening?.()} a11y={v.opening ? 'Sửa tiền mặt đếm được đầu kỳ' : 'Khai tiền mặt đếm được đầu kỳ'} testID="cash-opening" />) : null}
        <Key label={cashMoveWords('DEPOSIT').title} onPress={() => onMove('DEPOSIT')} a11y="Nộp tiền mặt vào tài khoản công ty" testID="cash-deposit" haptic={false} />
        <Key label={cashMoveWords('WITHDRAWAL').title} onPress={() => onMove('WITHDRAWAL')} a11y="Rút tiền mặt từ tài khoản công ty" testID="cash-withdraw" haptic={false} />
      </Block>
      {v.deposits.slice(0, 3).map(d => (
        <Band key={d.id} compact title={`${cashMoveWords(d.kind).short} ${vnd(d.amount, false)} đ`} sub={`${dayLabel(d.date)}${d.accountName ? ` · ${d.accountName}` : ''}`}
          a11y={`${dayLabel(d.date)}, ${cashMoveWords(d.kind).short} ${vnd(d.amount)}${d.accountName ? `, ${d.accountName}` : ''}, ${d.seenOnBank ? 'ACB đã báo, đã khớp' : 'chờ ACB báo'}`}>
          <Text style={d.seenOnBank ? [tx.mute, { color: look.good, fontWeight: '700' }] : tx.mute}>{d.seenOnBank ? 'ACB đã báo, đã khớp' : 'Chờ ACB báo'}</Text>
        </Band>
      ))}
    </View>
  );
  return (
    <View style={s.gap} testID="cash-card">
      <FigureTile size="lg" tint="amber" icon={Banknote} label="Tiền mặt theo sổ" value={Math.round(Number(v.balance) || 0)} format={n => vnd(n)} valueTone={negative ? 'warn' : undefined}
        accessibilityLabel={`Tiền mặt theo sổ ${vnd(v.balance)}`} style={cell} />
      <Text style={s.hint}>{cashSourceText(v)} Đếm tiền thực tế để đối chiếu.{today}{last}</Text>
      {v.openingProblem ? <Text style={s.warnBox}>{v.openingProblem}</Text> : null}
      {negative ? <Text style={s.warnBox}>Số âm nghĩa là có khoản chi tiền mặt mà tiền mặt vào chưa được ghi: tiền rút từ tài khoản (bấm “Rút tiền mặt từ tài khoản”), khoản thu tiền mặt{v.opening ? '' : ', hoặc tiền mặt có sẵn từ trước khi dùng sổ (khai ở “Khai tiền mặt đầu kỳ”)'}. Ghi các khoản đó để số khớp với tiền đếm được.</Text> : null}
      {!v.opening && !owner ? <Text style={s.hint}>{OPENING_ACCOUNTANT_HINT}</Text> : null}
      {owner ? (openingForm ?? <Button title={v.opening ? 'Sửa tiền mặt đầu kỳ' : OPENING_TITLE} variant="ghost" size="sm" style={{ alignSelf: 'flex-start' }}
        onPress={() => onOpening?.()} accessibilityLabel={v.opening ? 'Sửa tiền mặt đếm được đầu kỳ' : 'Khai tiền mặt đếm được đầu kỳ'} testID="cash-opening" />) : null}
      <Button title={cashMoveWords('DEPOSIT').title} size="lg" {...partButton(HUB_PARTS.cash.fg)} icon={<ArrowDownLeft size={20} color={onPartButton} />} onPress={() => onMove('DEPOSIT')}
        accessibilityLabel="Nộp tiền mặt vào tài khoản công ty" testID="cash-deposit" />
      <Button title={cashMoveWords('WITHDRAWAL').title} variant="secondary" size={KIEU_D ? 'lg' : 'md'} style={cell} icon={<ArrowUpRight size={KIEU_D ? 20 : 18} color={c.ink} />} onPress={() => onMove('WITHDRAWAL')}
        accessibilityLabel="Rút tiền mặt từ tài khoản công ty" testID="cash-withdraw" />
      {v.deposits.length ? (
        <Card padding="xs" style={cell}>
          {v.deposits.slice(0, 3).map((d, i) => (
            <View key={d.id} style={[s.task, KIEU_D && s.taskStacked, i > 0 && s.taskLine, i > 0 && cut(HUB_PARTS.cash.bg)]} accessible
              accessibilityLabel={`${dayLabel(d.date)}, ${cashMoveWords(d.kind).short} ${vnd(d.amount)}${d.accountName ? `, ${d.accountName}` : ''}, ${d.seenOnBank ? 'ACB đã báo, đã khớp' : 'chờ ACB báo'}`}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.strong}>{cashMoveWords(d.kind).short} {vnd(d.amount, false)} đ</Text>
                <Text style={s.hint} numberOfLines={1}>{dayLabel(d.date)}{d.accountName ? ` · ${d.accountName}` : ''}</Text>
              </View>
              <Chip label={d.seenOnBank ? 'ACB đã báo, đã khớp' : 'Chờ ACB báo'} tone={d.seenOnBank ? 'ok' : 'mute'} />
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

/** Biến động ACB on the hub: which account, whether movements arrive by themselves, how many wait for a press. */
export function BankPartBody({ feed, role }: { feed: Load<BankFeed>; role: string | null }) {
  const p = HUB_PARTS.bank;
  if (feed === null) return MOI ? <Block><Skeleton height={56} borderRadius={0} /></Block> : <Skeleton height={56} borderRadius={theme.radius.control} />;
  if (!feed.ok) { const text = errorStatus(feed.error) === 403 ? 'Bạn chưa xem được biến động tài khoản.' : 'Chưa tải được biến động. Kéo xuống để tải lại.'; return MOI ? <Block><Text style={tx.bad}>{text}</Text></Block> : <Text style={s.error}>{text}</Text>; }
  const sum = hubBankSummary(feed.value, role)!;
  if (MOI) return !sum.hasAccount ? (
    <Block>
      <Text style={tx.strong}>{sum.account}</Text>
      <Text style={tx.mute}>Khi chủ giao tài khoản ACB và nối tự động, tiền ra vào sẽ tự hiện ở đây.</Text>
    </Block>
  ) : (
    <Block>
      <Text style={tx.strong}>{sum.account}</Text>
      <View style={s.statusRow}>
        <LivePulse live={!!sum.connection?.live} color={sum.connection?.live ? look.good : look.bad} />
        <Text style={[tx.mute, { fontWeight: '700', color: sum.connection?.live ? look.good : look.bad }]}>{sum.connection?.text}</Text>
      </View>
      {sum.connection?.problem ? <Text style={tx.bad}>{sum.connection.problem}</Text> : null}
      <Text style={tx.mute}>{sum.toConfirm ? `${sum.toConfirm} khoản chờ bạn xác nhận: chọn khoản đó là gì, bấm một lần là ghi sổ.` : 'Không còn khoản nào chờ xác nhận.'}</Text>
    </Block>
  );
  if (!sum.hasAccount) return (
    <View style={s.inner}>
      <Text style={s.strong}>{sum.account}</Text>
      <Text style={s.hint}>Khi chủ giao tài khoản ACB và nối tự động, tiền ra vào sẽ tự hiện ở đây.</Text>
    </View>
  );
  return (
    <View style={s.inner}>
      <Text style={s.strong} numberOfLines={2}>{sum.account}</Text>
      <View style={s.statusRow}>
        <LivePulse live={!!sum.connection?.live} color={p.fg} />
        <Text style={[s.statusText, { color: sum.connection?.live ? p.fg : c.warningText }]}>{sum.connection?.text}</Text>
      </View>
      {sum.connection?.problem ? <Text style={[s.hint, { color: c.warningText }]}>{sum.connection.problem}</Text> : null}
      <Text style={s.hint}>{sum.toConfirm ? `${sum.toConfirm} khoản chờ bạn xác nhận: chọn khoản đó là gì, bấm một lần là ghi sổ.` : 'Không còn khoản nào chờ xác nhận.'}</Text>
    </View>
  );
}

export default function FinanceScreen({ navigation, route }: any) {
  // The same screen is the ACCOUNTANT's "Kế toán" tab and a page opened from Hôm nay / Tôi (no back button as a tab).
  const asTab = route?.name === 'FinanceTab';
  const [me, setMe] = useState<Me>({ id: null, role: null });
  const [balance, setBalance] = useState<Load<string | null>>(null);
  const [summary, setSummary] = useState<Load<{ cash: CashRow[]; open: OpenFigures | null }>>(null);
  const [tasks, setTasks] = useState<Load<TaskGroup[]>>(null);
  const [adj, setAdj] = useState<Load<Adjustment[]>>(null);
  const [missing, setMissing] = useState<Load<MissingDoc[]>>(null);
  const [feed, setFeed] = useState<Load<BankFeed>>(null);
  const [cash, setCash] = useState<Load<CashOnHand>>(null);
  const [openingOpen, setOpeningOpen] = useState(false);
  const [openingDone, setOpeningDone] = useState<string | null>(null);
  const [inbox, setInbox] = useState<InboxFile[]>([]);
  const [unsent, setUnsent] = useState<Unsent[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [updated, setUpdated] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<HubKey | null>(null); // hướng mới: the part the user opened (null = the screen picks)

  const load = useCallback(async () => {
    let userId: string | null = null, role: string | null = null;
    try { const raw = await AsyncStorage.getItem('user'); const u = raw ? JSON.parse(raw) : null; userId = u?.id || null; role = u?.role ? String(u.role).toUpperCase() : null; setMe({ id: userId, role }); } catch {}
    // the ACB balance is the SUPER_ADMIN's (06/11/2026): the accountant's phone never asks for it nor keeps it
    const owner = seesBalance(role);
    setUnsent(await loadUnsent(userId).catch(() => []));
    // Cache-first: the last answers show at once (with the time they arrived), then every source refreshes in parallel
    // and lands on its own; a failed refresh replaces the old figure with its error, never leaves it looking current.
    const ym = monthKey();
    const key = (part: string) => hubKey(userId, part);
    const kept = <T,>(part: string, set: (v: Load<T>) => void) => { const hit = peek<T>(key(part)); if (hit) set({ ok: true, value: hit.value }); return hit?.at; };
    const times = [owner ? kept('balance', setBalance) : undefined, kept(`summary:${ym}`, setSummary), kept('tasks', setTasks), kept('adjustments', setAdj), kept('missing', setMissing),
      kept('bankfeed', setFeed), kept('cash', setCash)]
      .filter((at): at is number => typeof at === 'number');
    const keptInbox = peek<InboxFile[]>(key('inbox'));
    if (keptInbox) setInbox(keptInbox.value);
    if (times.length) setUpdated(Math.min(...times));
    const fresh = <T,>(part: string, get: () => Promise<T>, set: (v: Load<T>) => void) => settle(share(key(part), get)).then(set);
    await Promise.all([
      owner ? fresh('balance', getCashBalance, setBalance) : Promise.resolve(), fresh(`summary:${ym}`, () => getMonthSummary(ym), setSummary), fresh('tasks', getAccountingTasks, setTasks),
      fresh('adjustments', getPendingAdjustments, setAdj), fresh('missing', getMissingDocuments, setMissing), fresh('bankfeed', () => getBankFeed(), setFeed),
      fresh('cash', getCash, setCash),
      settle(share(key('inbox'), getInboxFiles)).then(ib => setInbox(ib?.ok ? ib.value : [])),
    ]);
    setUpdated(Date.now()); setRefreshing(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onDone = (id: string, msg: string) => {
    setDone(msg); setAdj(prev => (prev?.ok ? { ok: true, value: prev.value.filter(a => a.id !== id) } : prev));
    forget(hubKey(me.id, 'adjustments')); // a decided request never shows again from the kept list
  };
  const owner = seesBalance(me.role);
  const denied = (owner ? [balance, summary, tasks] : [summary, tasks]).every(x => x && !x.ok && errorStatus((x as any).error) === 403);
  const month = monthKey().split('-');
  const go = (name: string, params?: object) => { hapticFeedback.touch(); setPicking(false); navigation.navigate(name, params); };
  const bank = feed?.ok ? hubBankSummary(feed.value, me.role) : null;
  const open = summary?.ok ? summary.value.open : null;
  // the owner who opened Kế toán to decide payroll adjustments finds them first; everyone else sees them after the four parts
  const decideFirst = !!adj?.ok && adj.value.some(a => canDecide(a, me));
  const adjustments = MOI ? <>
    <Head right={adj?.ok ? String(adj.value.length) : null}>{`Điều chỉnh lương chờ ${me.role === 'SUPER_ADMIN' ? 'bạn ' : ''}duyệt`}</Head>
    {done ? <Block><Text style={tx.good} accessibilityRole="alert">{done}</Text></Block> : null}
    {adj === null ? <Block><Skeleton height={88} borderRadius={0} /></Block>
      : !adj.ok ? <StateView kind={errorStatus(adj.error) === 403 ? 'noPermission' : 'error'} error={adj.error} title="Không tải được điều chỉnh lương" onRetry={load} />
      : adj.value.length === 0 ? <Block><Text style={tx.good}>Không còn điều chỉnh nào chờ duyệt.</Text></Block>
      : adj.value.map(a => <AdjustmentCard key={a.id} a={a} me={me} onDone={onDone} />)}
  </> : <>
    <Text style={s.section} accessibilityRole="header">Điều chỉnh lương chờ {me.role === 'SUPER_ADMIN' ? 'bạn ' : ''}duyệt{adj?.ok ? ` (${adj.value.length})` : ''}</Text>
    {done ? <Text style={[s.strong, { color: c.successText }]} accessibilityRole="alert">{done}</Text> : null}
    {adj === null ? <Skeleton height={140} borderRadius={theme.radius.card} />
      : !adj.ok ? <StateView kind={errorStatus(adj.error) === 403 ? 'noPermission' : 'error'} error={adj.error} title="Không tải được điều chỉnh lương" onRetry={load} />
      : adj.value.length === 0 ? <Card><Text style={[s.strong, { color: c.successText }]}>Không còn điều chỉnh nào chờ duyệt.</Text></Card>
      : adj.value.map(a => <AdjustmentCard key={a.id} a={a} me={me} onDone={onDone} />)}
  </>;

  // Hướng mới (B270-3, components/desk): no scroll of four coloured cards. The board is the count of jobs and opens the
  // list of jobs; the four parts are four keys with what waits in each, one part open at a time; the open part's own key
  // and "Ghi khoản" stand on the deck. Same data, same words, same testIDs as the hub below.
  if (MOI) {
    const jobs = tasks?.ok ? tasks.value.reduce((n, g) => n + g.total, 0) : null;
    const part: HubKey = chosen ?? (jobs ? 'tasks' : 'cash');
    const record = (main: boolean) => <Key big={main} tone={main ? 'main' : 'plain'} label="Ghi khoản" onPress={() => setPicking(true)} testID="finance-record"
      a11y="Ghi khoản: chọn chi, thu, ứng lương, ứng tiền công việc hoặc chụp chứng từ" />;
    return (
      <>
        <Page title="Kế toán" sub={`Tháng ${Number(month[1])}/${month[0]}`} guide="Finance" tab={asTab} onBack={asTab ? undefined : () => navigation.goBack()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={look.ink} />}
          deck={denied ? null : part === 'bank' ? <>
            <Key big tone="main" label={bank?.toConfirm ? `Xác nhận ${bank.toConfirm} khoản` : 'Mở Biến động ACB'} onPress={() => go('BankFeed')} haptic={false} testID="hub-bank-open"
              a11y={bank?.toConfirm ? `Mở Biến động ACB: ${bank.toConfirm} khoản chờ xác nhận` : 'Mở Biến động ACB'} />
            {record(false)}
          </> : part === 'papers' ? <>
            <Key big tone="main" label="Chụp và gắn chứng từ" onPress={() => go('Documents')} haptic={false} a11y="Chụp và gắn chứng từ vào hồ sơ" />
            {record(false)}
          </> : record(true)}>
          {denied ? <StateView kind="noPermission" title="Chỉ Kế toán và chủ được xem" message="Tài khoản của bạn không có quyền kế toán." action={asTab ? undefined : { label: 'Quay lại', onPress: () => navigation.goBack() }} /> : <>
            <Board tone={jobs ? 'live' : jobs === 0 ? 'rest' : 'plain'} figure={jobs ? String(jobs) : null} word={jobs === 0 ? 'Không còn việc cần làm' : 'Việc cần làm'}
              note={tasks && !tasks.ok ? 'Chưa tải được việc kế toán.' : tasks === null ? 'Đang tải…' : part === 'tasks' ? null : 'Chạm để xem từng việc.'}
              onPress={() => setChosen('tasks')} a11y={`Việc cần làm${jobs === null ? '' : `: ${jobs} việc`}`} />
            {decideFirst ? adjustments : null}
            <Parts a11y="Bốn phần việc kế toán" value={part === 'tasks' ? null : part} onChange={setChosen} items={[
              { key: 'bank', label: HUB_PARTS.bank.title, sub: bank?.badge, testID: 'hub-bank' },
              { key: 'cash', label: HUB_PARTS.cash.title, sub: unsent.length ? `${unsent.length} chưa gửi xong` : null, testID: 'hub-cash' },
              { key: 'advance', label: HUB_PARTS.advance.title, sub: open?.overdue ? `${open.overdue} quá hạn` : null, testID: 'hub-advance' },
              { key: 'papers', label: HUB_PARTS.papers.title, sub: missing?.ok && missing.value.length ? `${missing.value.length} thiếu` : null, testID: 'hub-papers' },
            ]} />

            {part === 'tasks' ? <>
              {tasks === null ? <Block><Skeleton height={88} borderRadius={0} /></Block>
                : tasks.ok ? <TaskGroups groups={tasks.value} onGo={go} /> : <Block><Text style={tx.bad}>Chưa tải được việc kế toán.</Text></Block>}
              <Block><Text style={tx.mute}>Đối soát sao kê, nhập Excel, sửa hồ sơ và báo cáo làm trên web Kế toán.</Text></Block>
            </> : part === 'bank' ? <>
              <Head>{HUB_PARTS.bank.purpose}</Head>
              <BankPartBody feed={feed} role={me.role} />
              {!owner ? null : balance === null ? <Block><Skeleton height={56} borderRadius={0} /></Block>
                : !balance.ok ? <Block><Text style={tx.bad}>Chưa tải được số dư.</Text></Block>
                : balance.value === null ? <Block><Text style={tx.body}>Chưa thiết lập số dư đầu kỳ (làm trên web Kế toán › Thiết lập › Sổ quỹ ACB (cũ)).</Text></Block>
                : <Fig label="Số dư Sổ quỹ ACB (tính từ số dư đầu kỳ)" hue="violet" value={vnd(balance.value)} note={updated ? `Cập nhật ${formatVnTime(updated)}` : null} />}
            </> : part === 'cash' ? <>
              <Head>{HUB_PARTS.cash.purpose}</Head>
              <QuickLineCard navigation={navigation} />
              <Block><Text style={tx.mute}>Cần ghi đủ thông tin (người nhận, chụp chứng từ ngay): bấm Ghi khoản rồi chọn việc.</Text></Block>
              {unsent.length ? <>
                <Head right={String(unsent.length)}>Chưa gửi xong</Head>
                {unsent.map(u => (
                  <Band key={u.ids.entryId} title={u.form.title} sub={`${QUICK_TEXT[u.form.kind].title} · ${formatVnTime(u.savedAt)} · mất kết nối khi gửi`} value={groupDigits(u.form.amount)}
                    onPress={() => go('QuickEntry', { kind: u.form.kind, resume: u.ids.entryId })} a11y={`${QUICK_TEXT[u.form.kind].title}: ${u.form.title}, ${groupDigits(u.form.amount)} đồng, gửi tiếp`}>
                    <Text style={tx.strong}>Gửi tiếp</Text>
                  </Band>
                ))}
              </> : null}
              {openingDone ? <Block><Text style={tx.good} accessibilityRole="alert">{openingDone}</Text></Block> : null}
              <CashCard cash={cash} onMove={kind => go('CashMove', { kind })} owner={owner} onOpening={() => { setOpeningDone(null); setOpeningOpen(true); }}
                openingForm={openingOpen ? <CashOpeningForm current={cash?.ok ? cash.value.opening ?? null : null} onCancel={() => setOpeningOpen(false)}
                  onDone={text => { setOpeningOpen(false); setOpeningDone(text); load(); }} /> : null} />
            </> : part === 'advance' ? <>
              <Head>{HUB_PARTS.advance.purpose}</Head>
              <Band title="Ứng lương" sub="Nhập tiền cạnh tên người cần ứng, tự trừ vào lương" keyLabel="Mở" onKey={() => go('AdvancePay')} keyA11y="Ứng lương" />
              <Band title="Ứng tiền công việc" sub="Đưa tiền đi mua hàng, đi làm việc" keyLabel="Mở" onKey={() => go('QuickEntry', { kind: 'ADVANCE' })} keyA11y="Ứng tiền công việc" />
              {summary === null ? <Block><Skeleton height={48} borderRadius={0} /></Block>
                : !summary.ok ? <Block><Text style={tx.bad}>Chưa tải được công nợ.</Text></Block>
                : <View accessible accessibilityLabel={`Còn phải thu ${vnd(open?.receivable ?? 0)}, còn phải trả ${vnd(open?.payable ?? 0)}`}>
                    <Fig label="Còn phải thu" hue="sky" value={`${vnd(open?.receivable ?? 0, false)} đ`} />
                    <Fig label="Còn phải trả" hue="sun" value={`${vnd(open?.payable ?? 0, false)} đ`} />
                  </View>}
              <Block><Text style={tx.mute}>Ghi khoản nợ mới ở Ghi nhanh, ví dụ “nợ Minh Phát 5tr vật tư hạn 30/11”.</Text></Block>
            </> : <>
              <Head right={missing?.ok ? String(missing.value.length) : null}>Chứng từ còn thiếu</Head>
              {missing === null ? <Block><Skeleton height={88} borderRadius={0} /></Block>
                : !missing.ok ? <StateView kind="error" error={missing.error} title="Chưa tải được danh sách thiếu chứng từ" onRetry={load} />
                : <MissingDocs list={missing.value} onOpen={id => go('EntryDetail', { id })} />}
              {inbox.length ? <Block><Text style={tx.mute}>Có {inbox.length} chứng từ đã lưu chờ gắn hồ sơ: mở “Chụp chứng từ” để gắn.</Text></Block> : null}
            </>}

            {!decideFirst ? adjustments : null}
            <Head>{`Số liệu tháng ${Number(month[1])}/${month[0]}`}</Head>
            {summary === null ? <Block><Skeleton height={120} borderRadius={0} /></Block>
              : summary.ok ? <MonthTiles cash={summary.value.cash} open={summary.value.open} /> : <Block><Text style={tx.bad}>Chưa tải được số liệu tháng.</Text></Block>}
            <Band title="Xem video hướng dẫn" sub="Từng bước của Kế toán" keyLabel="Xem" onKey={() => go('VideoGuide', { role: me.role })} keyA11y="Xem video hướng dẫn từng bước của Kế toán" keyTestID="hub-video-guide" />
          </>}
        </Page>
        <Sheet visible={picking} onClose={() => setPicking(false)} title="Ghi khoản" closeLabel="Đóng chọn loại khoản">
          <Text style={[tx.mute, s.sheetHint]}>Chọn việc cần ghi. Mỗi việc là một màn, ghi một lần là vào sổ.</Text>
          <QuickActions onGo={go} />
        </Sheet>
      </>
    );
  }

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="Finance" title="Kế toán" subtitle={`Tháng ${Number(month[1])}/${month[0]}`} onBack={asTab ? undefined : () => navigation.goBack()} />
      <ScrollView contentContainerStyle={[s.content, asTab && { paddingBottom: TAB_BAR_HEIGHT + 48 }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={c.navy} />}>
        {denied ? <StateView kind="noPermission" title="Chỉ Kế toán và chủ được xem" message="Tài khoản của bạn không có quyền kế toán." action={asTab ? undefined : { label: 'Quay lại', onPress: () => navigation.goBack() }} /> : <>
          <Text style={s.lead}>Bốn phần việc kế toán, mỗi phần một màu.</Text>
          <Button title="Xem video hướng dẫn" variant="outline" icon={<PlayCircle size={18} color={c.navy} />} onPress={() => go('VideoGuide', { role: me.role })}
            accessibilityLabel="Xem video hướng dẫn từng bước của Kế toán" testID="hub-video-guide" />
          {decideFirst ? adjustments : null}

          {/* 1. Biến động ACB (07/11/2026): the accountant's ACB movements arrive by themselves; one press each settles them. */}
          <HubPart tint={HUB_PARTS.bank} icon={Landmark} title={HUB_PARTS.bank.title} purpose={HUB_PARTS.bank.purpose} order={0} testID="hub-bank"
            badge={bank?.badge} badgeSoft={!bank?.toConfirm}>
            <BankPartBody feed={feed} role={me.role} />
            {/* The books balance is blue, like the web's Sổ quỹ "Số dư hệ thống cuối kỳ". SUPER_ADMIN only (06/11/2026). */}
            {!owner ? null : balance === null ? <Skeleton height={124} borderRadius={theme.radius.card} />
              : !balance.ok ? <Card style={cell}><Text style={s.error}>Chưa tải được số dư.</Text></Card>
              : balance.value === null ? <Card style={cell}><Text style={s.body}>Chưa thiết lập số dư đầu kỳ (làm trên web Kế toán › Thiết lập › Sổ quỹ ACB (cũ)).</Text></Card>
              : <FigureTile size="lg" tint="blue" icon={Landmark} label="Số dư Sổ quỹ ACB (tính từ số dư đầu kỳ)" value={Math.round(Number(balance.value) || 0)} format={n => vnd(n)}
                  note={updated ? `Cập nhật ${formatVnTime(updated)}` : undefined} accessibilityLabel={`Số dư ${vnd(balance.value)}`} style={cell} />}
            <Button title={bank?.toConfirm ? `Xác nhận ${bank.toConfirm} khoản` : 'Mở Biến động ACB'} size="lg" {...partButton(HUB_PARTS.bank.fg)} onPress={() => go('BankFeed')}
              accessibilityLabel={bank?.toConfirm ? `Mở Biến động ACB: ${bank.toConfirm} khoản chờ xác nhận` : 'Mở Biến động ACB'} testID="hub-bank-open" />
          </HubPart>

          {/* 2. Thu chi: Ghi nhanh (one typed line, đợt 5) and the full forms behind "Ghi khoản"; unfinished entries resume here. */}
          <HubPart tint={HUB_PARTS.cash} icon={Wallet} title={HUB_PARTS.cash.title} purpose={HUB_PARTS.cash.purpose} order={1} testID="hub-cash">
            <QuickLineCard navigation={navigation} />
            <Text style={s.hint}>Cần ghi đủ thông tin (người nhận, chụp chứng từ ngay): bấm Ghi khoản rồi chọn việc.</Text>
            {/* Kiểu D: the hub's one pearl button, the everyday "Ghi khoản"; the other looks keep it in the part's colour */}
            <Button title="Ghi khoản" size="lg" pearl={KIEU_D ? Plus : undefined} style={KIEU_D ? undefined : tinted(HUB_PARTS.cash.fg)} icon={KIEU_D ? undefined : <Plus size={20} color={c.onNavy} />} onPress={() => { hapticFeedback.touch(); setPicking(true); }}
              accessibilityLabel="Ghi khoản: chọn chi, thu, ứng lương, ứng tiền công việc hoặc chụp chứng từ" testID="finance-record" />
            {unsent.length ? <>
              <Text style={s.sub} accessibilityRole="header">Chưa gửi xong ({unsent.length})</Text>
              <Card padding="xs" style={cell}>
                {unsent.map((u, i) => (
                  <Pressable key={u.ids.entryId} onPress={() => go('QuickEntry', { kind: u.form.kind, resume: u.ids.entryId })} accessibilityRole="button"
                    accessibilityLabel={`${QUICK_TEXT[u.form.kind].title}: ${u.form.title}, ${groupDigits(u.form.amount)} đồng, gửi tiếp`} style={({ pressed }) => [s.task, i > 0 && s.taskLine, i > 0 && cut(HUB_PARTS.cash.bg), pressed && { backgroundColor: c.surfaceSunken }]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.strong} numberOfLines={1}>{u.form.title}</Text>
                      <Text style={s.hint}>{QUICK_TEXT[u.form.kind].title} · {formatVnTime(u.savedAt)} · mất kết nối khi gửi</Text>
                    </View>
                    <Text style={s.money}>{groupDigits(u.form.amount)}</Text>
                    <Text style={[s.strong, { color: c.navy }]}>Gửi tiếp</Text>
                  </Pressable>
                ))}
              </Card>
            </> : null}
            {/* Tiền mặt theo sổ, nộp và rút (09/11/2026): the same card as the web's Thu chi. */}
            {openingDone ? <Text style={[s.strong, { color: c.successText }]} accessibilityRole="alert">{openingDone}</Text> : null}
            <CashCard cash={cash} onMove={kind => go('CashMove', { kind })} owner={owner} onOpening={() => { setOpeningDone(null); setOpeningOpen(true); }}
              openingForm={openingOpen ? <CashOpeningForm current={cash?.ok ? cash.value.opening ?? null : null} onCancel={() => setOpeningOpen(false)}
                onDone={text => { setOpeningOpen(false); setOpeningDone(text); load(); }} /> : null} />
          </HubPart>

          {/* 3. Ứng và công nợ: salary and work advances, and what is still owed (figures of this month's summary). */}
          <HubPart tint={HUB_PARTS.advance} icon={HandCoins} title={HUB_PARTS.advance.title} purpose={HUB_PARTS.advance.purpose} order={2} testID="hub-advance"
            badge={open?.overdue ? `${open.overdue} quá hạn` : null}>
            <Card padding="xs" style={cell}>
              <ListRow first icon={Users} tint="slate" title="Ứng lương" subtitle="Nhập tiền cạnh tên người cần ứng, tự trừ vào lương" onPress={() => go('AdvancePay')} accessibilityLabel="Ứng lương" />
              <ListRow icon={HandCoins} tint="slate" style={cut(HUB_PARTS.advance.bg)} title="Ứng tiền công việc" subtitle="Đưa tiền đi mua hàng, đi làm việc" onPress={() => go('QuickEntry', { kind: 'ADVANCE' })} accessibilityLabel="Ứng tiền công việc" />
            </Card>
            {summary === null ? <Skeleton height={48} borderRadius={theme.radius.control} />
              : !summary.ok ? <Text style={s.error}>Chưa tải được công nợ.</Text>
              : <View style={s.debts} accessible accessibilityLabel={`Còn phải thu ${vnd(open?.receivable ?? 0)}, còn phải trả ${vnd(open?.payable ?? 0)}`}>
                  <View style={s.debt}><Text style={s.hint}>Còn phải thu</Text><Text style={[s.money, { color: HUB_PARTS.advance.fg }]}>{vnd(open?.receivable ?? 0, false)} đ</Text></View>
                  <View style={s.debt}><Text style={s.hint}>Còn phải trả</Text><Text style={[s.money, { color: HUB_PARTS.advance.fg }]}>{vnd(open?.payable ?? 0, false)} đ</Text></View>
                </View>}
            <Text style={s.hint}>Ghi khoản nợ mới ở Ghi nhanh, ví dụ “nợ Minh Phát 5tr vật tư hạn 30/11”.</Text>
          </HubPart>

          {/* 4. Giấy tờ: records still waiting for their receipt, and the photos kept to attach later. */}
          <HubPart tint={HUB_PARTS.papers} icon={FileText} title={HUB_PARTS.papers.title} purpose={HUB_PARTS.papers.purpose} order={3} testID="hub-papers"
            badge={missing?.ok && missing.value.length ? `${missing.value.length} thiếu` : null}>
            <Text style={s.sub} accessibilityRole="header">Chứng từ còn thiếu{missing?.ok ? ` (${missing.value.length})` : ''}</Text>
            {missing === null ? <Skeleton height={96} borderRadius={theme.radius.card} />
              : !missing.ok ? <StateView kind="error" error={missing.error} title="Chưa tải được danh sách thiếu chứng từ" onRetry={load} />
              : <MissingDocs list={missing.value} onOpen={id => go('EntryDetail', { id })} />}
            {inbox.length ? <Text style={s.hint}>Có {inbox.length} chứng từ đã lưu chờ gắn hồ sơ: mở “Chụp chứng từ” để gắn.</Text> : null}
            <Button title="Chụp và gắn chứng từ" size="lg" {...partButton(HUB_PARTS.papers.fg)} icon={<Camera size={20} color={onPartButton} />} onPress={() => go('Documents')}
              accessibilityLabel="Chụp và gắn chứng từ vào hồ sơ" />
          </HubPart>

          {!decideFirst ? adjustments : null}

          <Text style={s.section} accessibilityRole="header">Số liệu tháng {Number(month[1])}/{month[0]}</Text>
          {summary === null ? <Skeleton height={232} borderRadius={theme.radius.card} />
            : summary.ok ? <MonthTiles cash={summary.value.cash} open={summary.value.open} /> : <Text style={s.error}>Chưa tải được số liệu tháng.</Text>}

          <Text style={s.section} accessibilityRole="header">Việc cần làm</Text>
          {tasks === null ? <Skeleton height={120} borderRadius={theme.radius.card} />
            : tasks.ok ? <TaskGroups groups={tasks.value} onGo={go} /> : <Text style={s.error}>Chưa tải được việc kế toán.</Text>}
          <Text style={s.hint}>Đối soát sao kê, nhập Excel, sửa hồ sơ và báo cáo làm trên web Kế toán.</Text>
        </>}
      </ScrollView>
      <Sheet visible={picking} onClose={() => setPicking(false)} title="Ghi khoản" closeLabel="Đóng chọn loại khoản">
        <Text style={[s.hint, s.sheetHint]}>Chọn việc cần ghi. Mỗi việc là một màn, ghi một lần là vào sổ.</Text>
        <QuickActions onGo={go} />
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

/** A part's main button in the part's own colour (white text holds 4.5:1 on every part colour). */
const tinted = (fg: string) => ({ backgroundColor: fg, borderColor: fg });
// Kiểu D: forest is the one action colour, so a part's own button is a quiet white one; the other looks fill it with the part's colour
const partButton = (fg: string) => (KIEU_D ? { variant: 'secondary' as const, style: cell } : { style: tinted(fg) });
const onPartButton = KIEU_D ? c.ink : c.onNavy;

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  lead: { ...theme.typography.dense, color: c.inkMuted },
  sub: { ...theme.typography.bodyStrong, color: c.ink },
  inner: { gap: theme.spacing.xs, padding: theme.spacing.s3, borderRadius: KIEU_D ? 16 : theme.radius.control, backgroundColor: KIEU_D ? c.canvas : c.surface, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  statusText: { ...theme.typography.captionBold },
  debts: { flexDirection: 'row', gap: theme.spacing.sm },
  debt: { flex: 1, minWidth: 0, gap: 2, padding: theme.spacing.s3, borderRadius: KIEU_D ? 16 : theme.radius.control, backgroundColor: KIEU_D ? c.canvas : c.surface, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line },
  content: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 120, gap: theme.spacing.s3 },
  gap: { gap: theme.spacing.sm },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  body: { ...theme.typography.body, color: c.ink },
  strong: { ...theme.typography.bodyStrong, color: c.ink },
  error: { ...theme.typography.bodyStrong, color: c.dangerText },
  warnBox: { ...theme.typography.body, color: c.warningText, backgroundColor: c.warningTint, padding: theme.spacing.s3, borderRadius: theme.radius.control },
  section: { ...theme.typography.sectionTitle, color: c.ink, marginTop: theme.spacing.sm },
  money: { ...theme.typography.bodyStrong, fontVariant: ['tabular-nums'] },
  rowBetween: { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm },
  actions: { flexDirection: 'row', gap: theme.spacing.sm },
  // D: the field lies on a tonal card, so it takes the ground colour and keeps its edge
  input: { ...theme.typography.body, color: c.ink, minHeight: 72, textAlignVertical: 'top', borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, padding: theme.spacing.s3, backgroundColor: KIEU_D ? c.canvas : c.surface },
  tiles: { gap: theme.spacing.sm },
  tileRow: { flexDirection: 'row', gap: theme.spacing.sm },
  tileCell: { flex: 1 },
  task: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, padding: theme.spacing.s3, minHeight: 56 },
  // D: rows are stubs cut from one card, a 3 px strip of the ground between them (as ui/ListRow)
  taskLine: KIEU_D ? { borderTopWidth: 3, borderTopColor: c.canvas } : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  // D: the bank-match chip goes under the words; beside them it squeezed "Nộp 10.000.000 đ" into three lines
  taskStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: theme.spacing.xs },
  // Việc cần làm (B116 GĐ1): 16 px and up, one button per job
  job: { gap: theme.spacing.xs, padding: theme.spacing.s3 },
  jobTitle: { ...theme.typography.h3, color: c.ink },
  jobText: { ...theme.typography.bodyLg, color: c.inkMuted },
  jobMore: { paddingHorizontal: theme.spacing.s3, paddingBottom: theme.spacing.s3 },
  count: { minWidth: 32, height: 32, borderRadius: theme.radius.pill, paddingHorizontal: 8, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: KIEU_D ? c.surfaceSunken : c.surface, alignItems: 'center', justifyContent: 'center' },
  countText: { ...theme.typography.bodyStrong, color: c.ink, fontVariant: ['tabular-nums'] },
  sheetHint: { marginBottom: theme.spacing.sm },
  keyList: { gap: 10 },
  // D: the sheet is the ground itself, so its rows are one segmented card
  sheetList: KIEU_D ? { borderRadius: theme.radius.card, backgroundColor: c.surface, overflow: 'hidden' } : { marginHorizontal: -theme.spacing.xl },
});
