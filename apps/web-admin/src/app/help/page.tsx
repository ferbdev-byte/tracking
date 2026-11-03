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
  Menu,
} from 'lucide-react';
import { getUserInfo, canViewHelp } from '@/lib/auth';
import { reportSearchText } from '@/lib/reportReview';
import { WORKSPACE_HELP } from '@/content/workspaceHelp';
import { LucianFaqAccordion } from '@/components/ui/LucianFaqAccordion';
import { StateBlock } from '@/components/calm/StateBlock';
import { Chip } from '@/components/calm/Chip';
import { Drawer } from '@/components/calm/Drawer';
import { SysHead } from '@/components/calm/sys/SysHead';
import { chaptersForRole, countSections, filterHelpChapters, initialExpanded, resolveHashTarget } from '@/components/calm/sys/helpLogic';
import '@/components/calm/sys/calm-sys.css';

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

const SCROLL_OFFSET = 24;

export default function AdminHelpPage() {
  const [userInfo, setUserInfo] = useState<{ username: string; role: string } | null>(null);
  const ADMIN_GUIDE_DATA = useMemo(() => chaptersForRole(WORKSPACE_HELP, userInfo?.role), [userInfo?.role]);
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
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>(() => initialExpanded(ADMIN_GUIDE_DATA));
  const [showMobileToc, setShowMobileToc] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Handle Search Filtering (SH-272)
  const filteredChapters = useMemo(() => filterHelpChapters(ADMIN_GUIDE_DATA, searchQuery, reportSearchText), [searchQuery, ADMIN_GUIDE_DATA]);

  // Count total matches
  const totalMatchedSections = useMemo(() => countSections(filteredChapters), [filteredChapters]);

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
      const top = el.getBoundingClientRect().top - parent.getBoundingClientRect().top + parent.scrollTop - SCROLL_OFFSET;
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

  // Monitor scroll for ScrollToTop button & Active TOC highlight with IntersectionObserver (SH-275, SH-280)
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

  // Handle URL hash navigation on mount after auth guard finishes (SH-277)
  useEffect(() => {
    if (isAuthChecking || !userInfo || !canViewHelp(userInfo.role)) return;

    const target = resolveHashTarget(ADMIN_GUIDE_DATA, window.location.hash);
    if (!target) return;

    // Né rule react-hooks/set-state-in-effect & đợi DOM render layout trước khi cuộn
    const timer = setTimeout(() => {
      if (target.parentChapterId) {
        const chapterId = target.parentChapterId;
        setExpandedChapters((prev) => ({ ...prev, [chapterId]: true }));
      }
      scrollToId(target.baseId, target.isSection);
    }, 100);
    return () => clearTimeout(timer);
  }, [isAuthChecking, userInfo]);

  // SH-270: đang kiểm tra quyền
  if (isAuthChecking) {
    return (
      <div className="sys-page">
        <div className="sys-page-inner" style={{ maxWidth: 640 }}>
          <StateBlock kind="loading" title="Đang xác thực quyền truy cập..." lines={4} />
        </div>
      </div>
    );
  }

  // SH-270: không có quyền (chỉ SUPER_ADMIN và IT)
  if (!userInfo || !canViewHelp(userInfo.role)) {
    return (
      <div className="sys-page">
        <div className="sys-page-inner" style={{ maxWidth: 640 }}>
          <StateBlock
            kind="forbidden"
            title="Không có quyền truy cập"
            message={`Tài liệu hướng dẫn vận hành chuyên sâu và quy chuẩn kỹ thuật của hệ thống chỉ dành riêng cho các tài khoản có vai trò SUPER_ADMIN hoặc IT. Vai trò hiện tại: ${userInfo?.role ?? 'chưa đăng nhập'}.`}
            actionLabel="Quay lại Bảng điều khiển"
            actionHref="/"
          />
        </div>
      </div>
    );
  }

  const tocList = (onPick: () => void) =>
    filteredChapters.map((chapter) => {
      const IconComp = ICON_MAP[chapter.iconName] || BookMarked;
      const isExpanded = expandedChapters[chapter.id] || Boolean(searchQuery);
      const isChapterActive = activeChapterId === chapter.id;
      return (
        <div key={chapter.id}>
          <div className="sys-toc-row">
            <button
              type="button"
              className="sys-rowbtn"
              aria-current={isChapterActive ? 'true' : undefined}
              onClick={() => {
                scrollToId(chapter.id);
                setExpandedChapters((prev) => ({ ...prev, [chapter.id]: true }));
                onPick();
              }}
            >
              <IconComp size={15} aria-hidden="true" className={isChapterActive ? '' : 'sys-muted'} />
              <span className="sys-truncate">{chapter.title}</span>
            </button>
            <button
              type="button"
              className="calm-btn calm-btn--sm sys-btn-icon"
              style={{ width: 28, minHeight: 28 }}
              onClick={(e) => {
                e.stopPropagation();
                toggleChapter(chapter.id);
              }}
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? 'Thu gọn' : 'Mở rộng'} ${chapter.title}`}
            >
              {isExpanded ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
            </button>
          </div>
          {isExpanded &&
            chapter.sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                className="sys-toc-sec"
                aria-current={activeSectionId === sec.id ? 'true' : undefined}
                onClick={() => {
                  scrollToId(sec.id, true);
                  setExpandedChapters((prev) => ({ ...prev, [chapter.id]: true }));
                  onPick();
                }}
                title={sec.title}
              >
                {sec.title}
              </button>
            ))}
        </div>
      );
    });

  return (
    <div ref={motionScope} data-fp-motion-scope className="sys-page">
      <div className="sys-page-inner">
        {/* SH-271, SH-273, SH-276 */}
        <div className="sys-no-print">
          <SysHead
            title="Hướng dẫn theo chức năng web"
            chips={<Chip tone="info">SUPER_ADMIN &amp; IT</Chip>}
            subtitle="Chọn đúng mục trên menu, xem các bước và mở màn hình để thao tác."
            actions={
              <>
                <button type="button" className="calm-btn" onClick={handlePrint} title="In ra giấy hoặc Lưu dưới dạng file PDF">
                  <Printer size={16} aria-hidden="true" />
                  <span className="sys-lg-only-inline">In / Lưu PDF</span>
                  <span className="sys-lt-lg-only-inline">In</span>
                </button>
                <button
                  type="button"
                  className="calm-btn sys-lt-lg-only-inline"
                  onClick={() => setShowMobileToc(!showMobileToc)}
                  aria-haspopup="dialog"
                  aria-expanded={showMobileToc}
                >
                  <Menu size={16} aria-hidden="true" />
                  <span>Mục lục</span>
                </button>
              </>
            }
          />
        </div>

        {/* SH-272: tìm kiếm */}
        <div className="sys-row sys-no-print" style={{ gap: 12 }}>
          <div className="sys-field" style={{ flex: '1 1 320px', maxWidth: 520 }}>
            <label htmlFor="help-search" className="sys-sr-only">Tìm nội dung, thao tác</label>
            <span className="sys-field-icon"><Search size={16} aria-hidden="true" /></span>
            <input
              id="help-search"
              type="search"
              className="sys-inp sys-inp--icon sys-inp--clear"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nội dung, thao tác..."
            />
            {searchQuery && (
              <button type="button" className="sys-field-clear" onClick={() => setSearchQuery('')} title="Xóa tìm kiếm" aria-label="Xóa tìm kiếm">
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          {searchQuery.trim() && (
            <>
              <span className="sys-muted">
                Tìm thấy <strong className="sys-strong" style={{ color: 'var(--calm-navy)' }}>{totalMatchedSections}</strong> mục khớp với từ khóa &ldquo;{searchQuery}&rdquo;
              </span>
              <button type="button" className="sys-linkbtn" onClick={() => setSearchQuery('')}>Xem tất cả</button>
            </>
          )}
        </div>

        {/* SH-273: tiêu đề chỉ hiện khi in */}
        <div className="sys-print-only">
          <h1 style={{ fontSize: '18pt', fontWeight: 'bold', margin: '0 0 6px 0' }}>TÀI LIỆU HƯỚNG DẪN QUẢN TRỊ VIÊN — FIELDPULSE</h1>
          <p style={{ margin: 0, fontSize: '10pt', color: '#555' }}>
            Hệ thống Quản lý Chấm công &amp; Giám sát Hiện trường | Ngày xuất bản: {new Date().toLocaleDateString('vi-VN')}
          </p>
        </div>

        {/* SH-274: liên kết nhanh */}
        <nav aria-label="Mở chức năng từ hướng dẫn" className="sys-row sys-no-print">
          <span className="sys-caption">Mở nhanh:</span>
          {ADMIN_GUIDE_DATA.filter((item) => item.href).map((item) => (
            <Link key={item.id} href={item.href!} className="calm-btn calm-btn--sm">Mở {item.title} ↗</Link>
          ))}
        </nav>

        {filteredChapters.length === 0 ? (
          <StateBlock
            kind="empty"
            title="Không tìm thấy kết quả phù hợp"
            message={`Không có đề mục hoặc nội dung nào khớp với từ khóa “${searchQuery}”. Vui lòng thử từ khóa ngắn gọn hơn hoặc xóa bộ lọc.`}
            actionLabel="Xóa từ khóa tìm kiếm"
            onAction={() => setSearchQuery('')}
            className="sys-center"
          />
        ) : (
          <div className="sys-help-layout">
            {/* SH-275: TOC desktop dính */}
            <aside className="sys-card sys-toc sys-no-print" aria-label="Mục lục hướng dẫn">
              <div className="sys-toc-head">
                <span className="sys-strong" style={{ flex: 1 }}>Các mục trên web</span>
                <Chip tone="mute">{filteredChapters.length} mục</Chip>
              </div>
              <nav aria-label="Các mục trên web" className="sys-toc-drawer">{tocList(() => {})}</nav>
            </aside>

            {/* SH-278, SH-279: nội dung */}
            <main className="sys-help-main">
              {filteredChapters.map((chapter) => {
                const ChapterIcon = ICON_MAP[chapter.iconName] || BookMarked;
                return (
                  <section key={chapter.id} id={chapter.id} className="sys-card sys-chapter" aria-labelledby={`h-${chapter.id}`}>
                    <div className="sys-chapter-head">
                      <span className="sys-chapter-icon" aria-hidden="true"><ChapterIcon size={20} /></span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <h2 id={`h-${chapter.id}`} className="sys-card-title" style={{ fontSize: 18 }}>{chapter.title}</h2>
                        <div className="sys-caption">{chapter.sections.length} phần hướng dẫn</div>
                      </div>
                      {chapter.badge && <Chip tone="info">{chapter.badge}</Chip>}
                      {chapter.href && (
                        <Link href={chapter.href} className="calm-btn calm-btn--sm sys-no-print">Mở {chapter.title} ↗</Link>
                      )}
                    </div>

                    {chapter.sections.map((sec) => (
                      <div key={sec.id} id={`sec-${sec.id}`} className="sys-section">
                        <div>
                          <h3 className="sys-strong" style={{ margin: 0, fontSize: 15, lineHeight: '22px' }}>{sec.title}</h3>
                          {sec.summary && <p className="sys-muted" style={{ margin: '2px 0 0' }}>{sec.summary}</p>}
                        </div>

                        {sec.paragraphs && sec.paragraphs.length > 0 && (
                          <div className="sys-stack sys-muted">
                            {sec.paragraphs.map((p, pIdx) => <p key={pIdx} style={{ margin: 0 }}>{p}</p>)}
                          </div>
                        )}

                        {sec.steps && sec.steps.length > 0 && (
                          <div className="sys-stack">
                            <div className="sys-steps-label">Các bước thực hiện:</div>
                            {sec.steps.map((st, stIdx) => (
                              <div key={stIdx} className="sys-step">
                                <span className="sys-step-num" aria-hidden="true">{stIdx + 1}</span>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div className="sys-strong">{st.title}</div>
                                  <div className="sys-muted">{st.desc}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {sec.tables &&
                          (sec.id === 'faq-list' ? (
                            <LucianFaqAccordion
                              items={sec.tables.rows.map((row) => ({ question: row[0], answer: row[1], cause: row[1], solution: row[2] }))}
                              defaultOpenIndex={0}
                            />
                          ) : (
                            <div className="sys-help-table-wrap">
                              <table className="sys-table">
                                <thead>
                                  <tr>{sec.tables.headers.map((hd, hIdx) => <th key={hIdx} scope="col">{hd}</th>)}</tr>
                                </thead>
                                <tbody>
                                  {sec.tables.rows.map((row, rIdx) => (
                                    <tr key={rIdx}>
                                      {row.map((cell, cIdx) => (
                                        <td key={cIdx} className={cIdx === 0 ? 'sys-strong' : 'sys-muted'}>{cell}</td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ))}

                        {sec.notes && sec.notes.length > 0 && (
                          <div className="sys-stack">
                            {sec.notes.map((nt, nIdx) => (
                              <div key={nIdx} className="sys-callout sys-callout--note">
                                <Info size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
                                <div><strong className="sys-strong">Lưu ý:</strong> {nt}</div>
                              </div>
                            ))}
                          </div>
                        )}

                        {sec.warnings && sec.warnings.length > 0 && (
                          <div className="sys-stack">
                            {sec.warnings.map((wr, wIdx) => (
                              <div key={wIdx} className="sys-callout sys-callout--warn">
                                <AlertTriangle size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
                                <div><strong className="sys-strong">Cảnh báo:</strong> {wr}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </section>
                );
              })}
            </main>
          </div>
        )}
      </div>

      {/* SH-276: Mục lục mobile (drawer) */}
      <Drawer open={showMobileToc} onClose={() => setShowMobileToc(false)} title="Mục lục hướng dẫn" closeLabel="Đóng mục lục" width={360} className="sys-no-print">
        <nav aria-label="Mục lục hướng dẫn" className="sys-toc-drawer">{tocList(() => setShowMobileToc(false))}</nav>
      </Drawer>

      {/* SH-280: cuộn lên đầu trang sau 400 px */}
      {showScrollTop && (
        <button type="button" onClick={scrollToTop} className="calm-btn sys-scrolltop sys-no-print" title="Cuộn lên đầu trang" aria-label="Cuộn lên đầu trang">
          <ArrowUp size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
