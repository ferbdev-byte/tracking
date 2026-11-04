'use client';

import React, { type RefObject } from 'react';
import Link from 'next/link';
import { Building2, ChevronRight, Edit2, FolderTree, Layers, Plus, RefreshCw, Search, ShieldCheck, Trash2, UserPlus, Users, UserCheck, History } from 'lucide-react';
import { ORG_SOURCES, ORG_SOURCE_LABEL, assigneeInitials, candidateOptionLabel, departmentInitials, describeAssignment, filterDepartments, formatViDate, getTeamsForDepartment, getUsersForDepartment, getUsersForTeam, isDepartmentExpanded, managerNamesForDepartment, managerNamesForTeam, sourceStateLabel, sourceStateTone, userTeamLabel, type OrgSourceStatus } from './organizationLogic';
import { Chip } from '@/components/calm/Chip';
import { ButtonTabs, tabPanelProps } from '@/components/calm/org/ButtonTabs';
import { FormDrawer } from '@/components/calm/org/FormDrawer';
import '@/components/calm/org/org.css';
import { StateBlock } from '@/components/calm/StateBlock';
import { type AccountOption, type Department, type ManagerAssignment, type Organization, type Team } from '@/lib/organizationApi';
import { accentFor } from '@/components/calm/accent';

export type StructureViewMode = 'tree' | '3d';

export interface OrganizationStructureTabProps {
  departments: Department[];
  teams: Team[];
  users: AccountOption[];
  managerAssignments: ManagerAssignment[];
  unitSearch: string;
  onUnitSearchChange: (value: string) => void;
  viewMode: StructureViewMode;
  onViewModeChange: (mode: StructureViewMode) => void;
  expanded: Record<string, boolean>;
  onToggleDept: (deptId: string) => void;
  /** `<Organization3DGraph …/>` do trang tạo (lazy); chỉ mount khi viewMode === '3d'. */
  graph3d: React.ReactNode;
  onCreateDept: () => void;
  onEditDept: (dept: Department) => void;
  onDeleteDept: (dept: Department) => void;
  onCreateTeam: (deptId?: string) => void;
  onEditTeam: (team: Team) => void;
  onDeleteTeam: (team: Team) => void;
}

