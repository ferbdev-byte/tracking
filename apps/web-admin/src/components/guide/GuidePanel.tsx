"use client";
import { useCallback, useEffect, useState } from "react";
import { BookOpen, X } from "lucide-react";
import { getUserInfo } from "@/lib/auth";
import { topicById } from "./guideContent";
import { guideKey, hasNewerVersion, shouldAutoOpen, writeRecord, StorageLike } from "./guideState";

/**
 * Contextual guide for one screen. Opens by itself at most once per user and topic (and only if
 * the browser can remember that), never blocks the screen, and can be reopened at any time from
 * the "Hướng dẫn" button. Content comes from guideContent.ts (current behaviour only).
 */
function storage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** autoOpen: only the primary guide of a screen may open by itself, so one visit never opens two panels. */
export default function GuidePanel({ topicId, autoOpen = false }: { topicId: string; autoOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  const [isNew, setIsNew] = useState(false);
  const [ready, setReady] = useState(false);
  const user = getUserInfo();
  const topic = topicById(topicId, user?.role);
  const key = guideKey(user?.username ?? "", topicId);

  useEffect(() => {
    if (!topic) return;
    const store = storage();
    if (autoOpen && shouldAutoOpen(store, key)) {
      setOpen(true);
      writeRecord(store, key, topic.version); // recorded at first display: it can never auto-open again
    } else {
      setIsNew(hasNewerVersion(store, key, topic.version));
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicId]);

  const toggle = useCallback(() => {
    setOpen((value) => {
      if (!value && topic) {
        writeRecord(storage(), key, topic.version);
        setIsNew(false);
      }
      return !value;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, topic?.version]);

  if (!topic) return null;
  const note = user?.role ? topic.roleNotes?.[user.role] : undefined;
  const panelId = `guide-${topic.id}`;

  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-600 px-3 py-2 text-sm font-semibold text-slate-200 transition-colors hover:border-orange-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400"
      >
        <BookOpen size={15} aria-hidden="true" />
        Hướng dẫn
        {ready && isNew && <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-[11px] text-orange-200">Mới</span>}
      </button>
      {open && (
        <section id={panelId} aria-labelledby={`${panelId}-title`} className="mt-3 rounded-2xl border border-slate-700 bg-[#101925] p-5">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 id={`${panelId}-title`} className="text-base font-bold text-slate-100">{topic.title}</h2>
              <p className="mt-1 text-sm leading-6 text-slate-300">{topic.intro}</p>
            </div>
            <button type="button" onClick={toggle} aria-label="Đóng hướng dẫn" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2">
            {topic.steps.map((step, i) => (
              <li key={step.title} className="flex gap-3 text-sm leading-6 text-slate-300">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-xs font-bold text-orange-300" aria-hidden="true">{i + 1}</span>
                <span><strong className="text-slate-100">{step.title}.</strong> {step.text}</span>
              </li>
            ))}
          </ol>
          {note && <p className="mt-4 rounded-xl border border-slate-700 bg-slate-800/40 p-3 text-sm text-slate-200">{note}</p>}
          {topic.pitfalls.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Cần nhớ</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-300">
                {topic.pitfalls.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </div>
          )}
          <p className="mt-4 text-xs text-slate-500">Hướng dẫn chỉ tự mở một lần. Bạn có thể mở lại bất cứ lúc nào bằng nút “Hướng dẫn”.</p>
        </section>
      )}
    </div>
  );
}
