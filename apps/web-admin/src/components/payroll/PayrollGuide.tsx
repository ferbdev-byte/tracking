"use client";

import { useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { getUserInfo } from '@/lib/auth';
import rawGuides from './payrollGuideContent.json';
import styles from './PayrollGuide.module.css';

type GuideStep = { title: string; image: string; alt: string; width: number; height: number; actions: string[]; check: string; roles?: string[] };
type FeatureGuide = { id: string; title: string; steps: GuideStep[]; roles?: string[] };
export type PayrollGuideSection = 'month' | 'review' | 'payroll' | 'detail';

export function getPayrollGuides(role?: string): FeatureGuide[] {
  return (rawGuides as FeatureGuide[]).filter(guide => !guide.roles || !!role && guide.roles.includes(role))
    .map(guide => ({ ...guide, steps: guide.steps.filter(step => !step.roles || !!role && step.roles.includes(role)) }));
}

export default function PayrollGuide({ section = 'payroll' }: { section?: PayrollGuideSection } = {}) {
  const role = getUserInfo()?.role;
  const guides = getPayrollGuides(role);
  const initialGuide = guides.find(guide => guide.id === (section === 'detail' ? 'payroll-detail' : section));
  if (!initialGuide) return null;
  return <GuideViewer key={`${initialGuide.id}:${role}`} initialGuide={initialGuide} guides={guides} />;
}

export function GuideViewer({ initialGuide, guides }: { initialGuide: FeatureGuide; guides: FeatureGuide[] }) {
  const [open, setOpen] = useState(true);
  const [guideId, setGuideId] = useState(initialGuide.id);
  const [step, setStep] = useState(0);
  const [zoom, setZoom] = useState(false);
  const guide = guides.find(item => item.id === guideId) || initialGuide;
  const current = guide.steps[Math.min(step, guide.steps.length - 1)];
  const dialogRef = useRef<HTMLDialogElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectStep = (index: number) => {
    setStep(index);
    setZoom(false);
    contentRef.current?.scrollTo({ top: 0 });
  };
  const close = () => { dialogRef.current?.close(); setOpen(false); triggerRef.current?.focus(); };
  const reopen = () => { setGuideId(initialGuide.id); selectStep(0); setOpen(true); };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  useEffect(() => { contentRef.current?.scrollTo({ top: 0 }); }, [open, guideId, step]);

  useEffect(() => {
    const reopenOnEntry = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
      const url = new URL(link.href, location.origin);
      if (url.origin === location.origin && ['/timesheets', '/payroll', '/reconciliation'].includes(url.pathname)) {
        setGuideId(initialGuide.id); setStep(0); setZoom(false); setOpen(true);
      }
    };
    document.addEventListener('click', reopenOnEntry);
    return () => { document.removeEventListener('click', reopenOnEntry); };
  }, [initialGuide.id]);

  return <>
    <button ref={triggerRef} type="button" onClick={reopen} aria-haspopup="dialog" className={styles.trigger} title={`Hướng dẫn bằng hình ảnh: ${initialGuide.title}`}><BookOpen size={18} /><span>Xem hướng dẫn bằng hình ảnh</span></button>
    <dialog ref={dialogRef} onCancel={close} onClose={() => setOpen(false)} aria-labelledby="feature-guide-title" aria-describedby="feature-guide-description" className={styles.dialog}>
      <header className={styles.header}><div><span className={styles.eyebrow}>FIELDPULSE · HƯỚNG DẪN TỪNG BƯỚC</span><h2 id="feature-guide-title">{guide.title}</h2><p id="feature-guide-description">Tự hiện khi vào Công & Lương hoặc đổi bước. Dấu × chỉ đóng lần xem này; mở lại bằng nút Hướng dẫn.</p></div><button type="button" autoFocus onClick={close} aria-label="Đóng hướng dẫn bảng công" className={styles.close}><X size={22} /></button></header>
      <div className={styles.layout}>
        <aside className={styles.sidebar}><label htmlFor="feature-guide-catalog">Các phần Công & Lương</label><select id="feature-guide-catalog" value={guide.id} onChange={event => { setGuideId(event.target.value); selectStep(0); }}>{guides.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}</select><nav aria-label="Các phần hướng dẫn">{guide.steps.map((item, index) => <button key={item.title} type="button" aria-current={step === index ? 'step' : undefined} onClick={() => selectStep(index)}><span>{String(index + 1).padStart(2, '0')}</span>{item.title}</button>)}</nav></aside>
        <div ref={contentRef} className={styles.content}><section aria-labelledby="feature-guide-step-title"><div className={styles.stepHeading}><span className={styles.eyebrow}>PHẦN {step + 1} / {guide.steps.length}</span><h3 id="feature-guide-step-title">{current.title}</h3></div><ol className={styles.instructions}>{current.actions.map(action => <li key={action}>{action}</li>)}</ol><aside className={styles.check}><strong>Kết quả cần kiểm tra</strong>{current.check}</aside><figure className={`${styles.figure} ${zoom ? styles.zoomed : ''}`}><div className={styles.figureBar}><span>Ảnh minh họa thao tác</span><button type="button" onClick={() => setZoom(value => !value)} aria-pressed={zoom}>{zoom ? <ZoomOut size={16} /> : <ZoomIn size={16} />}{zoom ? 'Thu gọn ảnh' : 'Phóng to ảnh'}</button></div><div className={styles.imageScroll}><img key={current.image} src={current.image} alt={current.alt} width={current.width} height={current.height} loading="eager" decoding="async" /></div><figcaption>Ảnh giao diện dùng dữ liệu minh họa. Không dùng tên, số công hoặc số tiền trên ảnh để xử lý dữ liệu thật.</figcaption></figure></section></div>
      </div>
      <footer className={styles.footer}><a href="/payroll-guide/huong-dan-bang-cong.html" download>Tải hướng dẫn (.html)</a><div><button type="button" disabled={step === 0} onClick={() => selectStep(step - 1)}><ChevronLeft size={17} />Trước</button>{step + 1 < guide.steps.length ? <button type="button" className={styles.primary} onClick={() => selectStep(step + 1)}>Tiếp<ChevronRight size={17} /></button> : <button type="button" className={styles.primary} onClick={close}>Đã hiểu, bắt đầu thao tác</button>}</div></footer>
    </dialog>
  </>;
}
