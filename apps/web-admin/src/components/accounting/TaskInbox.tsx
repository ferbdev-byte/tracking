"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Banknote, CalendarClock, ClipboardCheck, FilePen, FileText, HandCoins, Landmark, RefreshCw, Undo2, type LucideIcon } from "lucide-react";
import { buttonStyle, dateLabel, kinds, money, statuses } from "./types";
import { payrollHref } from "./worklistLogic";
import GuidePanel from "../guide/GuidePanel";
import { explainError } from "../guide/errorCatalog";
import { StateBlock } from "../calm/StateBlock";
import { Chip } from "../calm/Chip";

/**
 * "Cần xử lý hôm nay" — Phase 1, READ-ONLY. It only lists work that already exists in the current
 * workflow (GET /accounting/tasks) and opens the existing screens; it never writes, approves or
 * records money itself. Who may approve is decided by the server (D-02 will change that rule).
 */
interface TaskItem {
  id: string;
  kind?: string;
  title: string;
  party?: string;
  amount: string;
  remaining?: string;
  advanceBalance?: string;
  dueDate?: string | null;
  overdue?: boolean;
  status?: string;
  creatorName?: string | null;
  requesterName?: string;
  reason?: string;
  reference?: string;
  date?: string | null;
  direction?: string;
  waitingFor?: string;
  updatedAt?: string | null;
  createdAt?: string;
  action: { label: string; target: { type: string; id: string; periodId?: string | null } };
}
interface TaskGroup {
  id: string;
  title: string;
  hint: string;
  owner?: string;
  total: number;
  items: TaskItem[];
}
interface TaskResponse {
  generatedAt: string;
  groups: TaskGroup[];
  total: number;
}

/** Visual accent per task group (colour family + icon) so each kind of work is recognisable at a glance. Purely presentational. */
const GROUP_ACCENT: Record<string, [string, LucideIcon]> = {
  REVIEW: ["blue", ClipboardCheck],
  ENTRY_ADJUSTMENT: ["violet", FilePen],
  PAYROLL_ADJUSTMENT_REVIEW: ["violet", FilePen],
  PAYROLL_ADJUSTMENT_WAITING: ["violet", FilePen],
  RETURNED: ["red", Undo2],
  PAYMENT: ["green", Banknote],
  DEBT_DUE: ["amber", CalendarClock],
  SETTLEMENT: ["teal", HandCoins],
  BANK_UNMATCHED: ["orange", Landmark],
  DRAFT: ["slate", FileText],
};
function GroupIcon({ id }: { id: string }) {
  const Icon = GROUP_ACCENT[id]?.[1] ?? FileText;
  return <span className="acct-task-icon" aria-hidden="true"><Icon size={18} strokeWidth={2} /></span>;
}

