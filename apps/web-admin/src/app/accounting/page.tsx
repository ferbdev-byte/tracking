"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { authFetch, getUserInfo, getToken } from "@/lib/auth";
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const roles = ["ACCOUNTANT", "SUPER_ADMIN", "IT"];
type Entry = {
  id: string;
  kind: string;
  title: string;
  party: string;
  category: string;
  workplace: string;
  amount: string;
  settled: string;
  method: string;
  date: string;
  status: string;
  note: string;
  documents: number;
};
const kindName: Record<string, string> = {
  INCOME: "Thu tiền",
  EXPENSE: "Chi tiền",
  ADVANCE: "Tạm ứng",
};
const statusName: Record<string, string> = {
  DRAFT: "Chưa thu / chi",
  RECORDED: "Đã thu / chi",
  CANCELLED: "Đã hủy",
};
const money = (value: string | bigint) =>
  `${BigInt(value).toLocaleString("vi-VN")} đ`;
const inputClass =
  "w-full rounded-xl border border-slate-700 bg-[#0d141d] px-3 py-2.5 text-sm text-slate-100";
const buttonClass =
  "rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-semibold disabled:opacity-40";
const today = () =>
  new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
export default function AccountingPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null),
    [month, setMonth] = useState(today().slice(0, 7)),
    [tab, setTab] = useState("all"),
    [rows, setRows] = useState<Entry[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [search, setSearch] = useState(""),
    [truncated, setTruncated] = useState(false);
  const [form, setForm] = useState(false),
    [selected, setSelected] = useState<Entry | null>(null),
    [docs, setDocs] = useState<{ id: string; name: string }[]>([]),
    [returnAmount, setReturnAmount] = useState(""),
    [returnNote, setReturnNote] = useState("");
  const [draft, setDraft] = useState({
    id: "",
    kind: "EXPENSE",
    title: "",
    party: "",
    category: "Chi phí hoạt động",
    workplace: "",
    amount: "",
    method: "BANK",
    date: today(),
    note: "",
    status: "DRAFT",
  });
  const [confirmation, setConfirmation] = useState<{
    title: string;
    run: () => Promise<void>;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    generation = useRef(0);
  useEffect(() => {
    const user = getUserInfo();
    setAllowed(!!user && roles.includes(user.role));
    const changed = () => {
      generation.current++;
      setRows([]);
      setSelected(null);
      setForm(false);
      setAllowed(false);
    };
    window.addEventListener("auth-logout", changed);
    window.addEventListener("auth-account-changed", changed);
    return () => {
      window.removeEventListener("auth-logout", changed);
      window.removeEventListener("auth-account-changed", changed);
      generation.current++;
    };
  }, []);
  const request = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const token = getToken();
      const response = await authFetch(`${API}/api/v1/accounting${path}`, {
        ...options,
        signal: AbortSignal.timeout(15000),
      });
      if (token !== getToken()) throw Error("Tài khoản đã thay đổi.");
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw Error(body.error || "Chưa xử lý được. Vui lòng thử lại.");
      }
      return response;
    },
    [],
  );
  const load = useCallback(async () => {
    if (!allowed) return;
    const gen = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const body = await (await request(`/entries?month=${month}`)).json();
      if (gen !== generation.current) return;
      setRows(body.data);
      setTruncated(body.truncated);
    } catch (e) {
      if (gen === generation.current)
        setError(e instanceof Error ? e.message : "Chưa tải được.");
    } finally {
      if (gen === generation.current) setBusy(false);
    }
  }, [allowed, month, request]);
  useEffect(() => {
    setRows([]);
    void load();
  }, [load]);
  useEffect(() => {
    if (form || selected || confirmation) dialog.current?.showModal();
    else dialog.current?.close();
  }, [form, selected, confirmation]);
  async function perform(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      setNotice("Đã lưu. Hệ thống chỉ ghi sổ, không chuyển tiền ngân hàng.");
      setForm(false);
      setSelected(null);
      setConfirmation(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa xử lý được.");
    } finally {
      setBusy(false);
    }
  }
  function openForm(kind = "EXPENSE") {
    setDraft({
      id: crypto.randomUUID(),
      kind,
      title: "",
      party: "",
      category: kind === "ADVANCE" ? "Ứng nhân viên" : "Chi phí hoạt động",
      workplace: "",
      amount: "",
      method: "BANK",
      date: today(),
      note: "",
      status: "DRAFT",
    });
    setForm(true);
    setNotice("");
    setError("");
  }
  async function openEntry(entry: Entry) {
    setSelected(entry);
    setDocs([]);
    setReturnAmount("");
    setReturnNote("");
    setError("");
    try {
      const body = await (
        await request(`/entries/${entry.id}/documents`)
      ).json();
      setDocs(body.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa tải chứng từ.");
    }
  }
  const active = rows.filter((row) => row.status === "RECORDED");
  const total = (kind: string) =>
    active
      .filter((row) => row.kind === kind)
      .reduce((sum, row) => sum + BigInt(row.amount), BigInt(0));
  const outstanding = active
    .filter((row) => row.kind === "ADVANCE")
    .reduce(
      (sum, row) => sum + BigInt(row.amount) - BigInt(row.settled),
      BigInt(0),
    );
  const filtered = rows.filter(
    (row) =>
      (tab !== "pending" || row.status === "DRAFT") &&
      (tab !== "advances" ||
        (row.kind === "ADVANCE" &&
          row.status === "RECORDED" &&
          BigInt(row.amount) > BigInt(row.settled))) &&
      `${row.title} ${row.party} ${row.workplace} ${row.category}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  if (allowed === null)
    return <p className="p-8 text-slate-300">Đang kiểm tra quyền…</p>;
  if (!allowed)
    return (
      <div className="p-8">
        <h1 className="text-xl font-bold">Không có quyền truy cập</h1>
        <p className="mt-3 text-slate-400">
          Khu vực này dành cho Kế toán, SUPER_ADMIN và IT.
        </p>
      </div>
    );
  return (
    <main className="mx-auto max-w-7xl p-4 text-slate-100 md:p-8">
      <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-orange-400">
            Tài chính nội bộ
          </p>
          <h1 className="text-3xl font-bold">Không gian Kế toán</h1>
          <p className="mt-2 text-sm text-slate-400">
            Theo dõi tiền, khoản ứng và chứng từ. Chuyển tiền được thực hiện thủ
            công bên ngoài hệ thống.
          </p>
        </div>
        <label className="text-xs text-slate-400">
          Tháng làm việc
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className={`${inputClass} mt-2`}
          />
        </label>
      </header>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button
          className={`${buttonClass} bg-orange-500 text-black`}
          onClick={() => openForm()}
        >
          + Ghi khoản tiền
        </button>
        <p className="mr-auto text-sm text-slate-400">
          1. Nhập khoản tiền → 2. Kiểm tra → 3. Lưu
        </p>
        <Link
          href={`/timesheets?month=${month}&tab=payroll`}
          className={buttonClass}
        >
          Công & Lương →
        </Link>
      </div>
      {error && (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-red-800 bg-red-950/30 p-4 text-sm text-red-300"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mb-5 rounded-xl border border-emerald-800 p-4 text-sm text-emerald-300"
        >
          {notice}
        </p>
      )}
      <details className="mb-5 rounded-xl border border-slate-700 p-4">
        <summary className="cursor-pointer text-sm text-slate-300">
          Xem tổng hợp tiền trong tháng
        </summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Đã thu", total("INCOME")],
            ["Đã chi (không gồm ứng)", total("EXPENSE")],
            ["Đã ứng", total("ADVANCE")],
            ["Ứng chưa hoàn trong kỳ", outstanding],
          ].map(([label, value]) => (
            <div key={String(label)}>
              <p className="text-xs text-slate-400">{String(label)}</p>
              <p className="mt-1 font-semibold">{money(value as bigint)}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Chỉ tính khoản đã ghi nhận; chưa phải số dư ngân hàng hoặc lợi nhuận.
        </p>
      </details>
      <nav aria-label="Lọc khoản tiền" className="mb-4 flex flex-wrap gap-2">
        {[
          ["all", "Tất cả"],
          [
            "pending",
            `Chưa thu / chi (${rows.filter((row) => row.status === "DRAFT").length})`,
          ],
          ["advances", "Ứng còn phải hoàn"],
        ].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            aria-pressed={tab === key}
            className={`${buttonClass} ${tab === key ? "border-orange-500 bg-orange-500/10 text-orange-300" : ""}`}
          >
            {label}
          </button>
        ))}
      </nav>
      <section className="overflow-hidden rounded-2xl border border-slate-700">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-700 bg-[#141d28] p-4">
          <h2 className="mr-auto font-semibold">Danh sách khoản tiền</h2>
          <input
            aria-label="Tìm phiếu"
            placeholder="Tìm nội dung, người, công trình…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputClass} max-w-xs`}
          />
          <button
            className={buttonClass}
            disabled={busy}
            onClick={() => void load()}
          >
            Tải lại
          </button>
        </div>
        {busy && (
          <p role="status" className="p-5 text-sm text-slate-400">
            Đang xử lý…
          </p>
        )}
        {truncated && (
          <p className="p-4 text-amber-300">
            Đang hiển thị 500 phiếu mới nhất của tháng; tổng hợp chỉ tính các
            phiếu đang tải.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0d141d] text-xs text-slate-400">
              <tr>
                {[
                  "Ngày / loại",
                  "Nội dung / người",
                  "Số tiền",
                  "Trạng thái",
                  "Chứng từ",
                  "",
                ].map((title, i) => (
                  <th key={i} className="p-4">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-slate-800 hover:bg-slate-800/30"
                >
                  <td className="p-4 whitespace-nowrap">
                    {row.date.split("-").reverse().join("/")}
                    <p className="mt-1 text-xs text-slate-400">
                      {kindName[row.kind]}
                    </p>
                  </td>
                  <td className="p-4">
                    <p className="font-semibold">{row.title}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {row.party}
                      {row.workplace ? ` · ${row.workplace}` : ""}
                    </p>
                  </td>
                  <td className="p-4 whitespace-nowrap font-semibold">
                    {money(row.amount)}
                    {row.kind === "ADVANCE" && row.status === "RECORDED" && (
                      <p className="mt-1 text-xs font-normal text-orange-300">
                        Còn {money(BigInt(row.amount) - BigInt(row.settled))}
                      </p>
                    )}
                  </td>
                  <td className="p-4 text-xs">{statusName[row.status]}</td>
                  <td className="p-4">{row.documents} tệp</td>
                  <td className="p-4">
                    <button
                      className="whitespace-nowrap text-orange-400"
                      onClick={() => void openEntry(row)}
                    >
                      Mở chi tiết →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!busy && !filtered.length && (
          <div className="p-12 text-center">
            <h3 className="font-semibold">Chưa có phiếu phù hợp</h3>
            <p className="mt-2 text-sm text-slate-400">
              Lập phiếu mới hoặc đổi tháng/bộ lọc để tra cứu.
            </p>
          </div>
        )}
      </section>
      <dialog
        ref={dialog}
        onCancel={(event) => {
          if (busy) {
            event.preventDefault();
            return;
          }
          setForm(false);
          setSelected(null);
          setConfirmation(null);
        }}
        className="m-auto max-h-[90vh] w-[min(760px,95vw)] overflow-auto rounded-2xl border border-slate-600 bg-[#141d28] p-6 text-slate-100 backdrop:bg-black/75"
      >
        <div className="mb-5 flex justify-between gap-4">
          <h2 className="text-xl font-bold">
            {confirmation
              ? "Xác nhận thao tác"
              : form
                ? "Lập phiếu nội bộ"
                : "Chi tiết phiếu"}
          </h2>
          <button
            disabled={busy}
            onClick={() => {
              setForm(false);
              setSelected(null);
              setConfirmation(null);
            }}
            className="text-slate-300"
          >
            Đóng ✕
          </button>
        </div>
        {error && (
          <p role="alert" className="mb-4 text-sm text-red-300">
            {error}
          </p>
        )}
        {confirmation ? (
          <>
            <p className="mb-5 leading-7">{confirmation.title}</p>
            <div className="flex gap-3">
              <button
                disabled={busy}
                className={buttonClass}
                onClick={() => setConfirmation(null)}
              >
                Quay lại
              </button>
              <button
                disabled={busy}
                className={`${buttonClass} bg-orange-500 text-black`}
                onClick={() => void perform(confirmation.run)}
              >
                Xác nhận ghi nhận
              </button>
            </div>
          </>
        ) : form ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void perform(async () => {
                await request("/entries", {
                  method: "POST",
                  body: JSON.stringify(draft),
                });
              });
            }}
          >
            <p className="mb-5 text-sm text-slate-400">
              Chọn loại khoản tiền, nhập nội dung và số tiền. Chứng từ có thể bổ
              sung trong chi tiết sau khi lưu.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm">
                Loại phiếu
                <select
                  value={draft.kind}
                  onChange={(e) => setDraft({ ...draft, kind: e.target.value })}
                  className={`${inputClass} mt-2`}
                >
                  {Object.entries(kindName).map(([key, label]) => (
                    <option value={key} key={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                Ngày thu/chi
                <input
                  required
                  type="date"
                  value={draft.date}
                  onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  className={`${inputClass} mt-2`}
                />
              </label>
              {[
                ["title", "Nội dung", 200],
                ["party", "Người / đơn vị nhận hoặc nộp", 200],
                ["amount", "Số tiền (VND)", 12],
              ].map(([key, label, max]) => (
                <label key={key} className="text-sm">
                  {label}
                  <input
                    required={key !== "workplace" && key !== "category"}
                    inputMode={key === "amount" ? "numeric" : "text"}
                    pattern={key === "amount" ? "[1-9][0-9]{0,11}" : undefined}
                    maxLength={Number(max)}
                    value={draft[key as keyof typeof draft]}
                    onChange={(e) =>
                      setDraft({ ...draft, [key]: e.target.value })
                    }
                    className={`${inputClass} mt-2`}
                  />
                </label>
              ))}
              <label className="text-sm">
                Hình thức
                <select
                  value={draft.method}
                  onChange={(e) =>
                    setDraft({ ...draft, method: e.target.value })
                  }
                  className={`${inputClass} mt-2`}
                >
                  <option value="BANK">Chuyển khoản thủ công</option>
                  <option value="CASH">Tiền mặt</option>
                </select>
              </label>
              <fieldset className="rounded-xl border border-orange-500/40 p-4 sm:col-span-2">
                <legend className="px-2 text-sm font-semibold">
                  Tiền đã thực sự thu / chi chưa?
                </legend>
                <label className="mb-3 flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="payment-status"
                    checked={draft.status === "DRAFT"}
                    onChange={() => setDraft({ ...draft, status: "DRAFT" })}
                  />
                  Chưa · lưu khoản chờ xử lý
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="payment-status"
                    checked={draft.status === "RECORDED"}
                    onChange={() => setDraft({ ...draft, status: "RECORDED" })}
                  />
                  Đã thu / chi tiền thực tế · ghi nhận ngay
                </label>
                <p className="mt-3 text-xs text-slate-400">
                  Hệ thống chỉ ghi sổ, không chuyển tiền. Khoản đã ghi nhận sẽ
                  được khóa.
                </p>
              </fieldset>
              <details className="sm:col-span-2">
                <summary className="cursor-pointer text-sm text-slate-400">
                  Thêm nhóm chi phí, kho/công trình (tùy chọn)
                </summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="text-sm">
                    Nhóm
                    <input
                      maxLength={100}
                      value={draft.category}
                      onChange={(e) =>
                        setDraft({ ...draft, category: e.target.value })
                      }
                      className={`${inputClass} mt-2`}
                    />
                  </label>
                  <label className="text-sm">
                    Kho / công trình
                    <input
                      maxLength={200}
                      value={draft.workplace}
                      onChange={(e) =>
                        setDraft({ ...draft, workplace: e.target.value })
                      }
                      className={`${inputClass} mt-2`}
                    />
                  </label>
                </div>
              </details>
              <label className="text-sm sm:col-span-2">
                Ghi chú
                <textarea
                  maxLength={2000}
                  value={draft.note}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                  className={`${inputClass} mt-2`}
                />
              </label>
            </div>
            <button
              disabled={busy}
              type="submit"
              className={`${buttonClass} mt-5 bg-orange-500 text-black`}
            >
              {draft.status === "RECORDED"
                ? "Ghi nhận khoản đã thu / chi"
                : "Lưu khoản chờ thu / chi"}
            </button>
          </form>
        ) : (
          selected && (
            <>
              <p className="text-xs text-orange-400">
                {kindName[selected.kind]} · {statusName[selected.status]}
              </p>
              <h3 className="mt-2 text-lg font-bold">{selected.title}</h3>
              <p className="my-4 text-3xl font-bold">
                {money(selected.amount)}
              </p>
              <p className="text-sm leading-7 text-slate-300">
                Người/đơn vị: {selected.party}
                <br />
                Nhóm: {selected.category}
                <br />
                Ngày: {selected.date} ·{" "}
                {selected.method === "BANK"
                  ? "Chuyển khoản thủ công"
                  : "Tiền mặt"}
                <br />
                Kho/công trình: {selected.workplace || "Chưa gắn"}
                <br />
                Ghi chú: {selected.note || "—"}
              </p>
              {selected.status === "DRAFT" && (
                <div className="my-5 flex flex-wrap gap-3">
                  <button
                    disabled={busy}
                    className={`${buttonClass} bg-orange-500 text-black`}
                    onClick={() =>
                      setConfirmation({
                        title: `Bạn xác nhận ${kindName[selected.kind].toLowerCase()} ${money(selected.amount)} cho/từ ${selected.party} đã thực sự diễn ra? Thao tác này chỉ ghi sổ và khóa phiếu, không chuyển tiền.`,
                        run: async () => {
                          await request(`/entries/${selected.id}/status`, {
                            method: "POST",
                            body: JSON.stringify({ status: "RECORDED" }),
                          });
                        },
                      })
                    }
                  >
                    Xác nhận đã {selected.kind === "INCOME" ? "thu" : "chi"}{" "}
                    tiền
                  </button>
                  <button
                    disabled={busy}
                    className={buttonClass}
                    onClick={() =>
                      setConfirmation({
                        title:
                          "Hủy phiếu chờ xác nhận này? Phiếu và lịch sử vẫn được giữ để tra cứu.",
                        run: async () => {
                          await request(`/entries/${selected.id}/status`, {
                            method: "POST",
                            body: JSON.stringify({ status: "CANCELLED" }),
                          });
                        },
                      })
                    }
                  >
                    Hủy phiếu
                  </button>
                </div>
              )}
              {selected.kind === "ADVANCE" &&
                selected.status === "RECORDED" && (
                  <section className="my-5 rounded-xl border border-slate-600 p-4">
                    <p className="font-semibold">
                      Còn phải hoàn:{" "}
                      {money(
                        BigInt(selected.amount) - BigInt(selected.settled),
                      )}
                    </p>
                    <p className="mt-2 text-xs text-slate-400">
                      Chỉ ghi số tiền đã nhận hoàn thực tế. Chưa tự trừ lương
                      hay quyết toán chi phí.
                    </p>
                    <label className="mt-3 block text-sm">
                      Tiền đã nhận hoàn (VND)
                      <input
                        inputMode="numeric"
                        value={returnAmount}
                        onChange={(e) => setReturnAmount(e.target.value)}
                        className={`${inputClass} mt-2`}
                      />
                    </label>
                    <label className="mt-3 block text-sm">
                      Nội dung / chứng từ hoàn
                      <input
                        maxLength={500}
                        value={returnNote}
                        onChange={(e) => setReturnNote(e.target.value)}
                        className={`${inputClass} mt-2`}
                      />
                    </label>
                    <button
                      disabled={
                        busy ||
                        !returnNote.trim() ||
                        !/^[1-9]\d{0,11}$/.test(returnAmount)
                      }
                      className={`${buttonClass} mt-3`}
                      onClick={() => {
                        const id = crypto.randomUUID();
                        setConfirmation({
                          title: `Xác nhận đã nhận hoàn ${money(returnAmount)} từ ${selected.party}?`,
                          run: async () => {
                            await request(
                              `/entries/${selected.id}/settlements`,
                              {
                                method: "POST",
                                body: JSON.stringify({
                                  id,
                                  amount: returnAmount,
                                  note: returnNote,
                                }),
                              },
                            );
                          },
                        });
                      }}
                    >
                      Ghi nhận hoàn ứng
                    </button>
                  </section>
                )}
              <section className="mt-6 border-t border-slate-600 pt-4">
                <h3 className="font-semibold">
                  Chứng từ ({selected.documents}/5)
                </h3>
                <p className="my-2 text-xs text-slate-400">
                  Ảnh JPG/PNG hoặc PDF, mỗi tệp tối đa 2 MB. Chỉ người có quyền
                  kế toán mới tải được.
                </p>
                {docs.map((doc) => (
                  <button
                    key={doc.id}
                    className="my-2 block text-sm text-orange-400"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      void (async () => {
                        try {
                          const response = await request(
                            `/documents/${doc.id}`,
                          );
                          const url = URL.createObjectURL(
                            await response.blob(),
                          );
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = doc.name;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          setTimeout(() => URL.revokeObjectURL(url), 1000);
                        } catch {
                          setError("Chưa tải được chứng từ.");
                        } finally {
                          setBusy(false);
                        }
                      })();
                    }}
                  >
                    {doc.name} ↓
                  </button>
                ))}
                {selected.status !== "CANCELLED" && (
                  <label className="mt-3 block text-sm">
                    Thêm chứng từ
                    <input
                      type="file"
                      accept="image/jpeg,image/png,application/pdf"
                      disabled={busy || selected.documents >= 5}
                      className="mt-2 block w-full text-xs"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        if (file.size > 2097152) {
                          setError("Tệp vượt 2 MB.");
                          return;
                        }
                        const body = new FormData();
                        body.append("file", file);
                        void perform(async () => {
                          await request(`/entries/${selected.id}/documents`, {
                            method: "POST",
                            body,
                          });
                        });
                      }}
                    />
                  </label>
                )}
              </section>
            </>
          )
        )}
      </dialog>
    </main>
  );
}
