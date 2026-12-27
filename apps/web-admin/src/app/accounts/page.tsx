'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import { useState, useEffect, useRef } from 'react';
import { authFetch, getUserInfo } from '../../lib/auth';
import { operationalFetch, peekOperationalCache, invalidateOperationalCache } from '../../lib/operationalCache';
import type { Department, Team } from '../../lib/organizationApi';
import ConfirmModal from '../../components/ConfirmModal';
import { useToast } from '../../components/providers/ToastProvider';
import { LucianAuditConfirmModal } from '../../components/ui/LucianAuditConfirmModal';
import { AccountsPageView } from '@/components/calm/org/AccountsPageView';
import { filterAccounts, resolveTeamOnDepartmentChange, type Account, type AccountsTab } from '@/components/calm/org/accountsLogic';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const ACCOUNTS_URL = `${API_URL}/api/v1/admin/accounts`;
// B255: phòng ban và nhóm cũng qua bộ nhớ đệm chung (lib/routeData đọc sẵn cùng mục Tài khoản), lần vào sau hiện ngay
const DEPARTMENTS_URL = `${API_URL}/api/v1/admin/departments`;
const TEAMS_URL = `${API_URL}/api/v1/admin/teams`;
// lỗi hay không có quyền: danh sách rỗng, như trước
const readKeptList = <T,>(url: string): Promise<T[]> => operationalFetch(url).then((res) => (res.ok ? res.json() : [])).catch(() => []);

