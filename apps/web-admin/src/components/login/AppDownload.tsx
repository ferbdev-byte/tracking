'use client';

import { useState } from 'react';
import { ANDROID_APK, IOS_TESTFLIGHT_URL, IPHONE_WAITING } from './appLinks';

// Platform marks, drawn inline (no extra request): Android from Material Symbols (Apache-2.0), Apple from Simple Icons (CC0).
function AndroidMark() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85a.637.637 0 0 0-.83.22l-1.88 3.24a11.43 11.43 0 0 0-8.94 0L5.65 5.67a.643.643 0 0 0-.87-.2c-.28.18-.37.54-.22.83L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52zM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z" />
    </svg>
  );
}
function AppleMark() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

/**
 * "Ứng dụng điện thoại" under the login card: Android downloads the APK every phone runs; iPhone opens TestFlight once the iOS
 * app exists, and until then says what an iPhone user can do (the web from the home screen for the office, no app for staff yet).
 */
export default function AppDownload() {
  const [iphoneOpen, setIphoneOpen] = useState(false);
  return (
    <section className="calm-login-apps" aria-labelledby="login-apps-h">
      <h2 id="login-apps-h" className="calm-login-apps-h">Ứng dụng điện thoại cho nhân viên</h2>
      <div className="calm-login-apps-row">
        <a className="calm-login-app" href={ANDROID_APK.url} aria-label={`Tải app Bảo Long Scrap Hub cho Android, bản ${ANDROID_APK.version}, ${ANDROID_APK.size}`}>
          <AndroidMark />
          <span className="calm-login-app-text">
            <span className="calm-login-app-small">Tải cho</span>
            <span className="calm-login-app-big">Android</span>
          </span>
        </a>
        {IOS_TESTFLIGHT_URL ? (
          <a className="calm-login-app" href={IOS_TESTFLIGHT_URL} target="_blank" rel="noopener noreferrer" aria-label="Cài app Bảo Long Scrap Hub cho iPhone qua TestFlight">
            <AppleMark />
            <span className="calm-login-app-text">
              <span className="calm-login-app-small">Cài cho</span>
              <span className="calm-login-app-big">iPhone</span>
            </span>
          </a>
        ) : (
          <button type="button" className="calm-login-app" aria-expanded={iphoneOpen} aria-controls="login-apps-iphone" onClick={() => setIphoneOpen((v) => !v)}>
            <AppleMark />
            <span className="calm-login-app-text">
              <span className="calm-login-app-small">Dùng trên</span>
              <span className="calm-login-app-big">iPhone</span>
            </span>
          </button>
        )}
      </div>
      <p className="calm-login-apps-hint">
        Android: bản {ANDROID_APK.version}, {ANDROID_APK.size}. Mở link trên điện thoại, tải xong bấm mở file; máy hỏi thì cho phép cài từ trình duyệt.
      </p>
      {!IOS_TESTFLIGHT_URL && iphoneOpen ? (
        <ul id="login-apps-iphone" className="calm-login-apps-ios">
          {IPHONE_WAITING.map((line) => <li key={line}>{line}</li>)}
        </ul>
      ) : null}
    </section>
  );
}
