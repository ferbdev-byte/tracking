# 16 — Hệ thống hướng dẫn tích hợp (onboarding + trợ giúp)

Ngày 02/11/2026. Đặc tả; chưa sửa code. **(CÓ)** = đã có; **(MỚI)** = đề xuất. Mục tiêu: nhân viên mới tự làm quen **mà không bị buộc xem hướng dẫn sau mỗi lần thao tác**, và mở lại bất kỳ lúc nào.

## 1. Hiện trạng tái sử dụng được

| Thành phần (CÓ) | Vị trí | Dùng lại cho |
|---|---|---|
| Hướng dẫn hình ảnh Kế toán (10 mục) | `app/accounting/guide/page.tsx` | Nội dung bài viết Trung tâm trợ giúp (chuyển thành dữ liệu) |
| Hướng dẫn Công & Lương | `components/payroll/PayrollGuide.tsx` + `payrollGuideContent.json` (có trường `roles`, đã bỏ IT) | Mẫu schema nội dung theo vai trò |
| Trang Hướng dẫn tổng | `app/help/page.tsx`, `content/workspaceHelp.ts`, `adminGuide.ts` | Phần hướng dẫn quản trị hệ thống |
| Nút “Xem hướng dẫn bằng hình ảnh” | `WorkPayWorkspace`, `AccountingWorkspace` | Điểm vào hướng dẫn theo ngữ cảnh |

Hạn chế hiện tại: nội dung nằm rải rác, không có tiến độ theo người dùng, không có tooltip theo trường, không có chế độ thực hành, lỗi API hiển thị nguyên chuỗi.

## 2. Nguyên tắc

1. **Không bao giờ chặn việc đang làm.** Mọi hướng dẫn là *lớp phủ có thể đóng* (Esc, nút Đóng); không modal bắt buộc, không đếm giây.
2. **Hiện một lần, nhớ mãi.** Chuyến tham quan tự bật **tối đa một lần** mỗi (người dùng × phiên bản nội dung); đóng = không hiện lại tự động. Có thể mở lại bằng “Xem lại hướng dẫn”.
3. **Hướng dẫn gắn với việc, không gắn với màn hình.** Gợi ý xuất hiện khi người dùng làm *lần đầu* một tác vụ có rủi ro (ghi nhận tiền, duyệt, quyết toán), không xuất hiện khi họ đã thành thạo.
4. **Có thể bỏ qua toàn bộ:** tùy chọn “Tôi đã quen, đừng tự hiện hướng dẫn” trong menu người dùng (lưu cờ).
5. **Đúng sự thật:** nội dung không được nói hệ thống “tự chuyển tiền”, “đồng bộ ngân hàng”. Mỗi bài có trường `lastVerifiedAgainst` (phiên bản mã) để phát hiện nội dung lỗi thời.
6. **Chung một design system** (`17` §2): cùng token màu/chữ, cùng thành phần.

## 3. Kiến trúc nội dung

### 3.1 Registry nội dung (MỚI)

Một thư mục `apps/web-admin/src/content/guides/` chứa các tệp dữ liệu (không viết cứng trong JSX), mỗi tệp một chủ đề, **kiểm tra bằng JSON Schema trong CI**:

```ts
type GuideArticle = {
  id: string;                    // "chi-tien/ghi-nhan"
  title: string;                 // tiếng Việt, ≤ 70 ký tự
  roles: Role[];                 // ai thấy
  area: 'thu' | 'chi' | 'ung' | 'no' | 'luong' | 'ngan-hang' | 'doi-soat' | 'bao-cao' | 'chung';
  summary: string;               // 1–2 câu
  steps: { text: string; image?: string; fieldRef?: string }[]; // fieldRef = id ô nhập để làm nổi bật
  example?: { title: string; inputs: Record<string,string>; result: string }; // ví dụ số liệu mẫu
  pitfalls: string[];            // lỗi hay gặp
  related: string[];             // id bài liên quan
  lastVerifiedAgainst: string;   // ví dụ "api-server@<commit>"
  version: number;               // tăng khi nội dung đổi
};
```

Bài hiện có (10 mục kế toán + 4 mục công & lương) được **chuyển** vào registry; không viết lại từ đầu.

### 3.2 Tiến độ người dùng (MỚI)

Bảng `UserGuideProgress` (migration thêm bảng, không đụng dữ liệu cũ):

| Cột | Ý nghĩa |
|---|---|
| `userId`, `organizationId` | khóa (unique `(userId, key)`) |
| `key` | `tour:accountant-home`, `tip:payment-first-time`, `article:chi-tien/ghi-nhan` |
| `contentVersion` | phiên bản nội dung đã xem |
| `state` | `SEEN`, `DISMISSED`, `COMPLETED` |
| `updatedAt` | |

