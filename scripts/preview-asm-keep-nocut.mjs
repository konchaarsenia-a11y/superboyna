/**
 * Preview smoke: assembler-keep-h1 + nocut-skip-cut-h1.
 * Только boinya-c-preview-eabc; prod не трогаем; наружу TG не шлём.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire("/tmp/package.json");

const PREV = process.env.PREVIEW_URL || "https://boinya-c-preview-eabc.konchaarsenia.workers.dev";
const OUT = process.env.OUT_DIR || "/opt/cursor/artifacts";
const OWNER_TG = "650923866";
const NICK_A = "zzz_test_asmkeep_a";
const NICK_B = "zzz_test_asmkeep_b";
const NICK_NC = "zzz_test_nocut_asm";

fs.mkdirSync(OUT, { recursive: true });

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
  return { day: names[base.getUTCDay()], iso: base.toISOString().slice(0, 10) };
}

const TODAY = weekdayMinsk(0);
const DAY = TODAY.day;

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

async function cleanup(init) {
  for (const nick of [NICK_A, NICK_B, NICK_NC]) {
    try {
      await api("deleteClient", { day: DAY, client: nick, matchKey: nick }, init);
    } catch (e) {}
  }
}

const log = [];
function rec(x) {
  log.push(x);
  return x;
}

const ping = await api("ping");
rec(step("ping", { marker: ping && ping.deployMarker, preview: ping && ping.previewIsolated }));
if (!ping || ping.previewIsolated !== true) {
  console.error("preview not isolated");
  process.exit(1);
}
const need = ["assembler-keep-h1", "nocut-skip-cut-h1"];
const miss = need.filter((m) => String(ping.deployMarker || "").indexOf(m) < 0);
if (miss.length) {
  console.error("markers missing", miss, ping.deployMarker);
  process.exit(1);
}

const mint = await api("previewMintInitData", { telegramId: OWNER_TG });
const init = mint && mint.initData;
if (!init) {
  console.error("mint failed", mint);
  process.exit(1);
}

await cleanup(init);

const basket = JSON.stringify([{ main: "ГОВЯДИНА", name: "ГОВЯДИНА", value: 300, cat: "мясо" }]);

async function saveNick(nick, extra) {
  return api(
    "saveOrder",
    Object.assign(
      {
        day: DAY,
        client: nick,
        matchKey: nick,
        address: "preview test",
        note: "",
        basket: basket,
        segment: "Р"
      },
      extra || {}
    ),
    init
  );
}

rec(step("save_a", await saveNick(NICK_A)));
rec(step("save_b", await saveNick(NICK_B)));

const asmWho = await api(
  "saveAssemblyAssembler",
  { day: DAY, iso: TODAY.iso, assemblerId: OWNER_TG, assemblerName: "PreviewOwner" },
  init
);
rec(step("assembler", { status: asmWho.status, wage: asmWho.wage, N: asmWho.N, assembler: asmWho.assembler }));

for (const nick of [NICK_A, NICK_B]) {
  const r = await api(
    "setAssembled",
    { day: DAY, client: nick, matchKey: nick, assembled: "1", value: "1" },
    init
  );
  rec(step("assembled_" + nick, { status: r.status, N: r.N, wage: r.wage, assembler: r.assembler }));
}

let asm = await api("getAssembly", { day: DAY }, init);
rec(
  step("asm_before_mutate", {
    N: (asm.clients || []).filter((c) => c.assembled).length,
    wage: asm.assembler && asm.assembler.wage,
    assembler: asm.assembler && asm.assembler.name,
    clients: (asm.clients || []).map((c) => c.name + ":" + !!c.assembled)
  })
);

// mutate: delete B → rebuild → assembler must stay, wage 3
rec(step("delete_b", await api("deleteClient", { day: DAY, client: NICK_B, matchKey: NICK_B }, init)));
asm = await api("getAssembly", { day: DAY }, init);
const afterDel = {
  assembler: asm.assembler && (asm.assembler.name || asm.assembler.id),
  N: (asm.clients || []).filter((c) => c.assembled).length,
  wage: asm.assembler && asm.assembler.wage,
  hasA: (asm.clients || []).some((c) => String(c.name).indexOf(NICK_A) >= 0 && c.assembled),
  hasB: (asm.clients || []).some((c) => String(c.name).indexOf(NICK_B) >= 0)
};
rec(step("asm_after_delete", afterDel));

// re-add B, assemble again → wage 6
rec(step("save_b2", await saveNick(NICK_B)));
rec(
  step(
    "assembled_b2",
    await api("setAssembled", { day: DAY, client: NICK_B, matchKey: NICK_B, assembled: "1", value: "1" }, init)
  )
);
asm = await api("getAssembly", { day: DAY }, init);
rec(
  step("asm_after_readd", {
    assembler: asm.assembler && asm.assembler.name,
    N: (asm.clients || []).filter((c) => c.assembled).length,
    wage: asm.assembler && asm.assembler.wage
  })
);

// nocut + assembly needed
rec(
  step(
    "save_nocut",
    await saveNick(NICK_NC, { noCut: "1", cutRaw: "0", skipAssemble: "0", assemble: "1" })
  )
);
asm = await api("getAssembly", { day: DAY }, init);
const cut = await api("getCutting", { day: DAY }, init);
const onAsm = (asm.clients || []).some((c) => String(c.name).indexOf(NICK_NC) >= 0);
const meatDry = ((cut && cut.items) || []).find((it) => /ГОВЯД/i.test(String(it.name || "")));
rec(
  step("nocut_check", {
    onAssembly: onAsm,
    cuttingItems: ((cut && cut.items) || []).length,
    meatDry: meatDry && meatDry.dry
  })
);

const okKeep =
  afterDel.assembler &&
  afterDel.hasA &&
  !afterDel.hasB &&
  Number(afterDel.N) === 1 &&
  Number(afterDel.wage) === 3;
const okWage6 =
  asm.assembler &&
  Number((asm.clients || []).filter((c) => c.assembled).length) >= 2 &&
  Number(asm.assembler.wage) === 6;
/* A+B = 600; если noCut попал в нарезку — будет 900 */
const okNocut = onAsm === true && Number(meatDry && meatDry.dry) <= 600 + 0.01;

await cleanup(init);
const after = await api("getAssembly", { day: DAY }, init);
const leftover = (after.clients || []).filter((c) =>
  /zzz_test_asmkeep|zzz_test_nocut_asm/i.test(String(c.name || ""))
);
rec(step("cleanup", { leftover: leftover.length }));

const report = {
  okKeep,
  okWage6,
  okNocut,
  onAsm,
  meatDry: meatDry && meatDry.dry,
  afterDel,
  marker: ping.deployMarker,
  leftover: leftover.length
};
fs.writeFileSync(path.join(OUT, "preview-asm-keep-nocut.json"), JSON.stringify({ report, log }, null, 2));
console.log(JSON.stringify({ done: true, report }));
if (!okKeep || !okWage6 || !okNocut || leftover.length) process.exit(1);
