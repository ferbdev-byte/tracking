// Đề xuất B240 (25/12/2026): APP_VARIANT=demo (eas.json profile "demo") builds a second app that installs beside the
// real one. With APP_VARIANT unset every value below is the real app's (tests/app-variant.test.cjs).
const demo = () => process.env.APP_VARIANT === "demo";

module.exports = ({ config }) => ({
  ...config,
  name: demo() ? "BLS HUB Demo" : "BLS HUB",
  slug: "mobile",
  version: "1.0.8",
  orientation: "portrait",
  icon: demo() ? "./assets/demo/icon.png" : "./assets/icon.png",
  userInterfaceStyle: "light",
  ios: {
    supportsTablet: true,
    bundleIdentifier: demo() ? "com.tracking.mobile.demo" : "com.tracking.mobile",
    infoPlist: {
      UIBackgroundModes: [
        "location",
        "fetch"
      ]
    }
  },
  android: {
    package: demo() ? "com.tracking.mobile.demo" : "com.tracking.mobile",
    versionCode: 14,
    // demo: only its own Firebase file (EAS file env GOOGLE_SERVICES_JSON_DEMO); the production file names another package and
    // fails the build, so without it the demo builds with no push (registerPushNotifications catches and returns false)
    googleServicesFile: demo() ? process.env.GOOGLE_SERVICES_JSON_DEMO : (process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json"), // EAS file env (production); repo public nen khong giu tep
    adaptiveIcon: {
      backgroundColor: "#F1F4EE",
      foregroundImage: demo() ? "./assets/demo/android-icon-foreground.png" : "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png"
    },
    predictiveBackGestureEnabled: false,
    permissions: [
      "ACCESS_COARSE_LOCATION",
      "ACCESS_FINE_LOCATION",
      "ACCESS_BACKGROUND_LOCATION",
      "FOREGROUND_SERVICE",
      "FOREGROUND_SERVICE_LOCATION",
      "CAMERA",
      "POST_NOTIFICATIONS",
      "RECEIVE_BOOT_COMPLETED",
      // B192d (12a): exact alarms for the 13:00 "Tiếp tục làm việc" reminder; the APK is installed directly, not from Play.
      "SCHEDULE_EXACT_ALARM",
      "USE_EXACT_ALARM"
    ]
  },
  web: {
    favicon: "./assets/favicon.png"
  },
  plugins: [
      '@react-native-google-signin/google-signin',
    "./plugins/withGpsPrivacyDeadline",
    // B275: APK_ABIS (eas.json env) narrows the ABIs packed in the APK; unset = all four, as before (tests/apk-abis.test.cjs)
    "./plugins/withApkAbis",
    // B240e: a 1x1 home-screen widget, icon D with the dragon moving; a tap opens the app (plugins/withBlsHubWidget.js)
    "./plugins/withBlsHubWidget",
    // System splash (APK 1.0.8, icon D): the dragon with no disc on kiểu C's mist ground. The image is the first frame
    // of the launch picture that takes over from it, at the same width (LAUNCH_MARK_SIZE in src/components/brand/LaunchIntro.tsx).
    ["expo-splash-screen", { backgroundColor: "#F1F4EE", image: "./assets/splash-icon.png", imageWidth: 97 }],
    ["expo-notifications", { icon: "./assets/notification-icon.png", color: "#2337D6", defaultChannel: "default" }],
    [
      "expo-location",
      {
        locationAlwaysAndWhenInUsePermission: "Cho phép ứng dụng sử dụng vị trí của bạn để chấm công và ghi nhận lộ trình di chuyển.",
        locationAlwaysPermission: "Cho phép ứng dụng sử dụng vị trí nền để ghi nhận lộ trình khi màn hình khóa.",
        locationWhenInUsePermission: "Cho phép ứng dụng sử dụng vị trí của bạn khi đang mở app.",
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true
      }
    ],
    "expo-sqlite",
    ["expo-local-authentication", { faceIDPermission: "Cho phép dùng Face ID để mở khóa FieldPulse." }],
    [
      "expo-camera",
      {
        "cameraPermission": "Cho phép ứng dụng sử dụng Camera để chụp ảnh xác thực khi check-in."
      }
    ],
    [
      "expo-image-picker",
      {
        "photosPermission": "Cho phép ứng dụng truy cập thư viện ảnh."
      }
    ]
  ],
  updates: {
    url: "https://u.expo.dev/39e9c5c0-d9c3-470e-ba22-163b31b10ebc"
  },
  runtimeVersion: {
    policy: "appVersion"
  },
  extra: {
    eas: {
      projectId: "39e9c5c0-d9c3-470e-ba22-163b31b10ebc"
    }
  }
});