API (MỚI): `GET /guide/progress` (mọi vai trò, chỉ của mình), `PUT /guide/progress/:key`. Không lưu nội dung nhập của người dùng. Có `localStorage` làm cache; nếu API lỗi thì **mặc định không hiện** (an toàn, không làm phiền).

## 4. Onboarding theo vai trò

### 4.1 Chuyến tham quan lần đầu (tối đa 5 bước, ≤ 60 giây)

| Vai trò | Bước | Nội dung | Điểm nhấn trên UI |
|---|---|---|---|
| ACCOUNTANT | 1 | “Đây là **Việc của tôi**: mỗi dòng là một việc kèm nút hành động.” | Hộp việc |
| | 2 | “Bốn chip cho biết **hồ sơ / thanh toán / ghi sổ / đối soát** — chúng độc lập.” | Dải chip ở chi tiết (hoặc hồ sơ mẫu) |
| | 3 | “**Ghi nhận** nghĩa là bạn xác nhận tiền *đã* chi/thu ngoài hệ thống; hệ thống không chuyển tiền.” | Nút Ghi nhận |
| | 4 | “Sao kê là dữ liệu **bạn nhập**; hệ thống không kết nối ngân hàng.” | Tab Ngân hàng |
| | 5 | “Mở lại hướng dẫn bằng nút **Trợ giúp** ở góc phải.” | Nút Trợ giúp |
| SUPER_ADMIN | 1–5 | Như trên + “**Chờ tôi duyệt**: duyệt không chuyển tiền”, “Bạn không thể duyệt hồ sơ do chính mình lập”, “Điều chỉnh lương: duyệt hay từ chối đều có lý do và để lại lịch sử” | Hộp duyệt |
| IT | 1–3 | “IT không có quyền tài chính”, “Nhật ký kỹ thuật”, “Xin quyền bảo trì” (khi D-08 có) | Menu |
| EMPLOYEE (D-04) | 1–3 | “Đề nghị của tôi”, “Trạng thái từng bước”, “Cách hủy” | Cổng nhân viên |

Kích hoạt: lần đăng nhập đầu tiên có vai trò đó **và** trạng thái `tour:<role>` chưa `DISMISSED/COMPLETED`. Nút **Bỏ qua** luôn có; bỏ qua = `DISMISSED` (không hiện lại tự động).

### 4.2 Gợi ý lần đầu theo tác vụ (không phải chuyến tham quan)

Chỉ hiện **trước lần đầu** người dùng thực hiện, một khung nhỏ không chặn, tự biến mất khi bắt đầu nhập:

| Tác vụ | Gợi ý |
|---|---|
| Ghi nhận khoản chi/thu đầu tiên | “Nhập số tiền **đã chi thực tế**. Nếu chi một phần, phần còn lại vẫn để mở.” |
| Duyệt hồ sơ đầu tiên (SA) | “Duyệt chỉ cho phép chi. Nó **không** tạo bản ghi tiền.” |
| Quyết toán ứng đầu tiên | “Mỗi khoản chi cần chứng từ; nếu thiếu, ghi lý do.” |
| Nhập sao kê đầu tiên | “Dùng mẫu 5 cột; xem trước sẽ báo lỗi từng dòng.” |
| Lập điều chỉnh lương đầu tiên | “Phiếu đã phát hành không sửa trực tiếp. Điều chỉnh là chứng từ riêng và cần SUPER_ADMIN duyệt.” |

## 5. Tooltip theo ngữ cảnh

- **Từ điển thuật ngữ** (nguồn duy nhất, `glossary.ts`): Ghi nhận, Đối soát, Ghép sao kê, Đối chiếu hồ sơ, Đã chốt công, Đã phát hành phiếu lương, Quyết toán, Hoàn ứng, Điều chỉnh, Đảo sổ, Công nợ quá hạn, Số còn lại. Mỗi mục ≤ 2 câu và 1 ví dụ số.
- Hiển thị: biểu tượng “?” cạnh nhãn, hoạt động bằng **hover và focus và chạm** (không chỉ hover), `aria-describedby`, đóng bằng Esc.
- Chỉ gắn tooltip cho thuật ngữ dễ nhầm (danh sách trên) và các trường có quy tắc (mã giao dịch duy nhất, ngày không tương lai). Không gắn cho mọi trường.

## 6. Hướng dẫn biểu mẫu từng bước

Mỗi biểu mẫu nhiều bước (`17` S04, S06, S07, S12) có **ngăn trợ giúp bên phải** (thu gọn mặc định trên màn hẹp):

