'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, FileText, Maximize2, ZoomIn, ZoomOut } from '@/icons';
import {
  CONTRACT_FIELDS, FIELD_LABEL, NO_NUMBER, NOT_ON_PAPER, endFromTerm, parseDay, termFromDates, reviewProblem,
  type ContractField, type ContractReading, type ContractScan, type ContractValues, type FileKind,
} from './contractsLogic';

/** Draws the original paper. A spot a field was read from carries data-field; data-also names a second field read from it. */
export type PaperRenderer = (reading: ContractReading, kind: FileKind, file: { id: string; url?: string }) => React.ReactNode;

/** A dropped file on its way to being a contract: read in the background, then checked and saved by a person. */
export interface PendingFile {
  id: string;
  scan: ContractScan;
  /** False while the assistant is still reading the file. */
  ready: boolean;
  /** Set when this is a saved contract being checked again. */
  editId?: string;
  /** Goes up when a later reading replaces the values before anyone typed in them; the form then starts over from it. */
  rev?: number;
}

export function QueueButton({ file, pressed, onPick }: { file: PendingFile; pressed?: boolean; onPick: (id: string) => void }) {
  return (
    <button type="button" className="ct-queue-item" aria-pressed={pressed} title={file.scan.fileName} onClick={() => onPick(file.id)}>
      <span className={`ct-dot ct-dot--${file.ready && !file.scan.checking ? 'ready' : 'reading'}`} aria-hidden="true" />
      <span className="ct-queue-name">{file.scan.fileName}</span>
      <span className="hr-sr-only">{!file.ready ? ', đang đọc' : file.scan.checking ? ', đang kiểm' : ', đã kiểm xong'}</span>
    </button>
  );
}

const isDate = (field: ContractField) => field.endsWith('Date');
const toText = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');
/** The record code sits beside the number on the paper, so nobody takes one for the other. */
const FORM_ORDER: ContractField[] = ['number', 'title', 'party', 'signedDate', 'startDate', 'term', 'endDate', 'value'];

/**
 * The fields of one read file. Nothing the assistant read has to be typed again: a yellow field is one it was not sure of,
 * with the words it read on the paper underneath. Saving is always a person's press on Lưu (or Enter).
 * Dates are typed as dd/mm/yyyy, the way the paper prints them: a native date box shows month first on an English browser.
 */
