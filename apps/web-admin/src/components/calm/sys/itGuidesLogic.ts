/**
 * Hướng dẫn kỹ thuật (09/11/2026): videos for the IT role, the first one "Nối ACB của kế toán vào SePay". The content and the
 * video come from the API (GET /api/v1/it-guides, IT only), never from the web bundle or its public folder. Pure rules only.
 */
export type ItStep = { text: string; at: number; part?: string; where?: string; detail?: string[] };
export type ItPart = { id: string; title: string; who: string };
export type ItLesson = {
  id: string;
  title: string;
  summary: string;
  result: string;
  /** API paths, e.g. /it-guides/noi-acb-sepay/video */
  video: string;
  poster: string;
  /** Seconds. */
  duration: number;
  steps: ItStep[];
  parts?: ItPart[];
  notes?: string[];
  sources?: { title: string; href: string; read: string }[];
};

/** Only the IT role (the server checks again on every request). */
export const canViewItGuides = (role: string | null | undefined) => role === 'IT';

/** The steps under their part, in video order, each with its number in the video (1-based). */
export function stepsByPart(lesson: Pick<ItLesson, 'steps' | 'parts'>): { part: ItPart; steps: (ItStep & { no: number })[] }[] {
  const groups: { part: ItPart; steps: (ItStep & { no: number })[] }[] = [];
  lesson.steps.forEach((s, i) => {
    const id = s.part ?? '';
    let g = groups[groups.length - 1];
    if (!g || g.part.id !== id) {
      g = { part: lesson.parts?.find((p) => p.id === id) ?? { id, title: 'Các bước', who: '' }, steps: [] };
      groups.push(g);
    }
    g.steps.push({ ...s, no: i + 1 });
  });
  return groups;
}

/** "noi-acb-sepay" → "huong-dan-noi-acb-sepay.webm", the name the downloaded video gets. */
export const downloadName = (id: string) => `huong-dan-${id}.webm`;
