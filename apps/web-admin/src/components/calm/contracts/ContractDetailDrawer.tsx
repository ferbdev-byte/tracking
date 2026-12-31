'use client';

import React, { useId, useState } from 'react';
import { FileText } from '@/icons';
import { Chip } from '@/components/calm/Chip';
import { Drawer } from '@/components/calm/Drawer';
import { HrDialog } from '@/components/calm/hr/HrDialog';
import { dateLabel } from '@/components/accounting/types';
import type { PaperRenderer } from './ContractCheck';
import {
  CONTRACT_FIELDS, FIELD_LABEL, daysBox, fieldText, parseDay, reminderPlan, renewProblem, slotLabel, statusOf, suggestedRenewal, valuesOf, whenLabel,
  type ManagedContract,
} from './contractsLogic';

export interface ContractDetailDrawerProps {
  contract: ManagedContract | null;
  today: string;
  recipient: string;
  paper: PaperRenderer;
  onClose: () => void;
  /** Resolve to an error to show, or null once the server has recorded it. */
  onRenew: (id: string, newEnd: string) => Promise<string | null>;
  onEnd: (id: string) => Promise<string | null>;
  /** False until the assistant's Zalo reminders are switched on. */
  remindersOn: boolean;
  /** Opens the check screen for a contract nobody has confirmed yet. */
  onRecheck: (contract: ManagedContract) => void;
}

/** The two ways a contract is handled once it runs out: it runs on to a new end date, or it stops. */
function MarkDialog({ c, today, onClose, onRenew, onEnd }: {
  c: ManagedContract; today: string; onClose: () => void; onRenew: (newEnd: string) => Promise<string | null>; onEnd: () => Promise<string | null>;
}) {
  const suggested = suggestedRenewal(c);
  const [choice, setChoice] = useState<'RENEW' | 'END' | null>(null);
  const [typed, setTyped] = useState(suggested ? dateLabel(suggested) : '');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const name = useId();
  const newEnd = typed.trim() ? parseDay(typed) : '';
  const problem = choice === null ? 'Chọn Gia hạn hoặc Kết thúc.'
    : choice === 'END' ? null
      : newEnd === null ? 'Viết ngày/tháng/năm, ví dụ 15/02/2027.' : renewProblem(c, newEnd, today);
  const save = async () => {
    if (problem) return setTried(true);
    if (busy) return;
    setBusy(true);
    setFailed(null);
    const error = await (choice === 'RENEW' && newEnd ? onRenew(newEnd) : onEnd());
    setBusy(false);
    setFailed(error);
  };

  return (
    <HrDialog
      open
      title="Đánh dấu đã xử lý"
      onClose={onClose}
      actions={(
        <>
          <button type="button" className="calm-btn" onClick={onClose}>Hủy</button>
          <button type="button" className="calm-btn calm-btn--primary" onClick={save} disabled={busy}>{busy ? 'Đang lưu' : 'Lưu'}</button>
        </>
      )}
    >
      <div className="ct-choices" role="radiogroup" aria-label={`Cách xử lý hợp đồng ${c.title}`}>
        <label className="ct-choice">
          <input type="radio" name={name} checked={choice === 'RENEW'} onChange={() => setChoice('RENEW')} />
          <span><b>Gia hạn</b><span className="hr-note">Hợp đồng chạy tiếp. Trợ lý nhắc lại vào ngày kết thúc mới.</span></span>
        </label>
        {choice === 'RENEW' && (
          <div className="ct-choice-more">
            <label className="hr-lbl" htmlFor={`${name}-end`}>Ngày kết thúc mới</label>
            <input id={`${name}-end`} className="hr-input" type="text" autoComplete="off" placeholder="ngày/tháng/năm" value={typed} onChange={(e) => setTyped(e.target.value)} />
            <p className="hr-note">
              {c.endDate ? `Ngày cũ ${dateLabel(c.endDate)}.` : ''}{suggested && newEnd === suggested ? ` Điền sẵn theo thời hạn cũ ${c.term}, sửa nếu khác.` : ''}
            </p>
          </div>
        )}
        <label className="ct-choice">
          <input type="radio" name={name} checked={choice === 'END'} onChange={() => setChoice('END')} />
          <span><b>Kết thúc</b><span className="hr-note">Hợp đồng dừng. Trợ lý thôi nhắc.</span></span>
        </label>
      </div>
      {((tried && problem) || failed) && <p className="hr-reject-line" role="alert">{(tried && problem) || failed}</p>}
    </HrDialog>
  );
}

