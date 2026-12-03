// 存档层自检：模拟 localStorage + IndexedDB，加载真实的 state.js 跑四条路径
const fs = require("fs");
const vm = require("vm");

/* ---------- 假的 localStorage ---------- */
function makeLS(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    _m: m,
    getItem: k => (m.has(k) ? m.get(String(k)) : null),
    setItem: (k, v) => {
      if (String(v).length > 5 * 1024 * 1024) throw new Error("QuotaExceededError");
      m.set(String(k), String(v));
    },
    removeItem: k => m.delete(String(k)),
  };
}

/* ---------- 假的 IndexedDB（够用即可） ---------- */
function makeIDB() {
  const data = new Map();
  let failOpen = false;
  let failWrite = false;
  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore() {},
    transaction(_name, mode) {
      const tx = {};
      const ops = [];
      const backend = {
        put(v, k) { if(failWrite) throw new Error("write failed"); data.set(String(k), v); },      // 假实现：写入立即生效，完成回调延后
        delete(k) { data.delete(String(k)); },
        getAllKeys() {
          const r = {};
          setTimeout(() => { r.result = [...data.keys()]; r.onsuccess && r.onsuccess(); }, 0);
          return r;
        },
        openCursor() {
          const r = {};
          let i = 0;
          const keys = [...data.keys()];
          const run = () => {
            if (i >= keys.length) { r.result = null; r.onsuccess && r.onsuccess(); return; }
            const k = keys[i++];
            r.result = { key: k, value: data.get(k), continue: () => setTimeout(run, 0) };
            r.onsuccess && r.onsuccess();
          };
          setTimeout(run, 0);
          return r;
        },
      };
      tx.objectStore = () => backend;
      setTimeout(() => { tx.oncomplete && tx.oncomplete(); }, 20);
      return tx;
    },
  };
  return {
    data,
    setFailOpen(v) { failOpen = v; },
    setFailWrite(v) { failWrite = v; },
    open() {
      const req = {};
      setTimeout(() => {
        if (failOpen) { req.error = new Error("open failed"); req.onerror && req.onerror(); return; }
        req.result = db;
        req.onupgradeneeded && req.onupgradeneeded();
        req.onsuccess && req.onsuccess();
      }, 0);
      return req;
    },
  };
}

/* ---------- 装配沙箱并加载真实 state.js ---------- */
function boot({ lsInit = {}, idb = makeIDB(), noIDB = false } = {}) {
  const ls = makeLS(lsInit);
  const sandbox = {
    console: { log() {}, info() {}, warn() {}, error() {} },
    localStorage: ls,
    indexedDB: noIDB ? undefined : idb,
    navigator: { storage: { persist: () => Promise.resolve(true) } },
    window: { matchMedia: () => ({ matches: false }) },
    setTimeout, clearTimeout, JSON, Math, Date, Promise, Object, Array, String, Number, Boolean, Error, isFinite,
    toast: () => {},
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(__dirname + "/../js/state.js", "utf8"), sandbox, { filename: "state.js" });
  return { sandbox, ls, idb };
}

function sampleState(name) {
  return {
    card: { name, sect: "青云宗", realmIdx: 0, stageIdx: 0, portrait: "x.webp" },
    story: Array.from({ length: 200 }, (_, i) => ({ role: "story", text: "第" + i + "段剧情，".repeat(40) })),
    time: { year: 1, month: 1, day: 1 },
    npcs: {}, statuses: [], choices: [], snapshots: [],
    memory: { core: [], long: [], summarizedUpTo: 0 },
    settleLog: [], eventLog: [],
  };
}

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }

