import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Pressable, Switch, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import uuid from 'react-native-uuid';
import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Camera, Check, HandCoins, ImagePlus, Landmark, PiggyBank, Receipt, ShoppingCart, Undo2, Wallet,
} from 'lucide-react-native';
import ScreenReveal from '../components/ui/ScreenReveal';
import AnimatedButton from '../components/AnimatedButton';
import HubPart, { ONE_TINT } from '../components/HubPart';
import { AnimatedCheck, Button, Card, Chip, LivePulse, ScreenHeader, Sheet, Skeleton, StateView, errorStatus } from '../components/ui';
import { formatVnTime } from '../components/DatePickerModal';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { pickReceiptPhoto, sendError } from '../utils/receiptPhoto';
import { attachPhoto, getQuickContext } from '../api/accountingEntry';
import { hubKey } from '../api/finance';
import { peek, share } from '../api/cacheFirst';
import { confirmBankLine, getBankFeed } from '../api/bankFeed';
import { HUB_PARTS, PURPOSE_TINT } from '../accounting/hub';
import {
  accountTitle, confirmBody, confirmEach, confirmErrorText, confirmProblem, connectionWords, doneWords, errorCode, filterParties, groupFeed,
  idKeeper, initialChoice, LABEL_HINT, LABEL_TEXT, lineWhen, needsParty, noAccountText, PURPOSES, settledLine, signedAmount, takesParty,
  type BankFeed, type Choice, type ConfirmResult, type FeedAccount, type FeedLine, type FeedParty,
} from '../accounting/bankFeed';

