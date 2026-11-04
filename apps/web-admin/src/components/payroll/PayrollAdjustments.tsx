'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { authFetch, getToken } from '@/lib/auth';
import { formatVND, type PayrollItemGroup, type PayrollSlipItem } from '@/lib/payrollApi';
import { Drawer } from '@/components/calm/Drawer';
import { StateBlock } from '@/components/calm/StateBlock';
import { Chip, type ChipTone } from '@/components/calm/Chip';
import { groupSigned } from '../accounting/entryForm';
import '@/components/calm/payroll/calm-payroll.css';

// PY-ADJ: điều chỉnh phiếu lương đã phát hành. Gọi đúng 6 endpoint có sẵn (RB-253…256); máy chủ là nơi quyết định quyền.
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const BASE = `${API_URL}/api/v1/admin/payroll`;
const MAX_MONEY = 999_999_999_999;

export type AdjustmentStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export interface AdjustmentLine { id: string; itemId: string | null; group: PayrollItemGroup; name: string; beforeAmount: number; afterAmount: number }
export interface PayrollAdjustment {
  id: string; slipId: string; periodId: string; status: AdjustmentStatus; reason: string; requestedById: string;
  originalNetSalary: number; deltaNetSalary: number; proposedNetSalary: number;
  decidedById: string | null; decidedAt: string | null; decisionNote: string | null; createdAt: string; lines?: AdjustmentLine[];
}
export type AdjustmentPayloadLine = { itemId: string; afterAmount: number } | { name: string; group: PayrollItemGroup; afterAmount: number };
export interface AdjustmentPayload { reason: string; lines: AdjustmentPayloadLine[] }

