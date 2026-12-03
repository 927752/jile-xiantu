// v60 发送路径冒烟测试：最小 DOM 桩 + 真实 data/state/engine/ui.js，驱动 doTurn 双路径
// ═══════════════════════════════════════════════════════════════════════════
// 为什么有这个测试（v60 紧急修复的教训）：
//   v38 起 lastStoryIndex/showReroll/syncRerollDisabled 三个函数误嵌在
//   renderStory 函数体内，doTurn 里的 syncRerollDisabled() 调用够不着定义——
//   真机 v59 发送回合在发请求前就被 ReferenceError 打断。此前的测试只加载
//   data/state/engine（ui.js 从不真正执行，只做源码断言），这类「调用了
//   不在作用域内的函数」永远测不出来。
// 本测试的判别原理：doTurn 自带 try/catch，路径上任何 ReferenceError 都会被
//   它吞成「失败 note + 回滚」。所以成功路径的断言只要验「回合真的成功了」
//   （turn+1、结算落账、选项解析、无失败 note），这类错误就必现必红；
//   失败路径则验「失败 note 写的是接口原因、而不是 is not defined」。
// 取舍：fx.js（纯视觉、调用点全被 window.FX 守卫）与 main.js（纯装配接线）
//   不加载；全量「被调用未定义」静态审计在 v60 开发时以 acorn 作用域解析
//   跑过六个文件（结果见 BUILD_NOTES v60 条目），本运行时冒烟是发送路径的
//   常驻回归守卫。CSS 部分以源码断言钉住 v60 九宫格切片与覆盖顺序，并附
//   框内安全区的算术断言（版式证明见 style.css v60 段与 BUILD_NOTES）。
const fs = require("fs");
const vm = require("vm");

const LB = String.fromCharCode(0x3010), RB = String.fromCharCode(0x3011);

/* ---------- 假时钟 ---------- */
function makeClock() {
  let now = 0, seq = 1;
  const timers = new Map();
  const flush = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
  return {
    setTimeout(fn, ms) { const id = seq++; timers.set(id, { fn, at: now + (ms || 0) }); return id; },
    clearTimeout(id) { timers.delete(id); },
    async tick(ms) {
      const end = now + ms;
      for (;;) {
        let nxt = null;
        for (const [id, t] of timers) if (t.at <= end && (!nxt || t.at < nxt.t.at)) nxt = { id, t };
        if (!nxt) break;
        now = nxt.t.at; timers.delete(nxt.id); nxt.t.fn();
        await flush();
      }
      now = end; await flush();
    },
    flush,
  };
}

/* ---------- 假 localStorage ---------- */
function makeLS(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: k => (m.has(k) ? m.get(String(k)) : null),
    setItem: (k, v) => m.set(String(k), String(v)),
    removeItem: k => m.delete(String(k)),
  };
}

/* ---------- 最小 DOM 桩 ----------
   原则：只求「吸收」——任何查询都返回可写属性、可调方法的元素桩；
   同一选择器恒返回同一元素（#story-feed / #story-input 的身份要稳）。 */