function CheckForm({ file, code, duplicate, onField, onSave, onRemove, onEdit, onAskA }: {
  file: PendingFile; code: string; duplicate: (number: string) => string | null;
  onField: (field: ContractField) => void; onSave: (values: ContractValues) => void; onRemove: () => void; onEdit?: (values: ContractValues) => void;
  onAskA?: () => void;
}) {
  const { scan, ready } = file;
  // the fast reading, greyed, until both careful readings are back
  const checking = ready && !!scan.checking;
  const [values, setValues] = useState(scan.values);
  const [typed, setTyped] = useState<Partial<Record<ContractField, string>>>({});
  // still exactly as the assistant read them
  const [yellow, setYellow] = useState(scan.unsure);
  const [tried, setTried] = useState(false);
  const baseId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef(onField);
  useEffect(() => { fieldRef.current = onField; }, [onField]);
  // what the person changed goes back up, so a later reading never overwrites it
  const touched = useRef(false);
  const editRef = useRef(onEdit);
  useEffect(() => { editRef.current = onEdit; }, [onEdit]);
  useEffect(() => { if (touched.current) editRef.current?.(values); }, [values]);

  // A read file opens with the first yellow field in hand (the paper moves to its spot), else with Lưu: either way Enter saves.
  // On a touch screen nothing takes the focus, the keyboard would cover the paper.
  useEffect(() => {
    if (!ready || checking) return;
    const first = scan.unsure[0];
    if (!window.matchMedia('(pointer: fine)').matches) { if (first) fieldRef.current(first); return; }
    ((first && document.getElementById(`${baseId}-${first}`)) || saveRef.current)?.focus();
  }, [ready, checking, scan.unsure, baseId]);
  // Enter saves from anywhere on the screen, not only from inside a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, summary, [role="dialog"]')) return;
      e.preventDefault();
      formRef.current?.requestSubmit();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const badDate = CONTRACT_FIELDS.find((f) => isDate(f) && !!typed[f]?.trim() && parseDay(typed[f] ?? '') === null);
  const problem = badDate ? { field: badDate, text: `${FIELD_LABEL[badDate]}: viết ngày/tháng/năm, ví dụ 15/02/2027.` } : reviewProblem(values);
  const shownProblem = problem && (tried || badDate) ? problem.text : null;
  const twin = ready ? duplicate(values.number) : null;

  const settle = (field: ContractField) => setYellow((prev) => prev.filter((f) => f !== field));
  const set = (field: ContractField, value: string) => {
    touched.current = true;
    setValues((prev) => {
      const next = { ...prev, [field]: value };
      // an end date worked out from the term follows the term and the start date until someone types a date of their own
      if (scan.endComputed && yellow.includes('endDate') && (field === 'term' || field === 'startDate')) next.endDate = endFromTerm(next.startDate, next.term) || prev.endDate;
      // and a term worked out from the two dates follows them until someone types a term of their own
      if (scan.termComputed && yellow.includes('term') && (field === 'startDate' || field === 'endDate')) next.term = termFromDates(next.startDate, next.endDate) || prev.term;
      return next;
    });
    settle(field);
  };
  const shown = (field: ContractField) => {
    if (!ready) return '';
    if (field === 'value') return values.value ? Number(values.value).toLocaleString('vi-VN') : '';
    return isDate(field) ? typed[field] ?? toText(values[field]) : values[field];
  };
  const change = (field: ContractField, raw: string) => {
    if (field === 'value') return set(field, raw.replace(/\D/g, ''));
    if (!isDate(field)) return set(field, raw);
    touched.current = true;
    setTyped((prev) => ({ ...prev, [field]: raw }));
    const iso = raw.trim() ? parseDay(raw) : '';
    if (iso === null) settle(field); else set(field, iso);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || checking) return;
    if (problem) { setTried(true); document.getElementById(`${baseId}-${problem.field}`)?.focus(); return; }
    onSave(values);
  };

  return (
    <form ref={formRef} className="ct-form hr-card" onSubmit={submit} aria-busy={!ready || checking}>
      <div className="ct-fields">
        <div className="ct-field">
          <span className="hr-lbl">Mã hồ sơ</span>
          <span className="ct-code">{code}<small>{file.editId ? 'hệ thống đã cấp' : 'hệ thống cấp khi lưu'}</small></span>
        </div>
        {FORM_ORDER.map((field) => {
          const doubt = ready && !checking && yellow.includes(field);
          const id = `${baseId}-${field}`;
          const none = field === 'number' ? NO_NUMBER : NOT_ON_PAPER;
          return (
            <div key={field} className={`ct-field${field === 'title' || field === 'party' ? ' ct-field--wide' : ''}${doubt ? ' ct-field--yellow' : ''}`}>
              <label className="hr-lbl" htmlFor={id}>{FIELD_LABEL[field]}</label>
              <div className="ct-input-wrap">
                <input
                  id={id}
                  className={`hr-input ct-input${!ready ? ' ct-input--reading' : checking ? ' ct-input--checking' : ''}`}
                  type="text"
                  inputMode={field === 'value' ? 'numeric' : undefined}
                  autoComplete="off"
                  disabled={!ready}
                  placeholder={ready ? none : undefined}
                  value={shown(field)}
                  onChange={(e) => change(field, e.target.value)}
                  onFocus={() => onField(field)}
                  aria-invalid={(tried || badDate === field) && problem?.field === field ? true : undefined}
                  aria-describedby={doubt ? `${id}-note` : undefined}
                />
                {field === 'value' && ready && values.value && <span className="ct-suffix">đ</span>}
              </div>
              {doubt && scan.quotes?.[field] && (
                <p id={`${id}-note`} className="ct-quote">{(field === 'endDate' && scan.endComputed) || (field === 'term' && scan.termComputed) ? 'Trợ lý tự tính từ: ' : 'Trợ lý chưa chắc. Giấy ghi: '}<span>“{scan.quotes[field]}”</span></p>
              )}
            </div>
          );
        })}
      </div>
      <div className="ct-form-foot">
        <p className={shownProblem ? 'hr-reject-line ct-foot-text' : 'hr-note ct-foot-text'} role={shownProblem ? 'alert' : 'status'}>
          {!ready ? 'Trợ lý đang đọc tệp này'
            : checking ? 'Đang kiểm lại từng ô với giấy. Lưu mở khi kiểm xong.'
            : shownProblem ?? (twin ? `Số hợp đồng này đã có ở ${twin}.` : scan.note || (yellow.length ? `${yellow.length} ô vàng: so với giấy rồi lưu.` : 'Trợ lý đọc rõ các ô.'))}
        </p>
        {onAskA && scan.canAskA && ready && !checking && !file.editId && <button type="button" className="hr-link" onClick={onAskA}>Đọc lại bằng AI</button>}
        <button type="button" className="hr-link" onClick={onRemove}>{file.editId ? 'Để sau' : 'Bỏ tệp này'}</button>
        <button ref={saveRef} type="submit" className="calm-btn calm-btn--primary ct-save" disabled={!ready || checking}>Lưu<kbd className="ct-kbd" aria-hidden="true">Enter</kbd></button>
      </div>
    </form>
  );
}

