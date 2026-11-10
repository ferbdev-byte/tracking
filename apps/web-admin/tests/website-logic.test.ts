import assert from "node:assert/strict";
import {
  STATUS_ORDER, STATUS_LABEL, STATUS_TONE, leadsPath, phoneLabel, contactLine, sinceLabel, nextStatus, describeHistory,
  POST_STATUS_ORDER, POST_STATUS_LABEL, POST_STATUS_TONE, postsPath, slugify, SLUG_PATTERN, parseTags, tagsText, postUrl,
  TREND_ORDER, TREND_LABEL, vnd, priceRange, parseMoney, describePriceHistory,
  JOB_STATUS_ORDER, JOB_STATUS_LABEL, JOB_STATUS_TONE, SERVICE_SUGGESTIONS, jobsPath, nextJobStatus, httpsLinkProblem, canComplete,
} from "../src/components/website/websiteLogic";

// every status the API knows has a Vietnamese label and a tone; the order starts with the one that needs action
assert.deepEqual(STATUS_ORDER, ["NEW", "CONTACTED", "QUOTED", "WON", "LOST", "SPAM"]);
for (const s of STATUS_ORDER) { assert.ok(STATUS_LABEL[s].length > 0); assert.ok(STATUS_TONE[s]); }
assert.equal(STATUS_LABEL.NEW, "Mới");

// the list path is always valid for the API, whatever the page state is
assert.equal(leadsPath("ALL", 0), "/leads?status=ALL&page=0");
assert.equal(leadsPath("NEW", 3), "/leads?status=NEW&page=3");
for (const bad of [-1, 1.5, NaN, Infinity]) assert.equal(leadsPath("WON", bad), "/leads?status=WON&page=0");

// phone numbers are read the Vietnamese way; anything unusual is left alone
assert.equal(phoneLabel("0901234567"), "0901 234 567");
assert.equal(phoneLabel("09012345678"), "0901 2345 678");
assert.equal(phoneLabel("+84901234567"), "+84901234567");

// a visitor with only an e-mail, or only a phone, is still shown with a way to reach them
assert.equal(contactLine({ phone: "0901234567", email: "a@b.vn" }), "0901 234 567");
assert.equal(contactLine({ phone: null, email: "chi.email@example.com" }), "chi.email@example.com");
assert.equal(contactLine({ phone: null, email: null }), "Chưa có cách liên hệ");

// relative time
const now = new Date("2026-11-10T10:00:00Z");
assert.equal(sinceLabel("2026-11-10T09:59:40Z", now), "vừa xong");
assert.equal(sinceLabel("2026-11-10T09:15:00Z", now), "45 phút trước");
assert.equal(sinceLabel("2026-11-10T07:00:00Z", now), "3 giờ trước");
assert.equal(sinceLabel("2026-11-07T10:00:00Z", now), "3 ngày trước");
assert.equal(sinceLabel("not a date", now), "vừa xong");

// the usual next step; finished or rejected requests offer none
assert.equal(nextStatus("NEW"), "CONTACTED"); assert.equal(nextStatus("CONTACTED"), "QUOTED"); assert.equal(nextStatus("QUOTED"), "WON");
for (const s of ["WON", "LOST", "SPAM"] as const) assert.equal(nextStatus(s), null);

// history lines say what happened in words, never print raw codes
assert.equal(describeHistory({ action: "CREATED", detail: { source: "ZALO" }, actorName: null }), "Khách gửi yêu cầu từ zalo");
assert.equal(describeHistory({ action: "STATUS", detail: { from: "NEW", to: "CONTACTED" }, actorName: "Chủ" }), "Chủ: Mới → Đã liên hệ");
assert.equal(describeHistory({ action: "ASSIGN", detail: { to: "u1" }, actorName: "Chủ" }), "Chủ: giao người phụ trách");
assert.equal(describeHistory({ action: "ASSIGN", detail: { to: null }, actorName: null }), "bỏ người phụ trách");
assert.equal(describeHistory({ action: "NOTE", detail: { length: 5 }, actorName: "Chủ" }), "Chủ: cập nhật ghi chú");
assert.ok(!describeHistory({ action: "NOTE", detail: { length: 5 }, actorName: null }).includes("NOTE"));

console.log("PASS: website logic (labels, list path, phone and time wording, next step, history wording)");

// ---- phase 2: posts and prices ----
assert.deepEqual(POST_STATUS_ORDER, ["DRAFT", "PUBLISHED", "ARCHIVED"]);
for (const s of POST_STATUS_ORDER) { assert.ok(POST_STATUS_LABEL[s].length > 0); assert.ok(POST_STATUS_TONE[s]); }
assert.equal(POST_STATUS_LABEL.ARCHIVED, "Đã ẩn");
assert.equal(postsPath("ALL", 0), "/posts?status=ALL&page=0");
assert.equal(postsPath("DRAFT", 2), "/posts?status=DRAFT&page=2");
for (const bad of [-1, 1.5, NaN]) assert.equal(postsPath("PUBLISHED", bad), "/posts?status=PUBLISHED&page=0");