/** Tab "Cấu trúc" của ORG-ST: ô tìm, chuyển dạng xem (cây mặc định · 3D tùy chọn), "Thêm Phòng Ban", cây phòng/đội/nhân sự. */
export function OrganizationStructureTab({
  departments,
  teams,
  users,
  managerAssignments,
  unitSearch,
  onUnitSearchChange,
  viewMode,
  onViewModeChange,
  expanded,
  onToggleDept,
  graph3d,
  onCreateDept,
  onEditDept,
  onDeleteDept,
  onCreateTeam,
  onEditTeam,
  onDeleteTeam,
}: OrganizationStructureTabProps) {
  const visibleDepartments = filterDepartments(departments, teams, users, unitSearch);

  return (
    <div className="calm-org-stack">
      <div className="calm-org-row">
        <div className="calm-org-grow calm-org-search" style={{ flexBasis: 280 }}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="calm-org-input calm-org-input--search"
            aria-label="Tìm phòng ban, đội nhóm hoặc nhân sự"
            placeholder="Tìm phòng ban, đội nhóm, nhân sự…"
            value={unitSearch}
            onChange={(e) => onUnitSearchChange(e.target.value)}
          />
        </div>
        <div className="calm-org-seg" role="group" aria-label="Chuyển dạng xem">
          <button type="button" aria-pressed={viewMode === 'tree'} onClick={() => onViewModeChange('tree')}>
            <FolderTree size={14} aria-hidden="true" />
            Cấu trúc
          </button>
          <button type="button" aria-pressed={viewMode === '3d'} onClick={() => onViewModeChange('3d')}>
            <Layers size={14} aria-hidden="true" />
            Sơ đồ 3D <span className="calm-org-cap">(tùy chọn)</span>
          </button>
        </div>
        <button type="button" className="calm-btn calm-btn--primary" onClick={onCreateDept}>
          <Plus size={16} aria-hidden="true" />
          Thêm Phòng Ban
        </button>
      </div>

      {viewMode === '3d' ? (
        <section className="calm-org-card calm-org-3d" aria-label="Sơ đồ không gian 3D">
          <div className="calm-org-row calm-org-row--between">
            <h3 className="calm-org-h3">Sơ đồ không gian 3D</h3>
            <span className="calm-org-cap">Bấm quả cầu phòng để sửa phòng ban, quả cầu đội để sửa đội ngũ</span>
          </div>
          {graph3d}
        </section>
      ) : departments.length === 0 ? (
        <div className="calm-org-card calm-org-empty" data-fp-motion="panel">
          <div className="calm-org-empty-title">Chưa có phòng ban nào</div>
          <p className="calm-org-note" style={{ margin: 0, maxWidth: 520 }}>
            Bắt đầu bằng cách tạo các phòng ban để phân loại nhân sự và đội ngũ trong tổ chức của bạn.
          </p>
          <button type="button" className="calm-btn calm-btn--primary" onClick={onCreateDept}>
            Tạo Phòng Ban Đầu Tiên
          </button>
        </div>
      ) : (
        <div className="calm-org-tree">
          {visibleDepartments.length === 0 && (
            <div className="calm-org-card calm-org-empty" style={{ padding: '32px 24px' }}>
              <div style={{ fontWeight: 600 }}>Không tìm thấy đơn vị phù hợp.</div>
              <button type="button" className="calm-btn calm-btn--sm" onClick={() => onUnitSearchChange('')}>
                Xóa tìm kiếm
              </button>
            </div>
          )}
          {visibleDepartments.map((dept) => {
            const deptTeams = getTeamsForDepartment(teams, dept.id);
            const deptUsers = getUsersForDepartment(users, dept.id);
            const open = isDepartmentExpanded(expanded, dept.id, unitSearch);
            const bodyId = `org-dept-${dept.id}`;
            return (
              <div key={dept.id} className="calm-org-dept" data-fp-motion="panel">
                <div className="calm-org-dhead">
                  <button
                    type="button"
                    className="calm-org-rowbtn"
                    aria-expanded={open}
                    aria-controls={bodyId}
                    onClick={() => onToggleDept(dept.id)}
                  >
                    <span className={`calm-org-chev${open ? ' on' : ''}`} aria-hidden="true">
                      <ChevronRight size={18} />
                    </span>
                    <span className="calm-org-av calm-acc calm-acc-avatar" data-accent={accentFor(dept.name)} aria-hidden="true">
                      {departmentInitials(dept.name)}
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span className="calm-org-dept-name">{dept.name}</span>
                      <Chip tone="mute">
                        {deptTeams.length} Đội ngũ • {deptUsers.length} Nhân sự
                      </Chip>
                      <span className="calm-org-cap" style={{ display: 'block', marginTop: 2 }}>
                        Mở phòng để xem đội và nhân sự
                      </span>
                    </span>
                  </button>
                  <div className="calm-org-dhead-actions">
                    <button
                      type="button"
                      className="calm-btn calm-btn--sm"
                      onClick={() => onCreateTeam(dept.id)}
                      title="Thêm đội ngũ vào phòng ban này"
                      aria-label="Thêm đội ngũ vào phòng ban này"
                    >
                      <Plus size={14} aria-hidden="true" />
                      Thêm Team
                    </button>
                    <button
                      type="button"
                      className="calm-btn calm-btn--sm calm-btn--icon"
                      onClick={() => onEditDept(dept)}
                      title="Sửa tên phòng ban"
                      aria-label="Sửa tên phòng ban"
                    >
                      <Edit2 size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="calm-btn calm-btn--sm calm-btn--icon calm-btn--danger"
                      onClick={() => onDeleteDept(dept)}
                      title="Xóa phòng ban"
                      aria-label="Xóa phòng ban"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {open && (
                  <div id={bodyId} className="calm-org-dbody">
                    <div className="calm-org-note">
                      Phụ trách phòng: <strong>{managerNamesForDepartment(managerAssignments, dept.id)}</strong>
                    </div>
                    <details className="calm-org-details">
                      <summary>Xem {deptUsers.length} nhân sự trong phòng</summary>
                      <ul className="calm-org-staff">
                        {deptUsers.map((u) => (
                          <li key={u.id}>
                            <span style={{ display: 'block', fontWeight: 500 }}>{u.fullName || u.username}</span>
                            <span className="calm-org-cap">{userTeamLabel(u, teams)}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                    {deptTeams.length === 0 ? (
                      <div className="calm-org-empty-dashed">
                        <div>Phòng ban này chưa có đội ngũ (Team) nào.</div>
                        <button type="button" className="calm-btn calm-btn--sm" onClick={() => onCreateTeam(dept.id)}>
                          + Thêm đội ngũ đầu tiên
                        </button>
                      </div>
                    ) : (
                      <div className="calm-org-teams">
                        {deptTeams.map((team) => (
                          <div key={team.id} className="calm-org-team">
                            <span className="calm-org-av calm-org-av--muted" aria-hidden="true">
                              {departmentInitials(team.name)}
                            </span>
                            <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                              <div style={{ fontWeight: 600 }}>{team.name}</div>
                              <div className="calm-org-cap">
                                Phụ trách: {managerNamesForTeam(managerAssignments, team.id)} · {getUsersForTeam(users, team.id).length} nhân sự
                              </div>
                            </div>
                            <button
                              type="button"
                              className="calm-btn calm-btn--sm calm-btn--icon"
                              onClick={() => onEditTeam(team)}
                              title="Sửa tên đội ngũ"
                              aria-label="Sửa tên đội ngũ"
                            >
                              <Edit2 size={14} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="calm-btn calm-btn--sm calm-btn--icon calm-btn--danger"
                              onClick={() => onDeleteTeam(team)}
                              title="Xóa đội ngũ"
                              aria-label="Xóa đội ngũ"
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          </div>
                        ))}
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
  );
}

export interface OrganizationManagersTabProps {
  managerAssignments: ManagerAssignment[];
  onAssign: () => void;
  onRevoke: (assignment: ManagerAssignment) => void;
}

/** Tab "Người phụ trách" của ORG-ST: tiêu đề + mô tả, "Gán người phụ trách", bảng phân công (không sort/lọc/phân trang). */
export function OrganizationManagersTab({ managerAssignments, onAssign, onRevoke }: OrganizationManagersTabProps) {
  return (
    <div className="calm-org-stack">
      <div className="calm-org-row calm-org-row--between">
        <div className="calm-org-grow">
          <h3 className="calm-org-h3">Người phụ trách &amp; Phạm vi</h3>
          <div className="calm-org-note">Chọn người phụ trách một phòng ban hoặc một đội nhóm. Mỗi phân công chỉ áp dụng cho một phạm vi.</div>
        </div>
        <button type="button" className="calm-btn calm-btn--primary" onClick={onAssign}>
          <UserPlus size={16} aria-hidden="true" />
          Gán người phụ trách
        </button>
      </div>

      {managerAssignments.length === 0 ? (
        <div className="calm-org-card calm-org-empty" data-fp-motion="panel">
          <div className="calm-org-empty-title">Chưa có phân công quản lý nào</div>
          <p className="calm-org-note" style={{ margin: 0, maxWidth: 560 }}>
            Chỉ định các Quản lý phụ trách từng Phòng ban hoặc Đội ngũ để họ có thẩm quyền xem dữ liệu GPS, báo cáo và phê duyệt của nhân viên trực thuộc.
          </p>
          <button type="button" className="calm-btn calm-btn--primary" onClick={onAssign}>
            Tạo Phân Công Đầu Tiên
          </button>
        </div>
      ) : (
        <div className="calm-org-card calm-org-table-wrap" data-fp-motion="panel">
          <table className="calm-org-table calm-org-table--managers">
            <thead>
              <tr>
                <th scope="col">Người phụ trách</th>
                <th scope="col">Loại Phạm Vi (Scope)</th>
                <th scope="col">Phạm vi được phân công</th>
                <th scope="col">Ngày thiết lập</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {managerAssignments.map((assignment) => {
                const { isDeptScope, scopeLabel, targetName, targetId } = describeAssignment(assignment);
                return (
                  <tr key={assignment.id}>
                    <td>
                      <div className="calm-org-cell-user">
                        <span className="calm-org-av calm-org-av--round calm-acc calm-acc-avatar" data-accent={accentFor(assignment.user?.username || assignment.user?.fullName)} aria-hidden="true">
                          {assigneeInitials(assignment.user)}
                        </span>
                        <div>
                          <div style={{ fontWeight: 600 }}>{assignment.user?.fullName || assignment.user?.username}</div>
                          <div className="calm-org-cap">@{assignment.user?.username}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Chip tone={isDeptScope ? 'info' : 'warn'}>
                        {isDeptScope ? <Building2 size={12} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} /> : <Layers size={12} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />}
                        {scopeLabel}
                      </Chip>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{targetName}</div>
                      <div className="calm-org-cap calm-org-mono" style={{ fontSize: 11 }}>ID: {targetId}</div>
                    </td>
                    <td className="calm-org-note">{formatViDate(assignment.createdAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="calm-btn calm-btn--sm calm-btn--danger"
                        onClick={() => onRevoke(assignment)}
                        title="Thu hồi quyền quản lý"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        Hủy phân công
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── 1. Đổi Tên Tổ Chức (OA-062) ── */
export interface OrgNameDrawerProps {
  open: boolean;
  name: string;
  saving: boolean;
  error: string;
  onNameChange: (v: string) => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

export function OrgNameDrawer({ open, name, saving, error, onNameChange, onSubmit, onClose }: OrgNameDrawerProps) {
  return (
    <FormDrawer
      open={open}
      onClose={onClose}
      title="Đổi Tên Tổ Chức"
      onSubmit={onSubmit}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <button type="button" className="calm-btn" onClick={onClose}>Hủy</button>
          <button type="submit" className="calm-btn calm-btn--primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu Thay Đổi'}
          </button>
        </>
      }
    >
      <label className="calm-org-field">
        <span className="calm-org-label">Tên Tổ Chức *</span>
        <input
          type="text"
          className="calm-org-input"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Ví dụ: Công ty Cổ phần Tracking Sys"
        />
      </label>
      {error && <div className="calm-org-alert calm-org-alert--danger" role="alert">{error}</div>}
    </FormDrawer>
  );
}

/* ── 2. Phòng ban: tạo / sửa (OA-063) ── */
export interface DepartmentDrawerProps {
  open: boolean;
  editing: Department | null;
  name: string;
  saving: boolean;
  error: string;
  onNameChange: (v: string) => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

export function DepartmentDrawer({ open, editing, name, saving, error, onNameChange, onSubmit, onClose }: DepartmentDrawerProps) {
  return (
    <FormDrawer
      open={open}
      onClose={onClose}
      title={editing ? 'Chỉnh Sửa Phòng Ban' : 'Thêm Phòng Ban Mới'}
      onSubmit={onSubmit}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <button type="button" className="calm-btn" onClick={onClose}>Hủy</button>
          <button type="submit" className="calm-btn calm-btn--primary" disabled={saving}>
            {saving ? 'Đang lưu...' : editing ? 'Cập Nhật' : 'Tạo Mới'}
          </button>
        </>
      }
    >
      <label className="calm-org-field">
        <span className="calm-org-label">Tên Phòng Ban *</span>
        <input
          type="text"
          className="calm-org-input"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Ví dụ: Phòng Kỹ Thuật, Phòng Kinh Doanh..."
        />
      </label>
      {error && <div className="calm-org-alert calm-org-alert--danger" role="alert">{error}</div>}
    </FormDrawer>
  );
}

/* ── 3. Đội ngũ: tạo / sửa (OA-064) ── */
export interface TeamDrawerProps {
  open: boolean;
  editing: Team | null;
  departments: Department[];
  deptId: string;
  name: string;
  saving: boolean;
  error: string;
  onDeptChange: (v: string) => void;
  onNameChange: (v: string) => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

export function TeamDrawer({ open, editing, departments, deptId, name, saving, error, onDeptChange, onNameChange, onSubmit, onClose }: TeamDrawerProps) {
  return (
    <FormDrawer
      open={open}
      onClose={onClose}
      title={editing ? 'Chỉnh Sửa Đội Ngũ' : 'Thêm Đội Ngũ Mới'}
      onSubmit={onSubmit}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <button type="button" className="calm-btn" onClick={onClose}>Hủy</button>
          <button type="submit" className="calm-btn calm-btn--primary" disabled={saving}>
            {saving ? 'Đang lưu...' : editing ? 'Cập Nhật' : 'Tạo Đội Ngũ'}
          </button>
        </>
      }
    >
      <label className="calm-org-field">
        <span className="calm-org-label">Phòng Ban Trực Thuộc *</span>
        {editing ? (
          <input
            type="text"
            className="calm-org-input"
            readOnly
            aria-readonly="true"
            value={departments.find((d) => d.id === editing.departmentId)?.name || editing.departmentId}
          />
        ) : (
          <select className="calm-org-input" value={deptId} onChange={(e) => onDeptChange(e.target.value)}>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        )}
      </label>
      <label className="calm-org-field">
        <span className="calm-org-label">Tên Đội Ngũ (Team Name) *</span>
        <input
          type="text"
          className="calm-org-input"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Ví dụ: Team Alpha, Team Mobile..."
        />
      </label>
      {error && <div className="calm-org-alert calm-org-alert--danger" role="alert">{error}</div>}
    </FormDrawer>
  );
}

/* ── 4. Gán người phụ trách (OA-065…069) ── */
export interface AssignManagerDrawerProps {
  open: boolean;
  candidateUsers: AccountOption[];
  departments: Department[];
  teams: Team[];
  userId: string;
  scopeType: 'department' | 'team';
  deptId: string;
  teamId: string;
  saving: boolean;
  error: string;
  onUserChange: (v: string) => void;
  onScopeChange: (v: 'department' | 'team') => void;
  /** Phạm vi phòng: chỉ đổi phòng (không chạm assignTeamId — OA-067 giữ nguyên). */
  onDeptChange: (v: string) => void;
  /** Phạm vi đội: "Lọc Theo Phòng Ban" — đổi phòng rồi reset đội về đội đầu (OA-068). */
  onTeamFilterDeptChange: (v: string) => void;
  onTeamChange: (v: string) => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

export function AssignManagerDrawer({
  open,
  candidateUsers,
  departments,
  teams,
  userId,
  scopeType,
  deptId,
  teamId,
  saving,
  error,
  onUserChange,
  onScopeChange,
  onDeptChange,
  onTeamFilterDeptChange,
  onTeamChange,
  onSubmit,
  onClose,
}: AssignManagerDrawerProps) {
  const availableTeams = deptId ? teams.filter((t) => t.departmentId === deptId) : teams;
  const locked = saving || (scopeType === 'team' && availableTeams.length === 0);
  return (
    <FormDrawer
      open={open}
      onClose={onClose}
      title="Gán người phụ trách"
      onSubmit={onSubmit}
      footer={
        <>
          <span style={{ flex: 1 }} />
          <button type="button" className="calm-btn" onClick={onClose}>Hủy</button>
          <button type="submit" className="calm-btn calm-btn--primary" disabled={locked}>
            {saving ? 'Đang phân công...' : 'Xác Nhận'}
          </button>
        </>
      }
    >
      <label className="calm-org-field">
        <span className="calm-org-label">Nhân Sự Được Phân Công *</span>
        <select className="calm-org-input" value={userId} onChange={(e) => onUserChange(e.target.value)}>
          {candidateUsers.map((u) => (
            <option key={u.id} value={u.id}>{candidateOptionLabel(u)}</option>
          ))}
        </select>
      </label>

      <fieldset className="calm-org-fieldset">
        <legend className="calm-org-label">Loại Phạm Vi Quản Lý (Scope Type) *</legend>
        <label className="calm-org-radio">
          <input type="radio" name="scopeType" value="department" checked={scopeType === 'department'} onChange={() => onScopeChange('department')} />
          <span>
            <strong>Phòng ban</strong>
            <span className="calm-org-cap" style={{ display: 'block' }}>Toàn bộ phòng</span>
          </span>
        </label>
        <label className="calm-org-radio">
          <input type="radio" name="scopeType" value="team" checked={scopeType === 'team'} onChange={() => onScopeChange('team')} />
          <span>
            <strong>Đội ngũ (Team)</strong>
            <span className="calm-org-cap" style={{ display: 'block' }}>Một đội cụ thể</span>
          </span>
        </label>
      </fieldset>

      {scopeType === 'department' && (
        <label className="calm-org-field">
          <span className="calm-org-label">Chọn Phòng Ban Quản Lý *</span>
          <select className="calm-org-input" value={deptId} onChange={(e) => onDeptChange(e.target.value)}>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </label>
      )}

      {scopeType === 'team' && (
        <>
          <label className="calm-org-field">
            <span className="calm-org-label">Lọc Theo Phòng Ban</span>
            <select className="calm-org-input" value={deptId} onChange={(e) => onTeamFilterDeptChange(e.target.value)}>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>
          <div className="calm-org-field">
            <span className="calm-org-label">Chọn Đội Ngũ (Team) *</span>
            {availableTeams.length === 0 ? (
              <div className="calm-org-alert calm-org-alert--warn" role="status">
                Phòng ban này hiện chưa có đội ngũ nào. Vui lòng tạo Team trước hoặc chọn phòng ban khác.
              </div>
            ) : (
              <select className="calm-org-input" aria-label="Chọn Đội Ngũ (Team)" value={teamId} onChange={(e) => onTeamChange(e.target.value)}>
                {availableTeams.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            )}
          </div>
        </>
      )}

      {error && <div className="calm-org-alert calm-org-alert--danger" role="alert">{error}</div>}
    </FormDrawer>
  );
}

export type OrganizationTab = 'structure' | 'managers';

export interface OrganizationPageViewProps {
  motionScope?: RefObject<HTMLDivElement | null>;
  organization: Organization | null;
  departments: Department[];
  teams: Team[];
  managerAssignments: ManagerAssignment[];
  candidateUsers: AccountOption[];
  loading: boolean;
  pageError: string | null;
  isForbidden: boolean;
  viewerRole: string | null;
  sourceStatus: OrgSourceStatus;
  syncedAt: string | null;
  activeTab: OrganizationTab;
  onTabChange: (tab: OrganizationTab) => void;
  /** `<OrganizationGuide section={activeTab} />` do trang tạo (id hướng dẫn theo tab; đổi tab thì đóng). */
  guide: React.ReactNode;
  onRefresh: () => void;
  onEditOrg: () => void;
  structure: Omit<OrganizationStructureTabProps, 'departments' | 'teams' | 'users' | 'managerAssignments'>;
  onAssignManager: () => void;
  onRevokeAssignment: (assignment: ManagerAssignment) => void;
  orgDrawer: OrgNameDrawerProps;
  deptDrawer: DepartmentDrawerProps;
  teamDrawer: Omit<TeamDrawerProps, 'departments'>;
  assignDrawer: Omit<AssignManagerDrawerProps, 'candidateUsers' | 'departments' | 'teams'>;
}

const TAB_PREFIX = 'org';

/**
 * ORG-ST · Phòng ban & Đội nhóm (Calm Enterprise). Thuần (props → markup) để test bằng react-dom/server;
 * state + handler + fetch nằm ở `src/app/organization/page.tsx`.
 */
export function OrganizationPageView(props: OrganizationPageViewProps) {
  const {
    motionScope,
    organization,
    departments,
    teams,
    managerAssignments,
    candidateUsers,
    loading,
    pageError,
    isForbidden,
    viewerRole,
    sourceStatus,
    syncedAt,
    activeTab,
    onTabChange,
    guide,
    onRefresh,
    onEditOrg,
    structure,
    onAssignManager,
    onRevokeAssignment,
    orgDrawer,
    deptDrawer,
    teamDrawer,
    assignDrawer,
  } = props;

  const initialLoading = loading && !organization && !isForbidden && !pageError;

  return (
    <div ref={motionScope} data-fp-motion-scope className="calm-org-page">
      <div className="calm-org-main">
        <div className="calm-org-head">
          <div className="calm-org-head-text">
            <h1 className="calm-org-h1">Phòng ban &amp; Đội nhóm</h1>
            <div className="calm-org-sub">Nhân sự · Người phụ trách · Phạm vi quản lý</div>
          </div>
          <div className="calm-org-actions">
            {guide}
            <button type="button" className="calm-btn" onClick={onRefresh} disabled={loading} title="Làm mới dữ liệu" aria-label="Làm mới dữ liệu">
              <RefreshCw size={16} aria-hidden="true" className={loading ? 'animate-fp-spin-slow' : undefined} />
              <span className="hidden sm:inline">Làm mới</span>
            </button>
          </div>
        </div>

        {isForbidden && (
          <StateBlock
            kind="forbidden"
            title="Không Có Quyền Truy Cập (403)"
            message={
              <>
                <p style={{ margin: 0 }}>
                  Tài khoản của bạn{viewerRole ? ` (vai trò ${viewerRole})` : ''} không có quyền <code>system.manage</code>. Chỉ Quản trị viên cấp cao có quyền thiết lập cấu trúc tổ chức.
                </p>
                <p style={{ margin: '8px 0 0' }}>
                  <Link href="/" className="calm-btn calm-btn--sm">Về Bảng điều khiển</Link>
                </p>
              </>
            }
            actionLabel="Kiểm tra lại quyền"
            onAction={onRefresh}
          />
        )}

        {!isForbidden && pageError && (
          <StateBlock kind="error" title="Lỗi Tải Dữ Liệu" message={pageError} actionLabel="Thử lại" onAction={onRefresh} />
        )}

        {initialLoading && (
          <StateBlock kind="loading" title="Đang tải tổ chức" message="Tổ chức · Phòng ban · Đội ngũ · Phân công · Tài khoản" lines={5} />
        )}

        {!isForbidden && !pageError && !initialLoading && (
          <>
            <section className="calm-org-card calm-org-summary" aria-labelledby="org-root-name" data-fp-motion="panel">
              <div className="calm-org-summary-text">
                <div className="calm-org-cap" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Building2 size={14} aria-hidden="true" /> Tổ chức gốc
                </div>
                <h2 id="org-root-name" className="calm-org-h2">{organization?.name || 'Đang tải...'}</h2>
                <div>
                  <button type="button" className="calm-btn calm-btn--sm" onClick={onEditOrg}>
                    <Edit2 size={14} aria-hidden="true" />
                    Sửa tên
                  </button>
                </div>
              </div>
              <div className="calm-org-stat calm-acc calm-acc-tile" data-accent="blue">
                <span className="calm-acc-icon" aria-hidden="true"><Building2 size={18} /></span>
                <div className="calm-org-cap">Phòng ban</div>
                <div className="calm-org-num calm-acc-value">{departments.length}</div>
              </div>
              <div className="calm-org-stat calm-acc calm-acc-tile" data-accent="teal">
                <span className="calm-acc-icon" aria-hidden="true"><Users size={18} /></span>
                <div className="calm-org-cap">Đội ngũ</div>
                <div className="calm-org-num calm-acc-value">{teams.length}</div>
              </div>
              <div className="calm-org-stat calm-acc calm-acc-tile" data-accent="violet">
                <span className="calm-acc-icon" aria-hidden="true"><UserCheck size={18} /></span>
                <div className="calm-org-cap">Phân công</div>
                <div className="calm-org-num calm-acc-value">{managerAssignments.length}</div>
              </div>
              <div className="calm-org-stat calm-acc calm-acc-tile" data-accent="slate">
                <span className="calm-acc-icon" aria-hidden="true"><History size={18} /></span>
                <div className="calm-org-cap">Cập nhật</div>
                <div className="calm-org-num calm-acc-value">{formatViDate(organization?.updatedAt)}</div>
              </div>
            </section>

            <div className="calm-org-sync" role="status" aria-label="Trạng thái đồng bộ từng nguồn">
              <span>{syncedAt ? `Đồng bộ lúc ${syncedAt}:` : 'Đang đồng bộ:'}</span>
              {ORG_SOURCES.map((source) => (
                <Chip key={source} tone={sourceStateTone(sourceStatus[source])}>
                  {ORG_SOURCE_LABEL[source]}: {source === 'accounts' && sourceStatus.accounts === 'ok' ? candidateUsers.length : sourceStateLabel(sourceStatus[source])}
                </Chip>
              ))}
              <span>· bấm &quot;Làm mới&quot; để cập nhật</span>
            </div>

            <ButtonTabs<OrganizationTab>
              idPrefix={TAB_PREFIX}
              ariaLabel="Phần của trang Tổ chức"
              activeTab={activeTab}
              onChange={onTabChange}
              tabs={[
                { id: 'structure', label: 'Cấu trúc', count: departments.length, icon: FolderTree },
                { id: 'managers', label: 'Người phụ trách', count: managerAssignments.length, icon: ShieldCheck },
              ]}
            />

            <p className="calm-org-callout" style={{ margin: 0 }}>
              Người phụ trách chỉ được gán phạm vi phòng ban/đội nhóm. Cấp role hệ thống là thao tác riêng tại Tài khoản, dành cho SUPER_ADMIN.
            </p>

            {activeTab === 'structure' && (
              <div {...tabPanelProps(TAB_PREFIX, 'structure')}>
                <OrganizationStructureTab
                  departments={departments}
                  teams={teams}
                  users={candidateUsers}
                  managerAssignments={managerAssignments}
                  {...structure}
                />
              </div>
            )}

            {activeTab === 'managers' && (
              <div {...tabPanelProps(TAB_PREFIX, 'managers')}>
                <OrganizationManagersTab managerAssignments={managerAssignments} onAssign={onAssignManager} onRevoke={onRevokeAssignment} />
              </div>
            )}
          </>
        )}
      </div>

      <OrgNameDrawer {...orgDrawer} />
      <DepartmentDrawer {...deptDrawer} />
      <TeamDrawer departments={departments} {...teamDrawer} />
      <AssignManagerDrawer candidateUsers={candidateUsers} departments={departments} teams={teams} {...assignDrawer} />
    </div>
  );
}

export default OrganizationPageView;
