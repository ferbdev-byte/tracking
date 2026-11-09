import { Response } from 'express';
import path from 'path';
import { AuthorizedRequest } from '../middleware/authorization';

// Same relative path from src/controllers and dist/controllers.
export const ARCHITECTURE_HTML_PATH = path.join(__dirname, '../../assets/architecture.html');

/**
 * GET /api/v1/admin/system/architecture
 * Archify architecture diagram (standalone HTML). Restricted exclusively to IT role.
 */
export const getArchitectureDiagram = (req: AuthorizedRequest, res: Response) => {
  if (req.authUser?.role !== 'IT') {
    return res.status(403).json({ error: 'Chỉ tài khoản vai trò IT mới có quyền xem sơ đồ kiến trúc' });
  }
  res.sendFile(ARCHITECTURE_HTML_PATH, (err) => {
    if (err && !res.headersSent) {
      console.error('Architecture diagram error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });
};
