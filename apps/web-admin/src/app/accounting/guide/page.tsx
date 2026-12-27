"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import AccountingShell, { isAccountingOwner } from "@/components/accounting/AccountingShell";
import { getUserInfo } from "@/lib/auth";
import { VISUAL_GUIDES, guidesForRole } from "@/components/guide/visualGuides";
import { QUICK_GUIDE } from "@/components/accounting/quickGuide";
import VideoGuide from "@/components/accounting/VideoGuide";
import { lessonsFor } from "@/components/accounting/videoGuideLogic";

const emptySubscribe = () => () => {};
/**
 * Picture chapters whose screenshots show the layout before the accounting UX redesign ("Tổng quan", "Hồ sơ thu chi").
 * They are replaced by the written quick-start guide above them, which names the buttons exactly as they are now.
 * "Thiết lập tài khoản & quỹ" showed the setup page before the keeper/colour-tab redesign: the setup videos replace it.
 */
const SUPERSEDED = ["overview", "entries", "settings"];
/** Chapters about SUPER_ADMIN-only pages (statements, reports, balances, account setup): not shown to the accountant. */
const OWNER_CHAPTERS = ["worklist", "bank", "cashbook", "cashflow", "reports", "settings", "bank-connections"];

/**
 * Hướng dẫn Kế toán: phần "Bắt đầu nhanh" bằng chữ (đúng giao diện hiện tại của Hôm nay, Biến động ACB, Thu chi, Ứng và công nợ, Giấy tờ),
 * rồi các chương có ảnh của những tab khác (cùng nội dung với nút "Xem hướng dẫn bằng hình ảnh" ở từng tab), có mục lục và bản tải về.
 */
export default function AccountingGuide() {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const set = VISUAL_GUIDES.accounting;
  const role = hydrated ? getUserInfo()?.role : undefined;
  const owner = isAccountingOwner(role);
  const chapters = guidesForRole(set.guides, role).filter((c) => !SUPERSEDED.includes(c.id) && (owner || !OWNER_CHAPTERS.includes(c.id)));
  return (
    // the page is the guide itself: videos first, then the written steps, then the owner's picture chapters (statements, money, reports)
    <AccountingShell section="guide" guide={false}>
      <div className="mx-auto w-full max-w-5xl">
        <header className="acct-head mb-4">
          <div>
            <p className="acct-eyebrow">Kế toán › Hướng dẫn</p>
            <h1 className="acct-title">Hướng dẫn Kế toán</h1>
            <p className="acct-lead">Phần đầu: video thao tác thật từng bước. Tiếp theo: các việc hằng ngày viết bằng chữ, theo đúng nút trên màn hình.{owner ? " Cuối trang: hướng dẫn bằng hình ảnh cho các tab sao kê, tiền và báo cáo." : ""}</p>
          </div>
          <div className="acct-actions">
            <Link href="/accounting?muc=hom-nay" className="acct-btn">← Về Cần xử lý</Link>
            {owner && <a href={set.downloadHref} download className="acct-btn">Tải hướng dẫn hình ảnh (.html)</a>}
          </div>
        </header>
        <VideoGuide owner={owner} />
        <nav id="muc-luc" aria-label="Mục lục hướng dẫn kế toán" className="acct-card mb-4 grid gap-1 md:grid-cols-2" style={{ scrollMarginTop: 16 }}>
          <a href="#video" className="acct-link rounded-md px-2 py-2 no-underline hover:underline md:col-span-2" style={{ minHeight: 44, display: "flex", alignItems: "center" }}>
            ▶ Video hướng dẫn từng bước ({lessonsFor(owner).length} video)
          </a>
          <p className="acct-strong md:col-span-2" style={{ margin: 0 }}>Bắt đầu nhanh</p>
          {QUICK_GUIDE.map((g, i) => (
            <a key={g.id} href={`#${g.id}`} className="acct-link rounded-md px-2 py-2 no-underline hover:underline" style={{ minHeight: 44, display: "flex", alignItems: "center" }}>
              {i + 1}. {g.title}
            </a>
          ))}
          {chapters.length > 0 && <p className="acct-strong md:col-span-2" style={{ margin: "8px 0 0" }}>Hướng dẫn bằng hình ảnh</p>}
          {chapters.map((c, i) => (
            <a key={c.id} href={`#${c.id}`} className="acct-link rounded-md px-2 py-2 no-underline hover:underline" style={{ minHeight: 44, display: "flex", alignItems: "center" }}>
              {QUICK_GUIDE.length + i + 1}. {c.title.replace(/^Kế toán · /, "")}
            </a>
          ))}
        </nav>
        {QUICK_GUIDE.map((g, i) => (
          <section id={g.id} key={g.id} className="acct-card mb-4" style={{ scrollMarginTop: 16 }}>
            <h2 className="acct-h2 mb-3">{i + 1}. {g.title}</h2>
            <ol className="acct-howto" aria-label={g.title}>
              {g.steps.map((s, j) => (
                <li key={s}><span className="acct-step-no" aria-hidden="true">{j + 1}</span><span>{s}</span></li>
              ))}
            </ol>
            {g.note && <p className="acct-info mt-3">{g.note}</p>}
            <a href="#muc-luc" className="acct-link inline-flex items-center text-sm" style={{ minHeight: 44 }}>↑ Về mục lục</a>
          </section>
        ))}
        {chapters.map((c, i) => (
          <section id={c.id} key={c.id} className="acct-card mb-4" style={{ scrollMarginTop: 16 }}>
            <h2 className="acct-h2 mb-3">{QUICK_GUIDE.length + i + 1}. {c.title.replace(/^Kế toán · /, "")}</h2>
            {c.steps.map((step, j) => (
              <div key={step.title} className="mb-6">
                <h3 className="acct-h3 mb-2">{QUICK_GUIDE.length + i + 1}.{j + 1} {step.title}</h3>
                <figure className="m-0">
                  <a href={step.image} target="_blank" rel="noreferrer" className="block">
                    <img src={step.image} alt={step.alt} loading="lazy" width={step.width} height={step.height} className="h-auto w-full rounded-md border" style={{ borderColor: "var(--calm-line)" }} />
                  </a>
                  <figcaption className="acct-caption mt-2">Bấm ảnh để phóng to.</figcaption>
                </figure>
                <ol className="mt-3 list-decimal space-y-2 pl-6 leading-6">
                  {step.actions.map((action) => <li key={action}>{action}</li>)}
                </ol>
                <p className="acct-notice mt-3">Kết quả cần kiểm tra: {step.check}</p>
              </div>
            ))}
            <a href="#muc-luc" className="acct-link inline-flex items-center text-sm" style={{ minHeight: 44 }}>↑ Về mục lục</a>
          </section>
        ))}
      </div>
    </AccountingShell>
  );
}
