'use client';

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, Plus, Search } from '@/icons';
import { Chip } from '@/components/calm/Chip';
import { StateBlock } from '@/components/calm/StateBlock';
import { dateLabel } from '@/components/accounting/types';
import '@/components/calm/hr/calm-hr.css';
import './calm-contracts.css';
import { ContractCheck, QueueButton, type PaperRenderer, type PendingFile } from './ContractCheck';
import { ContractDetailDrawer } from './ContractDetailDrawer';
import {
  BUCKET_LABEL, bucketOf, byUrgency, daysBox, endContract, fileKindOf, matches, nextRecordCode, renewContract, sameNumber, statusOf, valuesOf,
  type Bucket, type ContractScan, type ContractValues, type FileKind, type ManagedContract,
} from './contractsLogic';

export interface ContractsWorkspaceProps {
  initial: ManagedContract[];
  /** Today in Vietnam, YYYY-MM-DD. */
  today: string;
  /** Demo: what the assistant "reads" from a dropped file. The n-th file of a kind gets the n-th scan of that kind. */
  scans: ContractScan[];
  paper: PaperRenderer;
  /** The signed-in person, as written into the history. */
  uploader: string;
  /** Who the assistant writes to on Zalo. */
  recipient: string;
  /** Address of the page that previews the assistant's Zalo messages. */
  zaloHref: string;
}

/** Lines drawn at a time. The most urgent come first, so a longer list costs nothing until someone asks for more. */
const PAGE = 200;
type Filter = Bucket | 'ALL';
const FILTERS: [Filter, string, string?][] = [
  ['ALL', 'Tất cả'], ['OVERDUE', BUCKET_LABEL.OVERDUE, 'danger'], ['SOON', BUCKET_LABEL.SOON, 'warn'], ['ACTIVE', BUCKET_LABEL.ACTIVE], ['CLOSED', BUCKET_LABEL.CLOSED],
];

/** One contract, one line: name and partner, term, end date, the days-left box, one status label. */
const Row = React.memo(function Row({ c, today, fresh, onOpen }: { c: ManagedContract; today: string; fresh: boolean; onOpen: (id: string) => void }) {
  const box = daysBox(c, today);
  const status = statusOf(c, today);
  return (
    <li className={fresh ? 'ct-fresh' : undefined}>
      <button type="button" className="ct-row" onClick={() => onOpen(c.id)}>
        <span className="ct-name"><b>{c.title}</b><span className="ct-party">{c.party}</span></span>
        <span className="ct-term">{c.term}</span>
        <span className="ct-date">{c.endDate ? dateLabel(c.endDate) : ''}</span>
        <span className="ct-left-cell">{box.text && <span className={`ct-left ct-left--${box.tone}`}>{box.text}</span>}</span>
        <span className="ct-state"><Chip tone={status.tone}>{status.label}</Chip></span>
      </button>
    </li>
  );
});

/**
 * B266: every contract on one line, most urgent first. Files dropped anywhere on the page wait in a queue while the assistant
 * reads them in the background; a person checks each one against its paper and presses Lưu, which moves on to the next file.
 */
