import Link from 'next/link';

// Pictures are drawn here (no image files): a simplified Safari bar, share sheet and permission prompt, labels as on an iPhone in Vietnamese.
function Frame({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 300 150" role="img" aria-label={label} className="w-full rounded-xl border border-stone-300 bg-white">
      {children}
    </svg>
  );
}

const ShareIcon = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`} fill="none" stroke="#0a66d8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M-8 -2 v12 h16 v-12" /><path d="M0 -12 v14" /><path d="M-5 -7 l5 -5 l5 5" />
  </g>
);

const STEPS: { title: string; text: string[]; picture: React.ReactNode }[] = [
  {
    title: '1. Mở trang bằng Safari',
    text: ['Mở Safari, gõ admin.baolongscrap.vn/cham-cong.', 'Đăng nhập bằng tài khoản nhân viên, giống trên app.'],
    picture: (
      <Frame label="Ô địa chỉ của Safari có dòng admin.baolongscrap.vn/cham-cong">
        <rect x="20" y="55" width="260" height="40" rx="12" fill="#efefef" />
        <text x="150" y="80" textAnchor="middle" fontSize="15" fill="#222">admin.baolongscrap.vn/cham-cong</text>
      </Frame>
    ),
  },
  {
    title: '2. Bấm nút Chia sẻ',
    text: ['Nút Chia sẻ là hình vuông có mũi tên đi lên.', 'Nút nằm ở thanh dưới cùng hoặc cạnh ô địa chỉ.'],
    picture: (
      <Frame label="Thanh dưới của Safari, nút Chia sẻ được khoanh đỏ">
        <defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 z" fill="#d92d20" /></marker></defs>
        <rect x="0" y="95" width="300" height="55" fill="#f6f6f6" />
        <text x="40" y="130" textAnchor="middle" fontSize="24" fill="#0a66d8">‹</text>
        <text x="95" y="130" textAnchor="middle" fontSize="24" fill="#0a66d8">›</text>
        <ShareIcon x={150} y={124} />
        <circle cx="150" cy="122" r="20" fill="none" stroke="#d92d20" strokeWidth="3" />
        <rect x="197" y="113" width="16" height="16" rx="3" fill="none" stroke="#0a66d8" strokeWidth="2.5" />
        <rect x="250" y="113" width="16" height="16" rx="3" fill="none" stroke="#0a66d8" strokeWidth="2.5" />
        <text x="150" y="55" textAnchor="middle" fontSize="15" fill="#444">Bấm vào đây</text>
        <path d="M150 63 v24" stroke="#d92d20" strokeWidth="3" markerEnd="url(#arrow)" />
      </Frame>
    ),
  },
  {
    title: '3. Chọn "Thêm vào MH chính"',
    text: ['Kéo danh sách lên nếu chưa thấy dòng này.', 'Bấm "Thêm" ở góc trên bên phải.'],
    picture: (
      <Frame label="Danh sách Chia sẻ, dòng Thêm vào MH chính được khoanh đỏ">
        <rect x="20" y="15" width="260" height="36" rx="8" fill="#f2f2f2" />
        <text x="35" y="38" fontSize="14" fill="#222">Sao chép</text>
        <rect x="20" y="57" width="260" height="36" rx="8" fill="#f2f2f2" stroke="#d92d20" strokeWidth="3" />
        <text x="35" y="80" fontSize="14" fill="#222" fontWeight="bold">Thêm vào MH chính</text>
        <rect x="250" y="66" width="18" height="18" rx="4" fill="none" stroke="#222" strokeWidth="2" />
        <path d="M259 70 v10 M254 75 h10" stroke="#222" strokeWidth="2" />
        <rect x="20" y="99" width="260" height="36" rx="8" fill="#f2f2f2" />
        <text x="35" y="122" fontSize="14" fill="#222">Thêm dấu trang</text>
      </Frame>
    ),
  },
  {
    title: '4. Cho phép Vị trí',
    text: ['Lần đầu bấm Vào ca, máy hỏi dùng vị trí.', 'Bấm "Cho phép". Không cho phép thì không chấm công được.'],
    picture: (
      <Frame label="Hộp hỏi vị trí, nút Cho phép được khoanh đỏ">
        <rect x="35" y="10" width="230" height="130" rx="14" fill="#f2f2f2" />
        <text x="150" y="38" textAnchor="middle" fontSize="13" fill="#222" fontWeight="bold">“admin.baolongscrap.vn”</text>
        <text x="150" y="56" textAnchor="middle" fontSize="13" fill="#222">muốn sử dụng vị trí hiện tại</text>
        <text x="150" y="72" textAnchor="middle" fontSize="13" fill="#222">của bạn</text>
        <line x1="35" y1="88" x2="265" y2="88" stroke="#ccc" />
        <text x="150" y="108" textAnchor="middle" fontSize="14" fill="#0a66d8">Không cho phép</text>
        <line x1="35" y1="116" x2="265" y2="116" stroke="#ccc" />
        <rect x="95" y="118" width="110" height="20" rx="6" fill="none" stroke="#d92d20" strokeWidth="3" />
        <text x="150" y="133" textAnchor="middle" fontSize="14" fill="#0a66d8" fontWeight="bold">Cho phép</text>
      </Frame>
    ),
  },
];

export default function ChamCongGuidePage() {
  return (
    <main className="h-full w-full overflow-y-auto bg-stone-50 text-stone-900" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="mx-auto flex max-w-md flex-col gap-6 px-5 py-6 text-[17px] leading-relaxed">
        <h1 className="text-2xl font-bold">Chấm công bằng iPhone</h1>
        <p>iPhone chưa có app. Bạn chấm công trên trang web, đưa ra màn hình chính để mở nhanh như app.</p>

        {STEPS.map((step) => (
          <section key={step.title} className="flex flex-col gap-2">
            <h2 className="text-xl font-bold">{step.title}</h2>
            {step.picture}
            {step.text.map((line) => <p key={line}>{line}</p>)}
          </section>
        ))}

        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">Lỡ bấm &quot;Không cho phép&quot;?</h2>
          <p>Mở Cài đặt, chọn Safari (máy mới: Ứng dụng, rồi Safari).</p>
          <p>Chọn Vị trí, rồi chọn &quot;Hỏi&quot; hoặc &quot;Cho phép&quot;.</p>
          <p>Kiểm tra thêm: Cài đặt, Quyền riêng tư &amp; Bảo mật, Dịch vụ định vị phải đang bật.</p>
          <p>Trang chấm công không dùng camera, nên không cần cho phép Camera.</p>
        </section>

        <section className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4">
          <h2 className="text-xl font-bold">Khác với app</h2>
          <p>Trang chỉ lấy vị trí đúng lúc bạn bấm Vào ca hoặc Ra ca.</p>
          <p>Khi tắt màn hình hay đóng trang, trang không theo dõi vị trí.</p>
          <p>Mất mạng lúc bấm: lượt chấm công được giữ trên máy. Có mạng thì bấm &quot;Gửi lại&quot;.</p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">Điện thoại Android</h2>
          <p>Android nên cài app. Hỏi quản lý tệp cài đặt.</p>
          <p>Chưa cài được app thì mở trang này bằng Chrome, bấm ⋮ rồi chọn &quot;Thêm vào màn hình chính&quot;.</p>
        </section>

        <Link href="/cham-cong" className="flex min-h-14 items-center justify-center rounded-xl bg-teal-700 text-lg font-bold text-white">Về trang chấm công</Link>
      </div>
    </main>
  );
}
