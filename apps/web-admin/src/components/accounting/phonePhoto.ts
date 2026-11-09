/**
 * Chụp chứng từ bằng điện thoại trên web (owner 09/11/2026: "user xài iPhone muốn chụp hóa đơn chứng từ up lên thì làm sao?").
 * An iPhone photo is often HEIC and 2–5 MB; the server takes JPG/PNG/PDF up to 2 MB. Before sending, a photo is redrawn in the
 * browser as a JPEG whose longest side is at most 2000 px (a receipt stays readable), and smaller again if it is still too big.
 * PDFs and small JPG/PNG files go as they are. Nothing leaves the phone except the file that is finally attached.
 */
export const SEND_LIMIT = 2 * 1024 * 1024;
export const ACCEPT = "image/*,application/pdf";

/** The size to draw at: longest side at most `max`, never enlarged. Pure, so it is tested without a browser. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!(longest > max)) return { width: Math.round(width), height: Math.round(height) };
  const k = max / longest;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}
/** Whether a file goes as it is (PDF, or a JPG/PNG already under the limit). */
export const sendsAsIs = (f: { type: string; size: number }) =>
  (f.type === "application/pdf" && f.size <= SEND_LIMIT) || (["image/jpeg", "image/png"].includes(f.type) && f.size <= SEND_LIMIT);
export const isPhoto = (f: { type: string; name: string }) => f.type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name);
export const jpegName = (name: string) => `${name.replace(/\.[^.]+$/, "") || "chung-tu"}.jpg`;

function load(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
    img.src = url;
  });
}
const encode = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", quality));

/**
 * A file ready to attach, or a sentence saying why it cannot be. Photos the browser cannot open (a HEIC photo on a computer
 * that does not read HEIC) are refused with what to do instead.
 */
export async function prepareForUpload(file: File): Promise<File | string> {
  if (sendsAsIs(file)) return file;
  if (file.type === "application/pdf") return `“${file.name}” lớn hơn 2 MB. Chụp lại từng trang bằng camera, hoặc nén PDF trước khi gửi.`;
  if (!isPhoto(file)) return `“${file.name}” không phải ảnh hoặc PDF.`;
  let img: HTMLImageElement;
  try { img = await load(file); }
  catch { return `Máy này chưa mở được ảnh “${file.name}”. Gửi từ điện thoại (Safari, Chrome), hoặc chụp lại rồi chọn ảnh mới.`; }
  for (const [max, quality] of [[2000, 0.82], [1600, 0.75], [1280, 0.7]] as const) {
    const size = fitWithin(img.naturalWidth, img.naturalHeight, max);
    const canvas = document.createElement("canvas");
    canvas.width = size.width; canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(img, 0, 0, size.width, size.height);
    const blob = await encode(canvas, quality);
    if (blob && blob.size <= SEND_LIMIT) return new File([blob], jpegName(file.name), { type: "image/jpeg", lastModified: Date.now() });
  }
  return `Ảnh “${file.name}” vẫn lớn hơn 2 MB sau khi thu nhỏ. Chụp lại gần hơn, chỉ lấy phần chứng từ.`;
}
