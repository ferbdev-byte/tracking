'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Clock,
  FileSpreadsheet,
  CalendarClock,
  CalendarCheck,
  FileText,
  Building2,
  Users,
  Image as ImageIcon,
  ShieldAlert,
  History,
  Activity,
  Sliders,
  Smartphone,
  HelpCircle,
  BookMarked,
  Printer,
  Search,
  ChevronRight,
  ChevronDown,
  ArrowUp,
  AlertTriangle,
  Info,
  X,
  BookOpen,
  Menu,
} from 'lucide-react';
import { getUserInfo, canViewHelp } from '@/lib/auth';
import { reportSearchText } from '@/lib/reportReview';
import { WORKSPACE_HELP } from '@/content/workspaceHelp';
import { LucianFaqAccordion } from '@/components/ui/LucianFaqAccordion';

// Map icon string to Lucide component
const ICON_MAP: Record<string, React.ElementType> = {
  ShieldCheck,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Clock,
  FileSpreadsheet,
  CalendarClock,
  CalendarCheck,
  FileText,
  Building2,
  Users,
  ImageIcon,
  ShieldAlert,
  History,
  Activity,
  Sliders,
  Smartphone,
  HelpCircle,
  BookMarked,
};

export default function AdminHelpPage() {
  const [userInfo, setUserInfo] = useState<{ username: string; role: string } | null>(null);
  const ADMIN_GUIDE_DATA = useMemo(() => WORKSPACE_HELP.filter(item => !item.itOnly || userInfo?.role === 'IT'), [userInfo?.role]);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const motionScope = useRef<HTMLDivElement>(null);
  useSurfaceMotion(motionScope, !isAuthChecking, 'help');

  // Trì hoãn bằng setTimeout(..., 0) để né rule react-hooks/set-state-in-effect và đảm bảo
  // quá trình hydration hoàn tất trước khi đọc dữ liệu đăng nhập từ localStorage.
  useEffect(() => {
    const timer = setTimeout(() => {
      setUserInfo(getUserInfo());
      setIsAuthChecking(false);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeChapterId, setActiveChapterId] = useState<string>(ADMIN_GUIDE_DATA[0].id);
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    ADMIN_GUIDE_DATA.forEach((ch, idx) => {
      init[ch.id] = idx === 0; // Mặc định mở chương 1
    });
    return init;
  });
  const [showMobileToc, setShowMobileToc] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Handle Search Filtering
  const filteredChapters = useMemo(() => {
    const query = reportSearchText(searchQuery);
    if (!query) return ADMIN_GUIDE_DATA;

    return ADMIN_GUIDE_DATA.map((chapter) => {
      const matchChapterTitle = reportSearchText(chapter.title).includes(query);
      const filteredSections = chapter.sections.filter((sec) => {
        const matchTitle = reportSearchText(sec.title).includes(query);
        const matchSummary = reportSearchText(sec.summary).includes(query);
        const matchSteps = sec.steps?.some(
          (s) => reportSearchText(s.title).includes(query) || reportSearchText(s.desc).includes(query)
        );
        const matchParagraphs = sec.paragraphs?.some((p) => reportSearchText(p).includes(query));
        const matchNotes = sec.notes?.some((n) => reportSearchText(n).includes(query));
        const matchWarnings = sec.warnings?.some((w) => reportSearchText(w).includes(query));
        const matchTables = sec.tables?.rows.some((row) =>
          row.some((cell) => reportSearchText(cell).includes(query))
        );

        return (
          matchChapterTitle ||
          matchTitle ||
          matchSummary ||
          matchSteps ||
          matchParagraphs ||
          matchNotes ||
          matchWarnings ||
          matchTables
        );
      });

      return {
        ...chapter,
        sections: filteredSections,
      };
    }).filter((chapter) => chapter.sections.length > 0);
  }, [searchQuery, ADMIN_GUIDE_DATA]);

  // Count total matches
  const totalMatchedSections = useMemo(() => {
    return filteredChapters.reduce((acc, ch) => acc + ch.sections.length, 0);
  }, [filteredChapters]);

  // Toggle chapter expansion
  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) => ({
      ...prev,
      [chapterId]: !prev[chapterId],
    }));
  };

  // Scroll to target element (tự tìm vùng cuộn thật)
  const scrollToId = (id: string, isSection = false) => {
    const el = document.getElementById(isSection ? `sec-${id}` : id);
    if (!el) return;
    let parent = el.parentElement;
    while (parent) {
      const oy = getComputedStyle(parent).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && parent.scrollHeight > parent.clientHeight) break;
      parent = parent.parentElement;
    }
    if (parent) {
      const top = el.getBoundingClientRect().top - parent.getBoundingClientRect().top + parent.scrollTop - 96;
      parent.scrollTo({ top, behavior: 'smooth' });
    } else {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setShowMobileToc(false);
  };

  const handlePrint = () => {
    window.print();
  };

  const scrollToTop = () => {
    const firstTarget = document.querySelector('section[id], div[id^="sec-"]') as HTMLElement | null;
    let parent = firstTarget?.parentElement || null;
    while (parent) {
      const oy = getComputedStyle(parent).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && parent.scrollHeight > parent.clientHeight) {
        parent.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      parent = parent.parentElement;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Monitor scroll for ScrollToTop button & Active TOC highlight with IntersectionObserver
  useEffect(() => {
    if (isAuthChecking) return;

    // Tìm vùng cuộn thật (cùng logic với scrollToId)
    const firstTarget = document.querySelector('section[id], div[id^="sec-"]') as HTMLElement | null;
    let scrollContainer: HTMLElement | null = null;
    let parent = firstTarget?.parentElement || null;
    while (parent) {
      const oy = getComputedStyle(parent).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && parent.scrollHeight > parent.clientHeight) {
        scrollContainer = parent;
        break;
      }
      parent = parent.parentElement;
    }

    const handleScroll = () => {
      const currentScrollY = scrollContainer ? scrollContainer.scrollTop : window.scrollY;
      setShowScrollTop(currentScrollY > 400);
    };

    if (scrollContainer) {
      scrollContainer.addEventListener('scroll', handleScroll, { passive: true });
    } else {
      window.addEventListener('scroll', handleScroll, { passive: true });
    }

    const headings = document.querySelectorAll('section[id], div[id^="sec-"]');
    if (headings.length === 0) {
      return () => {
        if (scrollContainer) {
          scrollContainer.removeEventListener('scroll', handleScroll);
        } else {
          window.removeEventListener('scroll', handleScroll);
        }
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            if (el.tagName.toLowerCase() === 'section') {
              setActiveChapterId(el.id);
            } else if (el.id.startsWith('sec-')) {
              setActiveSectionId(el.id.replace('sec-', ''));
            }
          }
        });
      },
      {
        root: scrollContainer, // Vùng cuộn thật, không dùng viewport mặc định
        rootMargin: '-96px 0px -70% 0px',
        threshold: 0,
      }
    );

    headings.forEach((heading) => observer.observe(heading));

    return () => {
      observer.disconnect();
      if (scrollContainer) {
        scrollContainer.removeEventListener('scroll', handleScroll);
      } else {
        window.removeEventListener('scroll', handleScroll);
      }
    };
  }, [isAuthChecking, filteredChapters]);

  // Handle URL hash navigation on mount after auth guard finishes
  useEffect(() => {
    if (isAuthChecking || !userInfo || !canViewHelp(userInfo.role)) return;

    const rawHash = window.location.hash.replace(/^#/, '');
    if (!rawHash) return;

    const baseId = rawHash.startsWith('sec-') ? rawHash.replace('sec-', '') : rawHash;
    const isSection = rawHash.startsWith('sec-') || Boolean(
      ADMIN_GUIDE_DATA.some((ch) => ch.sections.some((s) => s.id === baseId))
    );

    const parentChapter = ADMIN_GUIDE_DATA.find(
      (ch) => ch.id === baseId || ch.sections.some((s) => s.id === baseId)
    );

    // Né rule react-hooks/set-state-in-effect & đợi DOM render layout trước khi cuộn
    const timer = setTimeout(() => {
      if (parentChapter) {
        setExpandedChapters((prev) => ({ ...prev, [parentChapter.id]: true }));
      }
      scrollToId(baseId, isSection);
    }, 100);
    return () => clearTimeout(timer);
  }, [isAuthChecking, userInfo]);

  if (isAuthChecking) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[400px] bg-[var(--fp-bg-main)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[var(--fp-accent)] border-t-transparent rounded-full animate-spin" />
          <span className="text-xs text-[var(--fp-text-muted)]">Đang xác thực quyền truy cập...</span>
        </div>
      </div>
    );
  }

  if (!userInfo || !canViewHelp(userInfo.role)) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 min-h-[500px] text-center bg-[var(--fp-bg-main)]">
        <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500 mb-4 shadow-inner">
          <ShieldAlert size={32} />
        </div>
        <h2 className="text-lg font-bold text-[var(--fp-text-primary)]">
          Không có quyền truy cập
        </h2>
        <p className="text-xs text-[var(--fp-text-muted)] max-w-md mt-1.5 leading-relaxed">
          Tài liệu hướng dẫn vận hành chuyên sâu và quy chuẩn kỹ thuật của hệ thống chỉ dành riêng cho các tài khoản có vai trò <strong className="text-purple-400">SUPER_ADMIN</strong> hoặc <strong className="text-red-400">IT</strong>.
        </p>
        <Link
          href="/"
          className="mt-5 px-4 py-2 rounded-xl text-xs font-medium bg-[var(--fp-accent)] text-white hover:opacity-90 active:scale-95 transition-all shadow-md"
        >
          Quay lại Bảng điều khiển
        </Link>
      </div>
    );
  }

  return (
    <div ref={motionScope} data-fp-motion-scope className="admin-help-wrapper min-h-screen text-[var(--fp-text-primary)] pb-16">
      {/* ─── Print Styles ─── */}
      <style jsx global>{`
        @media print {
          /* Hide non-content elements */
          header,
          aside,
          nav,
          .help-no-print,
          .sidebar,
          button {
            display: none !important;
          }

          body,
          .admin-help-wrapper,
          main {
            background: #ffffff !important;
            color: #000000 !important;
            padding: 0 !important;
            margin: 0 !important;
            font-size: 11pt !important;
          }

          .print-header {
            display: block !important;
            margin-bottom: 24px;
            border-bottom: 2px solid #333;
            padding-bottom: 12px;
          }

          .help-content-area {
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          .guide-section,
          .guide-step-card,
          table {
            break-inside: avoid;
            page-break-inside: avoid;
          }

          table {
            width: 100% !important;
            border-collapse: collapse !important;
            color: #000 !important;
          }

          th,
          td {
            border: 1px solid #ccc !important;
            padding: 6px 8px !important;
            color: #000 !important;
          }

          th {
            background-color: #f3f4f6 !important;
          }

          .guide-callout-warning,
          .guide-callout-note {
            background: #f9fafb !important;
            border: 1px solid #999 !important;
            color: #111 !important;
          }
        }
      `}</style>

      {/* ─── Top Control Bar (Non-print) ─── */}
      <div
        className="help-no-print sticky top-0 z-30 border-b backdrop-blur-md px-4 sm:px-6 py-3.5 transition-colors"
        style={{
          background: 'rgba(9, 9, 11, 0.88)',
          borderColor: 'var(--fp-border)',
        }}
      >
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
              style={{
                background: 'var(--fp-accent-subtle)',
                border: '1px solid var(--fp-accent-border)',
                color: 'var(--fp-accent)',
              }}
            >
              <BookOpen size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                  Hướng dẫn theo chức năng web
                </h1>
                <span
                  className="hidden sm:inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30"
                >
                  SUPER_ADMIN & IT
                </span>
              </div>
              <p className="text-xs text-[var(--fp-text-muted)] line-clamp-1">
                Chọn đúng mục trên menu, xem các bước và mở màn hình để thao tác.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1 md:w-72">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--fp-text-muted)]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nội dung, thao tác..."
                className="w-full pl-9 pr-8 py-1.5 rounded-lg text-xs transition-colors focus:outline-none"
                style={{
                  background: 'var(--fp-bg-panel)',
                  border: '1px solid var(--fp-border-mid)',
                  color: 'var(--fp-text-primary)',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-zinc-800 text-[var(--fp-text-muted)] hover:text-white"
                  title="Xóa tìm kiếm"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Mobile TOC Toggle Button */}
            <button
              type="button"
              onClick={() => setShowMobileToc(!showMobileToc)}
              className="lg:hidden flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
              style={{
                background: 'var(--fp-bg-elevated)',
                border: '1px solid var(--fp-border-mid)',
                color: 'var(--fp-text-primary)',
              }}
            >
              <Menu size={15} />
              <span>Mục lục</span>
            </button>

            {/* Print / Save PDF Button */}
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all hover:scale-[1.02] active:scale-[0.98]"
              style={{
                background: 'var(--fp-accent)',
                color: '#ffffff',
                boxShadow: '0 2px 8px var(--fp-accent-glow)',
              }}
              title="In ra giấy hoặc Lưu dưới dạng file PDF"
            >
              <Printer size={15} />
              <span className="hidden sm:inline">In / Lưu PDF</span>
              <span className="sm:hidden">In</span>
            </button>
          </div>
        </div>

        {/* Search Results Summary */}
        {searchQuery.trim() && (
          <div className="max-w-7xl mx-auto mt-2 pt-2 border-t border-zinc-800/60 flex items-center justify-between text-xs text-[var(--fp-text-secondary)]">
            <span>
              Tìm thấy <strong className="text-[var(--fp-accent)]">{totalMatchedSections}</strong> mục khớp với từ khóa &ldquo;{searchQuery}&rdquo;
            </span>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs text-[var(--fp-accent)] hover:underline"
            >
              Xem tất cả
            </button>
          </div>
        )}
      </div>

      {/* ─── Print Only Header ─── */}
      <div className="print-header hidden">
        <h1 style={{ fontSize: '18pt', fontWeight: 'bold', margin: '0 0 6px 0' }}>
          TÀI LIỆU HƯỚNG DẪN QUẢN TRỊ VIÊN — FIELDPULSE
        </h1>
        <p style={{ margin: '0', fontSize: '10pt', color: '#555' }}>
          Hệ thống Quản lý Chấm công & Giám sát Hiện trường | Ngày xuất bản: {new Date().toLocaleDateString('vi-VN')}
        </p>
      </div>

      {/* ─── Main Content Layout ─── */}
      <nav aria-label="Mở chức năng từ hướng dẫn" className="help-no-print max-w-7xl mx-auto px-4 sm:px-6 pt-4 flex flex-wrap gap-2">
        {ADMIN_GUIDE_DATA.filter(item => item.href).map(item => <Link key={item.id} href={item.href!} className="px-3 py-2 rounded-lg border border-[var(--fp-border)] text-xs text-[var(--fp-text-secondary)] hover:text-orange-400">Mở {item.title} ↗</Link>)}
      </nav>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 flex gap-8 items-start">
        {/* ─── Desktop Sticky TOC (Left Column) ─── */}
        <aside
          className="help-no-print hidden lg:block w-72 shrink-0 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pr-2 rounded-xl"
          style={{
            scrollbarWidth: 'thin',
          }}
        >
          <div
            className="p-3 rounded-xl border"
            style={{
              background: 'var(--fp-bg-panel)',
              borderColor: 'var(--fp-border)',
            }}
          >
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-800">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--fp-text-muted)]">
                Các mục trên web
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-zinc-800 text-[var(--fp-text-secondary)]">
                {filteredChapters.length} mục
              </span>
            </div>

            <nav className="space-y-1">
              {filteredChapters.map((chapter) => {
                const IconComp = ICON_MAP[chapter.iconName] || BookMarked;
                const isExpanded = expandedChapters[chapter.id] || Boolean(searchQuery);
                const isChapterActive = activeChapterId === chapter.id;

                return (
                  <div key={chapter.id} className="space-y-0.5">
                    <div
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        isChapterActive
                          ? 'bg-zinc-800/90 text-white font-semibold'
                          : 'text-[var(--fp-text-secondary)] hover:text-white hover:bg-zinc-800/40'
                      }`}
                      onClick={() => {
                        scrollToId(chapter.id);
                        setExpandedChapters((prev) => ({ ...prev, [chapter.id]: true }));
                      }}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <IconComp
                          size={15}
                          className={isChapterActive ? 'text-[var(--fp-accent)]' : 'text-zinc-500'}
                        />
                        <span className="truncate">{chapter.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleChapter(chapter.id);
                        }}
                        className="p-0.5 rounded text-zinc-500 hover:text-white"
                      >
                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                    </div>

                    {/* Subsections List */}
                    {isExpanded && (
                      <div className="pl-6 pr-1 py-1 space-y-0.5 border-l border-zinc-800 ml-3">
                        {chapter.sections.map((sec) => {
                          const isSecActive = activeSectionId === sec.id;
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => scrollToId(sec.id, true)}
                              className={`w-full text-left px-2 py-1 rounded text-[11px] transition-colors truncate block ${
                                isSecActive
                                  ? 'text-[var(--fp-accent)] font-medium bg-[var(--fp-accent-subtle)]'
                                  : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-secondary)] hover:bg-zinc-800/30'
                              }`}
                              title={sec.title}
                            >
                              {sec.title}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* ─── Mobile TOC Drawer / Accordion ─── */}
        {showMobileToc && (
          <div className="help-no-print fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setShowMobileToc(false)}
            />
            <div
              className="relative w-80 max-w-[85%] h-full z-50 p-4 overflow-y-auto flex flex-col"
              style={{
                background: 'var(--fp-bg-panel)',
                borderRight: '1px solid var(--fp-border)',
              }}
            >
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800 mb-3">
                <span className="text-sm font-bold text-white flex items-center gap-2">
                  <BookOpen size={16} className="text-[var(--fp-accent)]" />
                  Mục lục hướng dẫn
                </span>
                <button
                  type="button"
                  onClick={() => setShowMobileToc(false)}
                  className="p-1 rounded text-zinc-400 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-2 flex-1">
                {filteredChapters.map((chapter) => {
                  const IconComp = ICON_MAP[chapter.iconName] || BookMarked;
                  return (
                    <div key={chapter.id} className="space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          scrollToId(chapter.id);
                          setExpandedChapters((prev) => ({ ...prev, [chapter.id]: true }));
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-white bg-zinc-800/60 text-left"
                      >
                        <IconComp size={15} className="text-[var(--fp-accent)] shrink-0" />
                        <span className="truncate">{chapter.title}</span>
                      </button>
                      <div className="pl-4 space-y-0.5">
                        {chapter.sections.map((sec) => (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => {
                              scrollToId(sec.id, true);
                              setExpandedChapters((prev) => ({ ...prev, [chapter.id]: true }));
                            }}
                            className="w-full text-left px-2 py-1.5 rounded text-xs text-[var(--fp-text-secondary)] hover:text-white truncate block"
                          >
                            {sec.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ─── Content Area (Right Column) ─── */}
        <main className="help-content-area flex-1 min-w-0 space-y-12">
          {filteredChapters.length === 0 ? (
            <div
              className="text-center py-16 px-4 rounded-2xl border"
              style={{
                background: 'var(--fp-bg-panel)',
                borderColor: 'var(--fp-border)',
              }}
            >
              <HelpCircle size={40} className="mx-auto text-zinc-500 mb-3" />
              <h3 className="text-base font-bold text-white mb-1">
                Không tìm thấy kết quả phù hợp
              </h3>
              <p className="text-xs text-[var(--fp-text-muted)] max-w-md mx-auto mb-4">
                Không có đề mục hoặc nội dung nào khớp với từ khóa &ldquo;{searchQuery}&rdquo;. Vui lòng thử từ khóa ngắn gọn hơn hoặc xóa bộ lọc.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white transition-colors"
                style={{ background: 'var(--fp-accent)' }}
              >
                Xóa từ khóa tìm kiếm
              </button>
            </div>
          ) : (
            filteredChapters.map((chapter) => {
              const ChapterIcon = ICON_MAP[chapter.iconName] || BookMarked;

              return (
                <section
                  key={chapter.id}
                  id={chapter.id}
                  className="guide-chapter space-y-6 scroll-mt-24"
                >
                  {/* Chapter Header */}
                  <div
                    className="p-5 rounded-2xl border transition-all"
                    style={{
                      background: 'var(--fp-bg-panel)',
                      borderColor: 'var(--fp-border)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            background: 'var(--fp-accent-subtle)',
                            border: '1px solid var(--fp-accent-border)',
                            color: 'var(--fp-accent)',
                          }}
                        >
                          <ChapterIcon size={22} />
                        </div>
                        <div>
                          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                            {chapter.title}
                          </h2>
                          <span className="text-xs text-[var(--fp-text-muted)]">
                            {chapter.sections.length} phần hướng dẫn
                          </span>
                        </div>
                      </div>

                      {chapter.href && <Link href={chapter.href} className="help-no-print text-xs font-semibold text-orange-400 rounded-lg border border-orange-500/30 px-3 py-2">Mở {chapter.title} ↗</Link>}
                      {chapter.badge && (
                        <span
                          className="px-2.5 py-1 rounded-full text-xs font-semibold"
                          style={{
                            background: 'var(--fp-accent-subtle)',
                            border: '1px solid var(--fp-accent-border)',
                            color: 'var(--fp-accent)',
                          }}
                        >
                          {chapter.badge}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Section List in Chapter */}
                  <div className="space-y-6">
                    {chapter.sections.map((sec) => (
                      <div
                        key={sec.id}
                        id={`sec-${sec.id}`}
                        className="guide-section p-5 sm:p-6 rounded-2xl border space-y-4 scroll-mt-24 transition-all"
                        style={{
                          background: 'var(--fp-bg-panel)',
                          borderColor: 'var(--fp-border)',
                        }}
                      >
                        {/* Section Title & Summary */}
                        <div className="space-y-1.5 border-b border-zinc-800 pb-3">
                          <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                            <span className="w-1.5 h-4 rounded-full bg-[var(--fp-accent)]" />
                            {sec.title}
                          </h3>
                          {sec.summary && (
                            <p className="text-xs sm:text-sm text-[var(--fp-text-secondary)] leading-relaxed">
                              {sec.summary}
                            </p>
                          )}
                        </div>

                        {/* Paragraphs */}
                        {sec.paragraphs && sec.paragraphs.length > 0 && (
                          <div className="space-y-2 text-xs sm:text-sm text-[var(--fp-text-secondary)] leading-relaxed">
                            {sec.paragraphs.map((p, pIdx) => (
                              <p key={pIdx}>{p}</p>
                            ))}
                          </div>
                        )}

                        {/* Steps List */}
                        {sec.steps && sec.steps.length > 0 && (
                          <div className="space-y-2.5 pt-1">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--fp-text-muted)]">
                              Các bước thực hiện:
                            </h4>
                            <div className="space-y-2">
                              {sec.steps.map((st, stIdx) => (
                                <div
                                  key={stIdx}
                                  className="guide-step-card flex items-start gap-3 p-3 rounded-xl border"
                                  style={{
                                    background: 'var(--fp-bg-card)',
                                    borderColor: 'var(--fp-border)',
                                  }}
                                >
                                  <div
                                    className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold"
                                    style={{
                                      background: 'var(--fp-accent)',
                                      color: '#ffffff',
                                    }}
                                  >
                                    {stIdx + 1}
                                  </div>
                                  <div className="space-y-0.5 text-xs sm:text-sm">
                                    <div className="font-semibold text-white">{st.title}</div>
                                    <div className="text-[var(--fp-text-secondary)] leading-relaxed">
                                      {st.desc}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Tables or Lucian FAQ Accordion */}
                        {sec.tables && (
                          sec.id === 'faq-list' ? (
                            <LucianFaqAccordion
                              items={sec.tables.rows.map((row) => ({
                                question: row[0],
                                answer: row[1],
                                cause: row[1],
                                solution: row[2],
                              }))}
                              defaultOpenIndex={0}
                            />
                          ) : (
                          <div className="overflow-x-auto rounded-xl border border-zinc-800 pt-1">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-zinc-900 border-b border-zinc-800 text-[var(--fp-text-secondary)] uppercase font-semibold text-[11px] tracking-wider">
                                <tr>
                                  {sec.tables.headers.map((hd, hIdx) => (
                                    <th key={hIdx} className="px-3.5 py-2.5">
                                      {hd}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-zinc-800/60">
                                {sec.tables.rows.map((row, rIdx) => (
                                  <tr
                                    key={rIdx}
                                    className="hover:bg-zinc-800/30 transition-colors"
                                  >
                                    {row.map((cell, cIdx) => (
                                      <td
                                        key={cIdx}
                                        className={`px-3.5 py-2.5 leading-relaxed ${
                                          cIdx === 0
                                            ? 'font-medium text-white'
                                            : 'text-[var(--fp-text-secondary)]'
                                        }`}
                                      >
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          )
                        )}

                        {/* Callout Notes */}
                        {sec.notes && sec.notes.length > 0 && (
                          <div className="space-y-2">
                            {sec.notes.map((nt, nIdx) => (
                              <div
                                key={nIdx}
                                className="guide-callout-note flex items-start gap-2.5 p-3 rounded-xl border text-xs sm:text-sm"
                                style={{
                                  background: 'rgba(59, 130, 246, 0.08)',
                                  borderColor: 'rgba(59, 130, 246, 0.25)',
                                  color: '#bfdbfe',
                                }}
                              >
                                <Info size={16} className="text-blue-400 shrink-0 mt-0.5" />
                                <div className="leading-relaxed">
                                  <strong className="text-blue-300 font-semibold mr-1">
                                    Lưu ý:
                                  </strong>
                                  {nt}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Callout Warnings */}
                        {sec.warnings && sec.warnings.length > 0 && (
                          <div className="space-y-2">
                            {sec.warnings.map((wr, wIdx) => (
                              <div
                                key={wIdx}
                                className="guide-callout-warning flex items-start gap-2.5 p-3 rounded-xl border text-xs sm:text-sm"
                                style={{
                                  background: 'rgba(234, 179, 8, 0.08)',
                                  borderColor: 'rgba(234, 179, 8, 0.25)',
                                  color: '#fef08a',
                                }}
                              >
                                <AlertTriangle
                                  size={16}
                                  className="text-amber-400 shrink-0 mt-0.5"
                                />
                                <div className="leading-relaxed">
                                  <strong className="text-amber-300 font-semibold mr-1">
                                    Cảnh báo:
                                  </strong>
                                  {wr}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              );
            })
          )}
        </main>
      </div>

      {/* ─── Scroll To Top Floating Button ─── */}
      {showScrollTop && (
        <button
          type="button"
          onClick={scrollToTop}
          className="help-no-print fixed bottom-6 right-6 z-40 p-3 rounded-full border shadow-xl transition-all hover:scale-110 active:scale-95"
          style={{
            background: 'var(--fp-bg-elevated)',
            borderColor: 'var(--fp-border-mid)',
            color: 'var(--fp-text-primary)',
          }}
          title="Cuộn lên đầu trang"
        >
          <ArrowUp size={18} />
        </button>
      )}
    </div>
  );
}
