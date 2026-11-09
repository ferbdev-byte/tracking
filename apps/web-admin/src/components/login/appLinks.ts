/**
 * Where staff get the phone app (owner 09/11/2026: "thêm đường link ios vào web, thêm 2 icon android và ios"). Pure data, shown
 * under the login card; tests/app-download.test.ts checks it against apps/mobile/app.config.js.
 */
export const ANDROID_APK = {
  // EAS production build 11fa8524 (1.0.6, versionCode 11): the APK every phone runs, OTAs on branch production reach it.
  url: "https://expo.dev/artifacts/eas/csrNapnE9Mt5SQ9lFaS2nA7pa9jzzjSmWNCM1Bp7T8s.apk",
  version: "1.0.6",
  versionCode: 11,
  size: "181 MB",
  // EAS deletes this build's file on that day: put a newer build's link (or a company Drive copy) here before then.
  availableUntil: "2026-12-06",
};

/** The TestFlight public link once the iOS app exists (needs the owner's Apple Developer account); null until then. */
export const IOS_TESTFLIGHT_URL: string | null = null;

/** What an iPhone user can do while there is no iOS app yet. */
export const IPHONE_WAITING = [
  "App iPhone đang chờ tài khoản Apple Developer; có tài khoản sẽ cài qua TestFlight.",
  "Kế toán và quản lý dùng được ngay: mở trang này bằng Safari, bấm Chia sẻ rồi chọn “Thêm vào Màn hình chính”.",
  "Nhân viên chấm công dùng iPhone: tạm thời chưa chấm công được trên iPhone.",
];
