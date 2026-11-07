"use client";
import { useEffect, useRef, useState } from "react";
import { Download, PlayCircle } from "lucide-react";
import { activeStep, clockLabel, groupsFor, lessonFromHash, lessonsFor, type VideoLesson } from "./videoGuideLogic";

/**
 * "Video hướng dẫn từng bước" on /accounting/guide: one player, the lesson's steps beside it (the step playing is highlighted;
 * a click jumps the video there), and the lessons for the role below. "#video-<id>" opens a lesson (the pages' video buttons).
 */
export default function VideoGuide({ owner }: { owner: boolean }) {
  const lessons = lessonsFor(owner);
  const [picked, setPicked] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    const fromHash = () => {
      const l = lessonFromHash(window.location.hash, owner);
      if (!l) return;
      setPicked(l.id);
      setTime(0);
      top.current?.scrollIntoView({ block: "start" });
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [owner]);
  const lesson = lessons.find((l) => l.id === picked) ?? lessons[0];
  if (!lesson) return null;
  const playing = activeStep(lesson.steps, time);
  const choose = (l: VideoLesson) => {
    setPicked(l.id);
    setTime(0);
    window.history.replaceState(null, "", `#video-${l.id}`);
    top.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const jump = (at: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = at;
    setTime(at);
    void v.play().catch(() => {});
  };
  return (
    <section id="video" ref={top} className="acct-card acct-video mb-4" aria-labelledby="video-title" style={{ scrollMarginTop: 16 }}>
      <h2 id="video-title" className="acct-h2">Video hướng dẫn từng bước</h2>
      <p className="acct-caption" style={{ margin: "2px 0 14px" }}>
        Mỗi video là thao tác thật trên màn hình, có phụ đề từng bước. Bấm một bước bên cạnh để tua đến đúng chỗ. Dữ liệu trong video là dữ liệu thử.
      </p>
      <div className="acct-video-main">
        <div className="acct-video-player">
          <video key={lesson.id} ref={video} controls preload="metadata" playsInline poster={lesson.poster}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} aria-label={`Video: ${lesson.title}`}>
            <source src={lesson.video} type="video/webm" />
            <p>Trình duyệt này chưa phát được video. Làm theo các bước bên cạnh, hoặc mở trang bằng Chrome, Edge hoặc Cốc Cốc.</p>
          </video>
          <div className="acct-video-meta">
            <h3 className="acct-h3" style={{ margin: 0 }}>{lesson.title}</h3>
            <p style={{ margin: 0 }}>{lesson.summary}</p>
            <p className="acct-caption" style={{ margin: 0 }}>
              {clockLabel(lesson.duration)} · {lesson.steps.length} bước ·{" "}
              <a href={lesson.video} download className="acct-link"><Download size={13} aria-hidden="true" /> Tải video</a>
            </p>
          </div>
        </div>
        <ol className="acct-video-steps" aria-label={`Các bước: ${lesson.title}`}>
          {lesson.steps.map((s, i) => (
            <li key={`${lesson.id}-${i}`}>
              <button type="button" className="acct-video-step" aria-current={i === playing ? "step" : undefined} onClick={() => jump(s.at)}>
                <span className="acct-step-no" aria-hidden="true">{i + 1}</span>
                <span className="acct-video-step-text">{s.text}</span>
                <span className="acct-video-step-time">{clockLabel(s.at)}</span>
              </button>
            </li>
          ))}
          <li className="acct-video-result"><strong>Kết quả:</strong> {lesson.result}</li>
        </ol>
      </div>
      {groupsFor(owner).map((g) => (
        <div key={g.who} className="acct-video-group">
          <h3 className="acct-h3" style={{ margin: 0 }}>{g.title}</h3>
          <p className="acct-caption" style={{ margin: "2px 0 10px" }}>{g.hint}</p>
          <ul className="acct-video-cards">
            {g.lessons.map((l) => (
              <li key={l.id}>
                <button type="button" className="acct-video-card" aria-pressed={l.id === lesson.id} onClick={() => choose(l)}>
                  <span className="acct-video-thumb">
                    <img src={l.poster} alt="" loading="lazy" width={1280} height={800} />
                    <PlayCircle size={28} aria-hidden="true" />
                  </span>
                  <span className="acct-video-card-title">{l.title}</span>
                  <span className="acct-caption">{clockLabel(l.duration)} · {l.steps.length} bước</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
