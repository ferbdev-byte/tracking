"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import AccountingShell from "@/components/accounting/AccountingShell";
import { getUserInfo } from "@/lib/auth";
import { VISUAL_GUIDES, guidesForRole } from "@/components/guide/visualGuides";

const emptySubscribe = () => () => {};

/**
 * Bản đọc toàn trang của hướng dẫn Kế toán: cùng nội dung và ảnh với nút "Xem hướng dẫn bằng hình ảnh"
 * ở từng tab (src/components/guide/visual/accounting.json), mỗi tab một chương, có mục lục và bản tải về.
 */
export default function AccountingGuide() {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const set = VISUAL_GUIDES.accounting;
  const chapters = guidesForRole(set.guides, hydrated ? getUserInfo()?.role : undefined);
  return (
    <AccountingShell section="settings">
      <div className="mx-auto w-full max-w-5xl">
        <header className="acct-head mb-4">
          <div>
            <p className="acct-eyebrow">Kế toán › Thiết lập › Hướng dẫn</p>
            <h1 className="acct-title">Hướng dẫn Kế toán bằng hình ảnh</h1>
            <p className="acct-lead">Mỗi tab Kế toán là một chương. Khung cam đánh số trên ảnh là chỗ bấm, khớp với số trong từng bước.</p>
            <p className="acct-caption mt-1">{set.imageCaption}</p>
          </div>
          <div className="acct-actions">
            <Link href="/accounting" className="acct-btn">← Quay lại Không gian Kế toán</Link>
            <a href={set.downloadHref} download className="acct-btn">Tải hướng dẫn (.html)</a>
          </div>
        </header>
        <nav id="muc-luc" aria-label="Mục lục hướng dẫn kế toán" className="acct-card mb-4 grid gap-1 md:grid-cols-2" style={{ scrollMarginTop: 16 }}>
          {chapters.map((c, i) => (
            <a key={c.id} href={`#${c.id}`} className="acct-link rounded-md px-2 py-2 no-underline hover:underline" style={{ minHeight: 44, display: "flex", alignItems: "center" }}>
              {i + 1}. {c.title.replace(/^Kế toán · /, "")}
            </a>
          ))}
        </nav>
        {chapters.map((c, i) => (
          <section id={c.id} key={c.id} className="acct-card mb-4" style={{ scrollMarginTop: 16 }}>
            <h2 className="acct-h2 mb-3">{i + 1}. {c.title.replace(/^Kế toán · /, "")}</h2>
            {c.steps.map((step, j) => (
              <div key={step.title} className="mb-6">
                <h3 className="acct-h3 mb-2">{i + 1}.{j + 1} {step.title}</h3>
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
