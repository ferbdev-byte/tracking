'use client';

import React, { type RefObject } from 'react';
import Link from 'next/link';
import { Building2, Check, Database, KeyRound, Lock, Power, Search, ShieldAlert, Trash2, UserPlus, Users } from '@/icons';
import { ASSIGNABLE_ROLE_OPTIONS, ROLE_FILTER_OPTIONS, STATUS_FILTER_OPTIONS, accountDepartmentTeam, accountInitials, formatViDate, isAdminLikeRole, resolveAvatarUrl, roleDisplayText, roleHint, type Account, type AccountsTab } from './accountsLogic';
import { ButtonTabs, tabPanelProps } from './ButtonTabs';
import { FormDrawer } from './FormDrawer';
import { ShiftPlansPanel } from './ShiftPlansPanel';
import { SitesPanel } from './SitesPanel';
import { CompanyWifiPanel } from './CompanyWifiPanel';
import './org.css';
import AccountAssignmentEditor from '@/components/AccountAssignmentEditor';
import { Chip } from '@/components/calm/Chip';
import { StateBlock } from '@/components/calm/StateBlock';
import { LucianInlineCopyPill } from '@/components/ui/LucianCodeCopyWidget';
import { LucianCustomSelect } from '@/components/ui/LucianCustomSelect';
import { LucianPasswordStrength } from '@/components/ui/LucianPasswordStrength';
import LucianPermissionMatrix from '@/components/ui/LucianPermissionMatrix';
import { LucianScheduleConflictResolver } from '@/components/ui/LucianScheduleConflictResolver';
import { LucianWeeklyAvailability } from '@/components/ui/LucianWeeklyAvailability';
import { type Department, type Team } from '@/lib/organizationApi';
import { accentFor, roleAccent } from '@/components/calm/accent';
import VisualGuide from '@/components/guide/VisualGuide';

export interface AccountsTableProps {
  /** Danh sách ĐÃ lọc (thứ tự `createdAt desc` từ API, không sort/phân trang). */
  accounts: Account[];
  totalCount: number;
  departments: Department[];
  teams: Team[];
  viewerRole: string | null;
  apiUrl: string;
  searchQuery: string;
  onSearchChange: (v: string) => void;
  filterRole: string;
  onFilterRoleChange: (v: string) => void;
  filterStatus: string;
  onFilterStatusChange: (v: string) => void;
  filterDept: string;
  onFilterDeptChange: (v: string) => void;
  onResetPassword: (acc: Account) => void;
  onToggleStatus: (acc: Account) => void;
  onDelete: (acc: Account) => void;
  onToggleTracking: (acc: Account) => void;
  onAssignmentSaved: () => void;
  tableBodyRef?: RefObject<HTMLTableSectionElement | null>;
}

/**
 * ORG-ACC · thanh công cụ + bảng tài khoản. Hành động dòng hiện trên MỌI dòng (kể cả dòng mình / SUPER_ADMIN / IT) —
 * nơi BE từ chối, thông báo lỗi trả về qua toast như hôm nay (RBAC-CROSS-CHECK §3: không ẩn nút).
 * Chỉ SUPER_ADMIN thấy cột "GPS Ngoài ca" và "Đổi phòng/đội" (FE/BE khớp — OA-089, OA-092).
 */
