'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { PUNCH_TOKEN_KEY } from '../../lib/chamCong';
import { call } from '../../lib/staffApi';
import {
  PAPER_ACCEPT, PAPER_MAX_BYTES, PHOTO_ACCEPT, TASK_PHOTO_MAX, canSendPaper, dueLabel, inOrder, isOverdue, paperNote, statusLabel, taskError,
  type GivenTask, type MyTask,
} from '../../lib/congViec';

interface Me { id: string; fullName?: string | null; username: string; role?: string | null }
type Notice = { tone: 'ok' | 'warn' | 'bad'; text: string } | null;
type Panel = { id: string; kind: 'done' | 'paper' } | null;

const BIG_KEY = 'cong_viec_chu_to';
const toneClass = { ok: 'bg-emerald-50 text-emerald-900 border-emerald-300', warn: 'bg-amber-50 text-amber-900 border-amber-300', bad: 'bg-red-50 text-red-900 border-red-300' };
const statusClass: Record<string, string> = { PENDING: 'bg-stone-200 text-stone-800', IN_PROGRESS: 'bg-sky-100 text-sky-900', COMPLETED: 'bg-emerald-100 text-emerald-900' };

export default function CongViecPage() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [tab, setTab] = useState<'mine' | 'given'>('mine');
  const [mine, setMine] = useState<MyTask[] | null>(null);
  const [given, setGiven] = useState<GivenTask[] | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState('');
  const [panel, setPanel] = useState<Panel>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<Record<string, string[]>>({});
  const [big, setBig] = useState(false);

  const signedOut = useCallback(() => {
    localStorage.removeItem(PUNCH_TOKEN_KEY);
    setToken(null);
    setMe(null);
    setNotice({ tone: 'warn', text: 'Phiên đăng nhập đã hết. Đăng nhập lại ở trang Chấm công.' });
  }, []);

  const load = useCallback(async (t: string) => {
    const meRes = await call('/api/v1/auth/me', {}, t);
    if (meRes.status === 401) return signedOut();
    if (meRes.status !== 200) return setNotice({ tone: 'warn', text: 'Không tải được. Kiểm tra mạng rồi bấm Tải lại.' });
    const user: Me = meRes.body.user;
    setMe(user);
    const [mineRes, givenRes] = await Promise.all([call(`/api/v1/tasks/${encodeURIComponent(user.id)}`, {}, t), call('/api/v1/tasks/assigned', {}, t)]);
    if (mineRes.status === 401 || givenRes.status === 401) return signedOut();
    if (mineRes.status === 200 && Array.isArray(mineRes.body)) setMine(mineRes.body);
    else setNotice({ tone: 'warn', text: taskError(mineRes.status, mineRes.body) });
    if (givenRes.status === 200) setGiven(givenRes.body?.data || []);
  }, [signedOut]);

  useEffect(() => {
    const t = localStorage.getItem(PUNCH_TOKEN_KEY);
    setToken(t);
    setBig(localStorage.getItem(BIG_KEY) === '1');
    setReady(true);
    if (t) void load(t);
  }, [load]);

  function toggleBig() {
    localStorage.setItem(BIG_KEY, big ? '0' : '1');
    setBig(!big);
  }

  function openPanel(id: string, kind: 'done' | 'paper') {
    setPanel(panel?.id === id && panel.kind === kind ? null : { id, kind });
    setFiles([]);
    setNote('');
  }

  async function after(res: { status: number | null; body: any }, okText: string) {
    setBusy('');
    if (res.status === 401) return signedOut();
    if (res.status !== null && res.status >= 200 && res.status < 300) {
      setNotice({ tone: 'ok', text: okText });
      setPanel(null);
      if (token) await load(token);
    } else {
      setNotice({ tone: 'bad', text: taskError(res.status, res.body) });
    }
  }

  async function startWork(task: MyTask) {
    if (!token || busy) return;
    setBusy('Đang lưu...');
    await after(await call(`/api/v1/tasks/${encodeURIComponent(task.id)}/status`, { method: 'PUT', body: JSON.stringify({ status: 'IN_PROGRESS' }) }, token), `Đã chuyển "${task.name}" sang Đang làm.`);
  }

  async function finish(task: MyTask) {
    if (!token || busy) return;
    if (task.requirePhoto && !files.length) return setNotice({ tone: 'bad', text: 'Việc này cần ít nhất 1 ảnh khi báo xong. Chọn ảnh rồi bấm lại.' });
    if (files.length > TASK_PHOTO_MAX) return setNotice({ tone: 'bad', text: `Chọn tối đa ${TASK_PHOTO_MAX} ảnh.` });
    const form = new FormData();
    files.forEach(f => form.append('photos', f));
    if (note.trim()) form.append('note', note.trim());
    setBusy('Đang gửi...');
    await after(await call(`/api/v1/tasks/${encodeURIComponent(task.id)}/complete`, { method: 'POST', body: form }, token, 120000), `Đã báo xong "${task.name}". Người giao sẽ nhận tin.`);
  }

  async function sendPaper(task: MyTask) {
    if (!token || busy) return;
    const file = files[0];
    if (!file) return setNotice({ tone: 'bad', text: 'Chọn một tệp chứng từ (ảnh, PDF, Excel hoặc Word).' });
    if (file.size > PAPER_MAX_BYTES) return setNotice({ tone: 'bad', text: 'Tệp lớn hơn 5 MB. Chụp lại nhỏ hơn hoặc chọn tệp khác.' });
    const form = new FormData();
    form.append('file', file);
    form.append('note', paperNote(task, note));
    setBusy('Đang gửi...');
    const res = await call('/api/v1/accounting/files', { method: 'POST', body: form }, token, 120000);
    await after(res, res.body?.already ? 'Tệp này đã có trong hộp chứng từ của kế toán.' : `Đã gửi chứng từ kèm việc "${task.name}" cho kế toán.`);
  }

  async function showPhotos(task: GivenTask) {
    if (!token || busy) return;
    setBusy('Đang mở ảnh...');
    const res = await call(`/api/v1/tasks/${encodeURIComponent(task.id)}/photos`, {}, token);
    setBusy('');
    if (res.status === 200) setPhotos(p => ({ ...p, [task.id]: res.body?.data || [] }));
    else setNotice({ tone: 'bad', text: taskError(res.status, res.body) });
  }

  const list: (MyTask | GivenTask)[] = tab === 'mine' ? inOrder(mine || []) : inOrder(given || []);
  const loaded = tab === 'mine' ? mine !== null : given !== null;
  const btn = 'rounded-xl px-4 font-semibold disabled:opacity-60';

  // Heights are inline: on touch screens globals.css sets every button to min-height 44px, outside Tailwind's layers.
  return (
    <main className="h-full w-full overflow-y-auto bg-stone-50 text-stone-900" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className={`mx-auto flex min-h-full max-w-2xl flex-col gap-5 px-5 py-6 leading-relaxed ${big ? 'text-[20px]' : 'text-[17px]'}`}>
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Công việc</h1>
          <button type="button" onClick={toggleBig} aria-pressed={big} aria-label={big ? 'Chữ thường' : 'Chữ to hơn'} style={{ minHeight: 44, minWidth: 44 }} className="rounded-lg border border-stone-300 bg-white px-3 font-bold">A+</button>
        </header>
        <p className="text-stone-700">Màn này để xem việc được giao cho bạn và việc bạn đã giao. Bạn báo xong việc và gửi chứng từ kèm việc cho kế toán ở đây.</p>

        {notice ? <div role="status" className={`rounded-xl border p-4 ${toneClass[notice.tone]}`}><p>{notice.text}</p></div> : null}

        {!ready ? null : !token ? (
          <div className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4">
            <p>Đăng nhập trước bằng tài khoản nhân viên, giống trên app.</p>
            <Link href="/cham-cong" style={{ minHeight: 56 }} className="flex items-center justify-center rounded-xl bg-teal-700 text-lg font-bold text-white">Đăng nhập</Link>
          </div>
        ) : !me ? (
          <button type="button" onClick={() => load(token)} style={{ minHeight: 48 }} className="rounded-xl border border-stone-300 bg-white font-semibold">Tải lại</button>
        ) : (
          <>
            <div role="tablist" className="grid grid-cols-2 gap-2">
              {(['mine', 'given'] as const).map(k => (
                <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} style={{ minHeight: 48 }}
                  className={`rounded-xl font-semibold ${tab === k ? 'bg-stone-800 text-white' : 'border border-stone-300 bg-white'}`}>
                  {k === 'mine' ? `Việc của tôi (${(mine || []).filter(t => t.status !== 'COMPLETED').length})` : 'Việc tôi đã giao'}
                </button>
              ))}
            </div>

            {!loaded ? <p>Đang tải...</p> : !list.length ? (
              <p className="rounded-xl border border-stone-200 bg-white p-4">{tab === 'mine' ? 'Chưa có việc nào giao cho bạn.' : 'Bạn chưa giao việc nào. Giao việc làm trên app.'}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {list.map(t => {
                  const own = 'createdByName' in t ? t : null;
                  const open = panel?.id === t.id ? panel.kind : null;
                  return (
                    <li key={t.id} className="flex flex-col gap-2 rounded-xl border border-stone-200 bg-white p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-lg font-semibold">{t.name}</p>
                        <span className={`rounded-full px-3 py-1 text-base font-semibold ${statusClass[t.status] || statusClass.PENDING}`}>{statusLabel(t.status)}</span>
                      </div>
                      {t.description ? <p className="whitespace-pre-line">{t.description}</p> : null}
                      <p className={isOverdue(t) ? 'font-semibold text-red-700' : 'text-stone-700'}>{dueLabel(t)}</p>
                      <p className="text-stone-700">{own ? `Người giao: ${own.createdByName || 'Không rõ'}` : `Người làm: ${(t as GivenTask).assigneeName}`}</p>
                      {t.requirePhoto && t.status !== 'COMPLETED' ? <p className="text-stone-700">Cần ảnh khi báo xong.</p> : null}
                      {own?.points?.length ? <p className="text-stone-700">Có {own.points.length} điểm cần đến. Xem bản đồ trên app.</p> : null}
                      {t.completionNote ? <p className="text-stone-700">Ghi chú khi xong: {t.completionNote}</p> : null}

                      {own ? (
                        <div className="flex flex-wrap gap-2">
                          {own.status === 'PENDING' ? <button type="button" disabled={!!busy} onClick={() => startWork(own)} style={{ minHeight: 48 }} className={`${btn} border-2 border-stone-800 bg-white`}>Bắt đầu làm</button> : null}
                          {own.status !== 'COMPLETED' ? <button type="button" disabled={!!busy} onClick={() => openPanel(own.id, 'done')} style={{ minHeight: 48 }} className={`${btn} bg-teal-700 text-white`}>Báo xong</button> : null}
                          {canSendPaper(me.role) ? <button type="button" disabled={!!busy} onClick={() => openPanel(own.id, 'paper')} style={{ minHeight: 48 }} className={`${btn} border border-stone-300 bg-white`}>Gửi chứng từ kèm việc</button> : null}
                        </div>
                      ) : t.photoCount ? (
                        <div className="flex flex-col gap-2">
                          <button type="button" disabled={!!busy} onClick={() => showPhotos(t as GivenTask)} style={{ minHeight: 48 }} className={`${btn} self-start border border-stone-300 bg-white`}>Xem {t.photoCount} ảnh báo xong</button>
                          {photos[t.id]?.length ? <div className="flex flex-wrap gap-3">{photos[t.id].map((url, i) => (
                            <a key={url} href={url} target="_blank" rel="noreferrer" className="font-semibold text-teal-800 underline">Ảnh {i + 1}</a>
                          ))}</div> : null}
                        </div>
                      ) : null}

                      {open && own ? (
                        <div className="flex flex-col gap-3 rounded-xl bg-stone-100 p-3">
                          <label className="flex flex-col gap-1">
                            <span className="font-semibold">{open === 'done' ? `Ảnh báo xong (tối đa ${TASK_PHOTO_MAX}${own.requirePhoto ? ', bắt buộc' : ', không bắt buộc'})` : 'Tệp chứng từ (ảnh, PDF, Excel, Word, tối đa 5 MB)'}</span>
                            <input type="file" multiple={open === 'done'} accept={open === 'done' ? PHOTO_ACCEPT : PAPER_ACCEPT}
                              onChange={e => setFiles(Array.from(e.target.files || []))} className="text-base" />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="font-semibold">{open === 'done' ? 'Ghi chú (không bắt buộc)' : 'Ghi thêm cho kế toán (không bắt buộc)'}</span>
                            <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={400} className="rounded-xl border border-stone-300 bg-white p-3" />
                          </label>
                          <button type="button" disabled={!!busy} onClick={() => (open === 'done' ? finish(own) : sendPaper(own))} style={{ minHeight: 56 }} className={`${btn} bg-teal-700 text-lg text-white`}>
                            {busy || (open === 'done' ? 'Gửi báo xong' : 'Gửi cho kế toán')}
                          </button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
            <button type="button" disabled={!!busy} onClick={() => load(token)} style={{ minHeight: 48 }} className={`${btn} self-start border border-stone-300 bg-white`}>Tải lại</button>
          </>
        )}

        <footer className="mt-auto pt-4 text-base">
          <Link href="/cham-cong" className="font-semibold text-teal-800 underline">Về trang Chấm công</Link>
        </footer>
      </div>
    </main>
  );
}
