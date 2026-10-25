import { createHash } from 'crypto';
import { AuthorizedRequest } from '../middleware/authorization';
import { Response } from 'express';
import { prisma } from '../db';

export const TERMS_VERSION = '2026-10-25.1';
const ACTION = 'MOBILE_TERMS_ACCEPTED';
export const TERMS_SECTIONS = [
  { title: '1. Mục đích và dữ liệu được xử lý', body: 'FieldPulse phục vụ quản lý công việc, ca làm và check-in của đơn vị sử dụng. Dữ liệu có thể gồm thông tin tài khoản, thời gian làm việc, vị trí GPS, độ chính xác vị trí, ảnh check-in do bạn chủ động chụp/gửi và thông số kỹ thuật cần thiết để vận hành, bảo mật, hỗ trợ đồng bộ.' },
  { title: '2. Phạm vi ghi nhận vị trí', body: 'Vị trí có thể được ghi nhận khi app chạy nền hoặc màn hình tắt, trong phạm vi theo dõi công việc được cấu hình. Tài khoản có chế độ theo dõi không theo ca có thể được ghi vị trí ngoài ca. Hãy kiểm tra trạng thái theo dõi và quyền vị trí trên thiết bị. Đồng ý điều khoản không thay thế quyền truy cập vị trí/camera của hệ điều hành.' },
  { title: '3. Cam kết bảo vệ quyền riêng tư', body: 'FieldPulse cam kết tôn trọng quyền riêng tư, không thu thập dữ liệu ngoài phạm vi đã thông báo và được phép, không truy cập trái phép danh bạ, tin nhắn hay nội dung riêng tư trên thiết bị. Không sử dụng dữ liệu để xâm phạm quyền, lợi ích hợp pháp của người dùng; không bán dữ liệu cá nhân. Việc sử dụng, cung cấp dữ liệu phải có mục đích hợp lệ và căn cứ theo pháp luật.' },
  { title: '4. Người được tiếp cận và thời gian lưu', body: 'Đơn vị sử dụng FieldPulse quản lý dữ liệu của tổ chức; người được phân quyền và nhà cung cấp hạ tầng phục vụ vận hành có thể xử lý dữ liệu trong phạm vi công việc. Đơn vị có trách nhiệm áp dụng biện pháp bảo vệ dữ liệu, thông báo thời hạn lưu phù hợp mục đích và nghĩa vụ pháp luật, xử lý yêu cầu của người dùng và không lưu lâu hơn mức cần thiết.' },
  { title: '5. Quyền của bạn và pháp luật áp dụng', body: 'FieldPulse cam kết tuân thủ pháp luật Việt Nam hiện hành, bao gồm quy định về bảo vệ dữ liệu cá nhân. Bạn có quyền được biết, yêu cầu xem, sửa, xóa, hạn chế xử lý hoặc rút lại sự đồng ý theo quy định pháp luật. Liên hệ quản trị viên/đầu mối bảo vệ dữ liệu của đơn vị để thực hiện quyền, hỏi thời hạn lưu và thông tin bên xử lý dữ liệu. Bạn có thể từ chối và đăng xuất; việc rút quyền trên thiết bị có thể làm chức năng công việc không hoạt động.' },
  { title: '6. Xác nhận sử dụng', body: 'Chỉ bấm Đồng ý khi bạn đã đọc, hiểu phạm vi xử lý trên và đồng ý sử dụng FieldPulse cho công việc. Hệ thống lưu xác nhận theo tài khoản, phiên bản điều khoản và thời gian máy chủ; đăng nhập lại hoặc đổi thiết bị không yêu cầu xác nhận lại bản này. Nếu phạm vi xử lý thay đổi, đơn vị phải thông báo và xin lại sự đồng ý khi pháp luật yêu cầu.' },
];
const digest = createHash('sha256').update(JSON.stringify(TERMS_SECTIONS)).digest('hex');
const receiptWhere = (id: string, organizationId: string) => ({ actorUserId: id, organizationId, action: ACTION, resourceType: 'MobileTerms', resourceId: id });

export async function getTerms(req: AuthorizedRequest, res: Response) {
  const user = req.authUser;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const receipt = await prisma.auditLog.findFirst({ where: receiptWhere(user.id, user.organizationId), orderBy: { timestamp: 'asc' }, select: { timestamp: true } });
    return res.json({ userId: user.id, version: TERMS_VERSION, sections: TERMS_SECTIONS, acceptedAt: receipt?.timestamp?.toISOString() ?? null });
  } catch { return res.status(503).json({ error: 'Chưa thể tải điều khoản. Vui lòng thử lại.' }); }
}

export async function acceptTerms(req: AuthorizedRequest, res: Response) {
  const user = req.authUser;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  if (req.body?.accepted !== true || req.body?.version !== TERMS_VERSION || Object.keys(req.body).some(key => !['accepted', 'version'].includes(key))) {
    return res.status(400).json({ error: 'Cần chủ động đồng ý đúng phiên bản điều khoản.', code: 'TERMS_CONFIRMATION_REQUIRED' });
  }
  try {
    const receipt = await prisma.$transaction(async tx => {
      // Serialize receipts for this account, including concurrent requests from multiple devices.
      const owners = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "User" WHERE "id" = ${user.id} AND "organizationId" = ${user.organizationId} AND "isActive" = true FOR UPDATE`;
      if (!owners.length) throw new Error('ACCOUNT_UNAVAILABLE');
      const where = receiptWhere(user.id, user.organizationId);
      const existing = await tx.auditLog.findFirst({ where, orderBy: { timestamp: 'asc' }, select: { timestamp: true } });
      if (existing) return existing;
      return tx.auditLog.create({ data: { ...where, metadata: JSON.stringify({ version: TERMS_VERSION, sha256: digest, accepted: true }) }, select: { timestamp: true } });
    });
    return res.json({ userId: user.id, version: TERMS_VERSION, acceptedAt: receipt.timestamp.toISOString() });
  } catch { return res.status(503).json({ error: 'Chưa lưu được xác nhận. Vui lòng thử lại.' }); }
}
