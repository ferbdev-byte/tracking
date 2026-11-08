'use client';
import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { authFetch, getUserInfo } from '@/lib/auth';
import { StateBlock } from '@/components/calm/StateBlock';
import { SysHead } from '@/components/calm/sys/SysHead';
import { activeStep, clockLabel } from '@/components/accounting/videoGuideLogic';
import { canViewItGuides, downloadName, stepsByPart, type ItLesson } from '@/components/calm/sys/itGuidesLogic';
import '@/components/calm/sys/calm-sys.css';
import '@/components/accounting/accounting-calm.css';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

/**
 * Hướng dẫn kỹ thuật: videos that help IT guide the owner and the accountant (first: nối ACB của kế toán vào SePay). IT role
 * only: the page checks the role, and the API refuses every other role. The video is fetched with the token and played from a
 * local blob, so it never has a public address.
 */
export default function ItGuidesPage() {
  const [role, setRole] = useState<string | null | undefined>(undefined);
  const [lessons, setLessons] = useState<ItLesson[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setRole(getUserInfo()?.role ?? null), 0); // after hydration: the role lives in localStorage
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!canViewItGuides(role)) return;
    authFetch(`${API}/api/v1/it-guides`)
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 403 ? 'Máy chủ chỉ cho vai trò IT xem hướng dẫn này.' : 'Chưa tải được hướng dẫn. Tải lại trang.');
        setLessons(((await r.json()) as { lessons: ItLesson[] }).lessons);
      })
      .catch((e: Error) => setError(e.message));
  }, [role]);

  if (role === undefined) return <Frame><StateBlock kind="loading" title="Đang kiểm tra quyền truy cập…" lines={3} /></Frame>;
  if (!canViewItGuides(role)) {
    return (
      <Frame>
        <StateBlock kind="forbidden" title="Không có quyền truy cập" message={`Hướng dẫn kỹ thuật chỉ dành cho tài khoản vai trò IT. Vai trò hiện tại: ${role ?? 'chưa đăng nhập'}.`} actionLabel="Quay lại Bảng điều khiển" actionHref="/" />
      </Frame>
    );
  }
  return (
    <div className="sys-page">
      <div className="sys-page-inner" style={{ maxWidth: 1180 }}>
        <SysHead title="Hướng dẫn kỹ thuật" subtitle="Video và các bước để IT hướng dẫn chủ và kế toán. Chỉ tài khoản vai trò IT thấy trang này." />
        {error && <StateBlock kind="error" title="Chưa tải được" message={error} />}
        {!error && lessons === null && <StateBlock kind="loading" title="Đang tải hướng dẫn…" lines={4} />}
        {lessons?.map((l) => <Lesson key={l.id} lesson={l} />)}
      </div>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="sys-page"><div className="sys-page-inner" style={{ maxWidth: 640 }}>{children}</div></div>;
}