class El {
  constructor(tag) {
    this.tagName = String(tag || "div").toUpperCase();
    this.children = [];
    this.dataset = {};
    this.style = {};
    this._classes = new Set();
    this._innerHTML = "";
    this.textContent = "";
    this.value = "";
    this.disabled = false;
    this.scrollTop = 0;
    this.scrollHeight = 1000;
    this.clientHeight = 100;
    this.offsetWidth = 100;
    this.offsetHeight = 20;
    this._lazyChild = null;
    const self = this;
    this.classList = {
      add: (...cs) => cs.forEach(c => self._classes.add(c)),
      remove: (...cs) => cs.forEach(c => self._classes.delete(c)),
      contains: c => self._classes.has(c),
      toggle: (c, f) => {
        const on = f === undefined ? !self._classes.has(c) : !!f;
        if (on) self._classes.add(c); else self._classes.delete(c);
        return on;
      },
    };
  }
  get className() { return [...this._classes].join(" "); }
  set className(v) { this._classes = new Set(String(v || "").split(/\s+/).filter(Boolean)); }
  get innerHTML() { return this._innerHTML; }
  set innerHTML(v) { this._innerHTML = String(v ?? ""); if (!this._innerHTML) this.children = []; }
  get firstChild() {
    if (this.children.length) return this.children[0];
    if (!this._lazyChild) this._lazyChild = new El("div");
    return this._lazyChild;
  }
  appendChild(c) { this.children.push(c); return c; }
  insertBefore(c) { this.children.push(c); return c; }
  remove() { this._removed = true; }
  addEventListener() {}
  removeEventListener() {}
  setAttribute(k, v) { this["attr_" + k] = v; }
  getAttribute(k) { return this["attr_" + k] ?? null; }
  removeAttribute() {}
  querySelector() { return new El("div"); }
  querySelectorAll() { return []; }
  closest() { return new El("div"); }
  click() {}
  focus() {}
  blur() {}
  getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
}
function makeDocument() {
  const registry = new Map();
  const doc = {
    body: new El("body"),
    head: new El("head"),
    documentElement: new El("html"),
    querySelector(sel) {
      if (!registry.has(sel)) registry.set(sel, new El("div"));
      return registry.get(sel);
    },
    querySelectorAll() { return []; },
    createElement(tag) { return new El(tag); },
    createTextNode(t) { return { textContent: String(t) }; },
    addEventListener() {},
    removeEventListener() {},
    getElementById(id) { return doc.querySelector("#" + id); },
    _registry: registry,
  };
  return doc;
}

/* ---------- 装配沙箱：真实四件套 ---------- */
const CARD = { name: "林晚舟", route: "disciple", sect: "青云宗", sex: "女", rootGrade: "双灵根", rootAttr: ["金", "水"], physique: "匀称", attrs: { "道心": 60, "资质": 55 } };
function boot() {
  const clock = makeClock();
  const document = makeDocument();
  const sandbox = {
    console: { log() {}, info() {}, warn() {}, error() {} },
    localStorage: makeLS(),
    document,
    window: {
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      addEventListener() {}, removeEventListener() {},
      innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
      location: { href: "https://example.com/game/", reload() {} },
      requestAnimationFrame: () => 0,
      getComputedStyle: () => ({}),
    },
    navigator: {},
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    requestAnimationFrame: () => 0,
    TextDecoder, TextEncoder, AbortController, Promise, JSON, Math, Date, Object, Array, String, Number, Boolean, Error, TypeError, RegExp, Set, Map, isFinite,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of ["data.js", "state.js", "engine.js", "ui.js"]) {
    vm.runInContext(fs.readFileSync(__dirname + "/../js/" + f, "utf8"), sandbox, { filename: f });
  }
  return { sandbox, clock, document };
}

/* 在上下文里把设置与存档装配到位（settings/state 是 ui.js 的顶层 let，只能在上下文内赋值） */
async function arrange(sandbox, { stream }) {
  await vm.runInContext("initStorage()", sandbox).catch(() => {});
  vm.runInContext(`
    settings.apiProfiles = [{ id: "m", name: "主", base: "https://api.example.com/v1", key: "sk-test", model: "test-model" }];
    settings.activeProfileId = "m"; settings.mainApiId = "m"; settings.subApiId = "";
    settings.streamStory = ${stream ? "true" : "false"};
    settings.autoSummary = false; settings.npcPersona = false; settings.worldTurn = false; settings.letters = false;
    state = newGameState(JSON.parse(JSON.stringify(${JSON.stringify(CARD)})));
    state.story.push({ role: "story", text: "开场。师父唤你上前。" });
  `, sandbox);
}
function snapOf(sandbox) {
  return JSON.parse(vm.runInContext(`JSON.stringify({
    turn: state.turn, exp: state.exp, stone: state.stone, sending,
    choices: state.choices,
    story: state.story.map(t => ({ role: t.role, text: t.text })),
  })`, sandbox));
}

