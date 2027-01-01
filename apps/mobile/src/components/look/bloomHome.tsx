// Hướng H · Expressive (B270-2, vòng 3; theme/uiHuong.ts, not chosen): Hôm nay and Đăng nhập drawn with the pieces of
// look/bloom. Kept apart from that file so a screen that only needs the pieces (look/parts) does not load the home and
// login modules with them. Same data, same actions and the same words as home/HomeGon, home/HomeDashboard HomeAction and
// login/LoginCard.
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Camera, Check, ChevronRight } from 'lucide-react-native';
import { bloomLook as B } from '../../theme/bloom';
import HoldPlate, { type HoldSkin } from '../home/HoldPlate';
import { GpsProblemCard, gpsCardOf } from '../home/HomeDashboard';
import type { HomeGonProps } from '../home/HomeGon';
import { vnClock } from '../home/LiveClock';
import type { DayShift } from './dayline';
import type { LoginVm } from './keypad';
import { roleGroups } from '../../navigation/roleGroups';
import { dueLabel } from '../../api/tasks';
import { vnd } from '../../api/finance';
import { homeAction } from '../../utils/homeToday';
import { BloomKey, BloomPop, Cookie, Rise, SOFT, Spin, Squish, T, s } from './bloom';
import { Vui } from './bloomVui';

// ---- Hôm nay

const STATUS: Record<string, string> = { ACTIVE: 'Đang trong ca', ON_BREAK: 'Đang tạm rời', OVERTIME: 'Đang tăng ca', ENDED: 'Đã hết ca' };
/** One thing waiting for this person: how many in a cookie, what it is, and the one key that opens it. */
function Need({ n, title, sub, keyLabel, main, onPress, a11y, i }: { n?: number; title: string; sub?: string | null; keyLabel: string; main?: boolean; onPress: () => void; a11y?: string; i: number }) {
  return (
    <Rise i={2 + i}>
      <View style={s.need}>
        {n != null ? <View style={s.needBadge}><Cookie size={60} color={B.tint} /><Text style={[T.title, s.needN, { color: B.ink }]} numberOfLines={1}>{n}</Text></View> : null}
        <View style={s.needWords}><Text style={[T.strong, { color: B.ink }]}>{title}</Text>{sub ? <Text style={[T.small, { color: B.mute }]}>{sub}</Text> : null}</View>
        <BloomKey tone={main ? 'main' : 'plain'} label={keyLabel} onPress={onPress} a11y={a11y || `${keyLabel}: ${n != null ? `${n} ` : ''}${title}`} style={s.needKey} />
      </View>
    </Rise>
  );
}

/** The time worked in words, large numbers and small units ("2 giờ 05 phút"); "00h 00m" read as a broken clock (Claude chat 02/01 01:46). */
function Worked({ elapsed, on, mute }: { elapsed: string; on: string; mute: string }) {
  const [h = 0, m = 0] = (elapsed.match(/\d+/g) || []).map(Number);
  if (!h && !m) return <Text style={[T.big, { color: on }]}>Vừa vào ca</Text>;
  const n = h >= 10 ? T.huge : T.giant, unit = [T.title, { color: mute }];
  return <Text style={[n, { color: on }]}>{h ? <>{h}<Text style={unit}> giờ </Text>{String(m).padStart(2, '0')}</> : m}<Text style={unit}> phút</Text></Text>;
}

/** The one thing to do about the shift now (the rules of HomeAction), in the page under the shift block: the band floating over the tab
 *  bar covered the list (Claude chat 02/01 01:46). The accountant gets only the start and the end, the rule of the stub in HomeScreen. */
