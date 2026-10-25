"""Generate the internal FieldPulse web handbook; uses synthetic payroll screenshots."""
from pathlib import Path
from html import escape
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, PageBreak, KeepTogether
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output/pdf/FieldPulse-Huong-dan-su-dung-web.pdf'
ASSETS = Path(r'C:\Users\CUONG\.codex\visualizations\2026\10\26\push-notifications\web-source\apps\web-admin\public\payroll-guide')
PROOF = Path(r'C:\Users\CUONG\.codex\visualizations\2026\10\26\push-notifications')
OUT.parent.mkdir(parents=True, exist_ok=True)
pdfmetrics.registerFont(TTFont('ArialVN', r'C:\Windows\Fonts\arial.ttf'))
pdfmetrics.registerFont(TTFont('ArialVNBold', r'C:\Windows\Fonts\arialbd.ttf'))
pdfmetrics.registerFontFamily('ArialVN', normal='ArialVN', bold='ArialVNBold', italic='ArialVN', boldItalic='ArialVNBold')
INK = colors.HexColor('#142032'); MUTED = colors.HexColor('#526176'); ORANGE = colors.HexColor('#E85F20'); PALE = colors.HexColor('#FFF3EB'); BORDER = colors.HexColor('#DFE5EC')
W, H = A4; WIDTH = W - 88
styles = {
 'body': ParagraphStyle('body', fontName='ArialVN', fontSize=10.1, leading=15.8, textColor=INK, spaceAfter=8),
 'small': ParagraphStyle('small', fontName='ArialVN', fontSize=8.4, leading=12.2, textColor=MUTED, spaceAfter=8),
 'h1': ParagraphStyle('h1', fontName='ArialVNBold', fontSize=24, leading=29, textColor=INK, spaceAfter=15),
 'h2': ParagraphStyle('h2', fontName='ArialVNBold', fontSize=13, leading=18, textColor=INK, spaceBefore=10, spaceAfter=8),
 'eyebrow': ParagraphStyle('eyebrow', fontName='ArialVNBold', fontSize=9, leading=13, textColor=ORANGE, spaceAfter=9),
 'cover': ParagraphStyle('cover', fontName='ArialVNBold', fontSize=36, leading=43, textColor=INK, spaceAfter=20),
}
story=[]
def p(text, style='body'): return Paragraph(text, styles[style])
def add(text, style='body'): story.append(p(text, style))
def title(number, text, desc):
 story.append(PageBreak() if story else Spacer(1, 10)); add(f'HƯỚNG DẪN WEB / {number:02d}', 'eyebrow'); add(text, 'h1'); add(desc)
def steps(items):
 for i, item in enumerate(items, 1):
  table=Table([[p(f'<b>{i:02d}</b>'),p(item)]], colWidths=[30, WIDTH-30])
  table.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('TEXTCOLOR',(0,0),(0,-1),ORANGE),('LEFTPADDING',(0,0),(-1,-1),0),('RIGHTPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),6)]));story.append(table)
def note(text):
 t=Table([[p(text)]], colWidths=[WIDTH]);t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),PALE),('BOX',(0,0),(-1,-1),.6,colors.HexColor('#F6D6BF')),('LEFTPADDING',(0,0),(-1,-1),12),('RIGHTPADDING',(0,0),(-1,-1),12),('TOPPADDING',(0,0),(-1,-1),10),('BOTTOMPADDING',(0,0),(-1,-1),3)]));story.append(t);story.append(Spacer(1,10))
def grid(headers, rows, widths):
 data=[[p(escape(str(x)),'small') for x in headers]]+[[p(escape(str(x)),'small') for x in row] for row in rows]
 t=Table(data,colWidths=widths,repeatRows=1,hAlign='LEFT');t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#EAF0F6')),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#F7F9FC')]),('VALIGN',(0,0),(-1,-1),'TOP'),('LINEBELOW',(0,0),(-1,0),.8,BORDER),('LEFTPADDING',(0,0),(-1,-1),8),('RIGHTPADDING',(0,0),(-1,-1),8),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),1)]));story.append(t);story.append(Spacer(1,9))
def picture(path, caption, max_height=260):
 path=Path(path)
 if not path.exists(): return
 iw,ih=ImageReader(str(path)).getSize();scale=min(WIDTH/iw,max_height/ih)
 story.append(Image(str(path),width=iw*scale,height=ih*scale,hAlign='CENTER'));story.append(Spacer(1,7));add(caption,'small')
