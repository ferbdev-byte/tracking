'use client';

import { useState, useEffect, useRef } from 'react';
import { authFetch, getUserInfo } from '../../lib/auth';
import { operationalFetch, peekOperationalCache, invalidateOperationalCache } from '../../lib/operationalCache';
import { Users, UserPlus, ShieldAlert, Power, KeyRound, Check, X, Search, FileText, Database, Building2, Trash2 } from 'lucide-react';
import { getDepartments, getTeams, Department, Team } from '../../lib/organizationApi';
import ConfirmModal from '../../components/ConfirmModal';
import { useToast } from '../../components/providers/ToastProvider';
import LucianPermissionMatrix from '../../components/ui/LucianPermissionMatrix';
import { LucianInlineCopyPill } from '../../components/ui/LucianCodeCopyWidget';
import { LucianWeeklyAvailability } from '../../components/ui/LucianWeeklyAvailability';
import { LucianScheduleConflictResolver } from '../../components/ui/LucianScheduleConflictResolver';
import { LucianAuditConfirmModal } from '../../components/ui/LucianAuditConfirmModal';
import { LucianPasswordStrength } from '../../components/ui/LucianPasswordStrength';
import { LucianSlidingTabs } from '../../components/ui/LucianSlidingTabs';
import { LucianCustomSelect } from '../../components/ui/LucianCustomSelect';
import { useGSAP, animateTableRows } from '../../lib/motion';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const ACCOUNTS_URL = `${API_URL}/api/v1/admin/accounts`;

interface Account {
  id: string;
  username: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  fullName?: string;
  employeeCode?: string;
  phone?: string;
  email?: string;
  position?: string;
  department?: string;
  departmentId?: string | null;
  teamId?: string | null;
  avatarUrl?: string;
  hideAttendanceMode?: boolean;
  allowTrackingWithoutShift?: boolean;
}

