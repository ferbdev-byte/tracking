"""Illustrated internal web handbook, captured production UI plus labeled samples."""
from pathlib import Path
from html import escape
import json
from PIL import Image as PILImage
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image, PageBreak, Table, TableStyle
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'output/pdf/FieldPulse-Huong-dan-Web-Mobile.pdf'
SHOTS=Path('C:/Users/CUONG/.codex/visualizations/2026/10/26/web-guide-v2/screens')
SAMPLE=Path('C:/Users/CUONG/.codex/visualizations/2026/10/26/push-notifications/web-source/apps/web-admin/public/payroll-guide')
for n,f in [('VN','arial.ttf'),('VNB','arialbd.ttf')]: pdfmetrics.registerFont(TTFont(n,'C:/Windows/Fonts/'+f))
pdfmetrics.registerFontFamily('VN',normal='VN',bold='VNB',italic='VN',boldItalic='VNB')
W,H=A4; CW=W-76
ink=colors.HexColor('#172233'); orange=colors.HexColor('#DF5B20'); muted=colors.HexColor('#526176')
styles={
 'body':ParagraphStyle('body',fontName='VN',fontSize=10.3,leading=15.7,textColor=ink,spaceAfter=8),
 'title':ParagraphStyle('title',fontName='VNB',fontSize=23,leading=28,textColor=ink,spaceAfter=12),
 'small':ParagraphStyle('small',fontName='VN',fontSize=8.5,leading=12.4,textColor=muted,spaceAfter=8),
 'label':ParagraphStyle('label',fontName='VNB',fontSize=9,leading=13,textColor=orange,spaceAfter=8)}
MOBILE=Path('C:/Users/CUONG/.codex/visualizations/2026/10/27/ota-ui/mobile-guide')
APK_URL='https://expo.dev/artifacts/eas/glGbLvGe66hBjLuE0IO7Ax7xs4rVZ46O5VM-YR870nM.apk'
story=[]; index=[]
def p(t,s='body'): return Paragraph(t,styles[s])
def add(t,s='body'): story.append(p(t,s))
def note(t):
 t=Table([[p(t)]],colWidths=[CW]);t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),colors.HexColor('#FFF2E9')),('LEFTPADDING',(0,0),(-1,-1),12),('RIGHTPADDING',(0,0),(-1,-1),12),('TOPPADDING',(0,0),(-1,-1),10),('BOTTOMPADDING',(0,0),(-1,-1),4)]));story.append(t)
def page(title,subtitle,img,steps,result,warning='',sample=False):
 story.append(PageBreak()); index.append(title)
 add(f'THAO TÁC {len(index):02d} / FIELDPULSE','label');add(title,'title');add(subtitle)
 path=(SAMPLE/img) if sample else (SHOTS/(img+'.jpg'))
 if img=='01-dashboard': path=Path('C:/Users/CUONG/.codex/visualizations/2026/10/27/ota-ui/dashboard-production.png')
 if img=='19-bang-cong': path=MOBILE/'web-payroll.png'
 if img=='27-huong-dan-bang-cong': path=MOBILE/'web-payroll-guide.png'
 with PILImage.open(path) as im: iw,ih=im.size
 scale=min(CW/iw,340/ih)
 story.append(Image(str(path),width=iw*scale,height=ih*scale,hAlign='CENTER'))
 add(('Ảnh minh họa với dữ liệu mẫu; không phải phiếu đã phát hành.' if sample else 'Ảnh giao diện thực tế ngày 26-27/10/2026. Dữ liệu và nút hiển thị tùy quyền tài khoản.'),'small')
 for i,s in enumerate(steps,1): add(f'<font color="#DF5B20"><b>{i}.</b></font> {s}')
 add('<b>Kết quả cần thấy:</b> '+result)
 if warning: note(warning)
def frame(c,d):
 c.setFillColor(ink);c.rect(0,H-38,W,38,fill=1,stroke=0);c.setFillColor(colors.white);c.setFont('VNB',10);c.drawString(38,H-24,'FieldPulse / Bảo Long Scrap')
 c.setFillColor(orange);c.rect(0,H-41,W,3,fill=1,stroke=0)
 c.setFillColor(muted);c.setFont('VN',8);c.drawString(38,24,'Nội bộ • Web + Mobile • 27/10/2026');c.drawRightString(W-38,24,str(d.page))
 c.setTitle('FieldPulse - Hướng dẫn web và mobile bằng hình ảnh');c.setAuthor('FieldPulse Bảo Long Scrap')

add('SỔ TAY VẬN HÀNH / WEB + MOBILE / 27.10.2026','label');story.append(Spacer(1,26));add('Hướng dẫn sử dụng<br/>FieldPulse<br/>Web + Mobile','title')
add('Sổ tay cho nhân viên, quản lý, kế toán và quản trị. Từ cài APK, vào ca, check-in hiện trường đến nhập Excel, duyệt và phát hành công/lương. Mỗi quy trình có ảnh, bước thao tác và kết quả cần kiểm tra.')
note('Truy cập: <link href="https://fieldpulse-baolong.vercel.app/" color="#C94D15">https://fieldpulse-baolong.vercel.app/</link><br/>Đăng nhập bằng tài khoản công ty cấp. Chỉ ghi nhớ đăng nhập trên máy cá nhân; đăng xuất sau khi dùng máy chung.')
story.append(Spacer(1,15));add('Cách đọc tài liệu','title')
add('Đi theo thứ tự nếu mới sử dụng. Nếu đã quen, dùng mục lục trang kế tiếp để đến đúng quy trình. Có thể phóng to PDF để đọc chi tiết trong ảnh.')
add('<b>Quyền:</b> SUPER_ADMIN và ACCOUNTANT có màn Bảng công. IT không mặc định là kế toán. MANAGER/EMPLOYEE chủ yếu sử dụng mobile. Menu và phạm vi nhân viên phụ thuộc quyền server.')
add('<b>Phạm vi ảnh:</b> ảnh web được chụp ngày 26-27/10/2026. Ảnh mobile được dựng từ thành phần giao diện app bằng trình duyệt với dữ liệu mẫu, không phải ảnh kiểm thử GPS trên điện thoại. Bố cục Android, giờ và dữ liệu thực tế có thể khác. Các ảnh minh họa không phải lương thật.')
add('APK đính kèm: FieldPulse 1.0.4, build 8. OTA giao diện phát hành ngày 27/10/2026. Không cần xóa dữ liệu app để cập nhật. Tài liệu và APK dành cho sử dụng nội bộ.','small')
story.append(PageBreak());add('Tra nhanh','title')
toc_placeholder=len(story);story.append(Spacer(1,1))