function ShiftKeys({ status, sh, onNavigate, accountant }: { status: string; sh: DayShift; onNavigate: HomeGonProps['onNavigate']; accountant?: boolean }) {
  const action = homeAction(status, sh.canStart);
  const open = () => onNavigate('TrackingTab');
  if (sh.onEnd && sh.endOpen && status === 'ACTIVE') return <HoldPlate skin={HOLD_END} label="Giữ để kết thúc ca" sub="Giữ nút khoảng 1 giây" onComplete={sh.onEnd} accessibilityLabel="Kết thúc ca" accessibilityHint="Lấy vị trí, gửi máy chủ rồi kết thúc ca" />;
  if (accountant && status !== 'NO_SHIFT') return null;
  // one above the other: side by side the two labels broke onto two lines (B270o 02/01 02:32)
  if (action === 'checkin') return (
    <View style={s.stack}>
      <BloomKey big icon={Camera} label="Chụp ảnh check-in" onPress={sh.onCheckin || open} a11y="Check-in ảnh tại điểm" hint="Mở Ca làm và bật camera" />
      <BloomKey big tone="plain" label="Ca làm" onPress={open} a11y="Mở Ca làm" />
    </View>
  );
  if (action === 'resume') return <BloomKey big label="Mở Ca làm để tiếp tục" onPress={open} />;
  if (action === 'history') return <BloomKey big tone="plain" label="Xem lịch sử check-in & ca" onPress={() => onNavigate('CheckinHistory')} />;
  return <HoldPlate skin={HOLD} label={sh.loading ? 'Đang tải…' : 'Giữ để vào ca'} sub="Giữ nút khoảng 1 giây" onComplete={sh.onStart} disabled={sh.loading || !sh.canStart} accessibilityLabel="Bắt đầu ca"
    accessibilityHint="Kiểm tra quyền vị trí, lấy GPS, gửi máy chủ rồi mở Ca làm" />;
}

