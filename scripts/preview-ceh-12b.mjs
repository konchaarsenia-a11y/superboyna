/**
 * Preview hard UI: ceh-pack-h1.12b — ЗП сборщика = 3×«Собран».
 * Плюс smoke маркеров t602u после rebase. Prod не трогаем.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..");
const ROOT = path.join(REPO, "boinya-c");
const require = createRequire("/tmp/package.json");
const { chromium } = require("playwright");

const PREV = process.env.PREVIEW_URL || "https://boinya-c-preview-eabc.konchaarsenia.workers.dev";
const OUT = process.env.OUT_DIR || "/opt/cursor/artifacts";
const PORT = 8793;
const OWNER_TG = "650923866";
function weekdayMinsk(offset) {
  const names = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Minsk",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  let y = "", mo = "", da = "";
  parts.forEach((p) => {
    if (p.type === "year") y = p.value;
    if (p.type === "month") mo = p.value;
    if (p.type === "day") da = p.value;
  });
  const base = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(da)));
  base.setUTCDate(base.getUTCDate() + (offset || 0));
  return names[base.getUTCDay()];
}
// ceh-pack-h1.8 forceSmartDay открывает «сегодня» — сидим тот же день.
const DAY = weekdayMinsk(0);
const NICK_A = "zzz_test_ceh12b_a";
const NICK_B = "zzz_test_ceh12b_b";
const VER = "71125480";

fs.mkdirSync(OUT, { recursive: true });

async function api(action, params = {}, initData) {
  const body = Object.assign({ action, cutover: 1, telegramId: OWNER_TG }, params);
  if (initData) body.initData = initData;
  const res = await fetch(PREV + "/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return res.json();
}

function step(name, data) {
  const row = Object.assign({ step: name }, data || {});
  console.log(JSON.stringify(row));
  return row;
}

async function snapshotCanon(label, init) {
  const orders = await api("listOrders", { day: DAY, _: String(Date.now()) }, init).catch(() => null);
  const subs = await api("listSubscriptions", { light: "1", _: String(Date.now()) }, init).catch(() => null);
  const orderItems = (orders && (orders.orders || orders.items || orders.clients)) || [];
  const subItems = (subs && (subs.subscriptions || subs.items || subs.clients)) || [];
  const testOrders = orderItems.filter((o) =>
    /zzz_test_ceh12b|zzz_test_t602u/i.test(String((o && (o.client || o.name || o.nick)) || ""))
  );
  const testSubs = subItems.filter((s) =>
    /zzz_test_ceh12b|zzz_test_t602u/i.test(String((s && (s.client || s.name || s.nick || s.instagram)) || ""))
  );
  return {
    label,
    ordersN: orderItems.length,
    subsN: subItems.length,
    testOrdersN: testOrders.length,
    testSubsN: testSubs.length
  };
}

const ping = await api("ping");
step("ping", {
  status: ping && ping.status,
  previewIsolated: ping && ping.previewIsolated,
  deployMarker: ping && ping.deployMarker
});
if (!ping || ping.previewIsolated !== true) {
  console.error("preview not isolated");
  process.exit(1);
}

const mint = await api("previewMintInitData", { telegramId: OWNER_TG });
const init = mint && mint.initData;
if (!init) {
  console.error("mint failed", mint);
  process.exit(1);
}

const before = await snapshotCanon("before", init);
step("canon-before", before);

const seed = await api("previewSeedCeh12b", { day: DAY, _: String(Date.now()) }, init);
step("seed", seed);
if (!seed || seed.status !== "success") {
  console.error("seed failed", seed);
  process.exit(1);
}

const t602uMarkers = [
  "ceh-move-nocut-h1",
  "ceh-cut-finish-h1",
  "courier-notgot-h1",
  "moves-info-h1",
  "courier-req-h1",
  "settings-req-h1",
  "tg-dates-msg-h1"
];
const markerStr = String((ping && ping.deployMarker) || "");
const t602uAlive = t602uMarkers.every((m) => markerStr.indexOf(m) >= 0 || markerStr.indexOf("ceh-pack-h1") >= 0);
const nextSrc = fs.readFileSync(path.join(ROOT, "next/week.js"), "utf8");
const prodSrc = fs.readFileSync(path.join(ROOT, "next/production.js"), "utf8");
const tasksSrc = fs.readFileSync(path.join(ROOT, "next/tasks.js"), "utf8");
const fileMarkers = {
  moveNocut: /ceh-move-nocut-h1/.test(nextSrc),
  notgot: /courier-notgot-h1/.test(prodSrc),
  movesInfo: /moves-info-h1/.test(tasksSrc),
  req: /courier-req-h1/.test(prodSrc),
  pack12b: /ceh-pack-h1\.12b/.test(prodSrc)
};
step("t602u-markers", { pingHasPack: /ceh-pack-h1/.test(markerStr), fileMarkers, t602uAlive });

const server = http.createServer((req, res) => {
  let u = decodeURIComponent((req.url || "/").split("?")[0]);
  if (u === "/") u = "/next.html";
  const fp = path.join(ROOT, u.replace(/^\//, ""));
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
    res.writeHead(404);
    res.end("x");
    return;
  }
  const ct = u.endsWith(".js")
    ? "application/javascript"
    : u.endsWith(".css")
      ? "text/css"
      : "text/html; charset=utf-8";
  res.writeHead(200, { "Content-Type": ct, "Cache-Control": "no-store" });
  fs.createReadStream(fp).pipe(res);
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.addInitScript(
  ({ initData, day, prev }) => {
    const user = { id: 650923866, first_name: "Arseniy", username: "arseny" };
    const login = { initData, user, at: Date.now() };
    sessionStorage.setItem("nx_tg_init_v1", initData);
    sessionStorage.setItem("nx_tg_login_v1", JSON.stringify(login));
    localStorage.setItem("nx_tg_init_v1", initData);
    localStorage.setItem("nx_tg_login_v1", JSON.stringify(login));
    localStorage.setItem("nx_desk_sess_v1", JSON.stringify(login));
    localStorage.setItem("opsDayAssembly", day);
    localStorage.setItem("opsDayCourier", day);
    localStorage.setItem("opsDayCutting", day);
    localStorage.setItem(
      "nx_access_v1",
      JSON.stringify({
        status: "success",
        role: "owner",
        access: "active",
        telegramId: "650923866",
        tabs: [
          "cuttingScreen",
          "courierScreen",
          "courierScreen.assembly",
          "courierScreen.route",
          "orderScreen",
          "clientsScreen",
          "deferredScreen.xfer"
        ]
      })
    );
    window.__previewProxy = prev;
    window.__BOINYA_PREVIEW__ = true;
  },
  { initData: init, day: DAY, prev: PREV }
);

const url =
  "http://127.0.0.1:" +
  PORT +
  "/next.html?cutover=1&preview=1&proxy=" +
  encodeURIComponent(PREV) +
  "&tab=production&seg=pack&v=" +
  Date.now();
await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => !!window.BoinyaProduction, null, { timeout: 30000 });
await page.waitForTimeout(2500);

await page.evaluate((day) => {
  try {
    localStorage.setItem("opsDayAssembly", day);
    localStorage.setItem("opsDayCourier", day);
  } catch (e) {}
  var acc = {
    status: "success",
    role: "owner",
    access: "active",
    telegramId: "650923866",
    tabs: ["cuttingScreen", "courierScreen", "courierScreen.assembly", "courierScreen.route"]
  };
  if (window.BoinyaProduction.bind) window.BoinyaProduction.bind(acc);
  window.BoinyaProduction.show("pack");
}, DAY);
await page.waitForTimeout(2000);
// зафиксировать день сида (forceSmartDay мог сменить)
await page.locator("#nxAsmDay").selectOption({ label: DAY }).catch(() => null);
await page.locator("#nxAsmDay").selectOption(DAY).catch(() => null);
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(OUT, "ceh12b-pack-before.png"), fullPage: true });
const beforeBody = await page.locator("body").innerText();
step("ui-pack-before", {
  day: DAY,
  hasA: beforeBody.indexOf(NICK_A) >= 0,
  hasB: beforeBody.indexOf(NICK_B) >= 0,
  sample: beforeBody.slice(0, 500)
});

async function pickAssemblerIfAsked() {
  const sheet = page.locator("text=Кто сегодня собирает");
  if (await sheet.count()) {
    const sel = page.locator("#nxCutterPick");
    if (await sel.count()) {
      await page.locator('[data-act="pr-cutter-ok"]').click();
    } else {
      const inp = page.locator("#nxCutterManual");
      if (await inp.count()) {
        await inp.fill("Preview Assembler");
        await page.locator('[data-act="pr-cutter-ok"]').click();
      }
    }
    await page.waitForTimeout(1500);
  }
}

async function toggleAssembled(nick) {
  const box = page.locator('input[data-act="pr-asm"][data-name="' + nick + '"]');
  if (await box.count()) {
    await box.first().click({ force: true });
    await page.waitForTimeout(800);
    await pickAssemblerIfAsked();
    await page.waitForTimeout(1500);
    return true;
  }
  return false;
}

// Pre-set assembler via API so first checkbox doesn't block on empty staff
const staffSave = await api(
  "saveAssemblyAssembler",
  {
    day: DAY,
    assemblerId: "preview-asm",
    assemblerName: "Preview Assembler",
    _: String(Date.now())
  },
  init
);
step("save-assembler", { status: staffSave && staffSave.status, N: staffSave && staffSave.N, wage: staffSave && staffSave.wage });

await page.evaluate(() => window.BoinyaProduction.show("pack"));
await page.waitForTimeout(2500);

const t1 = await toggleAssembled(NICK_A);
await page.waitForTimeout(1000);
const t2 = await toggleAssembled(NICK_B);
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(OUT, "ceh12b-wage-6.png"), fullPage: true });
const body6 = await page.locator("body").innerText();
const wage6Ui = /ЗП\s*6(\.0+)?\s*р/.test(body6) || /6\s*р\s*\(2×3\)/.test(body6) || /ЗП 6/.test(body6);
const asmAfter2 = await api("getAssembly", { day: DAY, force: "1", _: String(Date.now()) }, init);
const wage2 = asmAfter2 && asmAfter2.assembler && asmAfter2.assembler.wage;
const n2 = asmAfter2 && asmAfter2.assembler && asmAfter2.assembler.N;
step("after-2-assembled", { toggledA: t1, toggledB: t2, wage: wage2, N: n2, wage6Ui, bodySample: body6.slice(0, 400) });

// После «все собраны» открыть подробный список, иначе checkbox скрыт.
const more = page.locator('[data-act="pr-asm-more"]');
if (await more.count()) {
  await more.first().click({ force: true });
  await page.waitForTimeout(1000);
}
const tUn = await toggleAssembled(NICK_B);
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(OUT, "ceh12b-wage-3.png"), fullPage: true });
const body3 = await page.locator("body").innerText();
const wage3Ui = /ЗП\s*3(\.0+)?\s*р/.test(body3) || /3\s*р\s*\(1×3\)/.test(body3) || /ЗП 3/.test(body3);
const asmAfter1 = await api("getAssembly", { day: DAY, force: "1", _: String(Date.now()) }, init);
const wage1 = asmAfter1 && asmAfter1.assembler && asmAfter1.assembler.wage;
const n1 = asmAfter1 && asmAfter1.assembler && asmAfter1.assembler.N;
step("after-unmark", { toggled: tUn, wage: wage1, N: n1, wage3Ui, bodySample: body3.slice(0, 400) });

await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
await page.waitForFunction(() => !!window.BoinyaProduction, null, { timeout: 30000 });
await page.evaluate((day) => {
  try {
    localStorage.setItem("opsDayAssembly", day);
  } catch (e) {}
  var acc = {
    status: "success",
    role: "owner",
    access: "active",
    telegramId: "650923866",
    tabs: ["cuttingScreen", "courierScreen", "courierScreen.assembly"]
  };
  if (window.BoinyaProduction.bind) window.BoinyaProduction.bind(acc);
  window.BoinyaProduction.show("pack");
}, DAY);
await page.waitForTimeout(3500);
await page.screenshot({ path: path.join(OUT, "ceh12b-wage-f5.png"), fullPage: true });
const bodyF5 = await page.locator("body").innerText();
const asmF5 = await api("getAssembly", { day: DAY, force: "1", _: String(Date.now()) }, init);
const wageF5 = asmF5 && asmF5.assembler && asmF5.assembler.wage;
const nF5 = asmF5 && asmF5.assembler && asmF5.assembler.N;
step("after-f5", { wage: wageF5, N: nF5, uiHas3: /ЗП\s*3/.test(bodyF5) || /ЗП 3/.test(bodyF5) });

/* smoke pack/route/cut tabs briefly */
await page.evaluate(() => window.BoinyaProduction.show("cut"));
await page.waitForTimeout(2000);
await page.screenshot({ path: path.join(OUT, "ceh-smoke-cut.png"), fullPage: false });
await page.evaluate(() => window.BoinyaProduction.show("route"));
await page.waitForTimeout(2000);
await page.screenshot({ path: path.join(OUT, "ceh-smoke-route.png"), fullPage: false });

