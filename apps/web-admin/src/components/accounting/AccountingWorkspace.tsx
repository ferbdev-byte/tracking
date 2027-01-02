"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import HistoryTrail from "./HistoryTrail";
import ReceiptScan from "./ReceiptScan";
import MyWork, { type Start } from "./MyWork";
import { CatalogAccount, accountChoice, accountLabel, accountBlocker, defaultAccountId, defaultPayMethod, withAccount, NO_BANK_ACCOUNT } from "./paymentAccount";
import FourStatusBar from "./FourStatusBar";
import ListStateChip from "./ListStateChip";
import type { RecordProgress } from "./EntryWizard";
import { Draft, toRequestBody, loadLocalDraft, clearLocalDraft, purgeLocalDrafts, isBlank, NO_PARTY_LABEL, digitsOnly, groupDigits, signedDigits, groupSigned, payOf } from "./entryForm";
import { PAY_DEFAULTS, recordSteps, payVerb, paidLaterByDefault, type RecordStepId } from "./recordPlan";
import QuickLineBox from "./QuickLineBox";
import { trimQuantity } from "./goodsForm";
import { ACCEPT as PHOTO_ACCEPT, prepareForUpload } from "./phonePhoto";
import { quickModeOf, withMissingDocumentReason, autoPaymentReference, moneyLineKind } from "./quickEntry";
import { attachFiles } from "./attachFiles";
import { recordState, rowAction, verbOf } from "./overviewLogic";
import GuidePanel from "../guide/GuidePanel";
import { errorWithFix } from "../guide/errorCatalog";
import { nextStep, prefilledHint } from "./nextStep";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { operationalFetch, peekOperationalCache } from "@/lib/operationalCache";
import { warmRouteData } from "@/lib/routeData";
import { Drawer } from "../calm/Drawer";
import { StateBlock } from "../calm/StateBlock";
import { Chip } from "../calm/Chip";
import {
  AccountingFrame,
  AccountingForbidden,
  AccountingChecking,
  useWorklistCount,
  takeRequestedModule,
  takeRequestedEntry,
  hasRequestedEntry,
  isAccountingOwner,
} from "./AccountingShell";
import { moduleFromSearch, moduleHref } from "./accountingTabs";
import { limitLabel, needsOwnerApproval, spendStep } from "./spendApproval";
import { ArrowLeft, Check, FileText, Plus, RefreshCw, ShieldCheck, ArrowDownLeft, ArrowUpRight, HandCoins, Receipt, Wallet } from "@/icons";
import ContractLine from "./ContractLine";
import {
  Entry,
  Detail,
  Summary,
  Source,
  Module,
  modules,
  kinds,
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
// B275: parts that open only on demand (the entry form in the drawer, the cash and advance tabs) load when first shown, not with the page
const EntryWizard = dynamic(() => import("./EntryWizard"), { loading: () => <p role="status">Đang mở…</p> });
const QuickEntryForm = dynamic(() => import("./QuickEntryForm"), { loading: () => <p role="status">Đang mở…</p> });
const CashOnHand = dynamic(() => import("./CashOnHand"), { loading: () => <p role="status">Đang mở…</p> });
const SalaryAdvancePanel = dynamic(() => import("./SalaryAdvancePanel"), { loading: () => <p role="status">Đang mở…</p> });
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
  ...PAY_DEFAULTS(),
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
    [role, setRole] = useState<string | null>(null),
    [spendLimit, setSpendLimit] = useState<string | null>(null),
    [scrap, setScrap] = useState<boolean | null>(null); // B242: GET /context `scrap`, the scrap trade's flag
  const router = useRouter();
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
  // "Ghi nhận" from the entry form: the files chosen there, the payment line's own id (a retry never pays twice), and what the server confirmed.
  const [pendingFiles, setPendingFiles] = useState<File[]>([]),
    [progress, setProgress] = useState<RecordProgress | null>(null),
    [recorded, setRecorded] = useState<{ id: string; text: string } | null>(null);
  const paymentId = useRef<string>("");
  // "Ứng tiền": two different jobs on one menu entry — salary advance (one screen of its own) and work advance (records)
  const [advanceTab, setAdvanceTab] = useState<"salary" | "work">("salary"),
    [people, setPeople] = useState<{ id: string; name: string; employeeCode: string | null; position: string | null }[] | null>(null);
  const uploadedCount = useRef(0);
  // A changed file list starts the count again: the next send goes through the whole list and the server answers "already
  // there" for files it has, so removing or adding a file after a half-finished "Lưu nháp" never skips one.
  const pickFiles = (files: File[]) => { uploadedCount.current = 0; setPendingFiles(files); };
  const listSequence = useRef(0),
    detailSequence = useRef(0),
    authGeneration = useRef(0);
  const [historyOffset, setHistoryOffset] = useState(200);
  const currentModule = modules.find((m) => m.id === module)!;
  // B242: with the scrap trade off the debts are the owner's to look up only, so no new record from here (the API refuses it too)
  const lookupOnly = module === "debts" && scrap !== true;
  const starts = lookupOnly ? undefined : MODULE_STARTS[module];
  // the limit that makes a new record a "Xin chi": the owner records their own spending directly (spendApproval.spendStep)
  const askLimit = isAccountingOwner(role) ? null : spendLimit;
  void formStep;
  const worklistCount = useWorklistCount(allowed === true);
  const request = useCallback(
    // B255: a read given keptMs shares the answer other parts of the page read at that address (lib/operationalCache)
    async (path: string, options: RequestInit = {}, keptMs?: number) => {
      const token = getToken(),
        generation = authGeneration.current;
      const init = { ...options, signal: options.signal || AbortSignal.timeout(20000) };
      const res = keptMs === undefined ? await authFetch(`${API}/api/v1/accounting${path}`, init) : await operationalFetch(`${API}/api/v1/accounting${path}`, init, keptMs);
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
    else {
      // B255: when this address will open Dòng tiền (below), its reads start now, alongside /context, not after it; /context
      // itself is the one useScrap reads, so the page asks for it once
      const known = peekOperationalCache<{ scrap?: boolean }>(`${API}/api/v1/accounting/context`);
      if (known?.scrap !== true && !hasRequestedEntry() && !new URLSearchParams(window.location.search).has("muc")) warmRouteData("/accounting/dong-tien");
      void request("/context", {}, 60_000)
        .then((r) => r.json())
        .then((data) => {
          if (active) {
            // B242: with the scrap trade off the bare /accounting opens Dòng tiền, and so does the accountant's old Công nợ address;
            // a screen named in the address (?muc=…) or a record another page asked for still opens here
            const search = window.location.search;
            if (data.scrap !== true && !hasRequestedEntry() && (!new URLSearchParams(search).has("muc") || (moduleFromSearch(search) === "debts" && !isAccountingOwner(user.role))))
              return router.replace("/accounting/dong-tien");
            setScrap(data.scrap === true);
            setActor(data.id);
            setSpendLimit(typeof data.spendLimit === "string" ? data.spendLimit : null);
            setAllowed(true);
          }
        })
        .catch((e) => {
          if (active) {
            setAllowed(false);
            setError(errorText(e));
          }
        });
    }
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
  }, [request, router]);
  // Which job screen opens: the one another accounting page asked for (module-level memory), else the one the address names
  // (?muc=thu-chi), so F5 stays where the person was. From then on the address always names the open screen.
  useEffect(() => {
    const asked = takeRequestedModule() ?? moduleFromSearch(window.location.search);
    if (asked !== "overview") { setModule(asked); setFilter(DEFAULT_FILTER[asked] ?? "ALL"); }
    if (moduleFromSearch(window.location.search) !== asked) window.history.replaceState(null, "", moduleHref(asked));
    // the browser's Back / Forward: show the screen that address names (reading only, nothing is added to the history)
    const onPop = () => {
      const shown = moduleFromSearch(window.location.search);
      setModule(shown);
      setFilter(DEFAULT_FILTER[shown] ?? "ALL");
      setPage(0);
      setSearchInput("");
      setNotice("");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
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
  // After a write the list is read again, and so is every figure a part of the page keeps for itself ("Tiền mặt theo sổ",
  // the cards and the to-do list of Hôm nay): they follow this counter, so no figure stays at its value from before the write.
  const [written, setWritten] = useState(0);
  const reloadAfterWrite = useCallback(async () => {
    setWritten((n) => n + 1);
    await load();
  }, [load]);
  const closeDialog = () => {
    detailSequence.current++;
    setMode("closed");
    setLoading(false);
    setError("");
    setRecorded(null);
    setProgress(null);
  };
  const openDetail = async (id: string, tab = "INFO") => {
    const seq = ++detailSequence.current;
    setRecorded((r) => (r && r.id === id ? r : null));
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
  // "Mở hồ sơ" from the import log (Chứng từ & dữ liệu): open that record once.
  useEffect(() => {
    const asked = takeRequestedEntry();
    if (asked) void openDetail(asked.id, asked.tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
    if (paidLaterByDefault(kind)) value.paidNow = "no";
    setPendingFiles([]);
    setProgress(null);
    setRecorded(null);
    paymentId.current = crypto.randomUUID();
    if (kind === "ADVANCE" && people === null)
      request("/salary-advances/employees").then((r) => r.json()).then((d) => setPeople(Array.isArray(d.data) ? d.data : [])).catch(() => setPeople([]));
    uploadedCount.current = 0;
    loadBankAccounts();
    // A new record that was being typed when the window closed can be taken back, never forced on the user.
    const saved = source ? null : loadLocalDraft(actor);
    setRestorable(saved && !isBlank(saved.draft) ? saved : null);
  };
  /**
   * "Ghi nhanh" (Hôm nay): the typed line arrives as the one-screen form's own Draft. The form opens with it, so every step,
   * check and server answer shows exactly as when the form is filled by hand; `recordNow` then runs the same "Ghi" steps
   * (new client-made ids, so pressing again or a retry never makes a second record or payment). Without `recordNow` the
   * person adds details first ("Thêm chi tiết").
   */
  const startQuick = (value: Omit<Draft, "id">, recordNow: boolean) => {
    if (busy) return;
    const next: Draft = { ...value, id: crypto.randomUUID() };
    setDraft(next);
    setEditing(false);
    setFormStep(0);
    setMode("form");
    setError("");
    setPendingFiles([]);
    setProgress(null);
    setRecorded(null);
    setRestorable(null);
    paymentId.current = crypto.randomUUID();
    uploadedCount.current = 0;
    if (next.kind === "ADVANCE" && people === null)
      request("/salary-advances/employees").then((r) => r.json()).then((d) => setPeople(Array.isArray(d.data) ? d.data : [])).catch(() => setPeople([]));
    loadBankAccounts();
    if (recordNow) void recordEntry(next);
  };
  /** Company bank accounts for "chuyển khoản" (null while loading; an error keeps cash usable). */
  const loadBankAccounts = () => {
    setBankAccounts(null);
    request("/accounts")
      .then((res) => res.json())
      .then((data) => setBankAccounts(Array.isArray(data.data) ? data.data : []))
      .catch(() => setBankAccounts([]));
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
      ...(scrap && detail.goods?.length ? { goods: detail.goods.map((g) => ({ name: g.name, unit: g.unit, quantity: trimQuantity(g.quantity), unitPrice: g.unitPrice })) } : {}),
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
        // like the record's last money line; none yet: cash for everyday chi / thu / ứng (as on the one-screen form), a transfer for debts and salary
        method: defaultPayMethod(detail.entry.kind, detail.movements),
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
      // The ACB cash-book balance is the SUPER_ADMIN's (owner decision 06/11/2026): the accountant's form never asks the server for it.
      if (isAccountingOwner(role)) request("/cashbook/balance")
        .then((res) => res.json())
        .then((data) => setCashbookBalance(data.balance ?? null))
        .catch(() => setCashbookBalance(null));
      // Which accounting account the money went through: preselected only when there is exactly one.
      request("/accounts")
        .then((res) => res.json())
        .then((data) => {
          const list: CatalogAccount[] = Array.isArray(data.data) ? data.data : [];
          setBankAccounts(list);
          const choice = accountChoice(list);
          const preset = defaultAccountId(choice);
          // Without any company bank account, cash is the only way that can be recorded: start there instead of on an error.
          setAction((current) => current && { ...current, payload: { ...current.payload, accountId: preset, ...(choice.state === "none" ? { method: "CASH" } : {}) } });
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
      // One-screen form: a new expense with no file and no typed reason says "thiếu chứng từ", as with "Ghi" ("Ghi nhận" is not
      // refused later). The step form keeps its own "lý do chưa có chứng từ" field.
      const body = toRequestBody(!editing && quickModeOf(draft.kind) ? withMissingDocumentReason(draft, pendingFiles.length) : draft, editing ? detail!.entry.version : undefined);
      const res = await request(editing ? `/entries/${draft.id}` : "/entries", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      const result = await res.json();
      // A new draft takes the picked files along, like "Ghi": one by one; pressing "Lưu nháp" again continues, never twice.
      if (!editing) {
        try {
          await attachFiles(request, draft.id, pendingFiles, uploadedCount.current, (n) => { uploadedCount.current = n; });
        } catch (e) {
          throw Error(`Đã lưu bản nháp nhưng mới gửi được ${uploadedCount.current}/${pendingFiles.length} tệp: ${errorText(e)} Bấm “Lưu nháp” lần nữa để gửi tiếp; tệp đã gửi không bị gửi lại.`);
        }
      }
      const attached = !editing && pendingFiles.length ? ` Đã đính kèm ${pendingFiles.length} chứng từ.` : "";
      setNotice(
        (draft.kind === "PAYROLL"
          ? "Đã lưu bản nháp hồ sơ lương. Kiểm tra rồi bấm “Kiểm tra & gửi duyệt” để chủ duyệt."
          : "Đã lưu bản nháp, chưa ghi nhận vào sổ. Khi thông tin đã đúng, bấm “Ghi nhận” ở hồ sơ.") + attached,
      );
      clearLocalDraft(actor, draft.id);
      await reloadAfterWrite();
      await openDetail(editing ? draft.id : result.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  /**
   * "Ghi nhận" from the entry form: create → attach files → record → (only when the person said the money moved) one payment line.
   * Each step waits for the server; a step the server confirmed is never sent again. Ids are made here once, so a retry after a
   * timeout can neither create a second record nor a second payment. Nothing is reported as done before the server says so.
   */
  async function recordEntry(input?: Draft) {
    // `input`: a Draft handed over by "Ghi nhanh" — a new record without files, so nothing from an earlier form counts as done
    const rec = input ?? draft;
    if (!rec || (!input && editing)) return;
    const files = input ? [] : pendingFiles;
    const pay = payOf(rec);
    // saved without a file: the record says "thiếu chứng từ" (owner: save now, add the document later); no typed reference: a slip number
    const body = withMissingDocumentReason(rec, files.length);
    const reference = pay.payReference.trim() || autoPaymentReference(rec.kind, rec.id, pay.payDate || rec.date);
    let asked = rec.kind !== "PAYROLL" && needsOwnerApproval(rec.kind, rec.amount, askLimit);
    const steps = recordSteps(rec.kind, files.length, pay, asked).map((s) => s.id);
    const done: RecordStepId[] = !input && progress?.done ? [...progress.done] : [];
    const id = rec.id;
    const current = async () => (await (await request(`/entries/${id}`)).json()) as Detail;
    // "Xin chi": the owner decides; an entry already sent (a retry) is not sent again
    const askOwner = async () => {
      const d = await current();
      if (d.entry.status !== "SUBMITTED")
        await request(`/entries/${id}/transition`, { method: "POST", body: JSON.stringify({ action: "SUBMIT", version: d.entry.version, note: "" }) });
    };
    setBusy(true);
    setError("");
    let step: RecordStepId = "create";
    try {
      for (step of steps) {
        if (done.includes(step)) continue;
        setProgress({ done: [...done], running: step, failed: null, error: "" });
        if (step === "create") {
          await request("/entries", { method: "POST", body: JSON.stringify(toRequestBody(body)) });
          clearLocalDraft(actor, id);
        } else if (step === "documents") {
          await attachFiles(request, id, files, uploadedCount.current, (n) => { uploadedCount.current = n; });
        } else if (step === "ask") {
          await askOwner();
        } else if (step === "post") {
          const d = await current();
          if (d.entry.status === "SUBMITTED") asked = true;
          else if (d.entry.status !== "APPROVED")
            try {
              await request(`/entries/${id}/transition`, { method: "POST", body: JSON.stringify({ action: "POST", version: d.entry.version, note: "" }) });
            } catch (e) {
              // the limit was not known here (or changed): the server wants "Xin chi", so send that instead of stopping
              if ((e as { code?: string }).code !== "NEEDS_OWNER_APPROVAL") throw e;
              await askOwner();
              asked = true;
            }
          if (asked) { done.push(step); break; }
        } else if (step === "pay") {
          const d = await current();
          const payload = { id: paymentId.current, version: d.entry.version, amount: rec.amount, date: pay.payDate || rec.date, method: pay.payMethod, reference, note: "", bankBalanceAfter: "", accountId: pay.payAccountId };
          await request(`/entries/${id}/payments`, { method: "POST", body: JSON.stringify(withAccount(payload, accountChoice(bankAccounts))) });
        }
        done.push(step);
      }
      setProgress({ done, running: null, failed: null, error: "" });
      const v = payVerb(rec.kind);
      setRecorded({
        id,
        text: asked
          ? `Đã lưu “${rec.title.trim()}” và gửi Xin chi ${money(rec.amount)} cho chủ công ty duyệt. Khoản này chưa vào sổ, chưa ghi tiền. Khi được duyệt, khoản này hiện ở “Việc cần làm hôm nay”; lúc đó mở hồ sơ và bấm “Ghi đã ${v}”${body !== rec ? ". Thiếu chứng từ: bổ sung ở tab Chứng từ của hồ sơ" : ""}.`
          : `Đã lưu và ghi nhận “${rec.title.trim()}”${pay.paidNow === "yes" ? `, đã ghi lần ${v} ${money(rec.amount)} (${pay.payMethod === "BANK" ? "chuyển khoản" : "tiền mặt"}, ${reference})` : `. Chưa ghi tiền: khi tiền đã ${v}, bấm “Ghi đã ${v}” bên dưới`}${body !== rec ? ". Thiếu chứng từ: bổ sung ở tab Chứng từ của hồ sơ" : ""}. Hệ thống không chuyển tiền ngân hàng.`,
      });
      setNotice("");
      await reloadAfterWrite();
      await openDetail(id);
      // show the confirmation at the top of the record, not wherever the long form was scrolled to
      requestAnimationFrame(() => document.querySelector(".calm-drawer-body")?.scrollTo({ top: 0 }));
    } catch (e) {
      setProgress({ done, running: null, failed: step, error: errorText(e) });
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
      // no typed reference on a money line: a slip number (the server needs one per line; never a fake bank code)
      const payload = movesMoney(action) && !String(action.payload.reference ?? "").trim()
        ? { ...action.payload, reference: autoPaymentReference(moneyLineKind(detail.entry.kind, action.payload.kind), String(action.payload.id), String(action.payload.date)) }
        : action.payload;
      await request(`/entries/${detail.entry.id}/${action.path}`, {
        method: "POST",
        body: JSON.stringify(movesMoney(action) ? withAccount(payload, accountChoice(bankAccounts)) : payload),
      });
      setNotice(
        action.title === "Xin chi"
          ? "Đã gửi Xin chi. Chủ công ty duyệt hoặc từ chối; khi được duyệt, khoản này hiện ở “Việc cần làm hôm nay”."
          : "Đã ghi nhận thao tác và lịch sử. Hệ thống không chuyển tiền ngân hàng.",
      );
      await reloadAfterWrite();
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
  async function upload(chosen?: File) {
    if (!chosen || !detail) return;
    // phone photos (HEIC, several MB) become a JPEG under 2 MB first; PDFs and small images go as they are
    const file = await prepareForUpload(chosen);
    if (typeof file === "string") {
      setError(file);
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
      await reloadAfterWrite();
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
  const switchModule = (value: Module, startFilter: keyof typeof filters = DEFAULT_FILTER[value] ?? "ALL") => {
    // the address names the open screen, so F5 keeps it and Back returns to the one before; only the screen's name is written
    if (value !== module) window.history.pushState(null, "", moduleHref(value));
    setModule(value);
    setFilter(startFilter);
    setPage(0);
    setSearchInput("");
    setNotice("");
    // "Việc hôm nay" is always about the current month.
    if (value === "overview") setMonth(today().slice(0, 7));
  };
  const cashTotal = (dir: string) =>
    summary?.cash
      .filter((row) => row.direction === dir)
      .reduce((sum, row) => sum + BigInt(row.amount), BigInt(0)) || BigInt(0);
  const section = module;
  const shell = (children: React.ReactNode) => (
    <div role="region" aria-label="Không gian Kế toán" className="acct" data-accounting-section={section}>
      {/* the colour-coded tabs (07/11/2026): Hôm nay, Thu chi and Ứng và công nợ switch in place here; the area's sub-tabs come with the frame */}
      <AccountingFrame
        section={section}
        count={worklistCount}
        onSelect={(target) => {
          if (busy) return;
          switchModule(target);
        }}
      >
        {/* The picture guides still show the previous layout of these five screens: they stay on the other tabs, here the help is on the page itself. */}
        {children}
      </AccountingFrame>
    </div>
  );
  if (allowed === null) return shell(<AccountingChecking />);
  if (!allowed) return shell(<AccountingForbidden role={role} error={error} />);
  const e = detail?.entry,
    isMaker = e?.createdBy === actor,
    editable = e && isMaker && ["DRAFT", "REJECTED"].includes(e.status),
    // B116 GĐ1: spending above the owner's limit is sent as "Xin chi" and only the owner decides it
    spend = e ? spendStep(e, actor, isAccountingOwner(role), spendLimit) : null;
  // Only "Quá hạn" has a count of its own (debts only); the other open counts cover every kind, so on one job screen they misled.
  const filterCount = (key: string): number | null => (!summary || key !== "OVERDUE" ? null : summary.open.overdue);
  const visibleFilters = (
    Object.keys(filters) as (keyof typeof filters)[]
  ).filter(
    (key) =>
      (key !== "SETTLEMENT" ||
        module === "overview" ||
        module === "advances") &&
      (!["OVERDUE", "DUE_SOON"].includes(key) || module === "overview" || module === "debts"),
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
        ask: () =>
          startAction(
            "transition",
            "transition",
            "Xin chi",
            `Khoản chi này trên ${spendLimit ? limitLabel(spendLimit) : "mức phải duyệt"} nên cần chủ công ty duyệt. Gửi xong, hồ sơ khóa sửa cho tới khi được duyệt hoặc bị từ chối.`,
            { action: "SUBMIT" },
          ),
        approveSpend: () =>
          startAction(
            "transition",
            "transition",
            "Duyệt chi",
            "Xem số tiền, chi cho việc gì, chi cho ai và chứng từ. Duyệt xong kế toán mới được chi. Hệ thống không chuyển tiền.",
            { action: "APPROVE" },
          ),
        refuseSpend: () =>
          startAction(
            "transition",
            "transition",
            "Từ chối",
            "Ghi lý do để kế toán biết vì sao không chi.",
            { action: "REJECT" },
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
            `Ghi đã ${payVerb(e.kind)}${e.kind === "ADVANCE" ? " tiền ứng" : ""}`,
            `Chỉ ghi sau khi tiền đã thực sự ${payVerb(e.kind)}. Ghi một phần cũng được; số phiếu hoặc mã giao dịch giúp không ghi trùng. Hệ thống không chuyển tiền ngân hàng.`,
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
    ? `Ghi đã ${payVerb(e.kind)}${e.kind === "ADVANCE" ? " tiền ứng" : ""}`
    : "";
  const canPay = !!e && e.status === "APPROVED" && BigInt(e.remaining) > BigInt(0);
  const canSettle = !!e && e.status === "APPROVED" && e.kind === "ADVANCE" && BigInt(e.advanceBalance) > BigInt(0);
  /** Nút chính ghim chân drawer (AC-152): cùng điều kiện với tab "Thao tác tiếp theo". */
  const primary: { label: string; onClick: () => void } | null =
    !e || !act
      ? null
      : editable
        ? spend === "ASK"
          ? { label: "Xin chi", onClick: act.ask }
          : e.kind !== "PAYROLL"
          ? { label: "Ghi nhận", onClick: act.post }
          : { label: "Kiểm tra & gửi duyệt", onClick: act.submit }
        : e.status === "SUBMITTED" && spend === "WAIT_OWNER"
          ? null
        : e.status === "SUBMITTED" && spend === "OWNER_DECIDES"
          ? { label: "Duyệt chi", onClick: act.approveSpend }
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
        : FORM_TITLE[draft?.kind ?? ""] ?? "Lập hồ sơ"
      : mode === "action"
        ? action?.title ?? ""
        : e?.title ?? "Hồ sơ kế toán";
  const drawerEyebrow =
    mode === "form"
      ? editing ? "Sửa rồi lưu lại" : draft && quickModeOf(draft.kind) ? "Điền trên một màn hình rồi bấm Ghi" : "Điền từng bước, kiểm tra lại rồi ghi nhận"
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
      {module !== "overview" && (
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › {currentModule.label}</p>
          <h1 className="acct-title">{currentModule.label}</h1>
          <p className="acct-lead">{currentModule.description}</p>
          {lookupOnly && <p className="acct-info" role="status">Phần công nợ đã ngừng. Chỉ xem lại được khoản cũ, không ghi thêm.</p>}
        </div>
        {(
          <div className="acct-actions" style={{ alignItems: "flex-end" }}>
            {!(module === "advances" && advanceTab === "salary") && starts?.map((s, i) => (
              <button key={s.kind} type="button" disabled={busy} className={i === 0 ? primaryStyle : buttonStyle} onClick={() => startForm(s.kind)}>
                <Plus size={16} aria-hidden="true" />
                {s.label}
              </button>
            ))}
          </div>
        )}
      </header>
      )}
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
        <MyWork
          request={request}
          reloadKey={written}
          onOpenEntry={(id) => void openDetail(id)}
          onSeeAll={(key) => {
            // open advances are work advances: the list sits on the "Ứng tiền công việc" side, not on "Ứng lương"
            if (key === "SETTLEMENT") setAdvanceTab("work");
            switchModule(key === "SETTLEMENT" ? "advances" : ["OVERDUE", "DUE_SOON"].includes(key) ? "debts" : "cash", key as keyof typeof filters);
          }}
          onOpenModule={(m, f, mo) => { switchModule(m, (f as keyof typeof filters) || undefined); if (mo) setMonth(mo); }}
          onSalaryAdvance={() => { setAdvanceTab("salary"); switchModule("advances"); }}
          onWant={(w: Start) => {
            if (w === "advance") setAdvanceTab("work");
            // "Bắt đầu một việc" opens the same form with the right kind already chosen.
            const kind = w === "income" ? "INCOME" : w === "advance" ? "ADVANCE" : w === "purchase-debt" ? "PAYABLE" : w === "receivable" ? "RECEIVABLE" : "EXPENSE";
            startForm(kind);
            if (w === "purchase-now" || w === "purchase-debt") setDraft((d) => (d ? { ...d, category: "Mua hàng" } : d));
          }}
        />
      ) : (
        <>
          {/* "Thu chi": the "Ghi nhanh" box, for cash typed by hand (it never writes by itself); B257: only here, Cần xử lý is the queue */}
          {module === "cash" && <CashOnHand request={request} owner={role === "SUPER_ADMIN"} reloadKey={written} />}
          {module === "cash" && (
            <QuickLineBox request={request} onRecord={(d) => startQuick(d, true)} onOpenForm={(d) => startQuick(d, false)} onSalaryAdvance={() => { setAdvanceTab("salary"); switchModule("advances"); }} />
          )}
          {module === "advances" && (
            <nav className="acct-seg" aria-label="Ứng tiền">
              <button type="button" aria-pressed={advanceTab === "salary"} onClick={() => setAdvanceTab("salary")}>Ứng lương</button>
              <button type="button" aria-pressed={advanceTab === "work"} onClick={() => setAdvanceTab("work")}>Ứng tiền công việc</button>
            </nav>
          )}
          {module === "advances" && advanceTab === "salary" ? (
            <SalaryAdvancePanel />
          ) : (
            <>
              <ModuleGuide module={module} steps={currentModule.steps} />
              {summary && <ModuleFigures module={module} summary={summary} cashIn={cashTotal("IN")} cashOut={cashTotal("OUT")} month={month} />}
            </>
          )}
        </>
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
                Số tiền lấy từ phiếu lương nguồn, không sửa ở đây. Lập hồ sơ → gửi chủ duyệt →
                chuyển tiền bên ngoài → ghi đã trả trong hồ sơ.
              </p>
            </div>
            <Link
              href={`/timesheets?month=${month}&tab=payroll`}
              className={buttonStyle}
            >
              Mở Công &amp; Lương →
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
              title="Chưa có phiếu lương đã phát hành trong tháng này."
              message="Hoàn tất và phát hành bảng lương ở Công & Lương trước, rồi quay lại đây để lập hồ sơ trả lương."
            />
          )}
          <p className="acct-caption" style={{ marginTop: 10 }}>
            Hiển thị tối đa 500 phiếu/tháng. Phiếu đã gửi về app chưa có nghĩa là đã trả lương.
          </p>
        </section>
      )}
      {module !== "overview" && !(module === "advances" && advanceTab === "salary") && (
        <section className="acct-card acct-card--flat" aria-labelledby="entries-title">
          <div className="acct-grph" style={{ alignItems: "flex-end" }}>
            <div className="mr-auto min-w-0">
              <h2 id="entries-title" className="acct-h2">
                {LIST_TITLE[module] ?? "Hồ sơ"}
              </h2>
              <p className="acct-caption">
                {filter === "ALL"
                  ? `Hồ sơ lập trong tháng ${month.split("-").reverse().join("/")}`
                  : "Khoản còn mở của mọi tháng, không bỏ sót tháng trước"}
              </p>
            </div>
            {filter === "ALL" && <label className="acct-label" style={{ margin: 0 }}>
              Tháng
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
                style={{ width: 216 }}
              />
            </label>}
            <input
              type="search"
              aria-label="Tìm hồ sơ kế toán"
              placeholder="Tìm người, nội dung, công trình…"
              maxLength={100}
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              className={inputStyle}
              style={{ width: "min(260px, 100%)" }}
            />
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
          <div className="acct-seg" style={{ margin: "12px 16px" }} role="group" aria-label="Lọc theo trạng thái">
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
                      "Khoản / người liên quan",
                      "Số tiền",
                      "Trạng thái",
                      module === "advances" ? "Còn phải quyết toán" : module === "debts" ? "Còn lại / hạn" : "Còn lại",
                      "",
                    ].map((title, i) => (
                      <th key={i} scope="col">
                        {title || <span className="sr-only">Thao tác</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const overdue = !!row.dueDate && row.dueDate < today() && BigInt(row.remaining || "0") > BigInt(0) && row.status === "APPROVED";
                    return (
                      <tr key={row.id}>
                        <td style={{ maxWidth: 360 }}>
                          <p className="acct-strong">{row.title}</p>
                          <p className="acct-muted" style={{ marginTop: 2 }}>{row.party}</p>
                          <p className="acct-caption" style={{ marginTop: 4 }}>
                            {kinds[row.kind]} · {dateLabel(row.date)} ·{" "}
                            {row.documents ? `${row.documents} chứng từ` : "chưa có chứng từ"}
                          </p>
                        </td>
                        <td className="whitespace-nowrap">
                          <p className="acct-strong acct-num">{money(row.amount)}</p>
                          {BigInt(row.paid || "0") > BigInt(0) && (
                            <p className="acct-caption" style={{ marginTop: 4 }}>
                              {row.kind === "ADVANCE" ? "Đã đưa" : `Đã ${verbOf(row.kind)}`}: {money(row.paid)}
                            </p>
                          )}
                        </td>
                        <td>
                          {/* one word per row; the record itself still shows every dimension (FourStatusBar) */}
                          <ListStateChip entry={row} />
                        </td>
                        <td className="whitespace-nowrap">
                          <p className={`acct-strong acct-num${overdue ? " acct-danger-text" : ""}`}>{money(balance(row))}</p>
                          {(row.dueDate || row.kind === "ADVANCE") && (
                            <p className={`acct-caption${overdue ? " acct-danger-text" : ""}`} style={{ marginTop: 4 }}>
                              {row.kind === "ADVANCE" ? "Tiền ứng chưa có chứng từ hoặc chưa trả lại" : `${overdue ? "Quá hạn" : "Hạn"} ${dateLabel(row.dueDate)}`}
                            </p>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            disabled={busy}
                            className={`${buttonStyle} acct-btn--sm`}
                            onClick={() => void openDetail(row.id, /^(Ghi đã|Quyết toán)/.test(rowAction(row, actor)) ? "MONEY" : "INFO")}
                            aria-label={`${rowAction(row, actor)}: ${row.title}`}
                          >
                            {rowAction(row, actor)} →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {!loading && !rows.length && (
            <div style={{ padding: "0 16px 12px" }}>
              <StateBlock
                kind="empty"
                title={filter === "ALL" ? `Chưa có hồ sơ nào trong tháng ${month.split("-").reverse().join("/")}` : "Không có khoản nào ở trạng thái này"}
                message={module === "payroll" ? "Lập hồ sơ thanh toán từ danh sách phiếu lương ở trên." : lookupOnly ? "Chọn tháng khác để xem lại khoản cũ." : filter === "ALL" ? "Bấm nút ở đầu trang để ghi khoản đầu tiên, hoặc chọn tháng khác." : "Chọn “Trong tháng” để xem mọi hồ sơ của tháng."}
                actionLabel={module !== "payroll" && starts?.[0] ? starts[0].label : undefined}
                onAction={module !== "payroll" && starts?.[0] ? () => startForm(starts![0].kind) : undefined}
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
      )}
      <div className="acct-shield">
        <ShieldCheck size={16} aria-hidden="true" />
        <p style={{ margin: 0 }}>
          Kế toán tự ghi nhận các khoản thu, chi, tạm ứng, công nợ hằng ngày; lương cần chủ duyệt. Khoản đã ghi tiền không sửa
          trực tiếp: dùng “Báo sai sót” để lập yêu cầu điều chỉnh, người khác duyệt. Hệ thống không chuyển tiền ngân hàng.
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
        {error && mode !== "closed" && mode !== "action" && (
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
            {!editing && quickModeOf(draft.kind) ? (
            <QuickEntryForm
              key={draft.id}
              mode={quickModeOf(draft.kind)!}
              draft={draft}
              setDraft={(d) => setDraft(d)}
              busy={busy}
              request={request}
              files={pendingFiles}
              setFiles={pickFiles}
              bankAccounts={bankAccounts}
              people={people}
              progress={progress}
              spendLimit={askLimit}
              onRecord={() => void recordEntry()}
              onSave={() => void saveDraft()}
              onCancel={() => setMode("closed")}
            />
            ) : (
            <EntryWizard
              key={draft.id}
              draft={draft}
              setDraft={setDraft}
              editing={editing}
              userId={actor}
              busy={busy}
              request={request}
              files={pendingFiles}
              setFiles={pickFiles}
              bankAccounts={bankAccounts}
              progress={progress}
              spendLimit={askLimit}
              onRecord={() => void recordEntry()}
              onSave={() => void saveDraft()}
              onCancel={() => setMode("closed")}
            />
            )}
          </>
        )}
        {mode === "detail" && detail && e && act && (
          <>
            {recorded && recorded.id === e.id && (
              <div role="status" className="acct-notice" style={{ marginBottom: 12 }}>
                <p className="acct-strong" style={{ margin: 0 }}>✓ {recorded.text}</p>
                <p className="acct-caption" style={{ margin: "4px 0 0" }}>
                  Xem lại sau: mục {e.kind === "ADVANCE" ? "Ứng và công nợ › Ứng tiền › Ứng tiền công việc" : ["RECEIVABLE", "PAYABLE"].includes(e.kind) ? "Ứng và công nợ › Công nợ" : e.kind === "PAYROLL" ? "Ứng và công nợ › Trả lương" : "Thu chi"}, tìm theo nội dung “{e.title}”.
                </p>
                <div className="flex flex-wrap gap-2" style={{ marginTop: 8 }}>
                  <button type="button" className={`${buttonStyle} acct-btn--sm`} disabled={busy} onClick={() => startForm(e.kind)}>{FORM_TITLE[e.kind] ?? "Ghi khoản"} khác</button>
                  <button type="button" className={`${buttonStyle} acct-btn--sm acct-btn--ghost`} disabled={busy} onClick={() => { closeDialog(); switchModule("overview"); }}>Về Cần xử lý</button>
                </div>
              </div>
            )}
            <section className="acct-card acct-card--tight" style={{ background: "var(--calm-canvas)" }}>
              <div className="acct-metrics">
                <Metric label="Trạng thái hồ sơ" value={recordState(e).label} />
                <Metric label="Giá trị hồ sơ" value={money(e.amount)} />
                <Metric label={`Đã ${payVerb(e.kind)}`} value={money(e.paid)} />
                <Metric
                  label={
                    e.kind === "ADVANCE"
                      ? "Ứng còn phải quyết toán"
                      : `Còn phải ${payVerb(e.kind)}`
                  }
                  value={money(balance(e))}
                />
              </div>
              <div style={{ marginTop: 12 }}>
                <FourStatusBar entry={e} />
              </div>
              {(() => {
                const step = nextStep({ ...e, actor, spend, pendingAdjustmentsMine: detail.adjustments.filter((a) => a.status === "SUBMITTED" && a.requestedBy === actor).length });
                return (
                  <p className="acct-info" style={{ marginTop: 12 }}>
                    <strong>Bước tiếp theo{step.who === "YOU" ? " (việc của bạn)" : step.who === "OTHER" ? " (người khác làm)" : ""}:</strong>{" "}
                    {step.text}
                  </p>
                );
              })()}
              <div style={{ marginTop: 12 }}><GuidePanel topicId="entry-detail" /></div>
              <p className="acct-caption">
                Người lập: {e.creatorName}. “Ghi nhận” là đưa khoản này vào sổ; “Ghi đã {payVerb(e.kind)}” là ghi lại tiền đã thực sự đi hoặc về bên ngoài hệ thống; “Đối chiếu” là kiểm tra lại số còn lại.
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
                    {!!detail.goods?.length && (
                      <Info label="Hàng hóa" value={detail.goods.map((g) => `${g.name}: ${Number(g.quantity).toLocaleString("vi-VN", { maximumFractionDigits: 3 })} ${g.unit} × ${money(g.unitPrice)} = ${money(g.amount)}`).join("; ")} />
                    )}
                    <Info
                      label="Kho / công trình"
                      value={e.workplace || "Chưa gắn"}
                    />
                    <ContractLine entry={e} onChanged={() => void openDetail(e.id, "INFO")} />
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
                  {/* a checklist for before the record goes into the books: gone once it is recorded */}
                  {["DRAFT", "REJECTED", "SUBMITTED"].includes(e.status) && (<>
                  <h3 className="acct-h3" style={{ margin: "16px 0 8px" }}>
                    {e.kind === "PAYROLL" ? "Kiểm tra trước khi gửi duyệt" : "Kiểm tra trước khi ghi nhận"}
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
                      {e.kind === "PAYROLL" ? "Có chứng từ hoặc lý do chưa có; người duyệt vẫn phải kiểm tra nội dung." : "Có chứng từ, hoặc đã ghi lý do chưa có."}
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
                      {e.kind === "PAYROLL" ? "Có người khác duyệt trước khi ghi tiền." : "Đã ghi nhận vào sổ trước khi ghi tiền."}
                    </Checklist>
                  </ul>
                  </>)}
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
                    Tối đa 5 tệp JPG/PNG/PDF, mỗi tệp 2 MB. Chỉ kế toán và chủ công ty
                    mở được tệp; thêm tệp cũng được ghi lịch sử.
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
                        accept={PHOTO_ACCEPT}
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
                    dịch/số phiếu trước khi thêm; không ghi lại ở Thu chi.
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
                          <p className="acct-warn" style={{ marginTop: 8, fontSize: 13 }}>
                            Đã có bút toán đối ứng; giữ dòng gốc để kiểm tra.
                          </p>
                        )}
                        {!m.reversed && m.kind !== "REVERSAL" && (
                          <button
                            type="button"
                            disabled={busy}
                            className="acct-link"
                            style={{ marginTop: 8, fontSize: 13 }}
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
                                style={{ marginTop: 8, fontSize: 13 }}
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
                    Thao tác nào cũng được ghi vào Lịch sử của hồ sơ.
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
                        {spend === "ASK" && (
                          <>
                            <p className="acct-warn" style={{ width: "100%" }}>
                              Khoản chi trên {spendLimit ? limitLabel(spendLimit) : "mức phải duyệt"}: bấm Xin chi để chủ công ty duyệt trước khi chi.
                            </p>
                            <button type="button" disabled={busy} className={primaryStyle} onClick={act.ask}>
                              Xin chi
                            </button>
                          </>
                        )}
                        {e.kind !== "PAYROLL" && spend !== "ASK" && (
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
                    {e.status === "SUBMITTED" && spend === "WAIT_OWNER" && (
                      <p className="acct-warn" style={{ width: "100%" }}>
                        {isMaker ? "Đã xin chi. Đang chờ chủ công ty duyệt hoặc từ chối." : "Khoản xin chi trên mức: chỉ chủ công ty duyệt hoặc từ chối."}
                      </p>
                    )}
                    {e.status === "SUBMITTED" && spend === "OWNER_DECIDES" && (
                      <>
                        <button type="button" disabled={busy} className={primaryStyle} onClick={act.approveSpend}>
                          Duyệt chi
                        </button>
                        <button type="button" disabled={busy} className={buttonStyle} onClick={act.refuseSpend}>
                          Từ chối
                        </button>
                      </>
                    )}
                    {e.status === "SUBMITTED" && !spend &&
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
                incoming={isIncoming(e.kind)}
                onRead={(fields, version, doc) => {
                  setAction((current) =>
                    current && {
                      ...current,
                      payload: { ...current.payload, ...fields, version },
                    },
                  );
                  // Không gọi openDetail: nó chuyển về màn chi tiết và đóng form ghi tiền.
                  setDetail(
                    (d) =>
                      d && {
                        ...d,
                        entry: { ...d.entry, version, documents: d.entry.documents + (d.documents.some((x) => x.id === doc.id) ? 0 : 1) },
                        documents: d.documents.some((x) => x.id === doc.id) ? d.documents : [...d.documents, doc],
                      },
                  );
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
                            {NO_BANK_ACCOUNT} Chủ công ty khai báo tài khoản ở{" "}
                            <Link href="/accounting/accounts" className="acct-link">Thiết lập › Tài khoản & quỹ</Link>. Nếu trả bằng tiền mặt, chọn Tiền mặt ở trên.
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
                  <Field label="Số phiếu / mã giao dịch (không bắt buộc, để trống hệ thống tự đánh số)">
                    <input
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
                        if (!isAccountingOwner(role))
                          return (
                            <p className="acct-caption" style={{ marginTop: 6 }}>
                              Không bắt buộc. Chủ công ty dùng số này để đối chiếu với sổ quỹ.
                            </p>
                          );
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
                  <Field label="Chưa có chứng từ chi phí? Ghi lý do (cần nếu tab Chứng từ chưa có tệp)">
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
                  required={noteRequired(action)}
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
                {noteRequired(action) ? <p className="acct-hint">Bắt buộc với loại thao tác này.</p> : <p className="acct-hint">Không bắt buộc.</p>}
              </Field>
            </div>
            <p className="acct-caption" style={{ marginBottom: 12 }}>
              {prefilledHint(action.type, action.payload.decision)}
            </p>
            <fieldset className="acct-fieldset" style={{ marginBottom: 16 }}>
              <legend>
                Xác nhận
              </legend>
              {/* One confirmation instead of two: it says exactly what is being confirmed for this action. */}
              <label className="acct-check">
                <input
                  required
                  type="checkbox"
                  checked={checked && checkedMoney}
                  onChange={(event) => {
                    setChecked(event.target.checked);
                    setCheckedMoney(event.target.checked);
                  }}
                />
                <span>
                  {action.type === "payment" || action.type === "settlement"
                    ? `Tôi đã kiểm tra người liên quan, số tiền và chứng từ; khoản tiền này đã thực sự ${action.type === "settlement" ? "được quyết toán hoặc trả lại" : payVerb(e.kind)}.`
                    : "Tôi đã kiểm tra thông tin, số tiền và chứng từ của hồ sơ này."}
                </span>
              </label>
            </fieldset>
            {/* the server's answer sits next to the button that was pressed, not at the top of a long form */}
            {error && (
              <p role="alert" className="acct-alert" style={{ marginBottom: 12 }}>
                {error}
              </p>
            )}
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
/**
 * Whether the note of an action must be filled (the same rules as before, plus: a payment's note is optional, as on the server).
 * Rejecting, cancelling, restoring and re-reading payroll always need a reason.
 */
function noteRequired(a: { type: string; payload: Record<string, string | number> }): boolean {
  if (a.type === "payment") return false;
  if (a.type !== "transition") return true;
  return ["REJECT", "CANCEL", "RESTORE", "REFRESH_PAYROLL"].includes(String(a.payload.action));
}

/** The title of the entry form, in the words of the job (the kind can still be changed inside the form). */
const FORM_TITLE: Record<string, string> = {
  EXPENSE: "Ghi khoản chi", INCOME: "Ghi khoản thu", ADVANCE: "Ứng tiền công việc", RECEIVABLE: "Ghi khoản phải thu", PAYABLE: "Ghi khoản phải trả",
  PAYROLL: "Lập hồ sơ trả lương", TRANSFER_OUT: "Ghi chuyển tiền đi", TRANSFER_IN: "Ghi tiền chuyển về",
};

/** What each job screen shows first: open advances and open debts are listed from every month, not only this one. */
const DEFAULT_FILTER: Partial<Record<Module, keyof typeof filters>> = { advances: "SETTLEMENT", debts: "PAYMENT" };

/** The buttons at the top of each job screen: the first one is the usual job. */
const MODULE_STARTS: Partial<Record<Module, { kind: string; label: string }[]>> = {
  cash: [{ kind: "EXPENSE", label: "Ghi khoản chi" }, { kind: "INCOME", label: "Ghi khoản thu" }],
  advances: [{ kind: "ADVANCE", label: "Ứng tiền công việc" }],
  debts: [{ kind: "PAYABLE", label: "Ghi khoản phải trả" }, { kind: "RECEIVABLE", label: "Ghi khoản phải thu" }],
};
const LIST_TITLE: Partial<Record<Module, string>> = {
  cash: "Các khoản thu, chi",
  advances: "Các khoản ứng tiền công việc",
  debts: "Các khoản công nợ",
  payroll: "Hồ sơ trả lương",
};
const GUIDE_KEY = (m: Module) => `acct-guide-open-${m}`;

/** "Cách làm" of a job screen: open the first time, then folded (the person can open it again at any time). */
function ModuleGuide({ module, steps }: { module: Module; steps: string[] }) {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    try { setOpen(window.localStorage.getItem(GUIDE_KEY(module)) !== "seen"); } catch { setOpen(true); }
  }, [module]);
  if (!steps.length || open === null) return null;
  return (
    <details
      className="acct-details acct-card acct-card--tight"
      open={open}
      onToggle={(event) => {
        const isOpen = (event.target as HTMLDetailsElement).open;
        setOpen(isOpen);
        if (!isOpen) try { window.localStorage.setItem(GUIDE_KEY(module), "seen"); } catch { /* shown again next time */ }
      }}
    >
      <summary>Cách làm (bấm để {open ? "thu gọn" : "xem"})</summary>
      <ol className="acct-howto" aria-label="Các bước làm">
        {steps.map((step, index) => (
          <li key={step}>
            <span className="acct-step-no" aria-hidden="true">{index + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}

/** The few figures that matter on each job screen, from GET /accounting/summary (books only: never a bank balance). */
function ModuleFigures({ module, summary, cashIn, cashOut, month }: { module: Module; summary: Summary; cashIn: bigint; cashOut: bigint; month: string }) {
  const m = month.split("-").reverse().join("/");
  const tiles: { label: string; value: string; note?: string; accent?: keyof typeof METRIC_ICON }[] =
    module === "cash"
      ? [
          { label: `Đã thu trong tháng ${m}`, value: money(cashIn), note: "Tiền mặt và chuyển khoản đã ghi", accent: "green" },
          { label: `Đã chi trong tháng ${m}`, value: money(cashOut), note: "Tiền mặt và chuyển khoản đã ghi", accent: "orange" },
          { label: "Chưa thu/chi xong", value: `${summary.open.payment} khoản`, note: "Đã ghi nhận, còn tiền chưa ghi" },
        ]
      : module === "advances"
        ? [
            { label: "Tạm ứng chưa quyết toán", value: money(summary.open.advanceBalance), note: "Tất cả các tháng", accent: "violet" },
          ]
        : module === "debts"
          ? [
              { label: "Công ty còn phải trả", value: money(summary.open.payable), note: "Đã ghi nhận, tất cả các tháng", accent: "amber" },
              { label: "Khách còn phải trả công ty", value: money(summary.open.receivable), note: "Đã ghi nhận, tất cả các tháng", accent: "blue" },
              { label: "Quá hạn", value: `${summary.open.overdue} khoản`, note: summary.open.overdue ? "Bấm bộ lọc “Quá hạn” để xem" : "Không có khoản quá hạn" },
            ]
          : [];
  if (!tiles.length) return null;
  return (
    <div className="acct-metrics" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
      {tiles.map((t) => <Metric key={t.label} label={t.label} value={t.value} note={t.note} accent={t.accent} />)}
    </div>
  );
}

const METRIC_ICON = { green: ArrowDownLeft, orange: ArrowUpRight, blue: HandCoins, amber: Receipt, violet: Wallet } as const;
function Metric({ label, value, note, accent }: { label: string; value: string; note?: string; accent?: keyof typeof METRIC_ICON }) {
  const Icon = accent ? METRIC_ICON[accent] : null;
  return (
    <div className="acct-metric" data-accent={accent}>
      {Icon && <span className="acct-metric-icon" aria-hidden="true"><Icon size={18} strokeWidth={2} /></span>}
      <p className="acct-metric-label" style={{ margin: 0 }}>{label}</p>
      <p className="acct-metric-value" style={{ margin: "8px 0 0" }}>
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
