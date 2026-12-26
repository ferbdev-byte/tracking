/**
 * Where staff get the phone app (owner 09/11/2026: "thêm đường link ios vào web, thêm 2 icon android và ios"). Pure data, shown
 * under the login card; tests/app-download.test.ts checks it against apps/mobile/app.config.js.
 */
export const ANDROID_APK = {
  // EAS production build 584552b0 (1.0.8, versionCode 14, 26/12/2026): kieu C rut gon theo vai, icon nen suong + widget icon dong, sua GPS. Runtime 1.0.8.
  url: "https://expo.dev/artifacts/eas/nbED27MSXd0D7J70xhfgWQbZWKFwRbX3nXYfSP8gYkk.apk",
  version: "1.0.8",
  versionCode: 14,
  size: "174 MB",
  // EAS deletes this build's file on that day: put a newer build's link (or a company Drive copy) here before then.
  availableUntil: "2027-01-25",
};

/** The TestFlight public link once the iOS app exists (needs the owner's Apple Developer account); null until then. */
export const IOS_TESTFLIGHT_URL: string | null = null;

/** What an iPhone user can do while there is no iOS app yet. */
export const IPHONE_WAITING = [
  "App iPhone đang chờ tài khoản Apple Developer; có tài khoản sẽ cài qua TestFlight.",
  "Kế toán và quản lý dùng được ngay: mở trang này bằng Safari, bấm Chia sẻ rồi chọn “Thêm vào Màn hình chính”.",
  "Nhân viên dùng iPhone: chấm công tại admin.baolongscrap.vn/cham-cong bằng Safari, làm theo hướng dẫn trên trang.",
];
