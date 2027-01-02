import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Camera } from 'lucide-react-native';
import { Button } from '../ui';
import { theme, UI_KIEU } from '../../theme';
import { roleGroups } from '../../navigation/roleGroups';
import { dueLabel, type AssignedTask } from '../../api/tasks';
import { vnd } from '../../api/finance';
import { GpsProblemCard, gpsCardOf, type Todo } from './HomeDashboard';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270): the screen's one filled action is the pearl in the pinned block, so a task's own button is the
// pale lime tonal pill (ink words and icon); the other looks keep the filled button, its icon in the button's own words colour.
const TASK = UI_KIEU === 'd' ? 'secondary' as const : 'accent' as const, TASK_ICON = UI_KIEU === 'd' ? c.ink : theme.brand.onCoral;
const STATUS: Record<string, string> = { ACTIVE: 'Đang trong ca', ON_BREAK: 'Đang tạm rời', OVERTIME: 'Đang tăng ca', ENDED: 'Đã hết ca' };
export type GonMoney = { in: number; out: number; cash: number | null };
export type GonNeeds = { untagged: number; untaggedDay?: string | null; asks: number; advances: number; papers: number; missing: number; tasks: number };
export type HomeGonProps = {
  role?: string | null; name: string; status: string; elapsed: string; hours: string; online: boolean; pending: number; gpsOff: boolean;
  /** Hướng H: the shift has just started while Hôm nay is up (look/bloomVui useJustStarted); the look may cheer. */
  justStarted?: boolean;
  /** B251 L1: what keeps background GPS off during the shift; one red card with the one button that fixes it */
  gpsProblem?: 'permission' | 'services' | 'stopped' | null; onFixGps?: () => void;
  tasks: AssignedTask[] | null; todos: Todo[] | null; money?: GonMoney | null; needs?: GonNeeds | null;
  /** the pinned stub is on screen: it carries the hours, the state and the one shift button, so the page does not repeat them */
  stub: boolean;
  /** vòng 2 (C4): after the shift, today's report already written from the day; one tap sends it */
  report?: { text: string; state: 'idle' | 'busy' | 'sent' | 'error' } | null;
  onSendReport?: (text: string) => void;
  onNavigate: (route: string, params?: object) => void;
};

/**
 * Hôm nay, rút gọn (B240f). Staff and office: at most three of today's tasks, each with one button;
 * office also gets Chụp giấy tờ. Their shift lives only in the stub HomeScreen pins in the thumb zone (hours, state, the one
 * button). The accountant: today's money in full, then "Cần làm" with the most urgent first and one button a row; the
 * shift is one line here while the stub is away (it comes back to start or to end the shift).
 */
