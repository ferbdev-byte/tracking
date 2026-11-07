'use client';
import React from 'react';
import { Check, FileSpreadsheet, FileCheck2, ShieldCheck, Banknote, RotateCcw } from 'lucide-react';
import { periodSteps, REVOKED_COLOUR, STEPS, STEP_ORDER, type PeriodFacts, type StepId } from './workPayTabs';

const ICON: Record<StepId, React.ElementType> = { import: FileSpreadsheet, prepare: FileCheck2, publish: ShieldCheck, pay: Banknote };
const colourStyle = (c: { color: string; tint: string }) => ({ '--step-color': c.color, '--step-tint': c.tint } as React.CSSProperties);

/** "Kỳ lương này đang ở bước nào": the four steps of one pay period in colour, the current one raised. Shows facts only, no buttons. */
export default function PayrollSteps({ facts, viewerIsOwner }: { facts: PeriodFacts; viewerIsOwner: boolean }) {
  const steps = periodSteps(facts, viewerIsOwner);
  const current = steps.find((s) => s.state === 'current');
  const revoked = facts.status === 'REVOKED';
  return (
    <section className="py-steps" aria-labelledby="py-steps-title">
      <div className="py-steps-head">
        <h2 id="py-steps-title" className="py-h3">Kỳ lương này đang ở bước nào</h2>
        {revoked
          ? <span className="py-steps-now" style={colourStyle(REVOKED_COLOUR)}><RotateCcw size={14} aria-hidden="true" /> Đã thu hồi: SUPER_ADMIN mở lại bản nháp để sửa</span>
          : current && <span className="py-steps-now" style={colourStyle(current)}>Bước {current.n}/{STEP_ORDER.length}: {STEPS[current.id].label}</span>}
      </div>
      <ol className="py-steps-list">
        {steps.map((step) => {
          const Icon = step.state === 'done' ? Check : ICON[step.id];
          return (
            <li key={step.id} className="py-step" data-state={step.state} style={colourStyle(step)} aria-current={step.state === 'current' ? 'step' : undefined}>
              <span className="py-step-icon" aria-hidden="true"><Icon size={18} /></span>
              <span className="py-step-text">
                <span className="py-step-n">Bước {step.n}{step.state === 'done' ? ' · xong' : step.state === 'current' ? ' · đang làm' : ''}</span>
                <span className="py-step-label">{step.label}</span>
                <span className="py-step-detail">{step.detail}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
