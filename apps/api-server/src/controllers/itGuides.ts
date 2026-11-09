import { Response } from 'express';
import fs from 'fs';
import path from 'path';
import { AuthorizedRequest } from '../middleware/authorization';

/**
 * Hướng dẫn kỹ thuật cho IT (09/11/2026): screen-recorded videos with their steps, the first one "Nối ACB của kế toán vào
 * SePay". Only the IT role reads them, so the files sit with the API (assets/it-guides), never in the web's public folder: the
 * web fetches the content and the video with the user's token. guides.json is written by scripts/video-guides/record.cjs.
 */
const DIR = path.join(__dirname, '../../assets/it-guides');
const FILES = { video: { ext: 'webm', type: 'video/webm' }, poster: { ext: 'jpg', type: 'image/jpeg' } } as const;

type Lesson = { id: string };
const lessons = (): Lesson[] => JSON.parse(fs.readFileSync(path.join(DIR, 'guides.json'), 'utf8')).lessons ?? [];
const forbidden = (res: Response) => res.status(403).json({ error: 'Chỉ tài khoản vai trò IT xem được hướng dẫn này.', code: 'IT_ONLY' });

/** GET /it-guides — the lessons (title, steps with their times in the video, notes, sources). */
export function listItGuides(req: AuthorizedRequest, res: Response) {
  if (req.authUser?.role !== 'IT') return forbidden(res);
  res.set('Cache-Control', 'private, no-store');
  return res.json({ lessons: lessons() });
}

/** GET /it-guides/:id/video | /it-guides/:id/poster — only for a lesson listed in guides.json (no path from the request). */
export function itGuideFile(req: AuthorizedRequest, res: Response) {
  if (req.authUser?.role !== 'IT') return forbidden(res);
  const kind = FILES[req.params.kind as keyof typeof FILES];
  const lesson = kind && lessons().find((l) => l.id === req.params.id);
  const file = lesson && path.join(DIR, `${lesson.id}.${kind.ext}`);
  if (!file || !fs.existsSync(file)) return res.status(404).json({ error: 'Không có hướng dẫn này.' });
  res.set('Cache-Control', 'private, no-store');
  res.type(kind.type);
  return res.sendFile(file);
}