def frame(c, doc):
 c.setFillColor(INK);c.rect(0,H-40,W,40,fill=1,stroke=0)
 c.setFillColor(colors.white);c.setFont('ArialVNBold',10);c.drawString(44,H-25,'FieldPulse  /  Bảo Long Scrap')
 c.setFillColor(ORANGE);c.rect(0,H-43,W,3,fill=1,stroke=0)
 c.setStrokeColor(BORDER);c.line(44,39,W-44,39);c.setFillColor(MUTED);c.setFont('ArialVN',8)
 c.drawString(44,25,'Tài liệu nội bộ • Cập nhật 26/10/2026');c.drawRightString(W-44,25,f'{doc.page:02d}')
 c.setTitle('FieldPulse - Hướng dẫn sử dụng web');c.setAuthor('FieldPulse Bảo Long Scrap')

add('SỔ TAY THAO TÁC / PHIÊN BẢN 1.0','eyebrow');story.append(Spacer(1,30))
add('Làm việc trên web<br/>FieldPulse','cover')
add('Từ theo dõi nhân sự đến phát hành bảng công và phiếu lương.','h2')
add('Dành cho người vận hành, kế toán, quản trị và IT. Mỗi phần nêu rõ mục đích, bước thao tác và kết quả cần kiểm tra.')
note('<b>Truy cập chính thức</b><br/><link href="https://fieldpulse-baolong.vercel.app/" color="#C94D15">https://fieldpulse-baolong.vercel.app/</link>')
grid(['Tra nhanh','Trang'],[
 ('Đăng nhập và tìm đúng chức năng','2 - 3'),('Bản đồ, ảnh, đối soát và báo cáo','4 - 6'),('Đơn xin phép, tổ chức, tài khoản','7 - 8'),('Bảng công và phiếu lương từng bước','9 - 14'),('Công cụ quản trị, lỗi thường gặp, kiểm tra cuối kỳ','15 - 16')],[WIDTH-90,90])
add('Ảnh bảng công trong tài liệu dùng dữ liệu mẫu. Tên nút hoặc bố cục có thể thay đổi theo phiên bản và quyền tài khoản. Tài liệu không thay thế quy trình phê duyệt nội bộ của công ty.','small')

title(2,'Đăng nhập và quyền sử dụng','Dùng đúng tài khoản được công ty cấp. Chức năng xuất hiện phụ thuộc vai trò và phạm vi dữ liệu do server cho phép.')
steps(['Mở địa chỉ web chính thức ở trang 1 bằng Chrome hoặc trình duyệt đang sử dụng.','Nhập <b>Tên đăng nhập</b>, <b>Mật khẩu</b> rồi bấm <b>Đăng nhập</b>. Chỉ chọn ghi nhớ đăng nhập trên máy cá nhân đáng tin cậy.','Sau khi vào web, kiểm tra tài khoản và mục cần thao tác. Không dùng chung phiên đăng nhập giữa kế toán, quản trị và nhân viên.','Kết thúc công việc trên máy dùng chung: chọn <b>Đăng xuất</b>.'])
grid(['Vai trò','Công việc chính'],[('SUPER_ADMIN','Quản trị; được vào Bảng công.'),('ACCOUNTANT','Xử lý kỳ công, hồ sơ lương và phát hành theo quyền được cấp.'),('ADMIN','Quản trị nghiệp vụ trong phạm vi được phép.'),('IT','Công cụ kỹ thuật, nhật ký và phiên đăng nhập theo quyền. Không mặc định có quyền kế toán.'),('MANAGER / EMPLOYEE','Chủ yếu dùng ứng dụng mobile; cổng đăng nhập web hiện không cho hai vai trò này đăng nhập.')],[110,WIDTH-110])
note('Không thấy menu hoặc gặp 403: kiểm tra quyền tài khoản. Không sửa URL hoặc đổi vai trò chỉ để vượt qua giới hạn truy cập.')

