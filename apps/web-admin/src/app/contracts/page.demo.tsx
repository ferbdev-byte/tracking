'use client';

import React, { useMemo } from 'react';
import { getTodayDateStringGMT7 } from '@/lib/dateUtils';
import { ContractsWorkspace } from '@/components/calm/contracts/ContractsWorkspace';
import { DEMO_RECIPIENT, SamplePaper, demoContracts, demoScans, demoTime } from './demoData';
import { RoleGate } from './RoleGate';

// B266 demo: contracts and expiry reminders on made-up data. Nothing is read from or written to the API, nothing is sent on Zalo.
export default function ContractsDemoPage() {
  const today = useMemo(() => getTodayDateStringGMT7(), []);
  const contracts = useMemo(() => demoContracts(today, demoTime()), [today]);
  const scans = useMemo(() => demoScans(today), [today]);
  return (
    <RoleGate>
      {(roleName) => (
        <ContractsWorkspace
          initial={contracts}
          today={today}
          scans={scans}
          uploader={roleName}
          recipient={DEMO_RECIPIENT}
          zaloHref="/contracts/zalo"
          paper={(reading, kind) => <SamplePaper {...reading} kind={kind} />}
        />
      )}
    </RoleGate>
  );
}
