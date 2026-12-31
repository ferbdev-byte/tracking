// Client-side token storage for Web Admin
export const TOKEN_KEY = 'admin_jwt_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string, remember: boolean = true): void {
  if (typeof window === 'undefined') return;
  if (remember) {
    localStorage.setItem(TOKEN_KEY, token);
    sessionStorage.removeItem(TOKEN_KEY);
  } else {
    sessionStorage.setItem(TOKEN_KEY, token);
    localStorage.removeItem(TOKEN_KEY);
  }
  window.dispatchEvent(new Event('auth-account-changed'));
}

export function removeToken(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event('auth-logout'));
}

/** Roles that may open the whole web admin. MANAGER opens only Hồ sơ và hợp đồng (isContractsOnly); EMPLOYEE uses the mobile app only. */
export function canUseWebAdmin(role?: string | null): boolean {
  return !!role && ['ADMIN', 'IT', 'SUPER_ADMIN', 'ACCOUNTANT'].includes(role);
}

/** B266: Quản lý signs in to the web for Hồ sơ và hợp đồng only; every other page sends them there. */
export const CONTRACTS_HOME = '/contracts';
export const isContractsOnly = (role?: string | null): boolean => role === 'MANAGER';

export function isAuthenticated(): boolean {
  const token = getToken();
  if (!token) return false;
  try {
    const payloadBase64 = token.split('.')[1];
    const decodedJson = atob(payloadBase64);
    const decoded = JSON.parse(decodedJson);
    if (!canUseWebAdmin(decoded.role) && !isContractsOnly(decoded.role)) return false;
    
    // Check expiration
    if (decoded.exp && decoded.exp * 1000 < Date.now()) return false;
    
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Kiểm tra quyền xem / sửa hồ sơ lương và phiếu lương.
 * Chỉ ACCOUNTANT và SUPER_ADMIN được truy cập; IT là vai trò hỗ trợ kỹ thuật, không có quyền tài chính.
 */
export function canViewPayroll(role?: string | null): boolean {
  if (!role) return false;
  return canPreparePayroll(role);
}

/** Prepare payroll without granting destructive period-management rights. */
export function canPreparePayroll(role?: string | null): boolean {
  return !!role && ['ACCOUNTANT', 'SUPER_ADMIN'].includes(role);
}

export function canManagePayroll(role?: string | null): boolean {
  return role === 'SUPER_ADMIN';
}

export function getUserInfo(): { username: string; role: string; } | null {
  const token = getToken();
  if (!token) return null;
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));
    const decoded = JSON.parse(jsonPayload);
    return {
      username: decoded.username || 'Admin',
      role: decoded.role || 'ADMIN'
    };
  } catch (e) {
    console.error('Error decoding JWT:', e);
    return null;
  }
}

/**
 * Kiểm tra quyền truy cập tài liệu vận hành kỹ thuật /help.
 * Chỉ áp dụng cho vai trò SUPER_ADMIN và IT.
 */
export function canViewHelp(role?: string | null): boolean {
  if (!role) return false;
  return role === 'SUPER_ADMIN' || role === 'IT';
}

/**
 * Returns headers with Authorization for API calls.
 * Returns null if not authenticated.
 */
export function getAuthHeaders(): Record<string, string> | null {
  const token = getToken();
  if (!token) return null;
  return { Authorization: `Bearer ${token}` };
}

/**
 * Wrapper around fetch that adds Auth header.
 * On 401, clears token and redirects to /login.
 */
export async function authFetch(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(url, { ...options, headers });

  if (response.status === 401) {
    removeToken();
    window.location.href = '/login';
    // Throw to prevent caller from processing the 401 response
    throw new Error('Unauthorized: redirecting to login');
  }

  // B255: a write the server accepted marks the kept reads of the same part of the API as old (lib/operationalCache), so a
  // page shown from memory is read again instead of keeping figures from before the write
  if (response.ok && (options.method || 'GET').toUpperCase() !== 'GET' && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('api-written', { detail: url }));
  }

  return response;
}

/** Revoke only this token; always remove both browser storage copies immediately. */
export async function logoutCurrentSession(): Promise<boolean> {
  const token = getToken();
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  const pending = token ? fetch(`${api}/api/v1/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}', keepalive: true, signal: AbortSignal.timeout(5000) }).then(res => res.ok || res.status === 401).catch(() => false) : Promise.resolve(true);
  removeToken();
  return pending;
}
