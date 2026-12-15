/**
 * Thiết lập › Nối ACB tự động (B116 GĐ1): one page that tells the SUPER_ADMIN how to connect the accountant's ACB account to SePay
 * themselves. It only explains: nothing here turns the connection on. The button names quoted are the ones in AccountKeepers.tsx.
 */
import Link from "next/link";
import { primaryStyle } from "./types";

const big = { fontSize: 16, lineHeight: 1.6 } as const;
export const SEPAY_STEPS: { title: string; text: string }[] = [
  { title: "Xem lại tài khoản ACB", text: "Ở Thiết lập › Tài khoản & người giữ, tài khoản ACB của kế toán phải có đủ 4 số cuối và đã giao cho người giữ." },
  { title: "Chủ tài khoản đăng ký SePay", text: "Người đứng tên tài khoản ACB tự đăng ký trên trang sepay.vn, bằng email và số điện thoại của chính họ." },
  { title: "Liên kết ACB trong SePay", text: "Trong SePay, chủ tài khoản thêm tài khoản ACB. ACB gửi mã OTP về điện thoại của họ, họ tự gõ mã đó." },
  { title: "Tạo mã API trong SePay", text: "Vẫn trong SePay, chủ tài khoản tạo một mã API mới, đặt tên dễ nhớ, ví dụ “Tracking”. Giữ trang đó mở để chép mã." },
  { title: "Bật kết nối trên máy chủ", text: "Nhờ người lo kỹ thuật bật kết nối thật trên máy chủ. Khi chưa bật, cạnh tài khoản hiện dòng “Máy chủ chưa bật kết nối thật”." },
  { title: "Nối trong app", text: "Ở Thiết lập › Tài khoản & người giữ, bấm “Nối tự động (SePay)” cạnh tài khoản ACB. Dán mã API, đánh dấu ô “Chủ tài khoản đã tự liên kết tài khoản trên SePay”, ghi ai liên kết và ngày nào, rồi bấm “Nối tự động”." },
  { title: "Kiểm tra", text: "Xong khi cạnh tài khoản hiện chữ “Tự động”. Từ lúc đó, tiền ra vào mới tự về Biến động ACB sau khoảng một phút." },
];

export default function SepayGuide() {
  return (
    <section className="flex flex-col gap-4" aria-labelledby="noi-acb-h">
      <header className="acct-head">
        <div>
          <h1 id="noi-acb-h" className="acct-title">Nối ACB tự động (SePay)</h1>
          <p className="acct-lead" style={big}>
            Màn này hướng dẫn bạn tự nối tài khoản ACB của kế toán với SePay, để tiền ra vào tự về app mà không phải nhập sao kê.
            App chưa bật việc này. Bạn làm đủ các bước dưới đây thì kết nối mới chạy.
          </p>
        </div>
        <div className="acct-actions">
          <Link href="/accounting/accounts" className={primaryStyle} style={{ minHeight: 44 }}>Mở Tài khoản &amp; người giữ</Link>
        </div>
      </header>
      <div className="acct-card" style={big}>
        <h2 className="acct-h2">Trước khi làm</h2>
        <p>Cần người đứng tên tài khoản ACB ngồi cùng, cầm điện thoại nhận OTP. Không gửi mật khẩu, mã OTP hay mã API qua tin nhắn cho ai, kể cả người lo kỹ thuật.</p>
      </div>
      <ol className="acct-card flex flex-col gap-3" style={{ ...big, paddingLeft: 40 }}>
        {SEPAY_STEPS.map((s) => (
          <li key={s.title}><p className="acct-strong" style={{ margin: 0 }}>{s.title}</p><p style={{ margin: 0 }}>{s.text}</p></li>
        ))}
      </ol>
      <div className="acct-card" style={big}>
        <h2 className="acct-h2">Nên biết</h2>
        <ul style={{ paddingLeft: 24 }}>
          <li>App chỉ đọc giao dịch. App không chuyển tiền, không giữ mật khẩu hay OTP.</li>
          <li>Muốn dừng nhận tự động: Thiết lập › Tài khoản & người giữ › Nâng cao › tạm dừng.</li>
          <li>Đổi mã API trên SePay thì làm lại bước “Nối trong app”.</li>
          <li>Trong lúc chưa nối, kế toán vẫn nhập sao kê ACB như hiện nay.</li>
        </ul>
      </div>
    </section>
  );
}