export default function AccountManagement() {
  // SWR: Đọc dữ liệu cache đồng bộ để hiển thị ngay, revalidate nền
  const cachedAccounts = peekOperationalCache<Account[]>(ACCOUNTS_URL);

  const [accounts, setAccounts] = useState<Account[]>(() => cachedAccounts || []);
  const [departments, setDepartments] = useState<Department[]>(() => peekOperationalCache<Department[]>(DEPARTMENTS_URL) || []);
  const [teams, setTeams] = useState<Team[]>(() => peekOperationalCache<Team[]>(TEAMS_URL) || []);
  const [loading, setLoading] = useState(!cachedAccounts);
  const [error, setError] = useState('');
  // Trạng thái "Không có quyền" riêng cho 403 (OA-079 — nguyên tắc 6; API không đổi)
  const [isForbidden, setIsForbidden] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRole, setFilterRole] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterDept, setFilterDept] = useState('ALL');
  const [userInfo, setUserInfo] = useState<{username: string, role: string} | null>(null);
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<AccountsTab>('ACCOUNTS');
  // OA-135: lịch ca của người được chọn; chưa chọn (hoặc người đó không còn trong danh sách) thì người đầu danh sách.
  const [scheduleUserId, setScheduleUserId] = useState('');
  const scheduleAccount = accounts.find((a) => a.id === scheduleUserId) ?? accounts[0];
  const [auditModalConfig, setAuditModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    actionType: 'danger' | 'warning';
    actionName: string;
    targetIdentifier: string;
    confirmLabel: string;
    onConfirm: (reason: string) => Promise<void> | void;
  }>({
    isOpen: false,
    title: '',
    description: '',
    actionType: 'danger',
    actionName: '',
    targetIdentifier: '',
    confirmLabel: 'Xác nhận',
    onConfirm: () => {},
  });

  // Create User State
  const [isCreating, setIsCreating] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newEmployeeCode, setNewEmployeeCode] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPosition, setNewPosition] = useState('USER');
  const [newDepartmentId, setNewDepartmentId] = useState('');
  const [newTeamId, setNewTeamId] = useState('');
  const [createError, setCreateError] = useState('');

  // Reset Password State
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetError, setResetError] = useState('');

  // Data Retention State
  const [retentionModalOpen, setRetentionModalOpen] = useState(false);
  const [retentionDays, setRetentionDays] = useState('30');
  const [retentionError, setRetentionError] = useState('');
  const [retentionSuccess, setRetentionSuccess] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  // Confirm Modal State (OA-116 ĐANG HỎNG: mount nhưng không gì mở — giữ nguyên)
  const [confirmConfig, setConfirmConfig] = useState<{
    open: boolean;
    title: string;
    message: React.ReactNode;
    confirmText?: string;
    cancelText?: string;
    isDestructive?: boolean;
    requireMatch?: string;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => { }
  });

  const hasInitialCacheRef = useRef(!!cachedAccounts);
  useEffect(() => {
    setUserInfo(getUserInfo());
    fetchAccountsAndHierarchy(hasInitialCacheRef.current);
  }, []);

  const fetchAccountsAndHierarchy = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setIsForbidden(false);
      const [res, depts, allTeams] = await Promise.all([
        operationalFetch(ACCOUNTS_URL),
        readKeptList<Department>(DEPARTMENTS_URL),
        readKeptList<Team>(TEAMS_URL),
      ]);
      if (res.status === 403) {
        setIsForbidden(true);
        return;
      }
      if (!res.ok) throw new Error('Không thể tải danh sách tài khoản');
      const data = await res.json();
      setAccounts(data);
      setDepartments(depts);
      setTeams(allTeams);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (!newUsername || !newPassword) {
      setCreateError('Vui lòng nhập đầy đủ Username và Password');
      return;
    }
    try {
      const res = await authFetch(`${API_URL}/api/v1/admin/accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername,
          password: newPassword,
          fullName: newFullName,
          employeeCode: newEmployeeCode ? newEmployeeCode.trim().toUpperCase() : '',
          phone: newPhone,
          email: newEmail,
          role: newPosition,
          departmentId: newDepartmentId || undefined,
          teamId: newTeamId || undefined,
        })
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Lỗi khi tạo tài khoản');
      }
      setIsCreating(false);
      setNewUsername('');
      setNewPassword('');
      setNewFullName('');
      setNewEmployeeCode('');
      setNewPhone('');
      setNewEmail('');
      setNewPosition('USER');
      setNewDepartmentId('');
      setNewTeamId('');
      invalidateOperationalCache(ACCOUNTS_URL);
      fetchAccountsAndHierarchy();
    } catch (err: any) {
      setCreateError(err.message);
    }
  };

  const toggleStatus = async (id: string, currentStatus: boolean, username: string) => {
    if (currentStatus) {
      // Vô hiệu hóa: Dùng LucianAuditConfirmModal (110) có ghi audit log
      setAuditModalConfig({
        isOpen: true,
        title: 'Vô hiệu hóa tài khoản',
        description: `Bạn có chắc chắn muốn vô hiệu hóa tài khoản @${username}? Người dùng sẽ bị thu hồi phiên đăng nhập ngay lập tức.`,
        actionType: 'warning',
        actionName: 'DISABLE_ACCOUNT',
        targetIdentifier: `@${username} (ID: ${id})`,
        confirmLabel: 'Vô hiệu hóa ngay',
        onConfirm: async (reason: string) => {
          try {
            const res = await authFetch(`${API_URL}/api/v1/admin/accounts/${id}/status`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ isActive: false, reason }),
            });
            if (!res.ok) {
              const data = await res.json();
              throw new Error(data.error || 'Lỗi khi cập nhật trạng thái');
            }
            invalidateOperationalCache(ACCOUNTS_URL);
            setAccounts(accounts.map((a) => (a.id === id ? { ...a, isActive: false } : a)));
            showToast(`Đã vô hiệu hóa tài khoản @${username} thành công`, 'success', 'Thành công');
          } catch (err: any) {
            showToast(err.message, 'error', 'Lỗi trạng thái');
          }
        },
      });
      return;
    }

    // Kích hoạt lại
    try {
      const res = await authFetch(`${API_URL}/api/v1/admin/accounts/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Lỗi khi cập nhật trạng thái');
      }
      invalidateOperationalCache(ACCOUNTS_URL);
      setAccounts(accounts.map((a) => (a.id === id ? { ...a, isActive: true } : a)));
      showToast(`Đã kích hoạt lại tài khoản @${username}`, 'success', 'Thành công');
    } catch (err: any) {
      showToast(err.message, 'error', 'Lỗi trạng thái');
    }
  };

  const handleToggleTrackingWithoutShift = async (id: string, currentVal: boolean, username: string) => {
    try {
      const nextVal = !currentVal;
      const res = await authFetch(`${API_URL}/api/v1/admin/accounts/${id}/tracking-without-shift`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allowTrackingWithoutShift: nextVal }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Lỗi khi cập nhật quyền theo dõi ngoài ca');
      }
      invalidateOperationalCache(ACCOUNTS_URL);
      setAccounts(accounts.map((a) => (a.id === id ? { ...a, allowTrackingWithoutShift: nextVal } : a)));
      showToast(
        `Đã ${nextVal ? 'bật' : 'tắt'} quyền theo dõi ngoài ca cho @${username}`,
        'success',
        'Thành công'
      );
    } catch (err: any) {
      showToast(err.message, 'error', 'Lỗi phân quyền');
    }
  };

  const handleDeleteAccount = async (id: string, username: string) => {
    // Xóa vĩnh viễn: Dùng LucianAuditConfirmModal (110) có ghi audit log
    setAuditModalConfig({
      isOpen: true,
      title: 'Xóa tài khoản vĩnh viễn',
      description: `LƯU Ý AN NINH: Bạn có chắc chắn muốn XÓA vĩnh viễn tài khoản @${username}? Nếu tài khoản đã có lịch sử làm việc, hệ thống sẽ từ chối xóa để bảo vệ toàn vẹn dữ liệu.`,
      actionType: 'danger',
      actionName: 'DELETE_ACCOUNT',
      targetIdentifier: `@${username} (ID: ${id})`,
      confirmLabel: 'Xác nhận xóa tài khoản',
      onConfirm: async () => {
        try {
          const res = await authFetch(`${API_URL}/api/v1/admin/accounts/${id}`, {
            method: 'DELETE',
          });
          if (res.ok) {
            invalidateOperationalCache(ACCOUNTS_URL);
            setAccounts(accounts.filter((acc) => acc.id !== id));
            showToast('Đã xóa tài khoản vĩnh viễn', 'success', 'Thành công');
          } else {
            const err = await res.json();
            showToast(err.error || 'Không thể xóa tài khoản', 'error', 'Lỗi hệ thống');
          }
        } catch (error) {
          console.error(error);
          showToast('Lỗi hệ thống khi xóa tài khoản', 'error', 'Lỗi hệ thống');
        }
      },
    });
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    if (!resetPasswordVal) {
      setResetError('Vui lòng nhập mật khẩu mới');
      return;
    }
    try {
      const res = await authFetch(`${API_URL}/api/v1/admin/accounts/${resetId}/reset-password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: resetPasswordVal })
      });
      if (!res.ok) throw new Error('Lỗi khi đặt lại mật khẩu');
      setResetId(null);
      setResetPasswordVal('');
      // OA-119 GỘP: alert chặn → toast chung, cùng nội dung
      showToast('Đã đặt lại mật khẩu thành công', 'success', 'Thành công');
    } catch (err: any) {
      setResetError(err.message);
    }
  };

  const handleRetention = async (e: React.FormEvent) => {
    e.preventDefault();
    setRetentionError('');
    setRetentionSuccess('');

    if (!retentionDays || isNaN(Number(retentionDays)) || Number(retentionDays) < 90) {
      setRetentionError('Số ngày phải từ 90 trở lên.');
      return;
    }

    try {
      setIsDeleting(true);
      // SAFETY: Temporary disabled until DB backup / soft-delete strategy is deployed.
      setRetentionError('Tính năng này đang được khóa tạm thời để bảo toàn dữ liệu (Cần thiết lập sao lưu trước khi bật lại).');
      return;
      /*
      const res = await authFetch(`${API_URL}/api/v1/admin/data/retention?days=${retentionDays}`, {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('Không thể dọn dẹp dữ liệu GPS. Vui lòng thử lại.');
      */
      /*
      const data = await res.json();
      setRetentionSuccess(data.message || 'Đã dọn dẹp dữ liệu GPS cũ thành công.');
      */
    } catch (err: any) {
      setRetentionError(err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredAccounts = filterAccounts(accounts, { searchQuery, filterRole, filterStatus, filterDept });

  const tableBodyRef = useRef<HTMLTableSectionElement>(null);
  const motionScope = useRef<HTMLDivElement>(null);
  useSurfaceMotion(motionScope, !loading, 'accounts');

  return (
    <>
      <AccountsPageView
        motionScope={motionScope}
        accounts={accounts}
        filteredAccounts={filteredAccounts}
        departments={departments}
        teams={teams}
        viewerRole={userInfo?.role ?? null}
        apiUrl={API_URL}
        loading={loading}
        error={error}
        isForbidden={isForbidden}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onRetry={() => fetchAccountsAndHierarchy()}
        onOpenCreate={() => {
          setIsCreating(true);
        }}
        table={{
          searchQuery,
          onSearchChange: setSearchQuery,
          filterRole,
          onFilterRoleChange: setFilterRole,
          filterStatus,
          onFilterStatusChange: setFilterStatus,
          filterDept,
          onFilterDeptChange: setFilterDept,
          onResetPassword: (acc) => setResetId(acc.id),
          onToggleStatus: (acc) => toggleStatus(acc.id, acc.isActive, acc.username),
          onDelete: (acc) => handleDeleteAccount(acc.id, acc.username),
          onToggleTracking: (acc) => handleToggleTrackingWithoutShift(acc.id, !!acc.allowTrackingWithoutShift, acc.username),
          onAssignmentSaved: () => { invalidateOperationalCache(ACCOUNTS_URL); void fetchAccountsAndHierarchy(true); },
          tableBodyRef,
        }}
        createDrawer={{
          open: isCreating,
          onClose: () => setIsCreating(false),
          onSubmit: handleCreateAccount,
          username: newUsername,
          onUsernameChange: setNewUsername,
          fullName: newFullName,
          onFullNameChange: setNewFullName,
          password: newPassword,
          onPasswordChange: setNewPassword,
          employeeCode: newEmployeeCode,
          onEmployeeCodeChange: setNewEmployeeCode,
          role: newPosition,
          onRoleChange: setNewPosition,
          departmentId: newDepartmentId,
          onDepartmentChange: (nextDeptId) => {
            setNewDepartmentId(nextDeptId);
            setNewTeamId(resolveTeamOnDepartmentChange(teams, newTeamId, nextDeptId));
          },
          teamId: newTeamId,
          onTeamChange: setNewTeamId,
          error: createError,
        }}
        resetDrawer={{
          open: !!resetId,
          username: accounts.find(a => a.id === resetId)?.username ?? '',
          value: resetPasswordVal,
          onChange: setResetPasswordVal,
          error: resetError,
          onSubmit: handleResetPassword,
          onClose: () => { setResetId(null); setResetError(''); },
        }}
        retention={{
          onOpen: () => {
            setRetentionDays('30');
            setRetentionError('');
            setRetentionSuccess('');
            setRetentionModalOpen(true);
          },
          drawer: {
            open: retentionModalOpen,
            days: retentionDays,
            error: retentionError,
            success: retentionSuccess,
            isDeleting,
            onDaysChange: (v) => {
              setRetentionDays(v);
              setRetentionError('');
              setRetentionSuccess('');
            },
            onSubmit: handleRetention,
            onClose: () => {
              setRetentionModalOpen(false);
              setRetentionSuccess('');
            },
          },
        }}
        scheduleUserId={scheduleAccount?.id}
        scheduleEmployeeName={scheduleAccount?.fullName || scheduleAccount?.username || 'Nhân sự hiện trường'}
        onScheduleUserChange={setScheduleUserId}
      />

      {/* Confirm Modal (OA-116 ĐANG HỎNG: mount chết, giữ nguyên) */}
      <ConfirmModal
        open={confirmConfig.open}
        title={confirmConfig.title}
        message={confirmConfig.message}
        confirmText={confirmConfig.confirmText}
        cancelText={confirmConfig.cancelText}
        isDestructive={confirmConfig.isDestructive}
        requireMatch={confirmConfig.requireMatch}
        onConfirm={confirmConfig.onConfirm}
        onCancel={() => setConfirmConfig(prev => ({ ...prev, open: false, requireMatch: undefined }))}
      />

      {/* Lucian Audit-Logged Confirmation Modal (110) */}
      <LucianAuditConfirmModal
        isOpen={auditModalConfig.isOpen}
        onClose={() => setAuditModalConfig((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={auditModalConfig.onConfirm}
        title={auditModalConfig.title}
        description={auditModalConfig.description}
        actionType={auditModalConfig.actionType}
        actionName={auditModalConfig.actionName}
        targetIdentifier={auditModalConfig.targetIdentifier}
        confirmLabel={auditModalConfig.confirmLabel}
      />
    </>
  );
}
