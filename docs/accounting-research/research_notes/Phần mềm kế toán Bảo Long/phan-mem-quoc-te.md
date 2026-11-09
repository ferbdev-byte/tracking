# Phần mềm kế toán quốc tế và phần mềm bãi phế liệu: chức năng, kiểm soát, giá (ghi chú nghiên cứu, 06/11/2026)

Phạm vi: QuickBooks Online (QBO), Xero, Zoho Books, FreshBooks, Wave, Sage (Sage 50 / Sage Accounting), Odoo Accounting, SAP Business One, Oracle NetSuite, Microsoft Dynamics 365 Business Central (BC); công cụ chi phí/chứng từ đi kèm (Expensify, Dext, Ramp); phần mềm bãi phế liệu (ScrapRight, Scrap Dragon, ReMatter/GreenSpark, nay là ReSpark, AMCS, ScrapWare, ScrapIT, Lariat, AWSYS); quy định chống trộm kim loại (Mỹ, Anh).

Cách đọc nguồn: "trang chính thức" = trang giá/trợ giúp của hãng, đã mở trực tiếp. "Tổng hợp tìm kiếm" = thông tin lấy từ trích đoạn kết quả tìm kiếm, chưa mở toàn văn, độ tin cậy thấp hơn và được ghi rõ ở từng dòng. Giá là giá Mỹ (USD) niêm yết, chưa thuế, tại thời điểm đọc.

## Câu 1 — Các phân hệ cốt lõi (core modules) của phần mềm kế toán là gì, mỗi phân hệ có tính năng nào?

### Takeaway
Phần mềm kế toán cho doanh nghiệp nhỏ đều xoay quanh cùng một bộ khung: kết nối ngân hàng và đối soát (bank feeds + reconciliation), bán hàng/công nợ phải thu (invoicing/AR), mua hàng/công nợ phải trả (bills/AP), chi phí kèm ảnh chứng từ (expenses + receipts), báo cáo, và phân quyền người dùng. Các gói cao hơn mới thêm kho (inventory), dự án, ngân sách (budget), đa tiền tệ (multi-currency), quy trình duyệt (approval workflows) và vai trò tùy chỉnh (custom roles). ERP (Odoo, BC, NetSuite, SAP B1) gom thêm mua bán, kho, sản xuất và nhiều công ty vào cùng một sổ.

### Cited Findings