import { bloomLook as B } from '../theme/bloom';
import { T } from '../components/look/bloom';
import { DESK_H as H, Field } from '../components/look/bloomDesk';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Hướng H (B270-3o): what waits for the accountant heads the screen as a count on the violet field (pale when nothing
// waits); money in or out is said by the colour of the amount only, on a pale disc, in the title size.
// Kiểu D · Vòng Ngọc (B270-3): every line is its own card with its own "Xác nhận", so the screen has no pearl button. The
// purpose buttons are flat tints with no outline, boxes inside a card have 16 px corners, the arrow sits on a round cell,
// and the partner list of the sheet is one mist card.
const KIEU_D = UI_KIEU === 'd';
const inCard = KIEU_D ? 16 : theme.radius.control;
type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
const PURPOSE_ICON: Record<string, Icon> = {
  PURCHASE: ShoppingCart, EXPENSE: Receipt, ADVANCE: HandCoins, REVENUE: Wallet, FUNDING: PiggyBank, INTERNAL_TRANSFER: ArrowLeftRight, ADVANCE_RETURN: Undo2,
};
// The record id (and the "lần sau tự nhận" rule id) of each line is made ONCE for this app session and sent again on every
// retry: a double press, a dropped connection or "Xác nhận tất cả" after a single press never makes a second record.
const keeper = idKeeper(() => String(uuid.v4()));
const DONE_SHOWN = 15;

/** One account the accountant keeps: its name, and whether its movements arrive by themselves. Never a balance. */
export function AccountCard({ a }: { a: FeedAccount }) {
  const w = connectionWords(a);
  const p = HUB_PARTS.bank;
  return (
    <HubPart tint={p} icon={Landmark} title={a.name || 'Tài khoản kế toán'} purpose={accountTitle({ ...a, name: '' }) || 'ACB'} testID="bank-account">
      <View style={s.status} accessibilityLiveRegion="polite">
        <LivePulse live={w.live} color={H ? B.good : p.fg} />
        <Text style={[s.statusText, { color: w.live ? (H ? B.good : p.fg) : H ? B.bad : c.warningText }]}>{w.text}</Text>
      </View>
      {w.problem ? <Text style={[s.hint, { color: H ? B.bad : c.warningText }]}>{w.problem}</Text> : null}
      {a.lastSyncAt ? <Text style={s.hint}>Nhận lần cuối {formatVnTime(a.lastSyncAt)}</Text> : null}
    </HubPart>
  );
}

/** Amount, time and the bank's own words for one movement. */
export function LineHead({ line, account }: { line: FeedLine; account?: string | null }) {
  const inward = line.direction === 'IN';
  const Arrow = inward ? ArrowDownLeft : ArrowUpRight;
  return (
    <View style={s.gapXs}>
      <View style={s.headRow}>
        <View style={[s.arrow, { backgroundColor: inward ? c.successTint : c.surfaceSunken }, H && hs.arrow, H && { backgroundColor: B.tint }]}>
          <Arrow size={H ? 22 : 18} color={H ? (inward ? B.good : B.ink) : inward ? c.successText : c.inkMuted} strokeWidth={2.2} />
        </View>
        <Text style={[s.amount, { color: inward ? c.successText : c.ink }, H && { color: inward ? B.good : B.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{signedAmount(line)}</Text>
        <Text style={s.when}>{lineWhen(line)}</Text>
      </View>
      <Text style={s.body} numberOfLines={3}>{line.description || 'Ngân hàng không ghi nội dung'}</Text>
      {account ? <Text style={s.hint}>{account}</Text> : null}
    </View>
  );
}

/** The purposes of a line as big one-tap buttons, two per row, each in its own colour with one line saying what it means. */
export function PurposeGrid({ direction, value, onChange }: { direction: 'IN' | 'OUT'; value: string | null; onChange: (k: string) => void }) {
  return (
    <View style={s.grid} accessibilityRole="radiogroup" accessibilityLabel="Khoản này là gì?">
      {PURPOSES[direction].map(k => {
        const on = value === k;
        // H: one colour; a chosen answer is the main violet, the rest glass with ink words (anh Cường 02:44)
        const tint = H ? ONE_TINT : PURPOSE_TINT[k], offInk = H ? B.ink : tint.fg;
        const Glyph = PURPOSE_ICON[k];
        return (
          <AnimatedButton key={k} onPress={() => { hapticFeedback.selection(); onChange(k); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
            accessibilityLabel={`${LABEL_TEXT[k]}: ${LABEL_HINT[k]}`} style={[s.purpose, { backgroundColor: on ? tint.fg : KIEU_D ? tint.bg : tint.tile, borderColor: on ? tint.fg : tint.border }]}>
            <View style={s.purposeTop}>
              <Glyph size={20} color={on ? c.onNavy : offInk} strokeWidth={2} />
              <Text style={[s.purposeTitle, { color: on ? c.onNavy : offInk }]} numberOfLines={2}>{LABEL_TEXT[k]}</Text>
              {on ? <Check size={18} color={c.onNavy} strokeWidth={2.6} /> : null}
            </View>
            <Text style={[s.purposeHint, { color: on ? c.onNavy : c.inkMuted }]} numberOfLines={2}>{LABEL_HINT[k]}</Text>
          </AnimatedButton>
        );
      })}
    </View>
  );
}

/** "Chụp hóa đơn" after a line made a record: optional, never blocking; the record says "thiếu chứng từ" until a paper arrives. */
export function PaperOffer({ entryId, onAttached }: { entryId: string; onAttached?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const take = async (source: 'camera' | 'library') => {
    if (busy) return;
    setError(null);
    const pick = await pickReceiptPhoto(source);
    if (!pick) return;
    if ('error' in pick) { setError(pick.error); return; }
    setBusy(true);
    try {
      await attachPhoto(entryId, pick.uri);
      hapticFeedback.success(); setSent(true); onAttached?.();
    } catch (e) { setError(sendError(e, 'Chưa gửi được hóa đơn')); } finally { setBusy(false); }
  };
  if (sent) return <View style={s.okRow}><AnimatedCheck size={20} /><Text style={s.ok}>Đã gắn hóa đơn vào hồ sơ.</Text></View>;
  return (
    <View style={s.gapXs}>
      <View style={s.actions}>
        <Button title="Chụp hóa đơn" variant="secondary" size="sm" icon={<Camera size={18} color={c.ink} />} onPress={() => take('camera')} loading={busy} style={{ flex: 1 }}
          accessibilityLabel="Chụp hóa đơn cho khoản này (không bắt buộc)" />
        <Button title="Chọn ảnh" variant="ghost" size="sm" icon={<ImagePlus size={18} color={c.navy} />} onPress={() => take('library')} disabled={busy}
          accessibilityLabel="Chọn ảnh hóa đơn có sẵn trong máy" />
      </View>
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

type LineProps = {
  line: FeedLine; account?: string | null; choice: Choice; edited: boolean; busy: boolean; error?: string | null; settled?: { result: ConfirmResult; party: string | null };
  onChoice: (c: Choice) => void; onEdit: (on: boolean) => void; onPickParty: () => void; onConfirm: () => void;
};

/** One line waiting for a press: WAITING (choose what it is) or MACHINE (a rule says what it is: check, then confirm). */
export function LineCard({ line, account, choice, edited, busy, error, settled, onChoice, onEdit, onPickParty, onConfirm }: LineProps) {
  if (settled) {
    // shown only after the server answered: what the books now hold, and the optional paper
    const now = settledLine(line, settled.result);
    return (
      <Card style={s.gap} accessibilityLabel={`${signedAmount(line)}, ${doneWords({ ...now, entryTitle: null, entryParty: settled.party })}`}>
        <LineHead line={line} account={account} />
        <View style={s.okRow}><AnimatedCheck size={22} /><Text style={s.ok}>{doneWords({ ...now, entryTitle: null, entryParty: settled.party })}</Text></View>
        {now.entryId ? <>
          {now.missingPaper ? <Text style={s.hint}>Có hóa đơn thì chụp luôn; không có thì để sau, khoản hiện “thiếu chứng từ”.</Text> : null}
          <PaperOffer entryId={now.entryId} />
        </> : null}
      </Card>
    );
  }
  const machine = line.state === 'MACHINE' && !edited;
  const sug = line.suggestion;
  const problem = confirmProblem(line, choice, edited);
  const partyRow = takesParty(choice.classification);
  return (
    <Card style={s.gap}>
      <LineHead line={line} account={account} />
      {machine ? (
        <View style={s.machine}>
          <Text style={s.hint}>Máy nhận là</Text>
          <Text style={[s.strong, { color: H ? B.ink : PURPOSE_TINT[line.classification]?.fg ?? c.ink }]}>
            {LABEL_TEXT[line.classification] || 'Đã phân loại'}{sug?.party ? ` · ${sug.party.name}` : ''}{sug?.category && sug.category !== LABEL_TEXT[line.classification] ? ` · ${sug.category}` : ''}
          </Text>
        </View>
      ) : <>
        <Text style={s.question}>Khoản này là gì?</Text>
        <PurposeGrid direction={line.direction} value={choice.classification} onChange={k => onChoice({ ...choice, classification: k })} />
        {partyRow ? (
          <Pressable onPress={onPickParty} accessibilityRole="button" style={({ pressed }) => [s.party, pressed && s.pressed]}
            accessibilityLabel={choice.party ? `${needsParty(choice.classification) ? 'Người nhận tiền ứng' : 'Đối tác'}: ${choice.party.name}, bấm để đổi` : needsParty(choice.classification) ? 'Chọn người nhận tiền ứng' : 'Chọn đối tác (không bắt buộc)'}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.hint}>{needsParty(choice.classification) ? 'Người nhận tiền ứng (bắt buộc)' : 'Đối tác (không bắt buộc)'}</Text>
              <Text style={[s.strong, !choice.party && { color: needsParty(choice.classification) ? c.warningText : c.inkMuted }]} numberOfLines={1}>
                {choice.party ? choice.party.name : needsParty(choice.classification) ? 'Chọn người nhận tiền ứng' : 'Không có đối tác'}
              </Text>
              {choice.party && sug?.party?.id === choice.party.id ? <Text style={s.hint}>Máy tìm thấy tên này trong nội dung</Text> : null}
            </View>
            <Text style={[s.strong, { color: c.navy }]}>{choice.party ? 'Đổi' : 'Chọn'}</Text>
          </Pressable>
        ) : null}
        {line.state === 'WAITING' && sug?.pattern ? (
          <View style={s.remember}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.strong}>Lần sau tự nhận khoản giống thế này</Text>
              <Text style={s.hint}>Máy nhớ chữ “{sug.pattern}” trong nội dung. Bạn vẫn bấm xác nhận mỗi khoản.</Text>
            </View>
            <Switch value={choice.remember} onValueChange={v => { hapticFeedback.selection(); onChoice({ ...choice, remember: v }); }}
              accessibilityLabel="Lần sau tự nhận khoản giống thế này" trackColor={{ true: c.successText, false: c.borderControl }} />
          </View>
        ) : null}
      </>}
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      <View style={s.actions}>
        {line.state === 'MACHINE' ? <Button title={edited ? 'Thôi sửa' : 'Sửa'} variant="ghost" onPress={() => onEdit(!edited)} disabled={busy}
          accessibilityLabel={edited ? 'Thôi sửa, giữ như máy nhận' : 'Máy nhận chưa đúng: sửa khoản này'} /> : null}
        <Button title="Xác nhận" size="lg" style={{ flex: 1 }} onPress={onConfirm} loading={busy} disabled={!!problem}
          accessibilityLabel={problem ? `Xác nhận: ${problem}` : `Xác nhận ${signedAmount(line)}`} testID={`bank-confirm-${line.id}`} />
      </View>
      {problem && !error ? <Text style={s.hint}>{problem}</Text> : null}
    </Card>
  );
}

/** A settled line: what it became; the paper can still be added when the record has none. */
export function DoneRow({ line, account, onAttached }: { line: FeedLine; account?: string | null; onAttached: () => void }) {
  return (
    <Card style={s.gap} accessibilityLabel={`${signedAmount(line)}, ${doneWords(line)}`}>
      <LineHead line={line} account={account} />
      <Text style={s.doneText}>{doneWords(line)}</Text>
      {line.entryId && line.missingPaper ? <>
        <Chip label="Thiếu hóa đơn" tone="warn" />
        <PaperOffer entryId={line.entryId} onAttached={onAttached} />
      </> : null}
    </Card>
  );
}

function Section({ title, count, hint, children, right }: { title: string; count: number; hint: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={s.gap}>
      <Text style={s.section} accessibilityRole="header">{title} ({count})</Text>
      <Text style={s.hint}>{hint}</Text>
      {right}
      {children}
    </View>
  );
}

/**
 * Biến động ACB (07/11/2026). The accountant pays from their own ACB account on the ACB app; the movements arrive here by
 * themselves (SePay). Each one waits for ONE press: pick what it is (and who), "Xác nhận". The server makes the record from
 * the line in one transaction; "Đã ghi" shows only after it answered. The paper is optional. No balance anywhere.
 */
export default function BankFeedScreen({ navigation }: any) {
  const [me, setMe] = useState<{ id: string | null; role: string | null }>({ id: null, role: null });
  const [feed, setFeed] = useState<BankFeed | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [edited, setEdited] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [settled, setSettled] = useState<Record<string, { result: ConfirmResult; party: string | null }>>({});
  const [all, setAll] = useState<{ at: number; total: number } | null>(null);
  const [allNote, setAllNote] = useState<string | null>(null);
  const [picking, setPicking] = useState<FeedLine | null>(null);
  const [parties, setParties] = useState<FeedParty[] | null>(null);
  const [partyError, setPartyError] = useState(false);
  const [query, setQuery] = useState('');
  const [showAllDone, setShowAllDone] = useState(false);
  const inFlight = useRef(new Set<string>());

  const load = useCallback(async () => {
    let userId: string | null = null;
    try { const raw = await AsyncStorage.getItem('user'); const u = raw ? JSON.parse(raw) : null; userId = u?.id || null; setMe({ id: userId, role: u?.role ? String(u.role).toUpperCase() : null }); } catch {}
    const key = hubKey(userId, 'bankfeed');
    const kept = peek<BankFeed>(key);
    if (kept) setFeed(prev => prev ?? kept.value);
    try {
      const fresh = await share(key, () => getBankFeed());
      setFeed(fresh); setLoadError(null);
      // a line the server now has as settled shows in "Đã ghi"; keep the local success only for lines still listed as open
      setSettled(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => fresh.lines.some(l => l.id === id && l.state !== 'DONE'))));
    } catch (e) { setLoadError(e); } finally { setRefreshing(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const choiceOf = (l: FeedLine) => choices[l.id] ?? initialChoice(l);
  const setLineError = (id: string, text: string | null) => setErrors(prev => ({ ...prev, [id]: text }));

  /** Sends one line; the ids are the line's own (made once), so sending again is always safe. */
  const run = async (line: FeedLine, choice: Choice, isEdited: boolean): Promise<ConfirmResult> => {
    inFlight.current.add(line.id);
    setBusy(prev => ({ ...prev, [line.id]: true })); setLineError(line.id, null);
    try {
      const r = await confirmBankLine(line.id, confirmBody(line, choice, keeper.idsFor(line.id), isEdited));
      hapticFeedback.success();
      setSettled(prev => ({ ...prev, [line.id]: { result: r, party: takesParty(r.classification) ? choice.party?.name ?? null : null } }));
      return r;
    } catch (e) {
      setLineError(line.id, confirmErrorText(e) ?? sendError(e, 'Chưa xác nhận được'));
      if (errorCode(e) === 'ALREADY_RECONCILED') void load();
      throw e;
    } finally {
      inFlight.current.delete(line.id);
      setBusy(prev => ({ ...prev, [line.id]: false }));
    }
  };
  const confirmOne = (line: FeedLine) => {
    if (inFlight.current.has(line.id) || settled[line.id]) return;
    const choice = choiceOf(line), isEdited = !!edited[line.id];
    const problem = confirmProblem(line, choice, isEdited);
    if (problem) { setLineError(line.id, problem); return; }
    hapticFeedback.touch();
    run(line, choice, isEdited).catch(() => undefined);
  };

  const groups = groupFeed(feed?.lines ?? []);
  const openMachine = groups.machine.filter(l => !settled[l.id]);
  const confirmAll = async () => {
    if (all) return;
    const todo = openMachine.filter(l => !inFlight.current.has(l.id) && !confirmProblem(l, choiceOf(l), !!edited[l.id]));
    if (!todo.length) return;
    hapticFeedback.touch(); setAllNote(null);
    setAll({ at: 0, total: todo.length });
    const out = await confirmEach(todo, l => run(l, choiceOf(l), !!edited[l.id]), undefined, undefined, i => setAll({ at: i + 1, total: todo.length }));
    setAll(null);
    if (out.stopped) setAllNote('Mất kết nối giữa chừng. Bấm lại để làm tiếp: khoản đã ghi không bị ghi lần nữa.');
    else if (out.failed.length) setAllNote(`${out.failed.length} khoản chưa xác nhận được: xem lý do ở từng khoản.`);
  };

  const openParties = (line: FeedLine) => {
    hapticFeedback.touch(); setPicking(line); setQuery('');
    if (parties === null || partyError) {
      setPartyError(false);
      getQuickContext().then(list => setParties(list.map(p => ({ id: p.id, name: p.name })))).catch(() => { setPartyError(true); setParties(prev => prev ?? []); });
    }
  };
  const pickParty = (party: FeedParty | null) => {
    if (!picking) return;
    hapticFeedback.selection();
    setChoices(prev => ({ ...prev, [picking.id]: { ...choiceOf(picking), party } }));
    setLineError(picking.id, null);
    setPicking(null);
  };

  const accounts = feed?.accounts ?? [];
  const nameOf = (l: FeedLine) => (accounts.length > 1 ? accounts.find(a => a.id === l.accountId)?.name ?? null : null);
  const lineCard = (l: FeedLine) => (
    <LineCard key={l.id} line={l} account={nameOf(l)} choice={choiceOf(l)} edited={!!edited[l.id]} busy={!!busy[l.id]} error={errors[l.id]} settled={settled[l.id]}
      onChoice={ch => { setChoices(prev => ({ ...prev, [l.id]: ch })); setLineError(l.id, null); }}
      onEdit={on => { setEdited(prev => ({ ...prev, [l.id]: on })); if (!on) setChoices(prev => { const next = { ...prev }; delete next[l.id]; return next; }); }}
      onPickParty={() => openParties(l)} onConfirm={() => confirmOne(l)} />
  );
  const paperAdded = (id: string) => setFeed(prev => (prev ? { ...prev, lines: prev.lines.map(l => (l.id === id ? { ...l, missingPaper: false } : l)) } : prev));
  const waitingOpen = groups.waiting.filter(l => !settled[l.id]).length;
  const doneShown = showAllDone ? groups.done : groups.done.slice(0, DONE_SHOWN);
  const list = parties ? filterParties(parties, query) : [];
  const required = needsParty(picking ? choiceOf(picking).classification : null);

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="BankFeed" title="Biến động ACB" subtitle="Tiền ra vào tài khoản, tự về" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={c.navy} />}>
        {feed === null && !loadError ? <><Skeleton height={120} borderRadius={theme.radius.card} /><Skeleton height={220} borderRadius={theme.radius.card} /></>
          : feed === null ? <StateView kind="error" error={loadError} title={errorStatus(loadError) === 403 ? 'Bạn không xem được biến động tài khoản' : 'Chưa tải được biến động'} onRetry={() => void load()} />
          : !accounts.length ? <StateView kind="empty" title={noAccountText(me.role)} message="Khi chủ giao tài khoản ACB của bạn và nối tự động, mỗi khoản tiền ra vào sẽ tự hiện ở đây để bạn xác nhận." />
          : <>
            {H ? <Field hue={waitingOpen ? 'violet' : 'plain'}>
              <Text style={[T.giant, hs.figures, { color: B.hue[waitingOpen ? 'violet' : 'plain'].on }]}>{waitingOpen}</Text>
              <Text style={[T.title, { color: B.hue[waitingOpen ? 'violet' : 'plain'].on }]} accessibilityRole="header">Chờ xác nhận</Text>
            </Field> : null}
            {accounts.map(a => <AccountCard key={a.id} a={a} />)}
            <Text style={s.lead}>Chuyển tiền trên app ACB như bình thường. Mỗi khoản tự hiện ở đây: chọn khoản đó là gì rồi bấm Xác nhận. Không cần chụp màn hình ngân hàng.</Text>
            {loadError ? <Text style={s.error} accessibilityRole="alert">Chưa tải lại được, đang hiện danh sách lần trước. Kéo xuống để thử lại.</Text> : null}

            <Section title="Chờ xác nhận" count={waitingOpen} hint="Máy chưa hiểu nội dung: bạn chọn khoản này là gì.">
              {groups.waiting.length ? groups.waiting.map(lineCard)
                : <Card><View style={s.okRow}><AnimatedCheck size={22} /><Text style={s.ok}>Không còn khoản nào chờ xác nhận.</Text></View></Card>}
            </Section>

            <Section title="Máy đã nhận" count={openMachine.length} hint="Máy nhận theo quy tắc đã lưu. Xem lại rồi xác nhận; máy không tự ghi sổ khi chưa có người bấm."
              right={openMachine.length || all ? (
                <Button title={all ? `Đang xác nhận ${all.at}/${all.total}…` : `Xác nhận tất cả (${openMachine.length})`} size="lg" variant="outline" onPress={confirmAll} disabled={!!all}
                  accessibilityLabel={all ? `Đang xác nhận ${all.at} trên ${all.total}` : `Xác nhận tất cả ${openMachine.length} khoản máy đã nhận`} testID="bank-confirm-all" />
              ) : null}>
              {allNote ? <Text style={s.error} accessibilityRole="alert">{allNote}</Text> : null}
              {groups.machine.length ? groups.machine.map(lineCard)
                : <Card><Text style={s.hint}>Chưa có khoản nào máy tự nhận. Khi xác nhận, bật “Lần sau tự nhận” để máy học.</Text></Card>}
            </Section>

            <Section title="Đã ghi" count={groups.done.length} hint="Các khoản đã ghi sổ hoặc đã xác nhận trong 31 ngày gần nhất.">
              {groups.done.length ? doneShown.map(l => <DoneRow key={l.id} line={l} account={nameOf(l)} onAttached={() => paperAdded(l.id)} />)
                : <Card><Text style={s.hint}>Chưa có khoản nào.</Text></Card>}
              {groups.done.length > DONE_SHOWN && !showAllDone ? <Button title={`Xem thêm ${groups.done.length - DONE_SHOWN} khoản`} variant="ghost" onPress={() => setShowAllDone(true)} /> : null}
            </Section>
          </>}
      </ScrollView>

      <Sheet visible={!!picking} onClose={() => setPicking(null)} title={required ? 'Chọn người nhận tiền ứng' : 'Chọn đối tác'} closeLabel="Đóng chọn đối tác">
        <TextInput value={query} onChangeText={setQuery} placeholder="Tìm theo tên" placeholderTextColor={c.inkSubtle} style={s.search} autoCorrect={false} accessibilityLabel="Tìm đối tác theo tên" />
        <ScrollView style={s.sheetList} keyboardShouldPersistTaps="handled">
          {!required ? (
            <Pressable onPress={() => pickParty(null)} accessibilityRole="button" style={({ pressed }) => [s.option, pressed && s.pressed]} accessibilityLabel="Không có đối tác">
              <Text style={[s.strong, { color: c.inkMuted }]}>Không có đối tác</Text>
            </Pressable>
          ) : null}
          {parties === null ? <Text style={[s.hint, s.optionPad]}>Đang tải danh sách…</Text>
            : partyError ? <Text style={[s.error, s.optionPad]}>Chưa tải được danh sách đối tác. Đóng rồi mở lại để thử lại.</Text>
            : !list.length ? <Text style={[s.hint, s.optionPad]}>Không thấy tên này. Thêm đối tác trên web Kế toán rồi chọn lại.</Text>
            : list.map(p => {
              const on = picking ? choiceOf(picking).party?.id === p.id : false;
              return (
                <Pressable key={p.id} onPress={() => pickParty(p)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={p.name}
                  style={({ pressed }) => [s.option, pressed && s.pressed]}>
                  <Text style={[s.strong, { flex: 1 }]} numberOfLines={1}>{p.name}</Text>
                  {on ? <Check size={18} color={c.navy} strokeWidth={2.6} /> : null}
                </Pressable>
              );
            })}
        </ScrollView>
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: 120, gap: sp.s3 },
  gap: { gap: sp.sm },
  gapXs: { gap: sp.xs },
  lead: H ? { ...T.body, color: B.mute } : { ...t.dense, color: c.inkMuted },
  section: { ...t.sectionTitle, color: c.ink, marginTop: sp.sm },
  hint: { ...t.caption, color: c.inkMuted },
  body: { ...t.body, color: c.ink },
  strong: { ...t.bodyStrong, color: c.ink },
  error: { ...t.bodyStrong, color: c.dangerText },
  ok: { ...t.bodyStrong, color: c.successText, flex: 1 },
  okRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  doneText: { ...t.bodyStrong, color: c.successText },
  status: { flexDirection: 'row', alignItems: 'center', gap: sp.xs },
  statusText: { ...t.captionBold },
  // D: the wide figure face left no room beside the time (an eight-digit amount was cut), so the time takes the line below
  headRow: KIEU_D ? { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: sp.sm, rowGap: 2 } : { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  arrow: KIEU_D ? { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' } : { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  amount: H ? { ...T.title, fontVariant: ['tabular-nums'], flex: 1 } : { ...t.figure, flex: 1 },
  when: { ...t.caption, color: c.inkMuted, fontVariant: ['tabular-nums'], width: KIEU_D ? '100%' : undefined },
  question: { ...t.bodyStrong, color: c.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm },
  purpose: { flexBasis: '47%', flexGrow: 1, minHeight: 64, gap: 2, padding: sp.s3, borderRadius: inCard, borderWidth: KIEU_D ? 0 : 1 },
  purposeTop: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  purposeTitle: { ...t.bodyStrong, flex: 1 },
  purposeHint: { ...t.caption },
  machine: { gap: 2, padding: sp.s3, borderRadius: inCard, backgroundColor: c.surfaceSunken },
  // D: the row is a control on a mist card, so it takes the ground colour and keeps its edge
  party: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, minHeight: 56, padding: sp.s3, borderRadius: inCard, borderWidth: 1, borderColor: c.borderControl, backgroundColor: KIEU_D ? c.canvas : c.surface },
  pressed: { backgroundColor: c.surfaceSunken },
  remember: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, padding: sp.s3, borderRadius: inCard, backgroundColor: c.successTint },
  actions: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  search: { ...t.body, color: c.ink, minHeight: 52, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: sp.s3, backgroundColor: c.surface, marginBottom: sp.sm },
  // D: the sheet is the ground itself, so the list is one mist card and its rows are cut by a strip of the ground colour
  sheetList: KIEU_D ? { maxHeight: 420, borderRadius: theme.radius.card, backgroundColor: c.surface } : { maxHeight: 420, marginHorizontal: -sp.xl },
  option: KIEU_D ? { flexDirection: 'row', alignItems: 'center', gap: sp.sm, minHeight: 56, paddingHorizontal: sp.md, borderTopWidth: 3, borderTopColor: c.canvas }
    : { flexDirection: 'row', alignItems: 'center', gap: sp.sm, minHeight: 56, paddingHorizontal: sp.xl, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  optionPad: { paddingHorizontal: KIEU_D ? sp.md : sp.xl, paddingVertical: sp.s3 },
});

// H only (B270-3o): the count figures and the disc of money in or out
const hs = StyleSheet.create({
  figures: { fontVariant: ['tabular-nums'] },
  arrow: { width: 44, height: 44, borderRadius: 22 },
});
