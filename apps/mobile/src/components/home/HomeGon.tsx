import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Camera } from 'lucide-react-native';
import { Button } from '../ui';
import { theme, slab } from '../../theme';
import { roleGroups } from '../../navigation/roleGroups';
import { dueLabel, type AssignedTask } from '../../api/tasks';
import { vnd } from '../../api/finance';
import type { Todo } from './HomeDashboard';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
const STATUS: Record<string, string> = { ACTIVE: 'Đang trong ca', ON_BREAK: 'Đang tạm rời', OVERTIME: 'Đang tăng ca', ENDED: 'Đã hết ca' };
export type GonMoney = { in: number; out: number; cash: number | null };
export type GonNeeds = { untagged: number; advances: number; papers: number; missing: number; tasks: number };
export type HomeGonProps = {
  role?: string | null; name: string; status: string; elapsed: string; hours: string; online: boolean; pending: number; gpsOff: boolean;
  tasks: AssignedTask[] | null; todos: Todo[] | null; money?: GonMoney | null; needs?: GonNeeds | null;
  onNavigate: (route: string, params?: object) => void;
};

/**
 * Hôm nay, rút gọn (đề xuất B240f, chưa duyệt). Staff and office: the shift card, then at most three of today's tasks with
 * their "Xong" button; office also gets Chụp giấy tờ. The accountant: one shift line, today's money, then "Cần làm" with one
 * button a row. The one shift button (vào ca, check-in, kết thúc) is the stub HomeScreen pins above the tab bar.
 */