/** Hôm nay, bản gọn (the props and rules of home/HomeGon), as a bento: the shift is the largest block, today's work the rest. */
export function HomeExpressive(p: HomeGonProps & { shift?: DayShift }) {
  const groups = roleGroups(p.role), accountant = groups.includes('accounting');
  const first = p.name.trim().split(' ').at(-1) || p.name;
  const word = STATUS[p.status] || 'Chưa vào ca', running = !!STATUS[p.status] && p.status !== 'ENDED';
  const gpsCard = gpsCardOf(p.status, p.gpsProblem);
  const todos = (p.todos || []).filter(x => x.key !== 'leave' && x.key !== 'tasks' && (x.key !== 'report' || (groups.some(r => r !== 'field') && (accountant || !p.report))));
  const todoRows = todos.map((x, i) => <Need key={x.key} i={i + 4} title={x.title} sub={x.sub} keyLabel="Mở" onPress={() => p.onNavigate(x.route)} a11y={`Mở: ${x.title}`} />);
  const shift = p.status === 'ACTIVE' || p.status === 'OVERTIME' ? B.hue.violet : p.status === 'ON_BREAK' ? SOFT : B.hue.plain;
  const open = `Ca ${p.hours}, ${word}${running ? ` · ${p.elapsed}` : ''}. Mở Ca làm`;
  const next = p.tasks?.find(x => x.dueAt);
  const since = p.shift?.shiftStart ? vnClock(p.shift.shiftStart) : null;
  const keys = p.shift ? <ShiftKeys status={p.status} sh={p.shift} onNavigate={p.onNavigate} accountant={accountant} /> : null;
  return (
    <View style={s.page}>
      <Rise><Text style={[T.big, { color: B.ink }]} accessibilityRole="header">Chào {first}</Text></Rise>
      {accountant ? (
        <Rise i={1} style={s.stack}>
          <Squish round={28} style={[s.line, { backgroundColor: shift.bg }]} onPress={() => p.onNavigate('TrackingTab')} a11y={open}>
            <Text style={[T.strong, s.shrink, { color: shift.on }]} numberOfLines={2}>Ca {p.hours} · {word}{running ? ` · ${p.elapsed}` : ''}</Text>
            <ChevronRight size={22} color={shift.on} strokeWidth={2.6} />
          </Squish>
          {keys}
        </Rise>
      ) : (
        <Rise i={1} style={s.stack}>
          <Squish round={44} style={[s.hero, { backgroundColor: shift.bg }]} onPress={() => p.onNavigate('TrackingTab')} a11y={open}>
            <Spin style={s.heroShape}><Cookie size={230} color={shift.shape} /></Spin>
            <View style={s.heroTop}>
              {running ? <View style={s.pill}><Text style={[T.small, { color: B.hue.lime.on }]}>{word}</Text></View> : null}
              <Text style={[T.small, { color: shift.mute }]}>Ca {p.hours}</Text>
            </View>
            {/* the shift has just started while Hôm nay is up: the mascot cheers by the time worked (look/bloomVui, he-thong 9) */}
            {running ? (p.justStarted ? <Vui kind="vao-ca" size={72}><Worked elapsed={p.elapsed} on={shift.on} mute={shift.mute} /></Vui> : <Worked elapsed={p.elapsed} on={shift.on} mute={shift.mute} />)
              : <Text style={[T.big, { color: shift.on }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{word}</Text>}
            {running && since ? <Text style={[T.strong, { color: shift.mute }]}>Vào lúc {since.hh}:{since.mm}</Text> : null}
            <View style={s.heroFoot}><Text style={[T.strong, { color: shift.on }]}>Mở Ca làm</Text><ChevronRight size={22} color={shift.on} strokeWidth={2.6} /></View>
          </Squish>
          {keys}
        </Rise>
      )}
      {gpsCard ? <GpsProblemCard card={gpsCard} onFix={p.onFixGps} /> : null}
      {!p.online ? <View style={[s.line, { backgroundColor: B.hue.plain.bg }]}><Text style={[T.strong, { color: B.bad }]}>Chưa có mạng{p.pending ? ` · ${p.pending} mục chờ gửi` : ''}</Text></View>
        : p.gpsOff && !gpsCard ? (
          <Squish round={28} style={[s.line, { backgroundColor: B.hue.plain.bg }]} onPress={() => p.onNavigate('TrackingTab')} a11y="Chưa bật vị trí. Chạm để bật.">
            <Text style={[T.strong, s.shrink, { color: B.bad }]}>Chưa bật vị trí. Chạm để bật.</Text>
          </Squish>
        ) : null}
      {accountant ? (
        <>
          <Text style={[T.title, s.section, { color: B.ink }]} accessibilityRole="header">Dòng tiền hôm nay</Text>
          {p.money ? (
            <>
              <Rise i={2}>
                {/* as tall as its words: the 208 of the shift block left Thu half empty (Claude chat 02/01 01:46) */}
                {/* money in and out colour only their figures (owner 02/01 02:44) */}
                <View style={[s.block, s.inBlock, { backgroundColor: B.hue.plain.bg }]}>
                  <Spin style={s.inShape}><Cookie size={130} color={B.hue.plain.shape} /></Spin>
                  <Text style={[T.strong, { color: B.mute }]}>Thu</Text>
                  <Text style={[T.money, { color: B.good }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>+{vnd(p.money.in)}</Text>
                </View>
              </Rise>
              <Rise i={3}><View style={[s.sum, { backgroundColor: B.hue.plain.bg }]}><Text style={[T.strong, { color: B.mute }]}>Chi</Text><Text style={[T.title, s.sumValue, { color: B.bad }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>−{vnd(p.money.out)}</Text></View></Rise>
              {p.money.cash != null ? <Rise i={4}><View style={[s.sum, { backgroundColor: B.hue.plain.bg }]}><Text style={[T.strong, { color: B.mute }]}>Tiền mặt còn</Text><Text style={[T.title, s.sumValue, { color: B.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{vnd(p.money.cash)}</Text></View></Rise> : null}
            </>
          ) : <Text style={[T.body, { color: B.mute }]}>{p.money === null ? 'Chưa tải được, kéo xuống để thử lại.' : 'Đang tải…'}</Text>}
          <Text style={[T.title, s.section, { color: B.ink }]} accessibilityRole="header">Cần làm</Text>
          {p.needs ? (
            <>
              {/* most urgent first: people waiting for their money, then bank lines, then papers */}
              {p.needs.asks ? <Need i={0} n={p.needs.asks} title="đề nghị ứng lương chờ duyệt" keyLabel="Duyệt" main onPress={() => p.onNavigate('AdvancePay')} /> : null}
              {p.needs.advances ? <Need i={1} n={p.needs.advances} title="khoản ứng lương chờ chuyển" keyLabel="Chuyển" main onPress={() => p.onNavigate('AdvancePay')} /> : null}
              {p.needs.untagged ? <Need i={2} n={p.needs.untagged} title="dòng ACB chưa phân loại" keyLabel="Phân loại" main onPress={() => p.onNavigate('FlowTab', { filter: 'untagged', ...(p.needs?.untaggedDay ? { day: p.needs.untaggedDay } : {}) })} /> : null}
              {p.needs.papers ? <Need i={3} n={p.needs.papers} title="giấy tờ máy đã đọc chờ xác nhận" keyLabel="Xác nhận" main onPress={() => p.onNavigate('ConfirmPapers')} /> : null}
              {p.needs.missing ? <Need i={4} n={p.needs.missing} title="chứng từ còn thiếu" keyLabel="Mở" onPress={() => p.onNavigate('Documents')} /> : null}
              {p.needs.tasks ? <Need i={5} n={p.needs.tasks} title="việc kế toán khác" keyLabel="Mở" onPress={() => p.onNavigate('Finance')} /> : null}
              {todoRows}
              {!Object.values(p.needs).some(Boolean) && !todoRows.length ? <Text style={[T.body, { color: B.mute }]}>Không còn việc cần làm.</Text> : null}
            </>
          ) : <Text style={[T.body, { color: B.mute }]}>Đang tải…</Text>}
        </>
      ) : (
        <>
          {p.report ? (
            <Rise i={2}>
              <View style={[s.block, { backgroundColor: B.hue.plain.bg }]}>
                <Text style={[T.title, { color: B.ink }]} accessibilityRole="header">Báo cáo hôm nay</Text>
                <Text style={[T.body, { color: B.ink }]}>{p.report.text}</Text>
                {p.report.state === 'sent' ? <Text style={[T.strong, { color: B.good }]} accessibilityRole="alert">Đã gửi báo cáo hôm nay.</Text>
                  : <BloomKey big label="Gửi báo cáo" loading={p.report.state === 'busy'} onPress={() => p.onSendReport?.(p.report!.text)} />}
                {p.report.state === 'error' ? <Text style={[T.strong, { color: B.bad }]} accessibilityRole="alert">Chưa gửi được. Kiểm tra mạng rồi bấm lại.</Text> : null}
              </View>
            </Rise>
          ) : null}
          <Rise i={2} style={s.row}>
            <Squish round={36} wrap={s.cell} style={[s.tile, { backgroundColor: SOFT.bg }]} onPress={() => p.onNavigate('TasksTab')} a11y={`${p.tasks ? p.tasks.length : 0} việc cần làm. Mở tab Việc`}>
              <Text style={[T.giant, { color: SOFT.on }]}>{p.tasks ? p.tasks.length : '–'}</Text>
              <Text style={[T.strong, { color: SOFT.mute }]}>việc cần làm</Text>
            </Squish>
            {groups.includes('office') ? (
              <Squish round={36} wrap={s.cell} style={[s.tile, { backgroundColor: B.hue.plain.bg }]} onPress={() => p.onNavigate('ScanPaper')} a11y="Chụp giấy tờ" hint="Máy đọc giấy và tự xếp đúng loại">
                <Camera size={44} color={B.ink} strokeWidth={2.2} />
                <Text style={[T.title, { color: B.ink }]}>Chụp giấy tờ</Text>
              </Squish>
            ) : (
              <View style={[s.cell, s.tile, { backgroundColor: B.hue.plain.bg }]}>
                <Text style={[T.strong, { color: B.mute }]}>Hạn gần nhất</Text>
                <Text style={[T.title, { color: B.ink }]}>{next?.dueAt ? dueLabel({ status: next.status, dueAt: next.dueAt }) : 'Chưa có hạn'}</Text>
              </View>
            )}
          </Rise>
          <Text style={[T.title, s.section, { color: B.ink }]} accessibilityRole="header">Việc của tôi</Text>
          {p.tasks === null ? <Text style={[T.body, { color: B.mute }]}>Đang tải…</Text>
            : !p.tasks.length ? <Text style={[T.body, { color: B.mute }]}>Hôm nay chưa có việc được giao.</Text>
            : p.tasks.slice(0, 3).map((task, i) => {
              const h = B.hue.plain;
              return (
                <Rise key={task.id} i={3 + i}>
                  <View style={[s.block, { backgroundColor: h.bg }]}>
                    {task.dueAt ? <Text style={[T.strong, { color: h.mute }]}>{dueLabel({ status: task.status, dueAt: task.dueAt })}</Text> : null}
                    <Text style={[T.title, { color: h.on }]} numberOfLines={2}>{task.name}</Text>
                    <BloomKey tone="ink" label={task.requirePhoto ? 'Chụp ảnh xong việc' : 'Xong'} icon={task.requirePhoto ? Camera : Check}
                      onPress={() => p.onNavigate('TaskDetail', { task, finish: Date.now() })} a11y={`Xong việc ${task.name}`} />
                  </View>
                </Rise>
              );
            })}
          {p.tasks && p.tasks.length > 3 ? <BloomKey tone="plain" label={`Xem cả ${p.tasks.length} việc`} onPress={() => p.onNavigate('TasksTab')} /> : null}
          {todoRows}
        </>
      )}
    </View>
  );
}

const HOLD: HoldSkin = {
  plate: { minHeight: 76, borderRadius: 38, backgroundColor: B.hue.lime.bg, paddingHorizontal: 20, paddingVertical: 8, overflow: 'hidden' },
  sweep: { backgroundColor: B.limeDeep },
  label: { ...T.keyBig, color: B.hue.lime.on, textAlign: 'center' },
  sub: { ...T.small, color: B.hue.lime.mute, textAlign: 'center' },
  off: { plate: { backgroundColor: B.hue.plain.bg }, label: { color: B.hue.plain.mute } },
};
// the lime is the one mark of the running shift (owner 02/01 02:49), so the key that ends it is the quiet block
const HOLD_END: HoldSkin = {
  ...HOLD,
  plate: { ...HOLD.plate, backgroundColor: B.hue.plain.bg },
  sweep: { backgroundColor: B.fieldLine },
  label: { ...HOLD.label, color: B.ink },
  sub: { ...HOLD.sub, color: B.mute },
};

// ---- Đăng nhập

function Note({ tone, title, text }: { tone: 'danger' | 'warn' | 'ok' | 'info'; title?: string; text: string }) {
  // a refusal or a success colours only its words; the rest stands on the tint
  const bad = tone === 'danger', bg = bad || tone === 'ok' ? B.hue.plain.bg : B.tint, on = bad ? B.bad : tone === 'ok' ? B.good : B.ink;
  return (
    <View style={[s.note, { backgroundColor: bg }]} accessibilityRole={bad ? 'alert' : undefined} accessibilityLiveRegion={bad ? 'assertive' : 'polite'}>
      {title ? <Text style={[T.strong, { color: on }]}>{title}</Text> : null}
      <Text style={[T.body, { color: title ? B.ink : on }]}>{text}</Text>
    </View>
  );
}
// the field being typed in wears the action colour, 3 px
function Field(p: React.ComponentProps<typeof TextInput>) {
  const [on, setOn] = useState(false);
  return <TextInput placeholderTextColor={B.mute} {...p} style={[s.input, on && s.inputOn, p.style]} onFocus={() => setOn(true)} onBlur={() => setOn(false)} />;
}

/** Đăng nhập: a violet field with the shapes turning, then the form on a round sheet (the fields, words and rules of login/LoginCard). */
export function LoginExpressive(v: LoginVm) {
  const [show, setShow] = useState(false);
  const editable = !v.loading && !v.isSuccess;
  return (
    <View style={s.flex}>
      <View style={s.loginTop}>
        <Spin style={s.loginCookie}><Cookie size={250} color={B.hue.violet.shape} /></Spin>
        <Spin style={s.loginCookie2} secs={40}><Cookie size={120} color={B.tint} /></Spin>
        <View pointerEvents="none" style={s.loginDot} />
        <Rise><Text style={[T.strong, { color: B.hue.violet.mute }]}>Bảo Long Scrap</Text></Rise>
        <Rise i={1}><Text style={[T.huge, { color: B.hue.violet.on }]} accessibilityRole="header">Đăng nhập</Text></Rise>
      </View>
      <Rise i={2} style={s.form}>
        {v.notice ? <Note tone={v.notice.tone} title={v.notice.title} text={v.notice.message} /> : null}
        <Text style={[T.strong, s.label]}>Tài khoản</Text>
        <Field placeholder="Tên đăng nhập hoặc email" value={v.username} onChangeText={v.setUsername} autoCapitalize="none" autoComplete="username" autoCorrect={false} editable={editable}
          accessibilityLabel="Tên đăng nhập hoặc email" />
        {v.username.includes('@') ? <Text style={[T.small, s.hint]}>Có "@": đăng nhập bằng email đã xác minh.</Text> : null}
        <Text style={[T.strong, s.label]}>Mật khẩu</Text>
        <View style={s.keyRow}>
          <Field style={s.grow} placeholder="Nhập mật khẩu..." value={v.password} onChangeText={v.setPassword} secureTextEntry={!show} autoCapitalize="none" autoComplete="current-password"
            editable={editable} accessibilityLabel="Mật khẩu" />
          <BloomKey tone="plain" label={show ? 'Ẩn' : 'Hiện'} onPress={() => setShow(!show)} a11y={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} style={s.showKey} />
        </View>
        {v.totpCode !== null ? (
          <>
            <Text style={[T.strong, s.label]}>Mã 6 số trong ứng dụng xác thực</Text>
            <Field value={v.totpCode} onChangeText={v.setTotpCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" accessibilityLabel="Mã 6 số trong ứng dụng xác thực" />
            <Text style={[T.small, s.hint]}>Gõ mã rồi bấm Đăng nhập lại. Mất điện thoại thì gõ một mã khôi phục.</Text>
          </>
        ) : null}
        <Pressable style={s.check} disabled={!editable} onPress={() => v.setRememberMe(!v.rememberMe)} accessibilityRole="checkbox" accessibilityState={{ checked: v.rememberMe, disabled: !editable }}
          accessibilityLabel="Duy trì đăng nhập">
          <View style={[s.box, v.rememberMe && s.boxOn]}>{v.rememberMe ? <BloomPop from={0.3}><Check size={24} color={B.key.on} strokeWidth={3.4} /></BloomPop> : null}</View>
          <Text style={[T.strong, { color: B.ink }]}>Duy trì đăng nhập</Text>
        </Pressable>
        <Text style={[T.small, s.hint]}>{v.rememberMe
          ? 'Bật: lần sau mở app sẽ vào thẳng, không cần đăng nhập lại.'
          : 'Tắt: khi đóng hẳn app và mở lại, phiên trên máy này bị xoá và phải đăng nhập lại. Đang có ca hoặc dữ liệu chờ gửi thì giữ phiên tới khi xong.'}</Text>
        {v.isSuccess ? <Note tone="ok" text="Đăng nhập thành công" />
          : <BloomKey big label={v.loading ? 'Đang xác thực…' : 'Đăng nhập'} loading={v.loading} onPress={v.onLogin} a11y="Đăng nhập" />}
        {v.slow ? <Note tone="warn" text="Máy chủ đang khởi động, vui lòng đợi (có thể mất tới 1 phút)" /> : null}
        <BloomKey tone="plain" label="Tiếp tục bằng Google" disabled={v.loading || v.isSuccess} onPress={v.onGoogle} />
        <BloomKey tone="plain" label="Chưa có tài khoản? Đăng ký" disabled={v.loading} onPress={v.onRegister} />
        {v.username.includes('@') ? <BloomKey tone="plain" label="Gửi lại email xác minh" disabled={v.loading} onPress={v.onResend} /> : null}
        <Text style={[T.small, s.hint]}>Đăng nhập bằng tên đăng nhập hoặc mã nhân viên (không phân biệt hoa thường) hoặc email.</Text>
      </Rise>
    </View>
  );
}

