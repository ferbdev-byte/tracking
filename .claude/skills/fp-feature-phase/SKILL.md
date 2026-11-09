---
name: fp-feature-phase
description: "Điều phối một giai đoạn làm việc trên FieldPulse (Bảo Long Scrap) từ hiểu bối cảnh → sửa code API/web/mobile → kiểm chứng và soát tiền/quyền → phát hành Render/Vercel/OTA → báo cáo tiếng Việt, với các agent fp-analyst, fp-verifier, fp-money-guard, fp-reporter. Dùng khi chủ giao một tính năng, một giai đoạn, một lỗi cần sửa rồi phát hành ('làm giai đoạn…', 'làm tính năng…', 'thêm/sửa … rồi deploy', 'tiếp tục giai đoạn sau', 'sửa lỗi này trên production'), và cho yêu cầu làm lại một phần ('kiểm lại', 'chạy lại test', 'chỉ deploy', 'viết lại báo cáo', 'bổ sung theo góp ý'). Không dùng cho câu hỏi giải thích, sửa một dòng hiển nhiên, tài liệu/roadmap không đụng code, hay cấu hình SePay/ACB (đang hoãn)."
---

# Điều phối một giai đoạn FieldPulse

Một giai đoạn chỉ xong khi: code đúng, có bằng chứng từ đúng môi trường, không khoản tiền nào ghi sai hay ghi hai lần, đã phát hành theo đúng thứ tự, và báo cáo khớp với những gì chủ tự thử thấy. CLAUDE.md của dự án luôn được ưu tiên hơn skill này.

**Cách làm việc của chủ:** làm liên tục hết các bước, không hỏi "làm tiếp không?". Chỉ dừng hỏi khi yêu cầu mâu thuẫn, thiếu thông tin có thể làm sai tiền/lương/quyền, cần bí mật hay đăng nhập chỉ chủ có, hoặc test lỗi mà không tự sửa được.

## Bước 0: Xác định đang ở đâu
Thư mục trao đổi: `scratch/harness/<slug>/` (`scratch/` đã nằm trong gitignore; `<slug>` ngắn, tiếng Anh, ví dụ `it-guides`).
- Chưa có thư mục → chạy từ bước 1.
- Có thư mục và chủ yêu cầu sửa một phần (kiểm lại, deploy, báo cáo) → chỉ chạy bước đó và các bước sau nó cần.
- Có thư mục nhưng yêu cầu mới khác hẳn → đổi tên thư mục cũ thành `<slug>-<yyyymmdd-hhmm>` rồi chạy mới.
Việc mới làm trong worktree và nhánh riêng; xem `git worktree list` trước.

## Các bước
| Bước | Chế độ chạy | Ai | Đầu ra |
| --- | --- | --- | --- |
| 1. Hiểu | Agent phụ (một lần) | `fp-analyst` | `01_analyst_brief.md` |
| 2. Làm | Phiên chính | phiên chính | code + test, commit theo từng phần; `02_main_changes.md` |
| 3. Kiểm | Agent phụ song song (một tin nhắn, hai lệnh gọi) | `fp-verifier` + `fp-money-guard` | `03_verifier_results.md`, `03_guard_findings.md` |
| 4. Phát hành | Phiên chính | phiên chính, theo `fp-release` | `04_main_release.md` |
| 5. Báo cáo | Agent phụ (một lần) | `fp-reporter` | `docs/<khu-vực>/giai-doan-N/BAO-CAO.md` |

Gọi agent bằng `Agent` với `subagent_type` là tên file trong `.claude/agents/` (`fp-analyst`…). Mỗi lời gọi kèm: yêu cầu nguyên văn của chủ, đường dẫn thư mục trao đổi, commit gốc/đích, app bị đổi.

### 1. Hiểu
Gọi `fp-analyst`. Đọc `01_analyst_brief.md`. Nếu bản tóm tắt có "câu phải hỏi chủ" thuộc ba trường hợp được hỏi thì hỏi một lần, ngắn; còn lại chọn cách an toàn nhất và ghi giả định.

