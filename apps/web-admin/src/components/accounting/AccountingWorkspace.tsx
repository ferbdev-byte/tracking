"use client";
import "./accounting.css";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import HistoryTrail from "./HistoryTrail";
import ReceiptScan from "./ReceiptScan";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import {
  ArrowLeft,
  Check,
  FileText,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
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
} from "./types";
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Draft = {
  id: string;
  kind: string;
  title: string;
  party: string;
  category: string;
  workplace: string;
  amount: string;
  date: string;
  dueDate: string;
  note: string;
  missingDocumentReason: string;
  payrollSlipId: string;
};
const blank = (kind: string): Draft => ({
  id: crypto.randomUUID(),
  kind,
  title: "",
  party: "",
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
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Chưa xử lý được. Tải lại để kiểm tra.";
export default function AccountingWorkspace() {
  const [allowed, setAllowed] = useState<boolean | null>(null),
    [actor, setActor] = useState("");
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
    [formStep, setFormStep] = useState(0);
  const [action, setAction] = useState<Action | null>(null),
    [cashbookBalance, setCashbookBalance] = useState<string | null>(null),
    [checked, setChecked] = useState(false),
    [checkedMoney, setCheckedMoney] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    listSequence = useRef(0),
    detailSequence = useRef(0),
    authGeneration = useRef(0);
  const [historyOffset, setHistoryOffset] = useState(200);
  const currentModule = modules.find((m) => m.id === module)!;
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
        throw Error(body.error || "Chưa xử lý được. Tải lại để kiểm tra.");
      }
      return res;
    },
    [],
  );
  useEffect(() => {
    let active = true;
    const reset = () => {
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
    if (!user || !["ACCOUNTANT", "SUPER_ADMIN", "IT"].includes(user.role))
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
  useEffect(() => {
    if (mode === "closed") dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [mode]);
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
  };
  const startEdit = () => {
    if (!detail) return;
    const e = detail.entry;
    setDraft({
      id: e.id,
      kind: e.kind,
      title: e.title,
      party: e.party,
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
    setCashbookBalance(null);
    if (type === "payment" || type === "settlement")
      request("/cashbook/balance")
        .then((res) => res.json())
        .then((data) => setCashbookBalance(data.balance ?? null))
        .catch(() => setCashbookBalance(null));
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
      const body = editing
        ? { ...draft, version: detail!.entry.version }
        : draft;
      const res = await request(editing ? `/entries/${draft.id}` : "/entries", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      const result = await res.json();
      setNotice(
        "Đã lưu bản nháp. Kiểm tra thông tin và chứng từ rồi gửi người khác duyệt.",
      );
      await load();
      await openDetail(editing ? draft.id : result.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function executeAction() {
    if (!action || !detail || !checked || !checkedMoney) return;
    setBusy(true);
    setError("");
    try {
      await request(`/entries/${detail.entry.id}/${action.path}`, {
        method: "POST",
        body: JSON.stringify(action.payload),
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
  if (allowed === null)
    return <p className="p-8 text-slate-300">Đang kiểm tra quyền kế toán…</p>;
  if (!allowed)
    return (
      <main className="p-8 text-slate-200">
        <h1 className="text-xl font-bold">Không có quyền truy cập</h1>
        <p className="mt-3 text-slate-400">
          Chỉ Kế toán, SUPER_ADMIN và IT được truy cập.
        </p>
        {error && (
          <p role="alert" className="mt-4 text-red-300">
            {error}
          </p>
        )}
      </main>
    );
  const e = detail?.entry,
    isMaker = e?.createdBy === actor,
    editable = e && isMaker && ["DRAFT", "REJECTED"].includes(e.status);
  const visibleFilters = (
    Object.keys(filters) as (keyof typeof filters)[]
  ).filter(
    (key) =>
      (key !== "SETTLEMENT" ||
        module === "overview" ||
        module === "advances") &&
      (key !== "OVERDUE" || module === "overview" || module === "debts"),
  );
  return (
    <main className="fp-accounting mx-auto max-w-[1500px] p-4 text-slate-100 md:p-7">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[.2em] text-orange-400">
            Finance desk · Kế toán nội bộ
          </p>
          <h1 className="text-3xl font-bold">
            {currentModule.label === "Tổng quan"
              ? "Không gian Kế toán"
              : currentModule.label}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
            {currentModule.description}
          </p>
        </div>
        <label className="text-xs text-slate-400">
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
          />
        </label>
      </header>
      <Link href="/accounting/guide" className={buttonStyle}>Hướng dẫn bằng hình ảnh</Link>
      <nav
        aria-label="Nghiệp vụ kế toán"
        className="mb-6 flex flex-wrap gap-2 border-b border-slate-700 pb-4"
      >
        <Link href="/accounting/bank" className={buttonStyle}>Ngân hàng & Đối soát</Link>
        <Link href="/accounting/cashbook" className={buttonStyle}>Sổ quỹ ACB</Link>
        {modules.map((item) => (
          <button
            key={item.id}
            disabled={busy}
            aria-pressed={module === item.id}
            onClick={() => switchModule(item.id)}
            className={module === item.id ? primaryStyle : buttonStyle}
          >
            {item.label}
          </button>
        ))}
        <button
          onClick={() => void load()}
          disabled={busy || loading}
          className={`${buttonStyle} ml-auto`}
        >
          <RefreshCw size={15} />
          Tải lại
        </button>
      </nav>
      {error && mode === "closed" && (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-red-800 bg-red-950/20 p-4 text-sm text-red-300"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mb-4 rounded-xl border border-emerald-800 bg-emerald-950/20 p-3 text-sm text-emerald-300"
        >
          {notice}
        </p>
      )}
      {module === "overview" ? (
        <>
          <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              [
                "Chờ duyệt",
                summary
                  ? String(summary.open.review + summary.open.adjustments)
                  : "—",
                "Hồ sơ và yêu cầu điều chỉnh",
                "REVIEW",
              ],
              [
                "Chờ thu / chi",
                summary ? String(summary.open.payment) : "—",
                "Đã duyệt, còn tiền chưa ghi nhận",
                "PAYMENT",
              ],
              [
                "Ứng chưa quyết toán",
                summary ? money(summary.open.advanceBalance) : "—",
                "Tính cả khoản ứng từ kỳ trước",
                "SETTLEMENT",
              ],
              [
                "Nợ quá hạn",
                summary ? String(summary.open.overdue) : "—",
                "Phải thu / phải trả còn mở",
                "OVERDUE",
              ],
            ].map(([label, value, hint, key]) => (
              <button
                key={key}
                disabled={busy}
                onClick={() => {
                  setFilter(key as keyof typeof filters);
                  setPage(0);
                }}
                className="rounded-2xl border border-slate-700 bg-[#131d29] p-5 text-left hover:border-orange-500"
              >
                <p className="text-xs text-slate-400">{label}</p>
                <p className="my-3 text-2xl font-bold text-orange-200">
                  {value}
                </p>
                <p className="text-xs leading-5 text-slate-500">{hint} →</p>
              </button>
            ))}
          </section>
          <section className="mb-6 grid gap-4 rounded-2xl border border-slate-700 p-5 md:grid-cols-4">
            <Metric
              label="Thu ghi sổ trong kỳ"
              value={summary ? money(cashTotal("IN")) : "—"}
            />
            <Metric
              label="Chi ghi sổ trong kỳ"
              value={summary ? money(cashTotal("OUT")) : "—"}
            />
            <Metric
              label="Phải thu đã duyệt · mọi kỳ"
              value={summary ? money(summary.open.receivable) : "—"}
            />
            <Metric
              label="Phải trả đã duyệt · mọi kỳ"
              value={summary ? money(summary.open.payable) : "—"}
            />
            <p className="text-xs leading-5 text-slate-500 md:col-span-4">
              Số ghi sổ sau điều chỉnh; không phải số dư ngân hàng, lợi nhuận
              hoặc báo cáo thuế. Quyết toán chi phí từ tiền ứng không tạo thêm
              một lần chi.
            </p>
          </section>
        </>
      ) : (
        <ol
          className="mb-6 grid gap-2 rounded-2xl border border-slate-700 bg-[#101925] p-4 sm:grid-cols-5"
          aria-label="Các bước vận hành"
        >
          {currentModule.steps.map((step, index) => (
            <li
              key={step}
              className="flex items-start gap-2 text-xs leading-5 text-slate-300"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500/15 font-bold text-orange-300">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      )}
      {module === "payroll" && (
        <section className="mb-6 rounded-2xl border border-slate-700 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                Phiếu lương đã phát hành ·{" "}
                {month.split("-").reverse().join("/")}
              </h2>
              <p className="mt-2 text-xs text-slate-400">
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
            <div className="mt-4 divide-y divide-slate-800">
              {sources.map((source) => (
                <div
                  key={source.id}
                  className="flex flex-wrap items-center gap-3 py-3"
                >
                  <div className="mr-auto">
                    <p className="text-sm font-semibold">{source.party}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {source.employeeCode?.toUpperCase()} · {source.name}
                    </p>
                  </div>
                  <p className="text-sm font-semibold">
                    {money(source.amount)}
                  </p>
                  <button
                    className={buttonStyle}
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
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-5 text-sm text-slate-500">
              Chưa có phiếu đã phát hành trong kỳ. Hãy hoàn tất Công & Lương
              trước.
            </p>
          )}
          <p className="mt-3 text-xs text-slate-500">
            Hiển thị tối đa 500 phiếu nguồn/kỳ. Phiếu đã gửi về app chưa đồng
            nghĩa với đã trả lương.
          </p>
        </section>
      )}
      <section className="overflow-hidden rounded-2xl border border-slate-700">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-700 bg-[#131d29] p-4">
          <div className="mr-auto">
            <h2 className="font-semibold">
              {module === "overview"
                ? "Hồ sơ cần tra cứu / xử lý"
                : `Hồ sơ ${currentModule.label.toLowerCase()}`}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {filter === "ALL"
                ? "Ngày lập hồ sơ trong kỳ đang chọn"
                : "Khoản còn mở từ mọi kỳ, không bỏ sót kỳ trước"}
            </p>
          </div>
          <input
            aria-label="Tìm hồ sơ kế toán"
            placeholder="Tìm người, nội dung, công trình…"
            maxLength={100}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className={`${inputStyle} mt-0 max-w-xs`}
          />
          {module !== "payroll" && (
            <button
              disabled={busy}
              className={primaryStyle}
              onClick={() => startForm()}
            >
              <Plus size={16} />
              Lập hồ sơ
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2 border-b border-slate-800 p-3">
          {visibleFilters.map((key) => (
            <button
              key={key}
              disabled={busy}
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(0);
              }}
              className={`rounded-lg px-3 py-2 text-xs ${filter === key ? "bg-orange-500/15 font-semibold text-orange-300" : "text-slate-400 hover:bg-slate-800"}`}
            >
              {filters[key]}
            </button>
          ))}
        </div>
        {loading && (
          <p role="status" className="p-4 text-sm text-slate-400">
            Đang tải hồ sơ…
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0c131d] text-xs text-slate-500">
              <tr>
                {[
                  "Hồ sơ / đối tượng",
                  "Giá trị / đã thu chi",
                  "Quy trình",
                  "Còn lại / hạn",
                  "",
                ].map((title, i) => (
                  <th key={i} className="p-4 font-medium">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-slate-800 hover:bg-slate-800/30"
                >
                  <td className="max-w-xs p-4">
                    <p className="font-semibold">{row.title}</p>
                    <p className="mt-1 text-xs text-slate-400">{row.party}</p>
                    <p className="mt-2 text-[11px] text-slate-500">
                      {kinds[row.kind]} · {dateLabel(row.date)} ·{" "}
                      {row.documents} chứng từ
                    </p>
                  </td>
                  <td className="whitespace-nowrap p-4">
                    <p className="font-semibold">{money(row.amount)}</p>
                    <p className="mt-2 text-xs text-slate-400">
                      Đã thu/chi: {money(row.paid)}
                    </p>
                  </td>
                  <td className="p-4">
                    <span
                      className={`inline-block rounded-lg px-2 py-1 text-xs ${row.status === "APPROVED" ? "bg-emerald-500/10 text-emerald-300" : row.status === "REJECTED" ? "bg-red-500/10 text-red-300" : "bg-orange-500/10 text-orange-300"}`}
                    >
                      {statuses[row.status]}
                    </span>
                    <p className="mt-2 text-xs text-slate-500">
                      {paymentLabel(row)}
                    </p>
                    {row.pendingAdjustments > 0 && (
                      <p className="mt-1 text-xs text-orange-300">
                        Có điều chỉnh chờ duyệt
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap p-4">
                    <p className="font-semibold">{money(balance(row))}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      {row.kind === "ADVANCE"
                        ? "Ứng đã chi chưa quyết toán"
                        : `Hạn: ${dateLabel(row.dueDate)}`}
                    </p>
                  </td>
                  <td className="p-4">
                    <button
                      disabled={busy}
                      className="whitespace-nowrap text-sm font-semibold text-orange-400"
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
        {!loading && !rows.length && (
          <div className="p-10 text-center">
            <FileText className="mx-auto mb-3 text-slate-600" size={30} />
            <h3 className="font-semibold">Chưa có hồ sơ phù hợp</h3>
            <p className="mt-2 text-sm text-slate-500">
              Chọn nghiệp vụ để lập hồ sơ hoặc đổi kỳ / trạng thái để tra cứu.
            </p>
          </div>
        )}
        <div className="flex items-center justify-between gap-3 border-t border-slate-800 p-3 text-xs text-slate-500">
          <p>Trang {page + 1} · 50 hồ sơ/trang</p>
          <div className="flex gap-2">
            <button
              disabled={!page || busy || loading}
              className={buttonStyle}
              onClick={() => setPage(page - 1)}
            >
              Trước
            </button>
            <button
              disabled={!hasMore || busy || loading}
              className={buttonStyle}
              onClick={() => setPage(page + 1)}
            >
              Sau
            </button>
          </div>
        </div>
      </section>
      <div className="mt-5 flex items-start gap-2 text-xs leading-5 text-slate-500">
        <ShieldCheck size={16} className="shrink-0 text-emerald-500" />
        <p>
          Người lập không tự duyệt. Khoản đã ghi tiền được khóa; sai sót phải
          lập yêu cầu điều chỉnh có người khác duyệt. Chuyển tiền vẫn thực hiện
          thủ công bên ngoài hệ thống.
        </p>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="accounting-dialog-title"
        onCancel={(event) => {
          if (busy) event.preventDefault();
          else closeDialog();
        }}
        className="m-auto max-h-[92vh] w-[min(1150px,96vw)] overflow-y-auto rounded-2xl border border-slate-600 bg-[#111b28] p-0 text-slate-100 shadow-2xl backdrop:bg-black/75"
      >
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-700 bg-[#111b28] px-5 py-4">
          {mode !== "detail" && detail && (
            <button
              disabled={busy}
              aria-label="Quay lại hồ sơ"
              onClick={() => setMode("detail")}
              className={buttonStyle}
            >
              <ArrowLeft size={16} />
            </button>
          )}
          <div className="mr-auto">
            <p className="text-[10px] uppercase tracking-widest text-orange-400">
              {mode === "form"
                ? "Lập & kiểm tra thông tin"
                : mode === "action"
                  ? "Kiểm tra trước khi xác nhận"
                  : e
                    ? kinds[e.kind]
                    : "Hồ sơ kế toán"}
            </p>
            <h2 id="accounting-dialog-title" className="mt-1 text-lg font-bold">
              {mode === "form"
                ? editing
                  ? "Sửa bản nháp"
                  : "Lập hồ sơ nghiệp vụ"
                : mode === "action"
                  ? action?.title
                  : e?.title}
            </h2>
          </div>
          <button
            disabled={busy}
            onClick={closeDialog}
            aria-label="Đóng hồ sơ"
            className={buttonStyle}
          >
            <X size={18} />
          </button>
        </header>
        {error && mode !== "closed" && (
          <p
            role="alert"
            className="m-5 rounded-xl border border-red-800 bg-red-950/30 p-3 text-sm text-red-300"
          >
            {error}
          </p>
        )}
        {mode === "form" && draft && (
          <form
            className="p-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (formStep === 0) setFormStep(1);
              else void saveDraft();
            }}
          >
            <div className="mb-5 flex gap-3 text-xs">
              <span
                className={
                  formStep === 0 ? "text-orange-300" : "text-slate-500"
                }
              >
                1. Thông tin nghiệp vụ
              </span>
              <span>→</span>
              <span
                className={
                  formStep === 1 ? "text-orange-300" : "text-slate-500"
                }
              >
                2. Kiểm tra & lưu nháp
              </span>
              <span>→ 3. Chứng từ & gửi duyệt</span>
            </div>
            {formStep === 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nghiệp vụ">
                  <select
                    value={draft.kind}
                    disabled={editing || draft.kind === "PAYROLL"}
                    onChange={(event) =>
                      setDraft({ ...draft, kind: event.target.value })
                    }
                    className={inputStyle}
                  >
                    {Object.entries(kinds)
                      .filter(
                        ([key]) =>
                          key !== "PAYROLL" || draft.kind === "PAYROLL",
                      )
                      .map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="Ngày lập hồ sơ">
                  <input
                    type="date"
                    required
                    value={draft.date}
                    onChange={(event) =>
                      setDraft({ ...draft, date: event.target.value })
                    }
                    className={inputStyle}
                  />
                </Field>
                {[
                  ["title", "Nội dung", 200],
                  ["party", "Người / đơn vị liên quan", 200],
                  ["amount", "Số tiền đề nghị / nghĩa vụ (VND)", 12],
                  ["category", "Nhóm thu / chi", 100],
                  ["workplace", "Kho / công trình (tùy chọn)", 200],
                ].map(([key, label, max]) => (
                  <Field key={key} label={String(label)}>
                    <input
                      required={
                        !["workplace", "category"].includes(String(key))
                      }
                      disabled={
                        draft.kind === "PAYROLL" &&
                        ["title", "party", "amount"].includes(String(key))
                      }
                      inputMode={key === "amount" ? "numeric" : "text"}
                      pattern={
                        key === "amount" ? "[1-9][0-9]{0,11}" : undefined
                      }
                      maxLength={Number(max)}
                      value={draft[key as keyof Draft]}
                      onChange={(event) =>
                        setDraft({ ...draft, [key]: event.target.value })
                      }
                      className={inputStyle}
                    />
                    {key === "amount" && (
                      <p className="mt-2 text-xs text-orange-300">
                        {/^[1-9]\d{0,11}$/.test(draft.amount)
                          ? money(draft.amount)
                          : "Nhập số nguyên VND, không dấu phân cách."}
                      </p>
                    )}
                  </Field>
                ))}
                {["RECEIVABLE", "PAYABLE"].includes(draft.kind) && (
                  <Field label="Hạn thanh toán">
                    <input
                      required
                      type="date"
                      value={draft.dueDate}
                      onChange={(event) =>
                        setDraft({ ...draft, dueDate: event.target.value })
                      }
                      className={inputStyle}
                    />
                  </Field>
                )}
                <Field label="Nội dung / lý do / điều kiện thanh toán">
                  <textarea
                    maxLength={2000}
                    value={draft.note}
                    onChange={(event) =>
                      setDraft({ ...draft, note: event.target.value })
                    }
                    className={inputStyle}
                  />
                </Field>
                <Field label="Lý do chưa có chứng từ (nếu có)">
                  <textarea
                    maxLength={500}
                    value={draft.missingDocumentReason}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        missingDocumentReason: event.target.value,
                      })
                    }
                    className={inputStyle}
                  />
                </Field>
              </div>
            ) : (
              <section className="rounded-2xl border border-orange-500/40 bg-orange-500/5 p-5">
                <h3 className="mb-4 font-semibold">Kiểm tra bản nháp</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Metric label="Nghiệp vụ" value={kinds[draft.kind]} />
                  <Metric label="Đối tượng" value={draft.party} />
                  <Metric
                    label="Số tiền"
                    value={
                      /^[1-9]\d{0,11}$/.test(draft.amount)
                        ? money(draft.amount)
                        : "Số tiền chưa hợp lệ"
                    }
                  />
                  <Metric
                    label="Ngày / hạn"
                    value={`${dateLabel(draft.date)} · ${dateLabel(draft.dueDate)}`}
                  />
                  <Metric label="Nội dung" value={draft.title} />
                  <Metric
                    label="Kho / công trình"
                    value={draft.workplace || "Chưa gắn"}
                  />
                </div>
                <p className="mt-5 text-sm leading-6 text-slate-400">
                  Lưu xong là{" "}
                  <strong className="text-slate-200">bản nháp</strong>, chưa
                  duyệt và chưa ghi nhận tiền. Bạn bổ sung chứng từ, kiểm tra
                  rồi gửi người khác duyệt ở bước kế tiếp.
                </p>
              </section>
            )}
            <footer className="mt-6 flex justify-between gap-3 border-t border-slate-700 pt-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => (formStep ? setFormStep(0) : setMode("closed"))}
                className={buttonStyle}
              >
                {formStep ? "Sửa thông tin" : "Hủy thao tác"}
              </button>
              <button disabled={busy} className={primaryStyle} type="submit">
                {busy
                  ? "Đang lưu…"
                  : formStep
                    ? "Lưu nháp & tiếp tục kiểm tra"
                    : "Tiếp tục kiểm tra →"}
              </button>
            </footer>
          </form>
        )}
        {mode === "detail" && detail && e && (
          <>
            <section className="grid gap-3 border-b border-slate-700 bg-[#0e1722] p-5 sm:grid-cols-4">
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
              <p className="text-xs text-slate-500 sm:col-span-4">
                Người lập: {e.creatorName} · Phiên bản {e.version} ·{" "}
                {paymentLabel(e)} ·{" "}
                {e.reconciledVersion === e.version
                  ? "Đã đối chiếu phiên bản này"
                  : "Cần đối chiếu khi hoàn tất / phát sinh tiền"}
              </p>
            </section>
            <nav
              aria-label="Chi tiết hồ sơ"
              className="flex flex-wrap gap-2 border-b border-slate-700 px-5 py-3"
            >
              {[
                ["INFO", "Thông tin & kiểm tra"],
                ["DOCUMENTS", `Chứng từ (${detail.documents.length})`],
                ["MONEY", "Thanh toán / quyết toán"],
                ["ADJUSTMENTS", `Điều chỉnh (${e.pendingAdjustments})`],
                ["HISTORY", "Lịch sử"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  className={`rounded-lg px-3 py-2 text-xs ${detailTab === key ? "bg-orange-500/15 font-semibold text-orange-300" : "text-slate-400"}`}
                  onClick={() => setDetailTab(key)}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className="grid gap-5 p-5 lg:grid-cols-[1fr_270px]">
              <section className="min-w-0">
                {detailTab === "INFO" && (
                  <>
                    <div className="grid gap-5 rounded-2xl border border-slate-700 p-5 sm:grid-cols-2">
                      <Metric label="Nội dung" value={e.title} />
                      <Metric label="Đối tượng" value={e.party} />
                      <Metric label="Nhóm" value={e.category} />
                      <Metric
                        label="Kho / công trình"
                        value={e.workplace || "Chưa gắn"}
                      />
                      <Metric label="Ngày lập" value={dateLabel(e.date)} />
                      <Metric
                        label="Hạn thanh toán"
                        value={dateLabel(e.dueDate)}
                      />
                      <Metric label="Ghi chú" value={e.note || "—"} />
                      <Metric
                        label="Chứng từ còn thiếu"
                        value={
                          e.missingDocumentReason || "Không khai báo thiếu"
                        }
                      />
                    </div>
                    <h3 className="mb-3 mt-6 font-semibold">
                      Kiểm tra trước khi gửi / duyệt
                    </h3>
                    <ul className="space-y-3 text-sm text-slate-300">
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
                      <p className="mt-5 rounded-xl border border-red-900 p-3 text-sm text-red-300">
                        Hồ sơ đã được trả lại. Xem lý do tại Lịch sử, sửa bản
                        nháp rồi gửi duyệt lại.
                      </p>
                    )}
                  </>
                )}
                {detailTab === "DOCUMENTS" && (
                  <>
                    <h3 className="font-semibold">Chứng từ của hồ sơ</h3>
                    <p className="my-3 text-xs leading-5 text-slate-400">
                      Tối đa 5 tệp JPG/PNG/PDF, mỗi tệp 2 MB. Tệp chỉ tải qua
                      API có quyền; thêm tệp cũng được ghi lịch sử.
                    </p>
                    <div className="space-y-3">
                      {detail.documents.map((doc) => (
                        <button
                          key={doc.id}
                          disabled={busy}
                          onClick={() => void download(doc)}
                          className={`${buttonStyle} w-full justify-start`}
                        >
                          <FileText size={17} />
                          <span className="break-all">{doc.name}</span>
                          <span className="ml-auto">Tải ↓</span>
                        </button>
                      ))}
                    </div>
                    {!detail.documents.length && (
                      <p className="my-5 text-sm text-slate-500">
                        Chưa có chứng từ. Bổ sung tệp hoặc ghi lý do thiếu trong
                        thông tin hồ sơ.
                      </p>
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
                          className={`${inputStyle} file:mr-3 file:rounded-lg file:border-0 file:bg-orange-500/15 file:px-3 file:py-2 file:text-orange-300`}
                        />
                      </Field>
                    )}
                  </>
                )}
                {detailTab === "MONEY" && (
                  <>
                    <h3 className="mb-3 font-semibold">
                      Từng lần thu / chi tiền
                    </h3>
                    <p className="mb-4 text-xs leading-5 text-slate-400">
                      Mỗi dòng là một lần đã thực hiện. Đối chiếu mã giao
                      dịch/số phiếu trước khi thêm; không ghi lại ở Thu & Chi.
                    </p>
                    <div className="space-y-3">
                      {detail.movements.map((m) => (
                        <article
                          key={m.id}
                          className="rounded-xl border border-slate-700 p-4"
                        >
                          <div className="flex flex-wrap justify-between gap-2">
                            <strong
                              className={
                                m.kind === "REVERSAL"
                                  ? "text-orange-300"
                                  : "text-slate-100"
                              }
                            >
                              {m.kind === "REVERSAL"
                                ? "Bút toán điều chỉnh"
                                : m.kind === "ADVANCE_RETURN"
                                  ? "Nhận hoàn ứng"
                                  : m.direction === "IN"
                                    ? "Đã thu"
                                    : "Đã chi"}{" "}
                              · {money(m.amount)}
                            </strong>
                            <span className="text-xs text-slate-500">
                              {dateLabel(m.date)}
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-5 text-slate-400">
                            {m.method === "BANK" ? "Chuyển khoản" : "Tiền mặt"}{" "}
                            · {m.reference} · {m.actorName}
                            <br />
                            {m.note}
                          </p>
                          {m.reversed && (
                            <p className="mt-2 text-xs text-orange-400">
                              Đã có bút toán đối ứng; giữ dòng gốc để kiểm tra.
                            </p>
                          )}
                          {!m.reversed && m.kind !== "REVERSAL" && (
                            <button
                              disabled={busy}
                              className="mt-3 text-xs text-orange-400"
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
                      <p className="my-5 text-sm text-slate-500">
                        Chưa ghi nhận dòng tiền nào.
                      </p>
                    )}
                    {e.kind === "ADVANCE" && (
                      <>
                        <div className="my-5 grid gap-3 rounded-xl border border-slate-700 p-4 sm:grid-cols-3">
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
                        <h3 className="mb-3 font-semibold">
                          Các khoản quyết toán / hoàn ứng
                        </h3>
                        {detail.settlements.map((s) => (
                          <article
                            key={s.id}
                            className="mb-3 rounded-xl border border-slate-700 p-4"
                          >
                            <p className="text-sm font-semibold">
                              {s.kind === "EXPENSE"
                                ? "Quyết toán chi phí"
                                : "Hoàn tiền"}{" "}
                              · {money(s.amount)}
                            </p>
                            <p className="mt-2 text-xs text-slate-400">
                              {dateLabel(s.date)} · {s.note} ·{" "}
                              {s.status === "VOIDED"
                                ? "Đã điều chỉnh"
                                : "Đã ghi nhận"}
                            </p>
                            {s.kind === "EXPENSE" &&
                              s.status === "RECORDED" && (
                                <button
                                  className="mt-3 text-xs text-orange-400"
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
                      </>
                    )}
                    <p className="mt-5 text-xs text-slate-500">
                      Hiển thị tối đa 200 dòng gần nhất mỗi nhóm; tổng tiền luôn
                      tính từ toàn bộ dòng hợp lệ.
                    </p>
                  </>
                )}
                {detailTab === "ADJUSTMENTS" && (
                  <>
                    <h3 className="mb-4 font-semibold">Yêu cầu điều chỉnh</h3>
                    {detail.adjustments.map((a) => (
                      <article
                        key={a.id}
                        className="mb-4 rounded-xl border border-slate-700 p-4"
                      >
                        <p className="text-xs text-orange-400">
                          {a.status === "SUBMITTED"
                            ? "Chờ người khác duyệt"
                            : a.status === "APPROVED"
                              ? "Đã duyệt điều chỉnh"
                              : "Đã từ chối"}
                        </p>
                        <p className="my-3 text-sm leading-6">{a.reason}</p>
                        <p className="text-xs text-slate-500">
                          Người đề nghị: {a.requesterName}
                          {a.decisionNote
                            ? ` · Kết quả: ${a.decisionNote}`
                            : ""}
                        </p>
                        {a.status === "SUBMITTED" &&
                          (a.requestedBy === actor ? (
                            <p className="mt-3 text-xs text-slate-400">
                              Bạn là người đề nghị, cần tài khoản khác duyệt.
                            </p>
                          ) : (
                            <div className="mt-4 flex flex-wrap gap-2">
                              <button
                                disabled={busy}
                                className={buttonStyle}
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
                                disabled={busy}
                                className={buttonStyle}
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
                      <p className="text-sm text-slate-500">
                        Chưa có yêu cầu. Nếu phát hiện sai, chọn “Đề nghị điều
                        chỉnh” ở dòng tiền hoặc khoản quyết toán.
                      </p>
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
              </section>
              <aside className="h-fit rounded-2xl border border-slate-700 bg-[#0d1622] p-4">
                <h3 className="mb-3 text-sm font-semibold">
                  Thao tác tiếp theo
                </h3>
                <div className="flex flex-col gap-3">
                  {editable && (
                    <>
                      <button
                        disabled={busy}
                        className={buttonStyle}
                        onClick={startEdit}
                      >
                        Sửa thông tin nháp
                      </button>
                      <button
                        disabled={busy}
                        className={primaryStyle}
                        onClick={() =>
                          startAction(
                            "transition",
                            "transition",
                            "Kiểm tra & gửi duyệt",
                            "Xác nhận đúng đối tượng, số tiền, hạn thanh toán và chứng từ. Gửi xong sẽ khóa sửa cho đến khi người duyệt trả lại.",
                            { action: "SUBMIT" },
                          )
                        }
                      >
                        Kiểm tra & gửi duyệt
                      </button>
                      <button
                        disabled={busy}
                        className={`${buttonStyle} text-red-300`}
                        onClick={() =>
                          startAction(
                            "transition",
                            "transition",
                            "Hủy bản nháp",
                            "Chỉ hủy hồ sơ chưa duyệt, chưa ghi tiền. Dữ liệu và lịch sử vẫn được giữ.",
                            { action: "CANCEL" },
                          )
                        }
                      >
                        Hủy bản nháp
                      </button>
                    </>
                  )}
                  {e.status === "SUBMITTED" &&
                    (isMaker ? (
                      <p className="text-sm leading-6 text-orange-300">
                        Đang chờ tài khoản khác duyệt. Bạn không được tự duyệt
                        hồ sơ này.
                      </p>
                    ) : (
                      <>
                        <button
                          disabled={busy}
                          className={primaryStyle}
                          onClick={() =>
                            startAction(
                              "transition",
                              "transition",
                              "Duyệt hồ sơ",
                              "Kiểm tra độc lập đối tượng, số tiền, hạn và nội dung chứng từ. Duyệt chưa phải xác nhận chuyển tiền.",
                              { action: "APPROVE" },
                            )
                          }
                        >
                          Kiểm tra & duyệt
                        </button>
                        <button
                          disabled={busy}
                          className={buttonStyle}
                          onClick={() =>
                            startAction(
                              "transition",
                              "transition",
                              "Trả lại bổ sung",
                              "Ghi rõ nội dung cần sửa để người lập kiểm tra và gửi lại.",
                              { action: "REJECT" },
                            )
                          }
                        >
                          Trả lại bổ sung
                        </button>
                      </>
                    ))}
                  {e.status === "APPROVED" && (
                    <>
                      {BigInt(e.remaining) > BigInt(0) && (
                        <button
                          disabled={busy}
                          className={primaryStyle}
                          onClick={() =>
                            startAction(
                              "payment",
                              "payments",
                              ["INCOME", "RECEIVABLE"].includes(e.kind)
                                ? "Ghi nhận tiền đã thu"
                                : "Ghi nhận tiền đã chi",
                              "Chỉ ghi sau khi tiền đã thực sự thu/chi. Có thể nhập một phần; kiểm tra mã giao dịch/số phiếu để tránh ghi trùng.",
                            )
                          }
                        >
                          Ghi nhận{" "}
                          {["INCOME", "RECEIVABLE"].includes(e.kind)
                            ? "đã thu"
                            : "đã chi"}{" "}
                          tiền
                        </button>
                      )}
                      {e.kind === "ADVANCE" &&
                        BigInt(e.advanceBalance) > BigInt(0) && (
                          <button
                            disabled={busy}
                            className={buttonStyle}
                            onClick={() =>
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
                              )
                            }
                          >
                            Quyết toán / hoàn ứng
                          </button>
                        )}
                      <button
                        disabled={busy}
                        className={buttonStyle}
                        onClick={() =>
                          startAction(
                            "reconcile",
                            "reconcile",
                            "Đối chiếu hồ sơ",
                            "So sánh với chứng từ và ghi chú kết quả. Nếu có giao dịch mới, hồ sơ cần đối chiếu lại.",
                            { balance: balance(e) },
                          )
                        }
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
                        disabled={busy}
                        className={buttonStyle}
                        onClick={() =>
                          startAction(
                            "transition",
                            "transition",
                            "Đọc lại nguồn lương & gửi duyệt lại",
                            "Chỉ dùng khi phiếu nguồn thay đổi và hồ sơ chưa ghi tiền. Số tiền lấy lại từ server, hồ sơ về bản nháp và cần người khác duyệt lại; không sửa phiếu lương nguồn.",
                            { action: "REFRESH_PAYROLL" },
                          )
                        }
                      >
                        Đọc lại phiếu lương nguồn
                      </button>
                    )}
                  {e.status === "CANCELLED" && (
                    <>
                      <p className="text-sm text-slate-400">
                        Hồ sơ đã hủy; giữ để tra cứu, không ghi thêm tiền.
                      </p>
                      {isMaker && (
                        <button
                          disabled={busy}
                          className={buttonStyle}
                          onClick={() =>
                            startAction(
                              "transition",
                              "transition",
                              "Khôi phục bản nháp",
                              "Khôi phục để kiểm tra và gửi duyệt lại, không tự duyệt hoặc ghi tiền. Nếu là lương, số tiền được đọc lại từ phiếu nguồn.",
                              { action: "RESTORE" },
                            )
                          }
                        >
                          Khôi phục bản nháp
                        </button>
                      )}
                    </>
                  )}
                  {!isMaker && ["DRAFT", "REJECTED"].includes(e.status) && (
                    <p className="text-sm leading-6 text-slate-400">
                      Người lập cần hoàn thiện và gửi duyệt trước. Bạn chỉ được
                      duyệt sau khi hồ sơ được gửi.
                    </p>
                  )}
                  <button
                    disabled={busy}
                    className={buttonStyle}
                    onClick={() => setDetailTab("DOCUMENTS")}
                  >
                    Kiểm tra chứng từ
                  </button>
                  <button
                    disabled={busy}
                    className={buttonStyle}
                    onClick={() => setDetailTab("HISTORY")}
                  >
                    Xem lịch sử
                  </button>
                  <button
                    disabled={busy || loading}
                    className={buttonStyle}
                    onClick={() => void openDetail(e.id, detailTab)}
                  >
                    Tải lại hồ sơ
                  </button>
                </div>
                <p className="mt-5 text-xs leading-5 text-slate-500">
                  Mỗi thao tác kiểm tra lại quyền, tổ chức, trạng thái và phiên
                  bản trên server.
                </p>
              </aside>
            </div>
          </>
        )}
        {mode === "action" && action && e && (
          <form
            className="p-5"
            onSubmit={(event) => {
              event.preventDefault();
              void executeAction();
            }}
          >
            <section className="mb-5 rounded-xl border border-orange-500/30 bg-orange-500/5 p-4">
              <p className="text-sm leading-6 text-slate-300">{action.help}</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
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
                incoming={["INCOME", "RECEIVABLE"].includes(e.kind)}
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
                        entry: {
                          ...d.entry,
                          version,
                          documents: d.entry.documents + 1,
                        },
                        documents: [...d.documents, doc],
                      },
                  );
                }}
              />
            )}
            <div className="grid gap-4 sm:grid-cols-2">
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
                    pattern="[1-9][0-9]{0,11}"
                    value={String(action.payload.amount)}
                    onChange={(event) =>
                      setAction({
                        ...action,
                        payload: {
                          ...action.payload,
                          amount: event.target.value,
                        },
                      })
                    }
                    className={inputStyle}
                  />
                  <p className="mt-2 text-xs text-orange-300">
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
                        pattern="-?[0-9]{1,12}"
                        placeholder="Bỏ trống nếu chưa có tin nhắn"
                        value={String(action.payload.bankBalanceAfter ?? "")}
                        onChange={(event) =>
                          setAction({
                            ...action,
                            payload: {
                              ...action.payload,
                              bankBalanceAfter: event.target.value.replace(/[.,\s]/g, ""),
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
                            <p className="mt-2 text-xs text-slate-400">
                              Sổ quỹ chưa mở hoặc chưa tải được số dư; vẫn lưu số dư ngân hàng để đối chiếu sau.
                            </p>
                          );
                        if (!/^[1-9]\d{0,11}$/.test(value)) return null;
                        const incoming =
                          action.type === "settlement" ||
                          (detail && ["INCOME", "RECEIVABLE"].includes(detail.entry.kind));
                        const expected =
                          BigInt(cashbookBalance) + (incoming ? BigInt(value) : -BigInt(value));
                        if (!/^-?\d{1,12}$/.test(typed))
                          return (
                            <p className="mt-2 text-xs text-slate-400">
                              Số dư hệ thống sau khoản này: {money(expected)}
                            </p>
                          );
                        const diff = BigInt(typed) - expected;
                        return (
                          <p className={`mt-2 text-xs font-semibold ${diff === BigInt(0) ? "text-emerald-300" : "text-red-300"}`}>
                            {diff === BigInt(0)
                              ? `Khớp số dư hệ thống ${money(expected)}`
                              : `Lệch ${money(diff)} so với số dư hệ thống ${money(expected)}. Kiểm tra lại khoản bị sót hoặc nhập sai trước khi ghi.`}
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
                      className={inputStyle}
                    />
                  </Field>
                )}
              {action.type === "reconcile" && (
                <Field label="Số còn lại đã đối chiếu (VND)">
                  <input
                    required
                    inputMode="numeric"
                    pattern="[0-9]{1,12}"
                    value={String(action.payload.balance)}
                    onChange={(event) =>
                      setAction({
                        ...action,
                        payload: {
                          ...action.payload,
                          balance: event.target.value,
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
                  className={inputStyle}
                />
              </Field>
            </div>
            <fieldset className="my-5 space-y-3 rounded-xl border border-slate-700 p-4">
              <legend className="px-2 text-sm font-semibold">
                Xác nhận kiểm tra
              </legend>
              <label className="flex items-start gap-3 text-sm leading-6">
                <input
                  required
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => setChecked(event.target.checked)}
                  className="mt-1.5"
                />
                Tôi đã kiểm tra đúng đối tượng, hồ sơ nguồn và nội dung chứng từ
                / lý do thiếu.
              </label>
              <label className="flex items-start gap-3 text-sm leading-6">
                <input
                  required
                  type="checkbox"
                  checked={checkedMoney}
                  onChange={(event) => setCheckedMoney(event.target.checked)}
                  className="mt-1.5"
                />
                Tôi đã kiểm tra số tiền, trạng thái và nội dung thao tác; ghi
                tiền chỉ khi giao dịch thực tế đã diễn ra.
              </label>
            </fieldset>
            <footer className="flex justify-between gap-3 border-t border-slate-700 pt-4">
              <button
                type="button"
                disabled={busy}
                className={buttonStyle}
                onClick={() => setMode("detail")}
              >
                Quay lại kiểm tra
              </button>
              <button
                disabled={busy || !checked || !checkedMoney}
                className={primaryStyle}
                type="submit"
              >
                {busy ? "Đang xử lý…" : `Xác nhận · ${action.title}`}
              </button>
            </footer>
          </form>
        )}
      </dialog>
    </main>
  );
}
function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className="mt-2 break-words text-sm font-semibold leading-6 text-slate-200">
        {value}
      </p>
    </div>
  );
}
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm text-slate-300">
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
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${ok ? "bg-emerald-500/15 text-emerald-400" : "bg-orange-500/15 text-orange-400"}`}
      >
        {ok ? <Check size={13} /> : "!"}
      </span>
      {children}
    </li>
  );
}
