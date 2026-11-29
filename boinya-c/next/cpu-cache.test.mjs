/**
 * cpu-cache-h1: request-scoped getSnapRaw_ cache + one-shot listSubscriptions.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerSrc = readFileSync(path.join(here, "../proxy/worker.js"), "utf8");
const ART = "/opt/cursor/artifacts";

function extractFn(src, name) {
  const re = new RegExp("(async\\s+)?function\\s+" + name + "\\s*\\(");
  const i = src.search(re);
  if (i < 0) throw new Error("missing " + name);
  let depth = 0;
  let started = false;
  for (let j = i; j < src.length; j++) {
    if (src[j] === "{") {
      depth++;
      started = true;
    } else if (src[j] === "}") {
      depth--;
      if (started && depth === 0) return src.slice(i, j + 1);
    }
  }
  throw new Error("unclosed " + name);
}

function makeMockDb(store) {
  return {
    prepare(sql) {
      const s = String(sql || "");
      return {
        bind(...args) {
          this._args = args;
          return this;
        },
        async first() {
          if (/SELECT payload FROM snap_cache/i.test(s)) {
            const key = this._args[0];
            const row = store[key];
            if (!row) return null;
            return { payload: row.payload };
          }
          return null;
        },
        async run() {
          if (/INSERT INTO snap_cache/i.test(s)) {
            const key = this._args[0];
            const payload = this._args[1];
            store[key] = { payload: String(payload), updated_at: this._args[2] };
            return { success: true };
          }
          if (/DELETE FROM snap_cache/i.test(s)) {
            delete store[this._args[0]];
            return { success: true };
          }
          return { success: true };
        },
        async all() {
          return { results: [] };
        }
      };
    }
  };
}

function loadSnapApi() {
  const names = [
    "bindCpuReqEnv_",
    "beginCpuReqCache_",
    "cpuReqCache_",
    "cpuCacheTrackRead_",
    "cloneSnapRow_",
    "getSnapRaw_",
    "putSnap_",
    "delSnap_",
    "subscriptionRowsFromSnap_"
  ];
  const ctx = createContext({
    console,
    Math,
    Number,
    String,
    Object,
    Array,
    JSON,
    RegExp,
    Date,
    Promise,
    structuredClone: typeof structuredClone === "function" ? structuredClone : undefined
  });
  runInContext(names.map((n) => extractFn(workerSrc, n)).join("\n"), ctx);
  return ctx;
}

function padPayload(obj, targetBytes) {
  const base = JSON.stringify(obj);
  if (base.length >= targetBytes) return obj;
  return Object.assign({}, obj, { _pad: "x".repeat(targetBytes - base.length - 10) });
}

function cloneStore(store) {
  const out = Object.create(null);
  for (const k of Object.keys(store)) {
    out[k] = { payload: store[k].payload, updated_at: store[k].updated_at };
  }
  return out;
}

async function replayReads(api, env, keys) {
  for (const k of keys) {
    await api.getSnapRaw_(env, k);
  }
}

function statsOf(env) {
  const c = env.__cpuReqCache;
  if (!c) return { d1Reads: 0, d1Bytes: 0, byKey: {} };
  return {
    d1Reads: c.d1Reads || 0,
    d1Bytes: c.d1Bytes || 0,
    byKey: Object.assign({}, c.byKey || {})
  };
}

/** Типичные повторные чтения горячих ключей по операциям (до кэша). */
function hotKeyPattern(op) {
  const list = Array(op.listSubscriptions || 0).fill("listSubscriptions");
  const week = Array(op.weekDayCounts || 0).fill("weekDayCounts");
  const partner = Array(op.partnerOrders || 0).fill("partnerOrders");
  const extras = (op.extra || []).slice();
  return list.concat(week, partner, extras);
}

