"use client";
import { useEffect, useState } from "react";
import { getUserInfo } from "@/lib/auth";
import { StateBlock } from "@/components/calm/StateBlock";
import WebsiteDestruction from "@/components/website/WebsiteDestruction";
import WebsiteLeads from "@/components/website/WebsiteLeads";
import WebsitePosts from "@/components/website/WebsitePosts";
import WebsitePrices from "@/components/website/WebsitePrices";
import WebsiteSites from "@/components/website/WebsiteSites";
import "@/components/calm/calm-primitives.css";
import "@/components/website/website.css";

/** Website admin (phase 1). SUPER_ADMIN only; the server answers 403 to everyone else as well. */
export default function WebsitePage() {
  const [role, setRole] = useState<string | null | undefined>(undefined);
  const [tab, setTab] = useState<"leads" | "posts" | "prices" | "destruction" | "sites">("leads");
  useEffect(() => { setRole(getUserInfo()?.role ?? null); }, []);

  if (role === undefined) return <StateBlock kind="loading" lines={3} />;
  if (role !== "SUPER_ADMIN") return <StateBlock kind="forbidden" role={role} allowedRoles={["SUPER_ADMIN"]} />;

  return (
    <div className="web-wrap" style={{ padding: "24px 16px" }}>
      <nav className="calm-subtabs" aria-label="Website">
        <ul className="calm-subtabs-list">
          <li className="calm-subtabs-li"><button type="button" className="calm-subtab" aria-current={tab === "leads" ? "page" : undefined} onClick={() => setTab("leads")}>Yêu cầu tư vấn</button></li>
          <li className="calm-subtabs-li"><button type="button" className="calm-subtab" aria-current={tab === "posts" ? "page" : undefined} onClick={() => setTab("posts")}>Bài viết</button></li>
          <li className="calm-subtabs-li"><button type="button" className="calm-subtab" aria-current={tab === "prices" ? "page" : undefined} onClick={() => setTab("prices")}>Bảng giá</button></li>
          <li className="calm-subtabs-li"><button type="button" className="calm-subtab" aria-current={tab === "destruction" ? "page" : undefined} onClick={() => setTab("destruction")}>Tiêu hủy</button></li>
          <li className="calm-subtabs-li"><button type="button" className="calm-subtab" aria-current={tab === "sites" ? "page" : undefined} onClick={() => setTab("sites")}>Kết nối web</button></li>
        </ul>
      </nav>
      {tab === "leads" ? <WebsiteLeads /> : tab === "posts" ? <WebsitePosts /> : tab === "prices" ? <WebsitePrices /> : tab === "destruction" ? <WebsiteDestruction /> : <WebsiteSites />}
    </div>
  );
}
