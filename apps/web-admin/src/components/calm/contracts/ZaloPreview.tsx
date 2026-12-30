'use client';

import React, { useState } from 'react';
import { ArrowLeft, FileText } from '@/icons';
import { Chip } from '@/components/calm/Chip';
import { addDaysToDateString } from '@/lib/dateUtils';
import '@/components/calm/hr/calm-hr.css';
import './calm-contracts.css';
import type { PaperRenderer } from './ContractCheck';
import {
  SECTION_NAME, answerText, askWhichText, confirmedText, correctedText, dayWord, lookupContracts, notFoundText, reminderText, renewedText, suggestedRenewal,
  uploadSummaryText, valuesOf, type ManagedContract,
} from './contractsLogic';

type Msg = { day: string } | { from: 'assistant' | 'me'; time: string; text?: string; node?: React.ReactNode; link?: { text: string; href: string } };

function Chat({ assistant, items }: { assistant: string; items: Msg[] }) {
  return (
    <div className="ct-chat">
      <div className="ct-chat-head">
        <span className="ct-chat-avatar" aria-hidden="true">BL</span>
        <span>
          <span className="ct-chat-name">{assistant}</span>
          <span className="hr-note">Trợ lý, tin nhắn riêng</span>
        </span>
      </div>
      <div className="ct-chat-body">
        {items.map((m, i) => ('day' in m
          ? <p key={i} className="ct-chat-day">{m.day}</p>
          : (
            <div key={i} className={`ct-msg ct-msg--${m.from}`}>
              <div className="ct-bubble">{m.node}{m.text}{m.link && <a className="ct-chat-link" href={m.link.href}>{m.link.text}</a>}</div>
              <span className="ct-msg-time">{m.time}</span>
            </div>
          )))}
      </div>
    </div>
  );
}

const SCENES = [
  ['remind', 'Nhắc hết hạn 8:00', 'Đúng ngày kết thúc, ba sáng liên tiếp.'],
  ['paper', 'Gửi giấy tờ để lưu', 'Gửi ảnh hoặc PDF, trợ lý tự lưu.'],
  ['ask', 'Hỏi một hợp đồng', 'Trả đủ thông tin, link admin, tệp gốc.'],
  ['none', 'Hỏi tên không có', 'Nói không thấy, gợi ý tên gần nhất.'],
  ['which', 'Hỏi chưa rõ', 'Khớp nhiều hợp đồng thì hỏi lại.'],
] as const;
type Scene = (typeof SCENES)[number][0];

export interface ZaloPreviewProps {
  list: ManagedContract[];
  today: string;
  recipient: string;
  /** Name of the assistant's Zalo account. */
  assistant: string;
  paper: PaperRenderer;
  /** Address of the contract list. */
  backHref: string;
  /** What the assistant writes as the link to one contract, and where that link leads in this demo. */
  contractLink: (code: string) => { text: string; href: string };
  /** What the three questions ask; the answers are looked up in `list`, never written by hand. */
  questions: { one: string; none: string; which: string };
}

