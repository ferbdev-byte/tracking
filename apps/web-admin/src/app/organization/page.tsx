'use client';
import OrganizationGuide from '@/components/organization/OrganizationGuide';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/providers/ToastProvider';
import { getUserInfo } from '@/lib/auth';
import { OrganizationPageView } from '@/components/organization/OrganizationPageView';
import {
  DEPARTMENT_DELETE_NOTE,
  PENDING_SOURCE_STATUS,
  TEAM_DELETE_NOTE,
  deleteConfirmTitle,
  describeAssignment,
  formatSyncTime,
  revokeDescription,
  settledToSourceState,
  toggleDepartmentExpanded,
  type DeleteTarget,
  type OrgSourceStatus,
} from '@/components/organization/organizationLogic';

const Organization3DGraph = dynamic(
  () => import('../../components/organization/Organization3DGraph'),
  {
    ssr: false,
    loading: () => (
      <div className="calm-org-3d-loading animate-pulse" role="status" aria-busy="true">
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
  const [viewerRole, setViewerRole] = useState<string | null>(null);
  // Trạng thái đồng bộ từng nguồn (OA-010): lỗi của dept/team/manager/accounts không còn bị nuốt khỏi UI
  const [sourceStatus, setSourceStatus] = useState<OrgSourceStatus>(PENDING_SOURCE_STATUS);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);

  const [expandedDepts, setExpandedDepts] = useState<Record<string, boolean>>({});
  const toggleDept = (deptId: string) => {
    setExpandedDepts(prev => toggleDepartmentExpanded(prev, deptId));
  };

  // Feedback: toast chung (OA-071 GỘP — thay banner cục bộ, cùng nội dung)
  const { showToast } = useToast();
  const showNotification = (type: 'success' | 'error', title: string, message: string) => {
    showToast(message, type, title);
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
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteTarget | null>(null);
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

      setSourceStatus({
        organization: settledToSourceState(orgRes),
        departments: settledToSourceState(deptsRes),
        teams: settledToSourceState(teamsRes),
        managers: settledToSourceState(managersRes),
        accounts: settledToSourceState(usersRes),
      });
      setSyncedAt(formatSyncTime(new Date()));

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
    setViewerRole(getUserInfo()?.role ?? null);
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

  return (
    <>
      <OrganizationPageView
        motionScope={motionScope}
        organization={organization}
        departments={departments}
        teams={teams}
        managerAssignments={managerAssignments}
        candidateUsers={candidateUsers}
        loading={loading}
        pageError={pageError}
        isForbidden={isForbidden}
        viewerRole={viewerRole}
        sourceStatus={sourceStatus}
        syncedAt={syncedAt}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        guide={<OrganizationGuide section={activeTab} />}
        onRefresh={loadAllData}
        onEditOrg={() => {
          setOrgNameInput(organization?.name || '');
          setOrgError('');
          setOrgModalOpen(true);
        }}
        structure={{
          unitSearch,
          onUnitSearchChange: setUnitSearch,
          viewMode: structureViewMode,
          onViewModeChange: setStructureViewMode,
          expanded: expandedDepts,
          onToggleDept: toggleDept,
          graph3d: (
            <Organization3DGraph
              organizationName={organization?.name}
              departments={departments}
              teams={teams}
              onSelectDepartment={openEditDeptModal}
              onSelectTeam={openEditTeamModal}
              onCreateDepartment={openCreateDeptModal}
            />
          ),
          onCreateDept: openCreateDeptModal,
          onEditDept: openEditDeptModal,
          onDeleteDept: (dept) =>
            setDeleteConfirm({
              type: 'department',
              id: dept.id,
              name: dept.name,
              description: DEPARTMENT_DELETE_NOTE,
            }),
          onCreateTeam: openCreateTeamModal,
          onEditTeam: openEditTeamModal,
          onDeleteTeam: (team) =>
            setDeleteConfirm({
              type: 'team',
              id: team.id,
              name: team.name,
              description: TEAM_DELETE_NOTE,
            }),
        }}
        onAssignManager={openAssignManagerModal}
        onRevokeAssignment={(assignment) => {
          const { scopeLabel, targetName } = describeAssignment(assignment);
          setDeleteConfirm({
            type: 'manager',
            id: assignment.id,
            name: assignment.user?.fullName || assignment.user?.username || 'Quản lý',
            description: revokeDescription(scopeLabel, targetName),
          });
        }}
        orgDrawer={{
          open: orgModalOpen,
          name: orgNameInput,
          saving: orgSaving,
          error: orgError,
          onNameChange: setOrgNameInput,
          onSubmit: handleUpdateOrg,
          onClose: () => setOrgModalOpen(false),
        }}
        deptDrawer={{
          open: deptModalOpen,
          editing: editingDept,
          name: deptNameInput,
          saving: deptSaving,
          error: deptError,
          onNameChange: setDeptNameInput,
          onSubmit: handleSaveDepartment,
          onClose: () => setDeptModalOpen(false),
        }}
        teamDrawer={{
          open: teamModalOpen,
          editing: editingTeam,
          deptId: teamDeptId,
          name: teamNameInput,
          saving: teamSaving,
          error: teamError,
          onDeptChange: setTeamDeptId,
          onNameChange: setTeamNameInput,
          onSubmit: handleSaveTeam,
          onClose: () => setTeamModalOpen(false),
        }}
        assignDrawer={{
          open: assignModalOpen,
          userId: selectedUserId,
          scopeType,
          deptId: assignDeptId,
          teamId: assignTeamId,
          saving: assignSaving,
          error: assignError,
          onUserChange: setSelectedUserId,
          onScopeChange: setScopeType,
          onDeptChange: setAssignDeptId,
          onTeamFilterDeptChange: (newDeptId) => {
            setAssignDeptId(newDeptId);
            const matchedTeams = teams.filter((t) => t.departmentId === newDeptId);
            setAssignTeamId(matchedTeams.length > 0 ? matchedTeams[0].id : '');
          },
          onTeamChange: setAssignTeamId,
          onSubmit: handleAssignManager,
          onClose: () => setAssignModalOpen(false),
        }}
      />

      {/* Xác nhận xóa / thu hồi: ConfirmModal dùng chung (OA-070 GỘP) — chỉ X / Hủy Bỏ / Xác Nhận đóng */}
      <ConfirmModal
        open={!!deleteConfirm}
        title={deleteConfirm ? deleteConfirmTitle(deleteConfirm.type) : ''}
        message={
          deleteConfirm ? (
            <div className="calm-org-stack">
              <div style={{ fontWeight: 600, color: 'var(--fp-text-primary)' }}>&quot;{deleteConfirm.name}&quot;</div>
              {deleteConfirm.description && (
                <div className="calm-org-alert calm-org-alert--warn">{deleteConfirm.description}</div>
              )}
            </div>
          ) : ''
        }
        confirmText={deleting ? 'Đang xử lý...' : 'Xác Nhận'}
        cancelText="Hủy Bỏ"
        isDestructive
        onConfirm={() => { void handleExecuteDelete(); }}
        onCancel={() => setDeleteConfirm(null)}
      />
    </>
  );
}
