import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable } from 'react-native';
import uuid from 'react-native-uuid';
import { Button, Card } from './ui';
import { theme, UI_KIEU } from '../theme';
import { MOI, Block, Key, Keys, Note, tx, look } from './desk/desk';
import { hapticFeedback } from '../utils/haptics';
import { sendError } from '../utils/receiptPhoto';
import { today } from '../accounting/today';
import type { LineParty } from '../accounting/quickLine';
import { KIND_CHOICES, lineContext, planQuickLine, type Answers, type Bank, type QuickRecord } from '../accounting/quickLinePlan';
import { getAdvanceEmployees } from '../api/salaryAdvance';
import {
  bankChoice, duplicateCheck, getCompanyBankAccounts, getQuickContext, groupDigits, PossibleDuplicate, QuickStep, recordQuickLine, STEP_TEXT,
} from '../api/accountingEntry';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): the card is a cell on the ground colour inside the hub's Thu chi block; what it understood is
// a tonal box inside that cell, with no outline.
const KIEU_D = UI_KIEU === 'd';
const EXAMPLES = ['chi 350k mua dầu tiền mặt', 'thu 5tr Hòa Bình chuyển khoản', 'nợ Minh Phát 5tr4 vật tư hạn 30/11', 'ứng 2tr cho An đi công trình'];
const dmy = (iso: string) => iso.split('-').reverse().join('/');
type Attempt = { record: QuickRecord; ids: { entryId: string; payId: string }; text: string };

/** What was saved, in the words of the web's confirmation: never "đã chuyển tiền", only what the books now say. */
export function doneText(r: QuickRecord, paid: boolean, waitingOwner = false) {
  const verb = r.kind === 'INCOME' ? 'thu' : r.kind === 'ADVANCE' ? 'đưa' : 'chi';
  const money = `${groupDigits(r.amount)} đ`;
  if (waitingOwner) return `Đã lưu “${r.title}” và gửi xin chi ${money}. Khoản này trên mức phải duyệt: chờ chủ công ty duyệt, rồi ghi tiền trong hồ sơ.`;
  const head = `Đã lưu và ghi nhận “${r.title}”`;
  if (r.kind === 'PAYABLE' || r.kind === 'RECEIVABLE') return `${head}: ${r.kind === 'PAYABLE' ? 'công ty còn phải trả' : 'khách còn phải trả'} ${money}, hạn ${dmy(r.dueDate)}.`;
  if (paid) return `${head}, đã ghi lần ${verb} ${money} (${r.method === 'BANK' ? 'chuyển khoản' : 'tiền mặt'}).`;
  return `${head} ${money}. Chưa ghi tiền: khi tiền đã đi hoặc về, ghi tiền trong hồ sơ.`;
}

/**
 * "Ghi nhanh" on the accountant's Kế toán hub (làm lại Kế toán, đợt 5): the person types one line as they would say it; the
 * card shows what it understood and asks at most one question at a time, with one-tap answers. A ready line is saved with
 * the quick entry's own steps and ids made once per line (a second press, or "Ghi tiếp" after a dropped connection, never
 * writes twice). Reads here: partners, employees, company bank accounts, the duplicate warning.
 */