(async () => {
  /* 1. 老档迁移 */
  console.log("1) localStorage 老档自动迁入 IndexedDB");
  const legacy = { auto: { name: "自动存档", savedAt: 1, state: sampleState("老存档") } };
  const A = boot({ lsInit: { jlt_saves_v1: JSON.stringify(legacy) } });
  await A.sandbox.initStorage();
  ok(A.sandbox.loadSaves().auto.state.card.name === "老存档", "迁移后 loadSaves 能读到老档");
  ok(A.idb.data.has("auto"), "老档已写入 IndexedDB");
  ok(A.ls.getItem("jlt_saves_v1") === null, "旧 localStorage 键已清除");
  ok(A.sandbox.storageInfo().mode === "idb", "当前后端为 IndexedDB");

  /* 2. 新存档写入 */
  console.log("2) saveToSlot 写入 IndexedDB（含大档）");
  A.sandbox.saveToSlot("s1", sampleState("新档"), "手动存档 1");
  await A.sandbox.persistSaves(A.sandbox.loadSaves());
  ok(A.idb.data.get("s1").state.card.name === "新档", "槽位 s1 已落库");
  ok(A.idb.data.get("s1").state.snapshots === undefined, "存档仍剥离 snapshots 快照栈");
  ok(A.sandbox.loadSaves().s1.savedAt > 0, "内存缓存同步可读（上层无需 await）");

  /* 3. 大档超过 5MB 也能存 */
  console.log("3) 超出 localStorage 上限的档（模拟 2000 条长局）");
  const big = sampleState("长局");
  big.story = Array.from({ length: 2000 }, (_, i) => ({ role: "story", text: "第" + i + "段：" + "很长的正文段落，".repeat(400) }));
  A.sandbox.saveToSlot("s2", big, "长局");
  await A.sandbox.persistSaves(A.sandbox.loadSaves());
  const bytes = JSON.stringify(A.idb.data.get("s2")).length;
  ok(bytes > 5 * 1024 * 1024, "该档体积 " + (bytes / 1048576).toFixed(1) + "MB，已超过 5MB 上限且写入成功");

  /* 4. 删除槽位 */
  console.log("4) 槽位被移除后同步从库里删除");
  const map = A.sandbox.loadSaves(); delete map.s1;
  A.sandbox.persistSaves(map);
  await A.sandbox.persistSaves(A.sandbox.loadSaves());
  ok(!A.idb.data.has("s1"), "s1 已从 IndexedDB 删除");

  /* 5. 没有 IndexedDB 时回退 */
  console.log("5) IndexedDB 不可用时回退 localStorage");
  const B = boot({ noIDB: true, lsInit: { jlt_saves_v1: JSON.stringify(legacy) } });
  const mode = await B.sandbox.initStorage();
  ok(mode === "ls", "后端标记为 localStorage");
  ok(B.sandbox.loadSaves().auto.state.card.name === "老存档", "老档照常可读");
  B.sandbox.saveToSlot("s1", sampleState("回退档"), "回退");
  ok(JSON.parse(B.ls.getItem("jlt_saves_v1")).s1.state.card.name === "回退档", "新档写入 localStorage");

  /* 6. 打开失败也回退 */
  console.log("6) IndexedDB 打开失败时回退");
  const idb2 = makeIDB(); idb2.setFailOpen(true);
  const C = boot({ idb: idb2 });
  ok((await C.sandbox.initStorage()) === "ls", "打开失败 → 回退 localStorage");
  ok(Object.keys(C.sandbox.loadSaves()).length === 0, "空库不报错，返回空表");

  /* 7. 回退期间写入的新进度不能被库里旧档覆盖 */
  console.log("7) 合并：localStorage 中较新的档优先");
  const idb3 = makeIDB();
  idb3.data.set("s1", { name: "库里旧档", savedAt: 1, state: sampleState("旧") });
  const D = boot({ idb: idb3, lsInit: { jlt_saves_v1: JSON.stringify({
    s1: { name: "本地新档", savedAt: 100, state: sampleState("新") },
    s2: { name: "只在本地", savedAt: 90, state: sampleState("仅本地") },
  }) } });
  await D.sandbox.initStorage();
  ok(D.sandbox.loadSaves().s1.name === "本地新档", "同槽位取 savedAt 较新的一份");
  ok(!!D.sandbox.loadSaves().s2, "仅存在于 localStorage 的槽位被并入");
  ok(D.idb.data.get("s1").name === "本地新档", "较新的档已回写 IndexedDB");
  ok(D.ls.getItem("jlt_saves_v1") === null, "合并成功后旧键才清理");

  /* 8. 合并回写失败时不许删备份 */
  console.log("8) 合并回写失败 → 保留 localStorage 备份");
  const idb4 = makeIDB();
  idb4.data.set("s1", { name: "库里旧档", savedAt: 1, state: sampleState("旧") });
  idb4.setFailWrite(true);
  const E = boot({ idb: idb4, lsInit: { jlt_saves_v1: JSON.stringify({
    s1: { name: "本地新档", savedAt: 100, state: sampleState("新") },
  }) } });
  await E.sandbox.initStorage();
  ok(E.sandbox.loadSaves().s1.name === "本地新档", "内存里仍是较新的那份");
  ok(E.ls.getItem("jlt_saves_v1") !== null, "回写失败时旧键未被删除，下次启动可再并");

  console.log(`\n结果：${pass} 通过，${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
