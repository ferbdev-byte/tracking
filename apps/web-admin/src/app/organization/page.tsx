'use client';
import OrganizationGuide from '@/components/organization/OrganizationGuide';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import {
  Building2,
  FolderTree,
  Users,
  ShieldCheck,
  Plus,
  Edit2,
  Trash2,
  X,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Layers,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';

const Organization3DGraph = dynamic(
  () => import('../../components/organization/Organization3DGraph'),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[520px] rounded-2xl bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] animate-pulse flex items-center justify-center text-xs text-[var(--fp-text-muted)]">
        Đang dựng sơ đồ không gian 3D...
      </div>
    ),
  }
);
import {
  Organization,
  Department,
  Team,
  ManagerAssignment,
  AccountOption,
  OrganizationApiError,
  getOrganization,
  updateOrganization,
  getDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  getTeams,
  createTeam,
  updateTeam,
  deleteTeam,
  getManagerAssignments,
  createManagerAssignment,
  deleteManagerAssignment,
  getCandidateUsers,
} from '../../lib/organizationApi';

export default function OrganizationPage() {
  // Main Data States
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [managerAssignments, setManagerAssignments] = useState<ManagerAssignment[]>([]);
  const [candidateUsers, setCandidateUsers] = useState<AccountOption[]>([]);

  // Page States
  const [loading, setLoading] = useState(true);
  const motionScope = useRef<HTMLDivElement>(null);
  useSurfaceMotion(motionScope, !loading, 'organization');
  const [pageError, setPageError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [unitSearch, setUnitSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'structure' | 'managers'>('structure');
  const [structureViewMode, setStructureViewMode] = useState<'tree' | '3d'>('tree');

  const [expandedDepts, setExpandedDepts] = useState<Record<string, boolean>>({});
  const toggleDept = (deptId: string) => {
    setExpandedDepts(prev => ({
      ...prev,
      [deptId]: prev[deptId] === false ? true : false
    }));
  };

  // Feedback Notification (Toast / Banner)
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);

  const showNotification = (type: 'success' | 'error', title: string, message: string) => {
    setNotification({ type, title, message });
    setTimeout(() => {
      setNotification((curr) => (curr?.message === message ? null : curr));
    }, 6000);
  };

  // ===================== MODAL STATES =====================
  // 1. Edit Organization Name Modal
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [orgNameInput, setOrgNameInput] = useState('');
  const [orgSaving, setOrgSaving] = useState(false);
  const [orgError, setOrgError] = useState('');

  // 2. Department Modal (Create / Edit)
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptNameInput, setDeptNameInput] = useState('');
  const [deptSaving, setDeptSaving] = useState(false);
  const [deptError, setDeptError] = useState('');

  // 3. Team Modal (Create / Edit)
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [teamDeptId, setTeamDeptId] = useState('');
  const [teamNameInput, setTeamNameInput] = useState('');
  const [teamSaving, setTeamSaving] = useState(false);
  const [teamError, setTeamError] = useState('');

  // 4. Manager Assignment Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [scopeType, setScopeType] = useState<'department' | 'team'>('department');
  const [assignDeptId, setAssignDeptId] = useState('');
  const [assignTeamId, setAssignTeamId] = useState('');
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignError, setAssignError] = useState('');

  // 5. Delete Confirmation Modal
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: 'department' | 'team' | 'manager';
    id: string;
    name: string;
    description?: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // ===================== DATA FETCHING =====================
  const loadAllData = useCallback(async () => {
    setLoading(true);
    setPageError(null);
    setIsForbidden(false);

    try {
      const [orgRes, deptsRes, teamsRes, managersRes, usersRes] = await Promise.allSettled([
        getOrganization(),
        getDepartments(),
        getTeams(),
        getManagerAssignments(),
        getCandidateUsers(),
      ]);

      // Check if permission forbidden
      const forbiddenResult = [orgRes, deptsRes, teamsRes, managersRes].find(
        (r) => r.status === 'rejected' && (r.reason as OrganizationApiError)?.status === 403
      );

      if (forbiddenResult) {
        setIsForbidden(true);
        setPageError('Bạn không có quyền quản lý cơ cấu tổ chức (Yêu cầu quyền system.manage).');
        setLoading(false);
        return;
      }

      if (orgRes.status === 'fulfilled') {
        setOrganization(orgRes.value);
        setOrgNameInput(orgRes.value.name);
      } else {
        throw orgRes.reason;
      }

      if (deptsRes.status === 'fulfilled') setDepartments(deptsRes.value);
      if (teamsRes.status === 'fulfilled') setTeams(teamsRes.value);
      if (managersRes.status === 'fulfilled') setManagerAssignments(managersRes.value);
      if (usersRes.status === 'fulfilled') setCandidateUsers(usersRes.value);
    } catch (err: any) {
      setPageError(err.message || 'Không thể tải dữ liệu tổ chức.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // ===================== ORGANIZATION HANDLERS =====================
  const handleUpdateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrgError('');
    const trimmed = orgNameInput.trim();
    if (!trimmed) {
      setOrgError('Tên tổ chức không được để trống.');
      return;
    }

    try {
      setOrgSaving(true);
      const updated = await updateOrganization(trimmed);
      setOrganization(updated);
      setOrgModalOpen(false);
      showNotification('success', 'Thành công', 'Đã cập nhật tên tổ chức thành công.');
    } catch (err: any) {
      setOrgError(err.message || 'Lỗi khi cập nhật tổ chức.');
    } finally {
      setOrgSaving(false);
    }
  };

  // ===================== DEPARTMENT HANDLERS =====================
  const openCreateDeptModal = () => {
    setEditingDept(null);
    setDeptNameInput('');
    setDeptError('');
    setDeptModalOpen(true);
  };

  const openEditDeptModal = (dept: Department) => {
    setEditingDept(dept);
    setDeptNameInput(dept.name);
    setDeptError('');
    setDeptModalOpen(true);
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeptError('');
    const trimmed = deptNameInput.trim();
    if (!trimmed) {
      setDeptError('Vui lòng nhập tên phòng ban.');
      return;
    }

    try {
      setDeptSaving(true);
      if (editingDept) {
        const updated = await updateDepartment(editingDept.id, trimmed);
        setDepartments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
        showNotification('success', 'Thành công', `Đã cập nhật phòng ban "${updated.name}".`);
      } else {
        const created = await createDepartment(trimmed);
        setDepartments((prev) => [created, ...prev]);
        showNotification('success', 'Thành công', `Đã tạo phòng ban "${created.name}".`);
      }
      setDeptModalOpen(false);
    } catch (err: any) {
      setDeptError(err.message || 'Lỗi lưu phòng ban.');
    } finally {
      setDeptSaving(false);
    }
  };

  // ===================== TEAM HANDLERS =====================
  const openCreateTeamModal = (defaultDeptId?: string) => {
    setEditingTeam(null);
    setTeamDeptId(defaultDeptId || (departments.length > 0 ? departments[0].id : ''));
    setTeamNameInput('');
    setTeamError('');
    setTeamModalOpen(true);
  };

  const openEditTeamModal = (team: Team) => {
    setEditingTeam(team);
    setTeamDeptId(team.departmentId);
    setTeamNameInput(team.name);
    setTeamError('');
    setTeamModalOpen(true);
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamError('');
    const trimmed = teamNameInput.trim();
    if (!trimmed) {
      setTeamError('Vui lòng nhập tên đội ngũ.');
      return;
    }
    if (!editingTeam && !teamDeptId) {
      setTeamError('Vui lòng chọn phòng ban trực thuộc.');
      return;
    }

    try {
      setTeamSaving(true);
      if (editingTeam) {
        const updated = await updateTeam(editingTeam.id, trimmed);
        setTeams((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        showNotification('success', 'Thành công', `Đã cập nhật đội ngũ "${updated.name}".`);
      } else {
        const created = await createTeam(trimmed, teamDeptId);
        setTeams((prev) => [created, ...prev]);
        showNotification('success', 'Thành công', `Đã tạo đội ngũ "${created.name}".`);
      }
      setTeamModalOpen(false);
    } catch (err: any) {
      setTeamError(err.message || 'Lỗi lưu đội ngũ.');
    } finally {
      setTeamSaving(false);
    }
  };

  // ===================== MANAGER ASSIGNMENT HANDLERS =====================
  const openAssignManagerModal = () => {
    setSelectedUserId(candidateUsers.length > 0 ? candidateUsers[0].id : '');
    setScopeType('department');
    setAssignDeptId(departments.length > 0 ? departments[0].id : '');
    const firstDeptTeams = teams.filter((t) => t.departmentId === (departments[0]?.id || ''));
    setAssignTeamId(firstDeptTeams.length > 0 ? firstDeptTeams[0].id : '');
    setAssignError('');
    setAssignModalOpen(true);
  };

  const handleAssignManager = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssignError('');

    if (!selectedUserId) {
      setAssignError('Vui lòng chọn nhân sự để phân công.');
      return;
    }

    if (scopeType === 'department') {
      if (!assignDeptId) {
        setAssignError('Vui lòng chọn phòng ban.');
        return;
      }
    } else {
      if (!assignTeamId) {
        setAssignError('Vui lòng chọn đội ngũ.');
        return;
      }
    }

    try {
      setAssignSaving(true);
      await createManagerAssignment({
        managerId: selectedUserId,
        scopeType,
        departmentId: scopeType === 'department' ? assignDeptId : undefined,
        teamId: scopeType === 'team' ? assignTeamId : undefined,
      });

      // Reload assignments to get populated relations
      const freshAssignments = await getManagerAssignments();
      setManagerAssignments(freshAssignments);
      setAssignModalOpen(false);
      showNotification('success', 'Thành công', 'Đã phân công phạm vi quản lý thành công.');
    } catch (err: any) {
      setAssignError(err.message || 'Lỗi khi phân công quản lý.');
    } finally {
      setAssignSaving(false);
    }
  };

  // ===================== DELETE CONFIRMATION HANDLER =====================
  const handleExecuteDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);

    try {
      if (deleteConfirm.type === 'department') {
        await deleteDepartment(deleteConfirm.id);
        setDepartments((prev) => prev.filter((d) => d.id !== deleteConfirm.id));
        // Also remove teams belonging to this dept from state if any (though backend 409 prevents if not empty)
        setTeams((prev) => prev.filter((t) => t.departmentId !== deleteConfirm.id));
        showNotification('success', 'Đã xóa', `Đã xóa phòng ban "${deleteConfirm.name}".`);
      } else if (deleteConfirm.type === 'team') {
        await deleteTeam(deleteConfirm.id);
        setTeams((prev) => prev.filter((t) => t.id !== deleteConfirm.id));
        showNotification('success', 'Đã xóa', `Đã xóa đội ngũ "${deleteConfirm.name}".`);
      } else if (deleteConfirm.type === 'manager') {
        await deleteManagerAssignment(deleteConfirm.id);
        setManagerAssignments((prev) => prev.filter((m) => m.id !== deleteConfirm.id));
        showNotification('success', 'Đã thu hồi', `Đã hủy phân công quản lý của "${deleteConfirm.name}".`);
      }
      setDeleteConfirm(null);
    } catch (err: any) {
      // 409 Conflict Dependency Error or 403 Forbidden
      const errMsg = err.message || 'Không thể thực hiện xóa.';
      showNotification('error', 'Thao tác không thành công', errMsg);
      // Close confirmation dialog so user can review the dependency error
      setDeleteConfirm(null);
    } finally {
      setDeleting(false);
    }
  };

  // Helper: Teams of a Department
  const getTeamsForDepartment = (deptId: string) => {
    return teams.filter((t) => t.departmentId === deptId);
  };

  // Helper: Users of a Department
  const getUsersForDepartment = (deptId: string) => {
    return candidateUsers.filter((u) => u.departmentId === deptId);
  };

  // Helper: Users of a Team
  const getUsersForTeam = (teamId: string) => {
    return candidateUsers.filter((u) => u.teamId === teamId);
  };

  // Filtered teams for manager assignment modal (when choosing Department first, then Team)
  const availableTeamsForAssign = assignDeptId
    ? teams.filter((t) => t.departmentId === assignDeptId)
    : teams;

  const visibleDepartments = departments.filter(dept => { const q = unitSearch.trim().toLocaleLowerCase('vi'); return !q || dept.name.toLocaleLowerCase('vi').includes(q) || getTeamsForDepartment(dept.id).some(t => t.name.toLocaleLowerCase('vi').includes(q)) || getUsersForDepartment(dept.id).some(u => `${u.fullName || ''} ${u.username}`.toLocaleLowerCase('vi').includes(q)); });

  return (
    <div ref={motionScope} data-fp-motion-scope className="flex flex-col h-full overflow-hidden relative bg-[var(--fp-bg-base)] text-[var(--fp-text-primary)]">
      {/* ── Background Glow ── */}
      <div className="absolute top-[-100px] left-[-100px] w-[400px] h-[400px] rounded-full bg-[var(--fp-accent)]/10 blur-[150px] pointer-events-none z-0" />

      {/* Top Notification Toast / Banner */}
      {notification && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[5000] w-full max-w-md">
          <div
            className={`p-3 rounded-xl shadow-lg border flex items-start justify-between gap-3 transition-all animate-in fade-in slide-in-from-top-2 backdrop-blur-md ${
              notification.type === 'success'
                ? 'bg-[var(--fp-live-bg)]/90 border-[var(--fp-live-bg)] text-[var(--fp-live)]'
                : 'bg-[var(--fp-offline-bg)]/90 border-[var(--fp-offline-bg)] text-[var(--fp-offline)]'
            }`}
          >
            <div className="flex items-start gap-3">
              {notification.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-[var(--fp-live)] mt-0.5 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-[var(--fp-offline)] mt-0.5 flex-shrink-0" />
              )}
              <div>
                <p className="font-bold text-[14px]">{notification.title}</p>
                <p className="text-[13px] mt-0.5 opacity-90 leading-relaxed">{notification.message}</p>
              </div>
            </div>
            <button
              onClick={() => setNotification(null)}
              className="text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] p-1 rounded-md transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Header Section */}
      <header className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 bg-[var(--fp-bg-panel)]/80 backdrop-blur-md border-b border-[var(--fp-border)] relative z-10">
        <div>
          <h1 className="text-base font-black tracking-tight text-[var(--fp-text-primary)]">Phòng ban &amp; Đội nhóm</h1>
          <p className="text-[10px] font-bold uppercase tracking-widest mt-0.5 text-[var(--fp-text-muted)]">Nhân sự · Người phụ trách · Phạm vi quản lý</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OrganizationGuide section={activeTab} />
          <button
            onClick={loadAllData}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1.5 uppercase tracking-wider bg-[var(--fp-bg-elevated)] hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-secondary)] border border-[var(--fp-border)] shadow-sm"
            title="Làm mới dữ liệu"
          >
            <RefreshCw size={14} className={loading ? 'animate-fp-spin-slow' : ''} style={{ color: loading ? 'var(--fp-accent)' : undefined }} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-5 flex flex-col gap-4 relative z-10">

        {/* 403 Forbidden Screen */}
        {isForbidden && (
          <div className="bg-[var(--fp-bg-panel)] border border-[var(--fp-stale-bg,rgba(245,158,11,0.2))] rounded-2xl p-8 text-center shadow-sm max-w-xl mx-auto my-12">
            <div className="w-14 h-14 bg-[var(--fp-stale-bg,rgba(245,158,11,0.1))] text-[var(--fp-stale,#f59e0b)] rounded-2xl flex items-center justify-center mx-auto mb-4">
              <ShieldAlert size={28} />
            </div>
            <h2 className="text-lg font-bold text-[var(--fp-text-primary)] mb-1">Không Có Quyền Truy Cập (403)</h2>
            <p className="text-sm text-[var(--fp-text-muted)] mb-6 leading-relaxed">
              Tài khoản của bạn không có quyền <code className="bg-[var(--fp-bg-elevated)] px-2 py-0.5 rounded font-mono text-sm text-[var(--fp-text-primary)]">system.manage</code>.
              Chỉ Quản trị viên cấp cao có quyền thiết lập cấu trúc tổ chức.
            </p>
            <button
              onClick={loadAllData}
              className="px-5 py-2.5 bg-[var(--fp-bg-elevated)] hover:bg-[rgba(255,255,255,0.1)] text-white rounded-xl text-sm font-bold transition-all shadow-sm"
            >
              Kiểm tra lại quyền
            </button>
          </div>
        )}

        {/* Generic Error Screen */}
        {!isForbidden && pageError && (
          <div className="bg-[var(--fp-bg-panel)] border border-[var(--fp-offline-bg,rgba(239,68,68,0.2))] rounded-2xl p-8 text-center shadow-sm max-w-xl mx-auto my-12">
            <div className="w-14 h-14 bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] text-[var(--fp-offline,#ef4444)] rounded-2xl flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={28} />
            </div>
            <h2 className="text-lg font-bold text-[var(--fp-text-primary)] mb-1">Lỗi Tải Dữ Liệu</h2>
            <p className="text-sm text-[var(--fp-text-muted)] mb-6">{pageError}</p>
            <button
              onClick={loadAllData}
              className="px-5 py-2.5 bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] text-white rounded-xl text-sm font-bold transition-all shadow-sm"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Main Content when normal */}
        {!isForbidden && !pageError && (
          <div className="flex flex-col gap-4 h-full">
            {/* Organization Overview Card */}
            <div data-fp-motion="panel" className="bg-[var(--fp-bg-panel)]/80 backdrop-blur-md rounded-2xl shadow-[var(--fp-shadow-float)] border border-[var(--fp-border)] p-6 shrink-0 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-[var(--fp-accent)]/5 rounded-full blur-[40px] pointer-events-none" />
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] text-[var(--fp-accent)] flex items-center justify-center flex-shrink-0 shadow-sm">
                    <Building2 size={26} strokeWidth={2} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-[var(--fp-text-muted)] uppercase tracking-widest">
                        Tổ chức gốc
                      </span>
                    </div>
                    <h2 className="text-xl font-black text-[var(--fp-text-primary)] mt-0.5 tracking-tight">
                      {organization?.name || 'Đang tải...'}
                    </h2>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      setOrgNameInput(organization?.name || '');
                      setOrgError('');
                      setOrgModalOpen(true);
                    }}
                    className="px-4 py-2 bg-[var(--fp-bg-elevated)] hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-primary)] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm border border-[var(--fp-border)] uppercase tracking-wider"
                  >
                    <Edit2 size={14} strokeWidth={2.5} />
                    <span>Sửa tên</span>
                  </button>
                </div>
              </div>

              {/* Stats Bar */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-5 border-t border-[var(--fp-border)] relative z-10">
                <div className="bg-[var(--fp-bg-base)]/50 p-4 rounded-xl border border-[var(--fp-border)] flex flex-col justify-between hover:bg-[var(--fp-bg-hover)] transition-colors">
                  <p className="text-[10px] font-bold text-[var(--fp-text-muted)] uppercase tracking-widest mb-1">Phòng ban</p>
                  <p className="text-2xl font-black text-[var(--fp-text-primary)]">{departments.length}</p>
                </div>
                <div className="bg-[var(--fp-bg-base)]/50 p-4 rounded-xl border border-[var(--fp-border)] flex flex-col justify-between hover:bg-[var(--fp-bg-hover)] transition-colors">
                  <p className="text-[10px] font-bold text-[var(--fp-text-muted)] uppercase tracking-widest mb-1">Đội ngũ</p>
                  <p className="text-2xl font-black text-[var(--fp-text-primary)]">{teams.length}</p>
                </div>
                <div className="bg-[var(--fp-bg-base)]/50 p-4 rounded-xl border border-[var(--fp-border)] flex flex-col justify-between hover:bg-[var(--fp-bg-hover)] transition-colors">
                  <p className="text-[10px] font-bold text-[var(--fp-text-muted)] uppercase tracking-widest mb-1">Phân công</p>
                  <p className="text-2xl font-black text-[var(--fp-accent)]">{managerAssignments.length}</p>
                </div>
                <div className="bg-[var(--fp-bg-base)]/50 p-4 rounded-xl border border-[var(--fp-border)] flex flex-col justify-between hover:bg-[var(--fp-bg-hover)] transition-colors">
                  <p className="text-[10px] font-bold text-[var(--fp-text-muted)] uppercase tracking-widest mb-1">Cập nhật</p>
                  <p className="text-sm font-bold text-[var(--fp-text-secondary)] truncate mt-1">
                    {organization?.updatedAt
                      ? new Date(organization.updatedAt).toLocaleDateString('vi-VN')
                      : '—'}
                  </p>
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-[var(--fp-border)] gap-6 shrink-0 mt-4 px-2">
              <button
                onClick={() => setActiveTab('structure')}
                className={`pb-2 text-xs uppercase tracking-wider font-bold transition-all relative flex items-center gap-1.5 ${
                  activeTab === 'structure'
                    ? 'text-[var(--fp-accent)]'
                    : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
                }`}
              >
                <FolderTree size={14} />
                <span>Cấu trúc ({departments.length})</span>
                {activeTab === 'structure' && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--fp-accent)]" />
                )}
              </button>

              <button
                onClick={() => setActiveTab('managers')}
                className={`pb-2 text-xs uppercase tracking-wider font-bold transition-all relative flex items-center gap-1.5 ${
                  activeTab === 'managers'
                    ? 'text-[var(--fp-accent)]'
                    : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
                }`}
              >
                <ShieldCheck size={14} />
                <span>Người phụ trách ({managerAssignments.length})</span>
                {activeTab === 'managers' && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--fp-accent)]" />
                )}
              </button>
            </div>

            <p className="text-sm p-3 rounded-xl border border-[var(--fp-border)] text-[var(--fp-text-secondary)]">Người phụ trách chỉ được gán phạm vi phòng ban/đội nhóm. Cấp role hệ thống là thao tác riêng tại Tài khoản, dành cho SUPER_ADMIN.</p>
            {/* TAB 1: STRUCTURE HIERARCHY */}
            {activeTab === 'structure' && (
              <div className="flex-1 flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                  <div className="relative w-full max-w-sm">
                    <input aria-label="Tìm phòng ban, đội nhóm hoặc nhân sự" placeholder="Tìm phòng ban, đội nhóm, nhân sự…" value={unitSearch} onChange={e => setUnitSearch(e.target.value)} className="w-full rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] p-3 text-sm" />
                  </div>

                  <div className="flex items-center gap-2.5 self-start sm:self-auto">
                    {/* 3D vs Tree Toggle */}
                    <div className="flex bg-[var(--fp-bg-elevated)] p-0.5 rounded-xl border border-[var(--fp-border)] gap-0.5">
                      <button
                        type="button"
                        onClick={() => setStructureViewMode('tree')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                          structureViewMode === 'tree'
                            ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                            : 'text-[var(--fp-text-muted)] hover:text-white'
                        }`}
                      >
                        <FolderTree size={13} />
                        <span>Cấu trúc</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStructureViewMode('3d')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                          structureViewMode === '3d'
                            ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                            : 'text-[var(--fp-text-muted)] hover:text-white'
                        }`}
                      >
                        <Layers size={13} />
                        <span>Sơ đồ 3D</span>
                      </button>
                    </div>

                    <button
                      onClick={openCreateDeptModal}
                      className="bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] text-white px-3 py-1.5 rounded text-[11px] font-bold uppercase tracking-wider shadow-sm transition-all flex items-center gap-1.5"
                    >
                      <Plus size={14} strokeWidth={2.5} />
                      <span>Thêm Phòng Ban</span>
                    </button>
                  </div>
                </div>

                {structureViewMode === '3d' ? (
                  <Organization3DGraph
                    organizationName={organization?.name}
                    departments={departments}
                    teams={teams}
                    onSelectDepartment={openEditDeptModal}
                    onSelectTeam={openEditTeamModal}
                    onCreateDepartment={openCreateDeptModal}
                  />
                ) : departments.length === 0 ? (
                  <div className="bg-[var(--fp-bg-panel)] rounded-2xl border border-dashed border-[var(--fp-border-strong)] p-12 text-center">
                    <div className="w-16 h-16 bg-[var(--fp-accent-subtle)] text-[var(--fp-accent)] rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <FolderTree size={32} />
                    </div>
                    <h4 className="text-base font-bold text-[var(--fp-text-primary)] mb-1">Chưa có phòng ban nào</h4>
                    <p className="text-sm text-[var(--fp-text-muted)] max-w-md mx-auto mb-5">
                      Bắt đầu bằng cách tạo các phòng ban để phân loại nhân sự và đội ngũ trong tổ chức của bạn.
                    </p>
                    <button
                      onClick={openCreateDeptModal}
                      className="px-5 py-2.5 bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] text-white rounded-xl font-bold text-sm transition-all shadow-sm"
                    >
                      Tạo Phòng Ban Đầu Tiên
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {visibleDepartments.length === 0 && <p className="p-6 text-sm text-[var(--fp-text-muted)]">Không tìm thấy đơn vị phù hợp. <button type="button" onClick={() => setUnitSearch('')} className="text-orange-400 underline">Xóa tìm kiếm</button></p>}
                    {visibleDepartments.map((dept) => {
                      const deptTeams = getTeamsForDepartment(dept.id);
                      const deptUsers = getUsersForDepartment(dept.id);
                      return (
                        <div
                          key={dept.id}
                          className="bg-[var(--fp-bg-panel)] rounded-2xl shadow-sm border border-[var(--fp-border)] overflow-hidden transition-all hover:border-[var(--fp-border-strong)]"
                        >
                          {/* Department Bar */}
                          <div 
                            className="p-4 md:p-5 bg-gradient-to-r from-[var(--fp-bg-elevated)] to-[var(--fp-bg-panel)] flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--fp-border)] cursor-pointer select-none"
                            onClick={() => toggleDept(dept.id)}
                          >
                            <div className="flex items-center gap-3">
                              <div className={`text-[var(--fp-text-muted)] transition-transform duration-200 flex-shrink-0 ${(unitSearch.trim().length > 0 || expandedDepts[dept.id] !== false) ? 'rotate-90' : ''}`}>
                                <ChevronRight size={20} />
                              </div>
                              <div className="w-10 h-10 rounded-xl bg-[var(--fp-accent)] text-white flex items-center justify-center font-black text-sm shadow-sm flex-shrink-0">
                                {dept.name.substring(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <h4 className="text-base font-bold text-[var(--fp-text-primary)]">{dept.name}</h4>
                                  <span className="text-sm font-bold px-2.5 py-1 rounded-full bg-[var(--fp-bg-elevated)] text-[var(--fp-text-secondary)]">
                                    {deptTeams.length} Đội ngũ • {deptUsers.length} Nhân sự
                                  </span>
                                </div>
                                <p className="text-sm text-[var(--fp-text-muted)] font-mono mt-0.5">
                                  Mở phòng để xem đội và nhân sự
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 self-end md:self-auto">
                              <button
                                onClick={(e) => { e.stopPropagation(); openCreateTeamModal(dept.id); }}
                                className="px-3 py-2 bg-[var(--fp-accent-subtle)] hover:bg-[var(--fp-accent-subtle)] text-[var(--fp-accent-hover)] rounded-lg text-sm font-bold transition-colors flex items-center gap-1.5"
                                title="Thêm đội ngũ vào phòng ban này"
                                aria-label="Thêm đội ngũ vào phòng ban này"
                              >
                                <Plus size={16} strokeWidth={2.5} />
                                <span>Thêm Team</span>
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); openEditDeptModal(dept); }}
                                className="p-2 text-[var(--fp-text-muted)] hover:text-[var(--fp-accent)] hover:bg-[var(--fp-accent-subtle)] rounded-lg transition-colors"
                                title="Sửa tên phòng ban"
                                aria-label="Sửa tên phòng ban"
                              >
                                <Edit2 size={16} />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteConfirm({
                                    type: 'department',
                                    id: dept.id,
                                    name: dept.name,
                                    description:
                                      'Lưu ý: Không thể xóa phòng ban nếu còn đội ngũ, nhân sự hoặc người quản lý được gán.',
                                  });
                                }}
                                className="p-2 text-[var(--fp-text-muted)] hover:text-[var(--fp-offline,#ef4444)] hover:bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] rounded-lg transition-colors"
                                title="Xóa phòng ban"
                                aria-label="Xóa phòng ban"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>

                          {/* Teams within Department */}
                          {(unitSearch.trim().length > 0 || expandedDepts[dept.id] !== false) && (
                            <div className="p-4 md:p-5 bg-[var(--fp-bg-panel)]">
                            <div className="mb-4 text-sm space-y-2"><p className="text-orange-400">Phụ trách phòng: {managerAssignments.filter(a => a.departmentId === dept.id && !a.teamId).map(a => a.user.fullName || a.user.username).join(', ') || 'Chưa phân công'}</p><details><summary className="cursor-pointer">Xem {deptUsers.length} nhân sự trong phòng</summary><ul className="mt-2 grid sm:grid-cols-2 gap-2">{deptUsers.map(u => <li key={u.id} className="p-2 rounded bg-white/5">{u.fullName || u.username}<span className="block text-xs text-[var(--fp-text-muted)]">{u.teamId ? teams.find(t => t.id === u.teamId)?.name || 'Đội chưa xác định' : 'Chưa vào đội nhóm'}</span></li>)}</ul></details></div>
                            {deptTeams.length === 0 ? (
                              <div className="text-center py-6 px-4 bg-[var(--fp-bg-elevated)] rounded-xl border border-dashed border-[var(--fp-border)]">
                                <p className="text-sm text-[var(--fp-text-muted)] font-medium">
                                  Phòng ban này chưa có đội ngũ (Team) nào.
                                </p>
                                <button
                                  onClick={() => openCreateTeamModal(dept.id)}
                                  className="mt-2 text-sm font-bold text-[var(--fp-accent)] hover:text-[var(--fp-accent-hover)] underline"
                                >
                                  + Thêm đội ngũ đầu tiên
                                </button>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {deptTeams.map((team) => {
                                  const teamUsers = getUsersForTeam(team.id);
                                  return (
                                    <div
                                      key={team.id}
                                      className="p-3.5 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-card)] hover:bg-[var(--fp-bg-card)] flex items-center justify-between gap-3 group transition-all"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-7 h-7 rounded-lg bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] flex items-center justify-center text-[var(--fp-text-muted)] flex-shrink-0">
                                          <Layers size={14} />
                                        </div>
                                        <div className="min-w-0">
                                          <p className="text-base font-bold text-[var(--fp-text-primary)] truncate">
                                            {team.name}
                                          </p><p className="text-xs text-orange-400">Phụ trách: {managerAssignments.filter(a => a.teamId === team.id).map(a => a.user.fullName || a.user.username).join(', ') || 'Chưa phân công'}</p>
                                          <p className="text-sm text-[var(--fp-text-muted)] font-mono mt-0.5 truncate">
                                            {teamUsers.length} nhân sự
                                          </p>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity flex-shrink-0">
                                        <button
                                          onClick={(e) => { e.stopPropagation(); openEditTeamModal(team); }}
                                        className="p-1.5 text-[var(--fp-text-muted)] hover:text-[var(--fp-accent)] hover:bg-[var(--fp-bg-panel)] rounded-md transition-colors"
                                        title="Sửa tên đội ngũ"
                                        aria-label="Sửa tên đội ngũ"
                                      >
                                        <Edit2 size={14} />
                                      </button>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeleteConfirm({
                                            type: 'team',
                                            id: team.id,
                                            name: team.name,
                                            description:
                                              'Lưu ý: Không thể xóa đội ngũ nếu còn nhân sự hoặc người quản lý được gán.',
                                          });
                                        }}
                                        className="p-1.5 text-[var(--fp-text-muted)] hover:text-[var(--fp-offline,#ef4444)] hover:bg-[var(--fp-bg-panel)] rounded-md transition-colors"
                                        title="Xóa đội ngũ"
                                        aria-label="Xóa đội ngũ"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}


            {/* TAB 2: MANAGER ASSIGNMENTS */}
            {activeTab === 'managers' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">
                      Người phụ trách & Phạm vi
                    </h3>
                    <p className="text-sm text-[var(--fp-text-muted)] mt-1">
                      Chọn người phụ trách một phòng ban hoặc một đội nhóm. Mỗi phân công chỉ áp dụng cho một phạm vi.
                    </p>
                  </div>

                  <button
                    onClick={openAssignManagerModal}
                    className="bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] text-white px-4 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all flex items-center gap-2 self-start sm:self-auto"
                  >
                    <Plus size={18} strokeWidth={2.5} />
                    <span>Gán người phụ trách</span>
                  </button>
                </div>

                {managerAssignments.length === 0 ? (
                  <div className="bg-[var(--fp-bg-panel)] rounded-2xl border border-dashed border-[var(--fp-border-strong)] p-12 text-center">
                    <div className="w-16 h-16 bg-[var(--fp-accent-subtle)] text-[var(--fp-accent)] rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <ShieldCheck size={32} />
                    </div>
                    <h4 className="text-base font-bold text-[var(--fp-text-primary)] mb-1">
                      Chưa có phân công quản lý nào
                    </h4>
                    <p className="text-sm text-[var(--fp-text-muted)] max-w-md mx-auto mb-5">
                      Chỉ định các Quản lý phụ trách từng Phòng ban hoặc Đội ngũ để họ có thẩm quyền xem dữ liệu GPS, báo cáo và phê duyệt của nhân viên trực thuộc.
                    </p>
                    <button
                      onClick={openAssignManagerModal}
                      className="px-5 py-2.5 bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] text-white rounded-xl font-bold text-sm transition-all shadow-sm"
                    >
                      Tạo Phân Công Đầu Tiên
                    </button>
                  </div>
                ) : (
                  <div className="bg-[var(--fp-bg-panel)] rounded-2xl shadow-sm border border-[var(--fp-border)] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[var(--fp-bg-card)]/70 text-[var(--fp-text-secondary)] text-sm tracking-wide font-bold border-b border-[var(--fp-border)]">
                            <th className="px-6 py-4 whitespace-nowrap">Người phụ trách</th>
                            <th className="px-6 py-4 whitespace-nowrap">Loại Phạm Vi (Scope)</th>
                            <th className="px-6 py-4 whitespace-nowrap">Phạm vi được phân công</th>
                            <th className="px-6 py-4 whitespace-nowrap">Ngày thiết lập</th>
                            <th className="px-6 py-4 text-right whitespace-nowrap">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {managerAssignments.map((assignment) => {
                            const isDeptScope = !!assignment.departmentId;
                            const scopeLabel = isDeptScope ? 'Phòng ban' : 'Đội ngũ (Team)';
                            const targetName = isDeptScope
                              ? assignment.department?.name || assignment.departmentId
                              : assignment.team?.name || assignment.teamId;

                            return (
                              <tr
                                key={assignment.id}
                                className="hover:bg-[var(--fp-bg-card)]/80 transition-colors group"
                              >
                                <td className="px-6 py-5">
                                  <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-full bg-[var(--fp-accent-subtle)] text-[var(--fp-accent-hover)] flex items-center justify-center font-bold text-sm uppercase shadow-sm">
                                      {assignment.user?.fullName
                                        ? assignment.user.fullName.substring(0, 2)
                                        : (assignment.user?.username || 'MG').substring(0, 2)}
                                    </div>
                                    <div>
                                      <p className="text-base font-bold text-[var(--fp-text-primary)]">
                                        {assignment.user?.fullName || assignment.user?.username}
                                      </p>
                                      <p className="text-sm text-[var(--fp-text-muted)] font-mono mt-0.5">
                                        @{assignment.user?.username}
                                      </p>
                                    </div>
                                  </div>
                                </td>

                                <td className="px-6 py-5">
                                  {isDeptScope ? (
                                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-bold text-[var(--fp-accent-hover)] bg-[var(--fp-accent-subtle)] border border-blue-200/50 shadow-sm">
                                      <Building2 size={16} /> {scopeLabel}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-bold text-[rgb(192,132,252)] bg-[rgba(168,85,247,0.1)] border border-[rgba(168,85,247,0.2)]/50 shadow-sm">
                                      <Layers size={16} /> {scopeLabel}
                                    </span>
                                  )}
                                </td>

                                <td className="px-6 py-5">
                                  <div>
                                    <p className="text-base font-bold text-[var(--fp-text-primary)]">{targetName}</p>
                                    <p className="text-sm text-[var(--fp-text-muted)] font-mono mt-0.5">
                                      ID: {assignment.departmentId || assignment.teamId}
                                    </p>
                                  </div>
                                </td>

                                <td className="px-6 py-5 text-sm font-semibold text-[var(--fp-text-secondary)]">
                                  {assignment.createdAt
                                    ? new Date(assignment.createdAt).toLocaleDateString('vi-VN')
                                    : '—'}
                                </td>

                                <td className="px-6 py-5 text-right">
                                  <button
                                    onClick={() =>
                                      setDeleteConfirm({
                                        type: 'manager',
                                        id: assignment.id,
                                        name: assignment.user?.fullName || assignment.user?.username || 'Quản lý',
                                        description: `Bạn có chắc muốn thu hồi quyền quản lý trên ${scopeLabel.toLowerCase()} "${targetName}"?`,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-4 py-2 text-sm font-bold text-[var(--fp-offline,#ef4444)] hover:bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] rounded-lg transition-colors border border-transparent hover:border-[var(--fp-offline-bg,rgba(239,68,68,0.2))]"
                                    title="Thu hồi quyền quản lý"
                                  >
                                    <Trash2 size={16} />
                                    <span>Hủy phân công</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ===================== MODAL: EDIT ORGANIZATION ===================== */}
      {orgModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--fp-bg-panel)] rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-[var(--fp-border)]">
            <div className="p-6 border-b border-[var(--fp-border)] flex justify-between items-center">
              <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Đổi Tên Tổ Chức</h3>
              <button
                onClick={() => setOrgModalOpen(false)}
                className="text-[var(--fp-text-muted)] hover:text-[var(--fp-text-secondary)]"
              >
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            <form onSubmit={handleUpdateOrg} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-bold text-[var(--fp-text-primary)] uppercase tracking-wider mb-1.5">
                  Tên Tổ Chức *
                </label>
                <input
                  type="text"
                  value={orgNameInput}
                  onChange={(e) => setOrgNameInput(e.target.value)}
                  className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                  placeholder="Ví dụ: Công ty Cổ phần Tracking Sys"
                />
              </div>

              {orgError && (
                <div className="p-3 bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] text-[var(--fp-offline,#ef4444)] rounded-xl text-sm font-medium">
                  {orgError}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setOrgModalOpen(false)}
                  className="flex-1 bg-[var(--fp-bg-elevated)] hover:bg-[rgba(255,255,255,0.1)] text-[var(--fp-text-primary)] py-3 rounded-xl font-bold text-sm transition-all"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={orgSaving}
                  className="flex-1 bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] disabled:bg-blue-400 text-white py-3 rounded-xl font-bold text-sm transition-all shadow-sm flex items-center justify-center gap-2"
                >
                  {orgSaving ? 'Đang lưu...' : 'Lưu Thay Đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: DEPARTMENT (CREATE / EDIT) ===================== */}
      {deptModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--fp-bg-panel)] rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-[var(--fp-border)]">
            <div className="p-6 border-b border-[var(--fp-border)] flex justify-between items-center">
              <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">
                {editingDept ? 'Chỉnh Sửa Phòng Ban' : 'Thêm Phòng Ban Mới'}
              </h3>
              <button
                onClick={() => setDeptModalOpen(false)}
                className="text-[var(--fp-text-muted)] hover:text-[var(--fp-text-secondary)]"
              >
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            <form onSubmit={handleSaveDepartment} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-bold text-[var(--fp-text-primary)] uppercase tracking-wider mb-1.5">
                  Tên Phòng Ban *
                </label>
                <input
                  type="text"
                  value={deptNameInput}
                  onChange={(e) => setDeptNameInput(e.target.value)}
                  className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                  placeholder="Ví dụ: Phòng Kỹ Thuật, Phòng Kinh Doanh..."
                />
              </div>

              {deptError && (
                <div className="p-3 bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] text-[var(--fp-offline,#ef4444)] rounded-xl text-sm font-medium">
                  {deptError}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDeptModalOpen(false)}
                  className="flex-1 bg-[var(--fp-bg-elevated)] hover:bg-[rgba(255,255,255,0.1)] text-[var(--fp-text-primary)] py-3 rounded-xl font-bold text-sm transition-all"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={deptSaving}
                  className="flex-1 bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] disabled:bg-blue-400 text-white py-3 rounded-xl font-bold text-sm transition-all shadow-sm flex items-center justify-center gap-2"
                >
                  {deptSaving ? 'Đang lưu...' : editingDept ? 'Cập Nhật' : 'Tạo Mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: TEAM (CREATE / EDIT) ===================== */}
      {teamModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--fp-bg-panel)] rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-[var(--fp-border)]">
            <div className="p-6 border-b border-[var(--fp-border)] flex justify-between items-center">
              <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">
                {editingTeam ? 'Chỉnh Sửa Đội Ngũ' : 'Thêm Đội Ngũ Mới'}
              </h3>
              <button
                onClick={() => setTeamModalOpen(false)}
                className="text-[var(--fp-text-muted)] hover:text-[var(--fp-text-secondary)]"
              >
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            <form onSubmit={handleSaveTeam} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-bold text-[var(--fp-text-primary)] uppercase tracking-wider mb-1.5">
                  Phòng Ban Trực Thuộc *
                </label>
                {editingTeam ? (
                  <div className="w-full bg-[var(--fp-bg-elevated)] rounded-xl px-4 py-3 text-sm font-semibold text-[var(--fp-text-primary)]">
                    {departments.find((d) => d.id === editingTeam.departmentId)?.name ||
                      editingTeam.departmentId}
                  </div>
                ) : (
                  <select
                    value={teamDeptId}
                    onChange={(e) => setTeamDeptId(e.target.value)}
                    className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-sm font-bold text-[var(--fp-text-primary)] uppercase tracking-wider mb-1.5">
                  Tên Đội Ngũ (Team Name) *
                </label>
                <input
                  type="text"
                  value={teamNameInput}
                  onChange={(e) => setTeamNameInput(e.target.value)}
                  className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                  placeholder="Ví dụ: Team Alpha, Team Mobile..."
                />
              </div>

              {teamError && (
                <div className="p-3 bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] text-[var(--fp-offline,#ef4444)] rounded-xl text-sm font-medium">
                  {teamError}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTeamModalOpen(false)}
                  className="flex-1 bg-[var(--fp-bg-elevated)] hover:bg-[rgba(255,255,255,0.1)] text-[var(--fp-text-primary)] py-3 rounded-xl font-bold text-sm transition-all"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={teamSaving}
                  className="flex-1 bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] disabled:bg-blue-400 text-white py-3 rounded-xl font-bold text-sm transition-all shadow-sm flex items-center justify-center gap-2"
                >
                  {teamSaving ? 'Đang lưu...' : editingTeam ? 'Cập Nhật' : 'Tạo Đội Ngũ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: MANAGER ASSIGNMENT ===================== */}
      {assignModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--fp-bg-panel)] rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-[var(--fp-border)]">
            <div className="p-6 border-b border-[var(--fp-border)] flex justify-between items-center">
              <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Gán người phụ trách</h3>
              <button
                onClick={() => setAssignModalOpen(false)}
                className="text-[var(--fp-text-muted)] hover:text-[var(--fp-text-secondary)]"
              >
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            <form onSubmit={handleAssignManager} className="p-6 space-y-5">
              {/* Select User */}
              <div>
                <label className="block text-sm font-bold text-[var(--fp-text-primary)] uppercase tracking-wider mb-1.5">
                  Nhân Sự Được Phân Công *
                </label>
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                >
                  {candidateUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName ? `${u.fullName} (@${u.username})` : `@${u.username}`} - [{u.role}]
                    </option>
                  ))}
                </select>
              </div>

              {/* Scope Type Toggle (Strict XOR) */}
              <div>
                <label className="block text-sm font-bold text-[var(--fp-text-primary)] uppercase tracking-wider mb-2">
                  Loại Phạm Vi Quản Lý (Scope Type) *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                      scopeType === 'department'
                        ? 'bg-[var(--fp-accent-subtle)] border-blue-500/60 text-blue-900 font-bold shadow-sm'
                        : 'bg-[var(--fp-bg-card)] border-[var(--fp-border)] text-[var(--fp-text-secondary)] font-medium hover:bg-[var(--fp-bg-elevated)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="scopeType"
                      value="department"
                      checked={scopeType === 'department'}
                      onChange={() => setScopeType('department')}
                      className="text-[var(--fp-accent)] focus:ring-blue-500"
                    />
                    <div className="text-sm">
                      <p className="font-bold">Phòng ban</p>
                      <p className="text-sm text-[var(--fp-text-muted)] font-normal">Toàn bộ phòng</p>
                    </div>
                  </label>

                  <label
                    className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                      scopeType === 'team'
                        ? 'bg-[rgba(168,85,247,0.1)] border-purple-500/60 text-purple-900 font-bold shadow-sm'
                        : 'bg-[var(--fp-bg-card)] border-[var(--fp-border)] text-[var(--fp-text-secondary)] font-medium hover:bg-[var(--fp-bg-elevated)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="scopeType"
                      value="team"
                      checked={scopeType === 'team'}
                      onChange={() => setScopeType('team')}
                      className="text-purple-600 focus:ring-purple-500"
                    />
                    <div className="text-sm">
                      <p className="font-bold">Đội ngũ (Team)</p>
                      <p className="text-sm text-[var(--fp-text-muted)] font-normal">Một đội cụ thể</p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Department Scope Selection */}
              {scopeType === 'department' && (
                <div>
                  <label className="block text-sm font-bold text-[var(--fp-text-primary)] uppercase tracking-wider mb-1.5">
                    Chọn Phòng Ban Quản Lý *
                  </label>
                  <select
                    value={assignDeptId}
                    onChange={(e) => setAssignDeptId(e.target.value)}
                    className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Team Scope Selection */}
              {scopeType === 'team' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-bold text-[var(--fp-text-primary)] uppercase tracking-wider mb-1.5">
                      Lọc Theo Phòng Ban
                    </label>
                    <select
                      value={assignDeptId}
                      onChange={(e) => {
                        const newDeptId = e.target.value;
                        setAssignDeptId(newDeptId);
                        const matchedTeams = teams.filter((t) => t.departmentId === newDeptId);
                        setAssignTeamId(matchedTeams.length > 0 ? matchedTeams[0].id : '');
                      }}
                      className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-[var(--fp-text-primary)] uppercase tracking-wider mb-1.5">
                      Chọn Đội Ngũ (Team) *
                    </label>
                    {availableTeamsForAssign.length === 0 ? (
                      <p className="text-sm text-[var(--fp-stale,#f59e0b)] bg-[var(--fp-stale-bg,rgba(245,158,11,0.1))] p-3 rounded-xl border border-amber-200">
                        Phòng ban này hiện chưa có đội ngũ nào. Vui lòng tạo Team trước hoặc chọn phòng ban khác.
                      </p>
                    ) : (
                      <select
                        value={assignTeamId}
                        onChange={(e) => setAssignTeamId(e.target.value)}
                        className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                      >
                        {availableTeamsForAssign.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

              {assignError && (
                <div className="p-3 bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] text-[var(--fp-offline,#ef4444)] rounded-xl text-sm font-medium">
                  {assignError}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="flex-1 bg-[var(--fp-bg-elevated)] hover:bg-[rgba(255,255,255,0.1)] text-[var(--fp-text-primary)] py-3 rounded-xl font-bold text-sm transition-all"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={assignSaving || (scopeType === 'team' && availableTeamsForAssign.length === 0)}
                  className="flex-1 bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] disabled:bg-blue-400 text-white py-3 rounded-xl font-bold text-sm transition-all shadow-sm flex items-center justify-center gap-2"
                >
                  {assignSaving ? 'Đang phân công...' : 'Xác Nhận'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: DELETE CONFIRMATION ===================== */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--fp-bg-panel)] rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-[var(--fp-border)] p-6 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] text-[var(--fp-offline,#ef4444)] flex items-center justify-center mx-auto">
              <AlertTriangle size={24} />
            </div>

            <div className="text-center">
              <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">
                Xác Nhận {deleteConfirm.type === 'manager' ? 'Thu Hồi' : 'Xóa'}
              </h3>
              <p className="text-sm font-semibold text-[var(--fp-text-primary)] mt-1">
                "{deleteConfirm.name}"
              </p>
              {deleteConfirm.description && (
                <p className="text-sm text-[var(--fp-text-muted)] mt-2 bg-[var(--fp-bg-card)] p-3 rounded-xl border border-[var(--fp-border)] text-left">
                  {deleteConfirm.description}
                </p>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                disabled={deleting}
                className="flex-1 bg-[var(--fp-bg-elevated)] hover:bg-[rgba(255,255,255,0.1)] text-[var(--fp-text-primary)] py-3 rounded-xl font-bold text-sm transition-all"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                onClick={handleExecuteDelete}
                disabled={deleting}
                className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white py-3 rounded-xl font-bold text-sm transition-all shadow-sm flex items-center justify-center gap-2"
              >
                {deleting ? 'Đang xử lý...' : 'Xác Nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
