'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { BookOpen, ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { payrollGuideSteps } from './payrollGuideContent';

export default function PayrollGuide() {
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const current = payrollGuideSteps[step];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const reopen = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (link && new URL(link.href).origin === window.location.origin && new URL(link.href).pathname === '/payroll') {
        setStep(0);
        setOpen(true);
      }
    };
    document.addEventListener('click', reopen);
    return () => document.removeEventListener('click', reopen);
  }, []);

  const selectStep = (index: number) => {
    setStep(index);
    scrollRef.current?.scrollTo({ top: 0 });
  };

  return (
    <>
      <button type="button" onClick={() => { setStep(0); setOpen(true); }} className="inline-flex items-center gap-2 rounded-xl border border-orange-400/30 bg-orange-400/10 px-4 py-2.5 text-sm font-semibold text-orange-300 hover:bg-orange-400/20">
        <BookOpen size={18} /> Xem hướng dẫn bằng hình ảnh
      </button>
      <dialog ref={dialogRef} onCancel={() => setOpen(false)} onClose={() => setOpen(false)} aria-labelledby="payroll-guide-title" aria-describedby="payroll-guide-description" className="m-auto max-w-none overflow-hidden rounded-2xl border border-slate-600/60 bg-[#101720] p-0 text-slate-100 shadow-2xl backdrop:bg-black/70" style={{ maxHeight: '92dvh', width: 'min(1152px, calc(100% - 24px))' }}>
        <div className="flex max-h-[92dvh] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-slate-700/70 px-5 py-4 sm:px-6">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-orange-300">CẨM NANG KẾ TOÁN · 5 BƯỚC</p>
              <h2 id="payroll-guide-title" className="text-xl font-bold">Nhập công và phát hành phiếu lương</h2>
              <p id="payroll-guide-description" className="mt-1 text-sm text-slate-400">Tự hiện mỗi lần vào Bảng công. Dấu × chỉ đóng lần xem hiện tại.</p>
            </div>
            <button type="button" autoFocus onClick={() => setOpen(false)} aria-label="Đóng hướng dẫn bảng công" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"><X size={21} /></button>
          </header>
          <div ref={scrollRef} className="overflow-y-auto overscroll-contain p-5 sm:p-6">
            <nav aria-label="Các bước hướng dẫn bảng công" className="mb-6 flex gap-2 overflow-x-auto pb-1">
              {payrollGuideSteps.map((item, index) => (
                <button key={item.title} type="button" aria-current={step === index ? 'step' : undefined} onClick={() => selectStep(index)} className={`min-w-36 flex-1 rounded-xl border px-3 py-3 text-left text-sm ${step === index ? 'border-orange-400/60 bg-orange-400/10 text-orange-200' : 'border-slate-700 bg-slate-900/50 text-slate-400 hover:text-slate-200'}`}>
                  <span className="mb-1 block text-xs font-bold">BƯỚC {index + 1}</span>{item.title}
                </button>
              ))}
            </nav>
            <section aria-labelledby="payroll-guide-step-title">
              <div className="mb-5 grid gap-4 lg:grid-cols-[1fr_280px]">
                <div>
                  <h3 id="payroll-guide-step-title" className="mb-3 text-lg font-bold">{step + 1}. {current.title}</h3>
                  <ol className="list-decimal space-y-3 pl-5 text-sm leading-6 text-slate-300">{current.actions.map(action => <li key={action}>{action}</li>)}</ol>
                </div>
                <aside className="self-start rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4 text-sm leading-6 text-emerald-100"><strong className="mb-1 block text-xs uppercase tracking-wide text-emerald-400">Kiểm tra trước khi tiếp tục</strong>{current.check}</aside>
              </div>
              <figure className="overflow-hidden rounded-xl border border-slate-700 bg-[#090d12]">
                <Image key={current.image} src={current.image} alt={current.alt} width={current.width} height={current.height} sizes="(max-width: 1152px) 95vw, 1100px" className="mx-auto h-auto max-h-[520px] w-auto max-w-full object-contain" />
                <figcaption className="border-t border-slate-700 px-4 py-2 text-xs text-slate-400">Ảnh giao diện với dữ liệu minh họa. Không dùng số tiền trên ảnh để tính lương thật.</figcaption>
              </figure>
            </section>
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-700/70 px-5 py-4 sm:px-6">
            <a href="/payroll-guide/huong-dan-bang-cong.html" download className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white"><Download size={16} /> Tải hướng dẫn (.html)</a>
            <div className="flex items-center gap-2">
              <button type="button" disabled={step === 0} onClick={() => selectStep(step - 1)} className="inline-flex items-center gap-1 rounded-xl border border-slate-600 px-3 py-2 text-sm disabled:opacity-35"><ChevronLeft size={16} /> Trước</button>
              {step < payrollGuideSteps.length - 1 ? <button type="button" onClick={() => selectStep(step + 1)} className="inline-flex items-center gap-1 rounded-xl bg-orange-500 px-4 py-2 text-sm font-bold text-black">Tiếp <ChevronRight size={16} /></button> : <button type="button" onClick={() => setOpen(false)} className="rounded-xl bg-orange-500 px-4 py-2 text-sm font-bold text-black">Đã hiểu, bắt đầu thao tác</button>}
            </div>
          </footer>
        </div>
      </dialog>
    </>
  );
}
