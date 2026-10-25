'use client';
export default function PayrollWorkflow({ draft, onImport, onProfile, onPrepare, salaryPublished = false, onPublish }: {
  draft?: boolean; onImport?: () => void; onProfile?: () => void; onPrepare?: () => void; salaryPublished?: boolean; onPublish?: () => void;
}) {
  return <section aria-label="Quy trình bảng công và phiếu lương" className="rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] p-5 space-y-4">
    <ol aria-label="Bốn bước trả lương cuối tháng" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">{[
      ['1', 'Nhập Excel', 'Chọn file công đã duyệt và đúng tháng.'],
      ['2', 'Kiểm tra & tính lương', 'Đối chiếu công, mức lương, tăng ca và khấu trừ.'],
      ['3', 'Gửi phiếu lương', salaryPublished ? 'Đã gửi phiếu theo trạng thái của kỳ.' : 'Kiểm tra phiếu nháp rồi xác nhận gửi cho nhân viên.'],
      ['4', 'Chuyển tiền', 'Kế toán chuyển khoản ngoài hệ thống sau khi gửi phiếu.'],
    ].map(([number, title, description]) => <li key={number} className="rounded-xl border border-[var(--fp-border)] p-3"><span className="text-xs font-bold text-orange-400">BƯỚC {number}</span><h3 className="font-semibold text-sm mt-1">{title}</h3><p className="text-xs text-[var(--fp-text-secondary)] mt-2 leading-relaxed">{description}</p></li>)}</ol>
    <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs text-orange-400 font-bold">{draft === false ? 'KỲ ĐÃ KHÓA BẢN NHÁP' : 'BƯỚC TIẾP THEO'}</p><h2 className="text-lg font-bold mt-1">{salaryPublished ? 'Tiếp theo: kế toán chuyển tiền' : draft === false ? 'Kiểm tra trạng thái gửi phiếu' : onPrepare ? 'Kiểm tra công và tính lương từng người' : 'Nhập bảng công Excel đã kiểm tra'}</h2><p className="text-sm text-[var(--fp-text-secondary)] mt-2">{draft === false ? 'Không tính lại hoặc ghi đè phiếu đã phát hành.' : 'Kiểm tra công, tiền tăng ca, thưởng và khấu trừ trên một bảng. Sau đó mới gửi cho nhân viên.'}</p></div>{draft !== false && (onPrepare || onImport) && <button type="button" onClick={onPrepare || onImport} className="px-5 py-3 rounded-xl bg-[var(--fp-accent)] text-white text-sm font-bold">{onPrepare ? 'Lập / kiểm tra phiếu lương' : 'Nhập Excel chấm công'} →</button>}</div>
    {!salaryPublished && onPublish && <button type="button" onClick={onPublish} className="px-4 py-2.5 rounded-xl border border-indigo-400 text-indigo-300 text-sm font-semibold">Bước 3 · Kiểm tra & gửi phiếu lương →</button>}
    <p className="text-xs text-[var(--fp-text-secondary)]">Thanh toán: hệ thống chưa ghi nhận xác nhận chuyển khoản. Đã gửi phiếu không có nghĩa đã trả tiền; kế toán đối chiếu giao dịch ngân hàng riêng.</p>
    <p className="text-xs text-[var(--fp-text-secondary)]">8 giờ = 1 công · chuẩn 28 công. Tăng ca và thưởng do kế toán nhập/duyệt. Gửi phiếu không chuyển tiền ngân hàng.</p>
    {(onImport || onProfile) && <details className="border-t border-[var(--fp-border)] pt-3 text-sm"><summary className="cursor-pointer text-[var(--fp-text-secondary)]">Cần sửa công hoặc mức lương?</summary><div className="flex flex-wrap gap-3 mt-3">{onImport && <button type="button" onClick={onImport} className="px-3 py-2 rounded-lg border border-[var(--fp-border)]">Nhập lại Excel công</button>}{onProfile && <button type="button" onClick={onProfile} className="px-3 py-2 rounded-lg border border-[var(--fp-border)]">Hồ sơ lương nhân viên</button>}</div><p className="text-xs text-[var(--fp-text-muted)] mt-3">Chỉ nhập lại vào đúng kỳ nháp. Không tự ghi đè các khoản đã chỉnh tay hoặc kỳ đã phát hành.</p></details>}
  </section>;
}