/** One contract: every field read from the paper, the reminder timeline, the original file, and the one way to mark it handled. */
export function ContractDetailDrawer({ contract: c, today, recipient, paper, onClose, onRenew, onEnd, onRecheck, remindersOn }: ContractDetailDrawerProps) {
  const [marking, setMarking] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [paperOpen, setPaperOpen] = useState(false);
  if (!c) return null;
  const box = daysBox(c, today);
  const status = statusOf(c, today);
  const plan = reminderPlan(c, today);

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={c.title}
        width={480}
        footer={c.ended ? undefined : <button type="button" className="calm-btn calm-btn--primary ct-mark-btn" onClick={() => setMarking(true)}>Đánh dấu đã xử lý</button>}
      >
        <div className="ct-detail">
          {done && <div className="hr-banner hr-banner--info" role="status"><span className="hr-banner-text">{done}</span></div>}
          <div className="ct-detail-top">
            {box.text && <span className={`ct-left ct-left--${box.tone}`}>{box.text}</span>}
            <Chip tone={status.tone}>{status.label}</Chip>
          </div>

          {c.unsure.length > 0 && !c.ended && (
            <div className="hr-banner hr-banner--warn">
              <span className="hr-banner-text">Chưa xác nhận: {c.unsure.map((f) => FIELD_LABEL[f].toLowerCase()).join(', ')}.</span>
              <button type="button" className="calm-btn calm-btn--sm" onClick={() => onRecheck(c)}>Kiểm lại</button>
            </div>
          )}

          <dl className="ct-facts">
            <div className="ct-fact"><dt>Mã hồ sơ</dt><dd>{c.code}</dd></div>
            {CONTRACT_FIELDS.filter((f) => f !== 'title').map((f) => {
              const doubt = c.unsure.includes(f);
              return (
                <div key={f} className={`ct-fact${f === 'party' ? ' ct-fact--wide' : ''}${doubt ? ' ct-fact--yellow' : ''}`}>
                  <dt>{FIELD_LABEL[f]}</dt>
                  <dd className={c[f] ? undefined : 'ct-fact-none'}>{fieldText(c, f)}</dd>
                  {doubt && c.quotes?.[f] && <dd className="ct-quote">{(f === 'endDate' && c.endComputed) || (f === 'term' && c.termComputed) ? 'Trợ lý tự tính từ: ' : 'Giấy ghi: '}<span>“{c.quotes[f]}”</span></dd>}
                </div>
              );
            })}
          </dl>

          <section className="ct-sec" aria-label="Lịch nhắc">
            <h3 className="ct-sec-title">Lịch nhắc</h3>
            {plan.length === 0 ? <p className="hr-note">Không có ngày kết thúc nên trợ lý không nhắc.</p> : (
              <>
                <ol className="ct-timeline">
                  {plan.map((s) => (
                    <li key={s.n} className={`ct-tl ct-tl--${s.state.toLowerCase()}`}>
                      <span className="ct-tl-dot" aria-hidden="true" />
                      <span className="ct-tl-day">{dateLabel(s.day)}</span>
                      <span className="ct-tl-state">{slotLabel(s, remindersOn)}</span>
                    </li>
                  ))}
                </ol>
                <p className="hr-note">{remindersOn ? `8:00 sáng, trợ lý nhắn Zalo riêng cho ${recipient}.` : `Nhắc qua Zalo chưa bật. Khi bật, 8:00 sáng trợ lý nhắn riêng cho ${recipient}.`}</p>
              </>
            )}
          </section>

          <section className="ct-sec" aria-label="Giấy gốc và lịch sử">
            <div className="ct-file">
              <span className="ct-file-icon" aria-hidden="true"><FileText size={16} /></span>
              <span className="ct-file-name">{c.fileName}</span>
              <span className="hr-note">{c.fileKind === 'PDF' ? 'PDF' : 'Ảnh'}{c.pages ? `, ${c.pages} trang` : ''}, {c.source === 'ZALO' ? 'gửi qua Zalo' : 'tải lên từ admin'}</span>
            </div>
            <details className="hr-details" onToggle={(e) => setPaperOpen(e.currentTarget.open)}>
              <summary>Xem giấy gốc</summary>
              {/* the file is fetched only once someone opens it */}
              {paperOpen && <div className="ct-viewer ct-viewer--inline">{paper({ values: valuesOf(c), unsure: c.unsure, endComputed: c.endComputed }, c.fileKind, { id: c.id })}</div>}
            </details>
            <details className="hr-details">
              <summary>Lịch sử ({c.history.length})</summary>
              <ol className="ct-history">
                {[...c.history].reverse().map((e, i) => <li key={i}><span className="ct-history-at">{whenLabel(e.at)}</span><span>{e.text}</span></li>)}
              </ol>
            </details>
          </section>
        </div>
      </Drawer>

      {marking && (
        <MarkDialog
          c={c}
          today={today}
          onClose={() => setMarking(false)}
          onRenew={async (newEnd) => {
            const error = await onRenew(c.id, newEnd);
            if (!error) { setMarking(false); setDone(`Đã ghi gia hạn đến ${dateLabel(newEnd)}.${remindersOn ? ' Trợ lý nhắc lại lúc 8:00 ngày đó.' : ''}`); }
            return error;
          }}
          onEnd={async () => {
            const error = await onEnd(c.id);
            if (!error) { setMarking(false); setDone('Đã ghi kết thúc. Trợ lý thôi nhắc hợp đồng này.'); }
            return error;
          }}
        />
      )}
    </>
  );
}

export default ContractDetailDrawer;
