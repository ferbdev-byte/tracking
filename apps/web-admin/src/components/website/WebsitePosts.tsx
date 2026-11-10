"use client";
import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/auth";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import {
  POST_STATUS_LABEL, POST_STATUS_ORDER, POST_STATUS_TONE, SLUG_PATTERN, parseTags, postUrl, postsPath, slugify, tagsText,
  type PostList, type PostRow, type PostStatus,
} from "./websiteLogic";
import "../calm/calm-primitives.css";
import "./website.css";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const SITE_URL = process.env.NEXT_PUBLIC_WEBSITE_URL || "https://baolongscrap.vn";
const FIELD_LABEL: Record<string, string> = { title: "tiêu đề", slug: "đường dẫn", description: "mô tả", content: "nội dung", image: "ảnh (bắt đầu bằng / hoặc https://)", author: "tác giả", tags: "thẻ", status: "trạng thái" };

async function call(path: string, init?: RequestInit) {
  const res = await authFetch(`${API}/api/v1/website${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Chưa thực hiện được."), { code: data.code as string | undefined, fields: data.fields as string[] | undefined });
  return data;
}

type Form = { title: string; slug: string; description: string; content: string; image: string; author: string; tags: string };
const BLANK: Form = { title: "", slug: "", description: "", content: "", image: "", author: "Bảo Long Scrap", tags: "" };
const toForm = (p: PostRow): Form => ({ title: p.title, slug: p.slug, description: p.description, content: p.content ?? "", image: p.image ?? "", author: p.author, tags: tagsText(p.tags) });
const sameForm = (a: Form, b: Form) => (Object.keys(a) as (keyof Form)[]).every((k) => a[k] === b[k]);

/** The owner writes and publishes the blog posts the public site shows. A post is hidden, never deleted. */
export default function WebsitePosts() {
  const [filter, setFilter] = useState<PostStatus | "ALL">("ALL");
  const [page, setPage] = useState(0);
  const [list, setList] = useState<PostList | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  // the post on the right: null = none open; a new post has no loaded row yet but already has the id it will keep
  const [open, setOpen] = useState<{ id: string; isNew: boolean } | null>(null);
  const [loaded, setLoaded] = useState<PostRow | null>(null);
  const [form, setForm] = useState<Form>(BLANK);
  const [slugEdited, setSlugEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(async () => {
    try { setList(await call(postsPath(filter, page))); setListError(null); } catch (e: any) { setListError(e.message); }
  }, [filter, page]);
  useEffect(() => { void loadList(); }, [loadList]);

  const loadPost = useCallback(async (id: string) => {
    try { const { post } = await call(`/posts/${id}`); setLoaded(post); setForm(toForm(post)); setSlugEdited(true); setError(null); }
    catch (e: any) { setLoaded(null); setError(e.message); }
  }, []);
  useEffect(() => { if (open && !open.isNew) void loadPost(open.id); }, [open, loadPost]);

  function startNew() { setOpen({ id: crypto.randomUUID(), isNew: true }); setLoaded(null); setForm(BLANK); setSlugEdited(false); setError(null); }
  const edit = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const onTitle = (title: string) => setForm((f) => ({ ...f, title, ...(slugEdited || (loaded && loaded.publishedAt) ? {} : { slug: slugify(title) }) }));

  const everLive = !!loaded?.publishedAt;
  const problem = !form.title.trim() ? "Nhập tiêu đề." : !SLUG_PATTERN.test(form.slug) ? "Đường dẫn chỉ gồm chữ thường không dấu, số và dấu gạch ngang." : !form.content.trim() ? "Nhập nội dung bài viết." : !form.author.trim() ? "Nhập tên tác giả." : null;

  /** One press = one write. A new post carries the id it was given when the form opened, so a second press cannot make a second post. */
  async function save(status?: PostStatus) {
    if (!open || busy || problem) return;
    setBusy(true); setError(null);
    const fields = { title: form.title, slug: form.slug, description: form.description, content: form.content, image: form.image, author: form.author, tags: parseTags(form.tags) };
    try {
      if (open.isNew) {
        await call("/posts", { method: "POST", body: JSON.stringify({ id: open.id, ...fields, status: status ?? "DRAFT" }) });
        setOpen({ id: open.id, isNew: false });
      } else if (loaded) {
        await call(`/posts/${open.id}`, { method: "PATCH", body: JSON.stringify({ version: loaded.version, ...(sameForm(form, toForm(loaded)) ? {} : fields), ...(status ? { status } : {}) }) });
        await loadPost(open.id);
      }
      await loadList();
    } catch (e: any) {
      if (e.code === "STALE_VERSION") { setError("Bài vừa được cập nhật ở nơi khác. Đã tải lại bản mới nhất, hãy xem rồi lưu lại."); if (open && !open.isNew) await loadPost(open.id); }
      else if (e.code === "INVALID" && e.fields?.length) setError("Kiểm tra lại: " + e.fields.map((f: string) => FIELD_LABEL[f] ?? f).join(", ") + ".");
      else setError(e.message);
    } finally { setBusy(false); }
  }

  const counts = list?.counts;
  const total = counts ? POST_STATUS_ORDER.reduce((n, s) => n + counts[s], 0) : 0;
  const status = loaded?.status;
  const unchanged = !open?.isNew && !!loaded && sameForm(form, toForm(loaded));

  return (
    <div className="web-wrap">
      <div className="web-head">
        <div>
          <h1 className="web-title">Bài viết</h1>
          <p className="web-sub">Bài blog hiện trên web. Bài đã đăng sẽ hiện trên web trong vài phút; bài bị ẩn thì không hiện.</p>
        </div>
        <button type="button" className="calm-btn calm-btn--primary" onClick={startNew}>Viết bài mới</button>
      </div>

      <div className="web-filters" role="group" aria-label="Lọc theo trạng thái">
        <button type="button" className="web-filter" aria-pressed={filter === "ALL"} onClick={() => { setFilter("ALL"); setPage(0); }}>Tất cả{counts ? ` (${total})` : ""}</button>
        {POST_STATUS_ORDER.map((s) => (
          <button key={s} type="button" className="web-filter" aria-pressed={filter === s} onClick={() => { setFilter(s); setPage(0); }}>{POST_STATUS_LABEL[s]}{counts ? ` (${counts[s]})` : ""}</button>
        ))}
      </div>

      {listError ? <StateBlock kind="error" message={listError} onAction={() => void loadList()} />
        : !list ? <StateBlock kind="loading" lines={4} />
        : (
          <div className={`web-grid${open ? " web-grid--split" : ""}`}>
            <div className="web-list">
              {list.rows.length === 0 && <StateBlock kind="empty" message={filter === "ALL" ? "Chưa có bài viết nào. Bấm “Viết bài mới” để bắt đầu." : "Không có bài nào ở trạng thái này."} />}
              {list.rows.map((row) => (
                <button key={row.id} type="button" className="web-row" aria-current={row.id === open?.id} onClick={() => { setOpen({ id: row.id, isNew: false }); setLoaded(null); }}>
                  <span className="web-row-top"><span className="web-row-name">{row.title}</span><Chip tone={POST_STATUS_TONE[row.status]}>{POST_STATUS_LABEL[row.status]}</Chip></span>
                  <span className="web-muted">{row.author} · {new Date(row.publishedAt ?? row.createdAt).toLocaleDateString("vi-VN")}</span>
                </button>
              ))}
              {(page > 0 || list.hasMore) && (
                <div className="web-actions">
                  <button type="button" className="calm-btn calm-btn--sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Trang trước</button>
                  <button type="button" className="calm-btn calm-btn--sm" disabled={!list.hasMore} onClick={() => setPage(page + 1)}>Trang sau</button>
                </div>
              )}
            </div>

            {open && (
              <section className="web-panel" aria-label="Soạn bài viết">
                {error && <p className="web-error" role="alert">{error}</p>}
                {!open.isNew && !loaded ? (!error && <StateBlock kind="loading" lines={3} />) : (
                  <>
                    <div className="web-row-top">
                      <h2>{open.isNew ? "Bài mới" : "Sửa bài"}</h2>
                      {status && <Chip tone={POST_STATUS_TONE[status]}>{POST_STATUS_LABEL[status]}</Chip>}
                    </div>
                    <label className="web-muted" htmlFor="post-title">Tiêu đề</label>
                    <input id="post-title" className="web-field" maxLength={200} value={form.title} onChange={(e) => onTitle(e.target.value)} />
                    <label className="web-muted" htmlFor="post-slug">Đường dẫn trên web{everLive ? " (bài đã đăng nên không đổi được)" : ""}</label>
                    <input id="post-slug" className="web-field" maxLength={120} value={form.slug} disabled={everLive} onChange={(e) => { setSlugEdited(true); edit({ slug: e.target.value.toLowerCase() }); }} />
                    <label className="web-muted" htmlFor="post-desc">Mô tả ngắn (hiện trong danh sách và khi chia sẻ)</label>
                    <textarea id="post-desc" className="web-field" rows={2} maxLength={600} value={form.description} onChange={(e) => edit({ description: e.target.value })} />
                    <label className="web-muted" htmlFor="post-content">Nội dung (viết theo Markdown: ## tiêu đề, **đậm**, - gạch đầu dòng)</label>
                    <textarea id="post-content" className="web-field" rows={14} maxLength={100000} value={form.content} onChange={(e) => edit({ content: e.target.value })} />
                    <label className="web-muted" htmlFor="post-image">Ảnh đại diện (đường dẫn dạng /blogs/ten-anh.jpg hoặc https://…)</label>
                    <input id="post-image" className="web-field" maxLength={1200} value={form.image} onChange={(e) => edit({ image: e.target.value })} />
                    <label className="web-muted" htmlFor="post-author">Tác giả</label>
                    <input id="post-author" className="web-field" maxLength={120} value={form.author} onChange={(e) => edit({ author: e.target.value })} />
                    <label className="web-muted" htmlFor="post-tags">Thẻ (ngăn cách bằng dấu phẩy)</label>
                    <input id="post-tags" className="web-field" value={form.tags} onChange={(e) => edit({ tags: e.target.value })} />
                    {problem && <p className="web-muted">{problem}</p>}

                    <div className="web-actions">
                      {(open.isNew || status === "DRAFT") && <button type="button" className="calm-btn calm-btn--primary" disabled={busy || !!problem} onClick={() => void save("PUBLISHED")}>Đăng bài</button>}
                      {status === "ARCHIVED" && <button type="button" className="calm-btn calm-btn--primary" disabled={busy || !!problem} onClick={() => void save("PUBLISHED")}>Đăng lại</button>}
                      <button type="button" className="calm-btn" disabled={busy || !!problem || unchanged} onClick={() => void save()}>{open.isNew ? "Lưu bản nháp" : "Lưu thay đổi"}</button>
                      {status === "PUBLISHED" && <button type="button" className="calm-btn calm-btn--sm" disabled={busy} onClick={() => void save("ARCHIVED")}>Ẩn bài</button>}
                      {status === "PUBLISHED" && loaded && <a className="calm-btn calm-btn--sm" href={postUrl(SITE_URL, loaded.slug)} target="_blank" rel="noopener noreferrer">Xem trên web</a>}
                    </div>
                  </>
                )}
              </section>
            )}
          </div>
        )}
    </div>
  );
}