export interface ContractCheckProps {
  /** Every file still waiting, in the order they were dropped. */
  queue: PendingFile[];
  current: PendingFile;
  /** The record code the current file has, or gets when saved. */
  code: string;
  paper: PaperRenderer;
  /** Names the saved contract that already carries this number, if any. */
  duplicate: (number: string) => string | null;
  onPick: (id: string) => void;
  onSave: (id: string, values: ContractValues) => void;
  onRemove: (id: string) => void;
  /** Back to the list; the queue stays. */
  onBack: () => void;
  /** The person typed in a field of this file. */
  onEdit?: (id: string, values: ContractValues) => void;
  /** "Đọc lại bằng AI" on a file the machine read. */
  onAskA?: (id: string) => void;
}

/** The original paper on the left, the fields the assistant filled in on the right. One file at a time; saving moves on to the next. */
export function ContractCheck({ queue, current, code, paper, duplicate, onPick, onSave, onRemove, onBack, onEdit, onAskA }: ContractCheckProps) {
  const [zoom, setZoom] = useState(1);
  // phone: the paper strip opened up to read more of the page
  const [tall, setTall] = useState(false);
  const [active, setActive] = useState<ContractField | null>(null);
  const titleId = useId();
  const viewerRef = useRef<HTMLDivElement>(null);
  const { scan, ready } = current;
  // nothing is marked on the paper until the reading is back
  const reading: ContractReading = ready ? scan : { values: scan.values, unsure: [] };

  // The spot a field was read from comes into view and is ringed, so each value can be checked against the paper at a glance.
  const showOnPaper = (field: ContractField) => {
    setActive(field);
    const viewer = viewerRef.current;
    const spot = viewer?.querySelector(`[data-field="${field}"], [data-also="${field}"]`);
    if (!viewer || !spot) return;
    const v = viewer.getBoundingClientRect();
    const s = spot.getBoundingClientRect();
    viewer.scrollBy(s.left + s.width / 2 - (v.left + v.width / 2), s.top + s.height / 2 - (v.top + v.height / 2));
  };

  return (
    <section className="ct-check" aria-labelledby={titleId}>
      <header className="ct-check-head">
        <button type="button" className="calm-btn calm-btn--sm" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Danh sách</button>
        <h2 id={titleId} className="hr-h2">{current.editId ? 'Kiểm lại hợp đồng' : 'Kiểm hợp đồng mới'}</h2>
        {queue.length > 1 && (
          <div className="ct-queue" role="group" aria-label={`Còn ${queue.length} tệp chờ kiểm`}>
            {queue.map((f) => <QueueButton key={f.id} file={f} pressed={f.id === current.id} onPick={onPick} />)}
          </div>
        )}
      </header>
      <div className="ct-check-body">
        <div className={`ct-paper-pane hr-card${tall ? ' ct-paper-pane--tall' : ''}`}>
          <div className="ct-paper-bar">
            <span className="ct-file-icon" aria-hidden="true"><FileText size={16} /></span>
            <span className="ct-file-name">{scan.fileName}</span>
            <span className="hr-spacer" />
            {/* a PDF is zoomed with the browser's own PDF tools: CSS zoom on its frame narrows the page instead (B266 08:3x) */}
            {scan.fileKind !== 'PDF' && <>
              <button type="button" className="ct-tool ct-tool--desk" onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))} aria-label="Thu nhỏ giấy" disabled={zoom <= 0.75}><ZoomOut size={18} aria-hidden="true" /></button>
              <button type="button" className="ct-tool ct-tool--desk" onClick={() => setZoom((z) => Math.min(1.5, z + 0.25))} aria-label="Phóng to giấy" disabled={zoom >= 1.5}><ZoomIn size={18} aria-hidden="true" /></button>
            </>}
            <button type="button" className="ct-tool ct-tool--phone" onClick={() => setTall((t) => !t)} aria-pressed={tall}><Maximize2 size={16} aria-hidden="true" />{tall ? 'Thu gọn' : 'Xem cả trang'}</button>
          </div>
          <div className={`ct-viewer${ready ? '' : ' ct-viewer--reading'}`} ref={viewerRef} data-active={active ?? undefined} tabIndex={0} role="group" aria-label="Giấy gốc">
            {/* a picture is zoomed by its width, the pane scrolls; a file with no copy on this computer (HEIC) shows the server's once stored */}
            <div className={scan.fileKind === 'PDF' ? undefined : 'ct-zoom'} style={scan.fileKind === 'PDF' ? undefined : { width: `${zoom * 100}%` }}>
              {scan.url || ready ? paper(reading, scan.fileKind, { id: scan.id, url: scan.url }) : <p className="hr-note ct-file-wait">Đang mở giấy gốc</p>}
            </div>
          </div>
        </div>
        <CheckForm
          key={`${current.id}-${ready}-${current.rev ?? 0}`}
          file={current}
          code={code}
          duplicate={duplicate}
          onField={showOnPaper}
          onSave={(values) => onSave(current.id, values)}
          onRemove={() => onRemove(current.id)}
          onEdit={onEdit && ((values) => onEdit(current.id, values))}
          onAskA={onAskA && (() => onAskA(current.id))}
        />
      </div>
    </section>
  );
}

export default ContractCheck;