export default function QuickLineCard({ navigation }: { navigation: { navigate: (screen: string, params?: object) => void } }) {
  const [text, setText] = useState('');
  const [answers, setAnswers] = useState<Answers>({});
  const [parties, setParties] = useState<LineParty[]>([]);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [bank, setBank] = useState<Bank>(null);
  const [dups, setDups] = useState<PossibleDuplicate[]>([]);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<QuickStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ entryId: string; text: string } | null>(null);
  const loaded = useRef(false);
  const inFlight = useRef(false);

  // what a line is understood against: loaded once, on first use (reads only)
  const loadContext = () => {
    if (loaded.current) return;
    loaded.current = true;
    getQuickContext().then(setParties).catch(() => undefined);
    getAdvanceEmployees().then(list => setPeople(list.map(p => ({ id: p.id, name: p.name })))).catch(() => undefined);
    getCompanyBankAccounts().then(a => setBank(bankChoice(a))).catch(() => setBank({ state: 'none' }));
  };

  const plan = useMemo(() => planQuickLine(text, lineContext(parties, people), answers, bank, today()), [text, answers, parties, people, bank]);
  const ready = plan.state === 'ready' ? plan : null;

  // "Có thể đã nhập rồi": the web's duplicate check, a warning only
  const r = ready?.record;
  useEffect(() => {
    if (!r || !(r.partyId || r.party)) { setDups([]); return; }
    let live = true;
    const timer = setTimeout(() => { duplicateCheck(r).then(d => { if (live) setDups(d); }).catch(() => undefined); }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [r?.amount, r?.date, r?.partyId, r?.party]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (value: string) => { setText(value); setAnswers({}); setDone(null); };
  const run = async (a: Attempt) => {
    setBusy(true); setError(null);
    try {
      const out = await recordQuickLine(a.record, a.ids, setStep);
      hapticFeedback.success();
      setDone({ entryId: out.entryId, text: doneText(a.record, out.paid, out.waitingOwner) });
      setAttempt(null); inFlight.current = false;
      setText(current => (current === a.text ? '' : current)); setAnswers({});
    } catch (e) {
      setError(sendError(e, 'Không gửi được'));
    } finally { setBusy(false); setStep(null); }
  };
  const record = () => {
    // one press per line: the ids are made here once; a pending line must be finished (or dropped) first
    if (!ready || inFlight.current) return;
    inFlight.current = true;
    hapticFeedback.touch();
    const a: Attempt = { record: ready.record, ids: { entryId: String(uuid.v4()), payId: String(uuid.v4()) }, text };
    setAttempt(a); setDone(null);
    void run(a);
  };
  const drop = () => { setAttempt(null); setError(null); inFlight.current = false; };
  const kindLabel = (k: string | null) => KIND_CHOICES.find(x => x.kind === k)?.label;
  const line = plan.state === 'empty' ? null : plan.line;

  // Hướng mới (B270-3, components/desk): the line to type, then what was understood in one ruled box; every answer and the
  // record button are keys. Same steps and ids as below.
  if (MOI) return (
    <Block>
      <Text style={tx.strong} accessibilityRole="header">Ghi nhanh</Text>
      <Text style={tx.mute}>Gõ như khi nói. Hệ thống điền phần còn lại; bạn xem lại rồi bấm Ghi.</Text>
      <TextInput value={text} onFocus={loadContext} onChangeText={change} onSubmitEditing={record} returnKeyType="send" blurOnSubmit={false}
        maxLength={300} autoCorrect={false} placeholder="Ví dụ: chi 350k mua dầu tiền mặt" placeholderTextColor={look.mute}
        style={tx.input} accessibilityLabel="Ghi nhanh một khoản" testID="quick-line-input" />
      {!text && !attempt ? (
        <View style={s.keyList} accessibilityLabel="Câu mẫu">
          {EXAMPLES.map(ex => <Key key={ex} small label={ex} onPress={() => { loadContext(); change(ex); }} a11y={`Câu mẫu: ${ex}`} />)}
        </View>
      ) : null}

      {plan.state === 'salary-advance' ? (
        <Note title={`Ứng lương${plan.person ? ` cho ${plan.person.name}` : ''}${plan.amount ? ` · ${groupDigits(plan.amount)} đ` : ''}`}
          text="Ứng lương có màn riêng: chọn nhân viên, nhập tiền, xác nhận một lần; tự trừ vào lương.">
          <Key label="Mở Ứng lương" onPress={() => navigation.navigate('AdvancePay')} />
        </Note>
      ) : null}

      {plan.state === 'ask' || plan.state === 'ready' ? (
        <Note>
          <View style={s.top} accessibilityLiveRegion="polite">
            {kindLabel(plan.kind) ? <Text style={tx.strong}>{kindLabel(plan.kind)}</Text> : null}
            <Text style={tx.amount}>{line?.amount ? `${groupDigits(line.amount)} đ` : '— đ'}</Text>
          </View>
          {plan.state === 'ready' ? plan.facts.map(([k, v]) => (
            <View key={k} style={s.fact}><Text style={[tx.mute, s.factKeyWide]}>{k}</Text><Text style={[tx.body, s.factGrow]}>{v}</Text></View>
          )) : null}
          {plan.state === 'ask' ? <>
            <Text style={tx.strong} accessibilityRole="alert">{plan.question.text}</Text>
            {plan.question.choices.length ? (
              <View style={s.keyList}>
                {plan.question.choices.map(ch => <Key key={ch.label} label={ch.label} onPress={() => setAnswers({ ...answers, ...ch.answer })} />)}
              </View>
            ) : null}
          </> : null}
          {dups.length ? <Note text={`Có thể đã nhập rồi: ${dups.map(d => `${d.title} (${groupDigits(String(d.amount))} đ, ${dmy(String(d.date).slice(0, 10))}, ${d.creatorName})`).join('; ')}. Nếu là khoản khác, vẫn ghi được.`} /> : null}
          {plan.state === 'ready' ? <>
            <Text style={tx.mute}>
              {plan.learned.length ? `Tự điền: ${plan.learned.join(', ')}. ` : ''}Bấm Ghi: hệ thống lưu, ghi nhận{plan.record.paid ? ' và ghi tiền' : ''} như màn Ghi khoản. Chưa có chứng từ thì khoản hiện “thiếu chứng từ”, chụp bổ sung sau.
            </Text>
            <Key big tone="main" label={`Ghi ${groupDigits(plan.record.amount)} đ`} onPress={record} disabled={!!attempt} loading={busy} haptic={false}
              a11y={`Ghi ${groupDigits(plan.record.amount)} đồng`} testID="quick-line-record" />
          </> : null}
        </Note>
      ) : null}

      {busy && step ? <Text style={tx.mute} accessibilityLiveRegion="polite">{STEP_TEXT[step]}…</Text> : null}
      {attempt && error ? (
        <Note>
          <Text style={tx.bad} accessibilityRole="alert">Chưa ghi xong “{attempt.text}”: {error}</Text>
          <Text style={tx.mute}>Bấm Ghi tiếp: hệ thống làm tiếp từ bước còn thiếu, không ghi hai lần.</Text>
          <Keys>
            <Key label="Bỏ" onPress={drop} a11y="Bỏ khoản chưa ghi xong" />
            <Key tone="main" label="Ghi tiếp" onPress={() => void run(attempt)} loading={busy} a11y="Ghi tiếp khoản chưa ghi xong" />
          </Keys>
        </Note>
      ) : null}
      {done ? (
        <Note>
          <Text style={tx.good} accessibilityRole="alert">{done.text}</Text>
          <Key label="Mở hồ sơ" onPress={() => navigation.navigate('EntryDetail', { id: done.entryId })} />
        </Note>
      ) : null}
    </Block>
  );

  return (
    <Card style={[s.gap, KIEU_D && s.cell]}>
      <Text style={s.title} accessibilityRole="header">Ghi nhanh</Text>
      <Text style={s.hint}>Gõ như khi nói. Hệ thống điền phần còn lại; bạn xem lại rồi bấm Ghi.</Text>
      <TextInput value={text} onFocus={loadContext} onChangeText={change} onSubmitEditing={record} returnKeyType="send" blurOnSubmit={false}
        maxLength={300} autoCorrect={false} placeholder="Ví dụ: chi 350k mua dầu tiền mặt" placeholderTextColor={c.inkSubtle}
        style={s.input} accessibilityLabel="Ghi nhanh một khoản" testID="quick-line-input" />
      {!text && !attempt ? (
        <View style={s.chips} accessibilityLabel="Câu mẫu">
          {EXAMPLES.map(x => (
            <Pressable key={x} onPress={() => { loadContext(); change(x); }} accessibilityRole="button" accessibilityLabel={`Câu mẫu: ${x}`} style={({ pressed }) => [s.chip, pressed && s.pressed]}>
              <Text style={s.chipText}>{x}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {plan.state === 'salary-advance' ? (
        <View style={s.box}>
          <Text style={s.strong}>Ứng lương{plan.person ? ` cho ${plan.person.name}` : ''}{plan.amount ? ` · ${groupDigits(plan.amount)} đ` : ''}</Text>
          <Text style={s.hint}>Ứng lương có màn riêng: chọn nhân viên, nhập tiền, xác nhận một lần; tự trừ vào lương.</Text>
          <Button title="Mở Ứng lương" variant="secondary" onPress={() => navigation.navigate('AdvancePay')} />
        </View>
      ) : null}

      {plan.state === 'ask' || plan.state === 'ready' ? (
        <View style={s.box} accessibilityLiveRegion="polite">
          <View style={s.top}>
            {kindLabel(plan.kind) ? <Text style={s.kind}>{kindLabel(plan.kind)}</Text> : null}
            <Text style={s.amount}>{line?.amount ? `${groupDigits(line.amount)} đ` : '— đ'}</Text>
          </View>
          {plan.state === 'ready' ? plan.facts.map(([k, v]) => (
            <View key={k} style={s.fact}><Text style={s.factKey}>{k}</Text><Text style={s.factValue}>{v}</Text></View>
          )) : null}
          {plan.state === 'ask' ? <>
            <Text style={s.question} accessibilityRole="alert">{plan.question.text}</Text>
            {plan.question.choices.length ? (
              <View style={s.chips}>
                {plan.question.choices.map(ch => (
                  <Pressable key={ch.label} onPress={() => setAnswers({ ...answers, ...ch.answer })} accessibilityRole="button" accessibilityLabel={ch.label} style={({ pressed }) => [s.answer, pressed && s.pressed]}>
                    <Text style={s.answerText}>{ch.label}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </> : null}
          {dups.length ? <Text style={s.warn}>Có thể đã nhập rồi: {dups.map(d => `${d.title} (${groupDigits(String(d.amount))} đ, ${dmy(String(d.date).slice(0, 10))}, ${d.creatorName})`).join('; ')}. Nếu là khoản khác, vẫn ghi được.</Text> : null}
          {plan.state === 'ready' ? <>
            <Text style={s.hint}>
              {plan.learned.length ? `Tự điền: ${plan.learned.join(', ')}. ` : ''}Bấm Ghi: hệ thống lưu, ghi nhận{plan.record.paid ? ' và ghi tiền' : ''} như màn Ghi khoản. Chưa có chứng từ thì khoản hiện “thiếu chứng từ”, chụp bổ sung sau.
            </Text>
            <Button title={`Ghi ${groupDigits(plan.record.amount)} đ`} size="lg" onPress={record} disabled={!!attempt} loading={busy}
              accessibilityLabel={`Ghi ${groupDigits(plan.record.amount)} đồng`} testID="quick-line-record" />
          </> : null}
        </View>
      ) : null}

      {busy && step ? <Text style={s.hint} accessibilityLiveRegion="polite">{STEP_TEXT[step]}…</Text> : null}
      {attempt && error ? (
        <View style={s.box}>
          <Text style={s.error} accessibilityRole="alert">Chưa ghi xong “{attempt.text}”: {error}</Text>
          <Text style={s.hint}>Bấm Ghi tiếp: hệ thống làm tiếp từ bước còn thiếu, không ghi hai lần.</Text>
          <View style={s.actions}>
            <Button title="Bỏ" variant="ghost" onPress={drop} style={{ flex: 1 }} accessibilityLabel="Bỏ khoản chưa ghi xong" />
            <Button title="Ghi tiếp" onPress={() => void run(attempt)} loading={busy} style={{ flex: 2 }} accessibilityLabel="Ghi tiếp khoản chưa ghi xong" />
          </View>
        </View>
      ) : null}
      {done ? (
        <View style={s.box}>
          <Text style={s.ok} accessibilityRole="alert">{done.text}</Text>
          <Button title="Mở hồ sơ" variant="secondary" onPress={() => navigation.navigate('EntryDetail', { id: done.entryId })} />
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  gap: { gap: sp.sm },
  cell: { backgroundColor: c.canvas, borderColor: c.canvas },
  title: { ...t.sectionTitle, color: c.ink },
  hint: { ...t.caption, color: c.inkMuted },
  strong: { ...t.bodyStrong, color: c.ink },
  input: { ...t.body, color: c.ink, minHeight: 52, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: sp.s3, backgroundColor: c.surface },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: sp.s3, borderRadius: theme.radius.control, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: c.surface },
  chipText: { ...t.caption, color: c.ink },
  pressed: { backgroundColor: c.surfaceSunken },
  box: { gap: sp.sm, padding: sp.s3, borderRadius: theme.radius.control, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: KIEU_D ? c.surface : c.canvas },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: sp.sm },
  kind: { ...t.bodyStrong, color: c.navy },
  amount: { ...t.sectionTitle, color: c.ink, fontVariant: ['tabular-nums'] },
  fact: { flexDirection: 'row', gap: sp.sm },
  factKey: { ...t.caption, color: c.inkMuted, width: 112 },
  factValue: { ...t.body, color: c.ink, flex: 1 },
  question: { ...t.bodyStrong, color: c.warningText },
  answer: { minHeight: 44, justifyContent: 'center', paddingHorizontal: sp.s3, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.borderControl, backgroundColor: KIEU_D ? c.canvas : c.surface },
  answerText: { ...t.bodyStrong, color: c.ink },
  warn: { ...t.body, color: c.warningText, backgroundColor: c.warningTint, padding: sp.s3, borderRadius: theme.radius.control },
  error: { ...t.bodyStrong, color: c.dangerText },
  ok: { ...t.bodyStrong, color: c.successText },
  actions: { flexDirection: 'row', gap: sp.sm },
  keyList: { gap: 10 },
  factKeyWide: { width: 124 },
  factGrow: { flex: 1 },
});
