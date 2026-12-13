/**
 * Where staff get the phone app (owner 09/11/2026: "thêm đường link ios vào web, thêm 2 icon android và ios"). Pure data, shown
 * under the login card; tests/app-download.test.ts checks it against apps/mobile/app.config.js.
 */
export const ANDROID_APK = {
  // EAS production build e867c1c1 (1.0.6, versionCode 13): the dragon icon, the name BLS HUB and the paper splash. Same 1.0.6
  // runtime as the APK phones already run (versionCode 11), so OTAs on branch production reach both.
  url: "https://expo.dev/artifacts/eas/45YfPW92mdTTMBXaH2IRCTkysxdX2KG6i8tdxn3ogNQ.apk",
  version: "1.0.6",
  versionCode: 13,
  size: "181 MB",
  // EAS deletes this build's file on that day: put a newer build's link (or a company Drive copy) here before then.
  availableUntil: "2026-12-10",
};

/** The TestFlight public link once the iOS app exists (needs the owner's Apple Developer account); null until then. */
export const IOS_TESTFLIGHT_URL: string | null = null;

/** What an iPhone user can do while there is no iOS app yet. */
export const IPHONE_WAITING = [
  "App iPhone đang chờ tài khoản Apple Developer; có tài khoản sẽ cài qua TestFlight.",
  "Kế toán và quản lý dùng được ngay: mở trang này bằng Safari, bấm Chia sẻ rồi chọn “Thêm vào Màn hình chính”.",
  "Nhân viên dùng iPhone: chấm công tại admin.baolongscrap.vn/cham-cong bằng Safari, làm theo hướng dẫn trên trang.",
];