export function AccountsTable({
  accounts,
  totalCount,
  departments,
  teams,
  viewerRole,
  apiUrl,
  searchQuery,
  onSearchChange,
  filterRole,
  onFilterRoleChange,
  filterStatus,
  onFilterStatusChange,
  filterDept,
  onFilterDeptChange,
  onResetPassword,
  onToggleStatus,
  onDelete,
  onToggleTracking,
  onAssignmentSaved,
  tableBodyRef,
}: AccountsTableProps) {
  const isSuperAdmin = viewerRole === 'SUPER_ADMIN';

  return (
    <div className="calm-org-stack">
      <div className="calm-org-row" style={{ alignItems: 'flex-end' }}>
        <div className="calm-org-grow calm-org-search" style={{ flexBasis: 260 }}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="calm-org-input calm-org-input--search"
            aria-label="Tìm tài khoản"
            placeholder="Tìm tài khoản..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <LucianCustomSelect value={filterRole} onChange={onFilterRoleChange} options={ROLE_FILTER_OPTIONS} ariaLabel="Lọc theo vai trò" className="w-full md:w-44" />
        <LucianCustomSelect value={filterStatus} onChange={onFilterStatusChange} options={STATUS_FILTER_OPTIONS} ariaLabel="Lọc theo trạng thái" className="w-full md:w-44" />
        <LucianCustomSelect
          value={filterDept}
          onChange={onFilterDeptChange}
          options={[{ value: 'ALL', label: 'Tất cả Phòng ban' }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
          ariaLabel="Lọc theo phòng ban"
          className="w-full md:w-48"
        />
        <Chip tone="info" style={{ minHeight: 36, display: 'inline-flex', alignItems: 'center' }}>
          {accounts.length} Tài khoản
        </Chip>
      </div>

      <div className="calm-org-card" data-fp-motion="panel">
        <div className="calm-org-table-wrap">
          <table className="calm-org-table calm-org-table--accounts">
            <thead>
              <tr>
                <th scope="col">Tài khoản</th>
                <th scope="col">Phòng ban / Đội ngũ</th>
                <th scope="col">Vai trò</th>
                {isSuperAdmin && <th scope="col">GPS Ngoài ca</th>}
                <th scope="col">Trạng thái</th>
                <th scope="col">Ngày tạo</th>
                <th scope="col" style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody ref={tableBodyRef}>
              {accounts.map((acc) => {
                const { deptName, teamName } = accountDepartmentTeam(acc, departments, teams);
                return (
                  <tr key={acc.id} className="account-table-row">
                    <td>
                      <div className="calm-org-cell-user">
                        {acc.avatarUrl ? (
                          <img src={resolveAvatarUrl(apiUrl, acc.avatarUrl)} alt={acc.username} loading="lazy" decoding="async" className="calm-org-avatar-img" />
                        ) : (
                          <span className="calm-org-av calm-org-av--round calm-acc calm-acc-avatar" data-accent={accentFor(acc.username)} aria-hidden="true">{accountInitials(acc)}</span>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>{acc.fullName || acc.username}</div>
                          <div className="calm-org-pills">
                            {acc.employeeCode ? (
                              <LucianInlineCopyPill text={acc.employeeCode.toUpperCase()} displayLabel={`#${acc.employeeCode.toUpperCase()}`} tooltip="Sao chép mã nhân viên" />
                            ) : null}
                            <LucianInlineCopyPill text={acc.username} displayLabel={`@${acc.username}`} tooltip="Sao chép username" />
                          </div>
                        </div>
                      </div>
                    </td>

                    <td>
                      {!deptName && !teamName ? (
                        <span className="calm-org-cap">—</span>
                      ) : (
                        <div className="calm-org-deptcell">
                          {deptName && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
                              <Building2 size={14} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)' }} />
                              {deptName}
                            </span>
                          )}
                          {teamName && <Chip tone="mute">{teamName}</Chip>}
                        </div>
                      )}
                      {viewerRole === 'SUPER_ADMIN' && <AccountAssignmentEditor account={acc} departments={departments} teams={teams} onSaved={onAssignmentSaved} />}
                    </td>

                    <td>
                      {isAdminLikeRole(acc.role) ? (
                        <span className="calm-org-shield calm-acc calm-acc-chip" data-accent={roleAccent(acc.role)}>
                          <ShieldAlert size={12} aria-hidden="true" /> {roleDisplayText(acc.role)}
                        </span>
                      ) : (
                        <span className="calm-org-shield calm-org-shield--plain calm-acc calm-acc-chip" data-accent={roleAccent(acc.role)}>
                          <Users size={12} aria-hidden="true" /> {roleDisplayText(acc.role)}
                        </span>
                      )}
                    </td>

                    {isSuperAdmin && (
                      <td>
                        <button
                          type="button"
                          className="calm-btn calm-btn--sm calm-org-gps"
                          aria-pressed={!!acc.allowTrackingWithoutShift}
                          onClick={() => onToggleTracking(acc)}
                          title="Bật/Tắt theo dõi vị trí khi không có ca chấm công (trong khung giờ cho phép)"
                        >
                          {acc.allowTrackingWithoutShift ? 'BẬT' : 'TẮT'}
                        </button>
                      </td>
                    )}

                    <td>{acc.isActive ? <Chip tone="ok">Đang hoạt động</Chip> : <Chip tone="danger">Đã vô hiệu hóa</Chip>}</td>

                    <td className="calm-org-note calm-org-mono" style={{ whiteSpace: 'nowrap' }}>{formatViDate(acc.createdAt)}</td>

                    <td>
                      <div className="calm-org-row-actions">
                        <a href={`/employees/${acc.id}`} className="calm-btn calm-btn--sm calm-btn--icon" title="Hồ sơ nhân viên" aria-label={`Hồ sơ nhân viên ${acc.fullName || acc.username}`}>
                          <UserPlus size={16} aria-hidden="true" />
                        </a>
                        <button type="button" className="calm-btn calm-btn--sm calm-btn--icon" onClick={() => onResetPassword(acc)} title="Đổi mật khẩu" aria-label={`Đổi mật khẩu ${acc.username}`}>
                          <KeyRound size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="calm-btn calm-btn--sm calm-btn--icon"
                          onClick={() => onToggleStatus(acc)}
                          title={acc.isActive ? 'Vô hiệu hóa' : 'Kích hoạt'}
                          aria-label={`${acc.isActive ? 'Vô hiệu hóa' : 'Kích hoạt'} ${acc.username}`}
                        >
                          <Power size={16} aria-hidden="true" />
                        </button>
                        <button type="button" className="calm-btn calm-btn--sm calm-btn--icon calm-btn--danger" onClick={() => onDelete(acc)} title="Xóa tài khoản" aria-label={`Xóa tài khoản ${acc.username}`}>
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {accounts.length === 0 && (
                <tr>
                  <td colSpan={isSuperAdmin ? 7 : 6} style={{ padding: 32, textAlign: 'center', color: 'var(--calm-ink-muted)' }}>
                    Không tìm thấy tài khoản
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="calm-org-table-foot">
          <span className="calm-org-cap">Hiển thị {accounts.length} / {totalCount} tài khoản</span>
        </div>
      </div>
    </div>
  );
}

/* ── Thêm Nhân Viên Mới (OA-103…113): drawer; X đóng giữ nháp (không reset); cùng trường / validation ── */
export interface CreateAccountDrawerProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  departments: Department[];
  teams: Team[];
  username: string;
  onUsernameChange: (v: string) => void;
  fullName: string;
  onFullNameChange: (v: string) => void;
  password: string;
  onPasswordChange: (v: string) => void;
  employeeCode: string;
  onEmployeeCodeChange: (v: string) => void;
  role: string;
  onRoleChange: (v: string) => void;
  departmentId: string;
  onDepartmentChange: (v: string) => void;
  teamId: string;
  onTeamChange: (v: string) => void;
  error: string;
}

export function CreateAccountDrawer({
  open,
  onClose,
  onSubmit,
  departments,
  teams,
  username,
  onUsernameChange,
  fullName,
  onFullNameChange,
  password,
  onPasswordChange,
  employeeCode,
  onEmployeeCodeChange,
  role,
  onRoleChange,
  departmentId,
  onDepartmentChange,
  teamId,
  onTeamChange,
  error,
}: CreateAccountDrawerProps) {
  return (
    <FormDrawer
      open={open}
      onClose={onClose}
      title="Thêm Nhân Viên Mới"
      onSubmit={onSubmit}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <button type="button" className="calm-btn" onClick={onClose}>Đóng</button>
          <button type="submit" className="calm-btn calm-btn--primary">Tạo Tài Khoản</button>
        </>
      }
    >
      <div className="calm-org-grid-2">
        <label className="calm-org-field">
          <span className="calm-org-label">Username *</span>
          <input type="text" className="calm-org-input" value={username} onChange={(e) => onUsernameChange(e.target.value)} placeholder="nv_nguyenvan_a" autoComplete="off" required />
        </label>
        <label className="calm-org-field">
          <span className="calm-org-label">Họ và Tên</span>
          <input type="text" className="calm-org-input" value={fullName} onChange={(e) => onFullNameChange(e.target.value)} placeholder="Nguyễn Văn A" />
        </label>
      </div>
      <LucianPasswordStrength value={password} onChange={onPasswordChange} label="Mật khẩu khởi tạo *" placeholder="Nhập mật khẩu" required showRules={true} />
      <label className="calm-org-field" style={{ maxWidth: 240 }}>
        <span className="calm-org-label">Mã NV</span>
        <input type="text" className="calm-org-input" value={employeeCode} onChange={(e) => onEmployeeCodeChange(e.target.value)} style={{ textTransform: 'uppercase' }} />
      </label>
      <div className="calm-org-field">
        <label htmlFor="new-account-role" className="calm-org-label">Vai trò</label>
        <select id="new-account-role" className="calm-org-input" value={role} onChange={(e) => onRoleChange(e.target.value)} aria-describedby="new-account-role-hint">
          {ASSIGNABLE_ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <span id="new-account-role-hint" className="calm-org-cap">{roleHint(role)} Chỉ SUPER_ADMIN được cấp hoặc đổi vai trò.</span>
      </div>
      <div className="calm-org-grid-2">
        <label className="calm-org-field">
          <span className="calm-org-label">Phòng ban</span>
          <select className="calm-org-input" value={departmentId} onChange={(e) => onDepartmentChange(e.target.value)}>
            <option value="">-- Chưa gán phòng ban --</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </label>
        <label className="calm-org-field">
          <span className="calm-org-label">Đội ngũ (Team)</span>
          <select className="calm-org-input" value={teamId} onChange={(e) => onTeamChange(e.target.value)} disabled={!departmentId}>
            <option value="">{!departmentId ? '-- Chọn phòng ban trước --' : '-- Không gán Team --'}</option>
            {teams
              .filter((t) => t.departmentId === departmentId)
              .map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
          </select>
        </label>
      </div>
      {error && <div className="calm-org-alert calm-org-alert--danger" role="alert">{error}</div>}
    </FormDrawer>
  );
}

/* ── Cấp lại mật khẩu (OA-097): drawer; lỗi cố định; thành công → toast chung (OA-119) ── */
export interface ResetPasswordDrawerProps {
  open: boolean;
  username: string;
  value: string;
  onChange: (v: string) => void;
  error: string;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

export function ResetPasswordDrawer({ open, username, value, onChange, error, onSubmit, onClose }: ResetPasswordDrawerProps) {
  return (
    <FormDrawer
      open={open}
      onClose={onClose}
      title="Cấp lại mật khẩu"
      onSubmit={onSubmit}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <button type="button" className="calm-btn" onClick={onClose}>Hủy</button>
          <button type="submit" className="calm-btn calm-btn--primary">Xác Nhận Đổi</button>
        </>
      }
    >
      <p className="calm-org-note" style={{ margin: 0 }}>
        Nhập mật khẩu mới cho tài khoản <strong style={{ color: 'var(--calm-ink)' }}>{username}</strong>
      </p>
      <LucianPasswordStrength value={value} onChange={onChange} label="Mật khẩu mới *" placeholder="Nhập mật khẩu mới" required showRules={true} />
      {error && <div className="calm-org-alert calm-org-alert--danger" role="alert">{error}</div>}
    </FormDrawer>
  );
}

export interface RetentionPanelProps {
  onOpen: () => void;
  drawer: {
    open: boolean;
    days: string;
    error: string;
    success: string;
    isDeleting: boolean;
    onDaysChange: (v: string) => void;
    onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
    onClose: () => void;
  };
}

/**
 * Tab "Lưu trữ dữ liệu" (OA-114/115, ẨN THEO QUYỀN · UI khóa như hôm nay): thẻ "Bảo trì dữ liệu (Data Retention)" + "Dọn dẹp GPS cũ"
 * mở drawer với cùng form / validation; `fetch` vẫn bị comment ở trang → luôn báo "đang được khóa tạm thời".
 */
export function RetentionPanel({ onOpen, drawer }: RetentionPanelProps) {
  return (
    <>
      <section className="calm-org-card calm-org-card--pad calm-org-stack" aria-labelledby="h-retention" style={{ maxWidth: 760 }} data-fp-motion="panel">
        <div className="calm-org-row">
          <h3 id="h-retention" className="calm-org-h3 calm-org-grow" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Database size={18} aria-hidden="true" style={{ color: 'var(--calm-warning-text)' }} />
            Bảo trì dữ liệu (Data Retention)
          </h3>
          <Chip tone="mute">
            <span className="calm-org-lock"><Lock size={12} aria-hidden="true" /> UI khóa</span>
          </Chip>
        </div>
        <p className="calm-org-note" style={{ margin: 0 }}>Xóa lịch sử location và attendance cũ để giảm tải database.</p>
        <div>
          <button type="button" className="calm-btn calm-btn--danger" onClick={onOpen}>Dọn dẹp GPS cũ</button>
        </div>
      </section>

      <FormDrawer
        open={drawer.open}
        onClose={drawer.onClose}
        title="Dọn dẹp dữ liệu GPS"
        onSubmit={drawer.onSubmit}
        footer={
          <>
            <span style={{ flex: 1 }} />
            <button type="button" className="calm-btn" onClick={drawer.onClose}>Hủy bỏ</button>
            <button type="submit" className="calm-btn calm-btn--danger-solid" disabled={drawer.isDeleting}>
              {drawer.isDeleting ? 'Đang dọn dẹp...' : 'Dọn dẹp GPS'}
            </button>
          </>
        }
      >
        <p className="calm-org-note" style={{ margin: 0 }}>Xóa các bản ghi GPS cũ hơn khoảng thời gian chỉ định để giảm dung lượng lưu trữ cơ sở dữ liệu.</p>
        <ul className="calm-org-note" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Chỉ dữ liệu vị trí (GPS) cũ sẽ bị xóa vĩnh viễn.</li>
          <li>
            Tài khoản nhân viên, check-in, và điểm danh <strong style={{ color: 'var(--calm-ink)' }}>không bị ảnh hưởng</strong>.
          </li>
        </ul>
        <label className="calm-org-field" style={{ maxWidth: 240 }}>
          <span className="calm-org-label">Số ngày giữ lại</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="number" className="calm-org-input" value={drawer.days} onChange={(e) => drawer.onDaysChange(e.target.value)} min="1" />
            <span className="calm-org-note">ngày</span>
          </span>
        </label>
        {drawer.error && <div className="calm-org-alert calm-org-alert--danger" role="alert">{drawer.error}</div>}
        {drawer.success && (
          <div className="calm-org-alert calm-org-alert--ok" role="status" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Check size={16} aria-hidden="true" />
            {drawer.success}
          </div>
        )}
      </FormDrawer>
    </>
  );
}

export interface AccountsPageViewProps {
  motionScope?: RefObject<HTMLDivElement | null>;
  accounts: Account[];
  filteredAccounts: Account[];
  departments: Department[];
  teams: Team[];
  viewerRole: string | null;
  apiUrl: string;
  loading: boolean;
  error: string;
  isForbidden: boolean;
  activeTab: AccountsTab;
  onTabChange: (tab: AccountsTab) => void;
  onRetry: () => void;
  onOpenCreate: () => void;
  table: Omit<AccountsTableProps, 'accounts' | 'totalCount' | 'departments' | 'teams' | 'viewerRole' | 'apiUrl'>;
  createDrawer: Omit<CreateAccountDrawerProps, 'departments' | 'teams'>;
  resetDrawer: ResetPasswordDrawerProps;
  retention: RetentionPanelProps;
  /** OA-135 (B116 sửa): người đang xem lịch ca, chọn ở ô "Nhân viên"; mặc định người đầu danh sách. */
  scheduleUserId?: string;
  scheduleEmployeeName: string;
  onScheduleUserChange: (userId: string) => void;
}

const TAB_PREFIX = 'acc';

/**
 * ORG-ACC · Tài khoản (Calm Enterprise). Thuần (props → markup) để test bằng react-dom/server;
 * state + handler + fetch nằm ở `src/app/accounts/page.tsx`.
 */
export function AccountsPageView({
  motionScope,
  accounts,
  filteredAccounts,
  departments,
  teams,
  viewerRole,
  apiUrl,
  loading,
  error,
  isForbidden,
  activeTab,
  onTabChange,
  onRetry,
  onOpenCreate,
  table,
  createDrawer,
  resetDrawer,
  retention,
  scheduleUserId,
  scheduleEmployeeName,
  onScheduleUserChange,
}: AccountsPageViewProps) {
  return (
    <div ref={motionScope} data-fp-motion-scope className="calm-org-page">
      <div className="calm-org-main">
        <div className="calm-org-head">
          <div className="calm-org-head-text">
            <h1 className="calm-org-h1">Tài khoản &amp; Phân quyền</h1>
            <div className="calm-org-sub">Tài khoản nhân sự, vai trò và quyền truy cập</div>
          </div>
          <div className="calm-org-actions">
            <VisualGuide area="accounts" section={activeTab.toLowerCase()} />
            {activeTab === 'ACCOUNTS' && viewerRole === 'SUPER_ADMIN' && (
              <button type="button" className="calm-btn calm-btn--primary" onClick={onOpenCreate}>
                <UserPlus size={16} aria-hidden="true" />
                Thêm Nhân Viên
              </button>
            )}
          </div>
        </div>

        <ButtonTabs<AccountsTab>
          idPrefix={TAB_PREFIX}
          ariaLabel="Điều hướng danh mục tài khoản và ca trực"
          activeTab={activeTab}
          onChange={onTabChange}
          tabs={[
            { id: 'ACCOUNTS', label: 'Tài khoản', count: accounts.length },
            { id: 'PERMISSIONS', label: 'Ma trận quyền' },
            { id: 'SCHEDULE', label: 'Lịch ca & Giờ rảnh' },
            { id: 'RETENTION', label: 'Lưu trữ dữ liệu', icon: Lock },
          ]}
        />

        {activeTab === 'ACCOUNTS' && (
          <div {...tabPanelProps(TAB_PREFIX, 'ACCOUNTS')} className="calm-org-stack">
            {isForbidden ? (
              <StateBlock
                kind="forbidden"
                title="Không có quyền (403)"
                message={
                  <>
                    <p style={{ margin: 0 }}>
                      Vai trò {viewerRole ?? 'hiện tại'} không có quyền <code>users.manage</code> để xem danh sách tài khoản (<code>GET /admin/accounts</code>).
                    </p>
                    <p style={{ margin: '8px 0 0' }}>
                      <Link href="/" className="calm-btn calm-btn--sm">Về Bảng điều khiển</Link>
                    </p>
                  </>
                }
                actionLabel="Kiểm tra lại quyền"
                onAction={onRetry}
              />
            ) : loading ? (
              <StateBlock kind="loading" title="Đang tải danh sách tài khoản" lines={5} />
            ) : error ? (
              <StateBlock kind="error" title="Lỗi tải dữ liệu" message={error} actionLabel="Thử lại" onAction={onRetry} />
            ) : (
              <AccountsTable
                accounts={filteredAccounts}
                totalCount={accounts.length}
                departments={departments}
                teams={teams}
                viewerRole={viewerRole}
                apiUrl={apiUrl}
                {...table}
              />
            )}
          </div>
        )}

        {activeTab === 'PERMISSIONS' && (
          <div {...tabPanelProps(TAB_PREFIX, 'PERMISSIONS')}>
            <LucianPermissionMatrix />
          </div>
        )}

        {activeTab === 'SCHEDULE' && (
          <div {...tabPanelProps(TAB_PREFIX, 'SCHEDULE')} className="calm-org-schedule">
            <div style={{ flexBasis: '100%' }}>
              <ShiftPlansPanel accounts={accounts} teams={teams} departments={departments} />
            </div>
            <div style={{ flexBasis: '100%' }}>
              <SitesPanel accounts={accounts} />
            </div>
            <div style={{ flexBasis: '100%' }}>
              <CompanyWifiPanel />
            </div>
            <div style={{ flexBasis: '100%' }}>
              <span className="calm-org-label">Nhân viên</span>
              <LucianCustomSelect
                value={scheduleUserId ?? ''}
                onChange={onScheduleUserChange}
                options={accounts.map((a) => ({ value: a.id, label: a.fullName || a.username }))}
                ariaLabel="Chọn nhân viên để xem lịch ca"
                className="w-full md:w-72"
              />
            </div>
            <div>
              <LucianWeeklyAvailability userId={scheduleUserId} employeeName={scheduleEmployeeName} />
            </div>
            <div>
              <LucianScheduleConflictResolver userId={scheduleUserId} />
            </div>
          </div>
        )}

        {activeTab === 'RETENTION' && (
          <div {...tabPanelProps(TAB_PREFIX, 'RETENTION')}>
            <RetentionPanel {...retention} />
          </div>
        )}
      </div>

      <CreateAccountDrawer departments={departments} teams={teams} {...createDrawer} />
      <ResetPasswordDrawer {...resetDrawer} />
    </div>
  );
}

export default AccountsPageView;