page('Điều hướng và tìm kiếm nhanh','Thanh bên trái là nơi vào các nghiệp vụ.','26-tim-kiem',[
 'Bấm tên mục ở thanh bên. Nếu menu đang thu gọn, mở rộng để đọc tên.',
 'Bấm <b>Tìm kiếm nhanh...</b> hoặc Ctrl+K. Gõ tên trang cần tìm.',
 'Chọn kết quả bằng chuột hoặc phím mũi tên rồi Enter; bấm Esc để đóng.',
 'Kiểm tra tiêu đề trang trước khi thao tác; không chọn Đăng xuất nếu chỉ muốn đóng hộp tìm kiếm.'
],'Đúng trang nghiệp vụ mở ra và vẫn giữ phiên đăng nhập.')
page('Dashboard: đọc tình hình đội ngũ','Vào Bảng điều khiển từ thanh bên.','01-dashboard',[
 'Đọc số GPS trực tuyến và số người vào ca ở đầu trang.',
 'Dùng các nút VÀO CA, TRỰC TUYẾN, TRỄ TÍN HIỆU hoặc NGOẠI TUYẾN để lọc.',
 'Tìm nhân viên trong danh sách; dùng bộ lọc điểm/trạng thái để thu hẹp kết quả.',
 'Bấm nhân viên hoặc điểm trên bản đồ. Dùng Fit tất cả, Về Công ty và phóng to/thu nhỏ khi cần.'
],'Danh sách và bản đồ phù hợp bộ lọc; xem được người cần kiểm tra.','GPS chỉ được hiển thị trong 07:30-11:30 và 13:00-17:30, khi có ca hợp lệ và điểm mới trong buổi hiện tại. Giờ nghỉ trưa và ngoài giờ phải không có marker nhân viên, kể cả vị trí cũ và tài khoản IT. Số người vào ca không đồng nghĩa số người có GPS trực tuyến. Các công cụ vẽ vùng trên bản đồ chỉ dành cho người được phân quyền và không cần dùng để theo dõi hằng ngày.')
page('Chi tiết nhân viên và tín hiệu GPS','Bấm một nhân viên trên dashboard.','02-chi-tiet-nhan-vien',[
 'Kiểm tra đúng họ tên, mã nhân viên và ca làm hôm nay.',
 'Đọc thời gian cập nhật GPS, sai số và heartbeat. GPS và heartbeat là hai thông tin khác nhau.',
 'Phân biệt vị trí check-in với vị trí hiện tại; đọc thời điểm của từng vị trí.',
 'Chọn XEM LỘ TRÌNH để xem diễn biến; bấm Đóng để quay lại bản đồ.'
],'Biết dữ liệu mới hay cũ, đang trong ca hay đã kết thúc.','App còn heartbeat nhưng GPS cũ nghĩa là app còn liên lạc, chưa chứng minh máy đang lấy được tọa độ mới. Không dùng trạng thái này để tự kết luận nghỉ việc.')
page('Xem và phát lại lộ trình','Mở XEM LỘ TRÌNH từ thông tin nhân viên.','03-lo-trinh',[
 'Chọn đúng ngày tại ô ngày trên trang chi tiết.',
 'Đọc giờ bắt đầu/kết thúc và các mốc A, B, check-in trên bản đồ.',
 'Bấm Phát lộ trình; chọn 1x, 2x, 4x hoặc 8x. Kéo thanh thời gian để xem một thời điểm.',
 'Dùng Về điểm bắt đầu hoặc Căn vừa toàn tuyến. Đối chiếu nhật ký tọa độ, sai số và độ trễ khi cần.'
],'Lộ trình phát theo chuỗi điểm đã nhận trong ngày.','Đường nối giữa hai điểm không chứng minh toàn bộ đoạn đường đã được đo. Khoảng trống dài cần đối chiếu thiết bị và thời gian nhận dữ liệu.')
page('Đối soát công hằng ngày','Vào Đối soát. Đây là nơi kiểm tra trước khi tổng hợp công.','04-doi-soat',[
 'Chọn ngày; dùng HÔM NAY hoặc nút ngày trước/ngày sau để di chuyển.',
 'Tìm nhân viên, chọn trạng thái cần kiểm tra.',
 'Mở CHI TIẾT để đối chiếu thời gian ca, sự kiện check-in và dữ liệu liên quan.',
 'Ghi nhận trường hợp thiếu/sai để người phụ trách xử lý trước kỳ lương.'
],'Có danh sách đúng ngày và xác định được trường hợp cần kiểm tra.','Đối soát dữ liệu ca không tự thay thế file công đã được công ty duyệt.')
page('Xuất bảng công Excel','Tại Đối soát, bấm Xuất bảng công.','05-xuat-cong',[
 'Chọn Theo tháng hoặc Khoảng ngày.',
 'Nhập tháng hoặc ngày bắt đầu/kết thúc; khoảng tùy chọn tối đa 31 ngày theo hộp xuất.',
 'Chọn phạm vi phòng ban/nhân viên nếu cần; kiểm tra lại trước khi tải.',
 'Bấm Tải file .xlsx, mở file để kiểm tra tên người và thời gian; Hủy nếu chưa muốn xuất.'
],'Nhận file Excel theo đúng phạm vi.','Xuất Excel không có nghĩa đã phát hành bảng công hoặc phiếu lương cho mobile.')
page('Đơn xin phép','Vào Xin phép.','06-xin-phep',[
 'Chọn trạng thái cần xem; mặc định có thể là Chờ duyệt.',
 'Tìm theo nhân viên. Nếu không có kết quả, thử Xóa bộ lọc.',
 'Mở đơn khi danh sách có dữ liệu; đọc ngày nghỉ, lý do và người gửi.',
 'Chỉ duyệt/từ chối khi có thẩm quyền và đã kiểm tra nội dung; kiểm tra trạng thái sau thao tác.'
],'Danh sách đúng bộ lọc; đơn đã xử lý có trạng thái mới.','Ảnh đang là danh sách trống, không phải lỗi mất toàn bộ dữ liệu. Không duyệt chỉ để thử giao diện.')
page('Báo cáo tổng hợp','Vào Báo cáo, chọn phần tổng hợp.','07-bao-cao-tong-hop',[
 'Chọn chế độ thời gian đang có trên màn hình, ví dụ tháng.',
 'Kiểm tra ngày bắt đầu và kết thúc trước khi đọc số liệu.',
 'Đọc chỉ số và danh sách; đối chiếu người/ngày bất thường bằng trang Đối soát.',
 'Khi trống, kiểm tra kỳ và quyền phạm vi thay vì nhập thêm công để lấp dữ liệu.'
],'Số liệu phản ánh đúng khoảng thời gian đã chọn.')
page('Báo cáo theo ngày','Trong Báo cáo, chuyển sang phần báo cáo ngày.','08-bao-cao-ngay',[
 'Chọn ngày cần xem.', 'Tìm nhân viên trong danh sách.',
 'Đối chiếu giờ ca và các chỉ số có trên màn hình với Đối soát.',
 'Dùng Xóa ngày để bỏ bộ lọc ngày nếu cần, không hiểu nút này là xóa ca làm.'
],'Đọc được báo cáo của ngày hoặc phạm vi đã chọn.')
page('Cơ cấu tổ chức','Vào Tổ chức.','09-to-chuc',[
 'Kiểm tra đúng tổ chức và các tab phòng ban/đội nhóm.',
 'Xem các đơn vị đã có trước khi thêm mới để tránh trùng tên.',
 'Thêm đơn vị khi cần, sau đó gán nhân sự từ hồ sơ/tài khoản theo quyền.',
 'Mở tab Phân công để kiểm tra ai đang quản lý từng phạm vi.'
],'Cơ cấu rõ ràng, nhân viên được gắn đúng đơn vị.')
page('Tạo phòng ban','Trong Tổ chức, chọn Thêm phòng ban.','10-them-phong-ban',[
 'Nhập tên phòng ban theo tên công ty đang dùng.',
 'Kiểm tra trùng tên và đúng tổ chức.',
 'Bấm Tạo Mới khi đã chắc chắn; nếu chỉ xem thử thì Hủy.',
 'Sau khi tạo, kiểm tra đơn vị xuất hiện trong danh sách rồi mới gán nhân sự.'
],'Có một phòng ban mới với tên chính xác.','Việc mở hộp thoại không tạo dữ liệu; chỉ nút xác nhận mới lưu.')
page('Phân công người quản lý','Vào Tổ chức > Phân công.','11-phan-cong',[
 'Xem danh sách phân công hiện có.', 'Chọn Phân Công Quản Lý Mới nếu chưa có phạm vi phù hợp.',
 'Chuẩn bị đúng người, phòng ban hoặc đội nhóm cần giao.',
 'Sau khi lưu, quay lại danh sách để kiểm tra người và phạm vi.'
],'Người quản lý được gắn đúng phạm vi, không trùng phân công.')
page('Điền phạm vi quản lý','Hộp Phân công quản lý mới.','12-form-phan-cong',[
 'Chọn đúng tài khoản người quản lý.', 'Chọn loại phạm vi: phòng ban hoặc đội nhóm.',
 'Chọn đơn vị cụ thể. Không tự suy ra chọn một loại là quản lý toàn tổ chức.',
 'Kiểm tra lại rồi Xác Nhận; Hủy nếu chưa đủ thông tin.'
],'Danh sách phân công thể hiện đúng người và đơn vị.','Phân công phạm vi không đồng nghĩa tự thay đổi vai trò hoặc cấp mọi quyền quản trị.')
page('Tra cứu và quản trị tài khoản','Vào Tài khoản.','13-tai-khoan',[
 'Tìm theo tên/mã và dùng bộ lọc vai trò, trạng thái, phòng ban.',
 'Mở đúng hồ sơ trước khi sửa thông tin.',
 'Kiểm tra quyền trước khi khóa/mở khóa hoặc thay đổi theo dõi; đây là thao tác có ảnh hưởng.',
 'Sau khi sửa, kiểm tra lại dòng tài khoản và nhật ký nếu cần.'
],'Nhân sự có đúng tài khoản, vai trò và trạng thái.','Không dùng Xóa hoặc Đặt lại mật khẩu để thử. Người có tài khoản cần tự giữ bí mật mật khẩu; không đưa mật khẩu vào file hướng dẫn.')
page('Thêm tài khoản nhân viên','Trong Tài khoản, mở form tạo mới.','14-tao-tai-khoan',[
 'Điền tên đăng nhập và họ tên theo hồ sơ nhân sự.',
 'Điền mã nhân viên chính xác như Excel bảng công; đây là dữ liệu quan trọng để ghép người.',
 'Điền các thông tin chức vụ, phòng ban, đội nhóm và vai trò theo phân quyền.',
 'Người phụ trách tạo mật khẩu theo yêu cầu của form, kiểm tra trước khi lưu và bàn giao qua kênh phù hợp.'
],'Có tài khoản mới với đúng mã nhân viên và phạm vi.','Chưa có tài khoản hoặc mã không khớp là nguyên nhân thường gặp khi nhập công không nhận ra nhân viên.')
page('Xem ma trận quyền','Trong khu vực quản trị, mở Ma trận quyền.','15-ma-tran-quyen',[
 'Tra vai trò liên quan và chức năng muốn dùng.',
 'Phân biệt quyền xem, chỉnh sửa và quản trị.',
 'Nếu quyền thực tế khác bảng tham khảo, báo IT kiểm tra cấu hình server.',
 'Không thử đổi URL để truy cập chức năng ngoài quyền.'
],'Hiểu vai trò nào phụ trách nghiệp vụ nào.','Ma trận là màn tham khảo và có thể chưa liệt kê đầy đủ vai trò mới như ACCOUNTANT. Quyền server và kết quả kiểm tra thực tế quyết định truy cập.')
page('Lịch và giờ rảnh','Mở phần lịch ca/giờ rảnh trong khu vực tài khoản.','16-lich-ca',[
 'Đọc ngày trong tuần và các khung giờ.', 'Chọn khung giờ đúng với lịch được giao.',
 'Kiểm tra tổng giờ và phần cảnh báo xung đột trước khi lưu.',
 'Bấm Lưu giờ rảnh khi hợp lệ; không chọn ngẫu nhiên chỉ để hết trạng thái trống.'
],'Lịch thể hiện đúng các khung đã khai báo.','Giờ rảnh/lịch ca không tự tạo giờ công thực tế hay chuyển tiền lương.')
page('Nhật ký hoạt động','Vào Nhật ký.','17-nhat-ky',[
 'Chọn Hôm nay, 7 ngày qua, 30 ngày qua hoặc Tùy chọn.',
 'Đặt khoảng ngày, loại thao tác và người thực hiện; màn hình giới hạn khoảng tra cứu tối đa 90 ngày.',
 'Đọc thời gian, người thao tác, hành động và đối tượng.',
 'Bấm Xem tại bản ghi cần điều tra; chỉ chia sẻ nội dung trong phạm vi công việc.'
],'Tìm được thao tác cần đối chiếu theo đúng người và thời gian.','Nhật ký không phải nơi sửa hoặc khôi phục dữ liệu nghiệp vụ.')
page('Thư viện ảnh thực địa','Vào Thư viện ảnh.','18-thu-vien-anh',[
 'Đọc mô tả ngày của thư viện; màn hiện tại là ảnh hôm nay.',
 'Tìm thành viên bằng ô Tìm thành viên trong thư viện.',
 'Bấm một thành viên để tải ảnh của người đó.',
 'Nếu cần ảnh ngày khác, mở chi tiết nhân viên/lộ trình ngày tương ứng và chọn Xem ảnh trong sự kiện check-in.'
],'Đúng người được chọn, ảnh và số lượng hiển thị theo ngày.','Không nhầm thư viện hôm nay với toàn bộ ảnh các tháng trước.')
page('Ảnh của một nhân viên','Sau khi chọn người trong thư viện.','23-anh-nhan-vien',[
 'Kiểm tra họ tên trên vùng nội dung.', 'Đọc nhãn ngày và số ảnh.',
 'Khi có ảnh, mở ảnh để đối chiếu sự kiện; nếu 0 ảnh, kiểm tra lại ngày check-in.',
 'Ảnh vừa chụp chưa lên: kiểm tra trạng thái đồng bộ mobile và đúng tài khoản trước khi chụp lại.'
],'Xem được đúng ảnh của thành viên, hoặc hiểu vì sao kết quả trống.')
page('Bảng công: hiểu toàn bộ quy trình','Vào Bảng công; tài khoản cần quyền SUPER_ADMIN hoặc ACCOUNTANT.','19-bang-cong',[
 'Chuẩn bị tài khoản nhân viên có mã NV khớp Excel và hồ sơ lương.',
 'Nhập Excel bảng chấm công, kiểm tra kỳ và các dòng không ghép được.',
 'Mở kỳ, kiểm tra công; chuẩn bị phiếu và nhập các khoản kế toán duyệt.',
 'Xem trước, kiểm tra từng người rồi mới phát hành bảng công và phiếu lương theo bước tương ứng.'
],'Hiểu thứ tự: chuẩn bị > nhập công > lập phiếu > kiểm tra > phát hành.','Tạo kỳ, lưu hồ sơ, lưu công và phát hành là các bước khác nhau. Lưu nháp chưa làm mobile nhận phiếu.')
page('Hướng dẫn tự hiện khi vào Bảng công','Mỗi lần mở mục Bảng công, cẩm nang 5 bước xuất hiện.','27-huong-dan-bang-cong',[
 'Đọc bước đầu tiên, sau đó bấm Tiếp hoặc chọn trực tiếp tên bước ở thanh bên.',
 'Xem ảnh và phần Kiểm tra trước khi tiếp tục trước khi thao tác với dữ liệu thật.',
 'Đã quen thao tác thì bấm dấu × góc trên để đóng lần xem hiện tại.',
 'Hướng dẫn vẫn xuất hiện ở lần vào Bảng công tiếp theo; dùng Xem hướng dẫn bằng hình ảnh để mở lại ngay.'
],'Biết đường đi từ Excel đến phát hành; đóng hướng dẫn không xóa dữ liệu kỳ.')
page('Tạo hoặc chọn kỳ công','Tại Bảng công, chọn kỳ đang có hoặc Tạo kỳ công mới.','20-tao-ky-cong',[
 'Chọn đúng tháng và năm.', 'Kiểm tra tên kỳ, thêm ghi chú giúp nhận diện nếu cần.',
 'Kiểm tra danh sách trước để tránh tạo hai kỳ cùng mục đích.',
 'Bấm Tạo kỳ công khi xác nhận; mở kỳ vừa tạo để tiếp tục nhập/kiểm tra.'
],'Có kỳ đúng tháng/năm.','Kỳ mới chưa tự có lương và chưa gửi thông báo. Không tạo kỳ thử trong dữ liệu thật nếu chưa được duyệt.')
page('Thiết lập hồ sơ lương','Tại Bảng công, bấm Hồ sơ lương.','21-ho-so-luong',[
 'Tìm nhân viên hoặc bật Chỉ hiện chưa có hồ sơ.',
 'Nhập lương cơ bản, thưởng công việc và lương trách nhiệm theo mức công ty duyệt.',
 'Kiểm tra tổng danh nghĩa; nhập ghi chú nếu cần. Có thể dùng file mẫu Excel rồi nhập theo mẫu.',
 'Bấm Lưu thay đổi; mở lại để kiểm tra hồ sơ đã được lưu.'
],'Nhân viên có mức lương để chuẩn bị phiếu.','Hồ sơ là mức cấu hình, không phải tiền đã chuyển. Không dùng số mẫu 3 + 1 + 1 triệu cho mọi người.')
page('Nhập file Excel công ty','Bấm Nhập bảng chấm công.','22-nhap-excel',[
 'Chọn file .xlsx đúng kỳ; màn nhập giới hạn 5 MB.',
 'Kiểm tra tháng/năm hệ thống nhận diện và tên kỳ.',
 'Kiểm tra các cột mã NV, tên và ngày công; mã NV phải trùng tài khoản.',
 'Đọc bản xem trước trước khi xác nhận; sửa lỗi trong file hoặc thiết lập ghép cột thay vì bỏ qua.'
],'Có bản xem trước dữ liệu; chưa phát hành cho nhân viên.','Theo quy tắc đã chốt: 1 ngày = 8 giờ, công chuẩn tính lương = 28 cho cả tháng 30/31 ngày. Tăng ca và thưởng đủ ngày do kế toán nhập/duyệt số tiền từng kỳ.')
page('Kiểm tra trước khi nhập','Ví dụ màn nhập Excel, dùng dữ liệu minh họa.','01-chon-excel.png',[
 'Kiểm tra đúng tên file, tháng và năm.', 'So sánh mã NV với hồ sơ nhân viên.',
 'Đọc cảnh báo dòng thiếu thông tin hoặc không ghép được người.',
 'Chỉ xác nhận nhập sau khi đã xử lý sai kỳ/sai mã; quay lại chọn file nếu nhầm.'
],'Các dòng công gắn đúng nhân viên và kỳ.',sample=True)
page('Đối soát dữ liệu kỳ','Ví dụ kiểm tra sau khi đọc Excel.','02-doi-soat.png',[
 'So sánh danh sách với Excel gốc, không chỉ nhìn tổng.',
 'Kiểm tra giờ công 8/16/24 đúng dữ liệu được công ty duyệt.',
 'Tách giờ tăng ca khỏi tiền tăng ca; tránh nhân hệ số thêm lần nữa khi chưa có quy tắc.',
 'Xử lý dòng không ghép được tài khoản trước khi lập phiếu.'
],'Công nhập không bị lệch người, lệch tháng hoặc tính trùng.',sample=True)
page('Kiểm tra mức lương trước lập phiếu','Ví dụ hồ sơ và mức lương dùng trong kỳ.','03-muc-luong.png',[
 'Kiểm tra từng người đã có hồ sơ lương.',
 'Đối chiếu lương cơ bản, thưởng công việc, trách nhiệm với mức đã duyệt.',
 'Không dùng công 29 làm mẫu số khi quy tắc kỳ đang là chuẩn 28.',
 'Nếu chưa có mức lương thật, dừng chuẩn bị phiếu và bổ sung hồ sơ.'
],'Phiếu sử dụng mức đã được công ty xác nhận.',sample=True)
page('Lập phiếu và nhập khoản bổ sung','Ví dụ bước chuẩn bị phiếu lương trong kỳ.','04-lap-phieu.png',[
 'Mở bước lập/chuẩn bị phiếu của kỳ đã kiểm tra công.',
 'Xem phần lương tính theo công và công chuẩn 28.',
 'Kế toán nhập/duyệt tiền tăng ca, thưởng đủ ngày, hỗ trợ và khoản ứng/khấu trừ theo chứng từ.',
 'Kiểm tra lương thực lãnh từng người; lưu nháp rồi xem trước trước khi phát hành.'
],'Có phiếu nháp đầy đủ khoản cộng/trừ, đúng số thực lãnh.','Giờ tăng ca không tự cho biết đơn giá. Hệ thống không nên tự đoán số tiền kế toán chưa duyệt.',True)
page('Phát hành và kiểm tra trên mobile','Ví dụ bước kiểm tra cuối và phát hành.','05-phat-hanh.png',[
 'Xem trước từng phiếu: người nhận, kỳ, công, khoản cộng/trừ và thực lãnh.',
 'Phát hành bảng công khi đã duyệt để người nhận xem phần công.',
 'Phát hành phiếu lương theo bước tương ứng; kiểm tra trạng thái đã phát hành, không chỉ đã lưu.',
 'Nhờ người nhận mở mobile đúng tài khoản, kiểm tra Bảng công, Phiếu lương và thông báo trong app.'
],'Người nhận thấy cả hai dữ liệu đã phát hành và thông báo tương ứng.','Phát hành phiếu không chuyển tiền ngân hàng. Push ngoài app cần APK hỗ trợ, quyền thông báo và cấu hình gửi hợp lệ; phải thử trên thiết bị thật. Không phát hành lại hàng loạt chỉ để thử thông báo.',True)
page('Trung tâm thông báo','Bấm biểu tượng chuông ở thanh trên.','25-thong-bao',[
 'Đọc số chưa xem cạnh biểu tượng chuông.',
 'Mở tab Thông báo để đọc sự kiện; tab Cập nhật dành cho thông tin phiên bản.',
 'Dùng Làm mới dữ liệu khi cần; mở mục liên quan để xem chi tiết.',
 'Chỉ Đánh dấu đã đọc tất cả khi đã xem xong các mục cần xử lý.'
],'Biết thông báo nào cần xử lý và trang nào cần mở.','Thông báo web khác thông báo đẩy Android. Không có push ngoài app không đồng nghĩa phiếu chưa được lưu trên server.')
page('Tra cứu trợ giúp trong ứng dụng','Vào Hướng dẫn ở thanh bên.','24-huong-dan',[
 'Chọn phần gần với công việc đang làm.', 'Đọc mục đích và bước thao tác trước khi thực hiện.',
 'Nếu hướng dẫn cũ khác giao diện, đối chiếu PDF này và hỏi IT với ảnh màn hình, thời gian, tài khoản.',
 'Không gửi mật khẩu hoặc khóa kỹ thuật trong ảnh báo lỗi.'
],'Tìm được cách xử lý mà không phải thử các nút có ảnh hưởng dữ liệu.')