function Lesson({ lesson }: { lesson: ItLesson }) {
  const [media, setMedia] = useState<{ video: string; poster: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let live = true;
    let urls: string[] = [];
    Promise.all([lesson.video, lesson.poster].map((p) => authFetch(`${API}/api/v1${p}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })))
      .then((blobs) => {
        urls = blobs.map((b) => URL.createObjectURL(b));
        if (live) setMedia({ video: urls[0], poster: urls[1] }); else urls.forEach((u) => URL.revokeObjectURL(u));
      })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [lesson.video, lesson.poster]);
  const playing = activeStep(lesson.steps, time);
  const jump = (at: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = at;
    setTime(at);
    void v.play().catch(() => {});
  };
  const groups = stepsByPart(lesson);
  return (
    <>
      <section className="sys-card sys-card--pad acct-video" aria-labelledby={`it-${lesson.id}`}>
        <h2 id={`it-${lesson.id}`} className="acct-h2">{lesson.title}</h2>
        <p className="acct-caption" style={{ margin: '2px 0 14px' }}>{lesson.summary}</p>
        <div className="acct-video-main">
          <div className="acct-video-player">
            {media ? (
              <video ref={video} controls preload="metadata" playsInline poster={media.poster} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} aria-label={`Video: ${lesson.title}`}>
                <source src={media.video} type="video/webm" />
                <p>Trình duyệt này chưa phát được video. Làm theo các bước bên cạnh, hoặc mở trang bằng Chrome, Edge hoặc Cốc Cốc.</p>
              </video>
            ) : failed ? (
              <StateBlock kind="error" title="Chưa tải được video" message="Tải lại trang. Các bước vẫn đọc được ở bên cạnh và bên dưới." />
            ) : (
              <StateBlock kind="loading" title="Đang tải video…" lines={3} />
            )}
            <div className="acct-video-meta">
              <p className="acct-caption" style={{ margin: 0 }}>
                {clockLabel(lesson.duration)} · {lesson.steps.length} bước
                {media && <> · <a href={media.video} download={downloadName(lesson.id)} className="acct-link"><Download size={13} aria-hidden="true" /> Tải video</a></>}
              </p>
            </div>
          </div>
          <ol className="acct-video-steps" aria-label={`Các bước: ${lesson.title}`}>
            {lesson.steps.map((s, i) => (
              <li key={i}>
                {(i === 0 || s.part !== lesson.steps[i - 1].part) && <p className="acct-strong" style={{ margin: i ? '8px 0 4px' : '0 0 4px' }}>{lesson.parts?.find((p) => p.id === s.part)?.title}</p>}
                <button type="button" className="acct-video-step" aria-current={i === playing ? 'step' : undefined} onClick={() => jump(s.at)} disabled={!media}>
                  <span className="acct-step-no" aria-hidden="true">{i + 1}</span>
                  <span className="acct-video-step-text">{s.text}</span>
                  <span className="acct-video-step-time">{clockLabel(s.at)}</span>
                </button>
              </li>
            ))}
            <li className="acct-video-result"><strong>Kết quả:</strong> {lesson.result}</li>
          </ol>
        </div>
      </section>

      <section className="sys-card sys-card--pad" aria-labelledby={`it-${lesson.id}-steps`}>
        <h2 id={`it-${lesson.id}-steps`} className="acct-h2">Các bước bằng chữ</h2>
        <p className="acct-caption" style={{ margin: '2px 0 12px' }}>Cùng nội dung với video, để đọc lại hoặc đọc cho chủ và kế toán làm theo.</p>
        {groups.map((g) => (
          <div key={g.part.id} style={{ marginTop: 16 }}>
            <h3 className="acct-h3">{g.part.title}{g.part.who && <span className="acct-caption" style={{ fontWeight: 400 }}> · {g.part.who}</span>}</h3>
            <ol className="acct-howto" aria-label={g.part.title} style={{ marginTop: 8 }}>
              {g.steps.map((s) => (
                <li key={s.no}>
                  <span className="acct-step-no" aria-hidden="true">{s.no}</span>
                  <span>
                    {s.text}
                    {s.detail && <ul style={{ margin: '6px 0 0', paddingLeft: 18, listStyle: 'disc' }}>{s.detail.map((d) => <li key={d}>{d}</li>)}</ul>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>

      {Boolean(lesson.notes?.length || lesson.sources?.length) && (
        <section className="sys-card sys-card--pad" aria-labelledby={`it-${lesson.id}-notes`}>
          <h2 id={`it-${lesson.id}-notes`} className="acct-h2">Lưu ý và nguồn</h2>
          {lesson.notes && <ul style={{ margin: '10px 0 0', paddingLeft: 18, lineHeight: 1.6, listStyle: 'disc' }}>{lesson.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          {lesson.sources && (
            <ul style={{ margin: '12px 0 0', paddingLeft: 18, lineHeight: 1.6, listStyle: 'disc' }}>
              {lesson.sources.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noreferrer" className="acct-link">{s.title}</a> <span className="acct-caption">(đọc ngày {s.read})</span></li>)}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
