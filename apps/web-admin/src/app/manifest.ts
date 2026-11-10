import type { MetadataRoute } from "next";

/**
 * "Thêm vào Màn hình chính" (owner 09/11/2026: people on an iPhone, while the iOS app waits for an Apple Developer account):
 * the web opens from the home screen like an app, full screen, with the Bảo Long Scrap Hub icon (apple-icon.png next to this file).
 * It is the same site and the same login; nothing is stored for offline use.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bảo Long Scrap Hub",
    short_name: "BLS HUB",
    description: "Kế toán, chứng từ và quản lý của Bảo Long trên điện thoại.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    lang: "vi",
    icons: [
      { src: "/icons/app-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/app-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