title(3,'Web có những chức năng gì?','Menu có thể thu gọn chỉ còn biểu tượng. Di chuột hoặc mở rộng thanh bên để đọc tên chức năng.')
grid(['Mục','Dùng để làm gì?'],[
 ('Bảng điều khiển /','Xem nhân sự, ca làm, trạng thái GPS, vị trí gần nhất, hoạt động và cảnh báo.'),
 ('Đối soát /reconciliation','Đối chiếu ca làm, check-in và các trường hợp cần xem lại.'),
 ('Xin phép /leaves','Xem và xử lý đơn xin phép theo phạm vi quản lý.'),
 ('Báo cáo /reports','Chọn thời gian, xem tổng hợp và chi tiết, xuất dữ liệu khi được cấp quyền.'),
 ('Bảng công /payroll','Nhập Excel công, chuẩn bị phiếu lương, kiểm tra và phát hành.'),
 ('Tổ chức /organization','Quản lý cơ cấu phòng ban/đội nhóm và nhân sự được phân công.'),
 ('Tài khoản /accounts','Quản lý tài khoản, vai trò, trạng thái và thông tin liên quan.'),
 ('Thư viện ảnh /gallery','Tra cứu ảnh check-in theo bộ lọc và mở ảnh chi tiết.'),
 ('Nhật ký /audit-log','Tra cứu ai đã thực hiện thao tác gì và vào lúc nào.'),
 ('Hệ thống, Phiên đăng nhập, Dev','Các công cụ kỹ thuật được giới hạn bằng quyền server.'),
 ('Hướng dẫn /help','Tra cứu hướng dẫn bên trong ứng dụng nếu tài khoản được truy cập.')],[137,WIDTH-137])

title(4,'Theo dõi trên bản đồ','Bản đồ hiển thị dữ liệu hệ thống đã nhận được. Một vị trí cũ không phải là bằng chứng người đó đang đứng yên tại thời điểm hiện tại.')
steps(['Vào <b>Bảng điều khiển</b>. Chọn bộ lọc phòng ban, đội nhóm, nhân viên hoặc trạng thái cần xem.','Bấm nhân viên hoặc điểm trên bản đồ để mở thông tin. Đọc ca làm, thời điểm GPS cuối, độ chính xác và heartbeat trước khi đánh giá.','Nếu cần kiểm tra hành trình, mở <b>Xem lộ trình</b> hoặc <b>Chi tiết</b> tại thông tin nhân viên. Chọn đúng ngày để xem.','Khi có cập nhật mới, vị trí được đồng bộ qua sự kiện trực tiếp; dashboard cũng tự đối chiếu lại dữ liệu khi tab đang hiển thị. Không cần reload để lấy lại mỗi điểm bị lỡ.'])
grid(['Tín hiệu','Cách hiểu'],[('Trực tuyến / Gần đây','Có vị trí GPS tương đối mới; xem thêm giờ cập nhật.'),('Chạy nền','Socket có thể ngắt trong khi điện thoại vẫn gửi GPS qua HTTP.'),('Đợi GPS (có tín hiệu)','App còn heartbeat nhưng điểm GPS đã cũ.'),('Trễ tín hiệu / Mất kết nối','Cần kiểm tra dữ liệu gần nhất và thiết bị; không tự suy ra nhân viên nghỉ việc.'),('Tạm rời ca / Kết thúc ca','Việc ghi GPS chịu chính sách ca và quyền riêng tư.')],[145,WIDTH-145])
note('<b>GPS khác heartbeat.</b> Heartbeat chứng minh app còn liên lạc, không chứng minh tọa độ vừa được cập nhật. Việc sửa GPS nền cần kiểm chứng trên điện thoại thật.')

title(5,'Lộ trình và thư viện ảnh','Dùng lộ trình để xem chuỗi vị trí; dùng ảnh check-in để tra cứu chứng từ thực địa. Hai nguồn này có mục đích khác nhau.')
add('Xem lộ trình','h2')
steps(['Mở nhân viên cần kiểm tra từ dashboard, chọn <b>Xem lộ trình</b> hoặc trang chi tiết.','Chọn đúng ngày/khoảng thời gian. Kiểm tra giờ của từng điểm và các khoảng trống dữ liệu.','Nếu có chức năng phát lại, điều khiển phát/dừng để xem diễn biến. Không coi đường nối giữa hai điểm xa nhau là tuyến đường đã đo đầy đủ.'])
add('Tra cứu ảnh check-in','h2')
steps(['Vào <b>Thư viện ảnh</b>, chọn khoảng thời gian và nhân viên/bộ lọc có trên màn hình.','Mở ảnh để xem lớn; đối chiếu người gửi, thời gian check-in và thông tin địa điểm nếu có.','Ảnh vừa gửi chưa xuất hiện: kiểm tra đúng kỳ/ngày và bộ lọc, trạng thái đồng bộ mobile, sau đó tra lại. Không chụp lại nhiều lần chỉ để tạo bản ghi trùng.'])
note('Không tải hoặc gửi ảnh, vị trí và dữ liệu nhân viên ra ngoài phạm vi công việc được công ty cho phép.')