export default function HomeGon(p: HomeGonProps) {
  const g = roleGroups(p.role);
  const accountant = g.includes('accounting');
  const first = p.name.trim().split(' ').at(-1) || p.name;
  const state = `${STATUS[p.status] || 'Chưa vào ca'}${STATUS[p.status] && p.status !== 'ENDED' ? ` · ${p.elapsed}` : ''}`;
  const gpsCard = gpsCardOf(p.status, p.gpsProblem);
  // pending leave is not news (B247 records it at once); open tasks are on the Việc tab (the accountant takes none, NV1);
  // the daily report: field-only staff get only the written report after the shift, office keeps the reminder until then
  const todos = (p.todos || []).filter(x => x.key !== 'leave' && x.key !== 'tasks' &&(x.key !== 'report' || (g.some(r => r !== 'field') && (accountant || !p.report))));
  const todoRows = todos.map(x => <Row key={x.key} title={x.title} sub={x.sub} button="Mở" onPress={() => p.onNavigate(x.route)} />);
  return (
    <View style={s.page}>
      <Text style={s.hello} accessibilityRole="header">Chào {first}</Text>
      {gpsCard ? <GpsProblemCard card={gpsCard} onFix={p.onFixGps} /> : null}
      {!p.online ? <Text style={s.problem}>Chưa có mạng{p.pending ? ` · ${p.pending} mục chờ gửi` : ''}</Text>
        : p.gpsOff && !gpsCard ? <Pressable onPress={() => p.onNavigate('TrackingTab')} accessibilityRole="button" style={s.problemTap}><Text style={s.problem}>Chưa bật vị trí. Chạm để bật.</Text></Pressable> : null}
      {accountant ? (
        <>
          {!p.stub ? (
            <Pressable style={s.line} onPress={() => p.onNavigate('TrackingTab')} accessibilityRole="button" accessibilityLabel={`Ca ${p.hours}, ${state}. Mở Ca làm`}>
              <Text style={s.lineText} numberOfLines={2}>Ca {p.hours} · {state}</Text>
            </Pressable>
          ) : null}
          <View style={s.card}>
            <Text style={s.cardTitle}>Dòng tiền hôm nay</Text>
            {p.money ? (
              <>
                <Money label="Thu" value={`+${vnd(p.money.in)}`} tone={c.successText} />
                <Money label="Chi" value={`−${vnd(p.money.out)}`} />
                {p.money.cash != null ? <Money label="Tiền mặt còn" value={vnd(p.money.cash)} /> : null}
              </>
            ) : <Text style={s.muted}>{p.money === null ? 'Chưa tải được, kéo xuống để thử lại.' : 'Đang tải…'}</Text>}
          </View>
          <Text style={s.section}>Cần làm</Text>
          {p.needs ? (
            <View style={s.gap}>
              {/* most urgent first: people waiting for their money, then bank lines, then papers */}
              {p.needs.asks ? <Row title={`${p.needs.asks} đề nghị ứng lương chờ duyệt`} button="Duyệt" main onPress={() => p.onNavigate('AdvancePay')} /> : null}
              {p.needs.advances ? <Row title={`${p.needs.advances} khoản ứng lương chờ chuyển`} button="Chuyển" main onPress={() => p.onNavigate('AdvancePay')} /> : null}
              {p.needs.untagged ? <Row title={`${p.needs.untagged} dòng ACB chưa phân loại`} button="Phân loại" main onPress={() => p.onNavigate('FlowTab', { filter: 'untagged', ...(p.needs?.untaggedDay ? { day: p.needs.untaggedDay } : {}) })} /> : null}
              {p.needs.papers ? <Row title={`${p.needs.papers} giấy tờ máy đã đọc chờ xác nhận`} button="Xác nhận" main onPress={() => p.onNavigate('ConfirmPapers')} /> : null}
              {p.needs.missing ? <Row title={`${p.needs.missing} chứng từ còn thiếu`} button="Mở" onPress={() => p.onNavigate('Documents')} /> : null}
              {p.needs.tasks ? <Row title={`${p.needs.tasks} việc kế toán khác`} button="Mở" onPress={() => p.onNavigate('Finance')} /> : null}
              {todoRows}
              {!Object.values(p.needs).some(Boolean) && !todoRows.length ? <Text style={s.muted}>Không còn việc cần làm.</Text> : null}
            </View>
          ) : <Text style={s.muted}>Đang tải…</Text>}
        </>
      ) : (
        <>
          {p.report ? (
            <View style={s.card}>
              <Text style={s.cardTitle}>Báo cáo hôm nay</Text>
              <Text style={s.reportText}>{p.report.text}</Text>
              {p.report.state === 'sent' ? <Text style={s.sent} accessibilityRole="alert">Đã gửi báo cáo hôm nay.</Text>
                : <Button title="Gửi báo cáo" variant="accent" size="lg" pearl={UI_KIEU === 'd'} loading={p.report.state === 'busy'} onPress={() => p.onSendReport?.(p.report!.text)} />}
              {p.report.state === 'error' ? <Text style={s.problem} accessibilityRole="alert">Chưa gửi được. Kiểm tra mạng rồi bấm lại.</Text> : null}
            </View>
          ) : null}
          {g.includes('office') ? (
            <Button title="Chụp giấy tờ" variant="accent" size="lg" icon={<Camera size={24} color={theme.brand.onCoral} />} onPress={() => p.onNavigate('ScanPaper')}
              accessibilityHint="Máy đọc giấy và tự xếp đúng loại" style={s.scan} />
          ) : null}
          <Text style={s.section}>Việc của tôi</Text>
          {p.tasks === null ? <Text style={s.muted}>Đang tải…</Text>
            : !p.tasks.length ? <Text style={s.muted}>Hôm nay chưa có việc được giao.</Text>
            : p.tasks.slice(0, 3).map(task => (
              <View key={task.id} style={s.task}>
                <Text style={s.taskTitle} numberOfLines={2}>{task.name}</Text>
                {task.dueAt ? <Text style={s.taskDue}>{dueLabel({ status: task.status, dueAt: task.dueAt })}</Text> : null}
                <Button title={task.requirePhoto ? 'Chụp ảnh xong việc' : 'Xong'} variant={TASK} size="lg" icon={task.requirePhoto ? <Camera size={22} color={TASK_ICON} /> : undefined}
                  onPress={() => p.onNavigate('TaskDetail', { task, finish: Date.now() })} accessibilityLabel={`Xong việc ${task.name}`} />
              </View>
            ))}
          {p.tasks && p.tasks.length > 3 ? <Button title={`Xem cả ${p.tasks.length} việc`} variant="secondary" size="lg" onPress={() => p.onNavigate('TasksTab')} /> : null}
          {todoRows.length ? <View style={s.gap}>{todoRows}</View> : null}
        </>
      )}
    </View>
  );
}

