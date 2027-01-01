// Hướng E · Phím lớn (B270; owner 01/01/2027 23:04: keep every function, build the interface again, for people who work in
// the sun with dirty hands). Every screen is a sign to read above and a keypad to press below: flat fields and a 3 px rule
// instead of cards, every action a key 64 px tall or more with its label in words. Same data, same actions and the same
// words as the screens it replaces (home/HomeGon, home/HomeDashboard HomeAction, login/LoginCard, tracking/ShiftAction).
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { keypadLook as P, DOCK_HEIGHT, dockTop } from '../../theme';
import HoldPlate, { type HoldSkin } from '../home/HoldPlate';
import { GpsProblemCard, gpsCardOf } from '../home/HomeDashboard';
import type { HomeGonProps } from '../home/HomeGon';
import { roleGroups } from '../../navigation/roleGroups';
import { dueLabel } from '../../api/tasks';
import { vnd } from '../../api/finance';
import { homeAction } from '../../utils/homeToday';
import { hapticFeedback } from '../../utils/haptics';

const RULE = 3;

/** A key: a flat cap with a thick lower edge that sinks when pressed. `main` is the keypad's one filled key. */
export function Key({ label, sub, onPress, tone = 'plain', big, disabled, loading, a11y, hint, style }: {
  label: string; sub?: string; onPress: () => void; tone?: 'plain' | 'main' | 'bad'; big?: boolean; disabled?: boolean; loading?: boolean;
  a11y?: string; hint?: string; style?: StyleProp<ViewStyle>;
}) {
  const off = disabled && !loading;
  const fill = off ? P.rest : tone === 'main' ? P.main : tone === 'bad' ? P.bad : P.key;
  const on = off ? P.onRestMute : tone === 'main' ? P.onMain : tone === 'bad' ? P.onBad : P.ink;
  return (
    <Pressable onPress={() => { hapticFeedback.touch(); onPress(); }} disabled={disabled || loading} accessibilityRole="button" accessibilityLabel={a11y || label} accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }} aria-disabled={!!disabled}
      style={({ pressed }) => [s.key, big && s.keyBig, { backgroundColor: fill }, pressed && s.keyDown, style]}>
      {loading ? <ActivityIndicator color={on} /> : null}
      <View style={s.keyWords}>
        <Text style={[s.keyLabel, big && s.keyLabelBig, { color: on }]} numberOfLines={2}>{label}</Text>
        {sub ? <Text style={[s.keySub, { color: on }]} numberOfLines={2}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

const HOLD: HoldSkin = {
  plate: { minHeight: 84, borderRadius: 0, borderWidth: RULE, borderBottomWidth: 7, borderColor: P.rule, backgroundColor: P.hold, paddingHorizontal: 10, paddingVertical: 8 },
  sweep: { backgroundColor: P.holdDeep },
  label: { color: P.onHold, fontSize: 22, lineHeight: 28, fontWeight: '800', textAlign: 'center' },
  sub: { color: P.onHold, fontSize: 15, lineHeight: 20, fontWeight: '500', textAlign: 'center' },
  off: { plate: { backgroundColor: P.rest }, label: { color: P.onRestMute } },
};
/** The key that is held for a second (start and end of the shift): the lime key, filling from the left while held. */
export function HoldKey(p: { label: string; sub?: string; onComplete: () => void; onActivate?: () => void; disabled?: boolean; a11y: string; hint?: string }) {
  return <HoldPlate skin={HOLD} label={p.label} sub={p.sub} onComplete={p.onComplete} onActivate={p.onActivate} disabled={p.disabled} accessibilityLabel={p.a11y} accessibilityHint={p.hint} />;
}

type SignTone = 'plain' | 'live' | 'rest';
const SIGN: Record<SignTone, { bg: string; on: string; mute: string }> = {
  plain: { bg: P.ground, on: P.ink, mute: P.mute },
  live: { bg: P.live, on: P.onLive, mute: P.onLiveMute },
  rest: { bg: P.rest, on: P.onRest, mute: P.onRestMute },
};
/** The sign at the top of a screen: the state in one colour field, read from arm's length. Lime = the shift is running. */
export function Sign({ tone = 'plain', top, word, figure, tail, note, onPress, a11y }: {
  tone?: SignTone; top?: string; word: string; figure?: string; tail?: string; note?: string; onPress?: () => void; a11y?: string;
}) {
  const c = SIGN[tone];
  const body = <>
    {top ? <Text style={[s.signTop, { color: c.mute }]}>{top}</Text> : null}
    <Text style={[s.signWord, { color: c.on }]} accessibilityRole="header">{word}</Text>
    {figure ? <Text style={[s.signFigure, { color: c.on }]} numberOfLines={1} adjustsFontSizeToFit>{figure}<Text style={[s.signTail, { color: c.mute }]}>{tail}</Text></Text> : null}
    {note ? <Text style={[s.signNote, { color: c.mute }]}>{note}</Text> : null}
  </>;
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={[s.sign, { backgroundColor: c.bg }]}>{body}</Pressable>
    : <View style={[s.sign, { backgroundColor: c.bg }]}>{body}</View>;
}

/** One band of a screen: the words on the left, its one key on the right. */
function Row({ title, sub, keyLabel, onPress, main, a11y, bad }: { title: string; sub?: string | null; keyLabel?: string; onPress?: () => void; main?: boolean; a11y?: string; bad?: boolean }) {
  return (
    <View style={[s.row, bad && { backgroundColor: P.bad }]}>
      <View style={s.rowText}>
        <Text style={[s.rowTitle, bad && { color: P.onBad }]}>{title}</Text>
        {sub ? <Text style={[s.rowSub, bad && { color: P.onBad }]}>{sub}</Text> : null}
      </View>
      {keyLabel && onPress ? <Key label={keyLabel} tone={main ? 'main' : 'plain'} onPress={onPress} a11y={a11y} style={s.rowKey} /> : null}
    </View>
  );
}
function Figure({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return <View style={s.figure}><Text style={s.figureLabel}>{label}</Text><Text style={[s.figureValue, good && { color: P.good }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text></View>;
}
const Head = ({ children }: { children: string }) => <Text style={s.head} accessibilityRole="header">{children}</Text>;

const STATUS: Record<string, string> = { ACTIVE: 'Đang trong ca', ON_BREAK: 'Đang tạm rời', OVERTIME: 'Đang tăng ca', ENDED: 'Đã hết ca' };

/** Hôm nay, bản gọn (the props and rules of home/HomeGon): the shift as the sign, then today's work as bands. */
export function HomeKeypad(p: HomeGonProps) {
  const groups = roleGroups(p.role), accountant = groups.includes('accounting');
  const first = p.name.trim().split(' ').at(-1) || p.name;
  const word = STATUS[p.status] || 'Chưa vào ca', running = !!STATUS[p.status] && p.status !== 'ENDED';
  const gpsCard = gpsCardOf(p.status, p.gpsProblem);
  const todos = (p.todos || []).filter(x => x.key !== 'leave' && x.key !== 'tasks' && (x.key !== 'report' || (groups.some(r => r !== 'field') && (accountant || !p.report))));
  const todoRows = todos.map(x => <Row key={x.key} title={x.title} sub={x.sub} keyLabel="Mở" onPress={() => p.onNavigate(x.route)} a11y={`Mở: ${x.title}`} />);
  return (
    <View>
      <Sign tone={p.status === 'ACTIVE' || p.status === 'OVERTIME' ? 'live' : running || p.status === 'ENDED' ? 'rest' : 'plain'} top={`Chào ${first} · ca ${p.hours}`} word={word}
        figure={running ? p.elapsed.slice(0, -3) : undefined} tail={running ? p.elapsed.slice(-3) : undefined}
        onPress={() => p.onNavigate('TrackingTab')} a11y={`Ca ${p.hours}, ${word}${running ? ` · ${p.elapsed}` : ''}. Mở Ca làm`} />
      {gpsCard ? <View style={s.block}><GpsProblemCard card={gpsCard} onFix={p.onFixGps} /></View> : null}
      {!p.online ? <Row bad title={`Chưa có mạng${p.pending ? ` · ${p.pending} mục chờ gửi` : ''}`} />
        : p.gpsOff && !gpsCard ? <Row bad title="Chưa bật vị trí. Chạm để bật." keyLabel="Bật" onPress={() => p.onNavigate('TrackingTab')} a11y="Chưa bật vị trí. Chạm để bật." /> : null}
      {accountant ? (
        <>
          <Head>Dòng tiền hôm nay</Head>
          {p.money ? (
            <>
              <Figure label="Thu" value={`+${vnd(p.money.in)}`} good />
              <Figure label="Chi" value={`−${vnd(p.money.out)}`} />
              {p.money.cash != null ? <Figure label="Tiền mặt còn" value={vnd(p.money.cash)} /> : null}
            </>
          ) : <Text style={s.muted}>{p.money === null ? 'Chưa tải được, kéo xuống để thử lại.' : 'Đang tải…'}</Text>}
          <Head>Cần làm</Head>
          {p.needs ? (
            <>
              {/* most urgent first: people waiting for their money, then bank lines, then papers */}
              {p.needs.asks ? <Row title={`${p.needs.asks} đề nghị ứng lương chờ duyệt`} keyLabel="Duyệt" main onPress={() => p.onNavigate('AdvancePay')} /> : null}
              {p.needs.advances ? <Row title={`${p.needs.advances} khoản ứng lương chờ chuyển`} keyLabel="Chuyển" main onPress={() => p.onNavigate('AdvancePay')} /> : null}
              {p.needs.untagged ? <Row title={`${p.needs.untagged} dòng ACB chưa phân loại`} keyLabel="Phân loại" main onPress={() => p.onNavigate('FlowTab', { filter: 'untagged', ...(p.needs?.untaggedDay ? { day: p.needs.untaggedDay } : {}) })} /> : null}
              {p.needs.papers ? <Row title={`${p.needs.papers} giấy tờ máy đã đọc chờ xác nhận`} keyLabel="Xác nhận" main onPress={() => p.onNavigate('ConfirmPapers')} /> : null}
              {p.needs.missing ? <Row title={`${p.needs.missing} chứng từ còn thiếu`} keyLabel="Mở" onPress={() => p.onNavigate('Documents')} /> : null}
              {p.needs.tasks ? <Row title={`${p.needs.tasks} việc kế toán khác`} keyLabel="Mở" onPress={() => p.onNavigate('Finance')} /> : null}
              {todoRows}
              {!Object.values(p.needs).some(Boolean) && !todoRows.length ? <Text style={s.muted}>Không còn việc cần làm.</Text> : null}
            </>
          ) : <Text style={s.muted}>Đang tải…</Text>}
        </>
      ) : (
        <>
          {p.report ? (
            <>
              <Head>Báo cáo hôm nay</Head>
              <View style={s.block}>
                <Text style={s.body}>{p.report.text}</Text>
                {p.report.state === 'sent' ? <Text style={s.sent} accessibilityRole="alert">Đã gửi báo cáo hôm nay.</Text>
                  : <Key big tone="main" label="Gửi báo cáo" loading={p.report.state === 'busy'} onPress={() => p.onSendReport?.(p.report!.text)} />}
                {p.report.state === 'error' ? <Text style={s.problem} accessibilityRole="alert">Chưa gửi được. Kiểm tra mạng rồi bấm lại.</Text> : null}
              </View>
            </>
          ) : null}
          {groups.includes('office') ? <View style={s.block}><Key big tone="main" label="Chụp giấy tờ" onPress={() => p.onNavigate('ScanPaper')} hint="Máy đọc giấy và tự xếp đúng loại" /></View> : null}
          <Head>Việc của tôi</Head>
          {p.tasks === null ? <Text style={s.muted}>Đang tải…</Text>
            : !p.tasks.length ? <Text style={s.muted}>Hôm nay chưa có việc được giao.</Text>
            : p.tasks.slice(0, 3).map(task => (
              <Row key={task.id} title={task.name} sub={task.dueAt ? dueLabel({ status: task.status, dueAt: task.dueAt }) : null} keyLabel={task.requirePhoto ? 'Chụp ảnh xong việc' : 'Xong'}
                onPress={() => p.onNavigate('TaskDetail', { task, finish: Date.now() })} a11y={`Xong việc ${task.name}`} />
            ))}
          {p.tasks && p.tasks.length > 3 ? <View style={s.block}><Key label={`Xem cả ${p.tasks.length} việc`} onPress={() => p.onNavigate('TasksTab')} /></View> : null}
          {todoRows}
        </>
      )}
    </View>
  );
}

/** The keypad of Hôm nay, standing on the tab keys: the one thing to do about the shift now (the rules of HomeAction). */
export function HomeKeys(p: {
  status: string; loading?: boolean; canStart: boolean; onStart: () => void; onCheckin?: () => void; onEnd?: () => void; endOpen?: boolean;
  onNavigate: (route: string) => void; onHeight?: (height: number) => void;
}) {
  const ending = !!(p.onEnd && p.endOpen && p.status === 'ACTIVE');
  const action = homeAction(p.status, p.canStart);
  const open = () => p.onNavigate('TrackingTab');
  return (
    <View style={s.deck} onLayout={e => p.onHeight?.(e.nativeEvent.layout.height)}>
      {ending ? <HoldKey label="Giữ để kết thúc ca" sub="Giữ nút khoảng 1 giây" onComplete={p.onEnd!} a11y="Kết thúc ca" hint="Lấy vị trí, gửi máy chủ rồi kết thúc ca" />
        : action === 'checkin' ? (
          <View style={s.keyRow}>
            <Key big tone="main" label="Chụp ảnh check-in" onPress={p.onCheckin || open} a11y="Check-in ảnh tại điểm" hint="Mở Ca làm và bật camera" style={s.grow} />
            <Key big label="Ca làm" onPress={open} a11y="Mở Ca làm" />
          </View>
        )
        : action === 'resume' ? <Key big tone="main" label="Mở Ca làm để tiếp tục" onPress={open} />
        : action === 'history' ? <Key big label="Xem lịch sử check-in & ca" onPress={() => p.onNavigate('CheckinHistory')} />
        : <HoldKey label={p.loading ? 'Đang tải…' : 'Giữ để vào ca'} sub="Giữ nút khoảng 1 giây" onComplete={p.onStart} disabled={p.loading || !p.canStart} a11y="Bắt đầu ca"
          hint="Kiểm tra quyền vị trí, lấy GPS, gửi máy chủ rồi mở Ca làm" />}
    </View>
  );
}

/** The tab bar as the keypad's last row: the places in words, the current one filled. `hidden` as in navigation/TabBar. */
export function TabKeys({ state, descriptors, navigation, hidden = {}, badgeSuffix = '' }: any) {
  const insets = useSafeAreaInsets();
  const openName = state.routes[state.index]?.name;
  const shown = state.routes.filter((r: any) => !(r.name in hidden));
  return (
    <View style={[s.tabs, { paddingBottom: Math.max(insets.bottom, 10) }]} accessibilityRole="tablist">
      {shown.map((route: any, i: number) => {
        const open = state.routes[state.index]?.key === route.key, on = open || hidden[openName] === route.name;
        const { options } = descriptors[route.key], badge = options.tabBarBadge != null;
        return (
          <Pressable key={route.key} testID={`tab-${route.name}`} accessibilityRole="tab" accessibilityLabel={options.title + (badge ? badgeSuffix : '')} accessibilityState={{ selected: on }} aria-selected={on}
            style={[s.tab, i > 0 && s.tabNext, on && s.tabOn]}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!open && !event.defaultPrevented) { hapticFeedback.selection(); navigation.navigate(route.name, route.params); }
            }}>
            <Text style={[s.tabWord, shown.length > 4 && s.tabWordTight, on && s.tabWordOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{options.title}</Text>
            {badge ? <View style={s.tabDot} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** What Đăng nhập hands to its view (state and actions of screens/LoginScreen). */
export type LoginVm = {
  username: string; setUsername: (v: string) => void; password: string; setPassword: (v: string) => void;
  totpCode: string | null; setTotpCode: (v: string) => void; rememberMe: boolean; setRememberMe: (v: boolean) => void;
  loading: boolean; isSuccess: boolean; slow: boolean; notice: { tone: 'danger' | 'warn' | 'ok' | 'info'; title?: string; message: string } | null;
  onLogin: () => void; onGoogle: () => void; onRegister: () => void; onResend: () => void;
};
function Note({ tone, title, text }: { tone: 'danger' | 'warn' | 'ok' | 'info'; title?: string; text: string }) {
  const bad = tone === 'danger';
  return (
    <View style={[s.note, bad && { backgroundColor: P.bad }]} accessibilityRole={bad ? 'alert' : undefined} accessibilityLiveRegion={bad ? 'assertive' : 'polite'}>
      {title ? <Text style={[s.noteTitle, bad && { color: P.onBad }]}>{title}</Text> : null}
      <Text style={[s.body, bad && { color: P.onBad }]}>{text}</Text>
    </View>
  );
}
/** Đăng nhập: the lime sign, two big fields, then the keys (the fields, words and rules of login/LoginCard). */
export function LoginKeypad(v: LoginVm) {
  const [show, setShow] = useState(false);
  const editable = !v.loading && !v.isSuccess;
  return (
    <View style={s.flex}>
      <Sign tone="live" top="Bảo Long Scrap" word="Đăng nhập" />
      <View style={s.form}>
        {v.notice ? <Note tone={v.notice.tone} title={v.notice.title} text={v.notice.message} /> : null}
        <Text style={s.label}>Tài khoản</Text>
        <TextInput style={s.input} placeholder="Tên đăng nhập hoặc email" placeholderTextColor={P.mute} value={v.username} onChangeText={v.setUsername} autoCapitalize="none"
          autoComplete="username" autoCorrect={false} editable={editable} accessibilityLabel="Tên đăng nhập hoặc email" />
        {v.username.includes('@') ? <Text style={s.hint}>Có "@": đăng nhập bằng email đã xác minh.</Text> : null}
        <Text style={s.label}>Mật khẩu</Text>
        <View style={s.keyRow}>
          <TextInput style={[s.input, s.grow]} placeholder="Nhập mật khẩu..." placeholderTextColor={P.mute} value={v.password} onChangeText={v.setPassword} secureTextEntry={!show}
            autoCapitalize="none" autoComplete="current-password" editable={editable} accessibilityLabel="Mật khẩu" />
          <Key label={show ? 'Ẩn' : 'Hiện'} onPress={() => setShow(!show)} a11y={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} style={s.showKey} />
        </View>
        {v.totpCode !== null ? (
          <>
            <Text style={s.label}>Mã 6 số trong ứng dụng xác thực</Text>
            <TextInput value={v.totpCode} onChangeText={v.setTotpCode} style={s.input} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode"
              accessibilityLabel="Mã 6 số trong ứng dụng xác thực" />
            <Text style={s.hint}>Gõ mã rồi bấm Đăng nhập lại. Mất điện thoại thì gõ một mã khôi phục.</Text>
          </>
        ) : null}
        <Pressable style={s.check} disabled={!editable} onPress={() => v.setRememberMe(!v.rememberMe)} accessibilityRole="checkbox"
          accessibilityState={{ checked: v.rememberMe, disabled: !editable }} accessibilityLabel="Duy trì đăng nhập">
          <View style={[s.box, v.rememberMe && s.boxOn]}>{v.rememberMe ? <Check size={26} color={P.onMain} strokeWidth={3.4} /> : null}</View>
          <Text style={s.checkWord}>Duy trì đăng nhập</Text>
        </Pressable>
        <Text style={s.hint}>{v.rememberMe
          ? 'Bật: lần sau mở app sẽ vào thẳng, không cần đăng nhập lại.'
          : 'Tắt: khi đóng hẳn app và mở lại, phiên trên máy này bị xoá và phải đăng nhập lại. Đang có ca hoặc dữ liệu chờ gửi thì giữ phiên tới khi xong.'}</Text>
        {v.isSuccess ? <Note tone="ok" text="Đăng nhập thành công" />
          : <Key big tone="main" label={v.loading ? 'Đang xác thực…' : 'Đăng nhập'} loading={v.loading} onPress={v.onLogin} a11y="Đăng nhập" />}
        {v.slow ? <Note tone="warn" text="Máy chủ đang khởi động, vui lòng đợi (có thể mất tới 1 phút)" /> : null}
        <Key label="Tiếp tục bằng Google" disabled={v.loading || v.isSuccess} onPress={v.onGoogle} />
        <Key label="Chưa có tài khoản? Đăng ký" disabled={v.loading} onPress={v.onRegister} />
        {v.username.includes('@') ? <Key label="Gửi lại email xác minh" disabled={v.loading} onPress={v.onResend} /> : null}
        <Text style={s.hint}>Đăng nhập bằng tên đăng nhập hoặc mã nhân viên (không phân biệt hoa thường) hoặc email.</Text>
      </View>
    </View>
  );
}

/** Ca làm in shift: the time worked as the sign (tracking/ShiftAction's words). */
export function ShiftSign({ status, elapsed, line }: { status: string; elapsed: string; line?: string }) {
  return <Sign tone={status === 'ON_BREAK' ? 'rest' : 'live'} top="Thời gian làm việc" word={STATUS[status] || 'Đang trong ca'} figure={elapsed.slice(0, -3)} tail={elapsed.slice(-3)} note={line} />;
}

/** Ca làm in shift: every action of the shift on one keypad above the tab keys (the buttons of the page and of ShiftAction). */
export function ShiftKeys(p: {
  status: string; locked: boolean; ending: boolean; endingLabel?: string; resumeOpen: boolean; resuming: boolean; breaking: boolean; online: boolean; checkinBlocked: boolean;
  insetBottom: number; onCheckin: () => void; onBreak: () => void; onEnd: () => void; onConfirmEnd: () => void; onResume: () => void; onHeight?: (height: number) => void;
}) {
  const endLabel = p.ending ? p.endingLabel || 'Đang kết thúc ca...' : null;
  return (
    <View pointerEvents="box-none" style={[s.pin, { bottom: dockTop(p.insetBottom) }]}>
      <View style={s.deck} onLayout={e => p.onHeight?.(e.nativeEvent.layout.height)}>
        {p.status === 'ON_BREAK' ? (
          <>
            <Key big tone="main" label="Tiếp tục làm việc" onPress={p.onResume} loading={p.resuming} disabled={!p.resumeOpen} />
            <Key tone="bad" label={endLabel || 'Kết thúc ca'} onPress={p.onConfirmEnd} disabled={p.ending} a11y="Kết thúc ca" />
          </>
        ) : (
          <>
            <Key big tone="main" label="Chụp ảnh check-in" onPress={p.onCheckin} disabled={p.checkinBlocked} a11y="Check In hiện trường" />
            {p.locked ? null : (
              <View style={s.keyRow}>
                <Key big label="Tạm rời ca" onPress={p.onBreak} loading={p.breaking} disabled={!p.online} style={s.grow} />
                <View style={s.grow}>
                  <HoldKey label={endLabel || 'Giữ để kết thúc ca'} onComplete={p.onEnd} onActivate={p.onConfirmEnd} disabled={p.ending} a11y="Kết thúc ca"
                    hint="Giữ nút khoảng 1 giây để kết thúc ca; với trình đọc màn hình, app hỏi lại trước khi kết thúc" />
                </View>
              </View>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: P.ground },
  grow: { flex: 1, minWidth: 0 },
  key: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderWidth: RULE, borderBottomWidth: 7, borderColor: P.rule },
  keyBig: { minHeight: 84 },
  // pressed: the thick lower edge closes and the cap moves down by the same 4 px
  keyDown: { borderBottomWidth: RULE, marginTop: 4 },
  keyWords: { flexShrink: 1, alignItems: 'center' },
  keyLabel: { fontSize: 19, lineHeight: 24, fontWeight: '700', textAlign: 'center' },
  keyLabelBig: { fontSize: 22, lineHeight: 28, fontWeight: '800' },
  keySub: { fontSize: 15, lineHeight: 20, fontWeight: '500', textAlign: 'center' },
  keyRow: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  sign: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 18, borderBottomWidth: RULE, borderColor: P.rule },
  signTop: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  signWord: { fontSize: 38, lineHeight: 46, fontWeight: '800' },
  signFigure: { fontSize: 84, lineHeight: 90, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  signTail: { fontSize: 40, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: 0 },
  signNote: { fontSize: 16, lineHeight: 22, fontWeight: '500', marginTop: 2 },
  head: { fontSize: 17, lineHeight: 24, fontWeight: '700', color: P.ground, backgroundColor: P.rule, paddingHorizontal: 20, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 88, paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: RULE, borderColor: P.rule },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: P.ink },
  rowSub: { fontSize: 16, lineHeight: 22, fontWeight: '500', color: P.mute },
  rowKey: { minWidth: 112, maxWidth: 150 },
  figure: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: RULE, borderColor: P.rule },
  figureLabel: { fontSize: 18, lineHeight: 26, fontWeight: '600', color: P.mute },
  figureValue: { fontSize: 32, lineHeight: 40, fontWeight: '800', color: P.ink, fontVariant: ['tabular-nums'] },
  block: { paddingHorizontal: 20, paddingVertical: 14, gap: 10, borderBottomWidth: RULE, borderColor: P.rule },
  body: { fontSize: 18, lineHeight: 26, fontWeight: '500', color: P.ink },
  muted: { fontSize: 18, lineHeight: 26, fontWeight: '500', color: P.mute, paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: RULE, borderColor: P.rule },
  sent: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: P.good },
  problem: { fontSize: 18, lineHeight: 26, fontWeight: '700', color: P.bad },
  pin: { position: 'absolute', left: 0, right: 0 },
  deck: { backgroundColor: P.ground, borderTopWidth: RULE, borderColor: P.rule, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12, gap: 10 },
  tabs: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: P.ground, borderTopWidth: RULE, borderColor: P.rule },
  tab: { flex: 1, height: DOCK_HEIGHT - RULE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tabNext: { borderLeftWidth: RULE, borderColor: P.rule },
  tabOn: { backgroundColor: P.main },
  tabWord: { fontSize: 19, lineHeight: 26, fontWeight: '700', color: P.ink, textAlign: 'center' },
  tabWordTight: { fontSize: 15, lineHeight: 22 },
  tabWordOn: { fontWeight: '800', color: P.onMain },
  tabDot: { position: 'absolute', top: 9, right: 9, width: 12, height: 12, borderRadius: 6, backgroundColor: P.bad },
  form: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32, gap: 10 },
  label: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: P.ink, marginTop: 4 },
  input: { minHeight: 64, borderWidth: RULE, borderColor: P.rule, backgroundColor: P.key, paddingHorizontal: 14, fontSize: 20, fontWeight: '500', color: P.ink },
  showKey: { minWidth: 84 },
  hint: { fontSize: 15, lineHeight: 21, fontWeight: '500', color: P.mute },
  check: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64 },
  box: { width: 40, height: 40, borderWidth: RULE, borderColor: P.rule, backgroundColor: P.key, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: P.main },
  checkWord: { flex: 1, fontSize: 20, lineHeight: 26, fontWeight: '700', color: P.ink },
  note: { borderWidth: RULE, borderColor: P.rule, padding: 14, gap: 2 },
  noteTitle: { fontSize: 18, lineHeight: 24, fontWeight: '800', color: P.ink },
});