/** Preview of what the assistant writes on Zalo, one conversation at a time. Nothing is sent. */
export function ZaloPreview({ list, today, recipient, assistant, paper, backHref, contractLink, questions }: ZaloPreviewProps) {
  const [scene, setScene] = useState<Scene>('remind');
  const [replied, setReplied] = useState(true);
  const due = list.find((c) => !c.ended && c.endDate === today) ?? list.find((c) => !c.ended && !!c.endDate);
  const sent = list.find((c) => c.source === 'ZALO' && c.unsure.length > 0) ?? list.find((c) => c.source === 'ZALO');
  const shortDate = (iso: string) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}/${iso.slice(0, 4)}`;
  const about = (c: ManagedContract, time: string): Msg => ({ from: 'assistant', time, text: `${answerText(c, today)}\nXem trên admin, cần đăng nhập:\n`, link: contractLink(c.code) });
  /** The assistant's turn for a question: one match is answered, several are asked about, none is said plainly. */
  const reply = (question: string, time: string): { msgs: Msg[]; found: ManagedContract[] } => {
    const hit = lookupContracts(list, question);
    const ask: Msg = { from: 'me', time, text: question };
    if (hit.kind === 'ONE') return { msgs: [ask, about(hit.contract, time)], found: [hit.contract] };
    if (hit.kind === 'MANY') return { msgs: [ask, { from: 'assistant', time, text: askWhichText(question, hit.contracts) }], found: hit.contracts };
    return { msgs: [ask, { from: 'assistant', time, text: notFoundText(question, hit.nearest) }], found: [] };
  };

  let items: Msg[] = [];
  let note = '';
  if (scene === 'remind' && due) {
    const newEnd = suggestedRenewal(due) || addDaysToDateString(due.endDate, 365);
    items = [
      { day: dayWord(due.endDate, today) },
      { from: 'assistant', time: '8:00', text: reminderText(due, 1) },
      { day: dayWord(addDaysToDateString(due.endDate, 1), today) },
      { from: 'assistant', time: '8:00', text: reminderText(due, 2) },
      ...(replied
        ? [{ from: 'me', time: '9:12', text: `gia hạn đến ${shortDate(newEnd)}` }, { from: 'assistant', time: '9:12', text: renewedText(due, newEnd) }] as Msg[]
        : [{ day: dayWord(addDaysToDateString(due.endDate, 2), today) }, { from: 'assistant', time: '8:00', text: reminderText(due, 3) }] as Msg[]),
    ];
    note = replied ? `Trợ lý nhắn riêng cho ${recipient}. Trả lời là trợ lý ghi trên admin và thôi nhắc.` : 'Không ai trả lời: sau lần 3 trợ lý thôi nhắc, hợp đồng vẫn mang nhãn Quá hạn.';
  }
  if (scene === 'paper' && sent) {
    const fixesEnd = sent.unsure.includes('endDate') && !!sent.endDate;
    const fixed = { ...valuesOf(sent), endDate: fixesEnd ? addDaysToDateString(sent.endDate, 31) : sent.endDate, unsure: sent.unsure };
    const first = sent.history[0]?.at ?? `${today} 19:42`;
    items = [
      { day: dayWord(first.slice(0, 10), today) },
      { from: 'me', time: first.slice(11), node: <span className="ct-chat-photo"><span>{paper({ values: valuesOf(sent), unsure: sent.unsure, endComputed: sent.endComputed }, sent.fileKind, { id: sent.id })}</span></span> },
      { from: 'assistant', time: first.slice(11), text: uploadSummaryText(sent) },
      ...(replied ? [
        ...(fixesEnd ? [{ from: 'me', time: '19:45', text: `hết hạn ${shortDate(fixed.endDate)}` }, { from: 'assistant', time: '19:45', text: correctedText(fixed, 'endDate') }] as Msg[] : []),
        { from: 'me', time: '19:46', text: 'đúng' },
        { from: 'assistant', time: '19:46', text: confirmedText(fixed) },
      ] as Msg[] : []),
    ];
    note = replied ? 'Trả lời đúng là xác nhận. Chỉ Quản trị cấp cao, Quản trị viên và IT gửi được.' : `Không trả lời: hợp đồng vẫn lưu trong mục ${SECTION_NAME}, nhãn Chưa xác nhận.`;
  }
  if (scene === 'ask') {
    const { msgs, found } = reply(questions.one, '10:14');
    const c = found.length === 1 ? found[0] : null;
    items = [{ day: 'Hôm nay' }, ...msgs, ...(c ? [
      { from: 'me', time: '10:15', text: 'gửi tệp' },
      { from: 'assistant', time: '10:15', node: <span className="ct-chat-file"><FileText size={18} aria-hidden="true" /><span>{c.fileName}<small>{c.fileKind === 'PDF' ? 'PDF' : 'Ảnh'}, {c.pages} trang</small></span></span>, text: 'Link tải riêng hết hạn sau 1 giờ.' },
    ] as Msg[] : [])];
    note = 'Trợ lý chỉ trả lời từ hợp đồng đã lưu. Người chưa được cấp quyền tệp thì trợ lý xin duyệt trước khi gửi.';
  }
  if (scene === 'none') {
    items = [{ day: 'Hôm nay' }, ...reply(questions.none, '14:02').msgs];
    note = 'Không có thì nói không thấy. Trợ lý không tự đoán nội dung.';
  }
  if (scene === 'which') {
    const { msgs, found } = reply(questions.which, '15:30');
    items = [{ day: 'Hôm nay' }, ...msgs, ...(found.length > 1 ? [{ from: 'me', time: '15:31', text: '2' }, about(found[1], '15:31')] as Msg[] : [])];
    note = 'Khớp nhiều hợp đồng thì trợ lý hỏi lại, không tự chọn.';
  }

  return (
    <main className="hr-page ct-page ct-zalo">
      <header className="ct-check-head">
        <a className="calm-btn calm-btn--sm" href={backHref}><ArrowLeft size={16} aria-hidden="true" />Danh sách</a>
        <h2 className="hr-h2">Tin Zalo của trợ lý</h2>
        <Chip tone="info">Xem thử, chưa gửi tin nào</Chip>
      </header>
      <div className="ct-zalo-body">
        <div className="ct-scenes" role="tablist" aria-label="Tình huống" aria-orientation="vertical">
          {SCENES.map(([key, title, sub]) => (
            <button type="button" key={key} role="tab" aria-selected={scene === key} className="ct-scene" onClick={() => setScene(key)}>
              <b>{title}</b><span>{sub}</span>
            </button>
          ))}
        </div>
        <section className="ct-zalo-chat" role="tabpanel" aria-label={SCENES.find(([key]) => key === scene)?.[1]}>
          {(scene === 'remind' || scene === 'paper') && (
            <div className="hr-seg" role="group" aria-label="Có trả lời hay không">
              <button type="button" aria-pressed={replied} onClick={() => setReplied(true)}>Có trả lời</button>
              <button type="button" aria-pressed={!replied} onClick={() => setReplied(false)}>Không trả lời</button>
            </div>
          )}
          {items.length > 0 ? <Chat assistant={assistant} items={items} /> : <p className="hr-note">Chưa có hợp đồng nào cho tình huống này.</p>}
          {note && <p className="hr-note">{note}</p>}
        </section>
      </div>
    </main>
  );
}

export default ZaloPreview;