| Thành phần | Quy tắc |
|---|---|
| Tiêu đề bước | “Bước 2/4 · Đính kèm chứng từ” |
| Vì sao cần | 1 câu (“Hồ sơ chi cần chứng từ hoặc lý do thiếu để được gửi duyệt.”) |
| Ví dụ điền | Nút “Điền ví dụ” **chỉ ở chế độ thực hành** (không ghi vào dữ liệu thật) |
| Kiểm tra tức thì | Lỗi hiện **ngay cạnh trường** khi rời trường (blur), không chờ bấm Gửi; có biểu tượng + chữ, không chỉ màu |
| Lưu nháp | “Đã lưu nháp lúc 14:32” (tự lưu 30 giây một lần, `PUT /entries/:id`); thoát khi chưa lưu ⇒ hỏi |

## 7. Thông báo lỗi kèm cách khắc phục

Quy ước: **Điều gì xảy ra · Vì sao · Làm gì tiếp.** Nguồn duy nhất: `errorCatalog.ts` ánh xạ `code` (hoặc thông điệp tiếng Việt hiện có từ `AccountingError`) → thông điệp. Dưới đây là phần lõi (mã hiện có hoặc đã đề xuất ở `15` §7):

| Mã | Thông điệp | Cách khắc phục (nút) |
|---|---|---|
| `STALE_VERSION` | “Hồ sơ vừa được người khác cập nhật.” | **Tải lại** (giữ nội dung đang nhập, hiển thị khác biệt) |
| `DUPLICATE_REFERENCE` | “Mã giao dịch này đã được ghi cho một khoản khác.” | **Xem khoản đó**; kiểm tra lại mã trên chứng từ |
| `OVER_REMAINING` | “Số tiền lớn hơn số còn lại ({còn lại}).” | Điền sẵn số còn lại |
| `SELF_APPROVAL` | “Bạn đã lập hồ sơ này nên không tự duyệt được.” | **Chuyển cho người duyệt** |
| `PAYROLL_PUBLISHED_LOCKED` | “Phiếu lương đã phát hành, không sửa trực tiếp được.” | **Tạo yêu cầu điều chỉnh** |
| `PAYROLL_FORBIDDEN` | “Chỉ SUPER_ADMIN được duyệt điều chỉnh lương.” | **Gửi cho SUPER_ADMIN** |
| Thiếu chứng từ | “Bổ sung chứng từ hoặc ghi lý do chưa có trước khi gửi duyệt.” | **Thêm chứng từ** / **Ghi lý do** |
| Ngày tương lai | “Ngày ghi nhận không được sau hôm nay.” | Đặt ngày = hôm nay |
| Mất mạng sau khi gửi | “Chưa biết yêu cầu đã được ghi chưa.” | **Kiểm tra trạng thái** (gọi lại cùng mã thao tác; không tạo bản ghi mới) |
| 500/503 | “Hệ thống đang gặp sự cố. Mã tham chiếu: {requestId}.” | **Thử lại**; gửi mã cho IT |

Mã tham chiếu `requestId` (MỚI, F20) đưa vào mọi phản hồi lỗi để IT truy vết mà không lộ dữ liệu nhạy cảm.

## 8. Trung tâm trợ giúp

- **Vị trí:** nút “Trợ giúp” cố định ở góc trên phải mọi màn tài chính; phím tắt `?`; mở ngăn bên phải (không rời trang).
- **Nội dung (theo vai trò hiện tại):** (1) “Việc đang làm” — bài liên quan màn hiện tại (`area` + route); (2) Tìm kiếm toàn văn trong registry (client, không gửi chuỗi tìm kiếm ra ngoài); (3) Danh sách theo quy trình: Thu, Chi, Tạm ứng, Công nợ, Lương, Sao kê & Đối soát; (4) Thuật ngữ; (5) “Xem lại chuyến tham quan”; (6) “Báo nội dung sai” (gửi `articleId` + ghi chú tới IT, không đính kèm dữ liệu tài chính).
- **Mỗi bài:** các bước có ảnh, **ví dụ bằng số**, lỗi thường gặp, bài liên quan, dấu “cập nhật lần cuối”.

### 8.1 Ví dụ minh họa bắt buộc (dữ liệu mẫu, có nhãn “mẫu”)

| Quy trình | Ví dụ |
|---|---|
| Chi một phần | Hồ sơ chi 10.000.000 ₫; ghi nhận 4.000.000 ₫ ⇒ còn 6.000.000 ₫, trạng thái thanh toán “Một phần”; hồ sơ vẫn “Đã duyệt” |
| Ghi nhận từ sao kê | Dòng sao kê OUT 4.000.000 ₫ mã ABC123 ⇒ hệ thống gợi ý hồ sơ còn 6.000.000 ₫ ⇒ xác nhận ⇒ ghi + khớp |
| Tạm ứng | Chi ứng 3.000.000; quyết toán chi 2.000.000; hoàn 1.000.000 ⇒ còn giải trình 0 |
| Điều chỉnh lương | Phiếu 6.500.000; đổi “Lương cơ bản” 7.000.000 → 7.500.000 ⇒ chênh +500.000; chờ SUPER_ADMIN duyệt; phiếu gốc không đổi |
| Đảo ghi nhận sai | Ghi nhầm 4.000.000 thay 400.000 ⇒ yêu cầu điều chỉnh + lý do ⇒ người khác duyệt ⇒ tạo bản ghi đảo; bản gốc giữ nguyên |