export function ContractsWorkspace({ initial, today, scans, paper, uploader, recipient, zaloHref }: ContractsWorkspaceProps) {
  const [list, setList] = useState(initial);
  // a link from the assistant's message carries the record code after #
  const [openId, setOpenId] = useState<string | null>(() => {
    const code = typeof window === 'undefined' ? '' : decodeURIComponent(window.location.hash.slice(1));
    return (code && initial.find((c) => c.code === code)?.id) || null;
  });
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [queue, setQueue] = useState<PendingFile[]>([]);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'info' | 'warn'; text: string } | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const turn = useRef<Record<FileKind, number>>({ PDF: 0, PHOTO: 0 });
  const savedInRun = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => { const all = timers.current; return () => all.forEach(clearTimeout); }, []);

  const search = useDeferredValue(query);
  const counts = useMemo(() => {
    const n: Record<Filter, number> = { ALL: list.length, OVERDUE: 0, SOON: 0, ACTIVE: 0, CLOSED: 0 };
    for (const c of list) n[bucketOf(c, today)] += 1;
    return n;
  }, [list, today]);
  const shown = useMemo(() => byUrgency(list, today).filter((c) => (filter === 'ALL' || bucketOf(c, today) === filter) && matches(c, search)), [list, today, filter, search]);
  const open = list.find((c) => c.id === openId) ?? null;
  const checking = queue.find((f) => f.id === checkingId) ?? null;
  const stamp = () => `${today} ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' })}`;

  // Each file goes straight into the queue and is read in the background; nobody waits for a reading to finish.
  const addFiles = useCallback((files: { name: string; type?: string }[]) => {
    const refused: string[] = [];
    const added: PendingFile[] = [];
    for (const file of files) {
      const kind = fileKindOf(file.name, file.type);
      const samples = kind ? scans.filter((s) => s.fileKind === kind) : [];
      if (!kind || samples.length === 0) { refused.push(file.name); continue; }
      seq.current += 1;
      const id = `f${seq.current}`;
      added.push({ id, ready: false, scan: { ...samples[turn.current[kind] % samples.length], id, fileName: file.name } });
      turn.current[kind] += 1;
    }
    setNotice(refused.length ? { kind: 'warn', text: `Không nhận ${refused.join(', ')}. Chỉ nhận tệp PDF hoặc ảnh.` } : null);
    if (added.length === 0) return;
    setQueue((prev) => [...prev, ...added]);
    added.forEach((f, i) => {
      timers.current.push(setTimeout(() => setQueue((prev) => prev.map((x) => (x.id === f.id ? { ...x, ready: true } : x))), 900 + (i % 3) * 300));
    });
    setOpenId(null);
    setCheckingId((current) => current ?? added[0].id);
  }, [scans]);

  // Files dropped anywhere on the page, the menu included.
  useEffect(() => {
    let depth = 0;
    const withFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
    const enter = (e: DragEvent) => { if (withFiles(e)) { depth += 1; setDragging(true); } };
    const over = (e: DragEvent) => { if (withFiles(e)) e.preventDefault(); };
    const leave = (e: DragEvent) => { if (withFiles(e)) { depth = Math.max(0, depth - 1); if (depth === 0) setDragging(false); } };
    const drop = (e: DragEvent) => {
      if (!withFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      addFiles(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [addFiles]);

  /** Takes a file out of the queue and moves on to the one after it; back to the list after the last one. */
  const leave = (id: string): PendingFile | null => {
    const at = queue.findIndex((f) => f.id === id);
    const rest = queue.filter((f) => f.id !== id);
    const next = rest[at] ?? rest[0] ?? null;
    setQueue(rest);
    setCheckingId(next ? next.id : null);
    return next;
  };
  const save = (id: string, values: ContractValues) => {
    const file = queue.find((f) => f.id === id);
    if (!file) return;
    const at = stamp();
    const { scan, editId } = file;
    setList((prev) => (editId
      ? prev.map((c) => (c.id === editId ? { ...c, ...values, unsure: [], history: [...c.history, { at, text: `${uploader} kiểm và lưu trên admin.` }] } : c))
      : [...prev, {
        ...values, id: `c-${id}`, code: nextRecordCode(prev, today), source: 'ADMIN', uploadedBy: uploader, fileName: scan.fileName, fileKind: scan.fileKind, pages: scan.pages,
        unsure: [], endComputed: scan.endComputed, ended: false, reminded: 0, history: [{ at, text: `${uploader} tải lên từ admin, kiểm và lưu.` }],
      }]));
    if (!editId) setFresh((prev) => [...prev, `c-${id}`]);
    savedInRun.current += 1;
    if (leave(id)) return;
    setNotice({ kind: 'info', text: savedInRun.current === 1 ? `Đã lưu ${values.title}.` : `Đã lưu ${savedInRun.current} hợp đồng.` });
    savedInRun.current = 0;
    setFilter('ALL');
    setQuery('');
  };
  const recheck = (c: ManagedContract) => {
    seq.current += 1;
    const id = `f${seq.current}`;
    setQueue((prev) => [{ id, ready: true, editId: c.id, scan: { id, fileName: c.fileName, fileKind: c.fileKind, pages: c.pages, values: valuesOf(c), unsure: c.unsure, quotes: c.quotes, endComputed: c.endComputed } }, ...prev]);
    setOpenId(null);
    setCheckingId(id);
  };
  const change = (id: string, to: (c: ManagedContract) => ManagedContract) => setList((prev) => prev.map((c) => (c.id === id ? to(c) : c)));

  return (
    <main className={`hr-page ct-page${checking ? ' ct-page--check' : ''}`}>
      {notice && (
        <div className={`hr-banner hr-banner--${notice.kind}`} role={notice.kind === 'warn' ? 'alert' : 'status'}>
          <span className="hr-banner-text">{notice.text}</span>
          <button type="button" className="hr-link" onClick={() => setNotice(null)}>Đóng</button>
        </div>
      )}

      {checking ? (
        <ContractCheck
          key={checking.id}
          queue={queue}
          current={checking}
          code={list.find((c) => c.id === checking.editId)?.code ?? nextRecordCode(list, today)}
          paper={paper}
          duplicate={(number) => { const twin = sameNumber(list, number, checking.editId); return twin ? `${twin.code}, ${twin.title}` : null; }}
          onPick={setCheckingId}
          onSave={save}
          onRemove={leave}
          onBack={() => setCheckingId(null)}
        />
      ) : (
        <>
          <div className="ct-bar">
            <div className="hr-chips ct-filters" role="group" aria-label="Lọc hợp đồng theo tình trạng">
              {FILTERS.map(([key, label, tone]) => (
                <button type="button" key={key} aria-pressed={filter === key} data-tone={counts[key] > 0 ? tone : undefined} onClick={() => { setFilter(key); setLimit(PAGE); }}>
                  {label}<span className="ct-filter-n">{counts[key]}</span>
                </button>
              ))}
            </div>
            <label className="hr-search ct-search">
              <Search size={16} aria-hidden="true" />
              <span className="hr-sr-only">Tìm theo tên, đối tác, số hợp đồng hoặc mã hồ sơ</span>
              <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} placeholder="Tìm tên, đối tác, số, mã" />
            </label>
            <button type="button" className="calm-btn calm-btn--primary ct-add" onClick={() => fileRef.current?.click()}>
              <Plus size={16} aria-hidden="true" />Thêm hợp đồng
            </button>
            <input ref={fileRef} type="file" hidden multiple accept="application/pdf,image/*" tabIndex={-1} aria-label="Chọn tệp hợp đồng" onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
          </div>

          {queue.length > 0 && (
            <div className="ct-tray" role="group" aria-label="Tệp chờ kiểm">
              <b>Chờ kiểm {queue.length} tệp</b>
              {queue.map((f) => <QueueButton key={f.id} file={f} onPick={setCheckingId} />)}
              <span className="hr-spacer" />
              <button type="button" className="calm-btn calm-btn--sm calm-btn--primary" onClick={() => setCheckingId(queue[0].id)}>Kiểm và lưu</button>
            </div>
          )}

          <section className="hr-card ct-list" aria-label="Danh sách hợp đồng">
            <div className="ct-cols" aria-hidden="true"><span>Hợp đồng</span><span>Thời hạn</span><span>Ngày kết thúc</span><span>Còn lại</span><span>Trạng thái</span></div>
            {shown.length === 0 ? (
              list.length === 0
                ? <StateBlock kind="empty" title="Chưa có hợp đồng nào" message="Kéo tệp PDF hoặc ảnh vào trang, hoặc bấm Thêm hợp đồng." />
                : <StateBlock kind="empty" title="Không có hợp đồng nào khớp" message="Đổi nút lọc hoặc từ khóa tìm." />
            ) : (
              <ul className="ct-rows">
                {shown.slice(0, limit).map((c) => <Row key={c.id} c={c} today={today} fresh={fresh.includes(c.id)} onOpen={setOpenId} />)}
                {shown.length > limit && (
                  <li><button type="button" className="ct-more" onClick={() => setLimit((n) => n + PAGE)}>Hiện thêm {Math.min(PAGE, shown.length - limit)} hợp đồng, còn {shown.length - limit}</button></li>
                )}
              </ul>
            )}
          </section>

          <p className="ct-foot">
            <span className="ct-foot-tip"><FileUp size={16} aria-hidden="true" />Kéo tệp PDF hoặc ảnh thả vào trang để thêm. Nhiều tệp một lần cũng được.</span>
            <span className="ct-foot-demo">
              Dữ liệu mẫu.
              <button type="button" className="hr-link" onClick={() => addFiles(scans.slice(0, 3).map((s) => ({ name: s.fileName })))}>Thử với 3 tệp mẫu</button>
              <a className="hr-link" href={zaloHref}>Xem tin Zalo của trợ lý</a>
            </span>
          </p>
        </>
      )}

      <ContractDetailDrawer
        key={open?.id}
        contract={open}
        today={today}
        recipient={recipient}
        paper={paper}
        onClose={() => setOpenId(null)}
        onRenew={(id, newEnd) => change(id, (c) => renewContract(c, newEnd, stamp(), uploader))}
        onEnd={(id) => change(id, (c) => endContract(c, stamp(), uploader))}
        onRecheck={recheck}
      />

      {dragging && (
        <div className="ct-dropzone" aria-hidden="true">
          <div className="ct-dropzone-box">
            <FileUp size={40} />
            <b>Thả tệp vào đây để thêm hợp đồng</b>
            <span>PDF hoặc ảnh. Nhiều tệp một lần cũng được.</span>
          </div>
        </div>
      )}
    </main>
  );
}

export default ContractsWorkspace;
