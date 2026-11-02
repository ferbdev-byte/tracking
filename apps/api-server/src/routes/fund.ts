import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { requirePayrollOrAccountant, requirePayrollAdmin } from './payroll';
import {
  getFundTransactions,
  createFundTransaction,
  voidFundTransaction,
  getFundProofUrl,
  getFundRecipients,
  getFundCategories,
  createFundCategory,
  updateFundCategory
} from '../controllers/fund';

const proofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// Trả lỗi multer (file quá lớn...) dạng JSON thay vì trang lỗi HTML mặc định
const singleProof = (req: Request, res: Response, next: NextFunction) => {
  proofUpload.single('proof')(req, res, (err: any) => {
    if (err) {
      const message = err.code === 'LIMIT_FILE_SIZE' ? 'Ảnh chứng từ vượt quá 5MB' : 'Không đọc được ảnh chứng từ';
      return res.status(400).json({ error: message });
    }
    next();
  });
};

// Sổ quỹ thu chi: chỉ ACCOUNTANT hoặc SUPER_ADMIN (deny-by-default)
const fundRouter = Router();
fundRouter.use(requirePayrollOrAccountant);

fundRouter.get('/transactions', getFundTransactions);
fundRouter.post('/transactions', singleProof, createFundTransaction);
fundRouter.post('/transactions/:id/void', voidFundTransaction);
fundRouter.get('/transactions/:id/proof-url', getFundProofUrl);
fundRouter.get('/recipients', getFundRecipients);
fundRouter.get('/categories', getFundCategories);

// Quản lý hạng mục: chỉ SUPER_ADMIN
fundRouter.post('/categories', requirePayrollAdmin, createFundCategory);
fundRouter.patch('/categories/:id', requirePayrollAdmin, updateFundCategory);

export default fundRouter;