Số liệu ví dụ **do tài liệu cung cấp**, không lấy từ dữ liệu thật.

## 9. Chế độ thực hành (dữ liệu mẫu tách biệt) — D-18

**Mục tiêu:** cho người mới thao tác đủ quy trình mà không có rủi ro với sổ thật.

| Quyết định thiết kế | Nội dung |
|---|---|
| Cô lập | Mỗi tổ chức thật có **một tổ chức thực hành** (cờ `Organization.kind='PRACTICE'`, MỚI, migration thêm cột nullable) với tài khoản thử cùng vai trò; dữ liệu **không bao giờ** trộn với tổ chức thật (mọi truy vấn đã lọc `organizationId`; đã kiểm chứng cách ly tenant ở P0) |
| Bật/tắt | Công tắc **“Chế độ thực hành”** trong menu người dùng; khi bật: dải màu cố định ở đầu mọi màn “ĐANG THỰC HÀNH — dữ liệu mẫu, không ảnh hưởng sổ thật”; phiên chuyển sang token thực hành (JWT khác, claim `practice=true`) |
| Dữ liệu mẫu | Bộ seed cố định (ví dụ 12 hồ sơ ở các trạng thái, 2 dòng sao kê, 1 kỳ lương đã phát hành) tạo bằng script `seedPractice(orgId)`; nút **Đặt lại dữ liệu mẫu** |
| Giới hạn an toàn | Thực hành **không** gửi thông báo đẩy, **không** tải tệp lên bucket thật (dùng storage giả), **không** có tài khoản ngân hàng thật; không thể chuyển dữ liệu từ thực hành sang thật |
| Kiểm thử | Bắt buộc: test khẳng định không có truy vấn chéo tổ chức; token thực hành không truy cập được tổ chức thật |
| Chưa quyết định | Ai được bật (mọi vai trò hay chỉ người mới), thời hạn dữ liệu, nhiều người dùng chung một tổ chức thực hành hay mỗi người một bản |

Chế độ thực hành **không phải** môi trường staging: nó sống trong cùng database sản xuất nhưng ở tổ chức riêng, nên cần D-18 xác nhận chấp nhận rủi ro vận hành đó; phương án thay thế là một môi trường demo hoàn toàn tách biệt (chi phí hạ tầng cao hơn).

## 10. Quy tắc hiển thị tự động (tóm tắt)

| Điều kiện | Hành vi |
|---|---|
| Lần đăng nhập đầu, vai trò có chuyến tham quan chưa xem | Hỏi “Xem hướng dẫn nhanh (1 phút)?” — **Có / Để sau / Không hỏi lại** |
| Đã chọn Để sau | Hỏi tối đa 2 lần nữa (mỗi lần cách ≥ 3 ngày), sau đó dừng |
| Đã xem/Bỏ qua | Không tự hiện; chỉ mở khi người dùng bấm |
| Nội dung đổi `version` | Hiện chấm “Mới” trên nút Trợ giúp, **không** tự mở |
| Người dùng bật “đừng tự hiện” | Không hiện gì tự động, mọi thứ vẫn mở được bằng tay |

## 11. Đo lường (riêng tư, tối thiểu)

Sự kiện ẩn danh theo tổ chức: `tour_started/completed/dismissed`, `help_opened(area)`, `article_viewed(id)`, `error_shown(code)`, `task_completed(type, durationMs, steps)`. Không ghi nội dung nhập, số tiền, tên đối tượng. Dùng để: tìm bước người mới bỏ dở, lỗi hay gặp, thời gian hoàn thành tác vụ (cơ sở đo ở `19` §3). Cần PO đồng ý chính sách dữ liệu trước khi bật.

## 12. Tiêu chí chấp nhận (tóm tắt, chi tiết `19`)

AC-HELP-01…08: hướng dẫn không chặn thao tác; tự hiện tối đa một lần/phiên bản; mở lại bằng nút/`?`; tìm kiếm trả bài đúng vai trò; mọi mã lỗi trong catalog có thông điệp + cách khắc phục; chế độ thực hành cô lập (test tự động); không nội dung nào nói “tự chuyển tiền/đồng bộ ngân hàng” (kiểm tra bằng lint nội dung).