export default function HomeGon(p: HomeGonProps) {
  const g = roleGroups(p.role);
  const accountant = g.includes('accounting');
  const first = p.name.trim().split(' ').at(-1) || p.name;
  const state = `${STATUS[p.status] || 'Chưa vào ca'}${STATUS[p.status] && p.status !== 'ENDED' ? ` · ${p.elapsed}` : ''}`;
  const problem = !p.online ? `Chưa có mạng${p.pending ? ` · ${p.pending} mục chờ gửi` : ''}` : p.gpsOff ? 'Chưa bật vị trí: mở Ca làm để bật' : null;
  // the accountant has no Việc tab, so "Công việc đang mở" stays in Cần làm; only field-only staff drop the daily report
  const todos = (p.todos || []).filter(x => (x.key !== 'tasks' || accountant) && (x.key !== 'report' || g.some(r => r !== 'field')));
  const todoRows = todos.map(x => <Row key={x.key} title={x.title} sub={x.sub} button="Mở" onPress={() => p.onNavigate(x.route)} />);
  return (
    <View style={s.page}>
      <Text style={s.hello} accessibilityRole="header">Chào {first}</Text>
      {accountant ? (
        <>
          <View style={s.line}>
            <Text style={s.lineText} numberOfLines={2}>Ca {p.hours} · {state}</Text>
            <Button title="Chi tiết ca" variant="ghost" onPress={() => p.onNavigate('TrackingTab')} />
          </View>
          {problem ? <Text style={s.problem}>{problem}</Text> : null}
          <View style={s.card}>
            <Text style={s.cardTitle}>Dòng tiền hôm nay</Text>
            {p.money ? (
              <View style={s.figures}>
                <Figure label="Thu" value={`+${vnd(p.money.in)}`} tone={c.successText} />
                <Figure label="Chi" value={`−${vnd(p.money.out)}`} />
                {p.money.cash != null ? <Figure label="Tiền mặt còn" value={vnd(p.money.cash)} /> : null}
              </View>
            ) : <Text style={s.muted}>{p.money === null ? 'Chưa tải được, kéo xuống để thử lại.' : 'Đang tải…'}</Text>}
            <Button title="Xem dòng tiền" variant="secondary" size="lg" onPress={() => p.onNavigate('FlowTab')} />
          </View>
          <Text style={s.section}>Cần làm</Text>
          {p.needs ? (
            <View style={s.gap}>
              {p.needs.papers ? <Row title={`${p.needs.papers} giấy tờ máy đã đọc chờ xác nhận`} button="Xác nhận" main onPress={() => p.onNavigate('ConfirmPapers')} /> : null}
              {p.needs.untagged ? <Row title={`${p.needs.untagged} dòng ACB chưa phân loại`} button="Phân loại" main onPress={() => p.onNavigate('FlowTab', { filter: 'untagged' })} /> : null}
              {p.needs.advances ? <Row title={`${p.needs.advances} khoản ứng lương chờ chuyển`} button="Chuyển" main onPress={() => p.onNavigate('AdvancePay')} /> : null}
              {p.needs.missing ? <Row title={`${p.needs.missing} chứng từ còn thiếu`} button="Mở" onPress={() => p.onNavigate('Documents')} /> : null}
              {p.needs.tasks ? <Row title={`${p.needs.tasks} việc kế toán khác`} button="Mở" onPress={() => p.onNavigate('Finance')} /> : null}
              {todoRows}
              {!Object.values(p.needs).some(Boolean) && !todoRows.length ? <Text style={s.muted}>Không còn việc cần làm.</Text> : null}
            </View>
          ) : <Text style={s.muted}>Đang tải…</Text>}
        </>
      ) : (
        <>
          <View style={s.shift}>
            <Text style={s.shiftLabel}>Ca hôm nay</Text>
            <Text style={s.hours} numberOfLines={1} adjustsFontSizeToFit>{p.hours}</Text>
            <Text style={s.state}>{state}</Text>
            {problem ? <Text style={s.problemOnSlab}>{problem}</Text> : null}
            <Button title="Chi tiết ca" variant="onDark" onPress={() => p.onNavigate('TrackingTab')} style={s.detail} />
          </View>
          {g.includes('office') ? (
            <Button title="Chụp giấy tờ" variant="accent" size="lg" icon={<Camera size={24} color={slab.onPlate} />} onPress={() => p.onNavigate('ScanPaper')}
              accessibilityHint="Máy đọc giấy và tự xếp đúng loại" style={s.scan} />
          ) : null}
          <Text style={s.section}>Việc của tôi</Text>
          {p.tasks === null ? <Text style={s.muted}>Đang tải…</Text>
            : !p.tasks.length ? <Text style={s.muted}>Hôm nay chưa có việc được giao.</Text>
            : p.tasks.slice(0, 3).map(task => (
              <View key={task.id} style={s.task}>
                <Text style={s.taskTitle} numberOfLines={2}>{task.name}</Text>
                {task.dueAt ? <Text style={s.taskDue}>{dueLabel({ status: task.status, dueAt: task.dueAt })}</Text> : null}
                <Button title={task.requirePhoto ? 'Chụp ảnh xong việc' : 'Xong'} variant="accent" size="lg" icon={task.requirePhoto ? <Camera size={22} color={slab.onPlate} /> : undefined}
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

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return <View style={s.figure}><Text style={s.figureLabel}>{label}</Text><Text style={[s.figureValue, tone ? { color: tone } : null]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text></View>;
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
  shift: { backgroundColor: slab.bg, borderRadius: slab.radius, padding: sp.lg, gap: 6 },
  shiftLabel: { ...t.bodyLg, color: slab.onMuted },
  hours: { ...t.display, color: slab.on },
  state: { ...t.bodyLg, fontSize: 19, color: slab.on },
  problemOnSlab: { ...t.bodyLg, color: slab.plate },
  detail: { alignSelf: 'flex-start', marginTop: sp.xs },
  scan: { minHeight: 80 },
  section: { ...t.sectionTitle, color: c.ink, marginTop: sp.sm },
  task: { backgroundColor: c.surface, borderRadius: theme.radius.card, padding: sp.md, gap: sp.xs },
  taskTitle: { ...t.bodyLg, fontSize: 19, lineHeight: 27, color: c.ink },
  taskDue: { ...t.bodyLg, color: c.inkMuted },
  line: { flexDirection: 'row', alignItems: 'center', gap: sp.s3, backgroundColor: c.surface, borderRadius: theme.radius.card, paddingLeft: sp.md, minHeight: 56 },
  lineText: { ...t.bodyLg, color: c.ink, flex: 1 },
  problem: { ...t.bodyLg, color: c.warningText },
  card: { backgroundColor: c.surface, borderRadius: theme.radius.card, padding: sp.md, gap: sp.s3 },
  cardTitle: { ...t.sectionTitle, color: c.ink },
  figures: { flexDirection: 'row', gap: sp.s3 },
  figure: { flex: 1 },
  figureLabel: { ...t.bodyLg, color: c.inkMuted },
  figureValue: { ...t.figure, color: c.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s3, backgroundColor: c.surface, borderRadius: theme.radius.card, padding: sp.s3, minHeight: 64 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { ...t.bodyLg, color: c.ink },
  muted: { ...t.bodyLg, color: c.inkMuted },
});
