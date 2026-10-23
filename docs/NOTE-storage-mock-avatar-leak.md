# Ghi Chú Kỹ Thuật: Lỗ Hổng uploadAvatarToStorage Thiếu Check Mock Storage

- **Tệp nguồn liên quan**: `apps/api-server/src/utils/storage.ts` (dòng 28 - 66)
- **Mức độ rủi ro**: Trung bình / Cao (Nguy cơ rò rỉ dữ liệu hoặc ghi nhầm file vào Bucket Storage của Production từ môi trường Dev/Test)
- **Trạng thái**: Đã ghi nhận (Sẽ khắc phục tại nhánh sửa lỗi riêng, không sửa trong nhánh `feat/payroll-backend`).

---

## 1. Mô tả chi tiết vấn đề

Trong `apps/api-server/src/utils/storage.ts`, các hàm lưu trữ khác đều có điều kiện kiểm tra biến môi trường `TEST_MODE_MOCK_STORAGE`:
- `uploadCheckinPhotoBuffer` (dòng 69): Khi `TEST_MODE_MOCK_STORAGE === 'true'`, lưu vào thư mục local `uploads/checkins/`.
- `getSignedUrl` (dòng 94): Trả về đường dẫn mock local `/api/v1/files/local/...`.
- `deleteStorageObject` (dòng 116): Xóa file local trong thư mục `uploads/`.

**Tuy nhiên**, hàm `uploadAvatarToStorage` (dòng 28-66):
```typescript
export const uploadAvatarToStorage = async (filePath: string, filename: string, mimeType: string): Promise<string> => {
  if (!supabase) {
    try { fs.unlinkSync(filePath); } catch (e) {}
    throw new Error('Supabase Storage is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY). Local fallback is disabled.');
  }

  try {
    const fileBuffer = fs.readFileSync(filePath);
    const { data, error } = await supabase.storage
      .from('avatars')
      .upload(filename, fileBuffer, { contentType: mimeType, upsert: true });
...
```
**Hàm này hoàn toàn thiếu đoạn kiểm tra `if (process.env.TEST_MODE_MOCK_STORAGE === 'true')`**.

Do đó:
Nếu môi trường Dev vẫn đọc file `.env` chứa `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` của Production, thì dù có đặt `TEST_MODE_MOCK_STORAGE="true"`, khi người dùng đổi avatar qua endpoint `/api/v1/auth/avatar` hoặc Admin đổi avatar tài khoản qua `/api/v1/admin/accounts/:id/avatar`, **ảnh đại diện vẫn bị tải trực tiếp lên bucket `avatars` của Production trên Supabase**!

---

## 2. Giải pháp phòng ngừa tạm thời (Workaround khi chạy Dev)

Trong phiên làm việc terminal PowerShell khi chạy dev server, **bắt buộc vô hiệu hóa** hai biến:
```powershell
$env:TEST_MODE_MOCK_STORAGE    = "true"
$env:SUPABASE_URL              = "http://127.0.0.1:54321"   # Trỏ vào endpoint dummy không tồn tại
$env:SUPABASE_SERVICE_ROLE_KEY = "disabled_mock_key"
```
Khi hai biến này bị vô hiệu, client `supabase` không thể kết nối tới Production, triệt tiêu 100% rủi ro ghi nhầm vào bucket Production.

---

## 3. Kế hoạch khắc phục dài hạn (Thực hiện ở nhánh riêng)

Tạo nhánh riêng (ví dụ `fix/storage-avatar-mock`) để bổ sung nhánh xử lý lưu local cho `uploadAvatarToStorage`:
```typescript
if (process.env.TEST_MODE_MOCK_STORAGE === 'true') {
  const targetPath = path.join(__dirname, '../../uploads/avatars', filename);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.copyFileSync(filePath, targetPath);
  try { fs.unlinkSync(filePath); } catch (e) {}
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  return `${API_URL}/api/v1/files/local/avatars/${filename}?t=${Date.now()}`;
}
```
