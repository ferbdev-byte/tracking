'use client';

import React, { useSyncExternalStore } from 'react';
import { getUserInfo } from '@/lib/auth';
import { StateBlock } from '@/components/calm/StateBlock';
import { CONTRACT_ROLES, SECTION_NAME } from '@/components/calm/contracts/contractsLogic';
import '@/components/calm/hr/calm-hr.css';

const ROLE_NAME: Record<string, string> = { SUPER_ADMIN: 'Quản trị cấp cao', ADMIN: 'Quản trị viên', IT: 'Kỹ thuật (IT)', MANAGER: 'Quản lý' };
const noSubscribe = () => () => {};

/** Both pages of this section: nothing until the role is known, a no-permission notice for other roles, else the page. */
export function RoleGate({ children }: { children: (roleName: string) => React.ReactNode }) {
  // undefined until the page runs in the browser: the role comes from the token kept there
  const role = useSyncExternalStore<string | null | undefined>(noSubscribe, () => getUserInfo()?.role ?? null, () => undefined);
  if (role === undefined) return <main className="hr-page"><StateBlock kind="loading" title={`Đang mở mục ${SECTION_NAME}`} /></main>;
  if (!role || !CONTRACT_ROLES.includes(role)) {
    return (
      <main className="hr-page">
        <StateBlock kind="forbidden" title={`Không có quyền xem mục ${SECTION_NAME}`} message="Mục này chỉ dành cho Quản trị cấp cao, Quản trị viên, Kỹ thuật (IT) và Quản lý." />
      </main>
    );
  }
  return <>{children(ROLE_NAME[role])}</>;
}
