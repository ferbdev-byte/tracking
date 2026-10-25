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
OUT=ROOT/'output/pdf/FieldPulse-Huong-dan-web-chi-tiet-v2.pdf'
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
story=[]; index=[]
def p(t,s='body'): return Paragraph(t,styles[s])
def add(t,s='body'): story.append(p(t,s))
def note(t):
 t=Table([[p(t)]],colWidths=[CW]);t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),colors.HexColor('#FFF2E9')),('LEFTPADDING',(0,0),(-1,-1),12),('RIGHTPADDING',(0,0),(-1,-1),12),('TOPPADDING',(0,0),(-1,-1),10),('BOTTOMPADDING',(0,0),(-1,-1),4)]));story.append(t)
def page(title,subtitle,img,steps,result,warning='',sample=False):
 story.append(PageBreak()); index.append(title)
 add(f'THAO TÁC {len(index):02d} / FIELDPULSE','label');add(title,'title');add(subtitle)
 path=(SAMPLE/img) if sample else (SHOTS/(img+'.jpg'))
 with PILImage.open(path) as im: iw,ih=im.size
 scale=min(CW/iw,340/ih)
 story.append(Image(str(path),width=iw*scale,height=ih*scale,hAlign='CENTER'))
 add(('Ảnh minh họa với dữ liệu mẫu; không phải phiếu đã phát hành.' if sample else 'Ảnh giao diện thực tế ngày 26/10/2026. Dữ liệu và nút hiển thị tùy quyền tài khoản.'),'small')
 for i,s in enumerate(steps,1): add(f'<font color="#DF5B20"><b>{i}.</b></font> {s}')
 add('<b>Kết quả cần thấy:</b> '+result)
 if warning: note(warning)
def frame(c,d):
 c.setFillColor(ink);c.rect(0,H-38,W,38,fill=1,stroke=0);c.setFillColor(colors.white);c.setFont('VNB',10);c.drawString(38,H-24,'FieldPulse / Bảo Long Scrap')
 c.setFillColor(orange);c.rect(0,H-41,W,3,fill=1,stroke=0)
 c.setFillColor(muted);c.setFont('VN',8);c.drawString(38,24,'Nội bộ • Phiên bản 2 • 26/10/2026');c.drawRightString(W-38,24,str(d.page))
 c.setTitle('FieldPulse - Hướng dẫn web chi tiết bằng hình ảnh');c.setAuthor('FieldPulse Bảo Long Scrap')

add('SỔ TAY VẬN HÀNH / PHIÊN BẢN 2','label');story.append(Spacer(1,26));add('Hướng dẫn sử dụng<br/>web FieldPulse','title')
add('Các bước thao tác cho người quản lý, kế toán và quản trị. Mỗi phần có hình màn hình, cách thực hiện và kết quả cần kiểm tra.')
note('Truy cập: <link href="https://fieldpulse-baolong.vercel.app/" color="#C94D15">https://fieldpulse-baolong.vercel.app/</link><br/>Đăng nhập bằng tài khoản công ty cấp. Chỉ ghi nhớ đăng nhập trên máy cá nhân; đăng xuất sau khi dùng máy chung.')
story.append(Spacer(1,15));add('Cách đọc tài liệu','title')
add('Đi theo thứ tự nếu mới sử dụng. Nếu đã quen, dùng mục lục trang kế tiếp để đến đúng quy trình. Có thể phóng to PDF để đọc chi tiết trong ảnh.')
add('<b>Quyền:</b> SUPER_ADMIN và ACCOUNTANT có màn Bảng công. IT không mặc định là kế toán. MANAGER/EMPLOYEE chủ yếu sử dụng mobile. Menu và phạm vi nhân viên phụ thuộc quyền server.')
add('<b>Phạm vi ảnh:</b> các màn nghiệp vụ hiện có được chụp từ tài khoản SUPER_ADMIN. Công cụ IT/Dev bị giới hạn quyền không có ảnh trong bản này. Không dùng tài khoản khác để vượt quyền.')
add('Ảnh thao tác chuẩn bị và phát hành lương dùng dữ liệu mẫu. Tài liệu này không tự phát hành bảng công, gửi lương hay chuyển tiền.','small')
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
],'Danh sách và bản đồ phù hợp bộ lọc; xem được người cần kiểm tra.','Vị trí là dữ liệu đã nhận gần nhất. Tọa độ cũ không chứng minh người đó đang đứng yên. Các công cụ vẽ vùng trên bản đồ chỉ dành cho người được phân quyền và không cần dùng để theo dõi hằng ngày.')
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
add('Công cụ IT/Dev được server giới hạn riêng. Bản PDF này không hướng dẫn cấp khóa, đổi quyền kỹ thuật hoặc vận hành công cụ thử hệ thống.','small')

toc=[]
for i,t in enumerate(index,1): toc.append(p(f'{i:02d}. {escape(t)} <font color="#526176"> - trang {i+2}</font>','small'))
# Two-column index keeps all sections on one page.
half=(len(toc)+1)//2
rows=[[toc[i],toc[i+half] if i+half<len(toc) else ''] for i in range(half)]
tbl=Table(rows,colWidths=[CW/2,CW/2]);tbl.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),0),('RIGHTPADDING',(0,0),(-1,-1),12),('BOTTOMPADDING',(0,0),(-1,-1),5)]))
story[toc_placeholder]=tbl
OUT.parent.mkdir(parents=True,exist_ok=True)
SimpleDocTemplate(str(OUT),pagesize=A4,leftMargin=38,rightMargin=38,topMargin=58,bottomMargin=46).build(story,onFirstPage=frame,onLaterPages=frame)
r=PdfReader(str(OUT))
assert len(r.pages)==len(index)+3,(len(r.pages),len(index)+3)
assert all(len(x.extract_text())>70 for x in r.pages)
print(json.dumps({'path':str(OUT),'pages':len(r.pages),'illustrated_sections':len(index),'bytes':OUT.stat().st_size},ensure_ascii=False))
