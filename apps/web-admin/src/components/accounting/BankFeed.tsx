"use client";
import Link from "next/link";
import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ArrowDownLeft, ArrowLeftRight, Banknote, HandCoins, Landmark, Paperclip, PiggyBank, Receipt, RefreshCw, ShoppingCart, Sparkles, Undo2,
} from "@/icons";
import { authFetch, getToken } from "@/lib/auth";
import { dateLabel, buttonStyle, primaryStyle, inputStyle } from "./types";
import { ACCEPT, prepareForUpload } from "./phonePhoto";
import { errorWithFix } from "../guide/errorCatalog";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { AccountingChecking, AccountingForbidden, isAccountingOwner, isAccountingRole, useClientRole, useScrap } from "./AccountingShell";
import { PartySelect } from "./DocumentInbox";
import { attachFiles } from "./attachFiles";
import { useFunder, type Funder } from "./funderName";
import {
  allConfirmedText, bulkReady, clock, confirmBody, confirmedText, connectionText, defaultPick, doneText, feedErrorText, groupFeed, idsFor,
  machineBody, machineText, makesRecord, offersRemember, overrideFor, partyLabel, pickProblem, purposeLabel, purposesFor, signedAmount, takesPaper,
  type ConfirmResult, type Feed, type FeedLine, type LineIds, type LinePick,
} from "./bankFeedLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const DONE_SHOWN = 8;
const PURPOSE_ICON: Record<string, React.ElementType> = {
  PURCHASE: ShoppingCart, EXPENSE: Receipt, ADVANCE: HandCoins, REVENUE: ArrowDownLeft, FUNDING: PiggyBank, INTERNAL_TRANSFER: ArrowLeftRight, ADVANCE_RETURN: Undo2, CASH_DEPOSIT: Banknote, CASH_WITHDRAWAL: Banknote,
};