def mobile_page(title, image, steps, result, warning=''):
 story.append(PageBreak());index.append(title)
 add(f'MOBILE / THAO TÁC {len(index):02d}','label');add(title,'title')
 path=Path(image) if Path(image).is_absolute() else MOBILE/image
 with PILImage.open(path) as im: iw,ih=im.size
 scale=min(214/iw,465/ih)
 left=Image(str(path),width=iw*scale,height=ih*scale)
 right=[p(f'<font color="#DF5B20"><b>{i}.</b></font> {step}') for i,step in enumerate(steps,1)]
 right.append(p('<b>Kết quả cần thấy:</b> '+result))
 t=Table([[left,right]],colWidths=[232,CW-232]);t.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),0),('RIGHTPADDING',(0,0),(-1,-1),10)]));story.append(t)
 add('Ảnh giao diện app dựng trên trình duyệt với dữ liệu minh họa. Không phải bằng chứng đo GPS trên thiết bị thật.','small')
 if warning: note(warning)

story.append(PageBreak());index.append('Tải APK và cài trên Android')
add('MOBILE / CÀI ĐẶT','label');add('Tải APK và cài trên Android','title')
add('Bản đính kèm: <b>FieldPulse 1.0.4 - build 8</b>. Dung lượng khoảng 171 MiB. Chỉ cài APK do IT công ty cung cấp.')
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
q=QrCodeWidget(APK_URL);b=q.getBounds();qr=Drawing(150,150,transform=[150/(b[2]-b[0]),0,0,150/(b[3]-b[1]),0,0]);qr.add(q)
story.append(qr)
add('<link href="'+APK_URL+'" color="#C94D15"><b>BẤM VÀO ĐÂY ĐỂ TẢI APK</b></link>')
for i,t in enumerate(['Quét QR bằng điện thoại hoặc bấm liên kết trong PDF. Chờ tải xong file .apk.','Mở file từ mục Tải xuống. Nếu Android hỏi quyền cài từ nguồn này, chỉ cho phép trình duyệt/trình quản lý file bạn đang dùng và cài file công ty đã cấp.','Chọn Cài đặt hoặc Cập nhật. Nên cài đè cùng ứng dụng; không gỡ app hoặc xóa dữ liệu khi còn mục chờ đồng bộ.','Mở FieldPulse, kiểm tra phiên bản trong Cá nhân. Đăng nhập bằng tài khoản công ty. Nếu báo xung đột chữ ký/không cài được, gửi ảnh lỗi cho IT; không tự xóa app.'],1): add(f'<b>{i}.</b> {t}')
note('File đi kèm tài liệu: <b>FieldPulse-1.0.4-build8.apk</b>. Liên kết tải cần Internet. SHA-256 để IT đối chiếu:')
add('DE770A2B48D33BAE7658AE4A36009A765519AB518CF2718070D47FC68B355EBA','small')