/* ---------- 桩响应 ---------- */
function jsonResponse(obj, status = 200) {
  return {
    ok: status >= 200 && status < 300, status,
    headers: { get: k => (/content-type/i.test(k) ? "application/json" : null) },
    body: null,
    text: async () => JSON.stringify(obj),
    json: async () => obj,
  };
}
const enc = new TextEncoder();
function sseResponse(text) {
  const bytes = enc.encode(text);
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 11) chunks.push(bytes.slice(i, i + 11));
  let i = 0;
  return {
    ok: true, status: 200,
    headers: { get: k => (/content-type/i.test(k) ? "text/event-stream; charset=utf-8" : null) },
    body: {
      getReader: () => ({
        read: async () => (i < chunks.length ? { done: false, value: chunks[i++] } : { done: true, value: undefined }),
        cancel: async () => {},
      }),
    },
    text: async () => { throw new Error("SSE 响应不该走 text()"); },
    json: async () => { throw new Error("SSE 响应不该走 json()"); },
  };
}
function sseTextOf(full, pieceLen) {
  const parts = [];
  for (let i = 0; i < full.length; i += pieceLen) {
    parts.push("data: " + JSON.stringify({ choices: [{ delta: { content: full.slice(i, i + pieceLen) } }] }) + "\n\n");
  }
  parts.push("data: [DONE]\n\n");
  return parts.join("");
}

const PROSE = "青云山门前，云雾初散。\n林晚舟按剑而立，望向石阶尽头。";
const FULL = PROSE + "\n" + LB + "心声" + RB + "\n守山弟子：这位师妹的剑意好生凌厉。\n" + LB + "/心声" + RB + "\n"
  + LB + "结算" + RB + "\n修为+30\n灵石+50\n" + LB + "/结算" + RB + "\n"
  + LB + "选项" + RB + "\n上前见礼\n绕道而行\n" + LB + "/选项" + RB;

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }

/* 游离的异步杂活（摘要/小传等）若有未捕获异常，在这里收集——
   其中绝不该出现 ReferenceError（is not defined） */
const strayErrors = [];
process.on("unhandledRejection", e => strayErrors.push(String(e && e.message || e)));

function assertTurnSucceeded(snap, label) {
  ok(snap.turn === 1, `${label}：回合推进到 1（实际 ${snap.turn}）——若停在 0，多半是路径上又有函数够不着定义、被 doTurn 的 catch 吞成了失败回滚`);
  const lastStory = [...snap.story].reverse().find(t => t.role === "story");
  ok(!!lastStory && lastStory.text.includes("青云山门前"), `${label}：正文落账（最新剧情条目含夹具正文）`);
  ok(snap.stone === 150, `${label}：结算落账（灵石 100+50=150，实际 ${snap.stone}）`);
  ok(snap.choices.length === 2, `${label}：选项解析出 2 条（实际 ${snap.choices.length}）`);
  ok(snap.sending === false, `${label}：sending 已复位`);
  const badNote = snap.story.find(t => t.role === "note" && (t.text.includes("没能写出来") || t.text.includes("is not defined")));
  ok(!badNote, `${label}：剧情流里没有失败 note、没有 is not defined 字样`);
}

