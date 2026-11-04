/** Hai chữ cái viết tắt cho ô avatar (thay ảnh icon theo vai trò của Header/Rail cũ). */
export function getMonogram(name: string | undefined | null): string {
  const clean = (name ?? '').trim();
  if (!clean) return 'AD';
  const parts = clean.split(/\s+/).filter(Boolean);
  const letters = parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : clean.slice(0, 2);
  return letters.toUpperCase();
}
