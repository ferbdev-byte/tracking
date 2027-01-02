'use client';

import React, { useCallback, useDeferredValue, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { FileUp, Plus, Search } from '@/icons';
import { Chip } from '@/components/calm/Chip';
import { StateBlock } from '@/components/calm/StateBlock';
import { dateLabel } from '@/components/accounting/types';
import '@/components/calm/hr/calm-hr.css';
import './calm-contracts.css';
import { ContractCheck, QueueButton, type PaperRenderer, type PendingFile } from './ContractCheck';
import { ContractDetailDrawer } from './ContractDetailDrawer';
import {
  BUCKET_LABEL, CONTRACT_FIELDS, bucketOf, byUrgency, daysBox, fileKindOf, linkTarget, matches, nextRecordCode, sameNumber, statusOf, valuesOf,
  type Bucket, type ContractScan, type ContractValues, type ManagedContract,
} from './contractsLogic';
import {
  ContractsError, askAgainByAi, decideProposal, fileKindOfMime, getContract, handleContract, listContracts, removeDraft, saveContract, toManaged, uploadContract, valuesOfRow,
  type ContractRow, type Proposal,
} from './contractsApi';
import { laterReading, queueReducer, rebase, sameScan } from './contractsQueue';

export interface ContractsWorkspaceProps {
  /** Today in Vietnam, YYYY-MM-DD. */
  today: string;
  paper: PaperRenderer;
  /** Who the assistant writes to on Zalo. */
  recipient: string;
}

/** Lines drawn at a time. The most urgent come first, so a longer list costs nothing until someone asks for more. */
const PAGE = 200;
/** Files read at the same time; the rest wait their turn (the server takes 30 a minute per person). */
const AT_ONCE = 3;
const FILE_MAX = 15 * 1024 * 1024;
// one list call a second for every file still being checked: the reading shows and Lưu opens at most 1 s after the server has it
// (owner 31/12 13:00), 60 calls a minute against the server's 300 per person
const POLL_MS = 1000;
const RETRY_MS = 15000;
type Filter = Bucket | 'ALL';
const FILTERS: [Filter, string, string?][] = [
  ['ALL', 'Tất cả'], ['OVERDUE', BUCKET_LABEL.OVERDUE, 'danger'], ['SOON', BUCKET_LABEL.SOON, 'warn'], ['ACTIVE', BUCKET_LABEL.ACTIVE], ['CLOSED', BUCKET_LABEL.CLOSED],
];
const EMPTY = Object.fromEntries(CONTRACT_FIELDS.map((f) => [f, ''])) as ContractValues;
// a check that did not come back leaves nothing green: every field is compared with the paper
const scanOf = (r: ContractRow, url?: string): ContractScan => ({
  id: r.id, fileName: r.fileName, fileKind: fileKindOfMime(r.fileMime), pages: 0, values: valuesOfRow(r), quotes: r.quotes ?? {}, endComputed: r.endComputed, termComputed: r.termComputed, url,
  unsure: r.checkState === 'FAILED' ? [...CONTRACT_FIELDS] : r.unsure ?? [], checking: r.checkState === 'PENDING', canAskA: !!r.canAskA,
  note: r.note ?? (r.checkState === 'FAILED' ? 'Trợ lý chưa kiểm lại được tệp này. So từng ô với giấy rồi lưu.' : null),
});
const message = (e: unknown) => (e instanceof Error ? e.message : 'Máy chủ đang bận. Thử lại.');


/** One contract, one line: name and partner, term, end date, the days-left box, one status label; below it in yellow, a change asked for on Zalo. */
const Row = React.memo(function Row({ c, today, fresh, asks, onOpen, onDecide }: {
  c: ManagedContract; today: string; fresh: boolean; asks?: Proposal[]; onOpen: (id: string) => void; onDecide: (p: Proposal, approve: boolean) => Promise<void>;
}) {
  const box = daysBox(c, today);
  const status = statusOf(c, today);
  const [busy, setBusy] = useState<string | null>(null);
  const decide = (p: Proposal, approve: boolean) => { setBusy(p.id); void onDecide(p, approve).finally(() => setBusy(null)); };
  return (
    <li className={fresh ? 'ct-fresh' : undefined}>
      <button type="button" className="ct-row" onClick={() => onOpen(c.id)}>
        <span className="ct-name"><b>{c.title}</b><span className="ct-party">{c.party}</span></span>
        <span className="ct-term">{c.term}</span>
        <span className="ct-date">{c.endDate ? dateLabel(c.endDate) : ''}</span>
        <span className="ct-left-cell">{box.text && <span className={`ct-left ct-left--${box.tone}`}>{box.text}</span>}</span>
        <span className="ct-state"><Chip tone={status.tone}>{status.label}</Chip></span>
      </button>
      {asks?.map((p) => (
        <div key={p.id} id={`de-xuat-${p.id}`} className="ct-ask" role="group" aria-label={`Đề xuất cho ${c.title}`}>
          <span className="ct-ask-text">Đề xuất của {p.askedByName}: <b>{p.text}</b>{p.note ? ` (${p.note})` : ''}. Hợp đồng chưa đổi.</span>
          <button type="button" className="calm-btn calm-btn--sm calm-btn--primary" disabled={busy === p.id} onClick={() => decide(p, true)}>Duyệt</button>
          <button type="button" className="calm-btn calm-btn--sm" disabled={busy === p.id} onClick={() => decide(p, false)}>Bỏ</button>
        </div>
      ))}
    </li>
  );
});

/**
 * B266: every contract on one line, most urgent first. Files dropped anywhere on the page wait in a queue while the server
 * reads them; a person checks each one against its paper and presses Lưu, which moves on to the next file.
 */
export function ContractsWorkspace({ today, paper, recipient }: ContractsWorkspaceProps) {
  const [list, setList] = useState<ManagedContract[] | null>(null);
  const [loadError, setLoadError] = useState<{ text: string; status: number } | null>(null);
  const [remindersOn, setRemindersOn] = useState(false);
  const [asks, setAsks] = useState<Proposal[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [q, dispatch] = useReducer(queueReducer, { files: [], at: null });
  const [notice, setNotice] = useState<{ kind: 'info' | 'warn'; text: string } | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [tick, setTick] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const savedInRun = useRef(0);
  // files the server is still checking a second time, what the person typed in each, and files taken out while uploading
  const checking = useRef(new Set<string>());
  const edits = useRef(new Map<string, ContractValues>());
  const owned = useRef(new Map<string, Set<string>>());
  const ownedOf = (id: string) => owned.current.get(id) ?? owned.current.set(id, new Set()).get(id)!;
  const dropped = useRef(new Set<string>());
  const waiting = useRef<(() => Promise<void>)[]>([]);
  const running = useRef(0);
  const urls = useRef<string[]>([]);
  useEffect(() => { const all = urls.current; return () => all.forEach((u) => URL.revokeObjectURL(u)); }, []);

  // A link from the assistant's message: #<record code> opens the contract, #nhap-<id> the draft to check, #de-xuat-<id> shows the
  // contract's line alone with its request and the Duyệt / Bỏ buttons.
  const follow = useCallback((saved: ManagedContract[], drafts: string[], waiting: Proposal[]) => {
    const to = linkTarget(window.location.hash);
    if (!to) return;
    if ('draft' in to) {
      if (drafts.includes(to.draft)) { setOpenId(null); dispatch({ t: 'pick', id: to.draft }); } else if (saved.some((c) => c.id === to.draft)) setOpenId(to.draft);
      else setNotice({ kind: 'info', text: 'Bản nháp này đã được lưu hoặc bỏ.' });
      return;
    }
    if ('ask' in to) {
      const p = waiting.find((x) => x.id === to.ask);
      const c = p && saved.find((x) => x.id === p.contractId);
      if (!c) { setNotice({ kind: 'info', text: 'Đề xuất này đã được duyệt hoặc bỏ.' }); return; }
      setOpenId(null);
      dispatch({ t: 'pick', id: null });
      setFilter('ALL');
      setQuery(c.code);
      return;
    }
    const linked = saved.find((c) => c.code === to.code);
    if (linked) setOpenId(linked.id);
  }, []);
  const load = useCallback((linked = true) => listContracts().then((out) => {
      const saved = out.data.map(toManaged);
      setList(saved);
      setAsks(out.proposals ?? []);
      setRemindersOn(out.reminders);
      setLoadError(null);
      for (const d of out.drafts) if (d.checkState === 'PENDING') checking.current.add(d.id);
      dispatch({ t: 'add', files: out.drafts.map((d) => ({ id: d.id, ready: true, scan: scanOf(d) })) });
      if (linked) follow(saved, out.drafts.map((d) => d.id), out.proposals ?? []);
    }, (e) => setLoadError({ text: message(e), status: e instanceof ContractsError ? e.status : 0 })), [follow]);
  useEffect(() => { void load(); }, [load]);
  // the assistant's link opened while this page is already up only changes what follows #
  useEffect(() => {
    const onHash = () => follow(list ?? [], q.files.map((f) => f.id), asks);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [follow, list, q.files, asks]);

  // The history of a contract is read when it is opened.
  useEffect(() => {
    if (!openId) return;
    let live = true;
    getContract(openId).then((r) => { if (live) setList((prev) => prev?.map((c) => (c.id === r.id ? toManaged(r) : c)) ?? prev); }).catch(() => undefined);
    return () => { live = false; };
  }, [openId]);

  // Files the server is still checking are asked about again until the check is back: one list call for all of them, so a drop of
  // many files stays well under the server's limit of calls a minute. A fast reading that lands meanwhile (the reader on the Host
  // sends it apart from the check) shows at once.
  useEffect(() => {
    const ids = q.files.filter((f) => f.ready && !f.editId && checking.current.has(f.id)).map((f) => f.id);
    if (!ids.length) return;
    const timer = setTimeout(async () => {
      const drafts = (await listContracts().catch(() => null))?.drafts;
      for (const id of drafts ? ids : []) {
        const r = drafts!.find((d) => d.id === id);
        if (r?.checkState !== 'PENDING') checking.current.delete(id);
        if (!r) continue;
        const file = q.files.find((f) => f.id === id);
        if (!file) continue;
        const scan = laterReading(file.scan, scanOf(r), edits.current.get(id), ownedOf(id));
        rebase(edits.current, id, scan);
        if (!sameScan(scan, file.scan)) dispatch({ t: 'set', id, to: { ...file, scan, rev: (file.rev ?? 0) + 1 } });
      }
      setTick((n) => n + 1);
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [q.files, tick]);

  const pump = useCallback(function next() {
    while (running.current < AT_ONCE && waiting.current.length) {
      const job = waiting.current.shift()!;
      running.current += 1;
      void job().finally(() => { running.current -= 1; next(); });
    }
  }, []);

  // Each file shows at once and is read on the server; nobody waits for a reading to finish.
  const addFiles = useCallback((files: File[]) => {
    const refused: string[] = [];
    const big: string[] = [];
    const added: { f: PendingFile; file: File }[] = [];
    for (const file of files) {
      const kind = fileKindOf(file.name, file.type);
      if (!kind) { refused.push(file.name); continue; }
      if (file.size > FILE_MAX) { big.push(file.name); continue; }
      const id = crypto.randomUUID();
      // the browser cannot draw HEIC: the paper waits for the server's JPEG copy instead
      const url = /\.hei[cf]$/i.test(file.name) || /hei[cf]/i.test(file.type) ? undefined : URL.createObjectURL(file);
      if (url) urls.current.push(url);
      added.push({ file, f: { id, ready: false, scan: { id, fileName: file.name, fileKind: kind, pages: 0, values: EMPTY, unsure: [], url } } });
    }
    const said = [refused.length && `Không nhận ${refused.join(', ')}. Chỉ nhận tệp PDF hoặc ảnh.`, big.length && `${big.join(', ')} quá 15 MB.`].filter(Boolean).join(' ');
    setNotice(said ? { kind: 'warn', text: said } : null);
    if (added.length === 0) return;
    dispatch({ t: 'add', files: added.map((a) => a.f), open: true });
    setOpenId(null);
    for (const { f, file } of added) {
      const job = async () => {
        try {
          const { data: r } = await uploadContract(f.id, file);
          if (dropped.current.has(f.id)) { if (r.status === 'DRAFT') await removeDraft(r.id).catch(() => undefined); return; }
          if (r.status === 'SAVED') {
            dispatch({ t: 'set', id: f.id, to: null });
            setNotice({ kind: 'warn', text: `${file.name} đã lưu trước đây, mã ${r.code}.` });
            return;
          }
          if (r.checkState === 'PENDING') checking.current.add(r.id);
          const scan = laterReading(f.scan, scanOf(r), edits.current.get(f.id), ownedOf(f.id));
          rebase(edits.current, f.id, scan);
          dispatch({ t: 'set', id: f.id, to: { id: r.id, ready: true, scan } });
        } catch (e) {
          // more than 30 files in a minute: the file keeps its place and goes again a little later
          if (e instanceof ContractsError && e.status === 429) { setTimeout(() => { waiting.current.push(job); pump(); }, RETRY_MS); return; }
          dispatch({ t: 'set', id: f.id, to: null });
          setNotice({ kind: 'warn', text: `Chưa tải được ${file.name}. ${message(e)}` });
        }
      };
      waiting.current.push(job);
    }
    pump();
  }, [pump]);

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

  const search = useDeferredValue(query);
  const all = useMemo(() => list ?? [], [list]);
  const counts = useMemo(() => {
    const n: Record<Filter, number> = { ALL: all.length, OVERDUE: 0, SOON: 0, ACTIVE: 0, CLOSED: 0 };
    for (const c of all) n[bucketOf(c, today)] += 1;
    return n;
  }, [all, today]);
  const shown = useMemo(() => byUrgency(all, today).filter((c) => (filter === 'ALL' || bucketOf(c, today) === filter) && matches(c, search)), [all, today, filter, search]);
  const open = all.find((c) => c.id === openId) ?? null;
  const asksOf = useMemo(() => {
    const by = new Map<string, Proposal[]>();
    for (const p of asks) by.set(p.contractId, [...(by.get(p.contractId) ?? []), p]);
    return by;
  }, [asks]);
  const current = q.files.find((f) => f.id === q.at) ?? null;
  const put = (r: ContractRow) => {
    const c = toManaged(r);
    setList((prev) => (prev ?? []).some((x) => x.id === c.id) ? (prev ?? []).map((x) => (x.id === c.id ? { ...c, history: r.history ? c.history : x.history } : x)) : [...(prev ?? []), c]);
    return c;
  };

  // Lưu moves on to the next file at once; the contract joins the list when the server has saved it, or the file comes back.
  const save = async (id: string, values: ContractValues) => {
    const file = q.files.find((f) => f.id === id);
    if (!file) return;
    const last = q.files.length === 1;
    dispatch({ t: 'set', id, to: null });
    try {
      const c = put(await saveContract(file.editId ?? id, values));
      edits.current.delete(id);
      owned.current.delete(id);
      if (!file.editId) setFresh((prev) => [...prev, c.id]);
      savedInRun.current += 1;
      if (!last) return;
      setNotice({ kind: 'info', text: savedInRun.current === 1 ? `Đã lưu ${c.title}.` : `Đã lưu ${savedInRun.current} hợp đồng.` });
      savedInRun.current = 0;
      setFilter('ALL');
      setQuery('');
    } catch (e) {
      dispatch({ t: 'add', files: [{ ...file, scan: { ...file.scan, values }, rev: (file.rev ?? 0) + 1 }], open: true, front: true });
      setNotice({ kind: 'warn', text: `Chưa lưu được ${values.title || file.scan.fileName}. ${message(e)}` });
    }
  };
  const remove = (id: string) => {
    const file = q.files.find((f) => f.id === id);
    dispatch({ t: 'set', id, to: null });
    if (!file || file.editId) return;
    if (!file.ready) { dropped.current.add(id); return; }
    removeDraft(id).catch((e) => setNotice({ kind: 'warn', text: `Chưa bỏ được ${file.scan.fileName}. ${message(e)}` }));
  };
  // "Đọc lại bằng AI": the draft greys while A reads it, then takes A's reading as any later reading (the person's fields stay theirs)
  const askAi = async (id: string) => {
    try {
      const r = await askAgainByAi(id);
      const file = q.files.find((f) => f.id === id);
      if (!file) return;
      checking.current.add(id);
      const scan = laterReading(file.scan, scanOf(r), edits.current.get(id), ownedOf(id));
      rebase(edits.current, id, scan);
      dispatch({ t: 'set', id, to: { ...file, scan, rev: (file.rev ?? 0) + 1 } });
    } catch (e) {
      setNotice({ kind: 'warn', text: `Chưa đọc lại được ${q.files.find((f) => f.id === id)?.scan.fileName ?? 'tệp này'}. ${message(e)}` });
    }
  };
  const recheck = (c: ManagedContract) => {
    const scan: ContractScan = { id: c.id, fileName: c.fileName, fileKind: c.fileKind, pages: c.pages, values: valuesOf(c), unsure: c.unsure, quotes: c.quotes, endComputed: c.endComputed, termComputed: c.termComputed };
    dispatch({ t: 'add', files: [{ id: `re-${c.id}`, ready: true, editId: c.id, scan }], open: true, front: true });
    setOpenId(null);
  };
  const handle = async (id: string, input: Parameters<typeof handleContract>[1]) => {
    try { put(await handleContract(id, input)); return null; } catch (e) { return message(e); }
  };
  // Duyệt makes the change on the server, by this person; Bỏ leaves the contract as it is. Pressed twice or by two people, it is done once.
  const decideAsk = useCallback(async (p: Proposal, approve: boolean) => {
    try {
      put((await decideProposal(p.id, approve)).data);
      setAsks((prev) => prev.filter((x) => x.id !== p.id));
      setNotice({ kind: 'info', text: approve ? `Đã duyệt: ${p.text}.` : `Đã bỏ đề xuất ${p.text}.` });
    } catch (e) {
      setNotice({ kind: 'warn', text: `Chưa ${approve ? 'duyệt' : 'bỏ'} được đề xuất. ${message(e)}` });
      // someone else decided it meanwhile: show the list as it is now
      if (e instanceof ContractsError && (e.status === 404 || e.status === 409)) void load(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  if (!list) {
    return (
      <main className="hr-page ct-page">
        {loadError
          ? <StateBlock kind="error" title={loadError.status === 404 ? 'Mục này chưa sẵn sàng trên máy chủ' : 'Chưa mở được danh sách hợp đồng'} message={loadError.status === 404 ? 'Máy chủ chưa có bản mới. Thử lại sau ít phút.' : loadError.text} onAction={() => { setLoadError(null); void load(); }} />
          : <StateBlock kind="loading" title="Đang mở danh sách hợp đồng" />}
      </main>
    );
  }

  return (
    <main className={`hr-page ct-page${current ? ' ct-page--check' : ''}`}>
      {notice && (
        <div className={`hr-banner hr-banner--${notice.kind}`} role={notice.kind === 'warn' ? 'alert' : 'status'}>
          <span className="hr-banner-text">{notice.text}</span>
          <button type="button" className="hr-link" onClick={() => setNotice(null)}>Đóng</button>
        </div>
      )}

      {current ? (
        <ContractCheck
          key={current.id}
          queue={q.files}
          current={current}
          code={all.find((c) => c.id === current.editId)?.code ?? nextRecordCode(all, today)}
          paper={paper}
          duplicate={(number) => { const twin = sameNumber(all, number, current.editId); return twin ? `${twin.code}, ${twin.title}` : null; }}
          onPick={(id) => dispatch({ t: 'pick', id })}
          onSave={save}
          onRemove={remove}
          onBack={() => dispatch({ t: 'pick', id: null })}
          onEdit={(id, values) => edits.current.set(id, values)}
          onAskA={askAi}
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

          {q.files.length > 0 && (
            <div className="ct-tray" role="group" aria-label="Tệp chờ kiểm">
              <b>Chờ kiểm {q.files.length} tệp</b>
              {q.files.map((f) => <QueueButton key={f.id} file={f} onPick={(id) => dispatch({ t: 'pick', id })} />)}
              <span className="hr-spacer" />
              <button type="button" className="calm-btn calm-btn--sm calm-btn--primary" onClick={() => dispatch({ t: 'pick', id: q.files[0].id })}>Kiểm và lưu</button>
            </div>
          )}

          <section className="hr-card ct-list" aria-label="Danh sách hợp đồng">
            <div className="ct-cols" aria-hidden="true"><span>Hợp đồng</span><span>Thời hạn</span><span>Ngày kết thúc</span><span>Còn lại</span><span>Trạng thái</span></div>
            {shown.length === 0 ? (
              all.length === 0
                ? <StateBlock kind="empty" title="Chưa có hợp đồng nào" message="Kéo tệp PDF hoặc ảnh vào trang, hoặc bấm Thêm hợp đồng." />
                : <StateBlock kind="empty" title="Không có hợp đồng nào khớp" message="Đổi nút lọc hoặc từ khóa tìm." />
            ) : (
              <ul className="ct-rows">
                {shown.slice(0, limit).map((c) => <Row key={c.id} c={c} today={today} fresh={fresh.includes(c.id)} asks={asksOf.get(c.id)} onOpen={setOpenId} onDecide={decideAsk} />)}
                {shown.length > limit && (
                  <li><button type="button" className="ct-more" onClick={() => setLimit((n) => n + PAGE)}>Hiện thêm {Math.min(PAGE, shown.length - limit)} hợp đồng, còn {shown.length - limit}</button></li>
                )}
              </ul>
            )}
          </section>

          <p className="ct-foot">
            <span className="ct-foot-tip"><FileUp size={16} aria-hidden="true" />Kéo tệp PDF hoặc ảnh thả vào trang để thêm. Nhiều tệp một lần cũng được.</span>
          </p>
        </>
      )}

      <ContractDetailDrawer
        key={open?.id}
        contract={open}
        today={today}
        recipient={recipient}
        paper={paper}
        remindersOn={remindersOn}
        onClose={() => setOpenId(null)}
        onRenew={(id, endDate) => handle(id, { action: 'RENEW', endDate })}
        onEnd={(id) => handle(id, { action: 'END' })}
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
