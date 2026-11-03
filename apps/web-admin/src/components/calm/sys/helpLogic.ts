import type { GuideChapter } from '@/content/adminGuide';

/** Logic thuần của /help (SH-HELP) — di chuyển từ app/help/page.tsx, không đổi hành vi. */

export type HelpChapter = GuideChapter & { href?: string; itOnly?: boolean };

/** Chương theo vai trò (SH-281): chương `itOnly` chỉ IT. */
export function chaptersForRole(chapters: HelpChapter[], role?: string | null): HelpChapter[] {
  return chapters.filter((item) => !item.itOnly || role === 'IT');
}

/** Lọc theo từ khoá (SH-272): khớp chương, phần, bước, đoạn, ghi chú, cảnh báo, ô bảng; `normalize` = reportSearchText. */
export function filterHelpChapters(chapters: HelpChapter[], rawQuery: string, normalize: (s: string) => string): HelpChapter[] {
  const query = normalize(rawQuery);
  if (!query) return chapters;
  return chapters
    .map((chapter) => {
      const matchChapterTitle = normalize(chapter.title).includes(query);
      const filteredSections = chapter.sections.filter((sec) => {
        const matchTitle = normalize(sec.title).includes(query);
        const matchSummary = normalize(sec.summary).includes(query);
        const matchSteps = sec.steps?.some((s) => normalize(s.title).includes(query) || normalize(s.desc).includes(query));
        const matchParagraphs = sec.paragraphs?.some((p) => normalize(p).includes(query));
        const matchNotes = sec.notes?.some((n) => normalize(n).includes(query));
        const matchWarnings = sec.warnings?.some((w) => normalize(w).includes(query));
        const matchTables = sec.tables?.rows.some((row) => row.some((cell) => normalize(cell).includes(query)));
        return matchChapterTitle || matchTitle || matchSummary || matchSteps || matchParagraphs || matchNotes || matchWarnings || matchTables;
      });
      return { ...chapter, sections: filteredSections };
    })
    .filter((chapter) => chapter.sections.length > 0);
}

export function countSections(chapters: HelpChapter[]): number {
  return chapters.reduce((acc, ch) => acc + ch.sections.length, 0);
}

/** Deep link (SH-277): `#<chapterId>`, `#sec-<sectionId>`, `#<sectionId>` → mục tiêu + chương cha. */
export function resolveHashTarget(chapters: HelpChapter[], rawHashInput: string): { baseId: string; isSection: boolean; parentChapterId: string | null } | null {
  const rawHash = rawHashInput.replace(/^#/, '');
  if (!rawHash) return null;
  const baseId = rawHash.startsWith('sec-') ? rawHash.replace('sec-', '') : rawHash;
  const isSection = rawHash.startsWith('sec-') || Boolean(chapters.some((ch) => ch.sections.some((s) => s.id === baseId)));
  const parentChapter = chapters.find((ch) => ch.id === baseId || ch.sections.some((s) => s.id === baseId));
  return { baseId, isSection, parentChapterId: parentChapter ? parentChapter.id : null };
}

/** Trạng thái mở ban đầu: chương đầu mở sẵn (SH-275). */
export function initialExpanded(chapters: HelpChapter[]): Record<string, boolean> {
  const init: Record<string, boolean> = {};
  chapters.forEach((ch, idx) => {
    init[ch.id] = idx === 0;
  });
  return init;
}
