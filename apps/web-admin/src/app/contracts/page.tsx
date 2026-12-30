'use client';

import React, { useMemo } from 'react';
import { getTodayDateStringGMT7 } from '@/lib/dateUtils';
import { ContractsWorkspace } from '@/components/calm/contracts/ContractsWorkspace';
import { ContractPaper } from '@/components/calm/contracts/ContractPaper';
import { RoleGate } from './RoleGate';

// B266 phase 2: Hồ sơ và hợp đồng on real data (/api/v1/contracts).
export default function ContractsPage() {
  const today = useMemo(() => getTodayDateStringGMT7(), []);
  return (
    <RoleGate>
      {() => (
        <ContractsWorkspace
          today={today}
          // the reminders go to the senior admin; the person's name is kept out of this public repo
          recipient="Quản trị cấp cao"
          paper={(reading, kind, file) => <ContractPaper id={file.id} kind={kind} url={file.url} name={reading.values.title || 'hợp đồng'} />}
        />
      )}
    </RoleGate>
  );
}
