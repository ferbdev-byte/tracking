import { authFetch } from './auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface Organization {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface Department {
  id: string;
  name: string;
  organizationId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Team {
  id: string;
  name: string;
  departmentId: string;
  organizationId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ManagerUser {
  id: string;
  username: string;
  fullName: string | null;
}

export interface ManagerAssignment {
  id: string;
  userId: string;
  departmentId: string | null;
  teamId: string | null;
  organizationId: string;
  createdAt: string;
  updatedAt: string;
  user: ManagerUser;
  department?: { id: string; name: string } | null;
  team?: { id: string; name: string } | null;
}

export interface AccountOption {
  id: string;
  username: string;
  fullName?: string | null;
  role: string;
  departmentId?: string | null;
  teamId?: string | null;
}

export class OrganizationApiError extends Error {
  status: number;
  isConflict: boolean;
  isForbidden: boolean;
  isNotFound: boolean;
  isBadRequest: boolean;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'OrganizationApiError';
    this.status = status;
    this.isConflict = status === 409;
    this.isForbidden = status === 403;
    this.isNotFound = status === 404;
    this.isBadRequest = status === 400;
  }
}

async function handleResponse<T>(res: Response, defaultErrorMsg: string): Promise<T> {
  if (res.ok) {
    return (await res.json()) as T;
  }

  let errorMessage = defaultErrorMsg;
  try {
    const errorJson = await res.json();
    if (errorJson && typeof errorJson.error === 'string') {
      errorMessage = errorJson.error;
    } else if (errorJson && typeof errorJson.message === 'string') {
      errorMessage = errorJson.message;
    }
  } catch {
    // Keep default error message if JSON parsing fails
  }

  if (res.status === 403) {
    errorMessage = errorMessage || 'Bạn không có quyền thực hiện thao tác này (403 Forbidden).';
  } else if (res.status === 409) {
    errorMessage = errorMessage || 'Xung đột dữ liệu hoặc còn phụ thuộc liên kết (409 Conflict).';
  } else if (res.status === 404) {
    errorMessage = errorMessage || 'Không tìm thấy dữ liệu yêu cầu (404 Not Found).';
  }

  throw new OrganizationApiError(res.status, errorMessage);
}

// ==================== ORGANIZATION ====================

export async function getOrganization(): Promise<Organization> {
  const res = await authFetch(`${API_URL}/api/v1/admin/organization`);
  return handleResponse<Organization>(res, 'Không thể tải thông tin Organization');
}

export async function updateOrganization(name: string): Promise<Organization> {
  const res = await authFetch(`${API_URL}/api/v1/admin/organization`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  });
  return handleResponse<Organization>(res, 'Không thể cập nhật tên Organization');
}

// ==================== DEPARTMENTS ====================

export async function getDepartments(): Promise<Department[]> {
  const res = await authFetch(`${API_URL}/api/v1/admin/departments`);
  return handleResponse<Department[]>(res, 'Không thể tải danh sách phòng ban');
}

export async function createDepartment(name: string): Promise<Department> {
  const res = await authFetch(`${API_URL}/api/v1/admin/departments`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
  return handleResponse<Department>(res, 'Không thể tạo phòng ban');
}

export async function updateDepartment(id: string, name: string): Promise<Department> {
  const res = await authFetch(`${API_URL}/api/v1/admin/departments/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  });
  return handleResponse<Department>(res, 'Không thể cập nhật phòng ban');
}

export async function deleteDepartment(id: string): Promise<{ message: string }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/departments/${id}`, {
    method: 'DELETE',
  });
  return handleResponse<{ message: string }>(res, 'Không thể xóa phòng ban');
}

// ==================== TEAMS ====================

export async function getTeams(): Promise<Team[]> {
  const res = await authFetch(`${API_URL}/api/v1/admin/teams`);
  return handleResponse<Team[]>(res, 'Không thể tải danh sách đội ngũ');
}

export async function createTeam(name: string, departmentId: string): Promise<Team> {
  const res = await authFetch(`${API_URL}/api/v1/admin/teams`, {
    method: 'POST',
    body: JSON.stringify({ name, departmentId }),
  });
  return handleResponse<Team>(res, 'Không thể tạo đội ngũ');
}

export async function updateTeam(id: string, name: string): Promise<Team> {
  const res = await authFetch(`${API_URL}/api/v1/admin/teams/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  });
  return handleResponse<Team>(res, 'Không thể cập nhật đội ngũ');
}

export async function deleteTeam(id: string): Promise<{ message: string }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/teams/${id}`, {
    method: 'DELETE',
  });
  return handleResponse<{ message: string }>(res, 'Không thể xóa đội ngũ');
}

// ==================== MANAGER ASSIGNMENTS ====================

export async function getManagerAssignments(): Promise<ManagerAssignment[]> {
  const res = await authFetch(`${API_URL}/api/v1/admin/manager-assignments`);
  return handleResponse<ManagerAssignment[]>(res, 'Không thể tải danh sách phân công quản lý');
}

export interface AssignManagerParams {
  managerId: string;
  scopeType: 'department' | 'team';
  departmentId?: string;
  teamId?: string;
}

export async function createManagerAssignment(params: AssignManagerParams): Promise<ManagerAssignment> {
  const { managerId, scopeType, departmentId, teamId } = params;

  // Strict XOR payload construction:
  // If department scope: departmentId has value, teamId is undefined.
  // If team scope: teamId has value, departmentId is undefined.
  const payload: { managerId: string; departmentId?: string; teamId?: string } = {
    managerId,
  };

  if (scopeType === 'department') {
    if (!departmentId) {
      throw new OrganizationApiError(400, 'Vui lòng chọn phòng ban để phân công');
    }
    payload.departmentId = departmentId;
  } else if (scopeType === 'team') {
    if (!teamId) {
      throw new OrganizationApiError(400, 'Vui lòng chọn đội ngũ để phân công');
    }
    payload.teamId = teamId;
  }

  const res = await authFetch(`${API_URL}/api/v1/admin/manager-assignments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return handleResponse<ManagerAssignment>(res, 'Không thể tạo phân công quản lý');
}

export async function deleteManagerAssignment(id: string): Promise<{ message: string }> {
  const res = await authFetch(`${API_URL}/api/v1/admin/manager-assignments/${id}`, {
    method: 'DELETE',
  });
  return handleResponse<{ message: string }>(res, 'Không thể hủy phân công quản lý');
}

// ==================== CANDIDATE USERS FOR MANAGER ====================

export async function getCandidateUsers(): Promise<AccountOption[]> {
  const res = await authFetch(`${API_URL}/api/v1/admin/accounts`);
  if (!res.ok) {
    return [];
  }
  return (await res.json()) as AccountOption[];
}
