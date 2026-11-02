var QuickLine = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key2 of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key2) && key2 !== except)
          __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/components/accounting/quickLine.ts
  var quickLine_exports = {};
  __export(quickLine_exports, {
    LINE_KIND_LABEL: () => LINE_KIND_LABEL,
    parseQuickLine: () => parseQuickLine
  });

  // src/components/accounting/types.ts
  var today = () => new Date(Date.now() + 252e5).toISOString().slice(0, 10);

  // src/components/accounting/quickLine.ts
  var LINE_KIND_LABEL = {
    EXPENSE: "Kho\u1EA3n chi",
    INCOME: "Kho\u1EA3n thu",
    PAYABLE: "C\xF4ng ty c\xF2n ph\u1EA3i tr\u1EA3",
    RECEIVABLE: "Kh\xE1ch c\xF2n ph\u1EA3i tr\u1EA3 c\xF4ng ty",
    WORK_ADVANCE: "\u1EE8ng ti\u1EC1n c\xF4ng vi\u1EC7c",
    SALARY_ADVANCE: "\u1EE8ng l\u01B0\u01A1ng"
  };
  var key = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9/.,]+/g, " ").trim();
  var words = (s) => key(s).split(/\s+/).filter(Boolean);
  function tokens(text) {
    return text.replace(/[;:()]/g, " ").split(/\s+|,(?=\D)|(?<=\D),/).map((raw) => raw.trim()).filter(Boolean).map((raw) => ({ raw, f: key(raw), used: false }));
  }
  function find(toks, phrase, from = 0, onlyFree = true) {
    const p = phrase.split(" ");
    for (let i = from; i + p.length <= toks.length; i++) {
      if (p.every((w, j) => toks[i + j].f === w && (!onlyFree || !toks[i + j].used))) return i;
    }
    return -1;
  }
  var take = (toks, at, n) => {
    for (let j = 0; j < n; j++) toks[at + j].used = true;
  };
  var LEAD = [
    ["ung luong", "SALARY_ADVANCE"],
    ["tam ung", "WORK_ADVANCE"],
    ["ghi no", "PAYABLE"],
    ["mua chiu", "PAYABLE"],
    ["con no", "PAYABLE"],
    ["tra tien", "EXPENSE"],
    ["chi tien", "EXPENSE"],
    ["thanh toan", "EXPENSE"],
    ["thu tien", "INCOME"],
    ["nhan tien", "INCOME"],
    ["ung", "WORK_ADVANCE"],
    ["no", "PAYABLE"],
    ["chi", "EXPENSE"],
    ["mua", "EXPENSE"],
    ["dong", "EXPENSE"],
    ["nop", "EXPENSE"],
    ["thu", "INCOME"],
    ["ban", "INCOME"],
    ["nhan", "INCOME"]
  ];
  var ANYWHERE = [
    ["ung luong", "SALARY_ADVANCE"],
    ["phai tra", "PAYABLE"],
    ["phai thu", "RECEIVABLE"],
    ["mua chiu", "PAYABLE"]
  ];
  function kindOf(toks, partyAt) {
    for (const [phrase, kind] of LEAD) {
      const n = phrase.split(" ").length;
      if (find(toks, phrase) === 0) {
        take(toks, 0, n);
        return kind;
      }
    }
    if (partyAt && partyAt.start <= 1) {
      const at = find(toks, "no", partyAt.end);
      if (at === partyAt.end || at === partyAt.end + 1) {
        take(toks, at, 1);
        return "RECEIVABLE";
      }
      for (const [phrase, kind] of LEAD) {
        const i = find(toks, phrase, partyAt.end);
        if (i === partyAt.end) {
          take(toks, i, phrase.split(" ").length);
          return kind === "PAYABLE" ? "RECEIVABLE" : kind;
        }
      }
    }
    for (const [phrase, kind] of ANYWHERE) {
      const i = find(toks, phrase);
      if (i >= 0) {
        take(toks, i, phrase.split(" ").length);
        return kind;
      }
    }
    return null;
  }
  var THOUSAND = BigInt(1e3);
  var MILLION = BigInt(1e6);
  var BILLION = BigInt(1e9);
  var UNIT = { k: THOUSAND, nghin: THOUSAND, ngan: THOUSAND, tr: MILLION, trieu: MILLION, cu: MILLION, m: MILLION, ty: BILLION, ti: BILLION };
  function moneyOf(word, next) {
    const m = word.match(/^(\d+(?:[.,]\d+)*)(k|nghin|ngan|tr|trieu|cu|m|ty|ti)?(\d{1,3})?(d|vnd)?$/);
    if (!m) return null;
    let [, num, unit, tail] = m;
    let units = 1;
    if (!unit && next && UNIT[next] !== void 0) {
      unit = next;
      units = 2;
    }
    if (unit) {
      const scale = UNIT[unit];
      const [intPart, frac = ""] = num.replace(/[.,](?=\d{3}(\D|$))/g, "").split(/[.,]/);
      const decimals = tail ? tail : frac;
      if (tail && frac) return { problem: `Kh\xF4ng hi\u1EC3u s\u1ED1 ti\u1EC1n \u201C${word}\u201D.` };
      const scaleDigits = scale.toString().length - 1;
      if (decimals.length > scaleDigits) return { problem: `Kh\xF4ng hi\u1EC3u s\u1ED1 ti\u1EC1n \u201C${word}\u201D.` };
      const value2 = BigInt(intPart || "0") * scale + (decimals ? BigInt(decimals.padEnd(scaleDigits, "0")) : BigInt(0));
      return { value: value2, units };
    }
    if (tail) return null;
    const digits = num.replace(/[.,]/g, "");
    const grouped = /^\d{1,3}([.,]\d{3})+$/.test(num);
    if (!grouped && /[.,]/.test(num)) return { problem: `Kh\xF4ng hi\u1EC3u s\u1ED1 ti\u1EC1n \u201C${word}\u201D. G\xF5 1.500.000 ho\u1EB7c 1tr5.` };
    const value = BigInt(digits);
    if (value < THOUSAND) return { problem: `S\u1ED1 ti\u1EC1n \u201C${word}\u201D l\xE0 ${word} \u0111\u1ED3ng hay ${word}.000 \u0111\u1ED3ng? G\xF5 ${word}k n\u1EBFu l\xE0 ${word}.000 \u0111.` };
    return { value, units: 1 };
  }
  function addDays(iso, n) {
    const t = /* @__PURE__ */ new Date(`${iso}T00:00:00Z`);
    t.setUTCDate(t.getUTCDate() + n);
    return t.toISOString().slice(0, 10);
  }
  function dayOf(word, base) {
    const m = word.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
    if (!m) return null;
    const y = m[3] ? m[3].length === 2 ? 2e3 + Number(m[3]) : Number(m[3]) : Number(base.slice(0, 4));
    const iso = `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    const t = /* @__PURE__ */ new Date(`${iso}T00:00:00Z`);
    return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : null;
  }
  function whoIn(toks, list) {
    let best = null;
    const generic = /* @__PURE__ */ new Set(["cong", "ty", "khach", "hang", "nha", "xe", "cua", "anh", "chi", "em", "co", "chu", "ong", "ba"]);
    const before = /* @__PURE__ */ new Set(["cho", "ung", "luong", "anh", "chi", "em", "co", "chu", "ong", "ba", "ban"]);
    for (const item of list) {
      const names = [item.name, ...item.aliases ?? []].map(words).filter((w) => w.length);
      for (const full of names) {
        for (let cut = 0; cut < full.length; cut++) {
          const tail = full.slice(cut);
          if (tail.every((w) => generic.has(w))) continue;
          if (cut > 0 && generic.has(tail[0])) continue;
          const short = tail.length === 1 && tail[0].length < 3;
          if (tail.length === 1 && generic.has(tail[0])) continue;
          for (let at = find(toks, tail.join(" ")); at >= 0; at = find(toks, tail.join(" "), at + 1)) {
            if (short && !(at > 0 && before.has(toks[at - 1].f))) continue;
            if (!best || tail.length > best.end - best.start) best = { item, start: at, end: at + tail.length };
            break;
          }
        }
      }
    }
    return best;
  }
  function parseQuickLine(text, ctx = {}) {
    const base = ctx.today ?? today();
    const toks = tokens(text);
    const missing = [];
    if (find(toks, "tra no") === 0 || find(toks, "thu no") === 0) {
      return {
        kind: null,
        amount: null,
        title: text.trim(),
        party: null,
        person: null,
        method: null,
        paid: false,
        date: base,
        dueDate: null,
        category: null,
        missing: ["Ti\u1EC1n n\xE0y tr\u1EA3 ho\u1EB7c thu cho m\u1ED9t kho\u1EA3n n\u1EE3 \u0111\xE3 ghi. M\u1EDF kho\u1EA3n n\u1EE3 \u0111\xF3 trong C\xF4ng n\u1EE3 \u0111\u1EC3 ghi ti\u1EC1n, tr\xE1nh ghi hai l\u1EA7n."]
      };
    }
    const partyHit = whoIn(toks, ctx.parties ?? []);
    const personHit = whoIn(toks, ctx.people ?? []);
    const kind = kindOf(toks, partyHit && (!personHit || partyHit.start <= personHit.start) ? partyHit : null) ?? ctx.kind ?? null;
    const isAdvance = kind === "WORK_ADVANCE" || kind === "SALARY_ADVANCE";
    const who = isAdvance ? personHit : partyHit;
    if (who) take(toks, who.start, who.end - who.start);
    let method = null;
    for (const [phrase, m] of [["tien mat", "CASH"], ["tm", "CASH"], ["chuyen khoan", "BANK"], ["ck", "BANK"], ["ngan hang", "BANK"], ["acb", "BANK"], ["qr", "BANK"]]) {
      const at = find(toks, phrase);
      if (at >= 0) {
        take(toks, at, phrase.split(" ").length);
        method = method ?? m;
      }
    }
    let unpaid = false;
    for (const phrase of ["chua tra", "chua chi", "chua thu", "chua dua", "tra sau", "thu sau"]) {
      const at = find(toks, phrase);
      if (at >= 0) {
        take(toks, at, 2);
        unpaid = true;
      }
    }
    let date = base;
    let dueDate = null;
    for (let i = 0; i < toks.length; i++) {
      if (toks[i].used) continue;
      if (toks[i].f === "han" && toks[i + 1]) {
        const d2 = dayOf(toks[i + 1].f, base);
        if (d2) {
          dueDate = d2;
          take(toks, i, 2);
          continue;
        }
        if (/^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(toks[i + 1].f)) {
          missing.push(`H\u1EA1n \u201C${toks[i + 1].raw}\u201D kh\xF4ng c\xF3 tr\xEAn l\u1ECBch.`);
          take(toks, i, 2);
          continue;
        }
      }
      if (toks[i].f === "hom" && toks[i + 1] && ["qua", "kia", "nay"].includes(toks[i + 1].f)) {
        date = addDays(base, toks[i + 1].f === "qua" ? -1 : toks[i + 1].f === "kia" ? -2 : 0);
        take(toks, i, 2);
        continue;
      }
      const d = dayOf(toks[i].f, base);
      if (d) {
        date = d;
        take(toks, i, 1);
        continue;
      }
      if (/^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(toks[i].f)) {
        missing.push(`Ng\xE0y \u201C${toks[i].raw}\u201D kh\xF4ng c\xF3 tr\xEAn l\u1ECBch.`);
        take(toks, i, 1);
      }
    }
    let amount = null;
    const found = [];
    const amountProblems = [];
    for (let i = 0; i < toks.length; i++) {
      if (toks[i].used) continue;
      const r = moneyOf(toks[i].f, toks[i + 1] && !toks[i + 1].used ? toks[i + 1].f : void 0);
      if (!r) continue;
      if ("problem" in r) {
        amountProblems.push(r.problem);
        take(toks, i, 1);
        continue;
      }
      found.push(r.value);
      take(toks, i, r.units);
    }
    const distinct = Array.from(new Set(found.map(String)));
    if (amountProblems.length) missing.push(...amountProblems);
    else if (distinct.length === 1) amount = distinct[0];
    else if (distinct.length > 1) missing.push(`C\xF3 ${distinct.length} s\u1ED1 ti\u1EC1n trong c\xE2u. M\u1ED7i l\u1EA7n ghi m\u1ED9t kho\u1EA3n.`);
    else missing.push("S\u1ED1 ti\u1EC1n bao nhi\xEAu?");
    const glue = /* @__PURE__ */ new Set(["cho", "c\u1EE7a", "t\u1EEB", "\u1EDF", "t\u1EA1i", "v\u1EDBi", "v\xE0", "l\xFAc", "ng\xE0y", "\u0111\xE3", "kh\xE1ch"]);
    const exact = (t) => t.raw.normalize("NFC").toLocaleLowerCase("vi-VN");
    const rest = toks.filter((t) => !t.used);
    while (rest.length && glue.has(exact(rest[0]))) rest.shift();
    while (rest.length && glue.has(exact(rest[rest.length - 1]))) rest.pop();
    let title = rest.map((t) => t.raw).join(" ").replace(/\s+/g, " ").trim();
    if (title) title = title[0].toLocaleUpperCase("vi-VN") + title.slice(1);
    const content = ` ${key(title)} `;
    let category = null;
    let earliest = Infinity;
    for (const c of ctx.categories ?? []) {
      for (const w of c.words) {
        const at = content.indexOf(` ${key(w)} `);
        if (at >= 0 && at < earliest) {
          earliest = at;
          category = c;
        }
      }
    }
    const isDebt = kind === "PAYABLE" || kind === "RECEIVABLE";
    const paid = !!kind && !isDebt && !unpaid;
    if (!kind) missing.unshift("\u0110\xE2y l\xE0 kho\u1EA3n chi, thu, n\u1EE3 hay \u1EE9ng?");
    if (isAdvance && !who) missing.push("\u1EE8ng cho ai?");
    if (paid && !method) missing.push("Ti\u1EC1n m\u1EB7t hay chuy\u1EC3n kho\u1EA3n?");
    if (!title && !who) missing.push("N\u1ED9i dung l\xE0 g\xEC?");
    return {
      kind,
      amount,
      title: title || (who ? who.item.name : ""),
      party: !isAdvance && who ? who.item : null,
      person: isAdvance && who ? who.item : null,
      method: paid ? method : null,
      paid,
      date,
      dueDate: isDebt ? dueDate : null,
      category,
      missing
    };
  }
  return __toCommonJS(quickLine_exports);
})();
