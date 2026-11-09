import assert from "node:assert/strict";
import { STATUS_ORDER, STATUS_LABEL, STATUS_TONE, leadsPath, phoneLabel, contactLine, sinceLabel, nextStatus, describeHistory } from "../src/components/website/websiteLogic";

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