mobile_page('Đăng nhập lần đầu','login.png',[
 'Mở FieldPulse. Nhập đúng tên đăng nhập và mật khẩu công ty cấp.',
 'Dùng biểu tượng mắt để kiểm tra mật khẩu nếu cần. Chỉ duy trì đăng nhập trên máy của bạn.',
 'Bấm Đăng nhập. Nếu có yêu cầu đọc và đồng ý điều khoản, đọc nội dung rồi tự quyết định chấp thuận trước khi sử dụng.',
 'Cho phép vị trí/camera/thông báo khi app yêu cầu để dùng tính năng tương ứng. Tên quyền tùy phiên bản Android.'
],'Vào được Trang chủ đúng tài khoản.','Không gửi mật khẩu, mã xác thực hoặc ảnh chứa khóa kỹ thuật cho người khác. Thông báo không kết nối máy chủ khác với sai mật khẩu.')
mobile_page('Trang chủ và lối tắt','home.png',[
 'Kiểm tra tên người đăng nhập và trạng thái Chưa vào ca/Trong ca/Tạm nghỉ.',
 'Bấm Vào ca làm hoặc Mở ca làm việc để sang mục Ca làm.',
 'Ở Lối tắt, vuốt ngang để chọn Phiếu lương, Bảng công, Xin phép hoặc Báo cáo.',
 'Đọc Nhịp hoạt động để biết có phiếu mới. Kiểm tra dòng đồng bộ; số chờ lớn hơn 0 nghĩa là vẫn còn dữ liệu trên máy.'
],'Biết trạng thái cá nhân và vào đúng chức năng.','Ảnh chỉ minh họa các thẻ giao diện; thanh điều hướng dưới của APK có thể xuất hiện khác so với bản dựng ảnh.')
mobile_page('Vào ca đúng giờ','shift.png',[
 'Chuẩn bị pin, bật vị trí và Internet nếu có. Mở mục Ca làm.',
 'Nhân viên thông thường chỉ bắt đầu ca từ 07:30 đến hết mốc cho phép 08:15, theo giờ Việt Nam; nên vào trước 08:15. Chặn vào sớm được kiểm tra ở server.',
 'Bấm Bắt đầu ca làm và chờ kết quả. Không bấm liên tục nếu đang xử lý.',
 'Kiểm tra màn hình đã chuyển sang Trong ca. Nếu bị từ chối vì giờ/quyền/mạng, lưu thông báo và liên hệ người phụ trách.'
],'Ca được ghi nhận đúng người, đúng thời điểm.','IT có ngoại lệ thời điểm bắt đầu ca, nhưng vẫn chịu giới hạn riêng tư GPS như mọi người. Dòng giờ hành chính 08:00-17:30 trong ảnh không thay thế cửa sổ vào ca 07:30-08:15.')
mobile_page('Trong ca và check-in hiện trường','tracking-active.png',[
 'Mở Ca làm để xem trạng thái, thời gian và vị trí gần nhất. Chờ tín hiệu khi máy chưa có điểm GPS mới.',
 'Tại nơi thực hiện công việc, bấm Check In. Cho phép camera khi được hỏi, chụp rõ hiện trường.',
 'Kiểm tra ảnh xem trước. Chọn chụp lại nếu ảnh sai; chọn Tải lên để gửi ảnh phù hợp.',
 'Chờ kết quả thành công; nếu lưu chờ đồng bộ, giữ dữ liệu app và kết nối mạng lại để gửi. Quản lý kiểm tra ảnh trong Thư viện ảnh đúng ngày.'
],'Có bản ghi check-in gắn ảnh, thời gian và vị trí được phép.','Ảnh trang này minh họa vị trí nút Check In, không mô phỏng camera Android. Chụp ảnh check-in không thay thế việc theo dõi GPS liên tục trong ca.')
mobile_page('Tạm rời ca và tiếp tục làm việc','tracking-break.png',[
 'Khi tạm rời công việc, bấm Tạm Rời Ca. Đọc trạng thái Đang tạm nghỉ và GPS tạm dừng.',
 '11:30 hệ thống ngừng GPS để nghỉ trưa. Trong 11:30-13:00 không theo dõi vị trí cá nhân.',
 'Từ 13:00, khi đã quay lại làm việc, mở Ca làm và bấm TIẾP TỤC LÀM VIỆC. Không tự mở lại GPS chỉ vì đến giờ.',
 'Nếu quên bấm, mở app và tiếp tục khi thực sự làm việc. Báo quản lý nếu cần đối soát; việc thiếu GPS không tự chứng minh nhân viên nghỉ làm.'
],'Sau khi xác nhận hợp lệ, trạng thái về Trong ca và chờ điểm mới.','Không dùng điểm GPS buổi sáng để hiển thị vị trí buổi chiều. Mọi tài khoản, kể cả IT, đều áp dụng giới hạn riêng tư.')
mobile_page('Kết thúc ngày làm việc','tracking-active.png',[
 'Nếu kết thúc sớm theo công việc được duyệt, dùng Kết Thúc Ca và kiểm tra trạng thái kết thúc.',
 'Đến 17:30, GPS phải dừng và dashboard không hiện vị trí nhân viên. Quên đóng ca không được trở thành lý do theo dõi ngoài giờ.',
 'Giữ mạng để đồng bộ các bản ghi được tạo hợp lệ trước đó. Có mục chờ thì không gỡ app/xóa dữ liệu.',
 'Nếu web còn hiển thị vị trí ngoài giờ, báo IT kèm giờ và ảnh; không coi marker cũ là vị trí hiện tại.'
],'Ngày làm việc khép lại, không tiếp tục theo dõi cá nhân ngoài giờ.','Bản APK 8 có thành phần native phục vụ thời hạn GPS. OTA trên APK cũ không thể thêm thành phần native này; cần cài đúng APK.')
mobile_page('Công việc được phân công','tasks.png',[
 'Mở tab Công việc. Kéo làm mới hoặc dùng nút làm mới để lấy danh sách.',
 'Đọc tên nhiệm vụ, trạng thái và số điểm cần đến. Bấm nhiệm vụ để xem chi tiết.',
 'Nếu không có nhiệm vụ, kiểm tra đúng tài khoản và hỏi quản lý việc phân công.',
 'Mạng yếu có thể làm danh sách chậm cập nhật; tránh tạo bản ghi trùng để thử.'
],'Thấy đúng nhiệm vụ được giao cho tài khoản của mình.')
mobile_page('Thực hiện và hoàn tất nhiệm vụ','task-detail.png',[
 'Đọc nội dung công việc và danh sách điểm cần đến trước khi bắt đầu.',
 'Bấm BẮT ĐẦU LÀM khi thực hiện nhiệm vụ; cập nhật từng điểm theo thực tế nếu có.',
 'Chỉ đánh dấu hoàn thành sau khi công việc đã xong. Chờ đồng bộ rồi kiểm tra lại trạng thái.',
 'Nếu dữ liệu nhiệm vụ chưa chính xác, báo người giao việc thay vì tự tạo nhiệm vụ thay thế.'
],'Trạng thái nhiệm vụ phản ánh công việc thực tế.','Nhiệm vụ minh họa không có điểm hẹn; nhiệm vụ thực tế có thể có nhiều điểm.')
mobile_page('Tạo đơn xin nghỉ','leave.png',[
 'Từ Trang chủ chọn Xin phép. Bấm dấu cộng để mở Tạo đơn xin nghỉ phép.',
 'Chọn loại nghỉ: nghỉ ốm, phép năm, không lương hoặc khác.',
 'Chọn Từ ngày và Đến ngày, nhập lý do rõ ràng; kiểm tra khoảng ngày trước khi gửi.',
 'Bấm GỬI ĐƠN XIN NGHỈ và theo dõi trạng thái. Gửi đơn chưa có nghĩa được duyệt.'
],'Đơn xuất hiện trong danh sách với trạng thái xử lý.','Ảnh mở biểu mẫu bằng dữ liệu mẫu; tài liệu không tạo hoặc duyệt đơn thật.')
mobile_page('Gửi báo cáo công việc','report.png',[
 'Từ Trang chủ mở Báo cáo. Đọc đúng ngày báo cáo trên màn hình.',
 'Ghi công việc đã làm, kết quả, khó khăn và nội dung cần hỗ trợ.',
 'Bấm LƯU BÁO CÁO HÔM NAY. Chờ kết quả trước khi rời trang.',
 'Kiểm tra Lịch sử báo cáo để đối chiếu nội dung đã lưu; liên hệ quản lý nếu sai kỳ/ngày.'
],'Có báo cáo công việc được lưu cho ngày tương ứng.')
mobile_page('Nhận thông báo công và lương','home.png',[
 'Khi kế toán phát hành, đọc thông báo trong Nhịp hoạt động trên Trang chủ.',
 'Mở Bảng công và Phiếu lương riêng biệt. Hai loại dữ liệu có bước phát hành riêng.',
 'Muốn có thông báo ngoài app: cài APK hỗ trợ, cho phép thông báo Android và có kết nối mạng.',
 'Nếu không thấy push, mở app kiểm tra dữ liệu trước. Báo IT giờ phát hành và phiên bản app; không yêu cầu phát hành trùng hàng loạt.'
],'Đọc được dữ liệu đã phát hành và nhận biết có mục mới.','Thông báo trong app và thông báo đẩy Android là hai kênh khác nhau. Không có push không đồng nghĩa phiếu chưa được phát hành.')
mobile_page('Xem bảng công của tôi','payroll.png',[
 'Từ Trang chủ hoặc Cá nhân, mở Bảng công của tôi.',
 'Chọn đúng tháng/năm và đọc trạng thái Đã phát hành.',
 'Đọc công chuẩn, công thực tế, công tính, ngày nghỉ và giờ tăng ca. Bấm Xem chi tiết.',
 'Nếu trống, kiểm tra đúng tài khoản/kỳ và hỏi kế toán đã phát hành bảng công chưa.'
],'Chỉ thấy bảng công được cấp cho tài khoản của mình.')
mobile_page('Đọc chi tiết công trong tháng','payroll-detail.png',[
 'Kiểm tra tên kỳ và ngày phát hành.',
 'Công chuẩn tính lương theo quy tắc công ty là 28; một ngày công tương ứng 8 giờ.',
 'Đối chiếu công thực tế, công tính, nghỉ và tăng ca với lịch làm việc. Không tự đổi giờ tăng ca thành tiền.',
 'Có sai lệch thì gửi kế toán kỳ/tháng và mục sai. Không gửi ảnh bảng công của người khác.'
],'Hiểu số công đã duyệt và nội dung cần đối soát.','Làm vượt chuẩn không tự phát sinh tiền thưởng cố định. Kế toán nhập/duyệt số tiền tăng ca và thưởng theo từng kỳ.')
mobile_page('Xem phiếu lương của tôi','salary.png',[
 'Mở Phiếu lương từ Trang chủ hoặc Cá nhân.',
 'Chọn đúng kỳ, kiểm tra nhãn MỚI và ngày phát hành.',
 'Bấm Xem chi tiết để xem tiền thực lĩnh và các khoản cấu thành.',
 'Nếu chưa có phiếu, hỏi kế toán bước phát hành phiếu lương; bảng công đã phát hành không tự có nghĩa phiếu lương đã phát hành.'
],'Mở được phiếu lương đúng kỳ của mình.')
mobile_page('Đọc thu nhập và thực lĩnh','salary-detail.png',[
 'Kiểm tra tên, mã NV và tháng trước khi đọc số tiền.',
 'Đọc lần lượt lương cơ bản, thưởng công việc, trách nhiệm, khoản khác và khấu trừ nếu có.',
 'Đối chiếu thực lĩnh với các khoản cộng/trừ. Số 5 triệu trong ảnh chỉ là dữ liệu mẫu.',
 'Có sai sót thì gửi riêng cho kế toán. Việc có phiếu không xác nhận tiền đã vào tài khoản ngân hàng.'
],'Hiểu phiếu và biết khoản nào cần giải thích.','Phiếu lương là thông tin cá nhân. Không chia sẻ ảnh vào nhóm công khai.')
mobile_page('Cá nhân và bảo mật tài khoản','profile.png',[
 'Mở Cá nhân. Kiểm tra tên, mã NV và thông tin công việc.',
 'Dùng Chỉnh sửa hồ sơ để cập nhật thông tin được phép; kiểm tra lại sau khi lưu.',
 'Dùng Đổi mật khẩu khi cần. Nhập mật khẩu cũ và mật khẩu mới theo yêu cầu; không gửi mật khẩu cho IT.',
 'Đăng xuất khi đổi thiết bị/người sử dụng. Dữ liệu chờ đồng bộ cần được xử lý trước khi gỡ app hoặc xóa dữ liệu.'
],'Thông tin cá nhân đúng và tài khoản được giữ riêng.')
mobile_page('Cập nhật app không xóa dữ liệu','C:/Users/CUONG/.codex/visualizations/2026/10/27/ota-ui/update-current.png',[
 'Vào Cá nhân, chọn Kiểm tra cập nhật ứng dụng hoặc Bản mới đã tải - Xem cập nhật.',
 'Nếu có bản mới, chờ tải và xem tiến độ. Có thể chọn Để sau để tiếp tục sử dụng.',
 'Khi sẵn sàng, lưu công việc đang làm và bấm cập nhật/khởi động lại. App chỉ khởi động lại sau thao tác xác nhận.',
 'Nếu báo chưa có bản mới thì tiếp tục dùng. Thay đổi thành phần native cần APK mới do IT cấp, OTA không thay thế APK.'
],'Nhận thông báo cập nhật trong giao diện FieldPulse, không phải xóa dữ liệu app.','Ảnh minh họa trạng thái đã kiểm tra và chưa có OTA mới; không có nghĩa mọi phiên bản APK đều tương thích mọi OTA.')
mobile_page('Công cụ IT và nhật ký kỹ thuật','C:/Users/CUONG/.codex/visualizations/2026/10/27/ota-ui/log-scroll.png',[
 'Chỉ tài khoản vongoccuong có role IT và được server cho phép mới có công cụ này. Người dùng thường không cần thao tác.',
 'Mở Phòng kỹ thuật để xem lần chạy nền, đồng bộ gần nhất và số mục chờ.',
 'Vuốt trong khung nhật ký để đọc các dòng; khung log cuộn riêng và không tràn ra phần nút.',
 'Khi báo lỗi, ghi phiên bản app, giờ xảy ra, trạng thái ca và kết quả đồng bộ. Dùng chia sẻ báo cáo đã che thông tin, không gửi token/khóa.'
],'IT có dữ liệu hỗ trợ chẩn đoán; giao diện thường không xuất hiện Dev Tools.','Ảnh log là dữ liệu tổng hợp để kiểm tra bố cục, không phải nhật ký sự cố trên điện thoại của bạn. SUCCESS đồng bộ không tự chứng minh GPS nền đang lấy điểm mới.')