// an address made from a Vietnamese title is always one the API accepts
assert.equal(slugify("Hướng dẫn tiêu hủy hồ sơ, tài liệu!"), "huong-dan-tieu-huy-ho-so-tai-lieu");
assert.equal(slugify("Đồng & Nhôm: giá 2026"), "dong-nhom-gia-2026");
assert.equal(slugify("   ---  "), "");
for (const title of ["Mẫu biên bản tiêu hủy tài liệu hết giá trị mới nhất 2025", "Quy trình tiêu hủy hồ sơ bệnh án (theo Bộ Y tế)", "x".repeat(300) + " đuôi dài"]) {
  const s = slugify(title);
  assert.ok(s.length <= 120 && SLUG_PATTERN.test(s), s);
}
assert.ok(SLUG_PATTERN.test("a") && SLUG_PATTERN.test("a-b-1") && !SLUG_PATTERN.test("A") && !SLUG_PATTERN.test("a--b") && !SLUG_PATTERN.test("-a") && !SLUG_PATTERN.test("a b"));

// tags: blanks and repeats dropped, at most 12, each at most 40 characters
assert.deepEqual(parseTags("tiêu hủy, tài liệu,  ,Tiêu Hủy\nhồ sơ"), ["tiêu hủy", "tài liệu", "hồ sơ"]);
assert.equal(parseTags(Array.from({ length: 20 }, (_, i) => "t" + i).join(",")).length, 12);
assert.equal(parseTags("x".repeat(60))[0].length, 40);
assert.equal(tagsText(["a", "b"]), "a, b");
assert.equal(postUrl("https://baolongscrap.vn/", "bai-1"), "https://baolongscrap.vn/blogs/bai-1");

// money: shown with dots, read from what a person types
assert.equal(vnd(6000), "6.000"); assert.equal(vnd(1234567), "1.234.567"); assert.equal(vnd(0), "0");
assert.equal(priceRange(6000, 7500), "6.000 – 7.500"); assert.equal(priceRange(500, 500), "500");
assert.equal(parseMoney("6.000"), 6000); assert.equal(parseMoney("6 000"), 6000); assert.equal(parseMoney("6000"), 6000);
for (const bad of ["", "abc", "-5", "1.5e3", "3000000000", "12345678901"]) assert.equal(parseMoney(bad), null, bad);
for (const t of TREND_ORDER) assert.ok(TREND_LABEL[t].length > 0);

// price history reads in words
assert.equal(describePriceHistory({ action: "PRICE", detail: { from: { priceMin: 6000, priceMax: 7500 }, to: { priceMin: 6500, priceMax: 8000 } }, actorName: "Chủ" }), "Chủ: 6.000 – 7.500 → 6.500 – 8.000");
assert.equal(describePriceHistory({ action: "TREND", detail: { from: "up", to: "down" }, actorName: null }), "xu hướng Tăng → Giảm");
assert.equal(describePriceHistory({ action: "ACTIVE", detail: { to: false }, actorName: "Chủ" }), "Chủ: ẩn khỏi web");
assert.equal(describePriceHistory({ action: "CREATED", detail: { priceMin: 100, priceMax: 200 }, actorName: null }), "thêm dòng giá 100 – 200");
assert.ok(!describePriceHistory({ action: "TEXT", detail: {}, actorName: null }).includes("TEXT"));
console.log("PASS: website logic, phase 2 (post statuses, address from a Vietnamese title, tags, money, price history)");

// ---- phase 3: destruction jobs ----
assert.deepEqual(JOB_STATUS_ORDER, ["RECEIVED", "PROCESSING", "DESTROYED", "COMPLETED"]);
for (const s of JOB_STATUS_ORDER) { assert.ok(JOB_STATUS_LABEL[s].length > 0); assert.ok(JOB_STATUS_TONE[s]); }
assert.equal(jobsPath("ALL", 0, ""), "/destruction?status=ALL&page=0");
assert.equal(jobsPath("DESTROYED", 2, "  bệnh viện "), "/destruction?status=DESTROYED&page=2&q=b%E1%BB%87nh%20vi%E1%BB%87n");
for (const bad of [-1, 1.5, NaN]) assert.equal(jobsPath("RECEIVED", bad, ""), "/destruction?status=RECEIVED&page=0");
assert.equal(jobsPath("ALL", 0, "x".repeat(200)).length, "/destruction?status=ALL&page=0&q=".length + 60);
assert.equal(nextJobStatus("RECEIVED"), "PROCESSING"); assert.equal(nextJobStatus("PROCESSING"), "DESTROYED"); assert.equal(nextJobStatus("DESTROYED"), "COMPLETED"); assert.equal(nextJobStatus("COMPLETED"), null);
assert.equal(httpsLinkProblem(""), null); assert.equal(httpsLinkProblem("   "), null); assert.equal(httpsLinkProblem("https://drive.example.com/x"), null);
for (const bad of ["http://x.example", "javascript:alert(1)", "//evil.example", "https://", "https://a b.example", "drive.example.com", "https://" + "a".repeat(600)]) assert.ok(httpsLinkProblem(bad), bad.slice(0, 30));
assert.equal(canComplete(""), false); assert.equal(canComplete("http://x.example"), false); assert.equal(canComplete(" https://drive.example.com/c "), true);
assert.ok(SERVICE_SUGGESTIONS.includes("Tiêu hủy giấy"));
console.log("PASS: website logic, phase 3 (job statuses, list path, next step, https links, completion needs the certificate)");
