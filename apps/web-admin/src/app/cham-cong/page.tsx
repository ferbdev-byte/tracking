'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  NO_FIX, PENDING_KEY, PUNCH_LABEL, PUNCH_PATH, PUNCH_TOKEN_KEY, actionsFor, clockText, outcomeOf, outsideSiteNote, pendingFor, punchBody, refusalText,
  type PendingPunch, type PunchKind, type ShiftNow,
} from '../../lib/chamCong';
import { call } from '../../lib/staffApi';
import { LEAVE_STATUS, LEAVE_TYPES, leaveError, leaveFormError, leaveSpan, leaveTypeName, myLeaves, overtimeRefusal, type Leave } from '../../lib/donNghi';

interface Me { id: string; fullName?: string | null; username: string }
const BIG_KEY = 'cong_viec_chu_to'; // same A+ choice as /cong-viec
type Notice = { tone: 'ok' | 'warn' | 'bad'; text: string; guide?: boolean } | null;

/** The place at the moment of the press. 'denied' blocks the punch (as in the app); no fix sends the punch without a place. */
function placeNow(): Promise<{ latitude: number; longitude: number; accuracy: number } | 'denied' | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => resolve(e.code === e.PERMISSION_DENIED ? 'denied' : null),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  });
}

/** B121: after "Ra ca" the server has no open shift; "chưa vào ca" read as if the day's work was lost. */
function shiftLine(shift: ShiftNow | null, endedAt: string | null = null): string {
  if (!shift) return endedAt ? `Đã ra ca lúc ${clockText(endedAt)}. Hiện bạn không trong ca.` : 'Hiện bạn không trong ca.';
  const from = `Vào ca lúc ${clockText(shift.startTime)}${shift.isLate ? ' (vào trễ)' : ''}.`;
  if (shift.status === 'ON_BREAK') return `${from} Đang nghỉ trưa.`;
  if (shift.status === 'OVERTIME') return `${from} Đang tăng ca.`;
  return `${from} Đang làm việc.`;
}