story.append(PageBreak());index.append('Một ngày làm việc và quyền riêng tư')
add('TRA NHANH / QUYỀN RIÊNG TƯ','label');add('Một ngày làm việc','title')
rows=[['Thời điểm','Nhân viên cần làm','GPS và dashboard'],['Trước 07:30','Chưa được vào ca (trừ IT)','Không hiển thị vị trí nhân viên'],['07:30-08:15','Vào ca trong khung cho phép','Chỉ ghi/hiển thị khi đủ điều kiện'],['08:15-11:30','Làm việc, check-in theo công việc','Chỉ điểm hợp lệ trong ca/buổi'],['11:30-13:00','Nghỉ trưa, không cần chia sẻ vị trí','GPS dừng; không có marker nhân viên'],['Từ 13:00','Quay lại và bấm Tiếp tục làm việc','Chờ xác nhận và điểm GPS mới'],['17:30 trở đi','Kết thúc ngày, đồng bộ dữ liệu còn chờ','GPS dừng; không hiện điểm cũ']]
t=Table([[p(c,'small') for c in r] for r in rows],colWidths=[88,205,CW-293]);t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#FFF2E9')),('VALIGN',(0,0),(-1,-1),'TOP'),('GRID',(0,0),(-1,-1),.4,colors.HexColor('#DCE1E7')),('TOPPADDING',(0,0),(-1,-1),10),('BOTTOMPADDING',(0,0),(-1,-1),8)]));story.append(t)
story.append(Spacer(1,18));note('Áp dụng cho tất cả tài khoản, kể cả IT. Không hiển thị điểm cũ sau giờ nghỉ hoặc lấy điểm hôm trước làm vị trí hiện tại. Xem lộ trình lịch sử có quyền là nghiệp vụ riêng, không phải theo dõi trực tiếp ngoài giờ.')
add('Khi mất mạng: bản ghi hợp lệ có thể được giữ chờ trên thiết bị. Dashboard không thể thể hiện vị trí trực tiếp nếu thiết bị chưa gửi điểm mới. Không dùng trạng thái mất GPS để tự kết luận người lao động nghỉ việc.')
add('Giới hạn kiểm chứng: tài liệu mô tả quy tắc đã triển khai và giao diện đã kiểm tra. Chất lượng GPS nền còn phụ thuộc thiết bị/quyền/pin/mạng; vẫn cần thử khóa màn hình và di chuyển trên máy thật.')