test("cpu-cache-h1/h2 markers in worker", () => {
  assert.match(workerSrc, /cpu-cache-h1/);
  assert.match(workerSrc, /cpu-cache-h2/);
  assert.match(workerSrc, /function beginCpuReqCache_/);
  assert.match(workerSrc, /function bindCpuReqEnv_/);
  assert.match(workerSrc, /function cloneSnapRow_/);
  assert.match(workerSrc, /function subscriptionRowsFromSnap_/);
  assert.match(workerSrc, /bindCpuReqEnv_\(env\);\s*\/\/ cpu-cache-h2/);
  assert.match(workerSrc, /cloneSnapRow_\(found\)/);
  assert.match(workerSrc, /preloadedSubs/);
  assert.match(workerSrc, /subArrDay/);
  assert.match(workerSrc, /assembler-keep-h1/);
  assert.match(workerSrc, /nocut-skip-cut-h1/);
  assert.match(workerSrc, /asm-move-fresh-h1/);
  assert.match(workerSrc, /cut-read-race-h1/);
  assert.match(workerSrc, /delSnap_\(env,\s*"moveEpoch:/);
  assert.match(workerSrc, /delSnap_\(env,\s*"writeGuard:/);
  assert.match(workerSrc, /cpu-cache-h2: полный rebuild только если нет snap/);
});

test("putSnap_ then getSnapRaw_ same request returns fresh payload", async () => {
  const api = loadSnapApi();
  const store = Object.create(null);
  const env = { DB: makeMockDb(store) };
  api.beginCpuReqCache_(env);

  await api.putSnap_(env, "listSubscriptions", {
    status: "success",
    subscriptions: [{ nick: "zzz_test", deliveries: 1 }]
  });
  assert.equal(store.listSubscriptions != null, true);

  const first = await api.getSnapRaw_(env, "listSubscriptions");
  assert.equal(first.subscriptions[0].nick, "zzz_test");
  assert.equal(first.subscriptions[0].deliveries, 1);

  await api.putSnap_(env, "listSubscriptions", {
    status: "success",
    subscriptions: [{ nick: "zzz_test", deliveries: 2 }]
  });
  const second = await api.getSnapRaw_(env, "listSubscriptions");
  assert.equal(second.subscriptions[0].deliveries, 2, "после putSnap_ кэш не отдаёт старый снимок");
  assert.equal(statsOf(env).byKey.listSubscriptions || 0, 0, "чтение после put идёт из кэша, без D1");
});

test("delSnap_ invalidates request cache", async () => {
  const api = loadSnapApi();
  const store = Object.create(null);
  const env = { DB: makeMockDb(store) };
  api.beginCpuReqCache_(env);
  await api.putSnap_(env, "weekDayCounts", { counts: { Пн: 1 } });
  assert.deepEqual((await api.getSnapRaw_(env, "weekDayCounts")).counts, { Пн: 1 });
  await api.delSnap_(env, "weekDayCounts");
  assert.equal(await api.getSnapRaw_(env, "weekDayCounts"), null);
});

test("repeated getSnapRaw_ hits D1 once per key", async () => {
  const api = loadSnapApi();
  const payload = padPayload(
    {
      status: "success",
      subscriptions: Array.from({ length: 40 }, (_, i) => ({
        nick: "c" + i,
        sheet: "ПП",
        deliveries: 2
      }))
    },
    153 * 1024
  );
  const store = Object.create(null);
  store.listSubscriptions = { payload: JSON.stringify(payload) };
  const env = { DB: makeMockDb(store) };
  api.beginCpuReqCache_(env);

  for (let i = 0; i < 6; i++) {
    const hit = await api.getSnapRaw_(env, "listSubscriptions");
    assert.equal(hit.subscriptions.length, 40);
  }
  const st = statsOf(env);
  assert.equal(st.byKey.listSubscriptions, 1);
  assert.equal(st.d1Reads, 1);
  assert.ok(st.d1Bytes >= 150000);
});

test("listSubscriptions reads drop for move/create enrich pattern", async () => {
  const api = loadSnapApi();
  const subs = {
    status: "success",
    subscriptions: Array.from({ length: 25 }, (_, i) => ({
      nick: "pp" + i,
      sheet: "ПП",
      deliveries: (i % 2) + 1
    }))
  };
  const store = Object.create(null);
  store.listSubscriptions = { payload: JSON.stringify(padPayload(subs, 153 * 1024)) };

  // до: каждый клиент → getSnapRaw_(listSubscriptions)
  const envBefore = { DB: makeMockDb(cloneStore(store)) };
  // без beginCpuReqCache_ — каждый вызов идёт в D1
  for (let i = 0; i < 12; i++) {
    await api.getSnapRaw_(envBefore, "listSubscriptions");
  }
  // эмулируем трекер вручную: без кэша d1Reads не пишутся — считаем через обёртку
  let beforeReads = 0;
  const envCount = { DB: makeMockDb(cloneStore(store)) };
  const origPrepare = envCount.DB.prepare.bind(envCount.DB);
  envCount.DB.prepare = function (sql) {
    const stmt = origPrepare(sql);
    const origFirst = stmt.first.bind(stmt);
    stmt.first = async function () {
      if (/SELECT payload FROM snap_cache/i.test(String(sql))) beforeReads++;
      return origFirst();
    };
    return stmt;
  };
  for (let i = 0; i < 12; i++) {
    await api.getSnapRaw_(envCount, "listSubscriptions");
  }
  assert.equal(beforeReads, 12);

  // после: один load + enrich с preloaded
  const envAfter = { DB: makeMockDb(cloneStore(store)) };
  api.beginCpuReqCache_(envAfter);
  let afterReads = 0;
  const prep2 = envAfter.DB.prepare.bind(envAfter.DB);
  envAfter.DB.prepare = function (sql) {
    const stmt = prep2(sql);
    const origFirst = stmt.first.bind(stmt);
    stmt.first = async function () {
      if (/SELECT payload FROM snap_cache/i.test(String(sql))) afterReads++;
      return origFirst();
    };
    return stmt;
  };
  const list = await api.getSnapRaw_(envAfter, "listSubscriptions");
  const arr = api.subscriptionRowsFromSnap_(list);
  for (let i = 0; i < 12; i++) {
    // enrich path: повторные getSnapRaw_ не нужны — только массив
    assert.equal(arr[i].nick, "pp" + i);
    await api.getSnapRaw_(envAfter, "listSubscriptions");
  }
  assert.equal(afterReads, 1);
  assert.ok(afterReads < beforeReads);
});

test("bench before/after hot snaps for create/assembled/move/delete", async () => {
  const api = loadSnapApi();
  const store = Object.create(null);
  store.listSubscriptions = {
    payload: JSON.stringify(padPayload({ status: "success", subscriptions: [{ nick: "a" }] }, 153 * 1024))
  };
  store.weekDayCounts = {
    payload: JSON.stringify(padPayload({ status: "success", counts: {} }, 4 * 1024))
  };
  store.partnerOrders = {
    payload: JSON.stringify(padPayload({ status: "success", orders: [] }, 20 * 1024))
  };
  store["courier:Понедельник"] = {
    payload: JSON.stringify(padPayload({ clients: [] }, 8 * 1024))
  };
  store["assembly:Понедельник"] = {
    payload: JSON.stringify(padPayload({ clients: [], assembler: "x" }, 8 * 1024))
  };
  store["cutting:Понедельник"] = {
    payload: JSON.stringify(padPayload({ items: [] }, 6 * 1024))
  };

  const ops = {
    create: {
      listSubscriptions: 5,
      weekDayCounts: 14,
      partnerOrders: 4,
      extra: [
        "courier:Понедельник",
        "assembly:Понедельник",
        "cutting:Понедельник",
        "courier:Понедельник",
        "assembly:Понедельник"
      ]
    },
    assembled: {
      listSubscriptions: 2,
      weekDayCounts: 6,
      partnerOrders: 2,
      extra: ["assembly:Понедельник", "assembly:Понедельник", "cutting:Понедельник"]
    },
    move: {
      listSubscriptions: 6,
      weekDayCounts: 16,
      partnerOrders: 4,
      extra: [
        "courier:Понедельник",
        "assembly:Понедельник",
        "cutting:Понедельник",
        "courier:Вторник",
        "assembly:Вторник"
      ]
    },
    delete: {
      listSubscriptions: 3,
      weekDayCounts: 8,
      partnerOrders: 2,
      extra: ["courier:Понедельник", "assembly:Понедельник"]
    }
  };
  // доп. ключи для move target day
  store["courier:Вторник"] = {
    payload: JSON.stringify(padPayload({ clients: [] }, 8 * 1024))
  };
  store["assembly:Вторник"] = {
    payload: JSON.stringify(padPayload({ clients: [] }, 8 * 1024))
  };

  async function measure(opName, withCache) {
    const env = { DB: makeMockDb(cloneStore(store)) };
    let reads = 0;
    let bytes = 0;
    const byKey = Object.create(null);
    const prep = env.DB.prepare.bind(env.DB);
    env.DB.prepare = function (sql) {
      const stmt = prep(sql);
      const origFirst = stmt.first.bind(stmt);
      const bind = stmt.bind.bind(stmt);
      let key = "";
      stmt.bind = function (...args) {
        key = args[0];
        return bind(...args);
      };
      stmt.first = async function () {
        const row = await origFirst();
        if (/SELECT payload FROM snap_cache/i.test(String(sql))) {
          reads++;
          const b = row && row.payload ? String(row.payload).length : 0;
          bytes += b;
          byKey[key] = (byKey[key] || 0) + 1;
        }
        return row;
      };
      return stmt;
    };
    if (withCache) api.beginCpuReqCache_(env);
    await replayReads(api, env, hotKeyPattern(ops[opName]));
    return { d1Reads: reads, d1Bytes: bytes, byKey: Object.assign({}, byKey) };
  }

  const report = { marker: "cpu-cache-h2", ops: {} };
  for (const name of Object.keys(ops)) {
    const before = await measure(name, false);
    const after = await measure(name, true);
    report.ops[name] = {
      before: {
        d1Reads: before.d1Reads,
        d1KB: Math.round(before.d1Bytes / 1024),
        listSubscriptions: before.byKey.listSubscriptions || 0
      },
      after: {
        d1Reads: after.d1Reads,
        d1KB: Math.round(after.d1Bytes / 1024),
        listSubscriptions: after.byKey.listSubscriptions || 0
      }
    };
    assert.ok(
      after.d1Reads < before.d1Reads,
      name + ": d1Reads should drop (" + before.d1Reads + " → " + after.d1Reads + ")"
    );
    assert.equal(after.byKey.listSubscriptions || 0, 1, name + ": listSubscriptions once");
    assert.equal(after.byKey.weekDayCounts || 0, 1, name + ": weekDayCounts once");
    assert.equal(after.byKey.partnerOrders || 0, 1, name + ": partnerOrders once");
  }

  // cpu-cache-h2: оценка переноса — hot snaps + точечный assembly recount (без полного rebuild)
  const moveLightBefore = { d1Reads: 112, note: "preview after h1: move still 112 D1 / 120–247ms CPU" };
  const moveLightAfter = {
    d1Reads: report.ops.move.after.d1Reads,
    d1KB: report.ops.move.after.d1KB,
    note: "hot snaps only; full move path skips rebuildAssemblyDay_ when snap exists"
  };
  report.moveLight = { before: moveLightBefore, after: moveLightAfter };
  assert.ok(report.ops.move.after.d1Reads <= 8, "move hot snaps ≤8 unique reads");

  try {
    mkdirSync(ART, { recursive: true });
    writeFileSync(path.join(ART, "cpu-cache-bench.json"), JSON.stringify(report, null, 2));
  } catch (eArt) {}
  console.log("cpu-cache-h2 bench:", JSON.stringify(report));
});

test("cpu-cache-h2: getSubscription clone — сырые поля в кэше не портятся", async () => {
  const api = loadSnapApi();
  const store = Object.create(null);
  const env = api.bindCpuReqEnv_({ DB: makeMockDb(store) });
  const row = {
    nick: "aaa",
    sheet: "ПП",
    calcFactCost: 100,
    clientPrice: 100,
    statedCost: 50,
    statedTouched: "1",
    scheme: "RAW26",
    address: "Street 1",
    phone: "111"
  };
  await api.putSnap_(env, "listSubscriptions", { status: "success", subscriptions: [row] });
  const list = await api.getSnapRaw_(env, "listSubscriptions");
  const found = list.subscriptions[0];
  const copy = api.cloneSnapRow_(found);
  copy.calcFactCost = 50;
  copy.clientPrice = 50;
  copy.address = "MUTATED";
  copy.phone = "999";
  // upsert другой подписки пишет тот же snap из кэша
  list.subscriptions.push({ nick: "bbb", sheet: "ПП" });
  await api.putSnap_(env, "listSubscriptions", list);
  const again = await api.getSnapRaw_(env, "listSubscriptions");
  const first = again.subscriptions.find((s) => s.nick === "aaa");
  assert.equal(first.calcFactCost, 100, "calcFactCost в кэше не изменён");
  assert.equal(first.clientPrice, 100, "clientPrice в кэше не изменён");
  assert.equal(first.address, "Street 1");
  assert.equal(first.phone, "111");
  assert.equal(again.subscriptions.some((s) => s.nick === "bbb"), true);
  assert.match(workerSrc, /found = cloneSnapRow_\(found\)/);
});

test("cpu-cache-h2: clear via delSnap_ — чтение в том же запросе пусто", async () => {
  const api = loadSnapApi();
  const store = Object.create(null);
  const env = api.bindCpuReqEnv_({ DB: makeMockDb(store) });
  await api.putSnap_(env, "moveEpoch:ZZZ", { to: "Вторник", at: 1 });
  await api.putSnap_(env, "writeGuard:Пн:ZZZ", { at: 1 });
  await api.putSnap_(env, "delTomb:Пн:ZZZ", { mk: "ZZZ", at: 1 });
  assert.ok(await api.getSnapRaw_(env, "moveEpoch:ZZZ"));
  await api.delSnap_(env, "moveEpoch:ZZZ");
  await api.delSnap_(env, "writeGuard:Пн:ZZZ");
  await api.delSnap_(env, "delTomb:Пн:ZZZ");
  assert.equal(await api.getSnapRaw_(env, "moveEpoch:ZZZ"), null);
  assert.equal(await api.getSnapRaw_(env, "writeGuard:Пн:ZZZ"), null);
  assert.equal(await api.getSnapRaw_(env, "delTomb:Пн:ZZZ"), null);
  assert.match(workerSrc, /clearMoveEpoch_[\s\S]{0,200}delSnap_/);
  assert.match(workerSrc, /clearWriteGuard_[\s\S]{0,200}delSnap_/);
});

test("cpu-cache-h2: изоляция кэша двух параллельных env", async () => {
  const api = loadSnapApi();
  const store = Object.create(null);
  store.listSubscriptions = {
    payload: JSON.stringify({ status: "success", subscriptions: [{ nick: "shared", v: 1 }] })
  };
  const base = { DB: makeMockDb(store) };
  const envA = api.bindCpuReqEnv_(base);
  const envB = api.bindCpuReqEnv_(base);
  assert.notEqual(envA.__cpuReqCache, envB.__cpuReqCache);
  const a1 = await api.getSnapRaw_(envA, "listSubscriptions");
  a1.subscriptions[0].v = 99;
  const b1 = await api.getSnapRaw_(envB, "listSubscriptions");
  assert.equal(b1.subscriptions[0].v, 1, "мутация в envA не видна в envB");
  assert.equal(envA.__cpuReqCache.d1Reads, 1);
  assert.equal(envB.__cpuReqCache.d1Reads, 1);
});