(async () => {
  /* ── 1) 非流式成功路径 ── */
  console.log("1) doTurn 成功路径（非流式）");
  {
    const { sandbox, clock } = boot();
    await arrange(sandbox, { stream: false });
    sandbox.fetch = async () => jsonResponse({ choices: [{ message: { content: FULL } }] });
    await vm.runInContext("doTurn('四处张望')", sandbox);
    await clock.flush();
    assertTurnSucceeded(snapOf(sandbox), "非流式");
  }

  /* ── 2) 流式成功路径 ── */
  console.log("2) doTurn 成功路径（流式 SSE）");
  {
    const { sandbox, clock } = boot();
    await arrange(sandbox, { stream: true });
    sandbox.fetch = async () => sseResponse(sseTextOf(FULL, 5));
    await vm.runInContext("doTurn('四处张望')", sandbox);
    await clock.flush();
    assertTurnSucceeded(snapOf(sandbox), "流式");
  }

  /* ── 3) 失败路径：接口 401 ── */
  console.log("3) doTurn 失败路径（HTTP 401）");
  {
    const { sandbox, clock, document } = boot();
    await arrange(sandbox, { stream: false });
    sandbox.fetch = async () => jsonResponse({ error: { message: "Invalid API key" } }, 401);
    await vm.runInContext("doTurn('四处张望')", sandbox);
    await clock.flush();
    const snap = snapOf(sandbox);
    ok(snap.turn === 0, `失败回合已回滚（turn 仍为 0，实际 ${snap.turn}）`);
    const note = snap.story.find(t => t.role === "note" && t.text.includes("没能写出来"));
    ok(!!note, "失败 note 留在剧情流里（不再是闪一下就没的 toast）");
    ok(!!note && !note.text.includes("is not defined"), "失败原因不是「函数未定义」——是接口侧的 401 被翻成了人话");
    ok(snap.sending === false, "失败后 sending 已复位（界面不再假死）");
    const inp = document._registry.get("#story-input");
    ok(!!inp && inp.value === "四处张望", "玩家输入已回填输入框");
  }

  /* ── 4) CSS：v60 九宫格口径钉死 ── */
  console.log("4) CSS 剧情框九宫格（源码断言 + 安全区算术）");
  {
    const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
    const v10 = css.indexOf("01_dialogue_panel.png\") center/100% 100%");
    const v60 = css.indexOf("border-image:url(\"../assets/ui/01_dialogue_panel.png\") 20% 13% 50% 13% fill");
    ok(v10 > -1 && v60 > v10, "v60 的 .turn 九宫格规则位于 v10 整幅拉伸规则之后（覆盖顺序成立）");
    ok(css.includes("border-image:url(\"../assets/ui/06_story_notice_panel.png\") 17% 11% 45% 11% fill"), "注记框 06 同步九宫格化（切片 17% 11% 45% 11%）");
    ok(/\.story-feed \.turn\.guide-card\{border-image:none/.test(css), "引导卡明示 border-image:none（不套框图）");
    ok(css.includes(".story-feed .turn p{overflow-wrap:anywhere}"), "正文段落 overflow-wrap:anywhere（长串不横向顶出框）");
    /* 安全区算术（卡宽 330px 为例，证明与卡高无关地恒成立）：
       01 内金线：上 y≈9.5%、下 y≈72%、左 x≈8.5%、右 x≈91.5%（PIL 实测）；
       切片 20/13/50/13、边框 38/44/91/44、内边距 4/10/6/10 */
    const topLine = 38 * (9.5 / 20), textTop = 38 + 4;
    const botLineFromBottom = 91 - 91 * ((72 - 50) / 50), textBottomFromBottom = 91 + 6;
    const leftLine = 44 * (8.5 / 13), textLeft = 44 + 10;
    const rightLineFromRight = 44 - 44 * ((91.5 - 87) / 13), textRightFromRight = 44 + 10;
    ok(textTop > topLine && textBottomFromBottom > botLineFromBottom && textLeft > leftLine && textRightFromRight > rightLineFromRight,
      `文字区四边恒在金线之内（上 ${textTop}>${topLine.toFixed(0)}、下 ${textBottomFromBottom}>${botLineFromBottom.toFixed(0)}、左 ${textLeft}>${leftLine.toFixed(0)}、右 ${textRightFromRight}>${rightLineFromRight.toFixed(0)}，单位 px）`);
  }

  /* ── 5) 游离异步异常清点 ── */
  console.log("5) 游离异步异常");
  await new Promise(r => setTimeout(r, 30));
  ok(!strayErrors.some(e => e.includes("is not defined")), `无游离 ReferenceError（收集到 ${strayErrors.length} 条游离异常，均非未定义引用）`);

  console.log(`\n冒烟测试：${pass} 过 / ${fail} 败`);
  process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error("冒烟测试自身崩溃：", e); process.exitCode = 1; });