/** Groups that map to an existing list filter, so "Xem tất cả" can reuse the current list. */
export const SEE_ALL_FILTER: Record<string, string> = {
  REVIEW: "REVIEW",
  PAYMENT: "PAYMENT",
  SETTLEMENT: "SETTLEMENT",
  DEBT_DUE: "OVERDUE",
  RETURNED: "DRAFT",
  DRAFT: "DRAFT",
};

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
/** Short, honest "updated" text from a timestamp the API already returned (no guessing). */
const since = (iso?: string | null) => {
  if (!iso) return null;
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "vừa cập nhật";
  if (minutes < 60) return `cập nhật ${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `cập nhật ${hours} giờ trước`;
  return `cập nhật ${Math.round(hours / 24)} ngày trước`;
};

export default function TaskInbox({
  request,
  onOpenEntry,
  onSeeAll,
}: {
  request: (path: string, options?: RequestInit) => Promise<Response>;
  onOpenEntry: (id: string) => void;
  onSeeAll: (filter: string) => void;
}) {
  const router = useRouter();
  const [data, setData] = useState<TaskResponse | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error" | "unauthorized">("loading");
  const [errorText, setErrorText] = useState("");
  const sequence = useRef(0);

  const load = useCallback(async () => {
    const mine = ++sequence.current;
    setState((s) => (s === "ready" ? s : "loading"));
    try {
      const body = (await (await request("/tasks")).json()) as TaskResponse;
      if (mine !== sequence.current) return;
      setData(body);
      setState("ready");
    } catch (error) {
      if (mine !== sequence.current) return;
      const explained = explainError(error);
      setErrorText(explained.message);
      setState(explained.kind === "unauthorized" || explained.kind === "session" ? "unauthorized" : "error");
    }
  }, [request]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = (item: TaskItem) => {
    const t = item.action.target;
    if (t.type === "ENTRY") onOpenEntry(t.id);
    else if (t.type === "BANK") router.push("/accounting/bank");
  };

  return (
    <section aria-labelledby="task-inbox-title" className="acct-card">
      <GuidePanel topicId="finance-home" autoOpen />
      <div className="acct-card-head" style={{ alignItems: "center" }}>
        <h2 id="task-inbox-title" className="acct-h2" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          Cần xử lý hôm nay
          {state === "ready" && data ? <Chip tone={data.total > 0 ? "warn" : "mute"}>{data.total}</Chip> : null}
        </h2>
        <button type="button" onClick={() => void load()} className={`${buttonStyle} acct-btn--sm`} aria-label="Tải lại danh sách việc">
          <RefreshCw size={14} aria-hidden="true" />
          Tải lại
        </button>
      </div>
      <p className="acct-caption" style={{ marginBottom: 12 }}>
        Danh sách việc đang chờ bạn. Duyệt chỉ cho phép chi/thu; ghi nhận là xác nhận tiền đã chi/thu ngoài hệ thống. Hệ thống không chuyển tiền.
      </p>

      {state === "loading" && <StateBlock kind="loading" title="Đang tải danh sách việc…" lines={3} />}
      {state === "error" && (
        <p role="alert" className="acct-alert">
          Không tải được danh sách việc{errorText ? `: ${errorText.replace(/[.\s]+$/, "")}` : ""}. Các chức năng khác vẫn dùng được. Bấm “Tải lại” để thử lần nữa.
        </p>
      )}
      {state === "unauthorized" && (
        <p role="alert" className="acct-warn">
          Bạn không có quyền xem danh sách việc tài chính, hoặc phiên đăng nhập đã hết hiệu lực. Nếu quyền của bạn vừa thay đổi, hãy đăng xuất rồi đăng nhập lại.
        </p>
      )}
      {state === "ready" && data && data.groups.length === 0 && (
        <StateBlock kind="empty" title="Không có việc cần xử lý." message={`Kiểm tra lúc ${time(data.generatedAt)}.`} />
      )}

      {state === "ready" && data && data.groups.length > 0 && (
        <div className="flex flex-col gap-3">
          {data.groups.map((group) => (
            <section key={group.id} className="acct-card acct-card--flat acct-task" data-accent={GROUP_ACCENT[group.id]?.[0] ?? "slate"} aria-labelledby={`task-group-${group.id}`}>
              <div className="acct-grph">
                <GroupIcon id={group.id} />
                <h3 id={`task-group-${group.id}`} className="acct-h3">{group.title}</h3>
                <span className="acct-task-count" aria-label={`${group.total} việc`}>{group.total}</span>
                {group.owner && <span className="acct-caption">Bước tiếp theo do: <strong className="acct-strong">{group.owner}</strong></span>}
                {group.total > group.items.length && SEE_ALL_FILTER[group.id] && (
                  <button
                    type="button"
                    className="acct-link"
                    style={{ fontSize: 12, marginLeft: "auto" }}
                    onClick={() => onSeeAll(SEE_ALL_FILTER[group.id])}
                  >
                    Xem tất cả ({group.total})
                  </button>
                )}
                <p className="acct-caption" style={{ flexBasis: "100%", margin: 0 }}>{group.hint}</p>
              </div>
              <ul className="acct-rows">
                {group.items.map((item) => {
                  const clickable = item.action.target.type === "ENTRY" || item.action.target.type === "BANK";
                  return (
                    <li key={`${group.id}:${item.id}`} className="flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="acct-strong truncate" style={{ margin: 0 }}>{item.title}</p>
                        <p className="acct-caption flex flex-wrap gap-x-3 gap-y-1" style={{ marginTop: 2 }}>
                          {item.kind && <span>{kinds[item.kind] ?? item.kind}</span>}
                          {item.party && <span>{item.party}</span>}
                          <span className="acct-num acct-strong" style={{ fontSize: 12 }}>
                            {item.remaining && item.kind !== "ADVANCE" && item.status === "APPROVED"
                              ? `Còn ${money(item.remaining)}`
                              : item.advanceBalance && item.kind === "ADVANCE" && item.status === "APPROVED"
                                ? `Còn giải trình ${money(item.advanceBalance)}`
                                : money(item.amount)}
                          </span>
                          {item.dueDate && (
                            <span className={item.overdue ? "acct-danger-text font-semibold" : undefined}>
                              {item.overdue ? "Quá hạn " : "Hạn "}
                              {dateLabel(item.dueDate)}
                            </span>
                          )}
                          {item.creatorName && <span>Người lập: {item.creatorName}</span>}
                          {item.requesterName && <span>Người yêu cầu: {item.requesterName}</span>}
                          {item.reference && <span>Mã: {item.reference}</span>}
                          {item.date && <span>{dateLabel(item.date)}</span>}
                          {item.status && <span>{statuses[item.status] ?? item.status}</span>}
                          {item.waitingFor && <span>Đang chờ {item.waitingFor}</span>}
                          {since(item.updatedAt ?? item.createdAt) && <span>{since(item.updatedAt ?? item.createdAt)}</span>}
                        </p>
                        {item.reason && <p className="acct-caption line-clamp-2" style={{ marginTop: 4 }}>Lý do: {item.reason}</p>}
                      </div>
                      {item.action.target.type === "PAYROLL_ADJUSTMENT" && (
                        <Link href={payrollHref(item.action.target)} className={`${buttonStyle} acct-btn--sm acct-btn--primary`}>
                          {item.action.label}
                        </Link>
                      )}
                      {clickable && (
                        <button type="button" className={`${buttonStyle} acct-btn--sm acct-btn--primary`} onClick={() => open(item)}>
                          {item.action.label}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