await browser.close();
server.close();

/* cleanup test orders + assembly wage */
try {
  for (const nick of [NICK_A, NICK_B]) {
    await api(
      "deleteClient",
      {
        client: nick,
        day: DAY,
        matchKey: nick.replace(/[^a-z0-9]/gi, "").toUpperCase(),
        _explicitDelete: "1",
        _: String(Date.now())
      },
      init
    ).catch(() => null);
  }
} catch (eDel) {}
try {
  await api("previewSeedCeh12b", { day: DAY, cleanup: "1", _: String(Date.now()) }, init).catch(() => null);
} catch (e2) {}

const after = await snapshotCanon("after", init);
step("canon-after", after);
const diff = {
  ordersDelta: after.ordersN - before.ordersN,
  subsDelta: after.subsN - before.subsN,
  testOrdersDelta: after.testOrdersN - before.testOrdersN,
  testSubsDelta: after.testSubsN - before.testSubsN
};
step("canon-diff", diff);

const ok =
  Number(wage2) === 6 &&
  Number(n2) === 2 &&
  Number(wage1) === 3 &&
  Number(n1) === 1 &&
  Number(wageF5) === 3 &&
  Number(nF5) === 1 &&
  diff.subsDelta === 0;

const report = {
  ok,
  ver: VER,
  marker: "ceh-pack-h1.12b",
  pingMarker: markerStr,
  fileMarkers,
  wage: { after2: { N: n2, wage: wage2 }, afterUnmark: { N: n1, wage: wage1 }, afterF5: { N: nF5, wage: wageF5 } },
  before,
  after,
  diff
};
fs.writeFileSync(path.join(OUT, "ceh12b-preview-report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ done: true, ok, out: OUT }, null, 2));
process.exit(ok ? 0 : 2);