**QuickBooks Online (Intuit), trang giá chính thức, © 2026**
- Free: $0/tháng, 1 người dùng, 2 hóa đơn/tháng, 1 tài khoản ngân hàng kết nối, không có quyền truy cập cho kế toán viên và không có app di động — [QuickBooks Pricing](https://quickbooks.intuit.com/pricing/)
- Simple Start: kết nối ngân hàng, lập hóa đơn và thu tiền, báo cáo cơ bản, tự động phân loại giao dịch (automated bookkeeping categorization), trả tiền nhà cung cấp qua ACH; 1 người dùng + 2 kế toán viên — [QuickBooks Pricing](https://quickbooks.intuit.com/pricing/)
- Essentials: thêm báo cáo nâng cao, đưa giờ công nhân viên vào hóa đơn, tạo hóa đơn hàng loạt bằng AI, ước tính thuế quý; 3 người dùng — [QuickBooks Pricing](https://quickbooks.intuit.com/pricing/)
- Plus: thêm lập ngân sách (budget planning), lãi lỗ theo dự án (project profitability), quản lý kho (inventory), theo dõi theo lớp/địa điểm (class/location, tối đa 40); AI hỗ trợ đối soát sổ, phát hiện bất thường (anomaly detection), kiểm tra chênh lệch thuế bán hàng; 5 người dùng — [QuickBooks Pricing](https://quickbooks.intuit.com/pricing/)
- Advanced: thêm phân quyền/vai trò tùy chỉnh (custom user permissions/roles), tự động hóa quy trình (workflow automation), đồng bộ Excel, lập hóa đơn/chi phí theo lô, dashboard KPI tùy chỉnh; 25 người dùng + 3 kế toán viên — [QuickBooks Pricing](https://quickbooks.intuit.com/pricing/)
- Chụp chứng từ trên điện thoại: mở app QBO, chọn Receipt snap → Receipt camera để chụp; chứng từ vào tab Receipts để phân loại hoặc ghép (match) với giao dịch ngân hàng đã tải về — [QuickBooks Help: Receipts tab](https://quickbooks.intuit.com/learn-support/en-us/bank-transactions/manage-your-receipts-in-the-receipts-tab/00/243895)
- Từ 01/07/2025 Intuit đưa "AI agents" vào QBO (Mỹ): Accounting Agent (phân loại giao dịch, hỗ trợ đối soát), Payments Agent (theo dõi hóa đơn, gửi nhắc nợ; Intuit nói giúp thu tiền nhanh hơn trung bình 5 ngày), Finance Agent (báo cáo, dự báo), Customer Agent; Intuit nói tiết kiệm tới 12 giờ/tháng (con số của hãng) — [Accounting Today](https://www.accountingtoday.com/news/intuit-debuts-ai-agents-for-quickbooks); trang trợ giúp: [QuickBooks Help: AI agents](https://quickbooks.intuit.com/learn-support/en-us/help-article/alerts-notifications/innovations-ai-agents-coming-quickbooks-online/L3AxZPc8R_US_en_US)

**Xero, trang giá Mỹ chính thức**
- Early: gửi báo giá + 20 hóa đơn, 5 hóa đơn mua (bills), đối soát ngân hàng, chụp chứng từ thông minh (Smart Document Capture), biểu đồ cơ bản, dự báo dòng tiền 30 ngày; không có đa tiền tệ, dự án, kho — [Xero US Pricing](https://www.xero.com/us/pricing-plans/)
- Growing: hóa đơn bán không giới hạn, tự động nhập hóa đơn mua; tự động đối soát (auto-reconcile) là tùy chọn trả thêm $5/tháng; dashboard và scorecard, 3 ngân sách, dự báo dòng tiền 60 ngày; Inventory Plus là tùy chọn — [Xero US Pricing](https://www.xero.com/us/pricing-plans/)
- Established: tự động đối soát bằng AI đã bao gồm; đề nghị hoàn ứng chi phí và công tác phí của nhân viên (expense and mileage claims); đa tiền tệ; dự án (giờ công + chi phí); dự báo dòng tiền 180 ngày; phân tích KPI, chỉ số, so sánh với doanh nghiệp cùng ngành (benchmarking) — [Xero US Pricing](https://www.xero.com/us/pricing-plans/)
- Lương ở Mỹ là tùy chọn qua Gusto; Xero nói không thu phí theo số người dùng — [Xero US Pricing](https://www.xero.com/us/pricing-plans/)

**Zoho Books, trang giá Mỹ chính thức**
- Free: 1 người dùng + 1 kế toán viên, đối soát ngân hàng, tự đọc chứng từ (receipt autoscan) 50 lượt/tháng, tự động nhắc thanh toán — [Zoho Books Pricing](https://www.zoho.com/us/books/pricing/)
- Standard: kết nối nguồn dữ liệu ngân hàng (bank feeds), khóa giao dịch theo kỳ (transaction period locking), autoscan 200 lượt/tháng, 3 người dùng — [Zoho Books Pricing](https://www.zoho.com/us/books/pricing/)
- Professional: đa tiền tệ, kho, duyệt chứng từ bán/mua (sales and purchase approvals), vai trò người dùng tùy chỉnh (custom user roles), tùy biến quy trình; 5 người dùng — [Zoho Books Pricing](https://www.zoho.com/us/books/pricing/)
- Premium: ngân sách, phân hệ/hàm/nút tùy chỉnh, autoscan 1.000 lượt/tháng, 10 người dùng. Elite: kho nâng cao, nhiều kho, theo dõi lô/số serial. Ultimate: phân tích/KPI, 15 người dùng — [Zoho Books Pricing](https://www.zoho.com/us/books/pricing/)
- Nhật ký kiểm toán (Audit Trail) cho biết ai, khi nào, sửa gì; lưu từng phiên bản khi một bản ghi bị sửa nhiều lần và cho so sánh các phiên bản; phủ danh bạ, mua, bán, cài đặt, bút toán. Tính năng ra đời từ quy định năm 2021 của Bộ Doanh nghiệp Ấn Độ (MCA) buộc phần mềm kế toán lưu nhật ký sửa đổi — [Zoho Community: Audit Trail](https://help.zoho.com/portal/en/community/topic/use-of-audit-trail-in-zoho-books?page=1)

**FreshBooks, trang giá chính thức** (hướng tới người làm dịch vụ, lập hóa đơn theo khách hàng)
- Lite: 5 khách hàng tính phí, chi phí không giới hạn; không đối soát ngân hàng, không chụp chứng từ, không cho kế toán viên truy cập, không có báo cáo kép (double-entry reports) — [FreshBooks Pricing](https://www.freshbooks.com/pricing)
- Plus: 50 khách hàng, đối soát ngân hàng, chụp chứng từ chi phí tự đọc dữ liệu, gửi chứng từ qua email, cho kế toán viên truy cập, báo cáo kép. Premium: không giới hạn khách hàng, công nợ phải trả (AP), chụp hóa đơn mua có tách dòng. Select: giá thỏa thuận — [FreshBooks Pricing](https://www.freshbooks.com/pricing)
- Thành viên nhóm $11/người/tháng; lương là tùy chọn $40/tháng + $6/người — [FreshBooks Pricing](https://www.freshbooks.com/pricing)

**Wave, trang giá chính thức**
- Starter ($0): hóa đơn bán, hóa đơn mua và ghi sổ không giới hạn; KHÔNG tự nhập giao dịch ngân hàng (phải nhập tay), không tự gộp/tự phân loại — [Wave Pricing](https://www.waveapps.com/pricing)
- Pro: tự nhập giao dịch ngân hàng qua Plaid, tự gộp (auto-merge) và tự phân loại (auto-categorize), tự nhắc trả chậm, thêm cộng tác viên với vai trò admin/editor/viewer — [Wave Pricing](https://www.waveapps.com/pricing)
- Chụp chứng từ (Receipts) là gói bán thêm; lương (Payroll) bán thêm, từ $25/tháng hoặc $40/tháng tùy khu vực — [Wave Pricing](https://www.waveapps.com/pricing)

**Odoo, trang giá chính thức**
- One App Free: 1 ứng dụng (ví dụ chỉ Accounting), không giới hạn người dùng, có Studio và nhiều công ty (multi-company). Standard: tất cả ứng dụng trên Odoo Online. Custom: thêm Odoo.sh hoặc tự cài máy chủ, Studio/Agentic AI, multi-company, API ngoài. "Light User" (chỉ chấm công, nhập chi phí) $2,90 — [Odoo Pricing](https://www.odoo.com/pricing)

**Dynamics 365 Business Central (Microsoft)**
- Hai gói chính Essentials và Premium, giá theo người dùng; từ 01/11/2025 Microsoft tăng giá lần đầu sau hơn 5 năm; có giấy phép Team Member rẻ cho người dùng hạn chế — [ERP Software Blog, 10/2025](https://erpsoftwareblog.com/2025/10/dynamics-365-business-central-pricing-explained/)
- Có quy trình duyệt (approval workflows) cho chứng từ mua/bán, đặt hạn mức theo số tiền cho từng người duyệt — xem Câu 3 — [Microsoft Learn: Set up approval workflows](https://learn.microsoft.com/dynamics365/business-central/across-set-up-workflows)

**Oracle NetSuite**
- Quản lý sổ cái và kỳ kế toán ở Setup > Accounting > Manage GL > Manage Accounting Periods; có danh sách việc khóa sổ (Period Close Checklist) — xem Câu 3 — [Oracle NetSuite Help: Period Close Checklist](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1455781.html)
- Bản OneWorld cho phép khóa kỳ theo từng công ty con (subsidiary) — tổng hợp tìm kiếm, [Oracle NetSuite Help: Accounting Period Close](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1452509.html)

**SAP Business One**
- Một đối tác bán lại liệt kê gói Starter gồm tài chính, CRM, bán hàng, mua hàng, kho và di động — tổng hợp tìm kiếm, chưa mở toàn văn — [CloudFactory: SAP B1 pricing](https://www.cloudfactory.co/solutions/erp/sap-business-one/pricing)

**Sage**
- Sage Business Cloud Accounting (SBCA) ở Mỹ đã NGỪNG từ 31/12/2024, hỗ trợ và quyền truy cập dừng 31/01/2025; Sage hướng khách Mỹ sang Sage 50. Việc ngừng chỉ áp dụng cho bản Mỹ, không áp dụng cho Sage Accounting ở nước khác — [Sage US: Sage Accounting](https://www.sage.com/en-us/sage-business-cloud/sage-accounting/)
- Sage 50 (Mỹ) có 3 gói Pro, Premium, Quantum, bán theo cam kết 1 năm — tổng hợp tìm kiếm — [Capterra: Sage 50 pricing](https://www.capterra.com/p/174753/Sage-50cloud/pricing/); [NerdWallet: Sage 50 review](https://www.nerdwallet.com/business/software/learn/sage-50cloud)

**Công cụ chi phí và chứng từ dùng kèm**
- Ramp (thẻ công ty + quản lý chi tiêu): thẻ không giới hạn số lượng kèm kiểm soát hạn mức; nộp chứng từ qua SMS hoặc Slack; tự thu và ghép chứng từ; đọc hóa đơn mua bằng OCR; trả tiền qua ACH, thẻ, séc, chuyển khoản; quy trình duyệt cấu hình được; tự kiểm tra gian lận; đồng bộ QBO/Xero (gói Free), NetSuite/Sage Intacct (Plus) — [Ramp Pricing](https://ramp.com/pricing)
- Ramp Plus: AI xem xét chi phí theo chính sách, tự khóa thẻ khi chưa nộp đủ chứng từ, tự mã hóa từng dòng hóa đơn, gợi ý duyệt, đối chiếu 3 bên (three-way match) với đơn mua hàng, so sánh ngân sách với thực tế — [Ramp Pricing](https://ramp.com/pricing)
- Dext Prepare: gói Mỹ khởi điểm gồm 250 chứng từ/tháng và 5 người dùng — tổng hợp tìm kiếm — [Dext US pricing](https://www.dext.com/us/pricing/prepare-direct/)
- Expensify: 2 gói Collect và Control — tổng hợp tìm kiếm — [Expensify Help: Billing Overview](https://help.expensify.com/articles/expensify-classic/expensify-billing/Billing-Overview); [Engine: Expensify pricing](https://engine.com/blog/expensify-pricing)

**Danh mục phân hệ tổng hợp (từ các nguồn trên)**
- Ngân hàng: kết nối ngân hàng, quy tắc ngân hàng (bank rules), gợi ý ghép, tự đối soát — QBO, Xero, Zoho, Wave Pro, FreshBooks Plus — [QBO](https://quickbooks.intuit.com/pricing/), [Xero](https://www.xero.com/us/pricing-plans/), [Zoho](https://www.zoho.com/us/books/pricing/), [Wave](https://www.waveapps.com/pricing), [FreshBooks](https://www.freshbooks.com/pricing)
- Bán hàng/phải thu: báo giá, hóa đơn, thu tiền online, nhắc nợ tự động — [Xero](https://www.xero.com/us/pricing-plans/), [Zoho](https://www.zoho.com/us/books/pricing/), [Wave](https://www.waveapps.com/pricing)
- Mua hàng/phải trả: nhập hóa đơn mua tự động, trả tiền nhà cung cấp — [Xero](https://www.xero.com/us/pricing-plans/), [QBO](https://quickbooks.intuit.com/pricing/), [FreshBooks](https://www.freshbooks.com/pricing), [Ramp](https://ramp.com/pricing)
- Chi phí/chứng từ: chụp ảnh, OCR, hoàn ứng nhân viên — [Xero](https://www.xero.com/us/pricing-plans/), [Zoho](https://www.zoho.com/us/books/pricing/), [QBO Help](https://quickbooks.intuit.com/learn-support/en-us/bank-transactions/manage-your-receipts-in-the-receipts-tab/00/243895)
- Kho: QBO Plus, Zoho Professional/Elite, Xero Inventory Plus — [QBO](https://quickbooks.intuit.com/pricing/), [Zoho](https://www.zoho.com/us/books/pricing/), [Xero](https://www.xero.com/us/pricing-plans/)
- Lương: thường là tùy chọn bán thêm (Xero qua Gusto, Wave, FreshBooks) — [Xero](https://www.xero.com/us/pricing-plans/), [Wave](https://www.waveapps.com/pricing), [FreshBooks](https://www.freshbooks.com/pricing)
- Ngân sách, dự báo dòng tiền, KPI: QBO Plus, Xero (30/60/180 ngày), Zoho Premium/Ultimate — [QBO](https://quickbooks.intuit.com/pricing/), [Xero](https://www.xero.com/us/pricing-plans/), [Zoho](https://www.zoho.com/us/books/pricing/)
- Đa tiền tệ: Xero Established, Zoho Professional — [Xero](https://www.xero.com/us/pricing-plans/), [Zoho](https://www.zoho.com/us/books/pricing/)
- Thuế: QBO ước tính thuế quý (Essentials), kiểm tra chênh lệch thuế bán hàng (Plus) — [QBO](https://quickbooks.intuit.com/pricing/)

### Inferences
- Module của FieldPulse (thu chi tiền mặt hằng ngày, ứng lương, công nợ phải thu/phải trả, chứng từ có ảnh, nhập sao kê và ghép, chủ duyệt lương) đã trùng với phần lõi mà QBO Simple Start/Essentials, Xero Early/Growing và Zoho Standard bán. Phần còn thiếu so với các gói giữa: kho theo vật liệu, ngân sách, dự báo dòng tiền, báo cáo lãi lỗ theo lớp/địa điểm (ví dụ theo bãi hoặc theo xe).
- Các hãng đều đưa kho, phân quyền tùy chỉnh và quy trình duyệt lên gói đắt. Nghĩa là thị trường coi chúng là tính năng cho doanh nghiệp đã lớn hơn mức "một người ghi sổ". Với một công ty phế liệu, kho theo loại vật liệu lại là nhu cầu lõi (xem Câu 4), nên nên ưu tiên hơn các công ty dịch vụ.
- Lương gần như luôn là sản phẩm riêng hoặc bán thêm. Việc FieldPulse gắn lương với chấm công GPS là lợi thế mà các phần mềm kế toán thuần không có sẵn.

### Gaps
- Chưa tìm được nguồn chính thức về tài sản cố định (fixed assets: sổ tài sản, khấu hao) của từng sản phẩm.
- Chưa mở được trang tính năng Zoho Books (lỗi 403), nên chưa xác nhận tên gọi "bank rules" và "cash flow forecast" của Zoho.
- Chưa có danh sách tính năng chính thức của SAP Business One và Sage 50; chỉ có mô tả của bên bán lại và trang đánh giá.
- Chưa xác nhận Xero đã thay hẳn Hubdoc bằng "Smart Document Capture" hay chưa; trang giá chỉ ghi Smart Document Capture.
- Phân biệt chi tiết BC Essentials và Premium (ví dụ sản xuất, dịch vụ) chưa được kiểm từ nguồn chính thức.

## Câu 2 — Tính năng nào được đánh giá là giúp chủ doanh nghiệp không biết kế toán dùng dễ?

### Takeaway
Các tính năng "làm hộ người không biết kế toán" tập trung vào khâu ngân hàng: tự tải giao dịch về, quy tắc tự gợi ý loại thu/chi, tự ghép giao dịch với hóa đơn/chứng từ, và gần đây là AI tự đối soát phần lớn dòng sao kê rồi để người dùng duyệt phần còn lại. Thứ hai là chụp chứng từ bằng điện thoại kèm OCR. Thứ ba là màn hình dòng tiền và dự báo. Các đánh giá độc lập thường xếp Xero là "dễ dùng nhất", QBO phổ biến nhất nhưng có thể làm người không chuyên thấy rối.

### Cited Findings
- Quy tắc ngân hàng QBO (bank rules) tự phân loại sẵn để người dùng xem lại, hoặc tự ghi thẳng vào sổ; tạo ở All apps → Accounting → Rules; quy tắc tự ghi có nhãn "AUTO". Intuit nói càng dùng lâu, QBO càng học cách đọc giao dịch và tự điền chi tiết — [QuickBooks Help: Bank rules](https://quickbooks.intuit.com/learn-support/en-us/banking/how-to-set-and-use-banking-rules-for-downloaded-transactions/00/262188)
- Rủi ro đã ghi nhận: một người dùng tắt "Enable Suggested Categorization" mà QBO vẫn tự phân loại; hỗ trợ của Intuit giải thích quy tắc ngân hàng có "Auto-confirm" sẽ ghi đè và tự ghi sổ, phải tắt Auto-confirm trong từng quy tắc — [QuickBooks Community thread](https://quickbooks.intuit.com/community/transactions-28/qbo-still-auto-categorizing-transaction-even-though-enable-suggested-categorization-is-turned-off-374917)
- Chứng từ chụp trên điện thoại QBO được ghép với giao dịch ngân hàng; muốn tự ghép thì số tiền, tài khoản ngân hàng và ngày phải trùng — tổng hợp tìm kiếm từ trang trợ giúp — [QuickBooks Help: Receipts tab](https://quickbooks.intuit.com/learn-support/en-us/bank-transactions/manage-your-receipts-in-the-receipts-tab/00/243895); [QuickBooks Help: match in mobile app](https://quickbooks.intuit.com/learn-support/en-ie/help-article/bank-transactions/match-bank-transactions-quickbooks-online-app/L7t6nwvNU_IE_en_IE)
- Quy tắc ngân hàng Xero: đặt điều kiện theo người nhận, nội dung, mô tả hoặc số tiền; khi khớp thì điền sẵn mã để người dùng xác nhận; quy tắc chạy theo thứ tự, quy tắc khớp đầu tiên thắng. Quy tắc không dùng để ghép hóa đơn hay chuyển khoản nội bộ — tổng hợp tìm kiếm — [Xero: Bank reconciliation](https://www.xero.com/accounting-software/bank-reconciliation/); [Patron Accounting: Xero bank rules](https://www.patronaccounting.com/glossary/accounting/xero-bank-rules)
- "Cash coding" của Xero hiển thị sao kê dạng bảng tính để sắp xếp và mã hóa hàng loạt, đối soát tới 200 dòng một lần, tạo giao dịch "Spend money / Receive money" (chi tiền / thu tiền); cách này bỏ qua bộ gợi ý ghép hóa đơn — tổng hợp tìm kiếm — [Meru Accounting: Cash coding in Xero](https://meruaccounting.com/working-on-cash-coding-in-xero); [Xero: Reconcile bank transactions](https://xero.com/us/accounting-software/reconcile-bank-transactions)
- Tự đối soát của Xero do JAX (AI của Xero) chạy, dùng 3 cách: Rule (theo quy tắc), Match (ghép với hóa đơn/chứng từ có sẵn), Memory (theo cách các giao dịch tương tự đã được đối soát trước đó). JAX tự xử lý các dòng nó rất chắc chắn, phần còn lại người dùng duyệt gợi ý hoặc ghép tay — tổng hợp tìm kiếm — [Xero: Bank reconciliation](https://www.xero.com/accounting-software/bank-reconciliation/)
- Xero nói Auto Bank Reconciliation giúp kế toán viên giảm khoảng 50% thời gian đối soát hằng tháng. Trong buổi trình diễn cho nhà đầu tư tháng 2/2026, JAX tự xử lý 113/118 giao dịch. "Month-end agent" xem trạng thái đối soát, chuẩn bị bút toán trả trước/phân bổ rồi trình người dùng duyệt. Mục tiêu năm 2026 là tự động 90% việc ghi sổ thường ngày — đều là con số của hãng, theo tổng hợp tìm kiếm — [Xero media release: Xerocon US](https://www.xero.com/ca/media-releases/new-ai-innovations-xerocon-denver/); [IT Brief: Xero expands AI tools](https://itbrief.com.au/story/xero-expands-ai-tools-for-accountants-small-firms); [Digit: Xero AI roadmap](https://digit.business/insights/digit-lab/xero-ai-roadmap-jax-syft-analytics)
- Dự báo dòng tiền có sẵn trong gói: Xero Early 30 ngày, Growing 60 ngày, Established 180 ngày — [Xero US Pricing](https://www.xero.com/us/pricing-plans/)
- JAX báo trước nguy cơ thiếu tiền và giúp lập kế hoạch xử lý — tổng hợp tìm kiếm — [IT Brief UK](https://itbrief.co.uk/story/xero-adds-ai-tools-to-jax-for-small-business-finance)
- Wave Pro: tự nhập giao dịch ngân hàng, tự gộp và tự phân loại; gói miễn phí không có — [Wave Pricing](https://www.waveapps.com/pricing)
- Zoho Books đọc chứng từ tự động (autoscan) từ gói Free, 50–1.000 lượt/tháng tùy gói — [Zoho Books Pricing](https://www.zoho.com/us/books/pricing/)
- Nộp chứng từ bằng tin nhắn SMS/Slack, tự thu và ghép chứng từ với giao dịch thẻ (Ramp, gói miễn phí) — [Ramp Pricing](https://ramp.com/pricing)
- NerdWallet xếp Xero là "Best for ease of use" (dễ dùng nhất); một số bài đánh giá năm 2026 cho rằng QBO là lựa chọn mặc định của kế toán viên nhưng giao diện có thể làm người không chuyên thấy rối khi doanh nghiệp lớn lên — tổng hợp tìm kiếm, chưa mở được toàn văn (lỗi 403) — [NerdWallet: Best accounting software](https://nerdwallet.com/business/software/best/accounting-software); [NerdWallet: 5 best picks 2026](https://nerdwallet.com/business/software/learn/accounting-software)
- Một bài tổng hợp ghi chú: đa số phần mềm kế toán do kế toán viên thiết kế cho kế toán viên; công cụ dễ nhất tổ chức theo khách hàng và hóa đơn thay vì thuật ngữ sổ cái — tổng hợp tìm kiếm, nguồn blog cấp thấp — [dev.to ranking 2026](https://dev.to/glen_kiptoo_25bf70b816136/the-ultimate-accounting-software-ranking-for-small-business-2026-from-free-to-enterprise-9oe)
- Intuit Accounting Agent tự phân loại và hỗ trợ đối soát; Payments Agent tự soạn hóa đơn và nhắc nợ — [Accounting Today](https://www.accountingtoday.com/news/intuit-debuts-ai-agents-for-quickbooks)
- Danh sách việc khóa sổ (close checklist): NetSuite có Period Close Checklist có thứ tự — [Oracle NetSuite Help](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1455781.html)

### Inferences
- Mẫu chung của các phần mềm dễ dùng là: hệ thống đề xuất, người duyệt. AI và quy tắc tự điền sẵn, người dùng chỉ bấm "OK" hoặc sửa. Xero cho máy tự ghi khi rất chắc chắn, còn QBO có chế độ tự ghi thẳng (Auto-confirm) và đã gây phàn nàn vì ghi sổ ngoài ý muốn. Với tiền thật của Bảo Long, an toàn hơn là luôn để ở chế độ gợi ý và cần một lần bấm xác nhận, có nhật ký ai xác nhận.
- Cách ghép "Rule / Match / Memory" của Xero rất hợp với màn ghép sao kê của FieldPulse: (1) quy tắc theo nội dung chuyển khoản/số tiền, (2) ghép với khoản thu chi/công nợ đã ghi có cùng số tiền và ngày gần, (3) học từ lần ghép trước của cùng người gửi/nhận.
- Điều kiện tự ghép của QBO (cùng số tiền, cùng tài khoản, cùng ngày) là mức tối thiểu hợp lý cho việc ghép ảnh chứng từ với dòng sao kê.
- "Cash coding" dạng bảng (mã hóa hàng loạt nhiều dòng sao kê) đáng tham khảo cho kế toán khi có tồn đọng nhiều dòng chưa ghép.
- Nộp chứng từ qua tin nhắn (Ramp) tương ứng với việc nhân viên chụp ảnh trên app mobile FieldPulse ngay lúc chi tiền.

### Gaps
- Không mở được NerdWallet, PCMag, Forbes Advisor, TechRadar để trích nguyên văn nhận xét về độ dễ dùng; các nhận xét ở trên lấy từ trích đoạn tìm kiếm.
- Chưa xác nhận màn "money in / money out" (tiền vào/tiền ra) riêng của Wave hay FreshBooks; chỉ có nguồn cho "Spend money / Receive money" của Xero.
- Chưa có nguồn về dự báo dòng tiền của QBO và Zoho Books.
- Con số 50% và 113/118 giao dịch của Xero là số liệu do hãng công bố, chưa có kiểm chứng độc lập.

## Câu 3 — Các phần mềm kiểm soát thế nào: vai trò và quyền, luồng duyệt, khóa kỳ đã chốt, nhật ký kiểm toán, chống ghi trùng?

### Takeaway
Có 5 lớp kiểm soát lặp lại ở hầu hết sản phẩm: (1) vai trò người dùng, từ vài vai trò cố định ở gói rẻ đến vai trò tùy chỉnh ở gói đắt; (2) duyệt chứng từ theo hạn mức tiền (BC, Zoho, NetSuite, Ramp); (3) khóa kỳ bằng ngày khóa sổ, chỉ vai trò cao mới mở lại được, có báo cáo ngoại lệ; (4) nhật ký kiểm toán ghi ai làm gì, mạnh yếu khác nhau; (5) chống trùng chủ yếu dựa vào người dùng loại trừ giao dịch trùng, ngoại trừ cơ chế băm chuỗi (hash chain) của Odoo làm sổ không sửa được.

### Cited Findings

**Vai trò và quyền**
- QBO: số người dùng tăng theo gói (1/3/5/25) cộng 2–3 chỗ cho kế toán viên; quyền và vai trò tùy chỉnh chỉ có ở Advanced — [QuickBooks Pricing](https://quickbooks.intuit.com/pricing/)
- Zoho Books: vai trò tùy chỉnh và duyệt chứng từ mua/bán từ gói Professional — [Zoho Books Pricing](https://www.zoho.com/us/books/pricing/)
- Wave Pro: vai trò admin, editor, viewer cho cộng tác viên — [Wave Pricing](https://www.waveapps.com/pricing)
- Xero: chỉ người dùng vai trò Adviser mới đặt được ngày khóa (lock date); người dùng Standard bị ngày khóa chặn còn Adviser thì ghi đè được — tổng hợp tìm kiếm — [Chargebee: Xero lock dates](https://www.chargebee.com/docs/billing/2.0/kb/accounting/xero-lock-dates); [Xero Product Ideas: lock dates for Standard users](https://productideas.xero.com/forums/939198-for-small-businesses/suggestions/46679473-lock-dates-allow-standard-users-to-set-lock-date)
- Người dùng Xero phàn nàn rằng Adviser nào cũng mở được ngày khóa, đề nghị thêm mật khẩu riêng cho ngày khóa — diễn đàn người dùng — [Xero Product Ideas: Advisor override](https://productideas.xero.com/forums/967121-users-setup/suggestions/46855186-lock-dates-ability-for-advisor-users-to-override)

**Luồng duyệt (approval flows)**
- BC: trước khi dùng phải cài người dùng quy trình và người duyệt; mỗi người có người duyệt và người duyệt thay thế (substitute approver); đặt hạn mức tiền cho người duyệt; có trường "Unlimited Purchase Approval"; các bước hệ thống như tự ghi sổ có thể đặt trước hoặc sau bước duyệt của người — [Microsoft Learn: Set up approval workflows](https://learn.microsoft.com/dynamics365/business-central/across-set-up-workflows); [Microsoft Learn: Use approval workflows](https://learn.microsoft.com/en-us/dynamics365/business-central/across-use-workflows); [Microsoft Learn: Purchase approval walkthrough](https://learn.microsoft.com/en-us/dynamics365/business-central/walkthrough-setting-up-and-using-a-purchase-approval-workflow)
- NetSuite: duyệt bút toán (journal entry approval routing) có sẵn, tùy biến thêm bằng SuiteFlow; chứng từ phải duyệt xong mới ghi sổ, và kỳ ghi sổ được xác định lúc duyệt — tổng hợp tìm kiếm — [Oracle NetSuite Help: Accounting Period Close](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1452509.html)
- Ramp: gói Free có quy trình duyệt cấu hình được; Plus/Enterprise duyệt theo mã tài khoản, pháp nhân và điều kiện kế toán khác; có gợi ý duyệt bằng AI — [Ramp Pricing](https://ramp.com/pricing)
- Xero month-end agent chuẩn bị bút toán rồi trình người dùng duyệt trước khi thực hiện — tổng hợp tìm kiếm — [IT Brief](https://itbrief.com.au/story/xero-expands-ai-tools-for-accountants-small-firms)
- ApprovalMax là công cụ bên thứ ba thường dùng để thêm duyệt nhiều cấp cho Xero/QBO, và phải xử lý ngày khóa của các phần mềm này — [ApprovalMax: lock dates in Xero](https://support.approvalmax.com/en/articles/414718-how-approvalmax-handles-lock-dates-in-xero-workflows); [ApprovalMax: lock date in QBO](https://support.approvalmax.com/portal/en/kb/articles/how-is-a-lock-date-is-handled)

**Khóa kỳ đã chốt (period lock / closing date)**
- QBO "closing date": khóa mọi giao dịch có ngày bằng hoặc trước ngày chốt; khi có người sửa hoặc xóa, QBO cảnh báo hoặc đòi mật khẩu tùy cài đặt. Đây là khóa toàn bộ, không khóa từng giao dịch riêng lẻ — [QuickBooks Help: How to close the books](https://quickbooks.intuit.com/learn-support/en-us/customer-company-settings/how-to-close-the-books/00/186384); [Kaufman Rossin](https://kaufmanrossin.com/quickbooks-tip-protect-your-data-from-accidental-changes/)
- Giao dịch bị sửa sau ngày chốt hiện trong báo cáo "Exceptions to Closing Date" — tổng hợp tìm kiếm — [Open Exam Prep: closing date](https://open-exam-prep.com/study-guides/quickbooks-proadvisor/ch08-period-end-accountant-tools/closing-date-lock-tax-handoff)
- Zoho Books: khóa giao dịch theo kỳ từ gói Standard — [Zoho Books Pricing](https://www.zoho.com/us/books/pricing/)
- NetSuite Period Close Checklist có các bước theo thứ tự: Lock A/R (khóa phải thu), Lock A/P (khóa phải trả), Lock All, xử lý ngày/kỳ lệch nhau, rà tồn kho âm, rà giá vốn, đánh giá lại ngoại tệ; thường phải đóng kỳ trước rồi mới làm kỳ sau; chỉ người có quyền "Override Period Restrictions" mới mở lại kỳ đã đóng; có "Quick Close" để đóng nhanh — [Oracle NetSuite Help: Period Close Checklist](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1455781.html); [Six Lakes Consulting](https://www.sixlakesconsulting.com/netsuite-tips/how-to-close-accounting-period-in-netsuite.html)
- Odoo: bật "Lock Posted Entries with Hash" trong từng sổ nhật ký (journal). Dữ liệu chính của bút toán (tên, ngày, sổ, công ty, nợ, có, tài khoản, đối tác) được băm SHA-256 và nối chuỗi với mã băm của bút toán trước, nên không chèn được bút toán vào giữa. Bật rồi thì không tắt được và không sửa được bút toán đã ghi; có báo cáo kiểm tra tính toàn vẹn (inalterability check report) — [Odoo Docs: Data inalterability](https://www.odoo.com/documentation/17.0/it/applications/finance/accounting/reporting/data_inalterability.html); [Odoo Docs v13 (EN)](https://www.odoo.com/documentation/user/13.0/accounting/reporting/overview/data_inalterability.html)

**Nhật ký kiểm toán (audit log / audit trail)**
- QBO Audit Log (Bánh răng → Tools → Audit Log) ghi phần lớn hoạt động, kể cả việc tải giao dịch lên; lọc theo người dùng, ngày, sự kiện — [QuickBooks Community: duplicates after upload](https://quickbooks.intuit.com/community/other-questions-72/duplicates-after-manually-uploading-bank-transactions-144223)
- Zoho Books Audit Trail lưu từng phiên bản và cho so sánh dữ liệu thêm/xóa/sửa — [Zoho Community](https://help.zoho.com/portal/en/community/topic/use-of-audit-trail-in-zoho-books?page=1)
- Xero: người dùng chấm nhật ký 2/10 (QBO 5/10); History & Notes chỉ cho biết ai sửa lúc nào, không cho biết sửa gì, và không xuất được; công cụ bên thứ ba (LedgeSafe) bổ sung nhật ký đổi ngày khóa và cảnh báo — diễn đàn người dùng, ý kiến chủ quan — [Xero Product Ideas: Audit trail report](https://productideas.xero.com/forums/967133-reports-tax/suggestions/45050950-audit-trail-report?page=3); [Xero Product Ideas: History & Notes](https://productideas.xero.com/forums/939198-for-small-businesses/suggestions/44960347-history-notes-audit-trail-for-all-transactions?page=2); [LedgeSafe](https://chromewebstore.google.com/detail/ehnkfbpkibhpgmfilaemhhkcobmbmmgl)
- AMCS (phần mềm tái chế) quảng cáo tự quyết toán và đối soát "with a full audit trail" (có nhật ký đầy đủ) — [AMCS Metal Recycling](https://www.amcsgroup.com/solutions/metal-recycling-software/)

**Chống ghi trùng**
- QBO: khi giao dịch ngân hàng bị trùng do tải file hai lần, cách xử lý được khuyên là xem Audit Log để kiểm tra lịch sử tải và loại trừ (Exclude) các dòng trùng trong tab For Review — [QuickBooks Community: duplicates](https://quickbooks.intuit.com/community/other-questions-72/duplicates-after-manually-uploading-bank-transactions-144223)
- Wave Pro có "auto-merge" (tự gộp giao dịch ngân hàng với bản ghi đã có) — [Wave Pricing](https://www.waveapps.com/pricing)
- Ramp có "Automated fraud checks" (tự kiểm tra gian lận) cho hóa đơn mua — [Ramp Pricing](https://ramp.com/pricing)
- Phát hiện bất thường bằng AI (anomaly detection) ở QBO Plus — [QuickBooks Pricing](https://quickbooks.intuit.com/pricing/)

### Inferences
- Odoo khóa bút toán bằng chuỗi băm SHA-256 về ý tưởng gần với `stableId` (sha256) mà FieldPulse đang dùng để chống trùng. Odoo dùng cho mục đích khác: chứng minh sổ không bị sửa. FieldPulse có thể cân nhắc thêm một chuỗi băm chỉ-thêm (append-only) trên `AccountingHistory` nếu muốn chứng minh với kiểm toán rằng lịch sử không bị sửa.
- BC đặt người duyệt thay thế và hạn mức tiền theo người duyệt. Hai ý này hợp với Bảo Long khi người duyệt lương vắng mặt, nhưng thay đổi người được duyệt lương là thay đổi về quyền nên cần chủ quyết.
- Khóa kỳ của QBO và Xero dừng ở mức "chặn hoặc đòi mật khẩu". NetSuite thêm danh sách việc phải làm theo thứ tự trước khi khóa. Cách của NetSuite khớp với nguyên tắc "sửa sai bằng bút toán điều chỉnh, không ghi đè" của FieldPulse.
- Điểm yếu bị phàn nàn nhiều nhất của Xero là nhật ký không nói "đã sửa cái gì". FieldPulse nên lưu cả giá trị trước và sau trong lịch sử (như Zoho so sánh phiên bản).
- Các phần mềm phổ thông xử lý trùng giao dịch ngân hàng chủ yếu sau khi đã trùng (loại trừ tay). Cách chặn trùng ngay ở database bằng unique index mà FieldPulse đang dùng chặt hơn mức thông thường.

### Gaps
- Chưa có nguồn chính thức về cách QBO/Xero tự nhận diện file sao kê bị nhập hai lần.
- Chưa có nguồn chính thức về danh sách vai trò cố định của Xero (Adviser, Standard, Invoice only…) và QBO (Standard, Limited, Reports only…).
- Chưa kiểm vai trò, duyệt và nhật ký của SAP B1 và Sage 50.

## Câu 4 — Phần mềm bãi phế liệu làm gì, việc mua từ cá nhân được ghi và trả tiền ra sao, có yêu cầu chống trộm/tuân thủ nào?

### Takeaway
Phần mềm bãi phế liệu xoay quanh "phiếu cân" (scale ticket). Phiếu đi theo chuỗi: xe vào → cân tự đọc số → phân loại (grade) và trừ tạp chất → giá theo bảng hoặc theo chỉ số thị trường → chụp ảnh hàng, người bán, biển số → quét giấy tờ tùy thân, ký điện tử, có nơi lấy vân tay → trả tiền (tiền mặt qua máy rút tiền ở bãi, séc, thẻ, ACH) → nhập kho theo loại vật liệu → hợp đồng bán và lô hàng xuất cho nhà máy → đồng bộ sang phần mềm kế toán (QBO, Sage, NetSuite, BC, Xero, SAP). Ở Mỹ và Anh, luật chống trộm kim loại buộc kiểm giấy tờ, lưu hồ sơ nhiều năm và hạn chế hoặc cấm trả tiền mặt. Thị trường phần mềm đang gộp lại: ReMatter và GreenSpark nhập thành ReSpark (04/2026), sau đó ReSpark mua ScrapRight.

### Cited Findings

**Thay đổi trên thị trường (đánh dấu sản phẩm đổi chủ)**
- GreenSpark Software và ReMatter hợp nhất thành ReSpark (04/2026), phục vụ hơn 800 công ty phế liệu ở hơn 1.000 cơ sở — [ReMA (recycledmaterials.org)](https://www.recycledmaterials.org/greenspark-and-rematter-combine-to-form-respark-the-definitive-software-platform-for-metal-recyclers/); [Pulse 2.0](https://pulse2.com/respark-greenspark-software-and-rematter-combine-to-form-metal-recycling-software-platform/)
- ReSpark mua ScrapRight. Sau thương vụ, ReSpark có khoảng 1.000 khách hàng ở hơn 1.700 địa điểm; riêng ScrapRight có khoảng 350 đơn vị ở hơn 500 địa điểm — [Webull news: ReSpark acquires ScrapRight](https://www.webull.com/news/15667631932900352); [SaaSRise](https://www.saasrise.com/deals/respark-acquires-scrapright-bd6d5703-3d6b-4f5d-b0a4-4206f81b9242)
- Lúc nghiên cứu, scrapright.com và rematter.com/full-suite đều chuyển hướng sang respark.com (đã kiểm khi mở) — [ReSpark](https://respark.com/)
- ReSpark được cho là gọi vốn Series A 53,9 triệu USD (04/2026) — nguồn tổng hợp cấp thấp, chưa kiểm chứng — [BriefGlance](https://briefglance.com/articles/the-great-scrap-tech-roll-up-how-venture-capital-is-rewiring-the-metal-recycling-industry)

**ReSpark (gộp ReMatter + GreenSpark + ScrapRight), trang chính thức**
- Phần cứng tích hợp: cân sàn và cân xe (floor & truck scales), máy quét giấy tờ (ID scanners), camera, bảng ký (signature pads), máy quét vân tay (fingerprint scanners) — [ReSpark](https://respark.com/)
- Phiếu cân: "Weigh-in, grading & receipts" (cân vào, phân loại, biên nhận); "Suppliers through the gate in under two minutes" (người bán qua cổng dưới 2 phút); đơn mua/đơn bán và sinh chứng từ — [ReSpark](https://respark.com/)
- Giá: công thức, bậc giá, chỉ số thị trường; giá thống nhất giữa nhiều bãi; gợi ý giá theo thị trường — [ReSpark](https://respark.com/)
- Camera: AI nhận diện vật liệu trên lô hàng vào — [ReSpark](https://respark.com/)
- Trả tiền: tích hợp máy EZ Cash ATM, hệ thống tiền mặt Glory, Texas Cash Cards; xử lý ACH, séc và thẻ — [ReSpark](https://respark.com/)
- Kho: theo dõi hàng theo mặt hàng theo thời gian thực; hàng dở dang (WIP), phân loại lại (regrade), trộn (blend), phân tích tỷ lệ thu hồi (yield) và truy giá vốn — [ReSpark](https://respark.com/)
- Bán cho nhà máy/xuất khẩu: đặt chỗ (bookings), giờ đến dự kiến (ETA), container, chuyến tàu, laytime, cước — [ReSpark](https://respark.com/)
- Tuân thủ: tích hợp LeadsOnline (cơ sở dữ liệu mà cảnh sát Mỹ dùng để tra hàng mua bán), báo cáo cho bang — [ReSpark](https://respark.com/)
- Kế toán: tích hợp QuickBooks, Sage Intacct, Oracle NetSuite, Microsoft Dynamics 365, Xero, Acumatica, SAP; hợp nhất tài chính nhiều bãi — [ReSpark](https://respark.com/)
- App di động "Operator" (người vận hành bãi) và "Driver" (tài xế) — [ReSpark](https://respark.com/)
- App Operator (thời GreenSpark): quét mã vạch/QR để tra nhanh, gắn camera với cân để tự chụp ảnh mọi lô hàng — [App Store: Operator by GreenSpark](https://apps.apple.com/us/app/-/id6670277698)
- App Operator của ReMatter: gắn thẻ hàng tồn, di chuyển vật liệu, quét container — tổng hợp tìm kiếm — [Capterra: ReMatter](https://www.capterra.com/p/205577/ReMatter/)
- Gói: Essentials (phiếu cân, kho, hợp đồng, đơn hàng, phải thu/phải trả cho 1 bãi; FAQ ghi kèm báo cáo cơ bản, thanh toán, tuân thủ, app di động), Pro (kho nâng cao, cước, lập hóa đơn theo lô, khiếu nại/giảm trừ, báo cáo tùy chỉnh, tích hợp kế toán; bắt buộc nếu muốn mua AI Agents), Enterprise (tích hợp riêng, API riêng) — [ReSpark Pricing](https://respark.com/pricing)

**Scrap Dragon (TranAct)**
- Phần mềm web quản lý bãi phế liệu, gồm mua, bán, điều phối (dispatch) và kế toán — [GetApp: Scrap Dragon](https://www.getapp.com/all-software/a/scrap-dragon/)
- Tính năng liệt kê: tích hợp kế toán, API, nhận diện mã vạch, phiếu mua/bán, môi giới, quản lý container, tuân thủ, hợp đồng/giấy phép; màn mua đổi được kích thước, bố cục, màu nút; tích hợp QuickBooks Online Advanced — [GetApp: Scrap Dragon](https://www.getapp.com/all-software/a/scrap-dragon/); [Capterra: Scrap Dragon Xtreme](https://www.capterra.com/p/157223/Scrap-Dragon-Xtreme/)
- Bản nhiều bãi SD-X (Scrap Dragon Xtreme): chuyển hàng giữa các bãi, báo cáo hợp nhất, xuất hàng từ nhiều bãi trên một hợp đồng, quyết toán phiếu của nhiều bãi bằng một lần trả; đi kèm sản phẩm hình ảnh JPEGger, Scrap Yard Dog và giải pháp mua trên di động — [TranAct: Scrap Dragon goes to the Xtreme](https://tranact.com/scrap-dragon-goes-to-the-xtreme/)
- Máy trả tiền EZcash: máy ATM kiểu vòng kín đặt tại bãi; nạp tiền bằng xe chở tiền hoặc tự nạp; người bán quét mã vạch in trên biên nhận hoặc mã QR nhận qua tin nhắn để rút tiền; "No Banks" và "No Transaction Fees" (theo hãng); hơn 1.000 máy đã lắp; EZcash Monitor xem nhiều máy cùng lúc, ra lệnh và nạp tiền từ xa; có API; phần cứng NCR; tùy chọn ví cho khách quen — [TranAct](https://tranact.com/)
- JPEGger tự kích hoạt camera trong máy ATM khi trả tiền — [TranAct](https://tranact.com/)

**ScrapRight (trước khi về ReSpark)**
- Có tính năng kho, quét mã vạch/phiếu, lập hóa đơn, tuân thủ, điều phối; tích hợp cân WAM; tích hợp QuickBooks, Sage/Peachtree, SAP Business One, Sage Intacct; chạy trên đám mây hoặc cài tại chỗ — tổng hợp tìm kiếm — [GetApp: ScrapRight](https://www.getapp.com/recycling-software/a/scrapright); [Capterra: ScrapRight](https://www.capterra.com/p/130981/ScrapRight/)

**AMCS (Ireland, hãng lớn về chất thải/tái chế)**
- Vận hành trạm cân theo vai trò, thấy giao dịch theo thời gian thực; tự động phân loại, trừ tạp chất (deductions) và lập phiếu, truy vết đầy đủ; bảng giá và giá gắn chỉ số; AI báo giá bất thường; tồn kho theo bãi kèm giá vốn và tuổi hàng; hợp đồng; vận chuyển vào/ra; cổng tự phục vụ để người mua/bán xem đơn, giá, trạng thái quyết toán; tự quyết toán và đối soát có nhật ký đầy đủ — [AMCS Metal Recycling Software](https://www.amcsgroup.com/solutions/metal-recycling-software/)
- AMCS Scale: giá linh hoạt theo khách hàng, vật liệu, hồ sơ hoặc khoản phí; giá bậc thang, bảng giá, điều chỉnh giá hồi tố, làm tròn, trả trước; phiếu gửi email và in lại được — tổng hợp tìm kiếm — [AMCS Scale House](https://amcsgroup.com/solutions/amcs-scale-house); [AMCS Weighbridge brochure](https://www.amcsgroup.com/resources/brochures/brochure-amcs-weighbridge/)

**Các sản phẩm khác**
- ScrapWare: phiếu mua/bán, quét mã vạch, lập hóa đơn, tuân thủ, container, hợp đồng, danh bạ khách hàng, điều phối, quét vân tay, cổng tự phục vụ; quy trình từ trạm cân tới quyết toán; không công bố giá — [Capterra: ScrapWare](https://www.capterra.com/p/145862/ScrapWare/); [GetApp: ScrapWare](https://www.getapp.com/recycling-software/a/scrapware)
- ScrapIT: tự động từ lúc xe đến tới lúc trả tiền: đọc số cân điện tử, giá động, kho theo cấp hàng, kiểm tra bằng ảnh/video, xác thực giấy tờ, trả tiền ngay; nhân viên lập phiếu trên di động, đính ảnh, in biên nhận ngay tại cân; tài xế tự check-in ở kiosk — tổng hợp tìm kiếm — [SoftwareSuggest: ScrapIT](https://www.softwaresuggest.com/scrapit)
- Lariat Technologies: máy trạm nối với cân, camera, máy quét giấy tờ iProx, bảng ký và máy in phiếu; tủ chống bụi chứa màn cảm ứng, máy quét giấy tờ, máy in phiếu, đầu đọc thẻ, bảng ký và bộ lưu điện (UPS) — [Environmental Expert: Lariat](https://www.environmental-expert.com/software/recycling-scrap-metal-and-waste-management-software-577600)
- AWSYS: chụp ảnh bằng camera IP để xác minh hàng và trọng lượng của mỗi phiếu nhằm chặn gian lận — [AWSYS](https://awsys.com/?p=28)
- BuyScrapSoftware: lưu vân tay, chữ ký và giấy tờ tùy thân cho từng giao dịch; tích hợp cân và máy quét giấy tờ — tổng hợp tìm kiếm — [Capterra ZA: BuyScrapSoftware](https://www.capterra.co.za/software/1094467/BuyScrapSoftware)

**Tiêu chí chọn phần mềm bãi phế liệu (Recycling Product News, Slone Fox, 28/04/2025)**
- 10 tiêu chí: theo dõi hàng từ lúc nhận đến lúc bán bằng mã vạch/RFID/QR; tuân thủ và báo cáo; giá tự động theo COMEX/LME; hồ sơ khách hàng/nhà cung cấp kèm quét giấy tờ; tích hợp cân; truy cập nhiều bãi/từ xa; tích hợp kế toán (QuickBooks, Sage) và nhiều cách trả tiền (tiền mặt, séc, chuyển khoản, ví điện tử); chống trộm (cảnh báo bất thường, camera); điều phối xe; tùy biến và mở rộng — [Recycling Product News](https://www.recyclingproductnews.com/article/43197/10-tips-for-choosing-scrapyard-software)

**Quy định chống trộm kim loại và trả tiền**
- Anh (Scrap Metal Dealers Act 2013, hiệu lực đầy đủ 01/10/2013): người mua phải xác minh danh tính và địa chỉ người bán bằng giấy tờ (điều 11); cấm trả tiền mặt cho phế liệu kim loại, phải trả bằng chuyển khoản điện tử, kể cả thẻ (điều 12; lệnh cấm tiền mặt có từ 03/12/2012); lưu hồ sơ, bao gồm loại kim loại, tối thiểu 3 năm (điều 13) — [legislation.gov.uk: Explanatory notes](https://www.legislation.gov.uk/ukpga/2013/10/notes/division/2); [Tower Hamlets Council](https://www.towerhamlets.gov.uk/lgnl/business/licences/scrap_metal_dealers_registrati.aspx)
- Mỹ: luật theo từng bang, chắp vá; ReMA (Hiệp hội Vật liệu Tái chế, trước là ISRI) công bố bản tóm tắt cho từng bang theo cùng khung: hạn chế thanh toán, bộ chuyển đổi xúc tác (catalytic converter), lưu hồ sơ, thời hạn lưu, kiểm tra, chế tài — [ReMA state law summary (California)](https://www.recycledmaterials.org/wp-content/uploads/ca-metallawb097101f8fb866e3af13ff0000e99eee-1.pdf); [Recycling Today: A Legislative Patchwork](https://recyclingtoday.com/article/scrap-theft-compliance-guide)
- Maine: cấm trả tiền mặt cho người bán; phải trả bằng séc, thẻ tín dụng hoặc thẻ ghi nợ — tổng hợp tìm kiếm từ bản tóm tắt của ReMA (tệp PDF không đọc được toàn văn) — [ReMA: Maine summary](https://www.recycledmaterials.org/wp-content/uploads/me-metallawa812111f8fb866e3af13ff0000e99eee-1.pdf)
- Illinois (Public Act 102-0906): cấm trả tiền mặt khi mua bộ chuyển đổi xúc tác hoặc phần bên trong của nó trị giá từ 100 USD — tổng hợp tìm kiếm — [Illinois General Assembly: PA 102-0906](https://ilga.gov/Legislation/publicacts/view/102-0906)
- Tennessee thay hạn chế thanh toán với đồng và bộ chuyển đổi xúc tác bằng quy định giữ hàng tự động 5 ngày — tổng hợp tìm kiếm — [ReMA: Legislative Update](https://www.recycledmaterials.org/?p=6360)
- Số bang có luật chống trộm kim loại: một nguồn ghi 45 bang; một bài của Waste Dive ghi North Dakota là bang thứ 49 có luật phế liệu. Các nguồn mâu thuẫn và có thể ở các năm khác nhau — [Recycling Today](https://recyclingtoday.com/article/scrap-theft-compliance-guide); [Waste Dive](https://www.wastedive.com/news/north-dakota-becomes-49th-state-to-implement-scrap-laws/127337/)
- Các yêu cầu phổ biến ở Mỹ theo tổng hợp tìm kiếm: giấy tờ tùy thân có ảnh, chụp ảnh/quay người bán và hàng, có nơi lấy vân tay và biển số xe, lưu hồ sơ 1–3 năm, nhiều bang giới hạn tiền mặt theo ngưỡng. Các ngưỡng cụ thể đến từ trang tổng hợp chất lượng thấp và chưa kiểm — [Recycling Today PDF guide](https://www.recyclingtoday.com/FileUploads/file/ScrapTheftComplianceGuide(1).pdf)

### Inferences
- Với Bảo Long, mô hình phù hợp nhất là luồng "phiếu cân" của ReSpark/Scrap Dragon, không phải phần mềm kế toán. Mỗi lần mua là một phiếu có số cân, loại hàng, đơn giá, ảnh hàng, ảnh người bán/biển số và chữ ký. Phiếu tự sinh khoản chi (tiền mặt hoặc chuyển khoản) và tự cộng tồn kho theo loại. Khi bán cho nhà máy, phiếu xuất trừ kho và sinh công nợ phải thu. Nhờ vậy kế toán không phải nhập lại các khoản mua lẻ.
- Máy EZcash (người bán quét mã trên biên nhận để rút tiền) cho thấy cách tách người cân hàng khỏi người cầm tiền. Đây là kiểm soát chống gian lận nội bộ quan trọng ở bãi phế liệu. FieldPulse có thể làm bản đơn giản: phiếu được duyệt mới hiện "chờ chi", thủ quỹ chi và xác nhận trên app, ảnh và chữ ký lưu theo phiếu.
- Xu hướng luật ở Anh và nhiều bang Mỹ là bỏ tiền mặt, trả qua kênh truy được và giữ hồ sơ người bán 3 năm. Nếu Bảo Long chuyển dần sang chuyển khoản cho người bán lẻ, phần nhập sao kê và ghép đã có sẽ ghép tự động được phần lớn khoản mua.
- Phần mềm bãi phế liệu đều tích hợp sang phần mềm kế toán thay vì tự làm sổ cái đầy đủ (ReSpark chỉ có phải thu/phải trả và đồng bộ kế toán). Điều này ủng hộ hướng giữ module kế toán FieldPulse đơn giản và gắn chặt với nghiệp vụ mua bán.

### Gaps
- Chưa nghiên cứu quy định Việt Nam về mua phế liệu từ cá nhân (giấy tờ, hóa đơn/bảng kê mua vào, giới hạn tiền mặt); ngoài phạm vi phần này, cần nhóm nghiên cứu Việt Nam bổ sung.
- Chưa đọc được toàn văn hướng dẫn tuân thủ của Recycling Today và bản tóm tắt luật bang của ReMA (trang trả về rỗng, PDF dạng nhị phân); các ngưỡng tiền mặt cụ thể từng bang chưa kiểm.
- Không tìm được trang chính thức của "Recycling Management Software (RMS)" và trang tính năng chính thức của ScrapWare; chỉ có trang danh bạ phần mềm.
- Chưa rõ sau thương vụ ScrapRight có còn bán như sản phẩm riêng không, và lộ trình hợp nhất ra sao.
- Chưa tìm được tài liệu chi tiết về cách phần mềm bãi phế liệu ghi bút toán kế toán cho từng phiếu mua (tài khoản nào, giá vốn bình quân hay đích danh).

## Câu 5 — Giá tham khảo mỗi tháng cho công ty nhỏ (và sản phẩm đã ngừng hoặc đổi tên)

### Takeaway
Phần mềm kế toán đám mây cho doanh nghiệp nhỏ có giá khoảng 0–340 USD/tháng theo giá niêm yết Mỹ, thường có khuyến mãi 50–90% trong 3–4 tháng đầu. Zoho, Wave và Odoo rẻ nhất; QBO đắt nhất trong nhóm phổ thông. ERP (BC, NetSuite, SAP B1) tính theo người dùng 80–250 USD/người/tháng, NetSuite có thêm phí nền khoảng 1.000 USD/tháng. Chi phí triển khai ERP 25.000–100.000 USD, theo ước tính của bên thứ ba. Phần mềm bãi phế liệu phần lớn báo giá riêng, tính theo bãi/tháng. Các con số trên dựa vào ước tính của bên thứ ba khi hãng không công bố giá.

### Cited Findings
- QBO: Free $0; Simple Start $38; Essentials $85; Plus $140; Advanced $340/tháng (giá niêm yết, giảm 50% trong 3 tháng đầu, hoặc dùng thử 30 ngày) — [QuickBooks Pricing](https://quickbooks.intuit.com/pricing/)
- Xero (Mỹ): Early $27; Growing $59; Established $97/tháng (3 tháng đầu $5,40 / $11,80 / $19,40); tự đối soát trên Growing thêm $5/tháng — [Xero US Pricing](https://www.xero.com/us/pricing-plans/)
- Zoho Books (Mỹ, trả năm / trả tháng): Free $0; Standard $15/$20; Professional $40/$50; Premium $60/$70; Elite $120/$150; Ultimate $240/$275 — [Zoho Books Pricing](https://www.zoho.com/us/books/pricing/)
- FreshBooks: Lite $23; Plus $43; Premium $70; Select thỏa thuận; thêm người $11/người/tháng; lương $40 + $6/người — [FreshBooks Pricing](https://www.freshbooks.com/pricing)
- Wave: Starter $0; Pro $19/tháng hoặc $190/năm; Receipts $8/tháng (người dùng Pro) hoặc $11/tháng; Payroll từ $25 hoặc $40/tháng; phí thẻ 2,9% + $0,60 — [Wave Pricing](https://www.waveapps.com/pricing)
- Odoo: One App Free $0 (1 ứng dụng, không giới hạn người dùng); Standard $8,95/người/tháng (trả năm) hoặc $11,20 (trả tháng); Custom $16,40 hoặc $20,40 — [Odoo Pricing](https://www.odoo.com/pricing)
- Business Central: Essentials $80, Premium $110/người/tháng từ 01/11/2025 (trước đó $70 và $100); Team Member $8/người/tháng — [ERP Software Blog](https://erpsoftwareblog.com/2025/10/dynamics-365-business-central-pricing-explained/)
- NetSuite (Oracle không công bố giá; ước tính của bên thứ ba): phí nền khoảng $999–$2.500/tháng; $129–$199/người/tháng; công ty 5–10 người khoảng $1.500–$3.000/tháng tiền giấy phép; triển khai $25.000–$50.000+ — [SoftwareConnect](https://softwareconnect.com/learn/netsuite-pricing/); [BrokenRubik](https://brokenrubik.com/netsuite-pricing/); [Vendr](https://www.vendr.com/marketplace/netsuite)
- SAP Business One (ước tính bên thứ ba, các nguồn chênh nhau): đám mây khoảng $95–$250/người/tháng; giấy phép vĩnh viễn $1.357–$3.213/người trả một lần cộng phí bảo trì 18–20%/năm; triển khai $25.000–$100.000 — [ERP Research: SAP B1 cost](https://erpresearch.com/en-us/sap-business-one-cost); [Hyperbots](https://blog.hyperbots.com/sap-business-one-pricing-explained-licensing-cloud-costs-hidden-fees-in-2026)
- Sage 50 (Mỹ, bên thứ ba, cam kết 1 năm): Pro khoảng $124–$132/tháng (1 người dùng); Premium khoảng $182,50; Quantum khoảng $271,17 — [Capterra: Sage 50 pricing](https://www.capterra.com/p/174753/Sage-50cloud/pricing/); [NerdWallet: Sage 50](https://www.nerdwallet.com/business/software/learn/sage-50cloud)
- Ramp: Free $0; Plus $15/người/tháng cộng phí nền theo quy mô (giảm 20% khi trả năm); Enterprise thỏa thuận — [Ramp Pricing](https://ramp.com/pricing)
- Expensify (bên thứ ba): Collect $5/thành viên/tháng; Control $9–$36/thành viên/tháng tùy cam kết năm và tỷ lệ dùng thẻ Expensify — [Engine](https://engine.com/blog/expensify-pricing); [Superdupr](https://superdupr.com/blog/expensify-pricing)
- Dext Prepare (Mỹ): khoảng $25,21/tháng nếu trả năm ($302,50/năm), 250 chứng từ/tháng, 5 người dùng; nguồn bên thứ ba ghi $34–$100/tháng — [Dext US pricing](https://www.dext.com/us/pricing/prepare-direct/); [Capterra: Dext pricing](https://www.capterra.com/p/160189/Dext/pricing/)
- ReSpark: không công bố giá; tính theo địa điểm mỗi tháng, không tính theo người dùng hay số phiếu; đã gồm triển khai, đào tạo và hỗ trợ — [ReSpark Pricing](https://respark.com/pricing)
- Scrap Dragon: GetApp ghi giá khởi điểm khoảng $99/tháng cho mỗi tính năng, có dùng thử — tổng hợp tìm kiếm — [GetApp: Scrap Dragon](https://www.getapp.com/all-software/a/scrap-dragon/)
- iScrapRight: khoảng $89/tháng theo trích đoạn tìm kiếm, chưa xác định đúng trang nguồn — [Capterra: ScrapRight](https://www.capterra.com/p/130981/ScrapRight/)

**Sản phẩm đã ngừng hoặc đổi chủ**
- Sage Business Cloud Accounting (Mỹ): ngừng 31/12/2024, hết truy cập 31/01/2025; vẫn bán ở nước khác — [Sage US](https://www.sage.com/en-us/sage-business-cloud/sage-accounting/)
- QuickBooks Desktop Pro Plus, Premier Plus, Mac Plus và Enhanced Payroll: ngừng bán thuê bao mới cho khách Mỹ sau 30/09/2024. Khách cũ vẫn gia hạn được; Desktop Enterprise không bị ảnh hưởng — [QuickBooks Blog: Desktop stop-sell](https://quickbooks.intuit.com/r/whats-new/quickbooks-desktop-stop-sell/); [QuickBooks Help](https://quickbooks.intuit.com/learn-support/en-us/help-article/new-subscriptions/us-quickbooks-desktop-sold-july-2024/L5lkQNq7L_US_en_US)
- QuickBooks Desktop 2023 hết hỗ trợ 31/05/2026; Desktop 2024 dự kiến được hỗ trợ đến 30/09/2027 — tổng hợp tìm kiếm — [Method: QuickBooks Desktop discontinued](https://www.method.me/blog/quickbooks-desktop-discontinued/)
- ScrapRight và ReMatter: nay thuộc ReSpark (trang cũ chuyển hướng) — [ReSpark](https://respark.com/)
- Wave Starter (miễn phí) không còn tự nhập giao dịch ngân hàng; tính năng này chỉ có ở Pro — [Wave Pricing](https://www.waveapps.com/pricing)

### Inferences
- Với 5 người dùng kế toán/quản lý, gói "đủ dùng" (có kho, ngân sách và nhiều người dùng) rơi vào khoảng: Zoho Professional $40–$50, Xero Established $97, QBO Plus $140, Odoo Standard khoảng $45–$56 (5 × $8,95–$11,20), BC Essentials $400 (5 × $80). Đây chỉ là mốc so sánh chi phí cơ hội với việc tự phát triển FieldPulse, không phải đề xuất chuyển đổi.
- Giá phần mềm bãi phế liệu không công khai và tính theo bãi. Bảo Long chỉ có thể dùng chúng làm nguồn ý tưởng tính năng, không so giá trực tiếp được.
- Nhiều phần mềm Mỹ (QBO Payroll, Gusto, 1099, thuế bán hàng Mỹ) gắn với luật Mỹ, không dùng được cho lương và thuế Việt Nam. Đây là thêm một lý do mà giá trị tham khảo của chúng chủ yếu nằm ở thiết kế giao diện và kiểm soát.

### Gaps
- Giá NetSuite, SAP B1, Sage 50, Expensify chỉ là ước tính của bên thứ ba; các nguồn chênh nhau đáng kể.
- Chưa có giá bằng VND hoặc giá cho thị trường Việt Nam của các sản phẩm quốc tế (Odoo, BC, SAP B1 có đối tác ở Việt Nam nhưng chưa nghiên cứu).
- Chưa có giá chính thức của ScrapWare, AMCS và ScrapIT.