### 2. Làm (phiên chính)
- Theo CLAUDE.md mục 2–3: ít code nhất, dùng lại mẫu trong bản tóm tắt, chỉ chạm chỗ cần chạm, giữ CRLF của file, `git add` từng file.
- Viết test cùng lúc: lỗi → test tái hiện; tiền/quyền → test HTTP đủ đúng người / 403 / 404 / bấm hai lần / đồng thời.
- Web cần API mới → commit API riêng trước commit web.
- Ghi `02_main_changes.md`: commit, app bị đổi, test mới, chữ giao diện đã đổi.

### 3. Kiểm (vòng lặp)
Gọi `fp-verifier` và `fp-money-guard` trong cùng một tin nhắn. Khi cả hai trả về:
- Lỗi mới hoặc phát hiện `confirmed` mức Cao/Vừa → phiên chính sửa, rồi chỉ gọi lại agent có liên quan với phạm vi đã sửa.
- Tối đa 3 vòng. Sau 3 vòng vẫn còn lỗi mới mà không tự sửa được → dừng, báo chủ kèm log (CLAUDE.md: trường hợp được hỏi).
- Lỗi cũ (có bằng chứng trên commit gốc) không chặn phát hành; ghi vào báo cáo.
- Chủ yêu cầu soát "thật kỹ / toàn bộ" và đồng ý chạy workflow → có thể dùng `Workflow` với kiểm chứng đối nghịch (mỗi phát hiện 3 agent kiểm, quá nửa `confirmed` mới giữ). Không có đồng ý rõ ràng thì không dùng `Workflow`.

### 4. Phát hành (phiên chính)
Theo `fp-release`: push API → Render "Deploy live for <sha>" → push web → Vercel READY → OTA/APK nếu có mobile. Cần chủ đăng nhập (Render, EAS) thì nhờ chủ đăng nhập trong khung trình duyệt, không tự nhập mật khẩu. Ghi `04_main_release.md`: sha live, URL, nhóm OTA, cách quay lại.

### 5. Báo cáo
Gọi `fp-reporter` với thư mục trao đổi, danh sách commit, thư mục ảnh. Commit báo cáo, push. Phiên chính trả lời chủ theo "Tóm tắt cuối việc" trong `fp-report` và cập nhật bộ nhớ dự án.

## Truyền dữ liệu
Tất cả qua file trong `scratch/harness/<slug>/`, tên `{bước}_{ai}_{nội-dung}.md`. Kết quả ngắn đi qua tin trả về của agent; chi tiết nằm trong file để kiểm lại sau. Sản phẩm cuối (code, báo cáo, ảnh) nằm ở đường dẫn thật trong repo.

## Khi có lỗi
- Agent lỗi một lần: gọi lại một lần. Lỗi lần hai: đi tiếp không có kết quả đó và ghi rõ trong báo cáo.
- Lỗi không thể thử lại (hết hạn mức, hết phiên đăng nhập, bị từ chối quyền): không thử lại; xem file đã ghi tới đâu, báo chủ (kèm giờ hạn mức mở lại nếu có).
- Phiên chính chỉ điền thay phần agent bỏ dở bằng sự thật tự kiểm được, không đoán kết luận của agent.

## Liên quan
- Bộ `speckit-*` dùng khi chủ muốn viết đặc tả/kế hoạch/công việc trước cho một tính năng lớn; đặc tả đó là đầu vào của bước 1, skill này không viết lại.
- Rút kinh nghiệm sau khi dùng: skill `harness-evolve` (tên `evolve`), cập nhật bảng thay đổi trong CLAUDE.md.

## Kịch bản thử
1. **Bình thường**: "Thêm cột ghi chú cho khoản ứng lương, hiện trên web và app." → bước 1 nêu migration chỉ thêm + API + web + mobile (OTA được) → bước 2 commit API rồi web/mobile → bước 3 verifier chạy HTTP trên p0test (403/404/hai lần), guard soát `organizationId` → bước 4 Render live, Vercel READY, OTA → bước 5 báo cáo `docs/…/giai-doan-N/`.
2. **Lỗi kiểm**: verifier báo `calm-header.test.ts` lỗi sau khi thêm trang mới → chạy lại trên commit gốc thấy đạt → lỗi mới → phiên chính sửa test khớp tiêu đề trong cùng commit → gọi lại verifier phần web.
3. **Thiếu đăng nhập**: Render chuyển sang trang đăng nhập GitHub → dừng, nhờ chủ đăng nhập trong khung trình duyệt, chờ "Xong" rồi Manual Deploy; web chưa push cho tới khi API live.
