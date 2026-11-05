"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import HistoryTrail from "./HistoryTrail";
import ReceiptScan from "./ReceiptScan";
import VisualGuide from "../guide/VisualGuide";
import MyWork from "./MyWork";
import { CatalogAccount, accountChoice, accountLabel, accountBlocker, defaultAccountId, withAccount } from "./paymentAccount";
import FourStatusBar from "./FourStatusBar";
import EntryWizard from "./EntryWizard";
import { Draft, toRequestBody, loadLocalDraft, clearLocalDraft, purgeLocalDrafts, isBlank, NO_PARTY_LABEL, digitsOnly, groupDigits, signedDigits, groupSigned } from "./entryForm";
import GuidePanel from "../guide/GuidePanel";
import { errorWithFix } from "../guide/errorCatalog";
import { nextStep } from "./nextStep";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { Drawer } from "../calm/Drawer";
import { StateBlock } from "../calm/StateBlock";
import { Chip } from "../calm/Chip";
import {
  AccountingSubTabs,
  AccountingForbidden,
  AccountingChecking,
  useWorklistCount,
  takeRequestedModule,
} from "./AccountingShell";
import { ArrowLeft, Check, FileText, Plus, RefreshCw, ShieldCheck, ArrowDownLeft, ArrowUpRight, HandCoins, Receipt, Wallet } from "lucide-react";
import {
  Entry,
  Detail,
  Summary,
  Source,
  Module,
  modules,
  kinds,
  statuses,
  filters,
  money,
  today,
  dateLabel,
  paymentLabel,
  balance,
  inputStyle,
  buttonStyle,
  primaryStyle,
  dangerStyle,
  isIncoming,
} from "./types";
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const blank = (kind: string): Draft => ({
  id: crypto.randomUUID(),
  kind,
  title: "",
  party: "",
  partyId: "",
  noParty: false,
  category: "",
  workplace: "",
  amount: "",
  date: today(),
  dueDate: "",
  note: "",
  missingDocumentReason: "",
  payrollSlipId: "",
});
type Action = {
  path: string;
  title: string;
  help: string;
  payload: Record<string, string | number>;
  type:
    | "transition"
    | "payment"
    | "settlement"
    | "reconcile"
    | "adjustment"
    | "decision";
};
// Server text says WHAT happened; the catalog appends HOW to fix it (unknown messages stay unchanged).
const errorText = (e: unknown) => errorWithFix(e);
/** Sáu tab của drawer hồ sơ (KT-HS): giữ key cũ (INFO/DOCUMENTS/MONEY/ADJUSTMENTS/HISTORY) + ACTIONS thay cột phải "Thao tác tiếp theo". */
const DETAIL_TABS = ["INFO", "DOCUMENTS", "MONEY", "ADJUSTMENTS", "HISTORY", "ACTIONS"] as const;
export default function AccountingWorkspace() {
  const [allowed, setAllowed] = useState<boolean | null>(null),
    [actor, setActor] = useState(""),
    [role, setRole] = useState<string | null>(null);
  const [module, setModule] = useState<Module>("overview"),
    [month, setMonth] = useState(today().slice(0, 7)),
    [filter, setFilter] = useState<keyof typeof filters>("ALL"),
    [page, setPage] = useState(0);
  const [searchInput, setSearchInput] = useState(""),
    [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);
  const [rows, setRows] = useState<Entry[]>([]),
    [summary, setSummary] = useState<Summary | null>(null),
    [sources, setSources] = useState<Source[]>([]),
    [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null),
    [detailTab, setDetailTab] = useState("INFO"),
    [mode, setMode] = useState<"closed" | "detail" | "form" | "action">(
      "closed",
    );
  const [draft, setDraft] = useState<Draft | null>(null),
    [editing, setEditing] = useState(false),
    [formStep, setFormStep] = useState(0),
    [restorable, setRestorable] = useState<{ at: number; draft: Draft } | null>(null);
  const [action, setAction] = useState<Action | null>(null),
    [cashbookBalance, setCashbookBalance] = useState<string | null>(null),
    // P0 / B2: the company bank accounts a bank payment or refund can go through (null = not loaded yet)
    [bankAccounts, setBankAccounts] = useState<CatalogAccount[] | null>(null),
    [checked, setChecked] = useState(false),
    [checkedMoney, setCheckedMoney] = useState(false);
  const listSequence = useRef(0),
    detailSequence = useRef(0),
    authGeneration = useRef(0);
  const [historyOffset, setHistoryOffset] = useState(200);
  const currentModule = modules.find((m) => m.id === module)!;
  void formStep;
  const worklistCount = useWorklistCount(allowed === true);
  const request = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const token = getToken(),
        generation = authGeneration.current;
      const res = await authFetch(`${API}/api/v1/accounting${path}`, {
        ...options,
        signal: options.signal || AbortSignal.timeout(20000),
      });
      if (token !== getToken() || generation !== authGeneration.current)
        throw Error("Phiên hoặc tài khoản đã thay đổi.");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw Object.assign(
          Error(body.error || "Chưa xử lý được. Tải lại để kiểm tra."),
          { code: body.code, existing: body.existing, similar: body.similar },
        );
      }
      return res;
    },
    [],
  );
  useEffect(() => {
    let active = true;
    const reset = () => {
      purgeLocalDrafts();
      authGeneration.current++;
      listSequence.current++;
      detailSequence.current++;
      setAllowed(false);
      setRows([]);
      setSummary(null);
      setDetail(null);
      setMode("closed");
      setSources([]);
    };
    const user = getUserInfo();
    setRole(user?.role ?? null);
    if (!user || !["ACCOUNTANT", "SUPER_ADMIN"].includes(user.role))
      setAllowed(false);
    else
      void request("/context")
        .then((r) => r.json())
        .then((data) => {
          if (active) {
            setActor(data.id);
            setAllowed(true);
          }
        })
        .catch((e) => {
          if (active) {
            setAllowed(false);
            setError(errorText(e));
          }
        });
    window.addEventListener("auth-logout", reset);
    window.addEventListener("auth-account-changed", reset);
    return () => {
      active = false;
      authGeneration.current++;
      listSequence.current++;
      detailSequence.current++;
      window.removeEventListener("auth-logout", reset);
      window.removeEventListener("auth-account-changed", reset);
    };
  }, [request]);
  // "Hồ sơ" bấm từ màn Kế toán khác: /accounting không có query (AC-001) nên module được chuyển qua bộ nhớ module-level.
  useEffect(() => {
    const requested = takeRequestedModule();
    if (requested && requested !== "overview") setModule(requested);
  }, []);
  const load = useCallback(async () => {
    if (!allowed) return;
    const seq = ++listSequence.current;
    setLoading(true);
    setError("");
    try {
      const [list, total, salary] = await Promise.all([
        request(
          `/entries?month=${month}&module=${module}&filter=${filter}&page=${page}&search=${encodeURIComponent(search)}`,
        ).then((r) => r.json()),
        request(`/summary?month=${month}`).then((r) => r.json()),
        module === "payroll"
          ? request(`/payroll-sources?month=${month}`).then((r) => r.json())
          : Promise.resolve({ data: [] }),
      ]);
      if (seq !== listSequence.current) return;
      setRows(list.data);
      setHasMore(list.hasMore);
      setSummary(total);
      setSources(salary.data);
    } catch (e) {
      if (seq === listSequence.current) {
        setRows([]);
        setSummary(null);
        setSources([]);
        setError(errorText(e));
      }
    } finally {
      if (seq === listSequence.current) setLoading(false);
    }
  }, [allowed, month, module, filter, page, search, request]);
  useEffect(() => {
    setRows([]);
    void load();
  }, [load]);
  const closeDialog = () => {
    detailSequence.current++;
    setMode("closed");
    setLoading(false);
    setError("");
  };
  const openDetail = async (id: string, tab = "INFO") => {
    const seq = ++detailSequence.current;
    setLoading(true);
    setError("");
    try {
      const data = await (await request(`/entries/${id}`)).json();
      if (seq === detailSequence.current) {
        setDetail(data);
        setHistoryOffset(200);
        setDetailTab(tab);
        setMode("detail");
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      if (seq === detailSequence.current) setLoading(false);
    }
  };
  const startForm = (
    kind = module === "advances"
      ? "ADVANCE"
      : module === "debts"
        ? "PAYABLE"
        : "EXPENSE",
    source?: Source,
  ) => {
    const value = blank(kind);
    if (source)
      Object.assign(value, {
        title: `Thanh toán ${source.name}`,
        party: source.party,
        amount: source.amount,
        category: "Tiền lương",
        payrollSlipId: source.id,
        date: `${month}-01`,
      });
    setDraft(value);
    setEditing(false);
    setFormStep(0);
    setMode("form");
    setError("");
    // A new record that was being typed when the window closed can be taken back, never forced on the user.
    const saved = source ? null : loadLocalDraft(actor);
    setRestorable(saved && !isBlank(saved.draft) ? saved : null);
  };
  const startEdit = () => {
    if (!detail) return;
    const e = detail.entry;
    setDraft({
      id: e.id,
      kind: e.kind,
      title: e.title,
      party: e.party === NO_PARTY_LABEL ? "" : e.party,
      partyId: (e as { partyId?: string | null }).partyId || "",
      noParty: e.party === NO_PARTY_LABEL,
      category: e.category,
      workplace: e.workplace,
      amount: e.amount,
      date: e.date,
      dueDate: e.dueDate || "",
      note: e.note,
      missingDocumentReason: e.missingDocumentReason,
      payrollSlipId: "",
    });
    setEditing(true);
    setFormStep(0);
    setMode("form");
    setError("");
  };
  const startAction = (
    type: Action["type"],
    path: string,
    title: string,
    help: string,
    payload: Record<string, string | number> = {},
  ) => {
    if (!detail) return;
    setAction({
      type,
      path,
      title,
      help,
      payload: {
        id: crypto.randomUUID(),
        version: detail.entry.version,
        date: today(),
        amount: detail.entry.remaining,
        method: "BANK",
        reference: "",
        note: "",
        bankBalanceAfter: "",
        ...payload,
      },
    });
    // Số dư sổ quỹ ACB hiện tại: dùng để so ngay với số dư trong tin nhắn biến động trước khi ghi.
    setCashbookBalance(null);
    setBankAccounts(null);
    if (type === "payment" || type === "settlement") {
      request("/cashbook/balance")
        .then((res) => res.json())
        .then((data) => setCashbookBalance(data.balance ?? null))
        .catch(() => setCashbookBalance(null));
      // Which accounting account the money went through: preselected only when there is exactly one.
      request("/accounts")
        .then((res) => res.json())
        .then((data) => {
          const list: CatalogAccount[] = Array.isArray(data.data) ? data.data : [];
          setBankAccounts(list);
          const preset = defaultAccountId(accountChoice(list));
          setAction((current) => current && { ...current, payload: { ...current.payload, accountId: preset } });
        })
        .catch(() => setError("Chưa tải được danh sách tài khoản ngân hàng. Đóng và mở lại để thử lại; tiền mặt vẫn ghi được."));
    }
    setChecked(false);
    setCheckedMoney(false);
    setMode("action");
    setError("");
  };
  async function saveDraft() {
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      const body = toRequestBody(draft, editing ? detail!.entry.version : undefined);
      const res = await request(editing ? `/entries/${draft.id}` : "/entries", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      const result = await res.json();
      setNotice(
        "Đã lưu bản nháp. Kiểm tra thông tin và chứng từ rồi gửi người khác duyệt.",
      );
      clearLocalDraft(actor, draft.id);
      await load();
      await openDetail(editing ? draft.id : result.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  /** Money actually moves (a payment, or an advance refund): only these carry a method and, for a bank transfer, an account. */
  const movesMoney = (a: Action) => a.type === "payment" || (a.type === "settlement" && a.payload.kind === "CASH_RETURN");
  const accountProblem = (a: Action) => (movesMoney(a) ? accountBlocker(String(a.payload.method), String(a.payload.accountId ?? ""), accountChoice(bankAccounts)) : null);
  async function executeAction() {
    if (!action || !detail || !checked || !checkedMoney || accountProblem(action)) return;
    setBusy(true);
    setError("");
    try {
      await request(`/entries/${detail.entry.id}/${action.path}`, {
        method: "POST",
        body: JSON.stringify(movesMoney(action) ? withAccount(action.payload, accountChoice(bankAccounts)) : action.payload),
      });
      setNotice(
        "Đã ghi nhận thao tác và lịch sử. Hệ thống không chuyển tiền ngân hàng.",
      );
      await load();
      await openDetail(
        detail.entry.id,
        ["payment", "settlement"].includes(action.type)
          ? "MONEY"
          : action.type === "decision" || action.type === "adjustment"
            ? "ADJUSTMENTS"
            : "INFO",
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file?: File) {
    if (!file || !detail) return;
    if (file.size > 2097152) {
      setError("Chứng từ tối đa 2 MB.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("version", String(detail.entry.version));
      await request(`/entries/${detail.entry.id}/documents`, {
        method: "POST",
        body,
      });
      await load();
      await openDetail(detail.entry.id, "DOCUMENTS");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function download(doc: { id: string; name: string }) {
    setBusy(true);
    setError("");
    try {
      const res = await request(`/documents/${doc.id}`),
        url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function loadMoreHistory() {
    if (!detail) return;
    setBusy(true);
    setError("");
    try {
      const data = await (
        await request(
          `/entries/${detail.entry.id}/history?offset=${historyOffset}`,
        )
      ).json();
      setDetail((previous) =>
        previous && previous.entry.id === detail.entry.id
          ? {
              ...previous,
              history: [
                ...previous.history,
                ...data.data.filter(
                  (item: Detail["history"][number]) =>
                    !previous.history.some((old) => old.id === item.id),
                ),
              ],
              historyHasMore: data.hasMore,
            }
          : previous,
      );
      setHistoryOffset(data.nextOffset);
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  const switchModule = (value: Module) => {
    setModule(value);
    setFilter("ALL");
    setPage(0);
    setSearchInput("");
    setNotice("");
  };
  const cashTotal = (dir: string) =>
    summary?.cash
      .filter((row) => row.direction === dir)
      .reduce((sum, row) => sum + BigInt(row.amount), BigInt(0)) || BigInt(0);
  const section = module === "overview" ? "overview" : "entries";
  const shell = (children: React.ReactNode) => (
    <div role="region" aria-label="Không gian Kế toán" className="acct" data-accounting-section={section}>
      <AccountingSubTabs
        active={section}
        count={worklistCount}
        onSelect={(target) => {
          if (busy) return;
          if (target === "overview") switchModule("overview");
          else if (module === "overview") switchModule("cash");
        }}
      />
      <div className="acct-page">
        <div className="acct-guide-row"><VisualGuide area="accounting" section={section} /></div>
        {children}
      </div>
    </div>
  );
  if (allowed === null) return shell(<AccountingChecking />);
  if (!allowed) return shell(<AccountingForbidden role={role} error={error} />);
  const e = detail?.entry,
    isMaker = e?.createdBy === actor,
    editable = e && isMaker && ["DRAFT", "REJECTED"].includes(e.status);
  const filterCount = (key: string): number | null =>
    !summary
      ? null
      : key === "REVIEW"
        ? summary.open.review + summary.open.adjustments
        : key === "PAYMENT"
          ? summary.open.payment
          : key === "OVERDUE"
            ? summary.open.overdue
            : null;
  const visibleFilters = (
    Object.keys(filters) as (keyof typeof filters)[]
  ).filter(
    (key) =>
      (key !== "SETTLEMENT" ||
        module === "overview" ||
        module === "advances") &&
      (key !== "OVERDUE" || module === "overview" || module === "debts"),
  );
  // ── Hành động quy trình (AC-152…166): mỗi nút một closure, dùng chung cho tab "Thao tác tiếp theo" và nút ghim chân drawer ──
  const act = e
    ? {
        post: () =>
          startAction(
            "transition",
            "transition",
            "Ghi nhận hồ sơ",
            "Xác nhận đúng đối tượng, số tiền và chứng từ. Hồ sơ thu/chi thông thường được ghi nhận ngay, không cần người khác duyệt. Hệ thống không chuyển tiền.",
            { action: "POST" },
          ),
        submit: () =>
          startAction(
            "transition",
            "transition",
            "Kiểm tra & gửi duyệt",
            "Xác nhận đúng đối tượng, số tiền, hạn thanh toán và chứng từ. Gửi xong sẽ khóa sửa cho đến khi người duyệt trả lại.",
            { action: "SUBMIT" },
          ),
        cancel: () =>
          startAction(
            "transition",
            "transition",
            "Hủy bản nháp",
            "Chỉ hủy hồ sơ chưa duyệt, chưa ghi tiền. Dữ liệu và lịch sử vẫn được giữ.",
            { action: "CANCEL" },
          ),
        approve: () =>
          startAction(
            "transition",
            "transition",
            "Duyệt hồ sơ",
            "Kiểm tra độc lập đối tượng, số tiền, hạn và nội dung chứng từ. Duyệt chưa phải xác nhận chuyển tiền.",
            { action: "APPROVE" },
          ),
        reject: () =>
          startAction(
            "transition",
            "transition",
            "Trả lại bổ sung",
            "Ghi rõ nội dung cần sửa để người lập kiểm tra và gửi lại.",
            { action: "REJECT" },
          ),
        pay: () =>
          startAction(
            "payment",
            "payments",
            isIncoming(e.kind)
              ? "Ghi nhận tiền đã thu"
              : "Ghi nhận tiền đã chi",
            "Chỉ ghi sau khi tiền đã thực sự thu/chi. Có thể nhập một phần; kiểm tra mã giao dịch/số phiếu để tránh ghi trùng.",
          ),
        settle: () =>
          startAction(
            "settlement",
            "settlements",
            "Quyết toán / nhận hoàn ứng",
            "Chi phí từ tiền ứng không được ghi thêm một khoản chi mới. Chọn đúng quyết toán chi phí hoặc nhận hoàn tiền.",
            {
              amount: e.advanceBalance,
              kind: "EXPENSE",
              missingDocumentReason: "",
            },
          ),
        reconcile: () =>
          startAction(
            "reconcile",
            "reconcile",
            "Đối chiếu hồ sơ",
            "So sánh với chứng từ và ghi chú kết quả. Nếu có giao dịch mới, hồ sơ cần đối chiếu lại.",
            { balance: balance(e) },
          ),
        refresh: () =>
          startAction(
            "transition",
            "transition",
            "Đọc lại nguồn lương & gửi duyệt lại",
            "Chỉ dùng khi phiếu nguồn thay đổi và hồ sơ chưa ghi tiền. Số tiền lấy lại từ server, hồ sơ về bản nháp và cần người khác duyệt lại; không sửa phiếu lương nguồn.",
            { action: "REFRESH_PAYROLL" },
          ),
        restore: () =>
          startAction(
            "transition",
            "transition",
            "Khôi phục bản nháp",
            "Khôi phục để kiểm tra và gửi duyệt lại, không tự duyệt hoặc ghi tiền. Nếu là lương, số tiền được đọc lại từ phiếu nguồn.",
            { action: "RESTORE" },
          ),
      }
    : null;
  const payLabel = e
    ? `Ghi nhận ${isIncoming(e.kind) ? "đã thu" : "đã chi"} tiền`
    : "";
  const canPay = !!e && e.status === "APPROVED" && BigInt(e.remaining) > BigInt(0);
  const canSettle = !!e && e.status === "APPROVED" && e.kind === "ADVANCE" && BigInt(e.advanceBalance) > BigInt(0);
  /** Nút chính ghim chân drawer (AC-152): cùng điều kiện với tab "Thao tác tiếp theo". */
  const primary: { label: string; onClick: () => void } | null =
    !e || !act
      ? null
      : editable
        ? e.kind !== "PAYROLL"
          ? { label: "Ghi nhận", onClick: act.post }
          : { label: "Kiểm tra & gửi duyệt", onClick: act.submit }
        : e.status === "SUBMITTED" && !isMaker
          ? { label: "Kiểm tra & duyệt", onClick: act.approve }
          : canPay
            ? { label: payLabel, onClick: act.pay }
            : canSettle
              ? { label: "Quyết toán / hoàn ứng", onClick: act.settle }
              : e.status === "CANCELLED" && isMaker
                ? { label: "Khôi phục bản nháp", onClick: act.restore }
                : null;
  const drawerTitle =
    mode === "form"
      ? editing
        ? "Sửa bản nháp"
        : "Lập hồ sơ nghiệp vụ"
      : mode === "action"
        ? action?.title ?? ""
        : e?.title ?? "Hồ sơ kế toán";
  const drawerEyebrow =
    mode === "form"
      ? "Lập & kiểm tra thông tin"
      : mode === "action"
        ? "Kiểm tra trước khi xác nhận"
        : e
          ? kinds[e.kind]
          : "Hồ sơ kế toán";
  const tabLabel = (key: string) =>
    key === "INFO"
      ? "Thông tin"
      : key === "DOCUMENTS"
        ? `Chứng từ (${detail?.documents.length ?? 0})`
        : key === "MONEY"
          ? "Tiền"
          : key === "ADJUSTMENTS"
            ? `Điều chỉnh (${e?.pendingAdjustments ?? 0})`
            : key === "HISTORY"
              ? "Lịch sử"
              : "Thao tác tiếp theo";
  return shell(
    <>
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › {module === "overview" ? "Việc của tôi" : "Hồ sơ thu chi"}</p>
          <h1 className="acct-title">{module === "overview" ? "Việc của tôi" : `Hồ sơ · ${currentModule.label}`}</h1>
          <p className="acct-lead">{currentModule.description}</p>
        </div>
        <div className="acct-actions" style={{ alignItems: "flex-end" }}>
          <label className="acct-label">
            Kỳ tra cứu
            <input
              type="month"
              min="2000-01"
              max="2099-12"
              value={month}
              disabled={busy}
              onChange={(event) => {
                setMonth(event.target.value);
                setPage(0);
              }}
              className={inputStyle}
              style={{ width: 216, minHeight: 36 }}
            />
          </label>
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy || loading}
            className={buttonStyle}
            aria-label="Tải lại danh sách hồ sơ và số liệu"
          >
            <RefreshCw size={15} aria-hidden="true" />
            Tải lại
          </button>
        </div>
      </header>
      <nav aria-label="Nghiệp vụ kế toán" className="acct-seg">
        {modules.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={busy}
            aria-pressed={module === item.id}
            onClick={() => switchModule(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {error && mode === "closed" && (
        <p role="alert" className="acct-alert">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="acct-notice">
          {notice}
        </p>
      )}
      {module === "overview" ? (
        <>
          <MyWork
            request={request}
            onOpenEntry={(id) => void openDetail(id)}
            onSeeAll={(key) => {
              setFilter(key as keyof typeof filters);
              setPage(0);
            }}
            onWant={(w) => {
              // "Tôi muốn…" opens the same 4-step form with the right kind already chosen (spec 34 §5.1).
              const kind = w === "income" ? "INCOME" : w === "advance" ? "ADVANCE" : w === "purchase-debt" ? "PAYABLE" : "EXPENSE";
              startForm(kind);
              if (w === "purchase-now" || w === "purchase-debt") setDraft((d) => (d ? { ...d, category: "Mua hàng" } : d));
            }}
          />
          <section aria-labelledby="summary-title" className="acct-card">
            <div className="acct-card-head">
              <h2 id="summary-title" className="acct-h2">
                Số liệu tổng hợp · {month.split("-").reverse().join("/")}
              </h2>
              <Link href="/accounting/cofounder" className="acct-link">
                Theo dõi tiền cấp & báo cáo →
              </Link>
              <Link href="/accounting/worklist" className="acct-link">
                Việc với sao kê →
              </Link>
            </div>
            <div className="acct-metrics">
              <Metric
                label="Thu ghi sổ trong kỳ"
                accent="green"
                value={summary ? money(cashTotal("IN")) : "—"}
                note="Tiền mặt + chuyển khoản"
              />
              <Metric
                label="Chi ghi sổ trong kỳ"
                accent="orange"
                value={summary ? money(cashTotal("OUT")) : "—"}
                note="Đảo bút toán trừ vào chiều gốc"
              />
              <Metric
                label="Phải thu đã duyệt · mọi kỳ"
                accent="blue"
                value={summary ? money(summary.open.receivable) : "—"}
              />
              <Metric
                label="Phải trả đã duyệt · mọi kỳ"
                accent="amber"
                value={summary ? money(summary.open.payable) : "—"}
              />
              <Metric
                label="Ứng chưa quyết toán · mọi kỳ"
                accent="violet"
                value={summary ? money(summary.open.advanceBalance) : "—"}
              />
            </div>
            <p className="acct-caption" style={{ marginTop: 10 }}>
              Số ghi sổ sau điều chỉnh; không phải số dư ngân hàng, lợi nhuận
              hoặc báo cáo thuế. Quyết toán chi phí từ tiền ứng không tạo thêm
              một lần chi.
            </p>
          </section>
        </>
      ) : (
        <details className="acct-details acct-card acct-card--tight">
          <summary>Các bước vận hành · {currentModule.label}</summary>
          <ol
            className="acct-steps"
            aria-label="Các bước vận hành"
            style={{ marginTop: 10 }}
          >
            {currentModule.steps.map((step, index) => (
              <li key={step}>
                <Chip tone="info" aria-hidden="true">{index + 1}</Chip>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
      {module === "payroll" && (
        <section className="acct-card">
          <div className="acct-card-head">
            <div style={{ flex: "1 1 320px", minWidth: 0 }}>
              <h2 className="acct-h2">
                Phiếu lương đã phát hành ·{" "}
                {month.split("-").reverse().join("/")}
              </h2>
              <p className="acct-caption" style={{ marginTop: 4 }}>
                Số tiền lấy từ phiếu nguồn. Lập hồ sơ → gửi người khác duyệt →
                chuyển tiền bên ngoài → ghi nhận tại đây.
              </p>
            </div>
            <Link
              href={`/timesheets?month=${month}&tab=payroll`}
              className={buttonStyle}
            >
              Nhập Excel / phát phiếu →
            </Link>
          </div>
          {sources.length ? (
            <ul className="acct-list">
              {sources.map((source) => (
                <li
                  key={source.id}
                  className="flex flex-wrap items-center gap-3"
                >
                  <div className="mr-auto min-w-0">
                    <p className="acct-strong">{source.party}</p>
                    <p className="acct-caption">
                      {source.employeeCode?.toUpperCase()} · {source.name}
                    </p>
                  </div>
                  <p className="acct-strong acct-num">
                    {money(source.amount)}
                  </p>
                  <button
                    type="button"
                    className={source.entryId ? buttonStyle : primaryStyle}
                    disabled={busy}
                    onClick={() =>
                      source.entryId
                        ? void openDetail(source.entryId)
                        : startForm("PAYROLL", source)
                    }
                  >
                    {source.entryId
                      ? "Mở hồ sơ thanh toán"
                      : "Lập hồ sơ thanh toán"}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <StateBlock
              kind="empty"
              title="Chưa có phiếu đã phát hành trong kỳ."
              message="Hãy hoàn tất Công & Lương trước."
            />
          )}
          <p className="acct-caption" style={{ marginTop: 10 }}>
            Hiển thị tối đa 500 phiếu nguồn/kỳ. Phiếu đã gửi về app chưa đồng
            nghĩa với đã trả lương.
          </p>
        </section>
      )}
      <section className="acct-card acct-card--flat" aria-labelledby="entries-title">
        <div className="acct-grph" style={{ alignItems: "center" }}>
          <div className="mr-auto min-w-0">
            <h2 id="entries-title" className="acct-h2">
              {module === "overview"
                ? "Hồ sơ cần tra cứu / xử lý"
                : `Hồ sơ ${currentModule.label.toLowerCase()}`}
            </h2>
            <p className="acct-caption">
              {filter === "ALL"
                ? "Ngày lập hồ sơ trong kỳ đang chọn"
                : "Khoản còn mở từ mọi kỳ, không bỏ sót kỳ trước"}
            </p>
          </div>
          <input
            type="search"
            aria-label="Tìm hồ sơ kế toán"
            placeholder="Tìm người, nội dung, công trình…"
            maxLength={100}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className={inputStyle}
            style={{ width: "min(320px, 100%)" }}
          />
          {module !== "payroll" && (
            <button
              type="button"
              disabled={busy}
              className={primaryStyle}
              onClick={() => startForm()}
              aria-label={`Lập hồ sơ (loại mặc định ${kinds[module === "advances" ? "ADVANCE" : module === "debts" ? "PAYABLE" : "EXPENSE"]})`}
            >
              <Plus size={16} aria-hidden="true" />
              Lập hồ sơ
            </button>
          )}
        </div>
        <div style={{ padding: "12px 16px 0" }}><GuidePanel topicId="entry-list" /></div>
        <div className="acct-seg" style={{ margin: "0 16px 12px" }} role="group" aria-label="Bộ lọc trạng thái hồ sơ">
          {visibleFilters.map((key) => (
            <button
              key={key}
              type="button"
              disabled={busy}
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(0);
              }}
            >
              {filters[key]}
              {filterCount(key) !== null ? ` (${filterCount(key)})` : ""}
            </button>
          ))}
        </div>
        {loading && (
          <div style={{ padding: "0 16px 12px" }}>
            <StateBlock kind="loading" title="Đang tải hồ sơ…" lines={3} />
          </div>
        )}
        {rows.length > 0 && (
          <div className="overflow-x-auto" style={{ borderTop: "1px solid var(--calm-line)" }}>
            <table className="acct-table">
              <thead>
                <tr>
                  {[
                    "Hồ sơ / đối tượng",
                    "Giá trị / đã thu chi",
                    "Trạng thái",
                    "Còn lại / hạn",
                    "",
                  ].map((title, i) => (
                    <th key={i} scope="col">
                      {title || <span className="sr-only">Thao tác</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td style={{ maxWidth: 360 }}>
                      <p className="acct-strong">{row.title}</p>
                      <p className="acct-muted" style={{ marginTop: 2 }}>{row.party}</p>
                      <p className="acct-caption" style={{ marginTop: 4 }}>
                        {kinds[row.kind]} · {dateLabel(row.date)} ·{" "}
                        {row.documents} chứng từ
                      </p>
                    </td>
                    <td className="whitespace-nowrap">
                      <p className="acct-strong acct-num">{money(row.amount)}</p>
                      <p className="acct-caption" style={{ marginTop: 4 }}>
                        Đã thu/chi: {money(row.paid)}
                      </p>
                    </td>
                    <td>
                      <FourStatusBar entry={row} compact />
                    </td>
                    <td className="whitespace-nowrap">
                      <p className="acct-strong acct-num">{money(balance(row))}</p>
                      <p className="acct-caption" style={{ marginTop: 4 }}>
                        {row.kind === "ADVANCE"
                          ? "Ứng đã chi chưa quyết toán"
                          : `Hạn: ${dateLabel(row.dueDate)}`}
                      </p>
                    </td>
                    <td>
                      <button
                        type="button"
                        disabled={busy}
                        className={`${buttonStyle} acct-btn--sm`}
                        onClick={() => void openDetail(row.id)}
                      >
                        Mở hồ sơ →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && !rows.length && (
          <div style={{ padding: "0 16px 12px" }}>
            <StateBlock
              kind="empty"
              title="Chưa có hồ sơ phù hợp"
              message="Chọn nghiệp vụ để lập hồ sơ hoặc đổi kỳ / trạng thái để tra cứu."
              actionLabel={module !== "payroll" ? "Lập hồ sơ" : undefined}
              onAction={module !== "payroll" ? () => startForm() : undefined}
            />
          </div>
        )}
        <div className="acct-table-foot">
          <p style={{ marginRight: "auto" }}>Trang {page + 1} · 50 hồ sơ/trang</p>
          <button
            type="button"
            disabled={!page || busy || loading}
            className={`${buttonStyle} acct-btn--sm`}
            onClick={() => setPage(page - 1)}
          >
            Trước
          </button>
          <button
            type="button"
            disabled={!hasMore || busy || loading}
            className={`${buttonStyle} acct-btn--sm`}
            onClick={() => setPage(page + 1)}
          >
            Sau
          </button>
        </div>
      </section>
      <div className="acct-shield">
        <ShieldCheck size={16} aria-hidden="true" />
        <p style={{ margin: 0 }}>
          Người lập không tự duyệt. Khoản đã ghi tiền được khóa; sai sót phải
          lập yêu cầu điều chỉnh có người khác duyệt. Chuyển tiền vẫn thực hiện
          thủ công bên ngoài hệ thống.
        </p>
      </div>
      <Drawer
        open={mode !== "closed"}
        onClose={() => {
          if (!busy) closeDialog();
        }}
        title={drawerTitle}
        closeLabel="Đóng hồ sơ"
        width={780}
        className="acct-drawer-wide"
        footer={
          mode === "detail" && e ? (
            <>
              {primary && (
                <button type="button" disabled={busy} className={primaryStyle} onClick={primary.onClick}>
                  {primary.label}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                className={buttonStyle}
                onClick={() => setDetailTab("ACTIONS")}
              >
                Thao tác khác
              </button>
              <button
                type="button"
                disabled={busy || loading}
                className={`${buttonStyle} acct-btn--ghost`}
                style={{ marginLeft: "auto" }}
                onClick={() => void openDetail(e.id, detailTab)}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Tải lại hồ sơ
              </button>
            </>
          ) : undefined
        }
      >
        <div className="flex flex-wrap items-center gap-2" style={{ marginBottom: 12 }}>
          {mode !== "detail" && detail && (
            <button
              type="button"
              disabled={busy}
              aria-label="Quay lại hồ sơ"
              onClick={() => setMode("detail")}
              className={`${buttonStyle} acct-btn--sm`}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Quay lại hồ sơ
            </button>
          )}
          <p className="acct-drawer-eyebrow" style={{ margin: 0 }}>{drawerEyebrow}</p>
        </div>
        {error && mode !== "closed" && (
          <p role="alert" className="acct-alert" style={{ marginBottom: 12 }}>
            {error}
          </p>
        )}
        {mode === "form" && draft && (
          <>
            {restorable && !editing && (
              <div role="status" className="acct-warn flex flex-wrap items-center gap-3" style={{ marginBottom: 12 }}>
                <span>Có bản đang nhập dở lúc {new Date(restorable.at).toLocaleString("vi-VN")}: “{restorable.draft.title || "chưa có nội dung"}”.</span>
                <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => { setDraft(restorable.draft); setRestorable(null); }}>Tiếp tục bản đó</button>
                <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => { clearLocalDraft(actor, restorable.draft.id); setRestorable(null); }}>Bỏ bản đó</button>
              </div>
            )}
            <EntryWizard
              key={draft.id}
              draft={draft}
              setDraft={setDraft}
              editing={editing}
              userId={actor}
              busy={busy}
              request={request}
              onSave={() => void saveDraft()}
              onCancel={() => setMode("closed")}
            />
          </>
        )}
        {mode === "detail" && detail && e && act && (
          <>
            <section className="acct-card acct-card--tight" style={{ background: "var(--calm-canvas)" }}>
              <div className="acct-metrics">
                <Metric label="Trạng thái hồ sơ" value={statuses[e.status]} />
                <Metric label="Giá trị hồ sơ" value={money(e.amount)} />
                <Metric label="Đã thu / chi" value={money(e.paid)} />
                <Metric
                  label={
                    e.kind === "ADVANCE"
                      ? "Ứng còn phải quyết toán"
                      : "Còn phải thu / chi"
                  }
                  value={money(balance(e))}
                />
              </div>
              <div style={{ marginTop: 12 }}>
                <FourStatusBar entry={e} />
              </div>
              {(() => {
                const step = nextStep({ ...e, actor });
                return (
                  <p className="acct-info" style={{ marginTop: 12 }}>
                    <strong>Bước tiếp theo{step.who === "YOU" ? " (việc của bạn)" : step.who === "OTHER" ? " (người khác làm)" : ""}:</strong>{" "}
                    {step.text}
                  </p>
                );
              })()}
              <div style={{ marginTop: 12 }}><GuidePanel topicId="entry-detail" /></div>
              <p className="acct-caption">
                Người lập: {e.creatorName} · Phiên bản {e.version}. Duyệt chỉ cho phép chi/thu; ghi nhận là xác nhận tiền đã chi/thu ngoài hệ thống.
              </p>
            </section>
            <div
              role="tablist"
              aria-label="Chi tiết hồ sơ"
              className="acct-tabs"
              style={{ margin: "12px 0" }}
            >
              {DETAIL_TABS.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={`entry-tab-${key}`}
                  aria-selected={detailTab === key}
                  aria-controls={`entry-panel-${key}`}
                  tabIndex={detailTab === key ? 0 : -1}
                  className="acct-tab"
                  onClick={() => setDetailTab(key)}
                >
                  {tabLabel(key)}
                </button>
              ))}
            </div>
            <section
              className="min-w-0"
              role="tabpanel"
              id={`entry-panel-${detailTab}`}
              aria-labelledby={`entry-tab-${detailTab}`}
            >
              {detailTab === "INFO" && (
                <>
                  <dl className="acct-dl acct-card">
                    <Info label="Nội dung" value={e.title} />
                    <Info label="Đối tượng" value={e.party} />
                    <Info label="Nhóm" value={e.category} />
                    <Info
                      label="Kho / công trình"
                      value={e.workplace || "Chưa gắn"}
                    />
                    <Info label="Ngày lập" value={dateLabel(e.date)} />
                    <Info
                      label="Hạn thanh toán"
                      value={dateLabel(e.dueDate)}
                    />
                    <Info label="Ghi chú" value={e.note || "—"} />
                    <Info
                      label="Chứng từ còn thiếu"
                      value={
                        e.missingDocumentReason || "Không khai báo thiếu"
                      }
                    />
                  </dl>
                  <h3 className="acct-h3" style={{ margin: "16px 0 8px" }}>
                    Kiểm tra trước khi gửi / duyệt
                  </h3>
                  <ul className="acct-list" style={{ fontSize: 14 }}>
                    <Checklist ok={!!e.party}>
                      Đúng người / đơn vị, nội dung và số tiền.
                    </Checklist>
                    <Checklist
                      ok={
                        detail.documents.length > 0 ||
                        !!e.missingDocumentReason ||
                        !["EXPENSE", "PAYABLE"].includes(e.kind)
                      }
                    >
                      Có chứng từ hoặc lý do chưa có; người duyệt vẫn phải
                      kiểm tra nội dung.
                    </Checklist>
                    <Checklist
                      ok={
                        !["RECEIVABLE", "PAYABLE"].includes(e.kind) ||
                        !!e.dueDate
                      }
                    >
                      Công nợ có hạn thanh toán.
                    </Checklist>
                    <Checklist ok={e.status === "APPROVED"}>
                      Có người khác duyệt trước khi ghi tiền.
                    </Checklist>
                  </ul>
                  {e.status === "REJECTED" && (
                    <p role="alert" className="acct-alert" style={{ marginTop: 12 }}>
                      Hồ sơ đã được trả lại. Xem lý do tại Lịch sử, sửa bản
                      nháp rồi gửi duyệt lại.
                    </p>
                  )}
                </>
              )}
              {detailTab === "DOCUMENTS" && (
                <>
                  <h3 className="acct-h3">Chứng từ của hồ sơ</h3>
                  <p className="acct-caption" style={{ margin: "6px 0 12px" }}>
                    Tối đa 5 tệp JPG/PNG/PDF, mỗi tệp 2 MB. Tệp chỉ tải qua
                    API có quyền; thêm tệp cũng được ghi lịch sử.
                  </p>
                  <div className="flex flex-col gap-2">
                    {detail.documents.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void download(doc)}
                        className={`${buttonStyle} w-full justify-start`}
                        style={{ whiteSpace: "normal" }}
                        aria-label={`Tải ${doc.name} (mỗi lần tải được ghi lịch sử)`}
                      >
                        <FileText size={17} aria-hidden="true" />
                        <span className="break-all">{doc.name}</span>
                        <span className="ml-auto acct-navy">Tải ↓</span>
                      </button>
                    ))}
                  </div>
                  {!detail.documents.length && (
                    <StateBlock
                      kind="empty"
                      title="Chưa có chứng từ."
                      message="Bổ sung tệp hoặc ghi lý do thiếu trong thông tin hồ sơ."
                      className="my-3"
                    />
                  )}
                  {e.status !== "CANCELLED" && (
                    <Field label="Thêm chứng từ">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,application/pdf"
                        disabled={busy || detail.documents.length >= 5}
                        onChange={(event) =>
                          void upload(event.target.files?.[0])
                        }
                        className={inputStyle}
                        style={{ paddingTop: 8 }}
                      />
                      {detail.documents.length >= 5 && <p className="acct-hint">Đã đủ 5 tệp.</p>}
                    </Field>
                  )}
                </>
              )}
              {detailTab === "MONEY" && (
                <>
                  <div className="acct-card-head">
                    <h3 className="acct-h3">Từng lần thu / chi tiền</h3>
                    {canPay && (
                      <button type="button" disabled={busy} className={`${primaryStyle} acct-btn--sm`} onClick={act.pay}>
                        {payLabel}
                      </button>
                    )}
                    {canSettle && (
                      <button type="button" disabled={busy} className={`${buttonStyle} acct-btn--sm`} onClick={act.settle}>
                        Quyết toán / hoàn ứng
                      </button>
                    )}
                  </div>
                  <p className="acct-caption" style={{ marginBottom: 12 }}>
                    Mỗi dòng là một lần đã thực hiện. Đối chiếu mã giao
                    dịch/số phiếu trước khi thêm; không ghi lại ở Thu & Chi.
                  </p>
                  <div className="flex flex-col gap-2">
                    {detail.movements.map((m) => (
                      <article
                        key={m.id}
                        className="acct-card acct-card--tight"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <strong className={m.kind === "REVERSAL" ? "acct-warn-text" : "acct-strong"}>
                            {m.kind === "REVERSAL"
                              ? "Bút toán điều chỉnh"
                              : m.kind === "ADVANCE_RETURN"
                                ? "Nhận hoàn ứng"
                                : m.direction === "IN"
                                  ? "Đã thu"
                                  : "Đã chi"}{" "}
                            · {money(m.amount)}
                          </strong>
                          <span className="acct-caption">
                            {dateLabel(m.date)}
                          </span>
                        </div>
                        <p className="acct-caption" style={{ marginTop: 4 }}>
                          {m.method === "BANK" ? "Chuyển khoản" : "Tiền mặt"}{" "}
                          · {m.reference} · {m.actorName}
                          <br />
                          {m.note}
                        </p>
                        {m.reversed && (
                          <p className="acct-warn" style={{ marginTop: 8, fontSize: 12 }}>
                            Đã có bút toán đối ứng; giữ dòng gốc để kiểm tra.
                          </p>
                        )}
                        {!m.reversed && m.kind !== "REVERSAL" && (
                          <button
                            type="button"
                            disabled={busy}
                            className="acct-link"
                            style={{ marginTop: 8, fontSize: 12 }}
                            onClick={() =>
                              startAction(
                                "adjustment",
                                "adjustments",
                                "Đề nghị điều chỉnh dòng tiền",
                                "Không sửa/xóa dòng gốc. Người khác phải duyệt; bút toán điều chỉnh không tự chuyển tiền.",
                                {
                                  targetType: "MOVEMENT",
                                  targetId: m.id,
                                  reason: "",
                                },
                              )
                            }
                          >
                            Báo sai sót / đề nghị điều chỉnh →
                          </button>
                        )}
                      </article>
                    ))}
                  </div>
                  {!detail.movements.length && (
                    <StateBlock kind="empty" title="Chưa ghi nhận dòng tiền nào." className="my-3" />
                  )}
                  {e.kind === "ADVANCE" && (
                    <>
                      <div className="acct-metrics" style={{ margin: "16px 0" }}>
                        <Metric label="Đã chi ứng" value={money(e.paid)} />
                        <Metric
                          label="Chi phí đã quyết toán"
                          value={money(e.expensed)}
                        />
                        <Metric
                          label="Tiền đã nhận hoàn"
                          value={money(e.returned)}
                        />
                      </div>
                      <h3 className="acct-h3" style={{ marginBottom: 8 }}>
                        Các khoản quyết toán / hoàn ứng
                      </h3>
                      {detail.settlements.map((s) => (
                        <article
                          key={s.id}
                          className="acct-card acct-card--tight"
                          style={{ marginBottom: 8 }}
                        >
                          <p className="acct-strong">
                            {s.kind === "EXPENSE"
                              ? "Quyết toán chi phí"
                              : "Hoàn tiền"}{" "}
                            · {money(s.amount)}
                          </p>
                          <p className="acct-caption" style={{ marginTop: 4 }}>
                            {dateLabel(s.date)} · {s.note} ·{" "}
                            <Chip tone={s.status === "VOIDED" ? "warn" : "ok"}>
                              {s.status === "VOIDED"
                                ? "Đã điều chỉnh"
                                : "Đã ghi nhận"}
                            </Chip>
                          </p>
                          {s.kind === "EXPENSE" &&
                            s.status === "RECORDED" && (
                              <button
                                type="button"
                                className="acct-link"
                                style={{ marginTop: 8, fontSize: 12 }}
                                onClick={() =>
                                  startAction(
                                    "adjustment",
                                    "adjustments",
                                    "Đề nghị điều chỉnh quyết toán",
                                    "Giữ khoản gốc và lịch sử; chỉ người khác được duyệt.",
                                    {
                                      targetType: "SETTLEMENT",
                                      targetId: s.id,
                                      reason: "",
                                    },
                                  )
                                }
                              >
                                Đề nghị điều chỉnh →
                              </button>
                            )}
                        </article>
                      ))}
                      {!detail.settlements.length && (
                        <StateBlock kind="empty" title="Chưa có khoản quyết toán / hoàn ứng." className="my-3" />
                      )}
                    </>
                  )}
                  <p className="acct-caption" style={{ marginTop: 12 }}>
                    Hiển thị tối đa 200 dòng gần nhất mỗi nhóm; tổng tiền luôn
                    tính từ toàn bộ dòng hợp lệ.
                  </p>
                </>
              )}
              {detailTab === "ADJUSTMENTS" && (
                <>
                  <h3 className="acct-h3" style={{ marginBottom: 12 }}>Yêu cầu điều chỉnh</h3>
                  {detail.adjustments.map((a) => (
                    <article
                      key={a.id}
                      className="acct-card acct-card--tight"
                      style={{ marginBottom: 8 }}
                    >
                      <Chip tone={a.status === "SUBMITTED" ? "warn" : a.status === "APPROVED" ? "ok" : "mute"}>
                        {a.status === "SUBMITTED"
                          ? "Chờ người khác duyệt"
                          : a.status === "APPROVED"
                            ? "Đã duyệt điều chỉnh"
                            : "Đã từ chối"}
                      </Chip>
                      <p style={{ margin: "8px 0" }}>{a.reason}</p>
                      <p className="acct-caption">
                        Người đề nghị: {a.requesterName}
                        {a.decisionNote
                          ? ` · Kết quả: ${a.decisionNote}`
                          : ""}
                      </p>
                      {a.status === "SUBMITTED" &&
                        (a.requestedBy === actor ? (
                          <p className="acct-caption" style={{ marginTop: 8 }}>
                            Bạn là người đề nghị, cần tài khoản khác duyệt.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-2" style={{ marginTop: 10 }}>
                            <button
                              type="button"
                              disabled={busy}
                              className={`${primaryStyle} acct-btn--sm`}
                              onClick={() =>
                                startAction(
                                  "decision",
                                  "adjustment-decision",
                                  "Duyệt điều chỉnh",
                                  "Kiểm tra dòng gốc, lý do và chứng từ. Duyệt tạo bút toán đối ứng hoặc đánh dấu quyết toán đã điều chỉnh; không xóa lịch sử.",
                                  { id: a.id, decision: "APPROVE" },
                                )
                              }
                            >
                              Kiểm tra & duyệt
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              className={`${buttonStyle} acct-btn--sm`}
                              onClick={() =>
                                startAction(
                                  "decision",
                                  "adjustment-decision",
                                  "Từ chối điều chỉnh",
                                  a.reason,
                                  { id: a.id, decision: "REJECT" },
                                )
                              }
                            >
                              Từ chối
                            </button>
                          </div>
                        ))}
                    </article>
                  ))}
                  {!detail.adjustments.length && (
                    <StateBlock
                      kind="empty"
                      title="Chưa có yêu cầu."
                      message="Nếu phát hiện sai, chọn “Đề nghị điều chỉnh” ở dòng tiền hoặc khoản quyết toán."
                    />
                  )}
                </>
              )}
              {detailTab === "HISTORY" && (
                <HistoryTrail
                  history={detail.history}
                  hasMore={detail.historyHasMore}
                  busy={busy}
                  onMore={() => void loadMoreHistory()}
                />
              )}
              {detailTab === "ACTIONS" && (
                <>
                  <h3 className="acct-h3" style={{ marginBottom: 4 }}>Thao tác tiếp theo</h3>
                  <p className="acct-caption" style={{ marginBottom: 12 }}>
                    Mỗi thao tác kiểm tra lại quyền, tổ chức, trạng thái và phiên
                    bản trên server.
                  </p>
                  <div className="flex flex-col items-start gap-2">
                    {editable && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          className={buttonStyle}
                          onClick={startEdit}
                        >
                          Sửa thông tin nháp
                        </button>
                        {e.kind !== "PAYROLL" && (
                          <button
                            type="button"
                            disabled={busy}
                            className={primaryStyle}
                            onClick={act.post}
                          >
                            Ghi nhận
                          </button>
                        )}
                        {e.kind === "PAYROLL" && (
                          <button
                            type="button"
                            disabled={busy}
                            className={primaryStyle}
                            onClick={act.submit}
                          >
                            Kiểm tra & gửi duyệt
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          className={dangerStyle}
                          onClick={act.cancel}
                        >
                          Hủy bản nháp
                        </button>
                      </>
                    )}
                    {e.status === "SUBMITTED" &&
                      (isMaker ? (
                        <p className="acct-warn" style={{ width: "100%" }}>
                          Đang chờ tài khoản khác duyệt. Bạn không được tự duyệt
                          hồ sơ này.
                        </p>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            className={primaryStyle}
                            onClick={act.approve}
                          >
                            Kiểm tra & duyệt
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className={buttonStyle}
                            onClick={act.reject}
                          >
                            Trả lại bổ sung
                          </button>
                        </>
                      ))}
                    {e.status === "APPROVED" && (
                      <>
                        {canPay && (
                          <button
                            type="button"
                            disabled={busy}
                            className={primaryStyle}
                            onClick={act.pay}
                          >
                            {payLabel}
                          </button>
                        )}
                        {canSettle && (
                          <button
                            type="button"
                            disabled={busy}
                            className={buttonStyle}
                            onClick={act.settle}
                          >
                            Quyết toán / hoàn ứng
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          className={buttonStyle}
                          onClick={act.reconcile}
                        >
                          Đối chiếu số còn lại
                        </button>
                      </>
                    )}
                    {e.kind === "PAYROLL" &&
                      isMaker &&
                      e.status !== "CANCELLED" &&
                      BigInt(e.paid) === BigInt(0) && (
                        <button
                          type="button"
                          disabled={busy}
                          className={buttonStyle}
                          onClick={act.refresh}
                        >
                          Đọc lại phiếu lương nguồn
                        </button>
                      )}
                    {e.status === "CANCELLED" && (
                      <>
                        <p className="acct-info" style={{ width: "100%" }}>
                          Hồ sơ đã hủy; giữ để tra cứu, không ghi thêm tiền.
                        </p>
                        {isMaker && (
                          <button
                            type="button"
                            disabled={busy}
                            className={primaryStyle}
                            onClick={act.restore}
                          >
                            Khôi phục bản nháp
                          </button>
                        )}
                      </>
                    )}
                    {!isMaker && ["DRAFT", "REJECTED"].includes(e.status) && (
                      <p className="acct-info" style={{ width: "100%" }}>
                        Người lập cần hoàn thiện và gửi duyệt trước. Bạn chỉ được
                        duyệt sau khi hồ sơ được gửi.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2" style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        disabled={busy}
                        className={`${buttonStyle} acct-btn--sm`}
                        onClick={() => setDetailTab("DOCUMENTS")}
                      >
                        Kiểm tra chứng từ
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className={`${buttonStyle} acct-btn--sm`}
                        onClick={() => setDetailTab("HISTORY")}
                      >
                        Xem lịch sử
                      </button>
                      <button
                        type="button"
                        disabled={busy || loading}
                        className={`${buttonStyle} acct-btn--sm`}
                        onClick={() => void openDetail(e.id, detailTab)}
                      >
                        Tải lại hồ sơ
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          </>
        )}
        {mode === "action" && action && e && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void executeAction();
            }}
          >
            <section className="acct-warn" style={{ marginBottom: 16 }}>
              <p style={{ margin: 0 }}>{action.help}</p>
              <div className="acct-metrics" style={{ marginTop: 12 }}>
                <Metric label="Đối tượng" value={e.party} />
                <Metric label="Giá trị hồ sơ" value={money(e.amount)} />
                <Metric
                  label={
                    e.kind === "ADVANCE"
                      ? "Ứng còn phải quyết toán"
                      : "Còn phải thu / chi"
                  }
                  value={money(balance(e))}
                />
              </div>
            </section>
            {action.type === "payment" && action.payload.method === "BANK" && (
              <ReceiptScan
                request={request}
                entryId={e.id}
                version={Number(action.payload.version)}
                expected={e.remaining}
                onRead={(fields, version) => {
                  setAction((current) =>
                    current && {
                      ...current,
                      payload: { ...current.payload, ...fields, version },
                    },
                  );
                  void openDetail(e.id, detailTab);
                }}
              />
            )}
            <div className="acct-form-grid">
              {action.type === "settlement" && (
                <Field label="Loại xử lý">
                  <select
                    value={String(action.payload.kind)}
                    onChange={(event) =>
                      setAction({
                        ...action,
                        payload: {
                          ...action.payload,
                          kind: event.target.value,
                        },
                      })
                    }
                    className={inputStyle}
                  >
                    <option value="EXPENSE">
                      Quyết toán chi phí đã sử dụng
                    </option>
                    <option value="CASH_RETURN">Đã nhận hoàn tiền</option>
                  </select>
                </Field>
              )}
              {["payment", "settlement"].includes(action.type) && (
                <Field label="Số tiền thực tế (VND)">
                  <input
                    required
                    inputMode="numeric"
                    autoComplete="off"
                    value={groupDigits(String(action.payload.amount))}
                    onChange={(event) =>
                      setAction({
                        ...action,
                        payload: {
                          ...action.payload,
                          amount: digitsOnly(event.target.value).slice(0, 12),
                        },
                      })
                    }
                    className={inputStyle}
                  />
                  <p className="acct-hint acct-navy">
                    {/^[1-9]\d{0,11}$/.test(String(action.payload.amount))
                      ? `Số tiền sẽ ghi nhận: ${money(String(action.payload.amount))}`
                      : "Nhập số nguyên VND, không dấu phân cách."}
                  </p>
                </Field>
              )}
              {(["payment", "settlement"].includes(action.type) ||
                (action.type === "decision" &&
                  action.payload.decision === "APPROVE")) && (
                <Field label="Ngày ghi nhận / điều chỉnh">
                  <input
                    required
                    type="date"
                    value={String(action.payload.date)}
                    onChange={(event) =>
                      setAction({
                        ...action,
                        payload: {
                          ...action.payload,
                          date: event.target.value,
                        },
                      })
                    }
                    className={inputStyle}
                  />
                </Field>
              )}
              {(action.type === "payment" ||
                (action.type === "settlement" &&
                  action.payload.kind === "CASH_RETURN")) && (
                <>
                  <Field label="Phương thức">
                    <select
                      value={String(action.payload.method)}
                      onChange={(event) =>
                        setAction({
                          ...action,
                          payload: {
                            ...action.payload,
                            method: event.target.value,
                          },
                        })
                      }
                      className={inputStyle}
                    >
                      <option value="BANK">Chuyển khoản thủ công</option>
                      <option value="CASH">Tiền mặt</option>
                    </select>
                  </Field>
                  {action.payload.method === "BANK" && (() => {
                    const choice = accountChoice(bankAccounts);
                    const label = action.type === "settlement" || (detail && isIncoming(detail.entry.kind)) ? "Nhận vào tài khoản" : "Chuyển từ tài khoản";
                    if (choice.state === "loading")
                      return <Field label={label}><p className="acct-caption">Đang tải danh sách tài khoản…</p></Field>;
                    if (choice.state === "none")
                      return (
                        <Field label={label}>
                          <p className="acct-alert" role="alert">
                            Chưa có tài khoản kế toán nên chưa ghi được chuyển khoản. Nhờ chủ khai báo tài khoản ACB của kế toán ở{" "}
                            <Link href="/accounting/accounts" className="acct-link">Thiết lập › Tài khoản</Link> (chọn “tính vào sổ công ty”). Nếu trả bằng tiền mặt, chọn Tiền mặt ở trên.
                          </p>
                        </Field>
                      );
                    if (choice.state === "one")
                      return (
                        <Field label={label}>
                          <p className="acct-strong" data-testid="bank-account-fixed">{accountLabel(choice.account)}</p>
                          <p className="acct-caption">Tài khoản kế toán duy nhất của công ty, đã chọn sẵn.</p>
                        </Field>
                      );
                    return (
                      <Field label={label}>
                        <select
                          required
                          aria-label={label}
                          value={String(action.payload.accountId ?? "")}
                          onChange={(event) => setAction({ ...action, payload: { ...action.payload, accountId: event.target.value } })}
                          className={inputStyle}
                        >
                          <option value="">Chọn tài khoản…</option>
                          {choice.options.map((o) => <option key={o.id} value={o.id}>{accountLabel(o)}</option>)}
                        </select>
                      </Field>
                    );
                  })()}
                  <Field label="Mã giao dịch / số phiếu (không trùng)">
                    <input
                      required
                      maxLength={100}
                      value={String(action.payload.reference)}
                      onChange={(event) =>
                        setAction({
                          ...action,
                          payload: {
                            ...action.payload,
                            reference: event.target.value,
                          },
                        })
                      }
                      className={inputStyle}
                    />
                  </Field>
                  {action.payload.method === "BANK" && (
                    <Field label="Số dư ACB sau giao dịch (theo tin nhắn biến động)">
                      <input
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="Bỏ trống nếu chưa có tin nhắn"
                        value={groupSigned(String(action.payload.bankBalanceAfter ?? ""))}
                        onChange={(event) =>
                          setAction({
                            ...action,
                            payload: {
                              ...action.payload,
                              bankBalanceAfter: signedDigits(event.target.value).slice(0, 13),
                            },
                          })
                        }
                        className={inputStyle}
                      />
                      {(() => {
                        const typed = String(action.payload.bankBalanceAfter ?? ""),
                          value = String(action.payload.amount);
                        if (cashbookBalance === null)
                          return (
                            <p className="acct-caption" style={{ marginTop: 6 }}>
                              Sổ quỹ chưa mở hoặc chưa tải được số dư; vẫn lưu số dư ngân hàng để đối chiếu sau.
                            </p>
                          );
                        if (!/^[1-9]\d{0,11}$/.test(value)) return null;
                        const incoming =
                          action.type === "settlement" ||
                          (detail && isIncoming(detail.entry.kind));
                        const expected =
                          BigInt(cashbookBalance) + (incoming ? BigInt(value) : -BigInt(value));
                        if (!/^-?\d{1,12}$/.test(typed))
                          return (
                            <p className="acct-caption" style={{ marginTop: 6 }}>
                              Số dư hệ thống sau khoản này: {money(expected.toString())}
                            </p>
                          );
                        const diff = BigInt(typed) - expected;
                        return (
                          <p className={diff === BigInt(0) ? "acct-notice" : "acct-alert"} style={{ marginTop: 6 }}>
                            {diff === BigInt(0)
                              ? `Khớp số dư hệ thống ${money(expected.toString())}`
                              : `Lệch ${money(diff.toString())} so với số dư hệ thống ${money(expected.toString())}. Kiểm tra khoản bị sót hoặc nhập sai trước khi ghi.`}
                          </p>
                        );
                      })()}
                    </Field>
                  )}
                </>
              )}
              {action.type === "settlement" &&
                action.payload.kind === "EXPENSE" && (
                  <Field label="Lý do chưa có chứng từ (nếu có)">
                    <textarea
                      maxLength={500}
                      value={String(action.payload.missingDocumentReason)}
                      onChange={(event) =>
                        setAction({
                          ...action,
                          payload: {
                            ...action.payload,
                            missingDocumentReason: event.target.value,
                          },
                        })
                      }
                      className="acct-textarea"
                    />
                  </Field>
                )}
              {action.type === "reconcile" && (
                <Field label="Số còn lại đã đối chiếu (VND)">
                  <input
                    required
                    inputMode="numeric"
                    autoComplete="off"
                    value={groupSigned(String(action.payload.balance).replace("-", ""))}
                    onChange={(event) =>
                      setAction({
                        ...action,
                        payload: {
                          ...action.payload,
                          balance: signedDigits(event.target.value.replace("-", "")).slice(0, 12),
                        },
                      })
                    }
                    className={inputStyle}
                  />
                </Field>
              )}
              <Field
                label={
                  action.type === "adjustment"
                    ? "Lý do sai sót / nội dung cần điều chỉnh"
                    : "Nội dung kiểm tra / lý do / chứng từ liên quan"
                }
                wide
              >
                <textarea
                  required={
                    action.type !== "transition" ||
                    ["REJECT", "CANCEL", "RESTORE", "REFRESH_PAYROLL"].includes(
                      String(action.payload.action),
                    )
                  }
                  maxLength={1000}
                  value={String(
                    action.payload[
                      action.type === "adjustment" ? "reason" : "note"
                    ] || "",
                  )}
                  onChange={(event) =>
                    setAction({
                      ...action,
                      payload: {
                        ...action.payload,
                        [action.type === "adjustment" ? "reason" : "note"]:
                          event.target.value,
                      },
                    })
                  }
                  className="acct-textarea"
                />
                {(action.type !== "transition" ||
                  ["REJECT", "CANCEL", "RESTORE", "REFRESH_PAYROLL"].includes(String(action.payload.action))) && (
                  <p className="acct-hint">Bắt buộc với loại thao tác này.</p>
                )}
              </Field>
            </div>
            <p className="acct-caption" style={{ marginBottom: 12 }}>
              Mặc định: mã yêu cầu mới mỗi lần mở · phiên bản {e.version} · hôm nay · số tiền = còn lại · chuyển khoản.
            </p>
            <fieldset className="acct-fieldset" style={{ marginBottom: 16 }}>
              <legend>
                Xác nhận kiểm tra
              </legend>
              <label className="acct-check" style={{ marginBottom: 8 }}>
                <input
                  required
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => setChecked(event.target.checked)}
                />
                <span>
                  Tôi đã kiểm tra đúng đối tượng, hồ sơ nguồn và nội dung chứng từ
                  / lý do thiếu.
                </span>
              </label>
              <label className="acct-check">
                <input
                  required
                  type="checkbox"
                  checked={checkedMoney}
                  onChange={(event) => setCheckedMoney(event.target.checked)}
                />
                <span>
                  Tôi đã kiểm tra số tiền, trạng thái và nội dung thao tác; ghi
                  tiền chỉ khi giao dịch thực tế đã diễn ra.
                </span>
              </label>
            </fieldset>
            <footer className="flex flex-wrap justify-between gap-3" style={{ borderTop: "1px solid var(--calm-line)", paddingTop: 12 }}>
              <button
                type="button"
                disabled={busy}
                className={buttonStyle}
                onClick={() => setMode("detail")}
              >
                Quay lại kiểm tra
              </button>
              {accountProblem(action) && <p className="acct-caption acct-warn-text" style={{ alignSelf: "center" }}>{accountProblem(action)}</p>}
              <button
                disabled={busy || !checked || !checkedMoney || !!accountProblem(action)}
                className={primaryStyle}
                type="submit"
              >
                {busy ? "Đang xử lý…" : `Xác nhận · ${action.title}`}
              </button>
            </footer>
          </form>
        )}
      </Drawer>
    </>,
  );
}
const METRIC_ICON = { green: ArrowDownLeft, orange: ArrowUpRight, blue: HandCoins, amber: Receipt, violet: Wallet } as const;
function Metric({ label, value, note, accent }: { label: string; value: string; note?: string; accent?: keyof typeof METRIC_ICON }) {
  const Icon = accent ? METRIC_ICON[accent] : null;
  return (
    <div className="acct-metric" data-accent={accent}>
      {Icon && <span className="acct-metric-icon" aria-hidden="true"><Icon size={18} strokeWidth={2} /></span>}
      <p className="acct-metric-label" style={{ margin: 0 }}>{label}</p>
      <p className="acct-metric-value" style={{ margin: "4px 0 0", fontSize: 16, lineHeight: "22px" }}>
        {value}
      </p>
      {note && <p className="acct-metric-note" style={{ margin: "4px 0 0" }}>{note}</p>}
    </div>
  );
}
function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
function Field({
  label,
  children,
  wide,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`acct-label acct-field${wide ? " sm:col-span-2" : ""}`}>
      {label}
      {children}
    </label>
  );
}
function Checklist({
  ok,
  children,
}: {
  ok: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-2">
      <Chip tone={ok ? "ok" : "warn"} aria-label={ok ? "Đạt" : "Chưa"}>
        {ok ? <Check size={12} aria-hidden="true" /> : "!"}
      </Chip>
      <span>{children}</span>
    </li>
  );
}