/** One money line: the label left, the whole amount right (wraps under the label rather than being cut). */
function Money({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return <View style={s.money}><Text style={s.moneyLabel}>{label}</Text><Text style={[s.moneyValue, tone ? { color: tone } : null]}>{value}</Text></View>;
}
function Row({ title, sub, button, main, onPress }: { title: string; sub?: string; button: string; main?: boolean; onPress: () => void }) {
  return (
    <View style={s.row}>
      <View style={s.rowText}><Text style={s.rowTitle}>{title}</Text>{sub ? <Text style={s.muted}>{sub}</Text> : null}</View>
      <Button title={button} variant={main ? 'accent' : 'secondary'} onPress={onPress} accessibilityLabel={`${button}: ${title}`} />
    </View>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: sp.md, paddingTop: sp.md, gap: sp.s3 },
  hello: { ...t.pageTitle, color: c.ink },
  gap: { gap: sp.s3 },
  scan: { minHeight: 80 },
  section: { ...t.sectionTitle, color: c.ink, marginTop: sp.sm },
  task: { backgroundColor: c.surface, borderRadius: theme.radius.card, padding: sp.md, gap: sp.xs },
  taskTitle: { ...t.bodyStrong, fontSize: 21, lineHeight: 28, color: c.ink },
  taskDue: { ...t.bodyLg, color: c.inkMuted },
  line: { justifyContent: 'center', backgroundColor: c.surface, borderRadius: theme.radius.card, paddingHorizontal: sp.md, paddingVertical: sp.sm, minHeight: 56 },
  lineText: { ...t.bodyLg, color: c.ink },
  problem: { ...t.bodyStrong, color: c.warningText },
  problemTap: { minHeight: 48, justifyContent: 'center' },
  card: { backgroundColor: c.surface, borderRadius: theme.radius.card, padding: sp.md, gap: sp.sm },
  cardTitle: { ...t.sectionTitle, color: c.ink },
  reportText: { ...t.bodyLg, color: c.ink },
  sent: { ...t.bodyStrong, fontSize: 19, color: c.successText },
  money: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: sp.s3 },
  moneyLabel: { ...t.bodyLg, color: c.inkMuted },
  moneyValue: { ...t.figure, color: c.ink, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s3, backgroundColor: c.surface, borderRadius: theme.radius.card, padding: sp.s3, minHeight: 64 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { ...t.bodyLg, color: c.ink },
  muted: { ...t.bodyLg, color: c.inkMuted },
});