title(6,'Đối soát và báo cáo','Thực hiện đối soát trước khi lập công/lương. Báo cáo GPS, bảng công Excel và phiếu lương là các lớp dữ liệu khác nhau.')
steps(['Vào <b>Đối soát</b>, chọn ngày/khoảng thời gian và bộ lọc nhân viên/phòng ban cần xử lý.','Xem những trường hợp thiếu ca, thiếu check-in, sai thời điểm hoặc tín hiệu cũ. Mở chi tiết để kiểm tra chứng từ.','Làm rõ nguyên nhân với người phụ trách. Chỉ điều chỉnh qua thao tác hệ thống cho phép và theo quy trình công ty.','Vào <b>Báo cáo</b>, chọn cùng kỳ và phạm vi để so sánh tổng hợp với chi tiết.','Nếu xuất Excel, kiểm tra lại tên kỳ, số nhân viên và các cột công/giờ trước khi dùng file cho bước kế toán.'])
grid(['Cần phân biệt','Ý nghĩa'],[('8 tiếng','Một ngày làm việc theo quy tắc hiện tại.'),('Công chuẩn','Mẫu số dùng khi chuẩn bị phiếu lương hiện là 28 công.'),('Tổng công / giờ công','Phải đọc đúng định nghĩa của cột trong file nguồn.'),('Tăng ca','Khoản tiền tăng ca do kế toán nhập/duyệt theo kỳ; không tự nhân lặp từ ô 16 hoặc 24.'),('Ngoại lệ cá nhân','Áp dụng riêng theo chính sách được duyệt; không sao chép sang nhân viên khác.')],[135,WIDTH-135])

title(7,'Xử lý đơn xin phép','Chỉ người được phân quyền mới duyệt/từ chối; chỉ xử lý các đơn thuộc phạm vi mình quản lý.')
steps(['Vào <b>Xin phép</b>. Lọc các đơn chờ xử lý hoặc chọn kỳ cần xem.','Mở đơn và kiểm tra người gửi, loại đơn, ngày/giờ, lý do và thông tin liên quan.','Đối chiếu lịch làm việc và trao đổi theo quy trình nội bộ nếu còn thiếu thông tin.','Chọn thao tác <b>Duyệt</b> hoặc <b>Từ chối</b> khi màn hình cho phép. Đọc hộp xác nhận trước khi thực hiện.','Kiểm tra trạng thái sau xử lý; quay lại đối soát/báo cáo cùng ngày để kiểm tra ảnh hưởng.'])
note('Phê duyệt đơn là quyết định nghiệp vụ của người có thẩm quyền. Không dùng dữ liệu GPS thiếu hoặc tín hiệu yếu làm căn cứ duy nhất để từ chối đơn.')
add('Nếu không thấy đơn','h2');add('Kiểm tra khoảng ngày, bộ lọc trạng thái, phòng ban/đội nhóm và tài khoản đang đăng nhập. Người quản lý không mặc định xem toàn bộ công ty.')