/** GET/POST under /api/v1/accounting; a refusal throws with the server's words and code. */
async function call(path: string, options: RequestInit = {}) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/accounting${path}`, { ...options, signal: options.signal ?? AbortSignal.timeout(20000) });
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Object.assign(Error(body.error || "Chưa xử lý được. Tải lại để kiểm tra."), { code: body.code as string | undefined });
  }
  return res;
}
const codeOf = (e: unknown) => (e as { code?: string })?.code;

/** "Gắn hóa đơn": one JPG/PNG/PDF onto the record, with the existing upload (the server keeps one copy per file). Optional, never blocks. */
function PaperButton({ entryId, onDone }: { entryId: string; onDone: (text: string) => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <span className="acct-feed-paper">
      <input
        id={id}
        type="file"
        accept={ACCEPT}
        className="sr-only acct-feed-file"
        disabled={busy}
        onChange={async (e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (!chosen) return;
          const file = await prepareForUpload(chosen);
          if (typeof file === "string") { setError(file); return; }
          setBusy(true); setError("");
          try { await attachFiles(call, entryId, [file], 0, () => undefined); onDone("Đã gắn hóa đơn vào hồ sơ."); }
          catch (x) { setError(errorWithFix(x)); }
          finally { setBusy(false); }
        }}
      />
      <label htmlFor={id} className={`${buttonStyle} acct-btn--sm`} aria-disabled={busy || undefined}>
        <Paperclip size={14} aria-hidden="true" /> {busy ? "Đang gắn…" : "Gắn hóa đơn"}
      </label>
      {error && <span role="alert" className="acct-error">{error}</span>}
    </span>
  );
}

/** "Đây là khoản gì?": big purpose buttons, the party (pre-selected from the machine's suggestion), "lần sau tự nhận", one "Xác nhận". */
function PurposePicker({ line, pick, funder, busy, sending, error, errorCode, onPick, onConfirm, onOverride, onCancel }: {
  line: FeedLine; pick: LinePick; funder: Funder; busy: boolean; sending: boolean; error?: string; errorCode?: string;
  onPick: (p: LinePick) => void; onConfirm: () => void; onOverride: (flags: Record<string, unknown>) => void; onCancel?: () => void;
}) {
  const [reason, setReason] = useState("");
  const scrap = useScrap() === true; // B242: "Mua hàng" only while the scrap trade is on
  const override = error ? overrideFor(errorCode) : null;
  // a cash deposit is matched to its deposit, never remembered as a rule (a rule cannot tell which deposit it is)
  const pattern = offersRemember(line) && pick.classification !== "CASH_DEPOSIT" && pick.classification !== "CASH_WITHDRAWAL" ? line.suggestion?.pattern : null;
  return (
    <div className="acct-feed-pick">
      <p className="acct-feed-ask">Đây là khoản gì?</p>
      <div className="acct-feed-purposes" role="group" aria-label={`Đây là khoản gì: ${signedAmount(line.direction, line.amount)}`}>
        {purposesFor(line.direction, scrap).map((code) => {
          const Icon = PURPOSE_ICON[code];
          return (
            <button key={code} type="button" className="acct-feed-purpose" data-purpose={code} aria-pressed={pick.classification === code} disabled={busy} onClick={() => onPick({ ...pick, classification: code })}>
              <span className="acct-feed-purpose-icon" aria-hidden="true"><Icon size={18} strokeWidth={2} /></span>
              <span>{purposeLabel(code, funder)}</span>
            </button>
          );
        })}
      </div>
      {makesRecord(pick.classification) && (
        <div className="acct-feed-party">
          <span className="acct-label" style={{ margin: 0 }}>{partyLabel(pick.classification, line.direction)}</span>
          <PartySelect value={pick.party} onChange={(p) => onPick({ ...pick, party: p })} label={partyLabel(pick.classification, line.direction)} />
          {!pick.party && pick.classification !== "ADVANCE" && <span className="acct-caption">Để trống nếu không có người cụ thể (ví dụ phí ngân hàng).</span>}
        </div>
      )}
      {pattern && (
        <label className="acct-check">
          <input type="checkbox" checked={pick.remember} disabled={busy} onChange={(e) => onPick({ ...pick, remember: e.target.checked })} />
          <span>Lần sau tự nhận khoản giống thế này <span className="acct-caption">(nội dung có chữ “{pattern}”)</span></span>
        </label>
      )}
      <div className="acct-actions">
        <button type="button" className={primaryStyle} disabled={busy || !pick.classification} onClick={onConfirm}>{sending ? "Đang ghi…" : "Xác nhận"}</button>
        {onCancel && <button type="button" className={buttonStyle} disabled={busy} onClick={onCancel}>Thôi</button>}
      </div>
      {error && <p role="alert" className="acct-error" style={{ margin: 0 }}>{error}</p>}
      {override && (
        <div className="acct-feed-party">
          <label htmlFor={`ovr-${line.id}`} className="acct-caption">{override.ask}</label>
          <input id={`ovr-${line.id}`} value={reason} maxLength={300} disabled={busy} onChange={(e) => setReason(e.target.value)} className={inputStyle} />
          <div className="acct-actions">
            <button type="button" className={buttonStyle} disabled={busy || !reason.trim()} onClick={() => onOverride(override.flags(reason.trim()))}>{override.button}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** One movement: when, what the bank says, how much (IN green +, OUT −). */
function LineHead({ line }: { line: FeedLine }) {
  return (
    <div className="acct-feed-line-head">
      <div className="min-w-0" style={{ flex: "1 1 240px" }}>
        <p className="acct-caption" style={{ margin: 0 }}>{dateLabel(line.date)}{line.occurredAt ? ` · ${clock(line.occurredAt)}` : ""}{line.reference ? ` · ${line.reference}` : ""}</p>
        <p className="acct-feed-desc">{line.description || "Ngân hàng không ghi nội dung"}</p>
      </div>
      <p className={`acct-feed-amount acct-num${line.direction === "IN" ? " acct-feed-amount--in" : ""}`}>{signedAmount(line.direction, line.amount)}</p>
    </div>
  );
}

function FeedGroup({ title, count, tone, hint, action, children }: { title: string; count: number; tone: "wait" | "machine" | "done"; hint: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="acct-feed-group" data-tone={tone} aria-label={`${title} (${count})`}>
      <div className="acct-feed-group-head">
        <div className="min-w-0" style={{ flex: "1 1 260px" }}>
          <h3 className="acct-h3">{title} <span className="acct-feed-count">{count}</span></h3>
          <p className="acct-caption" style={{ margin: 0 }}>{hint}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Biến động ACB: the movements of the bank account(s) the person keeps, arriving by themselves. One list, three groups — Chờ xác
 * nhận (pick the purpose once), Máy đã nhận (a rule recognised it: "Xác nhận tất cả"), Đã ghi. Nothing is recorded without a press;
 * each line's record id is made once and reused on retries. Success is shown only after the server answered.
 */
export default function BankFeed() {
  const role = useClientRole();
  const owner = isAccountingOwner(role);
  const funder = useFunder();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ text: string; entryId: string | null; paper: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<string>("");
  const [picks, setPicks] = useState<Record<string, LinePick>>({});
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const [lineError, setLineError] = useState<Record<string, string>>({});
  const [lineCode, setLineCode] = useState<Record<string, string>>({});
  const [allDone, setAllDone] = useState<Record<string, boolean>>({});
  const ids = useRef(new Map<string, LineIds>());
  const busyRef = useRef(false);
  useEffect(() => { busyRef.current = busy !== null; }, [busy]);

  const load = useCallback(async () => {
    try {
      const data = (await (await call("/bank/feed")).json()) as Feed;
      setFeed(data);
      setError("");
    } catch (e) {
      setError(errorWithFix(e));
    }
  }, []);

  useEffect(() => {
    if (!isAccountingRole(role)) return;
    void load();
    // movements arrive by themselves: look again every minute while the page is in front and nothing is being sent
    const timer = setInterval(() => { if (!document.hidden && !busyRef.current) void load(); }, 60_000);
    const reset = () => { setFeed(null); setPicks({}); setNotice(null); ids.current.clear(); };
    window.addEventListener("auth-logout", reset);
    window.addEventListener("auth-account-changed", reset);
    return () => { clearInterval(timer); window.removeEventListener("auth-logout", reset); window.removeEventListener("auth-account-changed", reset); };
  }, [role, load]);

  // B242: with the scrap trade off the server shows no "Máy đã nhận" line (rules by the words in a transfer are off) and no "Mua hàng"
  const scrap = useScrap() === true;
  const pickOf = (line: FeedLine) => picks[line.id] ?? defaultPick(line, scrap);
  const setPick = (line: FeedLine, p: LinePick) => { setPicks((all) => ({ ...all, [line.id]: p })); setLineError((all) => ({ ...all, [line.id]: "" })); };

  async function confirmLine(line: FeedLine, how: "machine" | "pick", extra: Record<string, unknown> = {}) {
    if (busy) return;
    const pick = pickOf(line);
    if (how === "pick") {
      const problem = pickProblem(line, pick);
      if (problem) { setLineError((all) => ({ ...all, [line.id]: problem })); return; }
    }
    const lineIds = idsFor(ids.current, line.id);
    const body = { ...(how === "machine" ? machineBody(lineIds) : confirmBody(line, pick, lineIds)), ...extra };
    setBusy(line.id); setNotice(null); setError(""); setLineError((all) => ({ ...all, [line.id]: "" }));
    try {
      const result = (await (await call(`/bank/${line.id}/confirm`, { method: "POST", body: JSON.stringify(body) })).json()) as ConfirmResult;
      setNotice({ text: confirmedText(line, result, funder), entryId: result.entryId, paper: !!result.entryId && takesPaper(result.classification) });
      setEditing((all) => ({ ...all, [line.id]: false }));
      await load();
    } catch (e) {
      const code = codeOf(e);
      if (code === "ALREADY_RECONCILED") { setError(feedErrorText(code)); await load(); }
      else { setLineError((all) => ({ ...all, [line.id]: feedErrorText(code, (e as Error).message) })); setLineCode((all) => ({ ...all, [line.id]: code ?? "" })); }
    } finally {
      setBusy(null);
    }
  }

  /** "Xác nhận tất cả": one press per line, one after another, each with its own kept id. */
  async function confirmAll(lines: FeedLine[]) {
    if (busy || !lines.length) return;
    setBusy("all"); setNotice(null); setError("");
    let ok = 0;
    const problems: string[] = [];
    try {
      for (const [i, line] of lines.entries()) {
        setProgress(`Đang xác nhận ${i + 1}/${lines.length}…`);
        try {
          await call(`/bank/${line.id}/confirm`, { method: "POST", body: JSON.stringify(machineBody(idsFor(ids.current, line.id))) });
          ok++;
        } catch (e) {
          problems.push(feedErrorText(codeOf(e), (e as Error).message));
          if (codeOf(e) === "KEEPER_ONLY") break;
        }
      }
      setNotice({ text: allConfirmedText(ok, lines.length, problems), entryId: null, paper: false });
      await load();
    } finally {
      setBusy(null); setProgress("");
    }
  }

  if (role === null) return <AccountingChecking />;
  if (!isAccountingRole(role)) return <AccountingForbidden role={role} sentence="Chỉ kế toán và chủ công ty được xem biến động tài khoản." />;

  const blocks = feed ? groupFeed(feed) : [];
  return (
    <div className="flex flex-col gap-5">
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › Biến động ACB</p>
          <h1 className="acct-title">Biến động ACB</h1>
          <p className="acct-lead">Tiền ra vào tài khoản tự về từ ngân hàng. Bạn chỉ cần cho biết đây là khoản gì rồi bấm Xác nhận; hóa đơn gắn sau cũng được. Máy không tự ghi sổ khi chưa có người bấm.</p>
        </div>
        <div className="acct-actions">
          {feed && feed.accounts.length > 0 && (
            <span className="acct-chips" aria-label="Tóm tắt">
              <Chip tone={feed.counts.waiting ? "warn" : "mute"}>Chờ xác nhận {feed.counts.waiting}</Chip>
              {scrap && <Chip tone={feed.counts.machine ? "info" : "mute"}>Máy đã nhận {feed.counts.machine}</Chip>}
              {feed.counts.missingPaper > 0 && <Chip tone="warn">Thiếu hóa đơn {feed.counts.missingPaper}</Chip>}
            </span>
          )}
          <button type="button" className={`${buttonStyle} acct-btn--sm`} disabled={busy !== null} onClick={() => void load()} aria-label="Tải lại biến động"><RefreshCw size={14} aria-hidden="true" /> Tải lại</button>
        </div>
      </header>

      {error && <p role="alert" className="acct-alert">{error}</p>}
      {progress && <p role="status" className="acct-info">{progress}</p>}
      {notice && (
        <div role="status" className="acct-notice acct-feed-notice">
          <span>{notice.text}</span>
          {notice.paper && notice.entryId && (
            <>
              <span className="acct-caption">Có hóa đơn thì gắn luôn (không bắt buộc):</span>
              <PaperButton entryId={notice.entryId} onDone={(text) => { setNotice({ text, entryId: null, paper: false }); void load(); }} />
            </>
          )}
        </div>
      )}

      {!feed && !error && <StateBlock kind="loading" title="Đang tải biến động…" lines={4} />}
      {feed && feed.accounts.length === 0 && (
        <StateBlock
          kind="empty"
          title={owner ? "Chưa có tài khoản ngân hàng nào tính vào sổ công ty" : "Bạn chưa được giao giữ tài khoản ngân hàng nào"}
          message={owner
            ? "Khai báo tài khoản ngân hàng với cách tính vào sổ là Công ty, giao người giữ và nối tự động ở Thiết lập."
            : "Khi chủ công ty giao cho bạn giữ tài khoản ACB của công ty, giao dịch của tài khoản đó sẽ tự hiện ở đây. Tiền mặt vẫn ghi ở Thu chi."}
          actionLabel={owner ? "Mở Thiết lập" : undefined}
          actionHref={owner ? "/accounting/accounts" : undefined}
        />
      )}

      {blocks.map(({ account, waiting, machine, done }) => {
        const conn = connectionText(account);
        const ready = bulkReady(machine);
        const shownDone = allDone[account.id] ? done : done.slice(0, DONE_SHOWN);
        return (
          <section key={account.id} className="acct-card acct-feed-account" aria-labelledby={`feed-${account.id}`}>
            <header className="acct-feed-head">
              <span className="acct-feed-bank" aria-hidden="true"><Landmark size={20} /></span>
              <div className="min-w-0" style={{ flex: "1 1 260px" }}>
                <h2 id={`feed-${account.id}`} className="acct-h2">{account.name}</h2>
                <p className="acct-caption" style={{ margin: 0 }}>
                  {[account.bankName, account.accountLast4 ? `···${account.accountLast4}` : null].filter(Boolean).join(" ")}
                  {" · "}Người giữ: {account.keeperName ?? "chưa giao"}
                </p>
              </div>
              <span className="acct-feed-conn" data-tone={conn.tone}>{conn.text}</span>
              {!conn.automatic && owner && <Link href="/accounting/accounts" className="acct-link">Thiết lập nối tự động</Link>}
            </header>
            {!conn.automatic && !owner && <p className="acct-warn" style={{ margin: 0 }}>Tài khoản này chưa nhận giao dịch tự động. Báo chủ công ty nối tự động ở Thiết lập; khoản nào đã có ở đây vẫn xác nhận được.</p>}

            <FeedGroup title="Chờ xác nhận" count={waiting.length} tone="wait" hint={scrap ? "Máy chưa biết đây là khoản gì. Chọn một lần; để dấu “Lần sau tự nhận” thì lần sau máy tự nhận." : "Chọn đây là khoản gì rồi bấm Xác nhận."}>
              {waiting.length === 0 ? <p className="acct-caption acct-feed-empty">Không có giao dịch nào chờ.</p> : (
                <ul className="acct-feed-lines">
                  {waiting.map((line) => (
                    <li key={line.id} className="acct-feed-line">
                      <LineHead line={line} />
                      <PurposePicker line={line} pick={pickOf(line)} funder={funder} busy={busy !== null} sending={busy === line.id} error={lineError[line.id]} errorCode={lineCode[line.id]} onOverride={(flags) => void confirmLine(line, "pick", flags)} onPick={(p) => setPick(line, p)} onConfirm={() => void confirmLine(line, "pick")} />
                    </li>
                  ))}
                </ul>
              )}
            </FeedGroup>

            {scrap && <FeedGroup
              title="Máy đã nhận"
              count={machine.length}
              tone="machine"
              hint="Máy nhận theo cách đã nhớ. Xem lại rồi xác nhận; dòng nào máy nhận sai thì bấm Đổi."
              action={machine.length > 0 ? (
                <button type="button" className={primaryStyle} disabled={busy !== null || ready.length === 0} onClick={() => void confirmAll(ready)}>
                  Xác nhận tất cả ({ready.length})
                </button>
              ) : undefined}
            >
              {machine.length === 0 ? <p className="acct-caption acct-feed-empty">Không có giao dịch nào máy đã nhận đang chờ.</p> : (
                <ul className="acct-feed-lines">
                  {machine.map((line) => (
                    <li key={line.id} className="acct-feed-line">
                      <LineHead line={line} />
                      {editing[line.id] ? (
                        <PurposePicker line={line} pick={pickOf(line)} funder={funder} busy={busy !== null} sending={busy === line.id} error={lineError[line.id]} errorCode={lineCode[line.id]} onOverride={(flags) => void confirmLine(line, "pick", flags)} onPick={(p) => setPick(line, p)} onConfirm={() => void confirmLine(line, "pick")} onCancel={() => setEditing((all) => ({ ...all, [line.id]: false }))} />
                      ) : (
                        <div className="acct-feed-machine">
                          <p style={{ margin: 0 }}><Sparkles size={15} aria-hidden="true" /> Máy nhận là <strong>{machineText(line, funder)}</strong></p>
                          {!ready.includes(line) && <p className="acct-warn-text acct-caption" style={{ margin: 0 }}>Cần chọn người nhận tiền ứng: bấm Đổi.</p>}
                          <div className="acct-actions">
                            <button type="button" className={`${primaryStyle} acct-btn--sm`} disabled={busy !== null || !ready.includes(line)} onClick={() => void confirmLine(line, "machine")}>{busy === line.id ? "Đang ghi…" : "Xác nhận"}</button>
                            <button type="button" className={`${buttonStyle} acct-btn--sm`} disabled={busy !== null} onClick={() => setEditing((all) => ({ ...all, [line.id]: true }))}>Đổi</button>
                          </div>
                          {lineError[line.id] && <p role="alert" className="acct-error" style={{ margin: 0 }}>{lineError[line.id]}</p>}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </FeedGroup>}

            <FeedGroup title="Đã ghi" count={done.length} tone="done" hint="Đã có hồ sơ hoặc đã ghi nhận (31 ngày gần nhất). Hóa đơn gắn lúc nào cũng được.">
              {done.length === 0 ? <p className="acct-caption acct-feed-empty">Chưa có giao dịch nào đã ghi trong 31 ngày qua.</p> : (
                <>
                  <ul className="acct-feed-lines acct-feed-lines--done">
                    {shownDone.map((line) => (
                      <li key={line.id} className="acct-feed-line">
                        <LineHead line={line} />
                        <div className="acct-feed-done">
                          <span>{doneText(line, funder)}</span>
                          {line.missingPaper && <Chip tone="warn">Thiếu hóa đơn</Chip>}
                          {line.missingPaper && line.entryId && <PaperButton entryId={line.entryId} onDone={(text) => { setNotice({ text, entryId: null, paper: false }); void load(); }} />}
                        </div>
                      </li>
                    ))}
                  </ul>
                  {done.length > DONE_SHOWN && (
                    <button type="button" className="acct-link" onClick={() => setAllDone((all) => ({ ...all, [account.id]: !all[account.id] }))}>
                      {allDone[account.id] ? "Thu gọn" : `Xem thêm ${done.length - DONE_SHOWN} giao dịch đã ghi`}
                    </button>
                  )}
                </>
              )}
            </FeedGroup>
          </section>
        );
      })}
    </div>
  );
}
