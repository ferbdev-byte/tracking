/**
 * Giao việc (owner 04/11/2026): API calls and pure helpers for the "Đã giao" list, the assign form and "báo xong".
 * Server: POST /tasks, GET /tasks/assigned, POST /tasks/:id/complete (multipart), GET /tasks/:id/photos.
 */
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const auth = async () => ({ Authorization: `Bearer ${await getAuthToken()}` });

export interface AssignedTask {
  id: string; name: string; description: string | null; status: string; assignedTo: string; assigneeName: string;
  createdAt: string; dueAt: string | null; requirePhoto: boolean; completedAt: string | null; completionNote: string | null; photoCount: number;
}

export interface NewPoint { name: string; latitude: number; longitude: number }
export const TASK_POINTS_MAX = 10;
export async function createTasks(input: { name: string; description?: string | null; assigneeIds: string[]; dueAt: string | null; requirePhoto: boolean; points?: NewPoint[] }) {
  const res = await axios.post(`${API_URL}/api/v1/tasks`, input, { headers: await auth(), timeout: 30000 });
  return res.data?.data || [];
}

export async function getAssignedTasks(): Promise<AssignedTask[]> {
  const res = await axios.get(`${API_URL}/api/v1/tasks/assigned`, { headers: await auth(), timeout: 30000 });
  return res.data?.data || [];
}

/** Online only: photos must reach the server before the task counts as done. */
export async function completeTask(taskId: string, photos: { uri: string }[], note: string) {
  const form = new FormData();
  photos.forEach((p, i) => form.append('photos', { uri: p.uri, name: `xong-${i + 1}.jpg`, type: 'image/jpeg' } as any));
  if (note.trim()) form.append('note', note.trim());
  const res = await axios.post(`${API_URL}/api/v1/tasks/${encodeURIComponent(taskId)}/complete`, form, {
    headers: { ...(await auth()), 'Content-Type': 'multipart/form-data' }, timeout: 120000,
  });
  return res.data?.data;
}

export async function getTaskPhotos(taskId: string): Promise<string[]> {
  const res = await axios.get(`${API_URL}/api/v1/tasks/${encodeURIComponent(taskId)}/photos`, { headers: await auth(), timeout: 30000 });
  return res.data?.data || [];
}

// ---------- pure helpers ----------
const VN = 7 * 3600000;
const pad = (n: number) => String(n).padStart(2, '0');
/** YYYY-MM-DD of an instant in Vietnam time. */
export const vnDay = (ms: number) => { const d = new Date(ms + VN); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const vnHm = (ms: number) => { const d = new Date(ms + VN); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };

export type DueChoice = 'today' | 'tomorrow' | 'none';
/** "Hôm nay"/"Ngày mai" + HH:MM → ISO with +07:00; "Không có hạn" → null. Bad time → null result with error. */
export function dueFromChoice(choice: DueChoice, time: string, now = Date.now()): { dueAt: string | null; error?: string } {
  if (choice === 'none') return { dueAt: null };
  const m = /^([01]?\d|2[0-3])[:.h]?([0-5]\d)$/.exec(time.trim());
  if (!m) return { dueAt: null, error: 'Nhập giờ dạng 11:30' };
  const day = vnDay(now + (choice === 'tomorrow' ? 86400000 : 0));
  const iso = `${day}T${pad(Number(m[1]))}:${m[2]}:00+07:00`;
  if (choice === 'today' && Date.parse(iso) <= now) return { dueAt: null, error: 'Giờ này đã qua, chọn giờ muộn hơn hoặc Ngày mai' };
  return { dueAt: iso };
}

export const isOverdue = (t: { status: string; dueAt: string | null }, now = Date.now()) =>
  t.status !== 'COMPLETED' && !!t.dueAt && Date.parse(t.dueAt) < now;

/** "Hạn 11:30" (today), "Hạn 11:30 05/11", "Quá hạn 2 giờ", "Không có hạn". */
export function dueLabel(t: { status: string; dueAt: string | null }, now = Date.now()): string {
  if (!t.dueAt) return 'Không có hạn';
  const due = Date.parse(t.dueAt);
  if (isOverdue(t, now)) {
    const min = Math.floor((now - due) / 60000);
    return min < 60 ? `Quá hạn ${Math.max(1, min)} phút` : min < 1440 ? `Quá hạn ${Math.floor(min / 60)} giờ` : `Quá hạn ${Math.floor(min / 1440)} ngày`;
  }
  const d = new Date(due + VN);
  return vnDay(due) === vnDay(now) ? `Hạn ${vnHm(due)}` : `Hạn ${vnHm(due)} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`;
}

export type AssignedFilter = 'open' | 'late' | 'done';
/** Đang làm = not done; Quá hạn = not done and past due; Xong hôm nay = completed today (VN). */
export function filterAssigned(list: AssignedTask[], filter: AssignedFilter, now = Date.now()) {
  if (filter === 'late') return list.filter(t => isOverdue(t, now));
  if (filter === 'done') return list.filter(t => t.status === 'COMPLETED' && !!t.completedAt && vnDay(Date.parse(t.completedAt)) === vnDay(now));
  return list.filter(t => t.status !== 'COMPLETED')
    .sort((a, b) => Number(isOverdue(b, now)) - Number(isOverdue(a, now)) || (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity));
}

export const TASK_PHOTO_MAX = 3;