title(8,'Tổ chức và tài khoản','Chuẩn bị dữ liệu nhân viên trước khi nhập công. Mã nhân viên là khóa đối chiếu quan trọng giữa Excel và tài khoản.')
add('Thiết lập nhân sự','h2')
steps(['Trong <b>Tổ chức</b>, tạo/chỉnh cơ cấu phòng ban và đội nhóm theo các chức năng được cấp.','Tại <b>Tài khoản</b>, kiểm tra họ tên, mã nhân viên, vai trò, trạng thái hoạt động và đơn vị của từng người.','Đảm bảo mã nhân viên trong Excel khớp với hệ thống. Xử lý người chưa có tài khoản hoặc mã trùng trước khi nhập công.','Khi đổi quyền hoặc vô hiệu hóa tài khoản, kiểm tra người bị ảnh hưởng và xác nhận đúng phạm vi.'])
note('Không cấp SUPER_ADMIN hoặc IT cho người dùng thường để giải quyết lỗi không thấy menu. Với bảng công, dùng tài khoản ACCOUNTANT hoặc SUPER_ADMIN theo quyền thực tế.')
add('Kiểm tra trước khi chạy kỳ lương đầu tiên','h2')
grid(['Dữ liệu','Cần đủ'],[('Tài khoản','Đang hoạt động, đúng mã nhân viên.'),('Phạm vi tổ chức','Đúng công ty, phòng ban và đội nhóm.'),('Hồ sơ lương','Đúng lương cơ bản, thưởng công việc và trách nhiệm.'),('File công','Đúng tháng/năm, không nhầm giờ công với số ngày.'),('Quyền thao tác','Đúng tài khoản kế toán hoặc quản trị được giao.')],[128,WIDTH-128])

title(9,'Quy trình bảng công đến phiếu lương','Thực hiện theo thứ tự dưới đây. Lưu nháp, phát hành bảng công và phát hành phiếu lương là những bước riêng.')
steps(['<b>Chuẩn bị:</b> kiểm tra tài khoản/mã nhân viên và hồ sơ lương.','<b>Nhập Excel công:</b> chọn file, xem bản xem trước, xử lý dòng lỗi rồi mới lưu kỳ.','<b>Kiểm tra kỳ:</b> chọn đúng tháng/năm và đối chiếu công của từng người.','<b>Lập phiếu lương:</b> hệ thống lấy mức lương đã thiết lập; kế toán nhập tiền tăng ca, thưởng, hỗ trợ và khấu trừ kỳ này.','<b>Tính lại và xem trước:</b> mở phiếu từng người, kiểm tra tiền và cảnh báo.','<b>Lưu phiếu nháp:</b> chưa gửi cho nhân viên. Thực hiện bước duyệt/sẵn sàng nếu màn hình yêu cầu.','<b>Phát hành:</b> phát hành bảng công và phiếu lương theo từng thao tác riêng; kiểm tra kết quả trên mobile.'])
note('<b>Phát hành không phải chuyển khoản.</b> Web tạo và công bố chứng từ; kế toán vẫn chuyển tiền qua quy trình ngân hàng của công ty. Không ghi nhận “đã trả tiền” chỉ vì phiếu được phát hành.')

title(10,'Bước 1 - Chọn file Excel công','Tài khoản thao tác: ACCOUNTANT hoặc SUPER_ADMIN. Trước khi nhập, giữ một bản Excel gốc để đối chiếu.')
steps(['Vào <b>Bảng công</b>, mở thao tác <b>Nhập từ Excel</b> / nhập bảng công trên màn hình.','Chọn đúng file <b>.xlsx</b> và tháng/năm tương ứng. Không đổi đuôi file ảnh hoặc PDF thành Excel.','Chờ hệ thống đọc file. Bước xem trước chưa tự phát hành và chưa chuyển tiền.'])
picture(ASSETS/'01-chon-excel.png','Hình 1. Màn hình nhập công với dữ liệu minh họa.',270)
note('Ô 8, 16 hoặc 24 trong file công là giờ công. Không tự nhân thêm hệ số x2/x3 khi file đã thể hiện số giờ. Tiền tăng ca được duyệt riêng theo kỳ.')

title(11,'Bước 2 - Đối chiếu và lưu kỳ','Đây là bước quan trọng nhất để tránh đưa công vào sai người hoặc sai tháng.')
picture(ASSETS/'02-doi-soat.png','Hình 2. Xem trước và đối chiếu các dòng công; số liệu là mẫu.',260)
steps(['Kiểm tra mã nhân viên, tên, tháng/năm, số ngày công và giờ tăng ca của từng dòng.','Dòng không tìm thấy nhân viên, trùng mã hoặc sai số: sửa dữ liệu nguồn/tài khoản rồi nhập lại. Không ghép bằng phỏng đoán tên gần giống.','Khi dữ liệu đúng, lưu/tạo kỳ theo nút được hiển thị. Mở lại kỳ vừa lưu để xác nhận.'])
note('Đừng bấm tạo kỳ nhiều lần khi mạng chậm. Kiểm tra danh sách kỳ trước để tránh tạo dữ liệu trùng.')

