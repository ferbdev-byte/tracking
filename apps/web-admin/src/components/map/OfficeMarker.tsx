import s from './OfficeMarker.module.css';

/** Animated company-office marker (dashboard map and employee route map). Static when the user prefers reduced motion. */
export default function OfficeMarker({ size = 44 }: { size?: number }) {
  return (
    <div className={s.marker} style={{ width: size, height: size }} role="img" aria-label="Văn phòng công ty">
      <span className={s.ring} aria-hidden="true" />
      <span className={s.ring} aria-hidden="true" />
      <span className={s.badge}>
        <svg className={s.svg} viewBox="0 0 24 24" aria-hidden="true">
          <path className={s.flag} d="M12 1.2h4.2l-1.1 1.3 1.1 1.3H12z" fill="#ef4444" />
          <path d="M12 1v3.6" stroke="#b91c1c" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M5 22V7.5L12 4.6l7 2.9V22z" fill="#ef4444" />
          <rect className={`${s.window} ${s.w1}`} x="7.4" y="9" width="3" height="2.6" rx=".5" />
          <rect className={`${s.window} ${s.w2}`} x="13.6" y="9" width="3" height="2.6" rx=".5" />
          <rect className={`${s.window} ${s.w3}`} x="7.4" y="13" width="3" height="2.6" rx=".5" />
          <rect className={`${s.window} ${s.w4}`} x="13.6" y="13" width="3" height="2.6" rx=".5" />
          <rect className={`${s.window} ${s.w5}`} x="7.4" y="17" width="3" height="2.6" rx=".5" />
          <rect className={`${s.window} ${s.w6}`} x="13.6" y="17" width="3" height="2.6" rx=".5" />
          <path d="M3.5 22h17" stroke="#b91c1c" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </span>
    </div>
  );
}
