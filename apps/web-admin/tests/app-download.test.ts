/**
 * Ứng dụng điện thoại trên trang đăng nhập (09/11/2026): Android downloads the APK the phones run (same version and versionCode
 * as apps/mobile/app.config.js, so a new APK build reminds us to change the link); iPhone is a TestFlight link once it exists,
 * and until then a button that says what an iPhone user can do.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AppDownload from "../src/components/login/AppDownload";
import { ANDROID_APK, IOS_TESTFLIGHT_URL, IPHONE_WAITING } from "../src/components/login/appLinks";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const appConfig = readFileSync(join(__dirname, "../../mobile/app.config.js"), "utf8");

test("Android: the public EAS link of the production APK, same version and versionCode as the app", () => {
  assert.match(ANDROID_APK.url, /^https:\/\/expo\.dev\/artifacts\/eas\/[A-Za-z0-9_-]+\.apk$/);
  assert.equal(appConfig.match(/version:\s*"([^"]+)"/)?.[1], ANDROID_APK.version, "a new app version needs a new APK link");
  assert.equal(Number(appConfig.match(/versionCode:\s*(\d+)/)?.[1]), ANDROID_APK.versionCode, "a new versionCode needs a new APK link");
  assert.match(ANDROID_APK.availableUntil, /^\d{4}-\d{2}-\d{2}$/);
});

test("both buttons with their marks; iPhone explains instead of linking while there is no iOS app", () => {
  const html = renderToStaticMarkup(createElement(AppDownload));
  assert.match(html, /Ứng dụng điện thoại cho nhân viên/);
  assert.ok(html.includes(`href="${ANDROID_APK.url}"`), "the Android button downloads the APK");
  assert.match(html, /Android<\/span>/);
  assert.match(html, /iPhone<\/span>/);
  assert.equal((html.match(/<svg /g) || []).length, 2, "one mark per platform");
  assert.equal(IOS_TESTFLIGHT_URL, null);
  assert.match(html, /<button type="button" class="calm-login-app" aria-expanded="false" aria-controls="login-apps-iphone">/);
  assert.ok(!html.includes(IPHONE_WAITING[0]), "the iPhone note opens on demand");
  assert.ok(IPHONE_WAITING.some((l) => l.includes("Thêm vào Màn hình chính")), "the office can add the web to the home screen");
  assert.doesNotMatch(html + IPHONE_WAITING.join(" "), /sếp|co-founder|đồng sáng lập/i);
});

test("the login page shows it under the card", () => {
  const page = readFileSync(join(__dirname, "../src/app/login/page.tsx"), "utf8");
  assert.match(page, /import AppDownload from '..\/..\/components\/login\/AppDownload';/);
  assert.ok(page.indexOf("<AppDownload />") > page.indexOf("</form>"), "below the login form");
});

console.log(`\n${passed} passed (app download links)`);
