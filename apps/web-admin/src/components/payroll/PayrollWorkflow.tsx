'use client';
export default function PayrollWorkflow({ draft, onImport, onProfile }: {
    draft?: boolean;
    onImport?: () => void;
    onProfile?: () => void;
}) {
    const steps = [
        { title: '1. Chọn kỳ & nhập công', text: 'Chọn đúng tháng/năm. Nhập Excel và kiểm tra mã nhân viên trước khi lưu.', action: onImport, label: 'Nhập Excel chấm công' },
        { title: '2. Kiểm tra mức lương', text: 'Lương cơ bản, thưởng công việc và trách nhiệm được lưu theo từng người.', action: onProfile, label: 'Thiết lập mức lương' },
        { title: '3. Kiểm tra từng phiếu', text: 'Mở kỳ, bấm "Xem & Sửa khoản" để chỉnh tay khoản cần sửa và đính kèm file phiếu lương nếu có.' },
        { title: '4. Duyệt & phát hành', text: 'Sửa xong mọi phiếu rồi mới phát hành phiếu lương: đã phát hành thì phải thu hồi phiếu lương mới sửa được. Chuyển tiền thực hiện riêng.' },
    ];
    return <section aria-label="Quy trình bảng công và phiếu lương" className="rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] p-5"><div className="flex flex-wrap justify-between gap-3 mb-4"><div><p className="fp-eyebrow">TỪ EXCEL ĐẾN PHIẾU LƯƠNG</p><h2 className="font-semibold text-lg mt-1">Làm theo 4 bước, không cần tạo ảnh cho từng người.</h2></div><span className="text-xs text-[var(--fp-text-secondary)]">8 giờ = 1 công · công chuẩn = số ngày trong tháng − 2</span></div><p className="text-xs text-[var(--fp-text-secondary)] mb-4 leading-relaxed">Quản trị hệ thống chuẩn bị tài khoản và mã nhân viên. Kế toán nhập mức lương, kiểm tra và duyệt từng kỳ. Nhân viên xem phiếu đã phát hành trong app.</p><ol className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">{steps.map(step => <li key={step.title} className="rounded-xl border border-[var(--fp-border)] p-4 flex flex-col"><h3 className="font-semibold text-sm">{step.title}</h3><p className="text-xs text-[var(--fp-text-secondary)] leading-relaxed mt-2 flex-1">{step.text}</p>{step.action && <button onClick={step.action} className="text-xs text-[var(--fp-accent)] mt-4 text-left font-semibold hover:underline">{step.label} →</button>}</li>)}</ol><p className="text-xs text-[var(--fp-text-secondary)] mt-4 leading-relaxed">{draft === false ? 'Kỳ này đã khóa: xem thông tin và trạng thái phát hành; hệ thống không tự tính lại phiếu đã phát hành.' : 'Cần sửa công? Sửa file Excel rồi nhập lại vào đúng kỳ nháp. Các khoản chỉnh tay và dữ liệu kỳ đã phát hành không được tự ghi đè.'} Phần vượt công chuẩn không tự chuyển thành tiền tăng ca hoặc thưởng đủ ngày.</p></section>;
}