export class AdjustmentApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); this.name = 'AdjustmentApiError'; }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await authFetch(`${BASE}${path}`, { cache: 'no-store', ...init });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new AdjustmentApiError(res.status, typeof body?.error === 'string' ? body.error : res.status === 403 ? 'Bạn không có quyền thực hiện thao tác này.' : `Không thể xử lý yêu cầu điều chỉnh (HTTP ${res.status}).`);
  return body?.data as T;
}
const post = <T,>(path: string, body?: unknown) => call<T>(path, { method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const id = encodeURIComponent;
export const adjustmentApi = {
  list: () => call<PayrollAdjustment[]>('/adjustments'),
  create: (slipId: string, payload: AdjustmentPayload) => post<PayrollAdjustment>(`/slips/${id(slipId)}/adjustments`, payload),
  approve: (adjustmentId: string, note: string) => post<PayrollAdjustment>(`/adjustments/${id(adjustmentId)}/approve`, note ? { note } : {}),
  reject: (adjustmentId: string, note: string) => post<PayrollAdjustment>(`/adjustments/${id(adjustmentId)}/reject`, { note }),
  cancel: (adjustmentId: string) => post<PayrollAdjustment>(`/adjustments/${id(adjustmentId)}/cancel`),
};

/** userId trong JWT (chỉ để ẩn/khóa nút cho người lập; máy chủ vẫn kiểm tra lại). */
export function currentUserId(): string | null {
  try {
    const part = getToken()?.split('.')[1];
    return part ? JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).userId ?? null : null;
  } catch {
    return null;
  }
}

const STATUS: Record<AdjustmentStatus, { label: string; tone: ChipTone }> = {
  PENDING: { label: 'Chờ duyệt', tone: 'warn' },
  APPROVED: { label: 'Đã duyệt', tone: 'ok' },
  REJECTED: { label: 'Đã từ chối', tone: 'danger' },
  CANCELLED: { label: 'Đã hủy', tone: 'mute' },
};
const FILTERS = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
type Filter = (typeof FILTERS)[number];
export const GROUP_LABEL: Record<PayrollItemGroup, string> = { INCOME: 'Thu nhập (+)', OTHER: 'Khoản khác (+)', DEDUCTION: 'Khấu trừ (−)' };
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatVND(Math.abs(n))}`;
const lineDelta = (group: PayrollItemGroup, before: number, after: number) => (group === 'DEDUCTION' ? -1 : 1) * (after - before);
const employee = (slip?: PayrollSlipItem) => slip ? `${slip.user?.employeeCode || 'Không có mã'} · ${slip.user?.fullName || 'Chưa cập nhật tên'}` : 'Phiếu không thuộc kỳ đang xem';
const dateText = (value: string | null) => value ? new Date(value).toLocaleString('vi-VN') : '—';

export function parseMoney(raw: string): number | null {
  const digits = raw.replace(/[.\s]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) && value <= MAX_MONEY ? value : null;
}

/** Dòng nháp: itemId rỗng = khoản mới (name + group). `after` là số tiền SAU điều chỉnh (máy chủ tự lấy số trước từ CSDL). */
export interface DraftLine { key: number; itemId: string; name: string; group: PayrollItemGroup; after: string }

/** Kiểm tra giống máy chủ (PayrollService.createAdjustment) trước khi gửi; trả payload đúng hợp đồng + Δ thực lãnh dự kiến. */
export function buildAdjustment(slip: PayrollSlipItem | undefined, reason: string, lines: DraftLine[]): { payload: AdjustmentPayload; delta: number } | { error: string } {
  if (!slip) return { error: 'Chọn một phiếu lương đã phát hành.' };
  if (slip.salaryStatus !== 'PUBLISHED') return { error: 'Chỉ tạo điều chỉnh cho phiếu đã phát hành. Phiếu nháp được sửa trực tiếp.' };
  const text = reason.trim();
  if (text.length < 5 || text.length > 500) return { error: 'Lý do điều chỉnh phải từ 5 đến 500 ký tự' };
  if (lines.length < 1 || lines.length > 50) return { error: 'Cần từ 1 đến 50 dòng điều chỉnh' };
  const seen = new Set<string>();
  const out: AdjustmentPayloadLine[] = [];
  let delta = 0;
  let changed = 0;
  for (const [index, line] of lines.entries()) {
    const after = parseMoney(line.after);
    if (after === null) return { error: `Dòng ${index + 1}: số tiền sau điều chỉnh phải là số nguyên VND không âm, tối đa 999.999.999.999.` };
    let before = 0;
    let group = line.group;
    if (line.itemId) {
      if (seen.has(line.itemId)) return { error: 'Một khoản mục chỉ được điều chỉnh một lần trong cùng yêu cầu' };
      seen.add(line.itemId);
      const item = slip.items?.find(it => it.id === line.itemId);
      if (!item) return { error: 'Khoản mục không thuộc phiếu lương này' };
      before = Number(item.amount);
      group = item.group;
      out.push({ itemId: item.id, afterAmount: after });
    } else {
      const name = line.name.trim();
      if (!name || name.length > 100) return { error: `Dòng ${index + 1}: tên khoản mục mới phải từ 1 đến 100 ký tự` };
      if (!(line.group in GROUP_LABEL)) return { error: 'Nhóm khoản mục không hợp lệ' };
      out.push({ name, group: line.group, afterAmount: after });
    }
    if (after !== before) { changed++; delta += lineDelta(group, before, after); }
  }
  if (!changed) return { error: 'Yêu cầu không làm thay đổi khoản mục nào' };
  return { payload: { reason: text, lines: out }, delta };
}

const failure = (e: unknown) => e instanceof AdjustmentApiError && e.status === 403 ? `Không được phép (403): ${e.message}` : e instanceof Error ? e.message : 'Không thể xử lý yêu cầu điều chỉnh.';

export default function PayrollAdjustments({ periodId, slips, role }: { periodId: string; slips: PayrollSlipItem[]; role?: string | null }) {
  const [items, setItems] = useState<PayrollAdjustment[] | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const userId = useMemo(currentUserId, []);
  const slipById = useMemo(() => new Map(slips.map(slip => [slip.id, slip])), [slips]);
  const published = slips.filter(slip => slip.salaryStatus === 'PUBLISHED');

  useEffect(() => {
    let active = true;
    setError('');
    adjustmentApi.list()
      .then(rows => { if (active) setItems((Array.isArray(rows) ? rows : []).filter(row => row.periodId === periodId)); })
      .catch(e => { if (active) setError(failure(e)); });
    return () => { active = false; };
  }, [periodId, reload]);

  const count = (f: Filter) => items ? items.filter(row => f === 'ALL' || row.status === f).length : 0;
  const visible = items?.filter(row => filter === 'ALL' || row.status === filter) || [];
  const selected = items?.find(row => row.id === selectedId) || null;
  const replace = (row: PayrollAdjustment) => setItems(prev => prev ? prev.map(old => old.id === row.id ? row : old) : [row]);

  return <section className="py-card" aria-labelledby="py-adj-title">
    <div className="py-card-head py-card-head--top" style={{ alignItems: 'center' }}>
      <div style={{ flex: '1 1 320px', minWidth: 0 }}>
        <h3 id="py-adj-title" className="py-h2">Điều chỉnh lương</h3>
        <p className="py-note" style={{ margin: 0 }}>Phiếu lương đã phát hành không sửa trực tiếp; điều chỉnh là chứng từ riêng, cần SUPER_ADMIN khác người lập duyệt. Duyệt không đổi phiếu gốc và chưa tạo thanh toán.</p>
      </div>
      <button type="button" className="calm-btn calm-btn--primary" disabled={!published.length} title={published.length ? undefined : 'Chưa có phiếu lương đã phát hành trong kỳ này'} onClick={() => { setNotice(''); setCreating(true); }}>Lập yêu cầu điều chỉnh</button>
    </div>
    <div className="py-card-body py-stack">
      {notice && <p className="py-alert py-alert--ok" role="status" style={{ margin: 0 }}>{notice}</p>}
      <div className="py-seg" role="group" aria-label="Lọc điều chỉnh theo trạng thái">
        {FILTERS.map(f => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'ALL' ? 'Tất cả' : STATUS[f].label} ({count(f)})</button>)}
      </div>
      {error ? <StateBlock kind="error" title="Không tải được danh sách điều chỉnh" message={error} onAction={() => setReload(v => v + 1)} />
        : !items ? <StateBlock kind="loading" title="Đang tải điều chỉnh lương" lines={3} />
        : !visible.length ? <StateBlock kind="empty" title={items.length ? 'Không có yêu cầu khớp bộ lọc' : 'Chưa có yêu cầu điều chỉnh nào'} message={items.length ? 'Chọn “Tất cả” để xem mọi yêu cầu của kỳ.' : 'Khi phiếu lương đã phát hành cần sửa, bấm “Lập yêu cầu điều chỉnh”.'} />
        : <div className="py-table-wrap">
          <table className="py-table" style={{ minWidth: 780 }}>
            <thead><tr><th scope="col">Nhân viên</th><th scope="col">Lý do</th><th scope="col" className="py-c">Dòng</th><th scope="col" className="py-r">Δ thực lãnh</th><th scope="col">Người lập</th><th scope="col">Trạng thái</th><th scope="col">Ngày lập</th><th scope="col"><span className="sr-only">Thao tác</span></th></tr></thead>
            <tbody>{visible.map(row => <tr key={row.id}>
              <td className="py-strong">{employee(slipById.get(row.slipId))}</td>
              <td style={{ maxWidth: 260, overflowWrap: 'anywhere' }}>{row.reason}</td>
              <td className="py-c py-mono">{row.lines?.length ?? '—'}</td>
              <td className="py-r py-amt">{signed(row.deltaNetSalary)}</td>
              <td>{userId && row.requestedById === userId ? 'Bạn' : 'Người khác'}</td>
              <td><Chip tone={STATUS[row.status]?.tone || 'mute'}>{STATUS[row.status]?.label || row.status}</Chip></td>
              <td className="py-note">{dateText(row.createdAt)}</td>
              <td><button type="button" className="calm-btn calm-btn--sm" onClick={() => setSelectedId(row.id)} aria-label={`Xem điều chỉnh của ${employee(slipById.get(row.slipId))}`}>Xem</button></td>
            </tr>)}</tbody>
          </table>
        </div>}
      <p className="py-note" style={{ margin: 0 }}>Danh sách lấy tối đa 200 yêu cầu mới nhất của tổ chức, lọc theo kỳ này.</p>
    </div>
    {selected && <AdjustmentDetail adjustment={selected} slip={slipById.get(selected.slipId)} role={role} userId={userId} onClose={() => setSelectedId(null)} onChanged={replace} />}
    {creating && <AdjustmentForm slips={published} onClose={() => setCreating(false)} onCreated={row => {
      setItems(prev => [row, ...(prev || [])]);
      setCreating(false);
      setFilter('ALL');
      setNotice('Đã gửi yêu cầu điều chỉnh. Yêu cầu chờ một SUPER_ADMIN khác người lập duyệt.');
    }} />}
  </section>;
}

export function AdjustmentDetail({ adjustment: a, slip, role, userId, onClose, onChanged }: {
  adjustment: PayrollAdjustment; slip?: PayrollSlipItem; role?: string | null; userId: string | null;
  onClose: () => void; onChanged: (row: PayrollAdjustment) => void;
}) {
  const [note, setNote] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const noteId = useId();
  const pending = a.status === 'PENDING';
  const superAdmin = role === 'SUPER_ADMIN';
  const mine = !!userId && a.requestedById === userId;
  const canDecide = pending && superAdmin && !mine;
  const text = note.trim();
  const act = async (run: () => Promise<PayrollAdjustment>) => {
    setBusy(true);
    setError('');
    try {
      onChanged(await run());
      setRejecting(false);
      setNote('');
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  };
  const fields: [string, React.ReactNode][] = [
    ['Nhân viên', employee(slip)],
    ['Trạng thái', <Chip key="s" tone={STATUS[a.status]?.tone || 'mute'}>{STATUS[a.status]?.label || a.status}</Chip>],
    ['Lý do', a.reason],
    ['Thực lãnh gốc', formatVND(a.originalNetSalary)],
    ['Δ thực lãnh (máy chủ tính)', signed(a.deltaNetSalary)],
    ['Thực lãnh đề xuất', formatVND(a.proposedNetSalary)],
    ['Người lập', mine ? 'Bạn' : 'Người khác'],
    ['Ngày lập', dateText(a.createdAt)],
    ...(!pending ? [['Ngày xử lý', dateText(a.decidedAt)], ['Ghi chú xử lý', a.decisionNote || '—']] as [string, React.ReactNode][] : []),
  ];

  return <Drawer open onClose={onClose} title="Chi tiết điều chỉnh lương" closeLabel="Đóng chi tiết điều chỉnh" width={540}
    footer={<>
      {canDecide && !rejecting && <>
        <button type="button" className="calm-btn calm-btn--primary" disabled={busy || text.length > 500} aria-busy={busy} onClick={() => act(() => adjustmentApi.approve(a.id, text))}>Duyệt</button>
        <button type="button" className="calm-btn" disabled={busy} onClick={() => { setError(''); setRejecting(true); }}>Từ chối…</button>
      </>}
      {canDecide && rejecting && <>
        <button type="button" className="calm-btn calm-btn--primary" disabled={busy || text.length < 5 || text.length > 500} aria-busy={busy} onClick={() => act(() => adjustmentApi.reject(a.id, text))}>Xác nhận từ chối</button>
        <button type="button" className="calm-btn" disabled={busy} onClick={() => setRejecting(false)}>Quay lại</button>
      </>}
      {pending && superAdmin && mine && <>
        <button type="button" className="calm-btn calm-btn--primary" disabled title="Người lập yêu cầu không được tự duyệt">Duyệt</button>
        <button type="button" className="calm-btn" disabled title="Người lập yêu cầu không được tự từ chối">Từ chối…</button>
      </>}
      {pending && mine && <button type="button" className="calm-btn" disabled={busy} onClick={() => act(() => adjustmentApi.cancel(a.id))}>Hủy yêu cầu</button>}
      <button type="button" className="calm-btn" onClick={onClose}>Đóng</button>
    </>}>
    <div className="py-stack">
      {error && <p className="py-alert" role="alert" style={{ margin: 0 }}>{error}</p>}
      <dl className="py-kv">{fields.map(([label, value]) => <React.Fragment key={label}><dt>{label}</dt><dd>{value}</dd></React.Fragment>)}</dl>
      <div className="py-table-wrap">
        <table className="py-table">
          <caption>Các dòng điều chỉnh</caption>
          <thead><tr><th scope="col">Khoản</th><th scope="col">Nhóm</th><th scope="col" className="py-r">Trước</th><th scope="col" className="py-r">Sau</th><th scope="col" className="py-r">Δ</th></tr></thead>
          <tbody>{(a.lines || []).map(line => <tr key={line.id}>
            <td>{line.name}{!line.itemId && <span className="py-sub">khoản mới</span>}</td>
            <td>{GROUP_LABEL[line.group] || line.group}</td>
            <td className="py-r py-amt">{formatVND(line.beforeAmount)}</td>
            <td className="py-r py-amt">{formatVND(line.afterAmount)}</td>
            <td className="py-r py-amt">{signed(lineDelta(line.group, line.beforeAmount, line.afterAmount))}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {canDecide && <label className="py-field" htmlFor={noteId}>
        <span className="py-lbl">{rejecting ? 'Lý do từ chối * (5–500 ký tự)' : 'Ghi chú duyệt (không bắt buộc, tối đa 500 ký tự)'}</span>
        <textarea id={noteId} className="py-inp" rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} required={rejecting} />
      </label>}
      {pending && superAdmin && mine && <p className="py-alert py-alert--warn" style={{ margin: 0 }}>Bạn là người lập yêu cầu này nên không thể tự duyệt hoặc tự từ chối. Cần một SUPER_ADMIN khác duyệt.</p>}
      {pending && !superAdmin && <p className="py-note" style={{ margin: 0 }}>Chờ SUPER_ADMIN duyệt. Chỉ SUPER_ADMIN (khác người lập) được duyệt hoặc từ chối.</p>}
      {!pending && <p className="py-note" style={{ margin: 0 }}>Yêu cầu đã được xử lý — không còn thao tác.</p>}
      <p className="py-card py-card--pad py-card--sunken py-muted" style={{ margin: 0 }}>Duyệt không sửa phiếu đã phát hành và không tạo thanh toán; khoản chênh lệch được kế toán xử lý riêng.</p>
    </div>
  </Drawer>;
}

export function AdjustmentForm({ slips, onClose, onCreated }: { slips: PayrollSlipItem[]; onClose: () => void; onCreated: (row: PayrollAdjustment) => void }) {
  const formId = useId();
  const nextKey = useRef(1);
  const firstLine = (slip?: PayrollSlipItem): DraftLine => {
    const item = slip?.items?.[0];
    return { key: nextKey.current++, itemId: item?.id ?? '', name: '', group: 'OTHER', after: item ? String(item.amount) : '' };
  };
  const [slipId, setSlipId] = useState(slips[0]?.id ?? '');
  const slip = slips.find(s => s.id === slipId);
  const [reason, setReason] = useState('');
  const [lines, setLines] = useState<DraftLine[]>(() => [firstLine(slips[0])]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const built = buildAdjustment(slip, reason, lines);
  const shownError = error || (tried && 'error' in built ? built.error : '');
  const update = (key: number, patch: Partial<DraftLine>) => setLines(prev => prev.map(line => line.key === key ? { ...line, ...patch } : line));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);
    setError('');
    if ('error' in built || !slip || busy) return;
    setBusy(true);
    try {
      onCreated(await adjustmentApi.create(slip.id, built.payload));
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  };

  return <Drawer open onClose={onClose} title="Lập yêu cầu điều chỉnh" closeLabel="Đóng lập yêu cầu điều chỉnh" width={540}
    footer={<>
      <button type="submit" form={formId} className="calm-btn calm-btn--primary" disabled={busy} aria-busy={busy}>{busy ? 'Đang gửi…' : 'Gửi yêu cầu'}</button>
      <button type="button" className="calm-btn" disabled={busy} onClick={onClose}>Hủy bỏ</button>
    </>}>
    <form id={formId} className="py-stack" onSubmit={submit} noValidate>
      <label className="py-field">
        <span className="py-lbl">Phiếu lương (chỉ phiếu đã phát hành) *</span>
        <select className="py-inp" value={slipId} onChange={e => { const next = slips.find(s => s.id === e.target.value); setSlipId(e.target.value); setLines([firstLine(next)]); }}>
          {slips.map(s => <option key={s.id} value={s.id}>{employee(s)} · thực lãnh {formatVND(s.netSalary)}</option>)}
        </select>
        <span className="py-note">Phiếu nháp được sửa trực tiếp trong bảng; một phiếu chỉ có một yêu cầu chờ duyệt.</span>
      </label>
      <label className="py-field">
        <span className="py-lbl">Lý do điều chỉnh * (5–500 ký tự)</span>
        <textarea className="py-inp" rows={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} required />
      </label>
      <span className="py-lbl" style={{ margin: 0 }}>Dòng điều chỉnh (1–50) — nhập số tiền SAU điều chỉnh</span>
      {lines.map((line, index) => {
        const item = line.itemId ? slip?.items?.find(it => it.id === line.itemId) : undefined;
        const before = item ? Number(item.amount) : 0;
        const after = parseMoney(line.after);
        return <fieldset key={line.key} className="py-card py-card--pad py-card--sunken py-stack" style={{ margin: 0 }}>
          <legend className="py-strong">Dòng {index + 1}</legend>
          <label className="py-field">
            <span className="py-lbl">Khoản</span>
            <select className="py-inp" value={line.itemId} onChange={e => { const picked = slip?.items?.find(it => it.id === e.target.value); update(line.key, { itemId: e.target.value, after: picked ? String(picked.amount) : '' }); }}>
              {(slip?.items || []).map(it => <option key={it.id} value={it.id}>{it.name} · {GROUP_LABEL[it.group]} · {formatVND(it.amount)}</option>)}
              <option value="">+ Khoản mới (tên + nhóm)</option>
            </select>
          </label>
          {!line.itemId && <div className="py-row">
            <label className="py-field" style={{ flex: '1 1 200px' }}>
              <span className="py-lbl">Tên khoản mới *</span>
              <input className="py-inp" maxLength={100} value={line.name} onChange={e => update(line.key, { name: e.target.value })} />
            </label>
            <label className="py-field" style={{ flex: '1 1 160px' }}>
              <span className="py-lbl">Nhóm *</span>
              <select className="py-inp" value={line.group} onChange={e => update(line.key, { group: e.target.value as PayrollItemGroup })}>
                {(Object.keys(GROUP_LABEL) as PayrollItemGroup[]).map(g => <option key={g} value={g}>{GROUP_LABEL[g]}</option>)}
              </select>
            </label>
          </div>}
          <div className="py-row" style={{ alignItems: 'flex-end' }}>
            <span className="py-field" style={{ flex: '1 1 120px' }}><span className="py-lbl">Trước</span><span className="py-amt">{formatVND(before)}</span></span>
            <label className="py-field" style={{ flex: '1 1 160px' }}>
              <span className="py-lbl">Số tiền sau * (VND)</span>
              <input className="py-inp" inputMode="numeric" autoComplete="off" value={line.after} onChange={e => update(line.key, { after: groupSigned(e.target.value.replace('-', '')) })} aria-invalid={line.after !== '' && after === null} />
            </label>
            <span className="py-field" style={{ flex: '1 1 120px' }}><span className="py-lbl">Δ thực lãnh</span><span className="py-amt">{after === null ? '—' : signed(lineDelta(item?.group || line.group, before, after))}</span></span>
            <button type="button" className="calm-btn calm-btn--sm" disabled={lines.length === 1} onClick={() => setLines(prev => prev.filter(l => l.key !== line.key))} aria-label={`Xóa dòng ${index + 1}`}>Xóa</button>
          </div>
        </fieldset>;
      })}
      <div><button type="button" className="calm-btn calm-btn--sm" disabled={lines.length >= 50} onClick={() => setLines(prev => [...prev, { key: nextKey.current++, itemId: '', name: '', group: 'OTHER', after: '' }])}>Thêm dòng</button></div>
      {'delta' in built && <p className="py-note" role="status" style={{ margin: 0 }}>Δ thực lãnh dự kiến: <strong className="py-amt">{signed(built.delta)}</strong> — máy chủ tính lại từ số liệu gốc khi gửi.</p>}
      {shownError && <p className="py-alert" role="alert" style={{ margin: 0 }}>{shownError}</p>}
    </form>
  </Drawer>;
}