title(12,'Bước 3 - Thiết lập hồ sơ lương','Hồ sơ lương lưu các mức danh nghĩa theo nhân viên; tiền tăng ca, hỗ trợ và khấu trừ có thể khác ở từng kỳ.')
picture(ASSETS/'03-muc-luong.png','Hình 3. Hồ sơ lương mẫu; có thể chỉnh trực tiếp hoặc nhập Excel.',255)
steps(['Mở <b>Hồ sơ lương nhân viên</b>. Tìm theo tên/mã nhân viên, kiểm tra bộ lọc nếu bảng trống.','Điền <b>Lương cơ bản</b>, <b>Thưởng công việc</b>, <b>Lương trách nhiệm</b> đúng hồ sơ được công ty duyệt.','Kiểm tra tổng danh nghĩa và ghi chú. Bấm <b>Lưu thay đổi</b>.','Nếu nhập Excel, tải mẫu của hệ thống, điền đúng mã nhân viên rồi xem trước lỗi trước khi lưu.'])
note('Bảng trống không đồng nghĩa toàn bộ nhân viên có mức lương bằng 0. Kiểm tra bộ lọc, quyền truy cập và dữ liệu nhân viên trước.')

title(13,'Bước 4 - Lập và kiểm tra phiếu nháp','Bảng chuẩn bị phiếu dùng công chuẩn 28 và 8 giờ/công. Các khoản tăng ca, thưởng đủ ngày, hỗ trợ và khấu trừ do kế toán nhập/duyệt.')
picture(ASSETS/'04-lap-phieu.png','Hình 4. Bảng chuẩn bị phiếu và khoản điều chỉnh theo kỳ; dữ liệu mẫu.',250)
steps(['Mở thao tác chuẩn bị/lập phiếu từ kỳ công đã kiểm tra. Chọn nhân viên để xem phiếu tương ứng.','Nhập tiền tăng ca, thưởng đủ ngày, hỗ trợ khác và khấu trừ kỳ này theo phê duyệt.','Sau khi sửa tiền, bấm <b>Cập nhật xem trước</b>. Kiểm tra công, từng khoản, tiền thực nhận và cảnh báo.','Đánh dấu xác nhận đã đối chiếu rồi bấm <b>Lưu … phiếu nháp</b>. Phiếu nháp chưa được phát hành cho nhân viên.'])
note('Không tự sửa mức lương hoặc khoản điều chỉnh khi chưa có phê duyệt. Lưu phiếu nháp không đồng nghĩa đã gửi phiếu cho nhân viên.')

title(14,'Bước 5 - Phát hành và kiểm tra mobile','Cần kiểm tra cả bảng công và phiếu lương. Phát hành một loại không tự thay cho thao tác phát hành loại còn lại.')
picture(ASSETS/'05-phat-hanh.png','Hình 5. Thao tác phát hành sau khi kiểm tra; dữ liệu mẫu.',245)
steps(['Mở đúng kỳ, rà soát lại danh sách người nhận và nội dung. Hoàn tất điều kiện duyệt/sẵn sàng mà giao diện yêu cầu.','Thực hiện <b>Phát hành bảng công</b> khi sẵn sàng công bố công tháng.','Kiểm tra phiếu lương đã đủ dữ liệu, rồi thực hiện thao tác phát hành phiếu lương tương ứng.','Trên mobile, người nhận mở <b>Trang chủ</b>, <b>Bảng công</b> và <b>Phiếu lương</b> đúng tháng; kiểm tra thông báo trong app.','Thông báo khi khóa màn hình chỉ hoạt động khi APK hỗ trợ push, quyền thông báo đã được cho phép và cấu hình gửi push đã hoàn tất.'])
note('Phát hiện sai sau công bố: dùng thao tác thu hồi khi hệ thống cho phép, ghi nhận lý do và sửa theo quy trình. Không xóa dữ liệu kỳ thật chỉ để làm lại nhanh.')