story.append(PageBreak());add('Khi gặp lỗi và kiểm tra cuối kỳ','title')
for a,b in [
 ('Không có nhân viên khi nhập Excel','Kiểm tra mã NV trong file và tài khoản, bộ lọc và quyền phạm vi.'),
 ('Bảng công/phiếu lương mobile trống','Kiểm tra đúng tài khoản và tháng, trạng thái phát hành của từng loại dữ liệu; lưu nháp chưa đủ.'),
 ('Ảnh không thấy trong thư viện','Thư viện hiện tại là hôm nay. Tra ngày check-in từ chi tiết nhân viên và kiểm tra đồng bộ.'),
 ('GPS ngừng khi khóa màn hình','Kiểm tra APK hiện tại, quyền vị trí nền và thông báo dịch vụ. Gửi IT giờ xảy ra và giờ GPS cuối; không tự suy ra chỉ cần reload web.'),
 ('Không kết nối máy chủ / 403','Kiểm tra mạng, phiên đăng nhập và quyền. Không tạo nhiều tài khoản hoặc sửa vai trò để vượt lỗi.'),
 ('Thao tác web khựng','Dùng Chrome đã cập nhật, thử chế độ 3D Tự động; báo rõ trang và thao tác. Không cần xóa dữ liệu nhân viên để tăng tốc.')]:
 add('<b>'+a+'</b><br/>'+b)
