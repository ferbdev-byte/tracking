// Hướng F · Dòng ngày (B270; owner 01/01/2027 23:04: keep every function, build the interface again). The working day is one
// line of marks read from the top: what is done is ticked, what is now is the lime mark and carries its one action, what
// comes next waits below. No cards and no pinned block; the places are words at the bottom. Same data, same actions and the
// same words as the screens it replaces (home/HomeGon, home/HomeDashboard HomeAction, login/LoginCard, tracking/ShiftAction).
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, Check, Eye, EyeOff } from 'lucide-react-native';
import { daylineLook as D, DOCK_HEIGHT } from '../../theme';
import { Button } from '../ui';
import HoldPlate from '../home/HoldPlate';
import { GpsProblemCard, gpsCardOf } from '../home/HomeDashboard';
import type { HomeGonProps } from '../home/HomeGon';
import type { LoginVm } from './keypad';
import { roleGroups } from '../../navigation/roleGroups';
import { dueLabel } from '../../api/tasks';
import { vnd } from '../../api/finance';
import { homeAction } from '../../utils/homeToday';
import { hapticFeedback } from '../../utils/haptics';

type MarkState = 'done' | 'now' | 'next';
/** One mark on the line: the hour on the left, the mark on the line, the words and the mark's own action on the right. */
export function Mark({ time, state = 'next', title, sub, children, first, last }: {
  time?: string; state?: MarkState; title?: string; sub?: string | null; children?: React.ReactNode; first?: boolean; last?: boolean;
}) {
  return (
    <View style={m.row}>
      <Text style={[m.time, state === 'now' && m.timeNow]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{time || ''}</Text>
      <View style={m.rail}>
        {first && last ? null : <View style={[m.line, first && m.lineFirst, last && m.lineLast]} />}
        <View style={[m.node, state === 'done' ? m.nodeDone : state === 'now' ? m.nodeNow : m.nodeNext]}>
          {state === 'done' ? <Check size={16} color={D.onDone} strokeWidth={3.4} /> : null}
        </View>
      </View>
      <View style={m.body}>
        {title ? <Text style={[m.title, state === 'now' && m.titleNow]}>{title}</Text> : null}
        {sub ? <Text style={m.sub}>{sub}</Text> : null}
        {children}
      </View>
    </View>
  );
}

const STATUS: Record<string, string> = { ACTIVE: 'Đang trong ca', ON_BREAK: 'Đang tạm rời', OVERTIME: 'Đang tăng ca', ENDED: 'Đã hết ca' };
const pad = (n: number) => String(n).padStart(2, '0');
/** HH:MM giờ Việt Nam (UTC+7), as home/HomeDashboard. */
const hhmm = (ms: number) => { const v = new Date(ms + 25200000); return `${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}`; };
const Clock = ({ elapsed }: { elapsed: string }) => <Text style={f.figure} numberOfLines={1} adjustsFontSizeToFit>{elapsed.slice(0, -3)}<Text style={f.tail}>{elapsed.slice(-3)}</Text></Text>;

/** The shift's own actions on Hôm nay (what HomeScreen gives home/HomeDashboard HomeAction). */
export type DayShift = { loading?: boolean; canStart: boolean; shiftStart?: number | null; onStart: () => void; onCheckin?: () => void; onEnd?: () => void; endOpen?: boolean };

/** Hôm nay, bản gọn (the props and rules of home/HomeGon) as the line of the day. */
export function HomeDayline(p: HomeGonProps & { shift?: DayShift }) {
  const groups = roleGroups(p.role), accountant = groups.includes('accounting'), sh = p.shift;
  const first = p.name.trim().split(' ').at(-1) || p.name;
  const [from, to] = p.hours.split('–').map(x => x.trim());
  const running = p.status === 'ACTIVE' || p.status === 'ON_BREAK' || p.status === 'OVERTIME', ended = p.status === 'ENDED';
  const ending = !!(sh?.onEnd && sh.endOpen && p.status === 'ACTIVE');
  const action = homeAction(p.status, !!sh?.canStart);
  const gpsCard = gpsCardOf(p.status, p.gpsProblem);
  const open = () => p.onNavigate('TrackingTab');
  const todos = (p.todos || []).filter(x => x.key !== 'leave' && x.key !== 'tasks' && (x.key !== 'report' || (groups.some(r => r !== 'field') && (accountant || !p.report))));
  const todoMarks = todos.map(x => <Todo key={x.key} title={x.title} sub={x.sub} button="Mở" onPress={() => p.onNavigate(x.route)} />);
  return (
    <View style={f.page}>
      <Text style={f.hello} accessibilityRole="header">Chào {first}</Text>
      {gpsCard ? <GpsProblemCard card={gpsCard} onFix={p.onFixGps} /> : null}
      {!p.online ? <Text style={f.problem}>Chưa có mạng{p.pending ? ` · ${p.pending} mục chờ gửi` : ''}</Text>
        : p.gpsOff && !gpsCard ? <Pressable onPress={open} accessibilityRole="button" style={f.tap}><Text style={f.problem}>Chưa bật vị trí. Chạm để bật.</Text></Pressable> : null}
      {accountant ? (
        <View style={f.money}>
          <Text style={f.section}>Dòng tiền hôm nay</Text>
          {p.money ? (
            <>
              <Money label="Thu" value={`+${vnd(p.money.in)}`} good />
              <Money label="Chi" value={`−${vnd(p.money.out)}`} />
              {p.money.cash != null ? <Money label="Tiền mặt còn" value={vnd(p.money.cash)} /> : null}
            </>
          ) : <Text style={m.sub}>{p.money === null ? 'Chưa tải được, kéo xuống để thử lại.' : 'Đang tải…'}</Text>}
        </View>
      ) : null}
      <View>
        <Mark first time={(running || ended) && sh?.shiftStart ? hhmm(sh.shiftStart) : from} state={running || ended ? 'done' : 'now'} title={running || ended ? 'Đã vào ca' : 'Vào ca'} sub={`Ca ${p.hours}`}>
          {!running && !ended && sh ? <HoldPlate label={sh.loading ? 'Đang tải…' : 'Giữ để vào ca'} sub="Giữ nút khoảng 1 giây" onComplete={sh.onStart} disabled={sh.loading || !sh.canStart}
            accessibilityLabel="Bắt đầu ca" accessibilityHint="Kiểm tra quyền vị trí, lấy GPS, gửi máy chủ rồi mở Ca làm" /> : null}
        </Mark>
        {running ? (
          <Mark time="Bây giờ" state="now" title={STATUS[p.status]}>
            <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Ca ${p.hours}, ${STATUS[p.status]} · ${p.elapsed}. Mở Ca làm`}><Clock elapsed={p.elapsed} /></Pressable>
            {ending ? null : action === 'checkin' ? (
              <>
                <Button title="Chụp ảnh check-in" variant="primary" size="lg" pearl={Camera} onPress={sh?.onCheckin || open} accessibilityLabel="Check-in ảnh tại điểm" accessibilityHint="Mở Ca làm và bật camera" />
                <Button title="Mở Ca làm" variant="secondary" size="lg" onPress={open} accessibilityLabel="Mở Ca làm" />
              </>
            ) : <Button title="Mở Ca làm để tiếp tục" variant="primary" size="lg" pearl onPress={open} accessibilityLabel="Mở Ca làm để tiếp tục" />}
          </Mark>
        ) : null}
        {accountant ? (
          p.needs ? (
            <>
              {/* most urgent first: people waiting for their money, then bank lines, then papers */}
              {p.needs.asks ? <Todo title={`${p.needs.asks} đề nghị ứng lương chờ duyệt`} button="Duyệt" main onPress={() => p.onNavigate('AdvancePay')} /> : null}
              {p.needs.advances ? <Todo title={`${p.needs.advances} khoản ứng lương chờ chuyển`} button="Chuyển" main onPress={() => p.onNavigate('AdvancePay')} /> : null}
              {p.needs.untagged ? <Todo title={`${p.needs.untagged} dòng ACB chưa phân loại`} button="Phân loại" main onPress={() => p.onNavigate('FlowTab', { filter: 'untagged', ...(p.needs?.untaggedDay ? { day: p.needs.untaggedDay } : {}) })} /> : null}
              {p.needs.papers ? <Todo title={`${p.needs.papers} giấy tờ máy đã đọc chờ xác nhận`} button="Xác nhận" main onPress={() => p.onNavigate('ConfirmPapers')} /> : null}
              {p.needs.missing ? <Todo title={`${p.needs.missing} chứng từ còn thiếu`} button="Mở" onPress={() => p.onNavigate('Documents')} /> : null}
              {p.needs.tasks ? <Todo title={`${p.needs.tasks} việc kế toán khác`} button="Mở" onPress={() => p.onNavigate('Finance')} /> : null}
              {todoMarks}
              {!Object.values(p.needs).some(Boolean) && !todoMarks.length ? <Mark title="Không còn việc cần làm." /> : null}
            </>
          ) : <Mark title="Cần làm" sub="Đang tải…" />
        ) : (
          <>
            {groups.includes('office') ? (
              <Mark title="Chụp giấy tờ" sub="Máy đọc giấy và tự xếp đúng loại">
                <Button title="Chụp giấy tờ" variant="primary" size="lg" pearl={Camera} onPress={() => p.onNavigate('ScanPaper')} accessibilityHint="Máy đọc giấy và tự xếp đúng loại" />
              </Mark>
            ) : null}
            {p.tasks === null ? <Mark title="Việc của tôi" sub="Đang tải…" />
              : !p.tasks.length ? <Mark title="Việc của tôi" sub="Hôm nay chưa có việc được giao." />
              : p.tasks.slice(0, 3).map((task, i) => (
                <Mark key={task.id} time={i === 0 ? 'Việc' : undefined} title={task.name} sub={task.dueAt ? dueLabel({ status: task.status, dueAt: task.dueAt }) : null}>
                  <Button title={task.requirePhoto ? 'Chụp ảnh xong việc' : 'Xong'} variant="secondary" size="lg" icon={task.requirePhoto ? <Camera size={22} color={D.ink} /> : undefined}
                    onPress={() => p.onNavigate('TaskDetail', { task, finish: Date.now() })} accessibilityLabel={`Xong việc ${task.name}`} />
                </Mark>
              ))}
            {p.tasks && p.tasks.length > 3 ? <Mark title={`Còn ${p.tasks.length - 3} việc nữa`}><Button title={`Xem cả ${p.tasks.length} việc`} variant="secondary" size="lg" onPress={() => p.onNavigate('TasksTab')} /></Mark> : null}
            {todoMarks}
          </>
        )}
        <Mark time={to} state={ended ? 'done' : ending ? 'now' : 'next'} title={ended ? 'Đã hết ca' : 'Hết ca'} last={!p.report}>
          {ending && sh ? <HoldPlate label="Giữ để kết thúc ca" sub="Giữ nút khoảng 1 giây" onComplete={sh.onEnd!} accessibilityLabel="Kết thúc ca" accessibilityHint="Lấy vị trí, gửi máy chủ rồi kết thúc ca" /> : null}
          {ended ? <Button title="Xem lịch sử check-in & ca" variant="secondary" size="lg" onPress={() => p.onNavigate('CheckinHistory')} /> : null}
        </Mark>
        {p.report ? (
          <Mark last state={p.report.state === 'sent' ? 'done' : 'now'} title="Báo cáo hôm nay">
            <Text style={f.body}>{p.report.text}</Text>
            {p.report.state === 'sent' ? <Text style={f.sent} accessibilityRole="alert">Đã gửi báo cáo hôm nay.</Text>
              : <Button title="Gửi báo cáo" variant="primary" size="lg" pearl loading={p.report.state === 'busy'} onPress={() => p.onSendReport?.(p.report!.text)} />}
            {p.report.state === 'error' ? <Text style={f.problem} accessibilityRole="alert">Chưa gửi được. Kiểm tra mạng rồi bấm lại.</Text> : null}
          </Mark>
        ) : null}
      </View>
    </View>
  );
}
function Todo({ title, sub, button, main, onPress }: { title: string; sub?: string; button: string; main?: boolean; onPress: () => void }) {
  return <Mark title={title} sub={sub}><Button title={button} variant={main ? 'primary' : 'secondary'} size="lg" onPress={onPress} accessibilityLabel={`${button}: ${title}`} /></Mark>;
}
function Money({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return <View style={f.moneyRow}><Text style={f.moneyLabel}>{label}</Text><Text style={[f.moneyValue, good && { color: D.good }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text></View>;
}

/** The tab bar as words on the ground: the current place in the heavy face over a bar. `hidden` as in navigation/TabBar. */
export function TabWords({ state, descriptors, navigation, hidden = {}, badgeSuffix = '' }: any) {
  const insets = useSafeAreaInsets();
  const openName = state.routes[state.index]?.name;
  return (
    <View style={[t.dock, { paddingBottom: Math.max(insets.bottom, 10) }]} accessibilityRole="tablist">
      {state.routes.filter((r: any) => !(r.name in hidden)).map((route: any) => {
        const open = state.routes[state.index]?.key === route.key, on = open || hidden[openName] === route.name;
        const { options } = descriptors[route.key], badge = options.tabBarBadge != null;
        return (
          <Pressable key={route.key} testID={`tab-${route.name}`} accessibilityRole="tab" accessibilityLabel={options.title + (badge ? badgeSuffix : '')} accessibilityState={{ selected: on }} aria-selected={on}
            style={t.item}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!open && !event.defaultPrevented) { hapticFeedback.selection(); navigation.navigate(route.name, route.params); }
            }}>
            <Text style={[t.word, on && t.wordOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{options.title}</Text>
            <View style={[t.bar, on && t.barOn]} />
            {badge ? <View style={t.dot} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Đăng nhập as three marks: the account, the password, then in (the fields, words and rules of login/LoginCard). */
export function LoginDayline(v: LoginVm) {
  const [show, setShow] = useState(false);
  const editable = !v.loading && !v.isSuccess;
  const at = !v.username ? 0 : !v.password ? 1 : 2;
  const st = (i: number): MarkState => v.isSuccess || i < at ? 'done' : i === at ? 'now' : 'next';
  const note = v.notice;
  return (
    <View style={[f.page, f.login]}>
      <Text style={f.brand}>Bảo Long Scrap</Text>
      <Text style={f.hello} accessibilityRole="header">Đăng nhập</Text>
      {note ? (
        <View style={f.note} accessibilityRole={note.tone === 'danger' ? 'alert' : undefined} accessibilityLiveRegion={note.tone === 'danger' ? 'assertive' : 'polite'}>
          {note.title ? <Text style={[f.noteTitle, note.tone === 'danger' && { color: D.bad }]}>{note.title}</Text> : null}
          <Text style={[f.body, note.tone === 'danger' && { color: D.bad }]}>{note.message}</Text>
        </View>
      ) : null}
      <View>
        <Mark first time="1" state={st(0)} title="Tài khoản">
          <TextInput style={f.input} placeholder="Tên đăng nhập hoặc email" placeholderTextColor={D.mute} value={v.username} onChangeText={v.setUsername} autoCapitalize="none"
            autoComplete="username" autoCorrect={false} editable={editable} accessibilityLabel="Tên đăng nhập hoặc email" />
          {v.username.includes('@') ? <Text style={f.hint}>Có "@": đăng nhập bằng email đã xác minh.</Text> : null}
        </Mark>
        <Mark time="2" state={st(1)} title="Mật khẩu">
          <View>
            <TextInput style={[f.input, f.pass]} placeholder="Nhập mật khẩu..." placeholderTextColor={D.mute} value={v.password} onChangeText={v.setPassword} secureTextEntry={!show}
              autoCapitalize="none" autoComplete="current-password" editable={editable} accessibilityLabel="Mật khẩu" />
            <Pressable onPress={() => setShow(!show)} style={f.eye} accessibilityRole="button" accessibilityLabel={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} accessibilityState={{ selected: show }}>
              {show ? <EyeOff size={24} color={D.ink} /> : <Eye size={24} color={D.ink} />}
            </Pressable>
          </View>
          {v.totpCode !== null ? (
            <>
              <Text style={m.title}>Mã 6 số trong ứng dụng xác thực</Text>
              <TextInput value={v.totpCode} onChangeText={v.setTotpCode} style={f.input} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode"
                accessibilityLabel="Mã 6 số trong ứng dụng xác thực" />
              <Text style={f.hint}>Gõ mã rồi bấm Đăng nhập lại. Mất điện thoại thì gõ một mã khôi phục.</Text>
            </>
          ) : null}
        </Mark>
        <Mark last time="3" state={st(2)}>
          <Pressable style={f.check} disabled={!editable} onPress={() => v.setRememberMe(!v.rememberMe)} accessibilityRole="checkbox"
            accessibilityState={{ checked: v.rememberMe, disabled: !editable }} accessibilityLabel="Duy trì đăng nhập">
            <View style={[f.box, v.rememberMe && f.boxOn]}>{v.rememberMe ? <Check size={22} color={D.onDone} strokeWidth={3.2} /> : null}</View>
            <Text style={f.checkWord}>Duy trì đăng nhập</Text>
          </Pressable>
          <Text style={f.hint}>{v.rememberMe
            ? 'Bật: lần sau mở app sẽ vào thẳng, không cần đăng nhập lại.'
            : 'Tắt: khi đóng hẳn app và mở lại, phiên trên máy này bị xoá và phải đăng nhập lại. Đang có ca hoặc dữ liệu chờ gửi thì giữ phiên tới khi xong.'}</Text>
          {v.isSuccess ? <Text style={f.sent} accessibilityRole="alert">Đăng nhập thành công</Text>
            : <Button title={v.loading ? 'Đang xác thực…' : 'Đăng nhập'} variant="primary" size="lg" pearl loading={v.loading} onPress={v.onLogin} accessibilityLabel="Đăng nhập" haptic={false} />}
          {v.slow ? <Text style={f.hint} accessibilityRole="alert">Máy chủ đang khởi động, vui lòng đợi (có thể mất tới 1 phút)</Text> : null}
          <Button title="Tiếp tục bằng Google" variant="secondary" size="lg" disabled={v.loading || v.isSuccess} onPress={v.onGoogle} />
          <Pressable accessibilityRole="button" disabled={v.loading} onPress={v.onRegister} style={f.tap}><Text style={f.link}>Chưa có tài khoản? Đăng ký</Text></Pressable>
          {v.username.includes('@') ? <Pressable accessibilityRole="button" disabled={v.loading} onPress={v.onResend} style={f.tap}><Text style={f.link}>Gửi lại email xác minh</Text></Pressable> : null}
        </Mark>
      </View>
      <Text style={[f.hint, { paddingHorizontal: 20 }]}>Đăng nhập bằng tên đăng nhập hoặc mã nhân viên (không phân biệt hoa thường) hoặc email.</Text>
    </View>
  );
}

/** Ca làm in shift: the mark of now with the time worked and every action of the shift (the page's buttons and ShiftAction's). */
export function ShiftNow(p: {
  status: string; elapsed: string; line?: string; locked: boolean; ending: boolean; endingLabel?: string; resumeOpen: boolean; resuming: boolean; breaking: boolean; online: boolean;
  checkinBlocked: boolean; onCheckin: () => void; onBreak: () => void; onEnd: () => void; onConfirmEnd: () => void; onResume: () => void;
}) {
  const endLabel = p.ending ? p.endingLabel || 'Đang kết thúc ca...' : null;
  return (
    <Mark first last time="Bây giờ" state="now" title={STATUS[p.status] || 'Đang trong ca'}>
      <Text style={m.sub}>Thời gian làm việc</Text>
      <Clock elapsed={p.elapsed} />
      {p.line ? <Text style={m.sub}>{p.line}</Text> : null}
      {p.status === 'ON_BREAK' ? (
        <>
          <Button title="Tiếp tục làm việc" variant="primary" size="lg" pearl onPress={p.onResume} loading={p.resuming} disabled={!p.resumeOpen} accessibilityLabel="Tiếp tục làm việc" />
          <Button title={endLabel || 'Kết thúc ca'} variant="danger" size="lg" onPress={p.onConfirmEnd} disabled={p.ending} accessibilityLabel="Kết thúc ca" />
        </>
      ) : (
        <>
          <Button title="Check-in ảnh" variant="primary" size="lg" pearl={Camera} onPress={p.onCheckin} disabled={p.checkinBlocked} accessibilityLabel="Check In hiện trường" />
          {p.locked ? null : (
            <>
              <Button title="Tạm rời ca" variant="secondary" size="lg" onPress={p.onBreak} loading={p.breaking} disabled={!p.online} accessibilityLabel="Tạm rời ca" />
              <HoldPlate label={endLabel || 'Giữ để kết thúc ca'} sub={p.ending ? undefined : 'Giữ nút khoảng 1 giây'} onComplete={p.onEnd} onActivate={p.onConfirmEnd} disabled={p.ending} accessibilityLabel="Kết thúc ca"
                accessibilityHint="Giữ nút khoảng 1 giây để kết thúc ca; với trình đọc màn hình, app hỏi lại trước khi kết thúc" />
            </>
          )}
        </>
      )}
    </Mark>
  );
}

const LINE = 4;
const m = StyleSheet.create({
  row: { flexDirection: 'row' },
  time: { width: 72, paddingTop: 14, paddingLeft: 6, paddingRight: 4, textAlign: 'right', fontSize: 17, lineHeight: 24, fontWeight: '700', color: D.mute, fontVariant: ['tabular-nums'] },
  timeNow: { color: D.ink, fontWeight: '800', fontSize: 16 }, // "Bây giờ" is the widest label of the column
  rail: { width: 44, alignItems: 'center' },
  line: { position: 'absolute', top: 0, bottom: 0, width: LINE, borderRadius: LINE / 2, backgroundColor: D.spine },
  lineFirst: { top: 26 },
  lineLast: { height: 26 },
  node: { marginTop: 12, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  nodeDone: { backgroundColor: D.done },
  nodeNow: { marginTop: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: D.now, borderWidth: LINE, borderColor: D.ink },
  nodeNext: { backgroundColor: D.ground, borderWidth: 3, borderColor: D.ring },
  body: { flex: 1, minWidth: 0, paddingTop: 12, paddingBottom: 20, paddingRight: 18, gap: 8 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: D.ink },
  titleNow: { fontSize: 26, lineHeight: 32, fontWeight: '800' },
  sub: { fontSize: 16, lineHeight: 22, fontWeight: '500', color: D.mute },
});
const f = StyleSheet.create({
  page: { paddingTop: 18, paddingBottom: 12, gap: 6, backgroundColor: D.ground },
  login: { flex: 1, paddingTop: 28 },
  brand: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: D.mute, paddingHorizontal: 20 },
  hello: { fontSize: 40, lineHeight: 48, fontWeight: '800', color: D.ink, paddingHorizontal: 20, marginBottom: 8 },
  section: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: D.ink },
  problem: { fontSize: 18, lineHeight: 26, fontWeight: '700', color: D.bad, paddingHorizontal: 20 },
  tap: { minHeight: 48, justifyContent: 'center' },
  // 58: "02:36:59" has to fit the mark's column on a 360 dp phone (the web build does not shrink text to fit)
  figure: { fontSize: 58, lineHeight: 64, fontWeight: '800', color: D.ink, fontVariant: ['tabular-nums'], letterSpacing: -1 },
  tail: { fontSize: 34, fontWeight: '800', color: D.mute, letterSpacing: 0 },
  body: { fontSize: 18, lineHeight: 26, fontWeight: '500', color: D.ink },
  sent: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: D.good },
  money: { paddingHorizontal: 20, paddingBottom: 10, gap: 2 },
  moneyRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  moneyLabel: { fontSize: 18, lineHeight: 26, fontWeight: '600', color: D.mute },
  moneyValue: { fontSize: 32, lineHeight: 40, fontWeight: '800', color: D.ink, fontVariant: ['tabular-nums'] },
  input: { minHeight: 60, borderRadius: 30, borderWidth: 2, borderColor: D.ring, backgroundColor: D.soft, paddingHorizontal: 18, fontSize: 17, fontWeight: '500', color: D.ink },
  pass: { paddingRight: 60 },
  eye: { position: 'absolute', right: 6, top: 6, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 15, lineHeight: 21, fontWeight: '500', color: D.mute, paddingHorizontal: 0 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  box: { width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: D.ring, alignItems: 'center', justifyContent: 'center', backgroundColor: D.ground },
  boxOn: { backgroundColor: D.done, borderColor: D.done },
  checkWord: { flex: 1, fontSize: 19, lineHeight: 26, fontWeight: '700', color: D.ink },
  link: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: D.ink, textDecorationLine: 'underline' },
  note: { marginHorizontal: 20, marginBottom: 8, padding: 14, borderRadius: 20, backgroundColor: D.soft, gap: 2 },
  noteTitle: { fontSize: 18, lineHeight: 24, fontWeight: '800', color: D.ink },
});
const t = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: D.ground, borderTopWidth: 1, borderColor: D.ring },
  item: { flex: 1, height: DOCK_HEIGHT - 1, alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 4 },
  word: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: D.mute, textAlign: 'center' },
  wordOn: { fontWeight: '800', color: D.ink },
  bar: { width: 32, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  barOn: { backgroundColor: D.now, borderWidth: 1, borderColor: D.ink },
  dot: { position: 'absolute', top: 10, right: 14, width: 12, height: 12, borderRadius: 6, backgroundColor: D.bad },
});
