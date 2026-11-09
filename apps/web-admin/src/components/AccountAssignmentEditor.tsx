'use client';
import { useState } from 'react';
import type { Department, Team } from '@/lib/organizationApi';
import { FormDrawer } from '@/components/calm/org/FormDrawer';
import { ASSIGNMENT_NETWORK_ERROR, saveAccountAssignment, validateAssignmentTeam } from '@/components/calm/org/accountAssignmentLogic';

/**
 * "Đổi phòng/đội" (OA-089/090, chỉ SUPER_ADMIN mount): drawer "Phòng ban & đội nhóm" — cùng API `PUT …/profile`,
 * cùng payload (`department:null`, không gửi role), cùng thông điệp lỗi cố định. Esc đóng (như <dialog> hôm nay) trừ khi đang lưu.
 */
export default function AccountAssignmentEditor({ account, departments, teams, onSaved }: {
  account: { id: string; fullName?: string; username: string; departmentId?: string | null; teamId?: string | null };
  departments: Department[]; teams: Team[]; onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [departmentId, setDepartmentId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const close = () => { if (busy) return; setOpen(false); };
  async function save() {
    if (busy) return;
    const invalid = validateAssignmentTeam(teamId, departmentId, teams);
    if (invalid) { setError(invalid); return; }
    setBusy(true); setError('');
    try {
      const result = await saveAccountAssignment(account.id, departmentId, teamId);
      if (result === 'stale') return;
      setOpen(false); onSaved();
    } catch { setError(ASSIGNMENT_NETWORK_ERROR); }
    finally { setBusy(false); }
  }
  const teamsOfDept = teams.filter(t => t.departmentId === departmentId);
  return <>
    <button type="button" className="calm-btn calm-btn--sm calm-btn--ghost" style={{ paddingLeft: 0, color: 'var(--calm-navy)' }} aria-label={`Đổi phòng/đội của ${account.fullName || account.username}`} onClick={() => { setDepartmentId(account.departmentId || ''); setTeamId(account.teamId || ''); setError(''); setOpen(true); }}>Đổi phòng/đội</button>
    <FormDrawer
      open={open}
      onClose={close}
      closeOnEscape={!busy}
      closeDisabled={busy}
      title="Phòng ban & đội nhóm"
      footer={<>
        <span style={{ flex: 1 }} />
        <button type="button" className="calm-btn" disabled={busy} onClick={close}>Hủy</button>
        <button type="button" className="calm-btn calm-btn--primary" disabled={busy} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu phòng/đội'}</button>
      </>}
    >
      <p className="calm-org-note" style={{ margin: 0 }}>{account.fullName || account.username}. Thao tác này không đổi role hoặc người phụ trách.</p>
      <label className="calm-org-field"><span className="calm-org-label">Phòng ban</span><select className="calm-org-input" disabled={busy} value={departmentId} onChange={e => { setDepartmentId(e.target.value); setTeamId(''); }}><option value="">Chưa gán phòng</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <label className="calm-org-field"><span className="calm-org-label">Đội nhóm</span><select className="calm-org-input" disabled={busy || !departmentId} value={teamId} onChange={e => setTeamId(e.target.value)}><option value="">Chưa gán đội</option>{teamsOfDept.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <div className="calm-org-alert calm-org-alert--warn" role="status">Chuyển phòng có thể thay đổi người quản lý được phép xem nhân viên này. Kiểm tra phòng và đội trước khi lưu.</div>
      {error && <p role="alert" className="calm-org-err" style={{ margin: 0 }}>{error}</p>}
    </FormDrawer>
  </>;
}