export default function AccountManagement() {
  // SWR: Đọc dữ liệu cache đồng bộ để hiển thị ngay, revalidate nền
  const cachedAccounts = peekOperationalCache<Account[]>(ACCOUNTS_URL);

  const [accounts, setAccounts] = useState<Account[]>(() => cachedAccounts || []);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(!cachedAccounts);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRole, setFilterRole] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterDept, setFilterDept] = useState('ALL');
  const [userInfo, setUserInfo] = useState<{username: string, role: string} | null>(null);
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'ACCOUNTS' | 'PERMISSIONS' | 'SCHEDULE'>('ACCOUNTS');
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

  // Confirm Modal State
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
      const [res, depts, allTeams] = await Promise.all([
        operationalFetch(ACCOUNTS_URL),
        getDepartments().catch(() => []),
        getTeams().catch(() => []),
      ]);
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
      alert('Đã đặt lại mật khẩu thành công');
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

  const filteredAccounts = accounts.filter(a => {
    const matchSearch = a.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (a.fullName && a.fullName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (a.employeeCode && a.employeeCode.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchRole = filterRole === 'ALL' || 
                      (filterRole === 'ADMIN' && ['ADMIN', 'SUPER_ADMIN', 'IT'].includes(a.role)) || 
                      (filterRole === 'USER' && a.role === 'USER');
                      
    const matchStatus = filterStatus === 'ALL' || 
                        (filterStatus === 'ACTIVE' && a.isActive) || 
                        (filterStatus === 'DISABLED' && !a.isActive);
                        
    const matchDept = filterDept === 'ALL' || a.departmentId === filterDept;

    return matchSearch && matchRole && matchStatus && matchDept;
  });

  const tableBodyRef = useRef<HTMLTableSectionElement>(null);
  const hasAnimatedTableRef = useRef<boolean>(false);

  useGSAP(() => {
    if (!hasAnimatedTableRef.current && !loading && filteredAccounts.length > 0 && tableBodyRef.current) {
      hasAnimatedTableRef.current = true;
      const rows = tableBodyRef.current.querySelectorAll('.account-table-row:nth-child(-n+12)');
      if (rows.length > 0) {
        animateTableRows(rows);
      }
    }
  }, { scope: tableBodyRef, dependencies: [loading, filteredAccounts.length > 0] });

  return (
    <div className="flex flex-col h-full overflow-hidden relative bg-[var(--fp-bg-base)] text-[var(--fp-text-primary)]">
      {/* ── Background Glow ── */}
      <div className="absolute top-[-100px] left-[-100px] w-[300px] h-[300px] rounded-full bg-[var(--fp-accent)]/10 blur-[120px] pointer-events-none z-0" />

      {/* Header Section */}
      <header className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 bg-[var(--fp-bg-panel)]/80 backdrop-blur-md border-b border-[var(--fp-border)] relative z-10">
        <div>
          <h1 className="text-base font-black tracking-tight text-[var(--fp-text-primary)]">Tài khoản &amp; Phân quyền</h1>
          <p className="text-[10px] font-bold uppercase tracking-widest mt-0.5 text-[var(--fp-text-muted)]">Account Management</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Tab Switcher: Tài khoản vs Ma trận phân quyền vs Lịch ca & Giờ rảnh */}
          <LucianSlidingTabs<'ACCOUNTS' | 'PERMISSIONS' | 'SCHEDULE'>
            tabs={[
              { id: 'ACCOUNTS', label: `Tài khoản (${accounts.length})` },
              { id: 'PERMISSIONS', label: 'Ma trận quyền' },
              { id: 'SCHEDULE', label: 'Lịch ca & Giờ rảnh' },
            ]}
            activeTab={activeTab}
            onChange={setActiveTab}
            ariaLabel="Điều hướng danh mục tài khoản và ca trực"
          />

          {activeTab === 'ACCOUNTS' && userInfo?.role === 'SUPER_ADMIN' && (
            <button
              onClick={() => {
                setIsCreating(true);
              }}
              className="bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] text-white flex items-center gap-1.5 text-[11px] py-1.5 px-3 self-start md:self-auto rounded uppercase font-bold tracking-wider shadow-sm transition-colors"
            >
              <UserPlus size={14} strokeWidth={2.5} aria-hidden="true" />
              Thêm Nhân Viên
            </button>
          )}
        </div>
      </header>

      {/* Content Area */}
      <div className="flex-1 overflow-auto p-3 sm:p-5 flex flex-col gap-4 relative z-10">
        {activeTab === 'PERMISSIONS' ? (
          <div className="animate-fp-fade-up">
            <LucianPermissionMatrix />
          </div>
        ) : activeTab === 'SCHEDULE' ? (
          <div className="animate-fp-fade-up flex flex-col lg:flex-row gap-6 items-start">
            <div className="w-full lg:w-1/2">
              <LucianWeeklyAvailability
                userId={accounts[0]?.id}
                employeeName={accounts[0]?.fullName || accounts[0]?.username || 'Nhân sự hiện trường'}
              />
            </div>
            <div className="w-full lg:w-1/2">
              <LucianScheduleConflictResolver userId={accounts[0]?.id} />
            </div>
          </div>
        ) : (
          <>
            {loading ? (
          <div className="animate-pulse space-y-4 h-full">
            <div className="h-full bg-[var(--fp-bg-panel)]/50 backdrop-blur border border-[var(--fp-border)] rounded-2xl shadow-sm"></div>
          </div>
        ) : error ? (
          <div className="bg-[var(--fp-bg-panel)]/80 backdrop-blur-md border border-[var(--fp-offline-bg)] rounded-2xl p-8 flex flex-col items-center justify-center flex-1 shadow-[var(--fp-shadow-float)] animate-fp-fade-up">
            <div className="w-12 h-12 bg-[var(--fp-offline-bg)]/20 text-[var(--fp-offline)] rounded-full flex items-center justify-center mb-4">
              <FileText size={24} />
            </div>
            <p className="font-bold text-[var(--fp-text-primary)] mb-1">Lỗi tải dữ liệu</p>
            <p className="text-xs font-medium text-[var(--fp-text-muted)] mb-6">{error}</p>
            <button
              onClick={() => fetchAccountsAndHierarchy()}
              className="px-4 py-2 bg-[var(--fp-bg-elevated)] hover:bg-[var(--fp-bg-hover)] text-white rounded-lg text-xs font-bold transition-all shadow-sm"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <div className="bg-[var(--fp-bg-panel)]/90 backdrop-blur-md rounded-2xl shadow-[var(--fp-shadow-float)] border border-[var(--fp-border)] flex-1 flex flex-col min-h-0 animate-fp-fade-up">
            {/* Toolbar */}
            <div className="px-5 py-4 border-b border-[var(--fp-border)] flex flex-col xl:flex-row xl:justify-between xl:items-center gap-4 bg-[var(--fp-bg-panel)]/50 shrink-0">
              <div className="flex flex-col md:flex-row gap-3 flex-1">
                <div className="relative w-full md:w-64 shrink-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--fp-text-muted)]" />
                  <input
                    type="text"
                    placeholder="Tìm tài khoản..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-lg text-[13px] font-medium text-[var(--fp-text-primary)] outline-none focus:border-[var(--fp-accent)] transition-colors"
                  />
                </div>
                
                {/* Filters (#031 Custom Select Listbox) */}
                <LucianCustomSelect
                  value={filterRole}
                  onChange={setFilterRole}
                  options={[
                    { value: 'ALL', label: 'Tất cả Vai trò' },
                    { value: 'ADMIN', label: 'Quản trị viên' },
                    { value: 'USER', label: 'Người dùng' },
                  ]}
                  ariaLabel="Lọc theo vai trò"
                  className="w-full md:w-44"
                />

                <LucianCustomSelect
                  value={filterStatus}
                  onChange={setFilterStatus}
                  options={[
                    { value: 'ALL', label: 'Tất cả Trạng thái' },
                    { value: 'ACTIVE', label: 'Đang hoạt động' },
                    { value: 'DISABLED', label: 'Đã vô hiệu hóa' },
                  ]}
                  ariaLabel="Lọc theo trạng thái"
                  className="w-full md:w-44"
                />

                <LucianCustomSelect
                  value={filterDept}
                  onChange={setFilterDept}
                  options={[
                    { value: 'ALL', label: 'Tất cả Phòng ban' },
                    ...departments.map((d) => ({ value: d.id, label: d.name })),
                  ]}
                  ariaLabel="Lọc theo phòng ban"
                  className="w-full md:w-48"
                />
              </div>

              <div className="text-[10px] font-bold text-[var(--fp-text-muted)] uppercase tracking-widest bg-[var(--fp-bg-elevated)] px-3 py-1.5 rounded-md border border-[var(--fp-border)] shrink-0 self-start xl:self-auto">
                {filteredAccounts.length} Tài khoản
              </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-[var(--fp-bg-panel)] z-10 shadow-[0_1px_0_0_var(--fp-border)]">
                  <tr className="text-[10px] uppercase tracking-widest font-bold text-[var(--fp-text-muted)] bg-[var(--fp-bg-panel)]">
                    <th className="px-5 py-3 whitespace-nowrap bg-[var(--fp-bg-panel)]">Tài khoản</th>
                    <th className="px-5 py-3 whitespace-nowrap bg-[var(--fp-bg-panel)]">Phòng ban / Đội ngũ</th>
                    <th className="px-5 py-3 whitespace-nowrap bg-[var(--fp-bg-panel)]">Vai trò</th>
                    {userInfo?.role === 'SUPER_ADMIN' && (
                      <th className="px-5 py-3 whitespace-nowrap bg-[var(--fp-bg-panel)]">GPS Ngoài ca</th>
                    )}
                    <th className="px-5 py-3 whitespace-nowrap bg-[var(--fp-bg-panel)]">Trạng thái</th>
                    <th className="px-5 py-3 whitespace-nowrap bg-[var(--fp-bg-panel)]">Ngày tạo</th>
                    <th className="px-5 py-3 text-right whitespace-nowrap bg-[var(--fp-bg-panel)]">Thao tác</th>
                  </tr>
                </thead>
                <tbody ref={tableBodyRef} className="divide-y divide-slate-100">
                  {filteredAccounts.map((acc) => (
                    <tr key={acc.id} className="account-table-row hover:bg-[var(--fp-bg-card)] transition-all group border-l-2 border-l-transparent hover:border-l-[var(--fp-accent)]">
                      {/* Name & ID */}
                      <td className="px-5 py-2.5">
                        <div className="flex items-center gap-3">
                          {acc.avatarUrl ? (
                            <img src={acc.avatarUrl.startsWith('http') ? acc.avatarUrl : `${API_URL}${acc.avatarUrl}`} alt={acc.username} loading="lazy" decoding="async" className="w-8 h-8 rounded object-cover border border-[var(--fp-border)] shrink-0" />
                          ) : (
                            <div className="w-8 h-8 rounded bg-[var(--fp-bg-elevated)] text-white flex items-center justify-center font-bold text-[11px] shrink-0">
                              {acc.fullName ? acc.fullName.substring(0, 2).toUpperCase() : acc.username.substring(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-[13px] font-bold text-[var(--fp-text-primary)] group-hover:text-[var(--fp-accent)] transition-colors truncate">{acc.fullName || acc.username}</p>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              {acc.employeeCode ? (
                                <LucianInlineCopyPill text={acc.employeeCode.toUpperCase()} displayLabel={`#${acc.employeeCode.toUpperCase()}`} tooltip="Sao chép mã nhân viên" />
                              ) : null}
                              <LucianInlineCopyPill text={acc.username} displayLabel={`@${acc.username}`} tooltip="Sao chép username" />
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Department & Team */}
                      <td className="px-5 py-2.5">
                        {(() => {
                          const dept = departments.find(d => d.id === acc.departmentId);
                          const team = teams.find(t => t.id === acc.teamId);
                          const deptName = dept?.name || acc.department;
                          const teamName = team?.name;

                          if (!deptName && !teamName) {
                            return <span className="text-[12px] text-[var(--fp-text-muted)]">—</span>;
                          }

                          return (
                            <div className="flex flex-col gap-1">
                              {deptName && (
                                <span className="text-[12px] font-bold text-[var(--fp-text-primary)] flex items-center gap-1">
                                  <Building2 size={12} className="text-[var(--fp-accent)] shrink-0" />
                                  <span className="truncate">{deptName}</span>
                                </span>
                              )}
                              {teamName && (
                                <span className="text-[10px] font-bold text-[rgb(192,132,252)] bg-[rgba(168,85,247,0.1)] px-1.5 py-0.5 rounded border border-[rgba(168,85,247,0.2)]/50 w-fit truncate">
                                  {teamName}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      <td className="px-5 py-2.5">
                        {['ADMIN', 'SUPER_ADMIN', 'IT'].includes(acc.role) ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold text-[rgb(192,132,252)] bg-[rgba(168,85,247,0.1)] border border-[rgba(168,85,247,0.2)]">
                            <ShieldAlert size={12} strokeWidth={2.5} /> {acc.role === 'SUPER_ADMIN' ? 'SUPER ADMIN' : acc.role}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold text-[var(--fp-text-secondary)] bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)]">
                            <Users size={12} strokeWidth={2.5} /> {acc.role === 'EMPLOYEE' ? 'USER' : acc.role}
                          </span>
                        )}
                      </td>

                      {/* GPS Ngoài ca (chỉ SUPER_ADMIN) */}
                      {userInfo?.role === 'SUPER_ADMIN' && (
                        <td className="px-5 py-2.5">
                          <button
                            type="button"
                            onClick={() => handleToggleTrackingWithoutShift(acc.id, !!acc.allowTrackingWithoutShift, acc.username)}
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold transition-all border ${
                              acc.allowTrackingWithoutShift
                                ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20'
                                : 'text-[var(--fp-text-muted)] bg-[var(--fp-bg-elevated)] border-[var(--fp-border)] hover:bg-[var(--fp-bg-panel)]'
                            }`}
                            title="Bật/Tắt theo dõi vị trí khi không có ca chấm công (trong khung giờ cho phép)"
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${acc.allowTrackingWithoutShift ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                            {acc.allowTrackingWithoutShift ? 'BẬT' : 'TẮT'}
                          </button>
                        </td>
                      )}

                      {/* Status */}
                      <td className="px-5 py-2.5">
                        {acc.isActive ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold text-[var(--fp-live,#22c55e)] bg-[var(--fp-live-bg,rgba(34,197,94,0.1))] border border-[var(--fp-live-bg,rgba(34,197,94,0.2))]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--fp-live-bg,rgba(34,197,94,0.1))]0"></span> ACTIVE
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold text-[var(--fp-text-secondary)] bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)]">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span> DISABLED
                          </span>
                        )}
                      </td>

                      {/* Created At */}
                      <td className="px-5 py-2.5">
                        <span className="text-[12px] font-mono text-[var(--fp-text-secondary)]">
                          {new Date(acc.createdAt).toLocaleDateString('vi-VN')}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="px-5 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <a
                            href={`/employees/${acc.id}`}
                            className="p-1.5 text-[var(--fp-text-muted)] hover:text-[var(--fp-accent)] hover:bg-[var(--fp-accent-subtle)] rounded transition-colors"
                            title="Hồ sơ nhân viên"
                          >
                            <UserPlus size={16} strokeWidth={2.5} />
                          </a>
                          <button
                            onClick={() => setResetId(acc.id)}
                            className="p-1.5 text-[var(--fp-text-muted)] hover:text-[var(--fp-accent)] hover:bg-[var(--fp-accent-subtle)] rounded transition-colors"
                            title="Đổi mật khẩu"
                          >
                            <KeyRound size={16} strokeWidth={2.5} />
                          </button>
                          <button
                            onClick={() => toggleStatus(acc.id, acc.isActive, acc.username)}
                            className={`p-1.5 rounded transition-colors ${acc.isActive
                                ? 'text-[var(--fp-text-muted)] hover:text-[var(--fp-offline,#ef4444)] hover:bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))]'
                                : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-live,#22c55e)] hover:bg-[var(--fp-live-bg,rgba(34,197,94,0.1))]'
                              }`}
                            title={acc.isActive ? 'Vô hiệu hóa' : 'Kích hoạt'}
                          >
                            <Power size={16} strokeWidth={2.5} />
                          </button>
                          <button
                            onClick={() => handleDeleteAccount(acc.id, acc.username)}
                            className="p-1.5 text-[var(--fp-text-muted)] hover:text-[var(--fp-offline,#ef4444)] hover:bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] rounded transition-colors"
                            title="Xóa tài khoản"
                          >
                            <Trash2 size={16} strokeWidth={2.5} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredAccounts.length === 0 && (
                    <tr>
                      <td colSpan={userInfo?.role === 'SUPER_ADMIN' ? 7 : 6} className="px-5 py-16 text-center bg-[var(--fp-bg-panel)]">
                        <div className="w-10 h-10 bg-[var(--fp-bg-card)] rounded-full flex items-center justify-center mx-auto mb-3">
                          <Search className="w-5 h-5 text-[var(--fp-text-muted)]" />
                        </div>
                        <p className="text-[11px] text-[var(--fp-text-muted)] uppercase tracking-widest font-bold">Không tìm thấy tài khoản</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* System Maintenance Section */}
        <div className="bg-[var(--fp-bg-panel)]/80 backdrop-blur-md rounded-2xl shadow-[var(--fp-shadow-float)] border border-[var(--fp-border)] p-5 shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-4 mt-2 animate-fp-fade-up">
          <div>
            <div className="flex items-center gap-2 text-[var(--fp-text-primary)] font-black">
              <div className="p-1.5 rounded-lg bg-[var(--fp-stale)]/10 text-[var(--fp-stale)] ring-1 ring-[var(--fp-stale)]/20">
                <Database size={16} />
              </div>
              <span className="text-[13px] uppercase tracking-wider text-[var(--fp-stale)]">Bảo trì dữ liệu (Data Retention)</span>
            </div>
            <p className="text-[11px] text-[var(--fp-text-muted)] mt-1 ml-9">Xóa lịch sử location và attendance cũ để giảm tải database.</p>
          </div>
          <button
            onClick={() => {
              setRetentionDays('30');
              setRetentionError('');
              setRetentionSuccess('');
              setRetentionModalOpen(true);
            }}
            className="px-4 py-2 bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] hover:bg-[var(--fp-offline-bg,rgba(239,68,68,0.2))] text-[var(--fp-offline,#ef4444)] rounded text-[12px] md:text-[11px] font-bold transition-all uppercase tracking-wider border border-[var(--fp-offline-bg,rgba(239,68,68,0.2))] shadow-sm whitespace-nowrap w-full md:w-auto"
          >
            Dọn dẹp GPS cũ
          </button>
        </div>
      </>
    )}
  </div>

      {/* Create Account Modal */}
      {isCreating && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--fp-bg-panel)] rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-[var(--fp-border)]">
            <div className="p-6 border-b border-[var(--fp-border)] flex justify-between items-center">
              <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Thêm Nhân Viên Mới</h3>
              <button onClick={() => setIsCreating(false)} className="text-[var(--fp-text-muted)] hover:text-[var(--fp-text-secondary)]">
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            <div className="p-6">
              <form onSubmit={handleCreateAccount} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-[var(--fp-text-primary)] mb-1.5">Username *</label>
                    <input
                      type="text"
                      value={newUsername}
                      onChange={e => setNewUsername(e.target.value)}
                      className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none placeholder:text-[var(--fp-text-muted)] placeholder:font-normal"
                      placeholder="nv_nguyenvan_a"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-[var(--fp-text-primary)] mb-1.5">Họ và Tên</label>
                    <input
                      type="text"
                      value={newFullName}
                      onChange={e => setNewFullName(e.target.value)}
                      className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                      placeholder="Nguyễn Văn A"
                    />
                  </div>
                </div>
                <div>
                  <LucianPasswordStrength
                    value={newPassword}
                    onChange={setNewPassword}
                    label="Mật khẩu khởi tạo *"
                    placeholder="Nhập mật khẩu"
                    required
                    showRules={true}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-[var(--fp-text-primary)] mb-1.5">Mã NV</label>
                    <input
                      type="text"
                      value={newEmployeeCode}
                      onChange={e => setNewEmployeeCode(e.target.value)}
                      className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="new-account-role" className="block text-sm font-bold text-[var(--fp-text-primary)] mb-1.5">Vai trò</label>
                  <select id="new-account-role"
                    value={newPosition}
                    onChange={e => setNewPosition(e.target.value)}
                    className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                  ><option value="USER">USER - Nhân viên</option><option value="MANAGER">MANAGER - Quản lý</option><option value="ADMIN">ADMIN - Quản trị</option></select>
                  <p className="mt-2 text-xs text-[var(--fp-text-muted)]">Chỉ SUPER_ADMIN được cấp hoặc đổi vai trò.</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-[var(--fp-text-primary)] mb-1.5">Phòng ban</label>
                    <select
                      value={newDepartmentId}
                      onChange={e => {
                        const nextDeptId = e.target.value;
                        setNewDepartmentId(nextDeptId);
                        const validTeam = teams.find(t => t.id === newTeamId && t.departmentId === nextDeptId);
                        if (!validTeam) {
                          setNewTeamId('');
                        }
                      }}
                      className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                    >
                      <option value="">-- Chưa gán phòng ban --</option>
                      {departments.map(d => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-[var(--fp-text-primary)] mb-1.5">Đội ngũ (Team)</label>
                    <select
                      value={newTeamId}
                      onChange={e => setNewTeamId(e.target.value)}
                      disabled={!newDepartmentId}
                      className="w-full bg-[var(--fp-bg-card)] disabled:bg-[var(--fp-bg-elevated)] disabled:text-[var(--fp-text-muted)] border-none rounded-xl px-4 py-3 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none transition-colors"
                    >
                      <option value="">
                        {!newDepartmentId ? '-- Chọn phòng ban trước --' : '-- Không gán Team --'}
                      </option>
                      {teams
                        .filter(t => t.departmentId === newDepartmentId)
                        .map(t => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                    </select>
                  </div>
                </div>
                {createError && (
                  <div className="p-3 bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] text-[var(--fp-offline,#ef4444)] rounded-lg text-sm font-medium">
                    {createError}
                  </div>
                )}
                <div className="pt-2">
                  <button type="submit" className="w-full bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] text-white py-3 rounded-xl font-bold transition-all shadow-sm">
                    Tạo Tài Khoản
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetId && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--fp-bg-panel)] rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-[var(--fp-border)]">
            <div className="p-6 border-b border-[var(--fp-border)] flex justify-between items-center">
              <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Cấp lại mật khẩu</h3>
              <button onClick={() => { setResetId(null); setResetError(''); }} className="text-[var(--fp-text-muted)] hover:text-[var(--fp-text-secondary)]">
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            <div className="p-6">
              <p className="text-[var(--fp-text-muted)] text-sm mb-5 font-medium">
                Nhập mật khẩu mới cho tài khoản <strong className="text-[var(--fp-text-primary)]">{accounts.find(a => a.id === resetId)?.username}</strong>
              </p>
              <form onSubmit={handleResetPassword}>
                <div className="mb-4">
                  <LucianPasswordStrength
                    value={resetPasswordVal}
                    onChange={setResetPasswordVal}
                    label="Mật khẩu mới *"
                    placeholder="Nhập mật khẩu mới"
                    required
                    showRules={true}
                  />
                </div>
                {resetError && (
                  <div className="p-3 bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] text-[var(--fp-offline,#ef4444)] rounded-lg text-sm font-medium mb-4">
                    {resetError}
                  </div>
                )}
                <button type="submit" className="w-full bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] text-white py-3 rounded-xl font-bold transition-all shadow-sm">
                  Xác Nhận Đổi
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Data Retention Modal */}
      {retentionModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--fp-bg-panel)] rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-[var(--fp-border)]">
            <div className="p-6 border-b border-[var(--fp-border)] flex justify-between items-center">
              <h3 className="text-lg font-bold text-[var(--fp-text-primary)] flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[var(--fp-stale-bg,rgba(245,158,11,0.1))] text-[var(--fp-stale,#f59e0b)] flex items-center justify-center">
                  <Database size={16} strokeWidth={2.5} />
                </div>
                Dọn dẹp dữ liệu GPS
              </h3>
              <button
                onClick={() => {
                  setRetentionModalOpen(false);
                  setRetentionSuccess('');
                }}
                className="text-[var(--fp-text-muted)] hover:text-[var(--fp-text-secondary)] transition-colors"
              >
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            <div className="p-6">
              <p className="text-[var(--fp-text-muted)] text-sm mb-5 font-medium leading-relaxed">
                Xóa các bản ghi GPS cũ hơn khoảng thời gian chỉ định để giảm dung lượng lưu trữ cơ sở dữ liệu.
              </p>

              <div className="bg-[var(--fp-bg-card)] rounded-xl p-4 mb-6 border border-[var(--fp-border)]">
                <ul className="text-sm text-[var(--fp-text-secondary)] space-y-2">
                  <li className="flex items-start gap-2">
                    <span className="text-[var(--fp-text-muted)] mt-0.5">•</span>
                    Chỉ dữ liệu vị trí (GPS) cũ sẽ bị xóa vĩnh viễn.
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-[var(--fp-text-muted)] mt-0.5">•</span>
                    Tài khoản nhân viên, check-in, và điểm danh <strong className="text-[var(--fp-text-primary)]">không bị ảnh hưởng</strong>.
                  </li>
                </ul>
              </div>

              <form onSubmit={handleRetention}>
                <div className="mb-6">
                  <label className="block text-sm font-bold text-[var(--fp-text-primary)] mb-1.5">Số ngày giữ lại</label>
                  <div className="relative">
                    <input
                      type="number"
                      value={retentionDays}
                      onChange={e => {
                        setRetentionDays(e.target.value);
                        setRetentionError('');
                        setRetentionSuccess('');
                      }}
                      min="1"
                      className="w-full bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-xl px-4 py-3 pr-16 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-accent-subtle)] outline-none"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-[var(--fp-text-muted)] font-medium pointer-events-none">
                      ngày
                    </span>
                  </div>
                </div>

                {retentionError && (
                  <div className="p-3 bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] text-[var(--fp-offline,#ef4444)] rounded-lg text-sm font-medium mb-4">
                    {retentionError}
                  </div>
                )}

                {retentionSuccess && (
                  <div className="p-3 bg-green-50 text-green-700 rounded-lg text-sm font-medium mb-4 flex items-center gap-2">
                    <Check size={16} strokeWidth={3} />
                    {retentionSuccess}
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setRetentionModalOpen(false);
                      setRetentionSuccess('');
                    }}
                    className="flex-1 bg-[var(--fp-bg-elevated)] hover:bg-[rgba(255,255,255,0.1)] text-[var(--fp-text-primary)] py-3 rounded-xl font-bold transition-all"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={isDeleting}
                    className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white py-3 rounded-xl font-bold transition-all shadow-sm flex items-center justify-center gap-2"
                  >
                    {isDeleting ? 'Đang dọn dẹp...' : 'Dọn dẹp GPS'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Modal */}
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
    </div>
  );
}
