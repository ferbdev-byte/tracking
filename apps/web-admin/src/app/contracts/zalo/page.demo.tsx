'use client';

import React, { useMemo } from 'react';
import { getTodayDateStringGMT7 } from '@/lib/dateUtils';
import { ZaloPreview } from '@/components/calm/contracts/ZaloPreview';
import { DEMO_ADMIN_HOST, DEMO_ASSISTANT, DEMO_QUESTIONS, DEMO_RECIPIENT, SamplePaper, demoContracts, demoTime } from '../demoData';
import { RoleGate } from '../RoleGate';

// B266 demo: what the assistant would write on Zalo, built from the same made-up contracts. Nothing is sent.
export default function ContractsZaloDemoPage() {
  const today = useMemo(() => getTodayDateStringGMT7(), []);
  const contracts = useMemo(() => demoContracts(today, demoTime()), [today]);
  return (
    <RoleGate>
      {() => (
        <ZaloPreview
          list={contracts}
          today={today}
          recipient={DEMO_RECIPIENT}
          assistant={DEMO_ASSISTANT}
          backHref="/contracts"
          contractLink={(code) => ({ text: `${DEMO_ADMIN_HOST}/contracts#${code}`, href: `/contracts#${code}` })}
          questions={DEMO_QUESTIONS}
          paper={(reading, kind) => <SamplePaper {...reading} kind={kind} />}
        />
      )}
    </RoleGate>
  );
}