export default function ChamCongPage() {
  const [token, setTokenState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [shift, setShift] = useState<ShiftNow | null>(null);
  const [pending, setPending] = useState<PendingPunch | null>(null);
  const [endedAt, setEndedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState<string | null>(null);   // null: chưa cần mã hai lớp
  const [big, setBig] = useState(false);
  const [leaves, setLeaves] = useState<Leave[] | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [leaveType, setLeaveType] = useState('OTHER');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const signOut = useCallback((text?: string) => {
    localStorage.removeItem(PUNCH_TOKEN_KEY);
    setTokenState(null);
    setMe(null);
    setShift(null);
    setEndedAt(null);
    setNotice(text ? { tone: 'warn', text } : null);
  }, []);

  const load = useCallback(async (t: string) => {
    const [meRes, shiftRes] = await Promise.all([call('/api/v1/auth/me', {}, t), call('/api/v1/attendance/current', {}, t)]);
    if (meRes.status === 401 || shiftRes.status === 401) return signOut('Phiên đăng nhập đã hết. Đăng nhập lại để chấm công.');
    if (meRes.status !== 200 || shiftRes.status !== 200) {
      setNotice({ tone: 'warn', text: 'Không tải được trạng thái ca. Kiểm tra mạng rồi bấm Tải lại.' });
      return;
    }
    setMe(meRes.body.user);
    setShift(shiftRes.body.data);
    setPending(pendingFor(localStorage.getItem(PENDING_KEY), meRes.body.user.id));
    // The leave list never blocks punching: without it the page only hides "Đơn nghỉ của tôi".
    const leavesRes = await call('/api/v1/leaves', {}, t);
    setLeaves(leavesRes.status === 200 ? myLeaves(leavesRes.body?.data || [], meRes.body.user.id) : null);
  }, [signOut]);

  const send = useCallback(async (p: PendingPunch, t: string) => {
    setBusy('Đang gửi...');
    const res = await call(PUNCH_PATH[p.kind], { method: 'POST', body: JSON.stringify(punchBody(p)) }, t);
    setBusy('');
    const outcome = outcomeOf(res.status);
    if (outcome === 'retry') {
      setNotice({ tone: 'warn', text: `Chưa gửi được vì mất mạng. Lượt ${PUNCH_LABEL[p.kind]} lúc ${clockText(p.deviceTime)} vẫn giữ trên máy. Có mạng thì bấm Gửi lại.` });
      return;
    }
    if (outcome === 'signed-out') return signOut('Phiên đăng nhập đã hết. Đăng nhập lại, lượt chấm công đang chờ sẽ được gửi lại.');
    localStorage.removeItem(PENDING_KEY);
    setPending(null);
    if (outcome === 'done') {
      const noPlace = p.kind !== 'resume' && p.accuracy === NO_FIX.accuracy;
      const outside = p.kind === 'start' ? outsideSiteNote(res.body?.data?.site) : '';
      setEndedAt(p.kind === 'end' ? p.deviceTime : null);
      setNotice({ tone: outside ? 'warn' : 'ok', text: `Đã ${PUNCH_LABEL[p.kind].toLowerCase()} lúc ${clockText(p.deviceTime)}.${outside}${noPlace ? ' Máy chưa lấy được vị trí, quản lý sẽ thấy lượt này không có vị trí.' : ''}` });
    } else {
      setNotice({ tone: 'bad', text: refusalText(res.body) });
    }
    await load(t);
  }, [load, signOut]);

  useEffect(() => {
    const t = localStorage.getItem(PUNCH_TOKEN_KEY);
    setTokenState(t);
    setBig(localStorage.getItem(BIG_KEY) === '1');
    setReady(true);
    if (t) void load(t);
  }, [load]);

  // Back online: send the kept punch without waiting for a press.
  useEffect(() => {
    if (!pending || !token) return;
    const retry = () => { void send(pending, token); };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [pending, token, send]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy('Đang đăng nhập...');
    setNotice(null);
    const res = await call('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ username: username.trim(), password, ...(totpCode ? { totpCode } : {}) }) });
    setBusy('');
    if (res.status === 200 && res.body?.token) {
      localStorage.setItem(PUNCH_TOKEN_KEY, res.body.token);
      setTokenState(res.body.token);
      setPassword('');
      setTotpCode(null);
      await load(res.body.token);
      return;
    }
    const totp = res.body?.code === 'TOTP_REQUIRED' || res.body?.code === 'TOTP_INVALID';
    if (totp) setTotpCode('');
    const text = res.status === null ? 'Không kết nối được. Kiểm tra mạng rồi thử lại.'
      : totp ? (res.body?.error || 'Nhập mã 6 số trong ứng dụng xác thực.')
      : res.status === 401 ? 'Sai tên đăng nhập hoặc mật khẩu.'
      : res.status === 403 ? 'Tài khoản đã bị khóa. Báo quản lý.'
      : res.status === 429 ? 'Nhập sai nhiều lần. Chờ ít phút rồi thử lại.'
      : res.status === 400 ? (res.body?.error || 'Nhập tên đăng nhập và mật khẩu.')
      : 'Máy chủ đang bận. Thử lại sau ít phút.';
    setNotice({ tone: 'bad', text });
  }

  async function punch(kind: PunchKind) {
    if (!token || !me || busy) return;
    if (kind === 'end' && !window.confirm('Bạn muốn ra ca bây giờ?')) return;
    let place = NO_FIX;
    if (kind !== 'resume') {
      setBusy('Đang lấy vị trí...');
      const found = await placeNow();
      if (found === 'denied') {
        setBusy('');
        setNotice({ tone: 'bad', text: 'Máy chưa cho trang này dùng Vị trí nên chưa chấm công được.', guide: true });
        return;
      }
      if (found) place = found;
    }
    const p: PendingPunch = { kind, userId: me.id, eventId: crypto.randomUUID(), deviceTime: new Date().toISOString(), ...place };
    localStorage.setItem(PENDING_KEY, JSON.stringify(p));
    setPending(p);
    await send(p, token);
  }

  // Same call as the app's "Bắt đầu tăng ca": starts at once, the server checks the time window and the shift.
  async function startOvertime() {
    if (!token || busy || !window.confirm('Bắt đầu tăng ca bây giờ? Làm xong thì bấm Ra ca.')) return;
    setBusy('Đang đăng ký tăng ca...');
    const res = await call('/api/v1/attendance/overtime/start', { method: 'POST', body: '{}' }, token);
    setBusy('');
    if (res.status === 401) return signOut('Phiên đăng nhập đã hết. Đăng nhập lại để tăng ca.');
    if (res.status === 200) setNotice({ tone: 'ok', text: 'Đã bắt đầu tăng ca. Làm xong thì bấm Ra ca.' });
    else setNotice({ tone: 'bad', text: res.status === null ? 'Không kết nối được. Kiểm tra mạng rồi thử lại.' : overtimeRefusal(res.body) });
    await load(token);
  }

  async function sendLeave(e: React.FormEvent) {
    e.preventDefault();
    if (!token || leaveBusy) return;
    const wrong = leaveFormError({ startDate, endDate, reason });
    if (wrong) return setNotice({ tone: 'bad', text: wrong });
    setLeaveBusy(true);
    const res = await call('/api/v1/leaves', { method: 'POST', body: JSON.stringify({ type: leaveType, startDate, endDate, reason: reason.trim() }) }, token, 60000);
    setLeaveBusy(false);
    if (res.status === 401) return signOut('Phiên đăng nhập đã hết. Đăng nhập lại để xin nghỉ.');
    if (res.status === 201) {
      setNotice({ tone: 'ok', text: 'Đã gửi đơn xin nghỉ. Quản lý duyệt trên web hoặc app, kết quả hiện ở Đơn nghỉ của tôi.' });
      setLeaveOpen(false);
      setStartDate(''); setEndDate(''); setReason('');
      await load(token);
    } else {
      setNotice({ tone: 'bad', text: leaveError(res.status, 'create') });
    }
  }

  async function cancelLeave(l: Leave) {
    if (!token || leaveBusy || !window.confirm(`Hủy đơn nghỉ ${leaveSpan(l).toLowerCase()}?`)) return;
    setLeaveBusy(true);
    const res = await call(`/api/v1/leaves/${encodeURIComponent(l.id)}/cancel`, { method: 'POST', body: '{}' }, token);
    setLeaveBusy(false);
    if (res.status === 401) return signOut('Phiên đăng nhập đã hết. Đăng nhập lại để hủy đơn.');
    setNotice(res.status === 200 ? { tone: 'ok', text: 'Đã hủy đơn nghỉ.' } : { tone: 'bad', text: leaveError(res.status, 'cancel') });
    await load(token);
  }

  function toggleBig() {
    localStorage.setItem(BIG_KEY, big ? '0' : '1');
    setBig(!big);
  }

  async function logout() {
    if (token) await call('/api/v1/auth/logout', { method: 'POST', body: '{}' }, token);
    signOut();
  }

  // Heights are inline: on touch screens globals.css sets every button to min-height 44px, outside Tailwind's layers.
  const toneClass = { ok: 'bg-emerald-50 text-emerald-900 border-emerald-300', warn: 'bg-amber-50 text-amber-900 border-amber-300', bad: 'bg-red-50 text-red-900 border-red-300' };

  return (
    <main className="h-full w-full overflow-y-auto bg-stone-50 text-stone-900" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className={`mx-auto flex min-h-full max-w-md flex-col gap-5 px-5 py-6 leading-relaxed ${big ? 'text-[20px]' : 'text-[17px]'}`}>
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Chấm công</h1>
          <div className="flex items-center gap-1">
            <button type="button" onClick={toggleBig} aria-pressed={big} aria-label={big ? 'Chữ thường' : 'Chữ to hơn'} style={{ minHeight: 44, minWidth: 44 }} className="rounded-lg border border-stone-300 bg-white px-3 font-bold">A+</button>
            {me ? <button type="button" onClick={logout} className="min-h-11 rounded-lg px-3 text-base text-stone-600 underline">Đăng xuất</button> : null}
          </div>
        </header>
        <p className="text-stone-700">Màn này để vào ca, ra ca, đăng ký tăng ca và xin nghỉ.</p>

        {notice ? (
          <div role="status" className={`rounded-xl border p-4 ${toneClass[notice.tone]}`}>
            <p>{notice.text}</p>
            {notice.guide ? <Link href="/cham-cong/huong-dan" className="mt-2 inline-block font-semibold underline">Xem cách cho phép Vị trí</Link> : null}
          </div>
        ) : null}

        {!ready ? null : !token || !me ? (
          token ? (
            <div className="flex flex-col gap-3">
              <p>Đang tải trạng thái ca...</p>
              <button type="button" onClick={() => load(token)} style={{ minHeight: 48 }} className="rounded-xl border border-stone-300 bg-white font-semibold">Tải lại</button>
            </div>
          ) : (
            <form onSubmit={signIn} className="flex flex-col gap-4">
              <p>Đăng nhập bằng tài khoản nhân viên, giống trên app.</p>
              <label className="flex flex-col gap-1">
                <span className="font-semibold">Tên đăng nhập hoặc mã nhân viên</span>
                <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" required style={{ minHeight: 48 }} className="rounded-xl border border-stone-300 bg-white px-4 text-[17px]" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold">Mật khẩu</span>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required style={{ minHeight: 48 }} className="rounded-xl border border-stone-300 bg-white px-4 text-[17px]" />
              </label>
              {totpCode !== null && (
                <label className="flex flex-col gap-1">
                  <span className="font-semibold">Mã 6 số trong ứng dụng xác thực</span>
                  <input value={totpCode} onChange={(e) => setTotpCode(e.target.value)} autoComplete="one-time-code" inputMode="numeric" required style={{ minHeight: 48 }} className="rounded-xl border border-stone-300 bg-white px-4 text-[17px]" />
                  <span className="text-[15px] text-stone-600">Mất điện thoại thì nhập một mã khôi phục.</span>
                </label>
              )}
              <button type="submit" disabled={!!busy} style={{ minHeight: 56 }} className="rounded-xl bg-teal-700 text-lg font-bold text-white disabled:opacity-60">{busy || 'Đăng nhập'}</button>
            </form>
          )
        ) : (
          <section className="flex flex-col gap-4" aria-label="Ca làm hôm nay">
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <p className="text-lg font-semibold">{me.fullName || me.username}</p>
              <p>{shiftLine(shift, endedAt)}</p>
            </div>
            {pending ? (
              <button type="button" disabled={!!busy} onClick={() => send(pending, token)} style={{ minHeight: 96 }} className="rounded-2xl bg-amber-600 text-2xl font-bold text-white disabled:opacity-60">
                {busy || `Gửi lại lượt ${PUNCH_LABEL[pending.kind]}`}
              </button>
            ) : (
              actionsFor(shift).map((kind, i) => (
                <button key={kind} type="button" disabled={!!busy} onClick={() => punch(kind)} style={{ minHeight: i === 0 ? 112 : 64 }}
                  className={`rounded-2xl text-2xl font-bold disabled:opacity-60 ${i === 0 ? 'text-white ' + (kind === 'end' ? 'bg-stone-800' : 'bg-teal-700') : 'border-2 border-stone-800 bg-white text-stone-900'}`}>
                  {busy && i === 0 ? busy : PUNCH_LABEL[kind]}
                </button>
              ))
            )}
            {!pending && shift?.status === 'ACTIVE' ? (
              <button type="button" disabled={!!busy} onClick={startOvertime} style={{ minHeight: 56 }} className="rounded-2xl border-2 border-teal-700 bg-white text-xl font-bold text-teal-800 disabled:opacity-60">
                Đăng ký tăng ca
              </button>
            ) : null}
            <p className="text-base text-stone-600">Trang chỉ lấy vị trí đúng lúc bạn bấm nút. Khi tắt màn hình, trang không theo dõi vị trí như app.</p>

            <section className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4" aria-label="Xin nghỉ">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-bold">Xin nghỉ</h2>
                <button type="button" onClick={() => setLeaveOpen(!leaveOpen)} aria-expanded={leaveOpen} style={{ minHeight: 48 }} className="rounded-xl border border-stone-300 px-4 font-semibold">
                  {leaveOpen ? 'Đóng' : 'Viết đơn'}
                </button>
              </div>
              {leaveOpen ? (
                <form onSubmit={sendLeave} className="flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold">Loại nghỉ</span>
                    <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)} style={{ minHeight: 48 }} className="rounded-xl border border-stone-300 bg-white px-3">
                      {Object.entries(LEAVE_TYPES).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="font-semibold">Từ ngày</span>
                      <input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); if (!endDate) setEndDate(e.target.value); }} required style={{ minHeight: 48 }} className="rounded-xl border border-stone-300 bg-white px-3" />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-semibold">Đến ngày</span>
                      <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} required style={{ minHeight: 48 }} className="rounded-xl border border-stone-300 bg-white px-3" />
                    </label>
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-semibold">Lý do</span>
                    <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} required className="rounded-xl border border-stone-300 bg-white p-3" />
                  </label>
                  <button type="submit" disabled={leaveBusy} style={{ minHeight: 56 }} className="rounded-xl bg-teal-700 text-lg font-bold text-white disabled:opacity-60">{leaveBusy ? 'Đang gửi...' : 'Gửi đơn cho quản lý'}</button>
                </form>
              ) : null}
              {leaves?.length ? (
                <>
                  <h3 className="font-semibold">Đơn nghỉ của tôi</h3>
                  <ul className="flex flex-col gap-2">
                    {leaves.slice(0, 10).map((l) => (
                      <li key={l.id} className="flex flex-col gap-1 rounded-lg bg-stone-100 p-3">
                        <p><span className="font-semibold">{leaveTypeName(l.type)}</span>, {leaveSpan(l).toLowerCase()}: {LEAVE_STATUS[l.status] || l.status}</p>
                        {l.status === 'REJECTED' && l.rejectReason ? <p className="text-stone-700">Lý do từ chối: {l.rejectReason}</p> : null}
                        {l.status === 'PENDING' ? (
                          <button type="button" disabled={leaveBusy} onClick={() => cancelLeave(l)} style={{ minHeight: 44 }} className="self-start rounded-lg px-2 text-base text-stone-700 underline disabled:opacity-60">Hủy đơn</button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </section>
          </section>
        )}

        <footer className="mt-auto flex flex-col gap-2 pt-4 text-base">
          {me ? <Link href="/cong-viec" className="font-semibold text-teal-800 underline">Xem việc được giao (Công việc)</Link> : null}
          <Link href="/cham-cong/huong-dan" className="font-semibold text-teal-800 underline">Cách đưa trang này ra màn hình chính iPhone</Link>
        </footer>
      </div>
    </main>
  );
}