title(15,'Nhật ký, phiên và công cụ IT','Phần này dành cho người được giao quyền kỹ thuật. Người dùng thường không cần dùng để nhập công hoặc xem phiếu lương.')
grid(['Chức năng','Cách sử dụng'],[('Nhật ký hoạt động','Chọn khoảng thời gian/bộ lọc, tìm thao tác và xem ai thực hiện, tài nguyên nào bị ảnh hưởng. Dùng để truy vết, không sửa nhật ký.'),('Phiên đăng nhập','Tìm đúng tài khoản/phiên. Đọc thiết bị và thời điểm trước khi thu hồi. Thu hồi có thể làm người đó phải đăng nhập lại.'),('Sức khỏe hệ thống','Đọc thời điểm cập nhật và chỉ số hiển thị. Một màn hình tải được không chứng minh mọi thiết bị đang gửi GPS.'),('Dev Tools','Chỉ dùng khi server cấp quyền. Role IT đơn lẻ không phải điều kiện đủ để có mọi công cụ dev.'),('Chẩn đoán GPS','Đối chiếu thời điểm điểm GPS, heartbeat, lần sync và trạng thái dịch vụ nền. Không biến heartbeat thành tọa độ mới.')],[125,WIDTH-125])
add('Nguyên tắc quản trị','h2');add('Chỉ thay đổi cấu hình, tài khoản hoặc phiên đăng nhập trong phạm vi công việc được giao. Khi xử lý sự cố, ghi rõ thời điểm, người bị ảnh hưởng và kết quả sau thao tác để người phụ trách đối chiếu.')
note('Không đưa mật khẩu, token, khóa Firebase hoặc khóa dịch vụ vào ảnh chụp, file hướng dẫn, APK hay kho Git.')

title(16,'Khi gặp lỗi và kiểm tra cuối kỳ','Bắt đầu từ tài khoản, kỳ dữ liệu và thời điểm đồng bộ. Không thao tác lặp liên tục khi mạng chậm.')
grid(['Vấn đề','Xử lý trước'],[('Không thấy Bảng công','Kiểm tra vai trò ACCOUNTANT / SUPER_ADMIN và quyền server.'),('Nhập Excel không ghép được người','Đối chiếu mã nhân viên, tài khoản hoạt động, dòng trùng và tháng/năm.'),('Không lưu được phiếu nháp','Tính lại bản xem trước, xử lý cảnh báo, đánh dấu đã đối chiếu.'),('Mobile chưa có công/phiếu','Kiểm tra đúng tài khoản, đúng kỳ và trạng thái đã phát hành của từng loại.'),('Có thông báo trong app, không có ở màn hình khóa','Kiểm tra phiên bản APK, quyền thông báo và cấu hình push. Không phát hành lại kỳ thật chỉ để thử thông báo.'),('Bản đồ không chạy theo người','So sánh giờ GPS với heartbeat, quyền vị trí và thông báo dịch vụ nền trên điện thoại; báo IT kèm thời điểm lỗi.'),('403 / không có quyền','Liên hệ quản trị để xác minh quyền; không tự nâng quyền.'),('Mạng chậm / không tải dữ liệu','Kiểm tra kết nối. Ghi lại giờ xảy ra lỗi và màn hình; chỉ thử lại thao tác có kiểm soát.')],[145,WIDTH-145])
add('Trước khi kết thúc kỳ','h2');add('Đúng kỳ • Đúng người • Đúng công • Đúng khoản tiền • Đã đối chiếu • Đã phát hành từng loại • Mobile đã thấy • Chuyển tiền theo quy trình riêng.','body')
add('Phạm vi tài liệu','h2');add('Đối chiếu theo bản phát hành web ngày 26/10/2026: điều hướng, quyền đăng nhập, màn Bảng công và các thành phần nhập công/lập phiếu. Hình bảng công sử dụng dữ liệu mẫu từ chính giao diện. Hướng dẫn không cam kết đã kiểm chứng mọi thiết bị; GPS nền và push phải được thử trên điện thoại thật.','small')

doc=SimpleDocTemplate(str(OUT),pagesize=A4,rightMargin=44,leftMargin=44,topMargin=66,bottomMargin=54)
doc.build(story,onFirstPage=frame,onLaterPages=frame)
reader=PdfReader(str(OUT));count=len(reader.pages)
assert count==16, f'Unexpected layout spill: {count} pages'
for i,page in enumerate(reader.pages,1):
 text=page.extract_text() or ''
 assert len(text)>150, f'Suspicious empty page {i}'
assert 'Phiếu lương' in ''.join(page.extract_text() or '' for page in reader.pages)
print(f'Created {OUT} ({count} pages)')
