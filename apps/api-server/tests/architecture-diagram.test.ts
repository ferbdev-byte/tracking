import fs from 'fs';
import { getArchitectureDiagram, ARCHITECTURE_HTML_PATH } from '../src/controllers/architecture';

const mockRes = () => {
  const res: any = { headersSent: false };
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  res.sendFile = jest.fn();
  return res;
};

describe('GET /admin/system/architecture', () => {
  it.each(['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'EMPLOYEE'])('rejects role %s', (role) => {
    const res = mockRes();
    getArchitectureDiagram({ authUser: { role } } as any, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.sendFile).not.toHaveBeenCalled();
  });

  it('serves the diagram to IT', () => {
    const res = mockRes();
    getArchitectureDiagram({ authUser: { role: 'IT' } } as any, res);
    expect(res.sendFile).toHaveBeenCalledWith(ARCHITECTURE_HTML_PATH, expect.any(Function));
    expect(fs.existsSync(ARCHITECTURE_HTML_PATH)).toBe(true);
  });
});