note('<b>Trước khi kết thúc kỳ:</b> đúng tháng/năm; đúng người; công đã đối soát; chuẩn 28; mức lương đã duyệt; tăng ca/thưởng/ứng/khấu trừ có căn cứ; thực lãnh đúng; xem trước; phát hành đúng loại; kiểm tra mobile. Chuyển khoản là công việc riêng của kế toán.')
add('Công cụ IT/Dev được server giới hạn riêng. Nhân viên thông thường không cần và không được tự cấp quyền. Khi báo lỗi, gửi phiên bản app, thời gian, mục thao tác và ảnh đã che dữ liệu nhạy cảm.','small')

toc=[]
for i,t in enumerate(index,1): toc.append(p(f'{i:02d}. {escape(t)} <font color="#526176"> - trang {i+2}</font>','small'))
# Two-column index with compact spacing.
half=(len(toc)+1)//2
rows=[[toc[i],toc[i+half] if i+half<len(toc) else ''] for i in range(half)]
tbl=Table(rows,colWidths=[CW/2,CW/2]);tbl.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),0),('RIGHTPADDING',(0,0),(-1,-1),12),('BOTTOMPADDING',(0,0),(-1,-1),2)]))
story[toc_placeholder]=tbl
OUT.parent.mkdir(parents=True,exist_ok=True)
SimpleDocTemplate(str(OUT),pagesize=A4,leftMargin=38,rightMargin=38,topMargin=58,bottomMargin=46).build(story,onFirstPage=frame,onLaterPages=frame)
r=PdfReader(str(OUT))
assert len(r.pages)==len(index)+3,(len(r.pages),len(index)+3)
assert all(len(x.extract_text())>70 for x in r.pages)
print(json.dumps({'path':str(OUT),'pages':len(r.pages),'illustrated_sections':len(index),'bytes':OUT.stat().st_size},ensure_ascii=False))

