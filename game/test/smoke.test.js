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
      scrollTo() {},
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

  /* ── 5) CSS：v61 引导牌匾归位 + 选项文字比例内缩 ── */
  console.log("5) CSS 引导牌匾与选项安全区（源码断言 + 比例算术）");
  {
    const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
    /* 引导卡：上内边距 24px 的 v61 规则须位于旧 14px 规则之后（覆盖顺序成立） */
    const gOld = css.indexOf(".story-feed .turn.guide-card{background:linear-gradient");
    const gNew = css.indexOf(".story-feed .turn.guide-card{padding:24px 18px 14px}");
    ok(gOld > -1 && gNew > gOld, "v61 引导卡内边距（上 24px）位于旧规则之后（覆盖顺序成立）");
    ok(css.includes(".guide-banner{margin:0 0 12px}"), "引导横幅下距 12px（流苏与正文留空气）");
    /* 选项按钮：03 皮文字带实测——左饰伸至图宽 21.4%、右饰自 87.0% 起；
       内缩左 23.5% / 右 15% 须在任意按钮宽下都留 ≥1.5% 呼吸，且文字中心 ≈ 纸面中心 */
    ok(css.includes(".choice-bar{align-self:center;width:min(100%,468px)}"), "选项条封顶居中（468px = 按钮上限 440 + 条内边距 28，% 内边距得以对齐按钮自身宽）");
    const cOld = css.indexOf("padding:12px 30px 12px 54px");
    const cNew = css.indexOf(".choice-btn{padding:12px 15% 12px 23.5%}");
    ok(cOld > -1 && cNew > cOld, "v61 选项比例内缩位于 v10 固定 px 内边距之后（覆盖顺序成立）");
    for (const W of [332, 360, 440]) {
      const padL = 0.235 * W, padR = 0.15 * W;
      ok(padL >= 0.214 * W + 4 && padR >= 0.13 * W + 4,
        `按钮宽 ${W}px：左内缩 ${padL.toFixed(0)}px ≥ 莲花区 ${(0.214 * W).toFixed(0)}px+4、右内缩 ${padR.toFixed(0)}px ≥ 金饰区 ${(0.13 * W).toFixed(0)}px+4`);
    }
    const textCenter = (0.235 + (1 - 0.15)) / 2, paperCenter = (0.214 + 0.87) / 2;
    ok(Math.abs(textCenter - paperCenter) < 0.01, `文字中心 ${(textCenter * 100).toFixed(1)}% ≈ 纸面中心 ${(paperCenter * 100).toFixed(1)}%（居中不偏）`);
    /* 长选项（34 字）与短选项（4 字）：332px 宽下长选项 ≤3 行且每行横向不进饰区（由上面内缩断言保证），短选项居中 */
    const contentW = 332 * (1 - 0.235 - 0.15);
    const lines = Math.ceil(34 / Math.floor(contentW / 16.6));
    ok(lines <= 3, `332px 宽下 34 字长选项约 ${lines} 行（内容宽 ${contentW.toFixed(0)}px），行数可控、不溢出`);
  }

  /* ── 6) v62 纸面无框 + 酒馆分色 + 底图切换 ── */
  console.log("6) v62 纸面无框阅读式（分色渲染 / 底图切换 / 源码断言）");
  {
    const { sandbox, clock, document } = boot();
    await arrange(sandbox, { stream: false });
    const wrap = document.querySelector("#story-bg-wrap");
    const bgEl = document.querySelector("#story-bg");

    /* 分色：renderStoryPara 直接验——引号对上色、落单引号不上色也不崩、括号段赭金 */
    const para = s => vm.runInContext(`renderStoryPara(${JSON.stringify(s)})`, sandbox);
    const q1 = para("师父说：「去吧，莫回头。」她点了点头。");
    ok(q1.includes('class="pc-q"') && q1.includes("「去吧，莫回头。」"), "分色：「」内台词拆出 .pc-q span（含引号本身）");
    ok(q1.indexOf("她点了点头") > q1.indexOf("</span>"), "分色：引号外叙述留在 span 之外（正文色）");
    const q2 = para("他低声道：“走，趁夜色未深。”");
    ok(q2.includes('class="pc-q"') && q2.includes("“走，趁夜色未深。”"), "分色：“”内台词同样拆出 .pc-q span");
    const q3 = para("他张了张口：「未说完的话断在风里");
    ok(!q3.includes("pc-q") && q3.includes("未说完的话断在风里"), "分色：落单引号配不上对——整段正文色、不上色、不崩");
    const q4 = para(LB + "000：哟，醒神了？" + RB + "那声音在识海里响起。");
    ok(q4.includes('class="pc-sys"') && q4.includes("000：哟，醒神了？"), "分色：系统000 的括号段拆出 .pc-sys span（赭金）");
    const q5 = para("寻常一段叙述，没有引号也没有括号。");
    ok(!q5.includes("pc-q") && !q5.includes("pc-sys"), "分色：无引号无括号的段落不拆 span（纯正文色）");

    /* v63 首字放大：普通段段首汉字包 .pc-drop；【段与引号段跳过、不误伤 */
    const q6 = para("清晨的雾还没有散，山门在雾里若隐若现。");
    ok(q6.includes('<span class="pc-drop">清</span>'), "v63 首字放大：普通正文段段首汉字包 .pc-drop");
    ok(!q4.includes("pc-drop"), "v63 首字放大：【开头系统段跳过、不包 .pc-drop");
    const q7 = para("「去吧，莫回头。」她点了点头。");
    ok(!q7.includes("pc-drop") && q7.includes('class="pc-q"'), "v63 首字放大：引号开头段跳过（台词照常分色、不放大标点）");

    /* 底图切换：v79 口径——storyBg=1 纸面一（图走 CSS）；storyBg=2 自选：
       没传图默认梅枝图（内联 story_bg3）、传了用 customStoryBg（内联
       dataURL），版式一律走 paper1 口径、paper2 类退役不再挂 */
    vm.runInContext("settings.storyBg = 2; settings.customStoryBg = ''; renderStory();", sandbox);
    ok(wrap.classList.contains("paper") && wrap.classList.contains("paper1") && !wrap.classList.contains("paper2"), "底图：storyBg=2 自选 → 版式走 paper1 口径（paper2 退役）");
    ok(String(bgEl.style.backgroundImage).includes("story_bg3"), "v79 底图：自选没传图 → 默认梅枝图 story_bg3（内联）");
    vm.runInContext("settings.customStoryBg = 'data:image/webp;base64,QUJD'; renderStory();", sandbox);
    ok(String(bgEl.style.backgroundImage).includes("data:image/webp;base64,QUJD"), "v79 底图：自选传了图 → 用玩家自己的图（内联 dataURL）");
    vm.runInContext("settings.customStoryBg = ''; renderStory();", sandbox);
    ok(String(bgEl.style.backgroundImage).includes("story_bg3"), "v79 底图：清掉自选图（恢复梅枝图）→ 回默认 story_bg3");
    vm.runInContext("settings.storyBg = 1; renderStory();", sandbox);
    ok(wrap.classList.contains("paper1") && !wrap.classList.contains("paper2") && !String(bgEl.style.backgroundImage), "底图：storyBg=1 → wrap 挂 paper1、内联图清空（走 CSS 纸面一）");

    /* 心魔劫例外：劫中不挂 paper 类、底图走心魔图；劫毕自动回到纸面 */
    vm.runInContext("state.xinmo = { active: true, turns: 0, targetRealm: '筑基', pendingNotes: [] }; renderStory();", sandbox);
    ok(!wrap.classList.contains("paper") && String(bgEl.style.backgroundImage).includes("xinmo"), "底图：心魔劫中不走纸面——心魔图 + 非 paper 类（v50 例外保住）");
    /* v78：劫中改深色阅读——新图 xinmo2、wrap 挂 xinmo 类且无 blurred、feed/view 打深色标 */
    ok(String(bgEl.style.backgroundImage).includes("xinmo2"), "v78 底图：劫中用新图 xinmo2.webp（XINMO_IMG 已改指）");
    ok(wrap.classList.contains("xinmo") && !wrap.classList.contains("blurred"), "v78 底图：wrap 挂 xinmo 类、无 blurred（糊化已撤、图清晰全幅）");
    ok(document.querySelector("#story-feed").classList.contains("xinmo-dark") && document.querySelector("#view-story").classList.contains("xinmo-on"), "v78 配色：劫中 feed 挂 xinmo-dark、view 挂 xinmo-on（深色模式打标）");
    /* v79：心魔劫底图自选——传了图替默认 xinmo2（深色标照常），清掉回默认 */
    vm.runInContext("settings.customXinmoBg = 'data:image/webp;base64,REVG'; renderStory();", sandbox);
    ok(String(bgEl.style.backgroundImage).includes("data:image/webp;base64,REVG") && document.querySelector("#story-feed").classList.contains("xinmo-dark"), "v79 底图：劫中自选图替默认图（深色配色照常套用）");
    vm.runInContext("settings.customXinmoBg = ''; renderStory();", sandbox);
    ok(String(bgEl.style.backgroundImage).includes("xinmo2"), "v79 底图：清掉心魔自选 → 回默认 xinmo2");
    vm.runInContext("state.xinmo.active = false; renderStory();", sandbox);
    ok(wrap.classList.contains("paper"), "底图：劫毕自动回到纸面");
    ok(!wrap.classList.contains("xinmo") && !document.querySelector("#story-feed").classList.contains("xinmo-dark") && !document.querySelector("#view-story").classList.contains("xinmo-on"), "v78 配色：劫毕深色三标全撤、回纸面原配色");

    /* 老设置缺字段：loadSettings 回落纸面一 */
    vm.runInContext("settings = loadSettings();", sandbox);
    const defBg = vm.runInContext("settings.storyBg", sandbox);
    ok(defBg === 1, `底图：老设置缺 storyBg 字段 → loadSettings 默认纸面一（实际 ${defBg}）`);

    /* 选项字标：重新装配后走一回合真落账，选项每项带 .ch-no（v63 起选项渲染在剧情流内） */
    await arrange(sandbox, { stream: false });
    sandbox.fetch = async () => jsonResponse({ choices: [{ message: { content: FULL } }] });
    await vm.runInContext("doTurn('四处张望')", sandbox);
    await clock.flush();
    const feedHTML = document._registry.get("#story-feed").innerHTML;
    ok(feedHTML.includes('class="ch-no"') && feedHTML.includes("壹") && feedHTML.includes("贰"), "选项：每项前置朱砂字标（.ch-no 壹/贰）");
    /* v63：选项区块是剧情流内容的一部分，且排在最后一个回合元素之后（紧贴最新正文下方） */
    const barAt = feedHTML.indexOf('class="choice-bar in-feed"');
    const lastTurnAt = feedHTML.lastIndexOf('class="turn');
    ok(barAt > -1 && lastTurnAt > -1 && barAt > lastTurnAt, "v63：选项位于剧情流容器内、排在最新回合之后");
    ok(snapOf(sandbox).turn === 1, "v62 改造后 doTurn 成功路径不回退（turn=1）");

    /* 源码断言：无框口径、纸面图引用、分色色值、设置控件、心魔例外分支 */
    const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    ok(css.includes(".story-feed .turn:not(.guide-card){background:none"), "CSS：剧情回合无框规则在位（框图/底色退场）");
    ok(css.includes('url("../assets/story_bg.webp")') && !css.includes("story_bg2"), "CSS：纸面一图引用在位；纸面二 story_bg2 已无引用（v79 退役、文件保留）");
    ok(css.includes("#view-story .choice-btn{") && css.includes("#3B3A36") && css.includes("#33555A") && css.includes("#7A5A26") && css.includes("#22332F"), "CSS：选项无框规则 + 酒馆分色色值（正文/台词/000/题头）在位");
    ok(ui.includes("sys-story-bg") && ui.includes("纸面一") && ui.includes("自选"), "设置：「剧情底图」纸面一/自选控件在位（v79）");
    ok(ui.includes("xinmoOn") && ui.includes("XINMO_IMG"), "ui：心魔劫例外分支在位（xinmoOn → XINMO_IMG）");
  }

  /* ── 7) v63 选项并入剧情流 + 纸面阅读对齐参照图 ── */
  console.log("7) v63 选项入流 / 格线 / 分色题头 / 花带（源码断言）");
  {
    const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
    ok(!html.includes('<div id="choice-bar"'), "v63：index.html 已无流外 #choice-bar 独立区块（选项改住剧情流内）");
    ok(ui.includes('class="choice-bar in-feed"') && !ui.includes('$("#choice-bar")'), "v63：ui.js 把选项拼进剧情流末尾、不再写流外容器");
    ok(ui.includes('$$("#story-feed .choice-btn")'), "v63：选项点击绑定走流内后代选择器（v62 复合选择器匹配不到按钮的 bug 已修）");
    const solidAt = css.indexOf(".story-feed .turn:not(.guide-card):not(:last-child){border-bottom:1px solid");
    const noneAt = css.indexOf(".story-feed .turn:not(.guide-card):not(:last-child){border-bottom:none}");
    ok(solidAt > -1 && noneAt > solidAt, "v63：回合间分隔线全撤（none 后置覆盖 v62 实线，段间只靠留白）");
    ok(css.includes("#view-story .story-feed .choice-bar{") && css.includes("margin:0;border-top:none}"), "v63：流内选项区块覆盖规则在位（摘掉 v62 上边实线、与正文同幅）");
    /* 逐行格线：SVG 虚线片存在，且平铺周期与正文行高一致（1.95em） */
    ok(css.includes("data:image/svg+xml") && css.includes("background-size:10px 1.95em"), "v63：逐行淡虚线格线在位（虚线片周期 = 行高 1.95em、逐行对齐）");
    ok(css.includes(".story-feed .pc-drop{font-size:1.35em"), "v63：首字放大字号 1.35em 在位");
    /* 台词调浅蓝灰：#57707A 的 pc-q 规则须位于 v62 #33555A 之后 */
    const qOld = css.indexOf(".story-feed .pc-q{color:#33555A}");
    const qNew = css.indexOf(".story-feed .pc-q{color:#57707A}");
    ok(qOld > -1 && qNew > qOld, "v63：台词色调浅调灰（#57707A 后置覆盖 #33555A）");
    /* 花带结构：feed 视口顶部偏移与两图实测花区下沿挂钩（纸面一 23vh / 纸面二 32vh） */
    ok(!css.includes("margin-top:23vh") && !css.includes("margin-top:32vh"), "v66：花带避让 margin 全撤（css 里再无 23vh/32vh 的 margin，feed 回普通上距）");
    ok(!css.includes("--band:23vh") && !css.includes("--band:32vh"), "v66：veil 的 --band 晕染层已删（纸面渐变全撤）");
    ok(!css.includes("mask-image:linear-gradient(180deg,transparent 0,#000 3.5vh"), "v66：feed 上下渐隐 mask 已连源头一并删除（不再靠后置覆盖摘除）");
    ok(ui.includes('classList.remove("xinmo-on", "paper-on")') && ui.includes('classList.toggle("pf2"'), "v81（代 v63 打标断言）：renderStory 开头先无条件撤 xinmo-on/paper-on 再按 inXinmo 加回，pf2 标照旧（守护意图不变：纸面/心魔两套标分得清）");
    ok(html.includes("?v=86") && !html.includes("?v=80"), "v86：index.html 引用统一 ?v=86");
  }

  /* ── 8) v65 真机热修：纸面不糊 / 拖得动 / 墨色接管 ── */
  console.log("8) v65 真机热修 + v66 减法（纸面不糊 / 无 mask 无罩条 / 纸面墨色）");
  {
    const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
    /* ① 纸面绝不 blurred：旧规则加 :not(.paper) 作用域 + 纸面变换 ID 级 !important 归零 */
    ok(css.includes(".story-bg-wrap.blurred:not(.paper) .story-bg"), "v65：旧 blurred 滤镜规则已加 :not(.paper)——纸面在场时选择器根本不匹配");
    ok(css.includes(".story-bg-wrap.blurred:not(.paper) .story-veil"), "v65：旧 blurred 纸雾规则同样加 :not(.paper) 作用域");
    ok(css.includes("#story-bg-wrap.paper .story-bg{") && css.includes("filter:none !important") && css.includes("transform:none !important"), "v65：纸面底图 filter/transform 以 ID 级作用域 + !important 归零（不靠文件先后碰运气）");
    ok((ui.match(/classList\.toggle\("blurred"/g) || []).length === 0, "v65→v78：ui.js 全文已无 toggle blurred（v65 时只许心魔分支一处；v78 糊化整套退役、纸面与劫境都不打）");
    const rmB = ui.indexOf('classList.remove("blurred", "xinmo")'), addP = ui.indexOf('classList.add("paper")');
    ok(rmB > -1 && addP > rmB, "v65→v78：纸面分支先 remove blurred/xinmo 再 add paper（顺序在源码里钉死）");
    /* ② 拖得动：v65 当时靠后置覆盖摘 feed mask、渐隐改罩条；v66 已连源头带覆盖整套删除 */
    ok(!css.includes("mask-image:linear-gradient(180deg,transparent 0,#000 3.5vh"), "v66：feed 渐隐 mask 源头已删（v65 的后置摘除规则随之退役）");
    ok(!css.includes("-webkit-mask-image:none"), "v66：mask 摘除型覆盖规则也已撤净（无源头可摘）");
    ok(html.includes('id="story-feed-wrap"') && !html.includes("story-fade-top") && !html.includes("story-fade-bottom"), "v66：feed 包裹层保留、上下渐隐罩条元素已从 index.html 删除");
    ok(!css.includes(".story-fade{"), "v66：.story-fade 罩条样式已删（渐变罩层全撤）");
    ok(css.includes(".story-bg,.story-veil{pointer-events:none}"), "v65：背景层子层（bg/veil）一律 pointer-events:none、不拦截触摸");
    ok(!css.includes("#view-story.paper-on .story-feed-wrap{margin-top"), "v66：包裹层花带 margin 已撤（feed 回普通上距）");
    ok(ui.includes('feedWrapEl.classList.toggle("pf2w"'), "v65：renderStory 给包裹层同步打 pf2w 标");
    /* v66 减法：渐变/罩层/边框全撤、全显示；玩家点名保留项不误伤 */
    ok(css.includes(".story-bg-wrap.paper .story-veil{opacity:0;background:none}"), "v66：纸面模式 veil 直接不显形（无渐变背景）");
    ok(css.includes(".story-feed{padding:16px 24px 30px}") && !css.includes("padding:27vh"), "v66：feed 回常规 padding（27vh 花带顶距已撤）");
    ok(css.includes("#view-story .story-head{background:none"), "v66：顶栏渐变底已撤（background:none，无边框无底板）");
    ok(!css.includes("#view-story.paper-on .story-head{position:absolute"), "v66：顶栏不再浮字（回文档流，文字从顶栏下方开始排）");
    ok(css.includes("background-size:10px 1.95em"), "v66：逐行虚线格线保留未误伤（玩家点名要的）");
    /* ③ 纸面墨色接管：注记/玩家行钉回 v62 定版灰墨，题头黛青墨 */
    ok(css.includes("#view-story.paper-on .story-feed .turn p.sys-line{color:#6B6A63;text-shadow:none}"), "v65：纸面模式注记行强制灰墨 #6B6A63 并摘浅色光晕（paper-on 高作用域）");
    ok(css.includes("#view-story.paper-on .story-feed .turn p.player-line{color:#6B6A63;text-shadow:none"), "v65：纸面模式玩家行动行同样灰墨接管");
    ok(css.includes("#view-story.paper-on .story-feed .turn p.gift-line{color:#8A6D2F;text-shadow:none"), "v65：纸面模式赠礼行钉回定版赭金墨 #8A6D2F");
    ok(css.includes("#view-story.paper-on .story-loc{color:#22332F}"), "v65：纸面模式题头地点名黛青墨 #22332F（浮字可读性复核）");
    /* DOM 级：纸面模式渲染后 wrap 无 blurred、包裹层 pf2w 随底图切换、心魔中全摘 */
    const { sandbox, document } = boot();
    await arrange(sandbox, { stream: false });
    const wrap = document.querySelector("#story-bg-wrap");
    const feedWrap = document.querySelector("#story-feed-wrap");
    vm.runInContext("settings.storyBg = 2; renderStory();", sandbox);
    ok(wrap.classList.contains("paper") && !wrap.classList.contains("blurred"), "v65：纸面模式渲染后 wrap 有 paper、无 blurred（有正文在场也不打）");
    ok(!feedWrap.classList.contains("pf2w"), "v65→v79：自选（原纸面二位）包裹层不再挂 pf2w（花带标随纸面二退役、自选走纸面一口径）");
    vm.runInContext("settings.storyBg = 1; renderStory();", sandbox);
    ok(!feedWrap.classList.contains("pf2w"), "v65：切回纸面一包裹层摘 pf2w");
    vm.runInContext("state.xinmo = { active: true, turns: 0, targetRealm: '筑基', pendingNotes: [] }; renderStory();", sandbox);
    ok(!feedWrap.classList.contains("pf2w") && !wrap.classList.contains("paper"), "v65：心魔劫中包裹层摘 pf2w、wrap 摘 paper（老口径不受纸面规则染指）");
    vm.runInContext("state.xinmo.active = false; renderStory();", sandbox);
    ok(wrap.classList.contains("paper") && !wrap.classList.contains("blurred"), "v65：劫毕回纸面且仍无 blurred");
  }

  /* ── 9) v67 收藏星/重演钮回合末行内化 + 正文字重 700 ── */
  console.log("9) v67 星/重演钮入行内末行（不挡字）/ 正文 700 字重 + 字色回退");
  {
    const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
    /* 星/重演钮：模板里住回合末尾的 .turn-acts 行内行，不再是回合开头的浮钮 */
    ok(ui.includes('class="turn-acts"'), "v67：ui.js 回合模板含行内控件行 .turn-acts");
    ok(ui.indexOf('class="turn-acts"') > ui.indexOf('.map(renderStoryPara).join("")'), "v67：.turn-acts 排在正文段落 join 之后（回合末尾、不压字）");
    ok(!ui.includes('canReroll ? " has-reroll"'), "v67：模板不再给回合加 has-reroll 让位类（浮钮退役）");
    /* CSS：两钮 static 行内排布；星摘金圈底、只留 18px 描边星，已收藏填实 */
    ok(css.includes(".story-feed .turn-acts{") && css.includes("justify-content:flex-end"), "v67：.turn-acts 是右对齐的行内 flex 行（占自己的一行）");
    ok(css.includes(".story-feed .fav-btn{position:static"), "v67：收藏星改 static——不再是回合内的绝对定位浮钮");
    ok(css.includes(".story-feed .reroll-btn{position:static"), "v67：重演钮同样改 static、行内小字呈现");
    ok(css.includes(".story-feed .fav-btn .ic{width:18px;height:18px}"), "v67：星形约 18px（摘金圈底、只留描边星形）");
    ok(css.includes(".story-feed .fav-btn.on .ic{fill:currentColor}"), "v67：已收藏时星形填实（.on .ic fill:currentColor）");
    ok(css.includes(".story-feed .turn.has-reroll{padding-top:0}"), "v67：has-reroll 顶部让位 padding 退役（行内行不需要让位）");
    /* 正文字重：霞鹜文楷 fontsource 包无 600（600.css 实测 404、包内字重仅 300/500/700）→ 走 700 + 字色回退一档 */
    ok(html.includes("@fontsource/lxgw-wenkai@5.2.5/700.css"), "v67：index.html 补引霞鹜文楷 700 字重 CSS（包内无 600，走 700 路线）");
    ok(css.includes("font-weight:700;color:#45423C"), "v67：剧情正文字重钉 700、字色由 #3B3A36 回退一档到 #45423C（平衡粗黑感）");
    ok(css.includes(".story-feed .turn:not(.guide-card) > p:not(.player-line)"), "v67：字重/字色作用域只挂剧情正文段（玩家行/注记/赠礼/契约/等待行不跟粗）");
    /* DOM 级：渲染后星住在回合末尾的 .turn-acts 里、回合开头不再是浮钮 */
    const { sandbox, document } = boot();
    await arrange(sandbox, { stream: false });
    vm.runInContext("renderStory();", sandbox);
    const feedHTML = document._registry.get("#story-feed").innerHTML;
    const actsAt = feedHTML.indexOf('class="turn-acts"');
    const favAt = feedHTML.indexOf("fav-btn");
    ok(actsAt > -1 && favAt > actsAt, "v67：渲染后收藏星位于 .turn-acts 行内（回合末尾），不是浮在回合开头");
    ok(!feedHTML.includes('<div class="turn"><button class="fav-btn'), "v67：回合开头不再是浮钮星（旧浮钮结构消失）");
  }

  /* ── 10) v68 结算补票：无票触发 / 补回落账 / 补不出维持原口径 / 有票不触发 ── */
  console.log("10) v68 结算补票（主无票+副给票→落账+选项+日志补开 / 副也无票→原口径 / 主有票→零补票 / 流式同路）");
  {
    const TICKET = LB + "结算" + RB + "\n修为+30\n灵石+50\n" + LB + "/结算" + RB + "\n"
      + LB + "选项" + RB + "\n上前见礼\n绕道而行\n" + LB + "/选项" + RB;
    const REISSUE_MARK = "补开结算单";   /* 与 engine.buildReissueMessages 的系统提示同字（桩据此认补票调用） */
    /* 在 arrange 的单主配置之上再挂一个副配置（独立域名），补票走它、与主调用分得清 */
    const arrangeSub = sandbox => vm.runInContext(`
      settings.apiProfiles.push({ id: "s", name: "副", base: "https://sub.example.com/v1", key: "sk-sub", model: "sub-model" });
      settings.subApiId = "s";
    `, sandbox);
    /* 路由桩：带补票标记的请求 → 票面响应；其余副域名请求（杂活）→ 无害空转；主域名 → 主响应 */
    const routedFetch = (counts, mainResponder, ticketContent) => async (url, opts) => {
      const body = (opts && opts.body) || "";
      if (body.includes(REISSUE_MARK)) { counts.reissue++; return jsonResponse({ choices: [{ message: { content: ticketContent } }] }); }
      if (String(url).includes("sub.example")) { counts.subOther++; return jsonResponse({ choices: [{ message: { content: "{}" } }] }); }
      counts.main++;
      return mainResponder();
    };
    const logOf = sandbox => JSON.parse(vm.runInContext("JSON.stringify(state.settleLog)", sandbox));

    /* 10a) 非流式：主只给正文、副补票 → 落账成功、选项出现、日志只剩一条 ✓ 且标补开 */
    {
      const { sandbox, clock } = boot();
      await arrange(sandbox, { stream: false }); arrangeSub(sandbox);
      const counts = { main: 0, reissue: 0, subOther: 0 };
      sandbox.fetch = routedFetch(counts, () => jsonResponse({ choices: [{ message: { content: PROSE } }] }), TICKET);
      await vm.runInContext("doTurn('四处张望')", sandbox);
      await clock.flush();
      const snap = snapOf(sandbox);
      ok(counts.reissue === 1, `补票：主无票时恰好补一次（实际 ${counts.reissue} 次）`);
      ok(snap.turn === 1 && snap.stone === 150, `补票：补回的票照常落账（turn=1、灵石 100+50=150，实际 turn=${snap.turn}、灵石 ${snap.stone}）`);
      ok(snap.choices.length === 2, `补票：选项由补票生成（2 条，实际 ${snap.choices.length}）`);
      const t1 = logOf(sandbox).filter(l => l.turn === 1);
      ok(t1.length === 1 && t1[0].ok === true && t1[0].reissued === true, "补票：结算日志该回合只剩一条 ✓ 且带补开标记（第一遍的 ✗ 已撤下）");
      ok(!snap.story.some(t => t.role === "note" && t.text.includes("未完整落账")), "补票：剧情流里没有「未完整落账」的注记");
      const lastStory = [...snap.story].reverse().find(t => t.role === "story");
      ok(!!lastStory && lastStory.text.includes("青云山门前"), "补票：正文仍是主笔的正文（补票没动正文）");
    }

    /* 10b) 非流式：副也给不出票 → 维持原口径（跳过结算、正文保留、日志记 ✗、只补一次不连环） */
    {
      const { sandbox, clock } = boot();
      await arrange(sandbox, { stream: false }); arrangeSub(sandbox);
      const counts = { main: 0, reissue: 0, subOther: 0 };
      sandbox.fetch = routedFetch(counts, () => jsonResponse({ choices: [{ message: { content: PROSE } }] }), "补录员想了想，实在补不出来。");
      await vm.runInContext("doTurn('四处张望')", sandbox);
      await clock.flush();
      const snap = snapOf(sandbox);
      ok(counts.reissue === 1, `补票：补不出也只试一次、绝不连环补（实际 ${counts.reissue} 次）`);
      ok(snap.turn === 1 && snap.stone === 100 && snap.choices.length === 0, `补票：维持原口径——正文保留、回合照常推进、结算跳过（灵石仍 100、无选项）`);
      const t1 = logOf(sandbox).filter(l => l.turn === 1);
      ok(t1.length === 1 && t1[0].ok === false && !t1[0].reissued, "补票：日志仍记一条 ✗、无补开标记");
      ok(snap.story.some(t => t.role === "note" && t.text.includes("未完整落账")), "补票：剧情流保留原「未完整落账」注记");
    }

    /* 10c) 主响应自带票 → 绝不触发补票（副调用次数为 0） */
    {
      const { sandbox, clock } = boot();
      await arrange(sandbox, { stream: false }); arrangeSub(sandbox);
      const counts = { main: 0, reissue: 0, subOther: 0 };
      sandbox.fetch = routedFetch(counts, () => jsonResponse({ choices: [{ message: { content: FULL } }] }), TICKET);
      await vm.runInContext("doTurn('四处张望')", sandbox);
      await clock.flush();
      ok(counts.reissue === 0, `补票：主响应有票时零补票调用（实际 ${counts.reissue} 次）`);
      assertTurnSucceeded(snapOf(sandbox), "有票不补");
    }

    /* 10d) 流式：主只流正文、副补票 → 同样落账（流式/非流式共用补票路） */
    {
      const { sandbox, clock } = boot();
      await arrange(sandbox, { stream: true }); arrangeSub(sandbox);
      const counts = { main: 0, reissue: 0, subOther: 0 };
      sandbox.fetch = routedFetch(counts, () => sseResponse(sseTextOf(PROSE, 5)), TICKET);
      await vm.runInContext("doTurn('四处张望')", sandbox);
      await clock.flush();
      const snap = snapOf(sandbox);
      ok(counts.reissue === 1, `补票（流式）：主无票时恰好补一次（实际 ${counts.reissue} 次）`);
      ok(snap.turn === 1 && snap.stone === 150 && snap.choices.length === 2, `补票（流式）：落账与选项与非流式一致（turn=${snap.turn}、灵石 ${snap.stone}、选项 ${snap.choices.length}）`);
      const t1 = logOf(sandbox).filter(l => l.turn === 1);
      ok(t1.length === 1 && t1[0].ok === true && t1[0].reissued === true, "补票（流式）：日志同样只剩一条 ✓ 补开");
    }
  }

  /* ── 12) v69 弟子等阶：定等 / 迁移 / 月例 / 晋升 / 师尊线豁免 ── */
  console.log("12) v69 弟子等阶（七品定等 / 老档补等 / 跨月月例 / 晋升两路 / 师尊线不受影响 / 快照与面板）");
  {
    const { sandbox } = boot();
    await arrange(sandbox, { stream: false });
    const ev = s => vm.runInContext(s, sandbox);
    ev("Math.random = () => 0.99");   /* 钉死随机：advanceTime 的奇遇掷点（≤8%）不许干扰月例数额断言 */
    const ATTRS = `{ "容貌":50,"体态":50,"灵力":0,"资质":50,"柔韧":50,"敏感":50,"承欢":50,"媚骨":50,"道心":50,"声望":0 }`;
    const mkCard = (grade, route) => `{ name:"测等弟子", route:"${route || "disciple"}", sect:"青云宗", sex:"女", rootGrade:"${grade}", rootAttr:["金"], physique:"凡体", attrs:${ATTRS} }`;

    /* 定等映射：七种灵根逐一走 newGameState 真建角路径验 */
    const expectRank = { "混沌灵根":"亲传","天灵根":"亲传","单灵根":"内门","双灵根":"内门","三灵根":"外门","四灵根":"外门","五灵根":"外门" };
    for(const [g, r] of Object.entries(expectRank)){
      const got = ev(`newGameState(${mkCard(g)}).card.rank`);
      ok(got === r, `定等：${g} → ${r}（实际 ${got}）`);
    }
    ok(ev(`newGameState(${mkCard("天灵根", "master")}).card.rank`) === undefined, "定等：师尊线不设 rank（留空）");

    /* 迁移：弟子线老档删掉 rank 后 ensureState 按灵根补回；师尊线不补 */
    {
      const r = ev(`(() => { const st = newGameState(${mkCard("三灵根")}); delete st.card.rank; ensureState(st); return st.card.rank; })()`);
      ok(r === "外门", `迁移：弟子线老档无 rank 按灵根补定（实际 ${r}）`);
      const r2 = ev(`(() => { const st = newGameState(${mkCard("天灵根", "master")}); ensureState(st); return st.card.rank; })()`);
      ok(r2 === undefined, "迁移：师尊线不补 rank");
      const keep = ev(`(() => { const st = newGameState(${mkCard("五灵根")}); st.card.rank = "内门"; ensureState(st); return st.card.rank; })()`);
      ok(keep === "内门", "迁移：已有合法 rank 的档不被补定覆盖（晋升成果保得住）");
    }

    /* 月例：跨月按等发、同月不重发、再跨月再发；师尊线无月例 */
    const stipendSeq = (grade, route) => ev(`(() => {
      const st = newGameState(${mkCard(grade, route)});
      st.stone = 0; st.time = { year:1, month:1, day:25 }; st.lastStipend = 0;
      const seq = [];
      advanceTime(st, 10); seq.push(st.stone);
      advanceTime(st, 5);  seq.push(st.stone);
      advanceTime(st, 30); seq.push(st.stone);
      return seq.join(",");
    })()`);
    const sInner = stipendSeq("双灵根");
    ok(sInner === "100,100,200", `月例：内门跨月 +100、同月不重发、再跨月再 +100（实际 ${sInner}）`);
    const sOuter = stipendSeq("五灵根");
    ok(sOuter === "30,30,60", `月例：外门每月 30（实际 ${sOuter}）`);
    const sPersonal = stipendSeq("天灵根");
    ok(sPersonal === "300,300,600", `月例：亲传每月 300（实际 ${sPersonal}）`);
    const sMaster = stipendSeq("天灵根", "master");
    ok(sMaster === "0,0,0", `月例：师尊线不发月例（灵石清零后跨月纹丝不动，实际 ${sMaster}）`);
    const stipNote = ev(`(() => { const st = newGameState(${mkCard("双灵根")}); st.time = { year:1, month:1, day:25 }; st.lastStipend = 0; return advanceTime(st, 10).join(""); })()`);
    ok(stipNote.includes("月例") && stipNote.includes("+100"), "月例：跨月注记含「月例」与数额（随 advanceTime 注记入流）");

    /* 晋升一：外门 → 内门（声望路径 + 境界路径 + 不达标不晋 + 只晋一次） */
    {
      const r = ev(`(() => {
        const st = newGameState(${mkCard("五灵根")});
        st.card.attrs["声望"] = 30;
        const applied = [], notes = [];
        checkRankPromotions(st, applied, notes);
        const once = st.card.rank;
        checkRankPromotions(st, applied, notes);
        return { once, after: st.card.rank, applied: applied.length, note: notes.join("") };
      })()`);
      ok(r.once === "内门" && r.after === "内门" && r.applied === 1, `晋升：声望 30 外门晋内门、且只晋一次（applied ${r.applied} 条）`);
      ok(r.note.includes("内门弟子"), "晋升：feed 注记写明晋为内门弟子");
      const byRealm = ev(`(() => { const st = newGameState(${mkCard("五灵根")}); st.stageIdx = 2; checkRankPromotions(st, [], []); return st.card.rank; })()`);
      ok(byRealm === "内门", "晋升：境界达炼气后期（声望 0）同样晋内门（先到为准）");
      const notYet = ev(`(() => { const st = newGameState(${mkCard("五灵根")}); st.card.attrs["声望"] = 29; st.stageIdx = 1; checkRankPromotions(st, [], []); return st.card.rank; })()`);
      ok(notYet === "外门", "晋升：声望 29 + 炼气中期——两条都差一线，不晋");
    }

    /* 晋升二：内门 → 亲传（拜师：长老好感 + 境界双门槛 / 好感差一线不晋 / 无长老时兜底） */
    {
      const mkNpc = (name, identity, affection) => `{ id:"n1", name:"${name}", identity:"${identity}", affection:${affection}, sect:"青云宗" }`;
      const r = ev(`(() => {
        const st = newGameState(${mkCard("双灵根")});
        st.realmIdx = 1; st.stageIdx = 0;
        st.npcs = { n1: ${mkNpc("云长老", "青云宗长老", 90)} };
        const notes = [];
        checkRankPromotions(st, [], notes);
        return { rank: st.card.rank, note: notes.join("") };
      })()`);
      ok(r.rank === "亲传" && r.note.includes("云长老"), `晋升：筑基初期 + 长老好感 90 → 拜师晋亲传（注记点名师承，实际 ${r.rank}）`);
      const lowAff = ev(`(() => { const st = newGameState(${mkCard("双灵根")}); st.realmIdx = 1; st.npcs = { n1: ${mkNpc("云长老", "青云宗长老", 79)} }; checkRankPromotions(st, [], []); return st.card.rank; })()`);
      ok(lowAff === "内门", "晋升：长老好感 79（差一线）不晋亲传");
      const lowRealm = ev(`(() => { const st = newGameState(${mkCard("双灵根")}); st.realmIdx = 0; st.stageIdx = 2; st.npcs = { n1: ${mkNpc("云长老", "青云宗长老", 90)} }; checkRankPromotions(st, [], []); return st.card.rank; })()`);
      ok(lowRealm === "内门", "晋升：境界未到筑基（炼气后期）不晋亲传");
      const fallback = ev(`(() => { const st = newGameState(${mkCard("双灵根")}); st.realmIdx = 1; st.npcs = { n1: ${mkNpc("苏师姐", "同门师姐", 85)} }; checkRankPromotions(st, [], []); return st.card.rank; })()`);
      ok(fallback === "亲传", "晋升：全档无长老类身份者时以好感+境界兜底（师姐好感 85 亦可晋亲传）");
      const topped = ev(`(() => { const st = newGameState(${mkCard("天灵根")}); const applied = []; checkRankPromotions(st, applied, []); return { rank: st.card.rank, applied: applied.length }; })()`);
      ok(topped.rank === "亲传" && topped.applied === 0, "晋升：亲传封顶，不再动作");
    }

    /* 师尊线：晋升机整体不介入 */
    {
      const r = ev(`(() => { const st = newGameState(${mkCard("天灵根", "master")}); st.card.attrs["声望"] = 99; const applied = []; checkRankPromotions(st, applied, []); return { rank: st.card.rank, applied: applied.length, dr: discipleRank(st) }; })()`);
      ok(r.rank === undefined && r.applied === 0 && r.dr === "", "师尊线：checkRankPromotions 不介入、discipleRank 为空");
    }

    /* 快照：弟子线有身份行 + 待遇提示、亲传带师承；师尊线无等阶行 */
    {
      const snapInner = ev(`buildStateSnapshot(newGameState(${mkCard("双灵根")}))`);
      ok(snapInner.includes("身份：青云宗 · 内门弟子"), "快照：内门弟子身份行在位（宗门 · 等阶）");
      const snapPersonal = ev(`buildStateSnapshot(newGameState(${mkCard("天灵根")}))`);
      ok(snapPersonal.includes("身份：青云宗 · 亲传弟子") && snapPersonal.includes("师承长老门下"), "快照：亲传身份行带「师承长老门下」");
      const snapMaster = ev(`buildStateSnapshot(newGameState(${mkCard("天灵根", "master")}))`);
      ok(!snapMaster.includes("青云宗 · 内门弟子") && !snapMaster.includes("青云宗 · 亲传弟子") && !snapMaster.includes("青云宗 · 外门弟子"), "快照：师尊线无弟子等阶行");
    }

    /* 角色面板：身份行源码断言（宗门 + 等阶，师尊线别样） */
    {
      const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
      ok(ui.includes("discipleRank(state)") && ui.includes("· 师尊（坐镇"), "面板：角色面板身份行在位（弟子读 discipleRank、师尊线显师尊）");
      ok(ui.includes("parsed.rankNotes"), "面板：doTurn 冲刷 rankNotes 入剧情流（晋升注记有着落）");
    }
  }

  /* ── 13) v70 等阶世界观接线 + 等阶信物 ── */
  console.log("13) v70 等阶世界观（骨架/本宗词条动态拼装 / 师尊镜像 / 画风分流 / 旧相识）+ 携带栏（行头着装/晋升换装/旧牌纪念/穿戴往返）+ 性别明示");
  {
    const { sandbox } = boot();
    await arrange(sandbox, { stream: false });
    const ev = s => vm.runInContext(s, sandbox);
    const ATTRS = `{ "容貌":50,"体态":50,"灵力":0,"资质":50,"柔韧":50,"敏感":50,"承欢":50,"媚骨":50,"道心":50,"声望":0 }`;
    const mkCard = (grade, route, sect) => `{ name:"测等弟子", route:"${route || "disciple"}", sect:"${sect || "青云宗"}", sex:"女", rootGrade:"${grade}", rootAttr:["金"], physique:"凡体", attrs:${ATTRS} }`;

    /* 世界观文本逐字在位（Gemini 回稿一、二，不许改写） */
    ok(ev(`RANK_WORLD_SKELETON.includes("门内生态底色") && RANK_WORLD_SKELETON.includes("体面遣散下山")`), "v70：通用骨架全文在位（含生态底色段）");
    ok(ev(`Object.keys(SECT_RANK_LORE).length === 15 && SECT_RANK_LORE["血煞宗"].includes("死斗台") && SECT_RANK_LORE["天机阁"].includes("无字天书")`), "v70：十五宗异化词条齐全（键对齐 SECTS）");
    ok(ev(`RANK_TREAT_HINT["外门"].includes("庶务堂管事脸色") && !RANK_TREAT_HINT["外门"].includes("份例最薄")`), "v70：待遇提示已换骨架提炼句（v69 占位退役）");

    /* 快照拼装：弟子线含骨架 + 本宗词条、不含他宗词条 */
    {
      const snap = ev(`buildStateSnapshot(newGameState(${mkCard("双灵根")}))`);
      ok(snap.includes("宗门等阶") && snap.includes("门内生态底色"), "v70 快照：弟子线拼入骨架全文");
      ok(snap.includes("本宗（青云宗）") && snap.includes("玉牒墨痕"), "v70 快照：拼入本宗（青云宗）词条");
      ok(!snap.includes("死斗台") && !snap.includes("无字天书"), "v70 快照：不含他宗词条（血煞/天机不串味）");
    }
    /* 师尊线：无骨架、有镜像句、本宗词条照拼 */
    {
      const snap = ev(`buildStateSnapshot(newGameState(${mkCard("天灵根", "master")}))`);
      ok(!snap.includes("门内生态底色") && !snap.includes("仅准入藏书阁一层"), "v70 快照：师尊线不拼骨架");
      ok(snap.includes("一峰之主") && snap.includes("护短"), "v70 快照：师尊线拼镜像提示一句");
      ok(snap.includes("本宗（青云宗）"), "v70 快照：师尊线本宗词条照拼");
    }

    /* 节拍画风分流两路（入门链进行中才有 beatLine；新档 stage=bind 无当前拍，
       故直接验分流文案的源码口径 + 以 currentBeat 桩验两路其一：
       这里走源码断言 + 落点映射断言，分流句与等阶落点一一对应） */
    {
      const eng = fs.readFileSync(__dirname + "/../js/engine.js", "utf8");
      ok(eng.includes("熬外门、抱团取暖") && eng.includes("灵光惊座、长老争抢"), "v70：节拍画风分流两句在位（engine 源码）");
      ok(eng.includes(`rank === "外门"`), "v70：画风分流以外门为界（外门一路、高阶一路）");
    }

    /* 同批旧相识：建角自动生成（同宗、低一等、好感 55、identity 与 persona 种子） */
    {
      const r = ev(`(() => { const st = newGameState(${mkCard("天灵根")}); const b = st.npcs[st.batchmateId]; return b ? { name: b.name, sect: b.sect, rank: b.rank, aff: b.affection, idn: b.identity, per: b.persona } : null; })()`);
      ok(!!r, "v70 旧相识：亲传建角自动生成同批旧相识（batchmateId 有着落）");
      ok(r && r.sect === "青云宗" && r.rank === "内门", `v70 旧相识：同宗、低玩家一等（亲传 → 内门，实际 ${r && r.rank}）`);
      ok(r && r.aff === 55 && r.idn === "同批入门的旧相识", "v70 旧相识：好感 55、identity 标注同批旧相识");
      ok(r && r.per.includes("同批入门") && r.per.includes("知根知底"), "v70 旧相识：persona 种子带同批渊源");
      const r2 = ev(`(() => { const st = newGameState(${mkCard("五灵根")}); const b = st.npcs[st.batchmateId]; return b ? b.rank : ""; })()`);
      ok(r2 === "外门", "v70 旧相识：外门玩家 → 旧相识同为外门");
      const r3 = ev(`(() => { const st = newGameState(${mkCard("双灵根", "master")}); return { bid: st.batchmateId, n: Object.keys(st.npcs).length }; })()`);
      ok(r3.bid === "" && r3.n === 0, "v70 旧相识：师尊线不生成");
    }
    /* 防重 + 迁移补建：ensureState 连跑两次人数不变；删掉 batchmateId 的老档补建一次 */
    {
      const n = ev(`(() => { const st = newGameState(${mkCard("双灵根")}); const id1 = st.batchmateId; ensureState(st); ensureState(st); return { same: st.batchmateId === id1, count: Object.values(st.npcs).filter(x => x.identity === "同批入门的旧相识").length }; })()`);
      ok(n.same && n.count === 1, "v70 旧相识：ensureState 连跑不重建（防重）");
      const m = ev(`(() => { const st = newGameState(${mkCard("双灵根")}); st.npcs = {}; st.batchmateId = ""; st.npcSeq = 0; ensureState(st); const b = st.npcs[st.batchmateId]; return b ? b.rank : ""; })()`);
      ok(m === "外门", "v70 旧相识：老档无此人时迁移补建（内门玩家 → 外门旧相识）");
    }

    /* 携带栏：行头是派生穿戴、不进背包（先前「信物入背包」方案作废） */
    ok(ev(`newGameState(${mkCard("天灵根")}).inventory.length`) === 0, "v70 携带栏：建角背包为空——行头不注册成背包物品");
    {
      const dOuter = ev(`wornDisplay(newGameState(${mkCard("五灵根")})).map(d => d.label + "：" + d.text).join("|")`);
      ok(dOuter.includes("衣：粗麻窄袖衣") && dOuter.includes("佩：木腰牌"), `v70 行头：外门着粗麻窄袖衣、佩木腰牌（实际 ${dOuter}）`);
      const dPersonal = ev(`wornDisplay(newGameState(${mkCard("天灵根")})).map(d => d.label + "：" + d.text).join("|")`);
      ok(dPersonal.includes("衣：本峰仙袂") && dPersonal.includes("佩：玉腰牌") && dPersonal.includes("印：师尊私印"), "v70 行头：亲传着本峰仙袂、佩玉腰牌、悬师尊私印");
      const dMaster = ev(`wornDisplay(newGameState(${mkCard("天灵根", "master")})).every(d => !d.text)`);
      ok(dMaster === true, "v70 行头：师尊线无弟子行头（四位皆空）");
    }
    /* 晋升换装 + 旧牌纪念位：行头随新等自动换、旧腰牌记名留念、不进背包 */
    {
      const r = ev(`(() => { const st = newGameState(${mkCard("五灵根")}); st.card.attrs["声望"] = 30; checkRankPromotions(st, [], []); const disp = wornDisplay(st).map(d => d.text).join(","); return { disp, keeps: (st.keepsakeBadges || []).join(","), bag: st.inventory.length }; })()`);
      ok(r.disp.includes("云纹青衫") && r.disp.includes("青玉腰牌"), "v70 换装：晋内门后行头自动换云纹青衫+青玉腰牌");
      ok(r.keeps === "木腰牌" && r.bag === 0, "v70 纪念位：旧腰牌记进 keepsakeBadges、背包仍空（不进背包）");
    }
    /* 通用穿戴：类别判定 / 穿戴卸下往返 / 同位换件 / 穿戴中够不着赠礼与消耗 */
    {
      const r = ev(`(() => {
        const st = newGameState(${mkCard("双灵根")});
        const out = {};
        out.slotDan = wearableSlotFor({ name:"聚灵丹", cat:"丹药" });
        out.slotPei = wearableSlotFor({ name:"流苏玉佩", cat:"饰品" });
        out.slotJian = wearableSlotFor({ name:"青锋剑", cat:"法器" });
        addItem(st, { name:"碧玉簪" }, "测试"); addItem(st, { name:"银铃铛" }, "测试"); addItem(st, { name:"青锋剑" }, "测试");
        const zan = st.inventory.find(i => i.name === "碧玉簪");
        out.wearOk = wearItem(st, zan.iid).ok;
        out.bagAfterWear = st.inventory.some(i => i.name === "碧玉簪");
        out.wornName = st.worn.accessory && st.worn.accessory.name;
        out.giftReach = !st.inventory.includes(zan) && removeItem(st, "碧玉簪", 1) === false;
        const ling = st.inventory.find(i => i.name === "银铃铛");
        wearItem(st, ling.iid);
        out.swappedBack = st.inventory.some(i => i.name === "碧玉簪");
        out.wornNow = st.worn.accessory && st.worn.accessory.name;
        out.unwearOk = unwearItem(st, "accessory").ok;
        out.bagAfterUnwear = st.inventory.some(i => i.name === "银铃铛");
        const jian = st.inventory.find(i => i.name === "青锋剑");
        wearItem(st, jian.iid);
        out.snap = buildStateSnapshot(st);
        return out;
      })()`);
      ok(r.slotDan === "" && r.slotPei === "pendant" && r.slotJian === "weapon", "v70 穿戴：类别判定——丹药无位、玉佩入佩位、法器入器位");
      ok(r.wearOk && r.bagAfterWear === false && r.wornName === "碧玉簪", "v70 穿戴：穿戴后物品离包入位（背包不再重复显示）");
      ok(r.giftReach === true, "v70 穿戴：穿戴中物品不在背包——赠礼按 iid 够不着、结算消耗按名也够不着（不可赠/不可耗）");
      ok(r.swappedBack === true && r.wornNow === "银铃铛", "v70 穿戴：同位换件——旧件自动回包、新件入位");
      ok(r.unwearOk && r.bagAfterUnwear === true, "v70 穿戴：卸下原样回包");
      ok(r.snap.includes("当前穿戴") && r.snap.includes("携青锋剑"), "v70 快照：穿戴一行含自选器位（携青锋剑）");
    }
    /* 快照行头 + 面板携带栏/性别行/穿戴入口源码断言 */
    {
      const snap = ev(`buildStateSnapshot(newGameState(${mkCard("五灵根")}))`);
      ok(snap.includes("当前穿戴：着粗麻窄袖衣、佩木腰牌"), "v70 快照：身份行后附当前穿戴（外门行头两件）");
      const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
      ok(ui.includes("carryBarHtml(state, c)") && ui.includes('data-act="unwear"'), "v70 面板：携带栏在位（身份行下方、四位标签 + 卸下钮）");
      ok(ui.includes("<span>性别</span>") && ui.includes("sexTextOf(c)"), "v70 面板：性别明示行在位（与身份行相邻、取 sexTextOf）");
      ok(ui.includes("data-wear=") && ui.includes("wearableSlotFor(it)"), "v70 物品卡：穿戴入口在位（类别不对不渲染）");
    }
  }

  /* ── 14) v71 主控人设格：建角保存 / 面板编辑 / 快照拼与不拼 / 3000 上限 / 老档兼容 ── */
  console.log("14) v71 主控人设（建角保存 / 面板编辑回写 / 快照非空拼·空不拼 / 3000 字原文不裁 / 老档按空）");
  {
    const { sandbox } = boot();
    await arrange(sandbox, { stream: false });
    const ev = s => vm.runInContext(s, sandbox);
    const ATTRS = `{ "容貌":50,"体态":50,"灵力":0,"资质":50,"柔韧":50,"敏感":50,"承欢":50,"媚骨":50,"道心":50,"声望":0 }`;
    const P = "性子清冷，话少，出身没落剑修世家；笑起来左边有个梨涡，恼了便垂眼不语。";
    const mkCardP = p => `{ name:"人设主角", route:"disciple", sect:"青云宗", sex:"女", rootGrade:"双灵根", rootAttr:["金"], physique:"凡体", attrs:${ATTRS}, persona:${JSON.stringify(p)} }`;

    /* 建角保存：persona 原样落 card（随存档走） */
    ok(ev(`newGameState(${mkCardP(P)}).card.persona`) === P, "v71 建角：主控人设原样存进 card.persona");

    /* 快照：非空拼一节、原文照拼；空则整节不出现 */
    {
      const snap = ev(`buildStateSnapshot(newGameState(${mkCardP(P)}))`);
      ok(snap.includes(LB + "主控人设" + RB) && snap.includes(P), "v71 快照：非空时主角档案处拼【主控人设】一节、原文照拼");
      const snapEmpty = ev(`buildStateSnapshot(newGameState(${mkCardP("")}))`);
      ok(!snapEmpty.includes("主控人设"), "v71 快照：人设为空时整节不拼、不占位");
    }

    /* 原文不裁剪：恰好 3000 字的人设整段进快照 */
    {
      const full = ev(`(() => { const p = "仙".repeat(3000); const st = newGameState({ name:"长人设", route:"disciple", sect:"青云宗", sex:"女", rootGrade:"双灵根", rootAttr:["金"], physique:"凡体", attrs:${ATTRS}, persona:p }); return buildStateSnapshot(st).includes(p); })()`);
      ok(full === true, "v71 快照：3000 字人设整段在位（注入端不裁剪，上限只在录入端把住）");
    }

    /* 3000 上限拦截：常量 + 建角页格子（大格子、maxlength、计数小字）+ 两处写回钳制 */
    ok(ev(`PERSONA_MAX`) === 3000, "v71 上限：PERSONA_MAX = 3000（data.js）");
    {
      const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
      const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
      ok(html.includes('name="persona"') && html.includes('id="create-persona"') && html.includes('maxlength="3000"') && html.includes('rows="8"'), "v71 建角页：主控人设长文本域在位（rows=8 大格子、maxlength=3000）");
      ok(html.includes('id="create-persona-count"') && html.includes("已写 0 / 3000"), "v71 建角页：计数小字在位（已写 N / 3000）");
      ok(ui.includes("persona: f.persona.value.slice(0, PERSONA_MAX)"), "v71 建角：readCardDraft 读 persona 并钳制到上限");
      ok(ui.includes('persona: ""'), "v71 快速开局：persona 留空、不拦");
      /* 面板编辑：同款长文本域 + 保存钮，分发器写回 card.persona（钳制后即存） */
      ok(ui.includes('class="sec-title">主控人设') && ui.includes('id="panel-persona"') && ui.includes('data-act="save-persona"'), "v71 面板：主控人设一节在位（长文本域 + 保存钮）");
      ok(ui.includes("state.card.persona = ta.value.slice(0, PERSONA_MAX)"), "v71 面板：保存写回 card.persona 并钳制到上限");
      ok(ui.includes('"create-persona"') && ui.includes('"panel-persona"') && ui.includes("已写 ${e.target.value.length} / ${PERSONA_MAX}"), "v71 计数：两处文本域共用委托 input 监听更新计数小字");
      /* 与外貌/触发偏好并存不合并：两小框照旧、persona 是新增的第三格 */
      ok(html.includes('name="appearance"') && html.includes('name="triggers"'), "v71 并存：外貌/触发偏好两小框照旧，未被合并");
    }

    /* 老档兼容：无 persona 字段 → ensureState 按空补齐，快照不拼、面板读空不炸 */
    {
      const compat = ev(`(() => { const st = newGameState(${mkCardP("有")}); delete st.card.persona; ensureState(st); const snap = buildStateSnapshot(st); return st.card.persona === "" && !snap.includes("主控人设"); })()`);
      ok(compat === true, "v71 老档：缺 persona 字段按空处理（ensureState 补空串、快照不拼）");
    }
  }

  /* ── 16) v72 按人设生成数值：区间同源 / 人设来源 / 提示词 / 解析钳制 / 端到端落值与失败口径 ── */
  console.log("16) v72 按人设生成数值（区间与掷骰同源 / 人设优先·小框兜底 / 回值 clamp / 桩 API 落值 / 垃圾回值原值不动 / 空人设不发调用 / 未配 API 走引导）");
  {
    const { sandbox, clock, document } = boot();
    await arrange(sandbox, { stream: false });
    const ev = s => vm.runInContext(s, sandbox);
    const TEN = ["容貌","体态","灵力","资质","柔韧","敏感","承欢","媚骨","道心","声望"];

    /* 区间与 rollAttributes 同源同表：天灵根/高敏感/纤细/低羞耻的带宽逐项复算 */
    const bands = ev('attrBandsFor({rootGrade:"天灵根",sensitivity:"高",bodyType:"纤细",shame:"低"})');
    ok(bands["资质"][0] === 66 && bands["资质"][1] === 92, `v72 区间：资质随天灵根基数 78 → 66–92（实际 ${bands["资质"]})`);
    ok(bands["敏感"][0] === 67 && bands["敏感"][1] === 93, "v72 区间：敏感随「高」基数 80 ±13 → 67–93");
    ok(bands["体态"][0] === 58 && bands["体态"][1] === 86 && bands["柔韧"][0] === 36 && bands["柔韧"][1] === 64, "v72 区间：体态/柔韧随纤细双基数（72/50）±14 → 58–86 / 36–64");
    ok(bands["媚骨"][0] === 59 && bands["媚骨"][1] === 85, "v72 区间：媚骨随羞耻感「低」基数 72 ±13 → 59–85");
    ok(bands["容貌"][0] === 8 && bands["容貌"][1] === 98 && bands["声望"][0] === 8 && bands["声望"][1] === 98, "v72 区间：无定性约束项给全域 8–98（另附随机锚点）");

    /* 人设来源：主控人设优先、外貌+触发偏好兜底、三处皆空为 null */
    ok(ev('personaSourceText({persona:"人设正文", appearance:"外貌", triggers:"偏好"}).text') === "人设正文", "v72 人设来源：主控人设优先");
    const fb = ev('personaSourceText({persona:"  ", appearance:"乌发如瀑", triggers:"喜静"})');
    ok(!!fb && fb.text.includes("乌发如瀑") && fb.text.includes("喜静") && fb.label === "外貌与触发偏好", "v72 人设来源：人设空白时以「外貌+触发偏好」兜底");
    ok(ev('personaSourceText({persona:"", appearance:"", triggers:""})') === null, "v72 人设来源：三处皆空返回 null（ui 据此不发调用）");

    /* 提示词：人设全文 + 定性项 + 逐项区间与锚点 + 只回 JSON 的硬要求 */
    const msgText = ev('(() => { const d = { persona:"性子清冷的剑修", sex:"女", bodyType:"纤细", rootGrade:"天灵根", sensitivity:"高", shame:"低", orientation:"喜欢男性" }; return buildAttrGenMessages(d, personaSourceText(d)).map(m => m.content).join(" "); })()');
    ok(msgText.includes("角色数值拟定人") && msgText.includes("性子清冷的剑修"), "v72→v85 提示词（玩家定稿）：身份与人设全文在位");
    ok(msgText.includes("天灵根") && msgText.includes("喜欢男性"), "v72 提示词：已选定性项（品级/性取向等）随信递出");
    ok(msgText.includes("只输出一个 JSON") && msgText.includes("不要任何解释文字") && msgText.includes("\"startRealm\"") && msgText.includes("不许全员中间值"), "v85 提示词定稿：严格 JSON 格式（attrs+startRealm+reason）、逐项基调口径在位（区间钳制仍在解析后由代码执行）");

    /* 解析 + 钳制：合法 JSON 原样落值、越界逐项 clamp、垃圾回 null、夹带文字能抠出对象 */
    const D = '{rootGrade:"天灵根",sensitivity:"高",bodyType:"纤细",shame:"低"}';
    const good = ev(`parseAiAttrs('{"容貌":88,"体态":70,"灵力":66,"资质":80,"柔韧":50,"敏感":80,"承欢":60,"媚骨":70,"道心":75,"声望":12}', ${D})`);
    ok(!!good && TEN.every(n => typeof good[n] === "number") && good["资质"] === 85 && good["敏感"] === 80, "v72 解析：合法 JSON 十项齐全（资质 80 被 v79 天灵根信号下限抬到 85；敏感 80 在下限 78 之上、原样）");
    const over = ev(`parseAiAttrs('{"资质":999,"容貌":3,"敏感":10,"声望":500}', ${D})`);
    ok(!!over && over["资质"] === 92 && over["容貌"] === 8 && over["敏感"] === 78 && over["声望"] === 98, "v72 解析：越界值逐项 clamp 进区间（资质 999→92、容貌 3→8、敏感 10→区间下限 67 再被 v79 高敏感下限抬到 78、声望 500→98）");
    ok(ev(`parseAiAttrs('模型回了一堆话，没有对象', ${D})`) === null, "v72 解析：无 JSON 对象回 null");
    ok(ev(`parseAiAttrs('{"资质":"abc","灵力":null}', ${D})`) === null, "v72 解析：一项合法值都没有回 null");
    const wrapped = ev(`parseAiAttrs('好的，这是定数：{"容貌":50}，请查收', ${D})`);
    ok(!!wrapped && wrapped["容貌"] === 50 && Object.keys(wrapped).length === 1, "v72 解析：前后夹带文字也能抠出对象、只取合法项");

    /* 按钮源码断言：建角页钮 + initCreate 接线 */
    {
      const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
      const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
      ok(html.includes('id="btn-ai-attrs"') && html.includes("按人设生成数值"), "v72 建角页：「按人设生成数值」钮在十维区在位");
      ok(ui.includes('$("#btn-ai-attrs").addEventListener("click", genAttrsFromPersona)'), "v72 接线：按钮绑 genAttrsFromPersona");
      ok(ui.includes("buildAttrGenMessages(draft, src)") && ui.includes('callLLM(settings, msgs, "sub"'), "v72 接线：走副 API 一次性杂活调用（role sub、无副回落主）");
    }

    /* 端到端：给建角表单桩塞好字段，点生成 → 桩 API 回合法 JSON → 十维落进 pendingAttrs 并重渲染 */
    const form = document.querySelector("#create-form");
    form.name = { value: "测角" }; form.race = { value: "人族" }; form.physique = { value: "凡体" };
    form.orientation = { value: "喜欢男性" }; form.appearance = { value: "" }; form.triggers = { value: "" };
    form.persona = { value: "性子清冷，出身没落剑修世家，天生剑骨，笑时左边有个梨涡。" };
    document.querySelector("#sel-sect").value = "青云宗";
    document.querySelector("#sel-root-grade").value = "天灵根";
    let calls = 0, lastBody = "";
    let attrReply = '{"容貌":90,"体态":60,"灵力":70,"资质":85,"柔韧":60,"敏感":60,"承欢":55,"媚骨":60,"道心":80,"声望":15}';
    sandbox.fetch = async (url, opts) => {
      calls++;
      lastBody = (opts && opts.body) || "";
      if (lastBody.includes("角色数值拟定人")) return jsonResponse({ choices: [{ message: { content: attrReply } }] });
      return jsonResponse({ choices: [{ message: { content: FULL } }] });
    };
    ev("pendingAttrs = rollAttributes(readCardDraft())");
    await vm.runInContext("genAttrsFromPersona()", sandbox);
    await clock.flush();
    ok(calls === 1, `v72 端到端：点一次恰好发一次调用（实际 ${calls} 次，不在别处自动触发）`);
    ok(lastBody.includes("性子清冷") && lastBody.includes("天灵根"), "v72 端到端：请求里带人设全文与已选定性项");
    const pa = JSON.parse(vm.runInContext("JSON.stringify(pendingAttrs)", sandbox));
    const want = JSON.parse(attrReply);
    ok(TEN.every(n => n === "声望" ? pa[n] === 55 : pa[n] === want[n]), "v72 端到端：十维按 AI 定数落进建角数值（声望 15 被 v79 名望信号「世家」下限抬到 55——正是玩家投诉的『出身名望声望只给二十几』案例；其余与桩回值逐项一致）");
    ok(document.querySelector("#attr-grid").innerHTML.includes('av">90'), "v72 端到端：数值控件已重渲染（容貌 90 落进格子）");
    const btn = document.querySelector("#btn-ai-attrs");
    ok(btn.disabled === false && btn.textContent === "按人设生成数值", "v72 端到端：生成后按钮忙碌态放开、文案复原（之后仍可逐项重随）");

    /* 垃圾回值：原有数值纹丝不动 + toast 说清 */
    attrReply = "这根骨么，贫道掐指一算，实在算不出来。";
    ev('pendingAttrs = {"容貌":44,"体态":44,"灵力":44,"资质":44,"柔韧":44,"敏感":44,"承欢":44,"媚骨":44,"道心":44,"声望":44}');
    await vm.runInContext("genAttrsFromPersona()", sandbox);
    await clock.flush();
    const pa2 = JSON.parse(vm.runInContext("JSON.stringify(pendingAttrs)", sandbox));
    ok(TEN.every(n => pa2[n] === 44), "v72 失败口径：解析不出时原有数值纹丝不动（不清空、不锁死）");
    ok(document.querySelector("#toast").textContent.includes("没推演出来"), "v72 失败口径：toast 把失败说清");

    /* 人设三处皆空：不发调用、先提示 */
    form.persona.value = "";
    const before = calls;
    await vm.runInContext("genAttrsFromPersona()", sandbox);
    await clock.flush();
    ok(calls === before, "v72 空人设：不发调用");
    ok(document.querySelector("#toast").textContent.includes("先写一点"), "v72 空人设：toast 提示先写一点人设");

    /* 未配 API：走现行缺 API 引导弹窗、不发调用 */
    form.persona.value = "性子清冷。";
    ev("settings.apiProfiles = []");
    await vm.runInContext("genAttrsFromPersona()", sandbox);
    await clock.flush();
    ok(calls === before, "v72 未配 API：不发调用");
    ok(document.querySelector("#modal-body").innerHTML.includes("尚未接入模型"), "v72 未配 API：走现行缺 API 引导弹窗（openApiMissingPrompt）");
  }

  /* ── 17) v73 宗门显示纠偏 ── */
  console.log("17) v73 宗门纠偏（世界书触发词收窄+存量迁移 / 结算地点纠偏 / ensureState 前缀纠偏 / 建角落点与顶栏 / 快照防串宗）");
  {
    const { sandbox, document } = boot();
    await arrange(sandbox, { stream: false });
    const ev = s => vm.runInContext(s, sandbox);
    const ATTRS = `{ "容貌":50,"体态":50,"灵力":50,"资质":50,"柔韧":50,"敏感":50,"承欢":50,"媚骨":50,"道心":50,"声望":10 }`;
    const mkCard = (sect, route) => `{ name:"测宗弟子", route:"${route || "disciple"}", sect:"${sect}", sex:"女", rootGrade:"双灵根", rootAttr:["金"], physique:"凡体", attrs:${ATTRS} }`;

    /* 建角落点：选哪宗，初始地点就是哪宗的山门；师尊线落自家峰头 */
    ok(ev(`newGameState(${mkCard("蜀山剑派")}).location`) === "蜀山剑派 · 山门", "v73 建角：蜀山弟子初始地点 = 蜀山剑派 · 山门");
    ok(ev(`newGameState(${mkCard("万花谷")}).location`) === "万花谷 · 山门", "v73 建角：万花谷弟子初始地点 = 万花谷 · 山门");
    ok(ev(`homeLocation(newGameState(${mkCard("蜀山剑派")})).name`) === "蜀山剑派 · 山门", "v73 家园：地图本宗山门卡名随 card.sect 生成");
    const mLoc = ev(`(() => { const c = ${mkCard("万花谷", "master")}; c.peak = "听雨峰"; return newGameState(c).location; })()`);
    ok(mLoc === "万花谷 · 听雨峰", `v73 建角：师尊线初始地点 = 本宗自家峰（实际 ${mLoc}）`);

    /* 顶栏：renderStory 把 state.location 写上 #story-loc——非青云宗建角后顶栏必须是本宗山门 */
    {
      ev(`state = newGameState(${mkCard("蜀山剑派")}); renderStory();`);
      const t = document.querySelector("#story-loc").textContent;
      ok(t === "蜀山剑派 · 山门" && !t.includes("青云宗"), `v73 顶栏：蜀山建角后顶栏地点名 = 蜀山剑派 · 山门（实际 ${t}）`);
    }

    /* ensureState 前缀纠偏：他宗山门名按 card.sect 改回；其它地点一律不动 */
    {
      const f1 = ev(`(() => { const st = newGameState(${mkCard("蜀山剑派")}); st.location = "青云宗 · 山门"; ensureState(st); return st.location; })()`);
      ok(f1 === "蜀山剑派 · 山门", `v73 纠偏：存档地点串成「青云宗 · 山门」→ 改回本宗（实际 ${f1}）`);
      const f2 = ev(`(() => { const st = newGameState(${mkCard("太虚门")}); st.location = "幽冥殿 · 山门"; ensureState(st); return st.location; })()`);
      ok(f2 === "太虚门 · 山门", "v73 纠偏：任意他宗山门名前缀都纠（不止青云宗一例）");
      const f3 = ev(`(() => { const st = newGameState(${mkCard("万花谷", "master")}); st.card.peak = "听雨峰"; st.location = "青云宗 · 听雨峰"; ensureState(st); return st.location; })()`);
      ok(f3 === "万花谷 · 听雨峰", `v73 纠偏：师尊线峰名只换宗门前缀、峰名后缀不动（实际 ${f3}）`);
      const k1 = ev(`(() => { const st = newGameState(${mkCard("蜀山剑派")}); st.location = "落霞坊市"; ensureState(st); return st.location; })()`);
      ok(k1 === "落霞坊市", "v73 纠偏：固定地点（落霞坊市）不动");
      const k2 = ev(`(() => { const st = newGameState(${mkCard("蜀山剑派")}); st.location = "青云宗别院"; ensureState(st); return st.location; })()`);
      ok(k2 === "青云宗别院", "v73 纠偏：非家园形状的他宗去处（舆图注册地点）不动");
      const k3 = ev(`(() => { const st = newGameState(${mkCard("青云宗")}); ensureState(st); return st.location; })()`);
      ok(k3 === "青云宗 · 山门", "v73 纠偏：青云宗本人停在自家山门，同名不变");
    }

    /* 结算地点纠偏：模型结算写他宗山门 → 落自家；写正经去处照落（复现玩家第 2 回合顶栏变青云宗的路径） */
    {
      const settleTo = loc => ev(`(() => { const st = newGameState(${mkCard("蜀山剑派")}); parseAndApplySettlement(st, "正文一句。" + LB + "结算" + RB + "\\n地点：" + "${loc}" + "\\n" + LB + "/结算" + RB); return st.location; })()`);
      ok(settleTo("青云宗 · 山门") === "蜀山剑派 · 山门", "v73 结算：模型写「青云宗 · 山门」→ 纠回本宗山门落账");
      ok(settleTo("幽冥殿 · 山门") === "蜀山剑派 · 山门", "v73 结算：任意他宗山门名都纠回本宗");
      ok(settleTo("落霞坊市") === "落霞坊市", "v73 结算：正经旅行（落霞坊市）照常落账");
      ok(settleTo("青云宗别院") === "青云宗别院", "v73 结算：非家园形状的他宗去处照常落账（串宗纠偏不误伤真旅行）");
    }

    /* 世界书：默认触发词收窄 + 老设置存量迁移（只收旧默认原样，玩家自改的不动） */
    {
      ok(ev(`defaultWorldBook().find(e => e.uid === "wb-qingyun").key`) === "青云宗", "v73 世界书：wb-qingyun 默认触发词只剩本名「青云宗」");
      const generic = ev(`(() => { const r = activateWorldbook(defaultWorldBook(), "回到山门，入门第一课，师兄正在扫地"); return [...r.before, ...r.after, ...r.depth].some(e => e.uid === "wb-qingyun"); })()`);
      ok(!generic, "v73 世界书：只有「山门/入门」字样的上下文不再触发青云宗档案（串宗源头已断）");
      const named = ev(`(() => { const r = activateWorldbook(defaultWorldBook(), "青云宗的使者到了山门外"); return [...r.before, ...r.after, ...r.depth].some(e => e.uid === "wb-qingyun"); })()`);
      ok(named, "v73 世界书：真正写到青云宗时照常触发");
      const mig = ev(`(() => {
        const s0 = { apiProfiles: [], worldbook: defaultWorldBook(), preset: defaultPreset() };
        s0.worldbook.find(e => e.uid === "wb-qingyun").key = "青云宗,山门,入门";
        localStorage.setItem("jlt_settings_v1", JSON.stringify(s0));
        const narrowed = loadSettings().worldbook.find(e => e.uid === "wb-qingyun").key;
        const s1 = { apiProfiles: [], worldbook: defaultWorldBook(), preset: defaultPreset() };
        s1.worldbook.find(e => e.uid === "wb-qingyun").key = "青云宗,青云别院";
        localStorage.setItem("jlt_settings_v1", JSON.stringify(s1));
        const kept = loadSettings().worldbook.find(e => e.uid === "wb-qingyun").key;
        return { narrowed, kept };
      })()`);
      ok(mig.narrowed === "青云宗", "v73 迁移：老设置里 wb-qingyun 的旧默认触发词被收窄");
      ok(mig.kept === "青云宗,青云别院", "v73 迁移：玩家自改过的触发词一字不动");
    }

    /* 快照：身份/地点/节拍三处都对齐所选宗门 + 防串宗行在位 */
    {
      const snap = ev(`(() => { const st = newGameState(${mkCard("蜀山剑派")}); st.stage = "enter"; return buildStateSnapshot(st); })()`);
      const lines = snap.split("\n");
      ok(lines.some(l => l.includes("弟子 · 蜀山剑派")), "v73 快照：身份行宗门 = card.sect（蜀山剑派）");
      ok(lines.some(l => l.startsWith("灵石：") && l.includes("地点：蜀山剑派 · 山门")), "v73 快照：地点行 = 本宗山门");
      const beatLine = lines.find(l => l.includes("当前节拍")) || "";
      ok(beatLine.includes("叩关险峰") && !beatLine.includes("青云宗"), "v73 快照：节拍提示走本宗节拍链（蜀山「叩关险峰」）、不带青云宗");
      ok(snap.includes("宗门归属：主角是蜀山剑派的人") && snap.includes("勿串成其他宗门"), "v73 快照：防串宗行在位且点名本宗");
      const snapQ = ev(`buildStateSnapshot(newGameState(${mkCard("青云宗")}))`);
      ok(snapQ.includes("宗门归属：主角是青云宗的人"), "v73 快照：青云宗玩家本人的防串宗行照常点名青云宗");
    }

    /* index.html 源码：顶栏占位不再写死青云宗、版本统一 ?v=79 */
    {
      const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
      ok(!html.includes('id="story-loc">青云宗'), "v73 源码：剧情顶栏占位文本不再写死青云宗");
      ok(!html.includes("?v=80") && (html.match(/\?v=86/g) || []).length === 7, "v86 源码：index.html 全部引用统一 ?v=86（恰 7 处）");
    }
  }

  /* ── 19) v74 上下文经济包 ── */
  console.log("19) v74 上下文经济包（拼装顺序为缓存让路 / 窗口 30 可调 / 阈值 50 可调+摘要加长 / 手动压缩）");
  {
    const { sandbox, clock } = boot();
    await arrange(sandbox, { stream: false });
    const ev = s => vm.runInContext(s, sandbox);
    const CARDJ = JSON.stringify(CARD);

    /* 默认预设顺序：marker 依次 世界书前/后→核心→长期→近期→快照，快照垫底、结算协议紧挨其前 */
    {
      const ids = ev(`defaultPreset().map(p => p.id)`);
      ok(ids[ids.length - 1] === "p-char" && ids[ids.length - 2] === "p-settle", "v74 预设：默认顺序里快照垫底、结算协议紧挨其前");
      const markers = ev(`defaultPreset().filter(p => p.type === "marker").map(p => p.marker)`);
      ok(JSON.stringify(markers) === JSON.stringify(["worldInfoBefore", "worldInfoAfter", "memoryCore", "memoryLong", "history", "charState"]),
        "v74 预设：marker 顺序 = 世界书前/后 → 核心记忆 → 长期记忆 → 近期剧情 → 状态快照");
    }

    /* loadSettings 存量迁移：旧序一次性挪正；标记落盘后玩家手动排序不再被干预 */
    {
      const r = ev(`(() => {
        const old = defaultPreset();
        const [ch] = old.splice(old.findIndex(p => p.id === "p-char"), 1);
        old.splice(2, 0, ch);   /* 伪造 v73 旧序：快照排在第 3 位 */
        localStorage.setItem("jlt_settings_v1", JSON.stringify({ apiProfiles: [], worldbook: defaultWorldBook(), preset: old }));
        const s1 = loadSettings();
        const last1 = s1.preset[s1.preset.length - 1].id;
        const flag = s1.ctxOrderV74 === true;
        const [ch2] = s1.preset.splice(s1.preset.findIndex(p => p.id === "p-char"), 1);
        s1.preset.unshift(ch2);   /* 玩家手动把快照挪到最前并落盘 */
        localStorage.setItem("jlt_settings_v1", JSON.stringify(s1));
        const s2 = loadSettings();
        return { last1, flag, first2: s2.preset[0].id };
      })()`);
      ok(r.last1 === "p-char" && r.flag, "v74 迁移：老设置旧序被一次性挪正（快照垫底 + ctxOrderV74 标记）");
      ok(r.first2 === "p-char", "v74 迁移：标记后玩家手动把快照挪到最前，loadSettings 不再干预");
    }

    /* 新设置：默认值与钳制（窗口 30 / 阈值 50；越界钳回 60 / 10） */
    {
      const d = ev(`(() => { localStorage.removeItem("jlt_settings_v1"); const s = loadSettings(); return { w: s.recentWindow, t: s.summaryThreshold }; })()`);
      ok(d.w === 30 && d.t === 50, `v74 设置：recentWindow 默认 30、summaryThreshold 默认 50（实际 ${d.w}/${d.t}）`);
      const c = ev(`(() => { localStorage.setItem("jlt_settings_v1", JSON.stringify({ apiProfiles: [], worldbook: defaultWorldBook(), preset: defaultPreset(), recentWindow: 999, summaryThreshold: 3 })); const s = loadSettings(); return { w: s.recentWindow, t: s.summaryThreshold }; })()`);
      ok(c.w === 60 && c.t === 10, `v74 设置：越界值钳回窗口上限 60 / 阈值下限 10（实际 ${c.w}/${c.t}）`);
    }

    /* 拼装顺序实测：快照在结算协议与自定义条目之后、紧贴玩家输入之前 */
    {
      const contents = ev(`(() => {
        const st = newGameState(JSON.parse(JSON.stringify(${CARDJ})));
        st.story.push({ role: "player", text: "旧话一" }, { role: "story", text: "旧事一" });
        return assembleMessages(settings, st, "本回合输入XYZ").map(m => m.content);
      })()`);
      const idx = frag => contents.findIndex(c => String(c).includes(frag));
      const iSnap = idx("主控与当前状态"), iSettle = idx("输出协议 · 结算"), iCustom = idx("（待填写）");
      const iStyle = idx("请续写这一回合"), iHist = contents.findIndex(c => c === "旧事一");
      ok(iSnap > -1 && iSettle > -1 && iSnap > iSettle, "v74 拼装：状态快照排在结算协议之后");
      ok(iCustom > -1 && iSnap > iCustom, "v74 拼装：状态快照排在自定义条目之后");
      ok(iHist > -1 && iStyle > iHist && iSettle > iStyle, "v74 拼装：近期剧情 → 输出要求 → … → 结算协议的相对次序成立");
      ok(contents[contents.length - 1] === "本回合输入XYZ" && String(contents[contents.length - 3]).includes("主控与当前状态") && String(contents[contents.length - 2]).includes("约 800 字"),
        "v74→v79 拼装：整表末三条 = 状态快照 → 字数注入行 → 玩家输入（快照仍在结算协议之后、缓存前缀不受影响，字数行垫在快照与输入之间）");
    }

    /* 原文窗口：默认 30 条入列；改设置即生效（账面与逻辑同读一处设置） */
    {
      const counts = ev(`(() => {
        const st = newGameState(JSON.parse(JSON.stringify(${CARDJ})));
        st.story = [];
        for(let i = 0; i < 40; i++) st.story.push({ role: i % 2 ? "story" : "player", text: "条目" + i });
        const n30 = assembleMessages(settings, st, "x").filter(m => String(m.content).startsWith("条目")).length;
        settings.recentWindow = 10;
        const n10 = assembleMessages(settings, st, "x").filter(m => String(m.content).startsWith("条目")).length;
        settings.recentWindow = 30;
        return { n30, n10 };
      })()`);
      ok(counts.n30 === 30 && counts.n10 === 10, `v74 窗口：默认带最近 30 条、滑杆改 10 即只带 10（实际 ${counts.n30}/${counts.n10}）`);
    }

    /* 阈值 50：49 条未摘要不触发；攒到 50 条触发一次并推进水位、提要入核心记忆 */
    {
      ev(`settings.autoSummary = true;`);
      let calls = 0;
      sandbox.fetch = async () => { calls++; return jsonResponse({ choices: [{ message: { content: "这是收束好的前情提要正文，记着旧事种种。" } }] }); };
      ev(`state = (() => { const st = newGameState(JSON.parse(JSON.stringify(${CARDJ}))); st.story = [];
        for(let i = 0; i < 79; i++) st.story.push({ role: i % 2 ? "story" : "player", text: "事" + i }); return st; })();`);
      ok(ev(`summaryPendingCount(state)`) === 49, "v74 阈值：79 条剧情、窗口 30、水位 0 → 待摘要恰 49 条");
      ev(`maybeAutoSummarize();`);
      await clock.flush();
      ok(calls === 0, "v74 阈值：49 条未攒够 50，自动摘要不触发（零调用）");
      ev(`state.story.push({ role: "story", text: "事79" });`);
      ev(`maybeAutoSummarize();`);
      await clock.flush(); await clock.flush();
      ok(calls === 1, `v74 阈值：攒到 50 条触发一次摘要调用（实际 ${calls} 次）`);
      ok(ev(`state.memory.summarizedUpTo`) === 50, "v74 阈值：摘要后水位推进到窗口边缘（50）");
      ok(ev(`state.memory.core.some(l => l.includes("前情提要"))`), "v74 阈值：前情提要已存进核心记忆");
      ok(ev(`summaryPendingCount(state)`) === 0, "v74 阈值：触发后待摘要清零");
    }

    /* 手动压缩：低于阈值也一键清零未摘要；接口失败 → 收束 0 条、水位不推进 */
    {
      ev(`state = (() => { const st = newGameState(JSON.parse(JSON.stringify(${CARDJ}))); st.story = [];
        for(let i = 0; i < 42; i++) st.story.push({ role: i % 2 ? "story" : "player", text: "事" + i }); return st; })();`);
      ok(ev(`summaryPendingCount(state)`) === 12, "v74 手动：42 条剧情、窗口 30 → 待压缩 12 条（远低于阈值 50）");
      let calls = 0;
      sandbox.fetch = async () => { calls++; return jsonResponse({ choices: [{ message: { content: "手动收束好的提要正文。" } }] }); };
      await ev(`runManualCompress()`);
      await clock.flush();
      ok(calls === 1 && ev(`summaryPendingCount(state)`) === 0, `v74 手动：立即压缩一次清零未摘要（调用 ${calls} 次）`);
      ok(ev(`state.memory.summarizedUpTo`) === 12, "v74 手动：水位推进到窗口边缘（12）");
      ev(`for(let i = 0; i < 5; i++) state.story.push({ role: "story", text: "新事" + i });`);
      sandbox.fetch = async () => { throw new Error("network down"); };
      const r = await ev(`runAutoSummary(state, { manual: true })`);
      await clock.flush();
      ok(r === 0 && ev(`state.memory.summarizedUpTo`) === 12, "v74 手动：接口失败 → 收束 0 条、水位不推进（与自动同口径）");
      ok(ev(`summaryPendingCount(state)`) === 5, "v74 手动：失败后 5 条仍挂在待压缩里，等下次再试");
    }

    /* 源码断言：窗口/阈值的新控件在位，写死的 14 与 8 已从逻辑里退场 */
    {
      const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
      const eng = fs.readFileSync(__dirname + "/../js/engine.js", "utf8");
      ok(ui.includes('id="sys-recent-window"') && ui.includes('id="sys-summary-threshold"') && ui.includes('id="sys-compress-now"'),
        "v74 源码：系统面板两根新滑杆 + 「立即压缩」钮在位");
      ok(ui.includes("sys-compress-count") && ui.includes("summaryPendingCount(state)"), "v74 源码：待收束计数显示读 summaryPendingCount（与逻辑同口径）");
      ok(!eng.includes("slice(-14)") && !ui.includes("story.length - 14") && !ui.includes("summaryPendingCount(state) < 8"),
        "v74 源码：拼装与摘要逻辑里再无写死的窗口 14 / 阈值 8");
      ok(ui.includes("300–450") && ui.includes("text.length > 600"), "v74 源码：摘要目标放宽到 300–450 字、单条截断放宽到 600");
    }
  }

  /* ── 20) v75 按人设生成数值抢修：解析加固 / 返回为空·reasoning 兜底 / 换线重试 / maxTokens 1000 ── */
  console.log("20) v75 定数抢修（围栏·配平块·末块·正则对解析 / content 空走 reasoning / 副败换主·同线降温 / 双败原因齐全 / 连点防护）");
  {
    const TEN = ["容貌","体态","灵力","资质","柔韧","敏感","承欢","媚骨","道心","声望"];
    const D = '{rootGrade:"天灵根",sensitivity:"高",bodyType:"纤细",shame:"低"}';
    const GOOD = '{"容貌":90,"体态":60,"灵力":70,"资质":85,"柔韧":60,"敏感":60,"承欢":55,"媚骨":60,"道心":80,"声望":15}';

    /* 解析器用例（纯函数层） */
    {
      const { sandbox } = boot();
      await arrange(sandbox, { stream: false });
      const ev = s => vm.runInContext(s, sandbox);
      const fenced = ev("parseAiAttrs('好的，这是定数：\\n```json\\n" + GOOD.replace(/"/g, '\\"') + "\\n```\\n请查收', " + D + ")");
      ok(!!fenced && fenced["容貌"] === 90 && fenced["资质"] === 85, "v75 解析：带 markdown 围栏的 JSON 剥栏后照常读出");
      const lastBlk = ev(`parseAiAttrs('先记个草稿 {"备注":"待定"}，想了很久很久……最终定数：{"容貌":77,"道心":66}', ${D})`);
      ok(!!lastBlk && lastBlk["容貌"] === 77 && lastBlk["道心"] === 66 && Object.keys(lastBlk).length === 2, "v75 解析：首块无合法值时改读最后一个配平块（推理长文+末尾 JSON）");
      const pairs = ev(`parseAiAttrs('掐算结果——容貌：88，体态=62，灵力：66，道心＝75', ${D})`);
      ok(!!pairs && pairs["容貌"] === 88 && pairs["体态"] === 62 && pairs["灵力"] === 66 && pairs["道心"] === 75, "v75 解析：无 JSON 时正则扫「名：数／名=数」对（全角冒号与全角等号都认）");
      const quoted = ev(`parseAiAttrs('回禀："容貌": 91, "声望": 12', ${D})`);
      ok(!!quoted && quoted["容貌"] === 91 && quoted["声望"] === 12, "v75 解析：带引号键的名值对同样扫得出");
      ok(ev(`parseAiAttrs('今日天朗气清，宜登高望远，并无别事。', ${D})`) === null, "v75 解析：彻底无关文本判失败（不硬凑）");
      ok(ev(`parseAiAttrs('{"容貌":', ${D})`) === null, "v75 解析：截断 JSON（第一项都没写完）判失败");
      const inStr = ev(`parseAiAttrs('{"容貌":70,"体态":60} 备注里有个 } 不算数', ${D})`);
      ok(!!inStr && inStr["容貌"] === 70, "v75 解析：配平扫描不被正文里的散括号带偏");
    }

    /* 流程用例：备好建角表单（与 §16 同款桩） */
    const fillForm = document => {
      const form = document.querySelector("#create-form");
      form.name = { value: "测角" }; form.race = { value: "人族" }; form.physique = { value: "凡体" };
      form.orientation = { value: "喜欢男性" }; form.appearance = { value: "" }; form.triggers = { value: "" };
      form.persona = { value: "性子清冷，出身没落剑修世家，天生剑骨。" };
      document.querySelector("#sel-sect").value = "青云宗";
      document.querySelector("#sel-root-grade").value = "天灵根";
    };
    const addSub = sandbox => vm.runInContext(`
      settings.apiProfiles.push({ id: "s", name: "副", base: "https://sub.example.com/v1", key: "sk-sub", model: "sub-model" });
      settings.subApiId = "s";
    `, sandbox);

    /* A) 副线解析失败 → 自动换主线 → 成功落值；主线请求 max_tokens = 1000 */
    {
      const { sandbox, clock, document } = boot();
      await arrange(sandbox, { stream: false }); addSub(sandbox);
      const ev = s => vm.runInContext(s, sandbox);
      fillForm(document);
      let subCalls = 0, mainCalls = 0, mainBody = "";
      sandbox.fetch = async (url, opts) => {
        if (String(url).includes("sub.example")) { subCalls++; return jsonResponse({ choices: [{ message: { content: "贫道掐指一算，算不出来。" } }] }); }
        mainCalls++; mainBody = (opts && opts.body) || "";
        return jsonResponse({ choices: [{ message: { content: GOOD } }] });
      };
      ev("pendingAttrs = rollAttributes(readCardDraft())");
      await vm.runInContext("genAttrsFromPersona()", sandbox);
      await clock.flush();
      const pa = JSON.parse(vm.runInContext("JSON.stringify(pendingAttrs)", sandbox));
      const want = JSON.parse(GOOD);
      ok(subCalls === 1 && mainCalls === 1, `v75 换线：副线先试一次、主线再试一次（副 ${subCalls} / 主 ${mainCalls}）`);
      ok(TEN.every(n => n === "声望" ? pa[n] === 55 : pa[n] === want[n]), "v75 换线：主线回值落进 pendingAttrs（声望 15 被 v79 名望信号「世家」下限抬到 55，其余逐项一致）");
      ok(JSON.parse(mainBody).max_tokens === 1000, "v75 请求：max_tokens 已提到 1000（防推理截断）");
      ok(document.querySelector("#toast").textContent.includes("已按人设生成数值"), "v75 反馈：成功 toast 明说「已按人设生成数值」");
      ok(document.querySelector("#attr-grid").classList.contains("attr-flash"), "v75 反馈：数值区挂上短暂高亮（attr-flash）");
    }

    /* B) content 为空、内容全在 reasoning_content → 同线一次成功，不换线 */
    {
      const { sandbox, clock, document } = boot();
      await arrange(sandbox, { stream: false });
      const ev = s => vm.runInContext(s, sandbox);
      fillForm(document);
      let calls = 0;
      sandbox.fetch = async () => {
        calls++;
        return jsonResponse({ choices: [{ message: { content: "", reasoning_content: "先想根骨……定数如下：" + GOOD } }] });
      };
      ev("pendingAttrs = rollAttributes(readCardDraft())");
      await vm.runInContext("genAttrsFromPersona()", sandbox);
      await clock.flush();
      const pa = JSON.parse(vm.runInContext("JSON.stringify(pendingAttrs)", sandbox));
      ok(calls === 1 && pa["容貌"] === 90 && pa["资质"] === 85, `v75 reasoning：content 为空时对 reasoning_content 再抠一遍即成功（调用 ${calls} 次）`);
      ok(document.querySelector("#toast").textContent.includes("已按人设生成数值"), "v75 reasoning：成功 toast 照常报出");
    }

    /* C) 双线都失败：副线解析失败 + 主线 401 → toast 写明两次各自原因、原值不动 */
    {
      const { sandbox, clock, document } = boot();
      await arrange(sandbox, { stream: false }); addSub(sandbox);
      const ev = s => vm.runInContext(s, sandbox);
      fillForm(document);
      sandbox.fetch = async url => {
        if (String(url).includes("sub.example")) return jsonResponse({ choices: [{ message: { content: "算不出来。" } }] });
        return jsonResponse({ error: { message: "invalid api key" } }, 401);
      };
      ev('pendingAttrs = {"容貌":44,"体态":44,"灵力":44,"资质":44,"柔韧":44,"敏感":44,"承欢":44,"媚骨":44,"道心":44,"声望":44}');
      await vm.runInContext("genAttrsFromPersona()", sandbox);
      await clock.flush();
      const toast = document.querySelector("#toast").textContent;
      ok(toast.includes("没推演出来") && toast.includes("头一次（副线）") && toast.includes("没读出数值"), "v75 双败：toast 带第一段原因（副线·没读出数值）");
      ok(toast.includes("再试（主线）") && toast.includes("密钥"), "v75 双败：toast 带第二段原因（主线·401 人话原因）");
      const pa = JSON.parse(vm.runInContext("JSON.stringify(pendingAttrs)", sandbox));
      ok(TEN.every(n => pa[n] === 44), "v75 双败：原有数值纹丝不动");
    }

    /* D) 只有一条线：头一次垃圾回值 → 同线降温 0.2 再试 → 成功；连点只算一轮 */
    {
      const { sandbox, clock, document } = boot();
      await arrange(sandbox, { stream: false });
      const ev = s => vm.runInContext(s, sandbox);
      fillForm(document);
      let calls = 0; const temps = [];
      sandbox.fetch = async (url, opts) => {
        calls++;
        temps.push(JSON.parse((opts && opts.body) || "{}").temperature);
        return jsonResponse({ choices: [{ message: { content: calls === 1 ? "算不出来。" : GOOD } }] });
      };
      ev("pendingAttrs = rollAttributes(readCardDraft())");
      const p1 = vm.runInContext("genAttrsFromPersona()", sandbox);
      const p2 = vm.runInContext("genAttrsFromPersona()", sandbox);
      await Promise.all([p1, p2]);
      await clock.flush();
      ok(calls === 2, `v75 同线重试：连点两下只跑一轮两试（实际 ${calls} 次调用）`);
      ok(temps[0] === 0.4 && temps[1] === 0.2, `v75 同线重试：第二次降温到 0.2（实际 ${temps.join("/")})`);
      const pa = JSON.parse(vm.runInContext("JSON.stringify(pendingAttrs)", sandbox));
      ok(pa["容貌"] === 90, "v75 同线重试：第二次回值成功落值");
      const btn = document.querySelector("#btn-ai-attrs");
      ok(btn.disabled === false && btn.textContent === "按人设生成数值", "v75 忙碌态：结束后按钮放开、文案复原");
    }
  }

  /* ── 21) v76 开局首幕：自动开场（触发一次/老档不触发/无 API 补发/师尊镜像/失败不落标记/正常落账） ── */
  console.log("21) v76 开局首幕（新档自动发起且只一次 / 老档不触发 / 无 API 不发、配好补发 / 师尊线立峰记 / 失败不落标记可再发 / 玩家先开口则永不补演）");
  {
    const ev0 = (sandbox, s) => vm.runInContext(s, sandbox);
    /* 全新存档装配（story 空、无开场标记），杂活开关全关，免异步杂活混进调用计数 */
    async function arrangeFresh(sandbox, card, stream) {
      await vm.runInContext("initStorage()", sandbox).catch(() => {});
      vm.runInContext(`
        settings.apiProfiles = [{ id: "m", name: "主", base: "https://api.example.com/v1", key: "sk-test", model: "test-model" }];
        settings.activeProfileId = "m"; settings.mainApiId = "m"; settings.subApiId = "";
        settings.streamStory = ${stream ? "true" : "false"};
        settings.autoSummary = false; settings.npcPersona = false; settings.worldTurn = false; settings.letters = false;
        state = newGameState(JSON.parse(JSON.stringify(${JSON.stringify(card)})));
      `, sandbox);
    }
    const DCARD = { name: "林晚舟", route: "disciple", sect: "青云宗", sex: "女", rootGrade: "双灵根", rootAttr: ["金", "水"], physique: "匀称", attrs: { "道心": 60, "资质": 55 } };
    const MCARD = { name: "沈既白", route: "master", sect: "蜀山剑派", sex: "男", rootGrade: "天灵根", rootAttr: ["金"], physique: "匀称", peak: "既白峰", attrs: { "道心": 70, "资质": 80, "声望": 70 } };

    /* A) 弟子线新档：首次进剧情自动发起一整场入门记，且只发一次 */
    {
      const { sandbox, clock } = boot();
      await arrangeFresh(sandbox, DCARD, false);
      const ev = s => ev0(sandbox, s);
      let openingCalls = 0, firstBody = "";
      sandbox.fetch = async (url, opts) => { const b = (opts && opts.body) || ""; if (b.includes("开局第一幕")) { openingCalls++; if (!firstBody) firstBody = b; } return jsonResponse({ choices: [{ message: { content: FULL } }] }); };
      ok(ev("state.openingPlayed") === false && ev("openingPending(state)") === true, "v76 触发：新档未落标记、待发判定为真");
      await ev("enterStory()");
      await clock.flush();
      const snap = snapOf(sandbox);
      ok(openingCalls === 1, `v76 触发：首次进剧情恰好发起一次开场调用（实际 ${openingCalls} 次；任务拟稿等杂活的调用不计）`);
      ok(firstBody.includes("入门记") && firstBody.includes("青云宗") && firstBody.includes("双灵根") && firstBody.includes("内门弟子"),
        "v76 指令：开场指令带入门记骨架——宗门/灵根/已落定等阶（双灵根→内门）都在信里");
      ok(firstBody.includes("推进：enter") && firstBody.includes("登阶问道") && firstBody.includes("剑符试灵"),
        "v76 指令：要求结算申报「推进：enter」，且拼入本宗节拍头三拍原文（登阶问道/剑符试灵…）");
      ok(snap.turn === 1 && snap.stone === 150 && snap.choices.length === 2, "v76 落账：开场回合走正常结算（turn 1、灵石 150、选项 2 条）");
      ok(!snap.story.some(t => t.role === "player"), "v76 呈现：开场指令不落玩家气泡（剧情流里没有 player 条目）");
      ok(ev("state.openingPlayed") === true && ev("openingPending(state)") === false, "v76 标记：落账后 openingPlayed = true、待发判定转否");
      ok(ev("state.stage") === "enter", "v76 衔接：主笔没申报推进时，代码把阶段补推到 enter");
      ok(ev("state.entryBeat.chain") === "sect:青云宗" && ev("state.entryBeat.idx") === 3,
        "v76 衔接：节拍链头三拍（登门/测验/入籍）记为已演，自第 4 拍续接（idx=3）");
      await ev("enterStory()");
      await clock.flush();
      ok(openingCalls === 1, "v76 防重：第二次进剧情不再发起开场（开场调用仍是 1 次）");
    }

    /* A2) 流式路径（真机默认开流式）：开场同样完整落账 */
    {
      const { sandbox, clock } = boot();
      await arrangeFresh(sandbox, DCARD, true);
      const ev = s => ev0(sandbox, s);
      let openingCalls = 0;
      sandbox.fetch = async (url, opts) => { if (((opts && opts.body) || "").includes("开局第一幕")) openingCalls++; return sseResponse(sseTextOf(FULL, 5)); };
      await ev("enterStory()");
      await clock.flush();
      ok(openingCalls === 1 && ev("state.turn") === 1 && ev("state.openingPlayed") === true && ev("state.entryBeat.idx") === 3,
        "v76 流式：开场走流式通道同样落账、落标记、节拍续接（idx=3）");
    }

    /* B) 师尊线新档：走立峰记口径 */
    {
      const { sandbox, clock } = boot();
      await arrangeFresh(sandbox, MCARD, false);
      const ev = s => ev0(sandbox, s);
      let openingCalls = 0, firstBody = "";
      sandbox.fetch = async (url, opts) => { const b = (opts && opts.body) || ""; if (b.includes("开局第一幕")) { openingCalls++; if (!firstBody) firstBody = b; } return jsonResponse({ choices: [{ message: { content: FULL } }] }); };
      await ev("enterStory()");
      await clock.flush();
      ok(openingCalls === 1, "v76 师尊线：首次进剧情恰好发起一次开场调用");
      ok(firstBody.includes("立峰记") && firstBody.includes("既白峰") && firstBody.includes("推进：master"),
        "v76 师尊线：开场指令走立峰记——峰名在信里、要求申报「推进：master」");
      ok(ev("state.openingPlayed") === true && ev("state.stage") === "master", "v76 师尊线：落账后标记已落、阶段补推到 master");
      ok(ev("state.entryBeat.chain") === "master" && ev("state.entryBeat.idx") === 3, "v76 师尊线：立峰链头三拍记为已演（idx=3）");
    }

    /* C) 老存档（已有剧情、无开场标记字段）：迁移直接置 true，永不触发 */
    {
      const { sandbox, clock } = boot();
      await arrange(sandbox, { stream: false });   /* arrange 的档里已有一条剧情正文 */
      const ev = s => ev0(sandbox, s);
      ev("delete state.openingPlayed");            /* 模拟 v76 之前的老档：字段根本不存在 */
      ev("state = ensureState(state)");
      let calls = 0;
      sandbox.fetch = async () => { calls++; return jsonResponse({ choices: [{ message: { content: FULL } }] }); };
      ok(ev("state.openingPlayed") === true, "v76 迁移：已有剧情的老档 ensureState 直接把 openingPlayed 置 true");
      await ev("enterStory()");
      await clock.flush();
      ok(calls === 0, "v76 老档：进剧情零调用，开场永不补演");
    }

    /* D) 没配 API：不触发、标记不落；配好后第一次进剧情补发 */
    {
      const { sandbox, clock } = boot();
      await arrangeFresh(sandbox, DCARD, false);
      const ev = s => ev0(sandbox, s);
      ev('settings.apiProfiles = []; settings.mainApiId = ""; settings.activeProfileId = "";');
      let calls = 0;
      sandbox.fetch = async () => { calls++; return jsonResponse({ choices: [{ message: { content: FULL } }] }); };
      await ev("enterStory()");
      await clock.flush();
      ok(calls === 0 && ev("state.openingPlayed") === false && ev("openingPending(state)") === true,
        "v76 无 API：零调用、标记不落、待发判定仍为真（只出引导卡）");
      ev('settings.apiProfiles = [{ id: "m", name: "主", base: "https://api.example.com/v1", key: "sk-test", model: "test-model" }]; settings.activeProfileId = "m"; settings.mainApiId = "m";');
      await ev("enterStory()");
      await clock.flush();
      ok(ev("state.openingPlayed") === true && ev("state.turn") === 1, "v76 无 API：配好后第一次进剧情即补发开场并落账");
    }

    /* E) 开场失败：回滚、标记不落；再进剧情自动补发并成功 */
    {
      const { sandbox, clock } = boot();
      await arrangeFresh(sandbox, DCARD, false);
      const ev = s => ev0(sandbox, s);
      let openingCalls = 0;
      const countOpening = opts => { if (((opts && opts.body) || "").includes("开局第一幕")) openingCalls++; };
      sandbox.fetch = async (url, opts) => { countOpening(opts); return jsonResponse({ error: { message: "Invalid API key" } }, 401); };
      await ev("enterStory()");
      await clock.flush();
      ok(openingCalls === 1 && ev("state.turn") === 0 && ev("state.openingPlayed") === false && ev("openingPending(state)") === true,
        "v76 失败：开场调用失败 → 回合回滚、标记不落、待发判定仍为真（不死锁）");
      sandbox.fetch = async (url, opts) => { countOpening(opts); return jsonResponse({ choices: [{ message: { content: FULL } }] }); };
      await ev("enterStory()");
      await clock.flush();
      ok(openingCalls === 2 && ev("state.turn") === 1 && ev("state.openingPlayed") === true, "v76 失败：再进剧情自动补发开场、成功落账并落标记");
    }

    /* F) 玩家先自己开口：有了真实回合后，开场永不补演 */
    {
      const { sandbox, clock } = boot();
      await arrangeFresh(sandbox, DCARD, false);
      const ev = s => ev0(sandbox, s);
      let openingCalls = 0;
      sandbox.fetch = async (url, opts) => { if (((opts && opts.body) || "").includes("开局第一幕")) openingCalls++; return jsonResponse({ choices: [{ message: { content: FULL } }] }); };
      await ev("doTurn('我自己先开了口')");
      await clock.flush();
      ok(ev("state.turn") === 1 && ev("openingPending(state)") === false, "v76 手动开局：玩家先发一回合后，待发判定转否");
      await ev("enterStory()");
      await clock.flush();
      ok(openingCalls === 0, "v76 手动开局：进剧情不再补发开场（开场调用 0 次）");
    }

    /* G) 纯函数层：指令分路线、落账衔接可重复调用不回退 */
    {
      const { sandbox } = boot();
      await arrangeFresh(sandbox, DCARD, false);
      const ev = s => ev0(sandbox, s);
      const d = ev("openingDirectiveFor(state)");
      ok(d.includes("入门记") && d.includes("内门弟子") && !d.includes("亲传弟子"), "v76 指令函数：弟子线出入门记、等阶口径随卡（内门，不串亲传）");
      ev("settleOpeningTurn(state)");
      ok(ev("state.openingPlayed") === true && ev("state.stage") === "enter" && ev("state.entryBeat.idx") === 3,
        "v76 衔接函数：直调 settleOpeningTurn —— 标记/阶段/节拍三件一次到位");
      ev("settleOpeningTurn(state)");
      ok(ev("state.entryBeat.idx") === 3 && ev("state.stage") === "enter", "v76 衔接函数：重复调用不回退、不重复推进");
      const rogue = ev(`openingDirectiveFor(newGameState({ name:"旧人", route:"rogue", sect:"", sex:"女", rootGrade:"三灵根", rootAttr:["水"], physique:"匀称", attrs:{} }))`);
      ok(rogue === "", "v76 指令函数：无节拍链的路线（散修旧档）不出开场指令");
    }

    /* 源码断言：新档字段、触发链与落账挂钩在位 */
    {
      const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
      const st = fs.readFileSync(__dirname + "/../js/state.js", "utf8");
      const eng = fs.readFileSync(__dirname + "/../js/engine.js", "utf8");
      ok(st.includes("openingPlayed: false"), "v76 源码：newGameState 带 openingPlayed 字段（默认 false）");
      ok(ui.includes("function maybePlayOpening()") && ui.includes("function openingPending(st)") && ui.includes("openingDirectiveFor(state)"),
        "v76 源码：ui 触发链（openingPending / maybePlayOpening / openingDirectiveFor）在位");
      ok(ui.includes("if(isOpening) settleOpeningTurn(st)"), "v76 源码：doTurn 成功落账后挂 settleOpeningTurn（仅开场回合）");
      ok(eng.includes("function openingDirectiveFor(state)") && eng.includes("function settleOpeningTurn(state)"), "v76 源码：engine 两件（指令拼装/落账衔接）在位");
      ok(!ui.includes('"开局：我睁开眼，环顾四周。"') && !ui.includes("开局：我端坐于峰顶洞府之中"), "v76 源码：旧一句式开场调用已退役（头注里的沿革提及不算）");
    }
  }

  /* ── 22) v77 剧情滚动定位 ── */
  console.log("22) v77 剧情滚动定位（贴底才跟随 / 落账定位正文头 / 短回合不跳 / 失败只送注记）");
  {
    const ev0 = (sandbox, s) => vm.runInContext(s, sandbox);

    /* 纯函数层：turnScrollTarget 的算术与 feedNearBottom 的阈值 */
    {
      const { sandbox } = boot();
      const ev = s => ev0(sandbox, s);
      const r1 = ev(`turnScrollTarget({ scrollTop: 3500, scrollHeight: 4000, clientHeight: 500, getBoundingClientRect: () => ({ top: 0, bottom: 500 }) }, { getBoundingClientRect: () => ({ top: -2600, bottom: -2000 }) })`);
      ok(r1 && r1.top === 888 && r1.atBottom === false, `v77 算术：长回合目标 = 正文顶部 900 − 间隙 12 = 888、非落底（实际 ${r1 && r1.top}/${r1 && r1.atBottom}）`);
      const r2 = ev(`turnScrollTarget({ scrollTop: 700, scrollHeight: 1200, clientHeight: 500, getBoundingClientRect: () => ({ top: 0, bottom: 500 }) }, { getBoundingClientRect: () => ({ top: 300, bottom: 420 }) })`);
      ok(r2 && r2.top === 700 && r2.atBottom === true, "v77 算术：短回合开头与底部同屏 → 目标钳到最大滚动量 700、atBottom 直落不跳");
      ok(ev(`feedNearBottom({ scrollTop: 880, scrollHeight: 1500, clientHeight: 500 })`) === true, "v77 阈值：距底恰 120（=STREAM_FOLLOW_PX）算贴底、跟随");
      ok(ev(`feedNearBottom({ scrollTop: 879, scrollHeight: 1500, clientHeight: 500 })`) === false, "v77 阈值：距底 121 已算上翻、不跟随");
      ok(ev(`turnScrollTarget(null, null)`) === null, "v77 算术：几何缺失回 null（定位静默放弃、不抛错）");
    }

    /* 长回合落账：平滑定位到新正文开头（桩几何：正文顶部在内容坐标 1400 处） */
    {
      const { sandbox, clock, document } = boot();
      await arrange(sandbox, { stream: false });
      const feed = document.querySelector("#story-feed");
      feed.scrollHeight = 4000; feed.clientHeight = 500;
      feed.getBoundingClientRect = () => ({ top: 0, bottom: 500, left: 0, right: 390, width: 390, height: 500 });
      const fakeTurn = { getBoundingClientRect: () => ({ top: -2600, bottom: -1900 }) };
      feed.querySelector = () => ({ closest: () => fakeTurn });
      const scrollCalls = [];
      feed.scrollTo = o => { scrollCalls.push(o); };
      sandbox.fetch = async () => jsonResponse({ choices: [{ message: { content: FULL } }] });
      await vm.runInContext("doTurn('四处张望')", sandbox);
      await clock.flush();
      ok(snapOf(sandbox).turn === 1, "v77 长回合：回合正常落账（turn 1）");
      ok(scrollCalls.length === 1 && scrollCalls[0].behavior === "smooth", `v77 长回合：落账后恰一次平滑滚动定位（实际 ${scrollCalls.length} 次）`);
      ok(scrollCalls.length === 1 && scrollCalls[0].top === 1388, `v77 长回合：定位点 = 正文顶部 1400 − 间隙 12 = 1388，不是选项、不是坠底（实际 ${scrollCalls[0] && scrollCalls[0].top}）`);
    }

    /* 短回合落账：开头与底部同屏 → 不发平滑滚动、直落底部 */
    {
      const { sandbox, clock, document } = boot();
      await arrange(sandbox, { stream: false });
      const feed = document.querySelector("#story-feed");
      feed.scrollHeight = 1200; feed.clientHeight = 500;   /* 最大滚动量 700 */
      feed.getBoundingClientRect = () => ({ top: 0, bottom: 500, left: 0, right: 390, width: 390, height: 500 });
      const fakeTurn = { getBoundingClientRect: () => ({ top: 300, bottom: 460 }) };
      feed.querySelector = () => ({ closest: () => fakeTurn });
      const scrollCalls = [];
      feed.scrollTo = o => { scrollCalls.push(o); };
      sandbox.fetch = async () => jsonResponse({ choices: [{ message: { content: FULL } }] });
      await vm.runInContext("doTurn('四处张望')", sandbox);
      await clock.flush();
      ok(snapOf(sandbox).turn === 1, "v77 短回合：回合正常落账（turn 1）");
      ok(scrollCalls.length === 0, "v77 短回合：开头与底部同屏——不发平滑滚动、不做无谓跳动");
      ok(feed.scrollTop === 700, `v77 短回合：视口直落底部最大滚动量 700（实际 ${feed.scrollTop}）`);
    }

    /* 流式：贴底时跟随；玩家中途上翻后不再被拽回；落账仍定位正文头 */
    {
      const { sandbox, clock, document } = boot();
      await arrange(sandbox, { stream: true });
      const feed = document.querySelector("#story-feed");
      feed.scrollHeight = 2000; feed.clientHeight = 500;   /* 最大滚动量 1500 */
      feed.getBoundingClientRect = () => ({ top: 0, bottom: 500, left: 0, right: 390, width: 390, height: 500 });
      const fakeTurn = { getBoundingClientRect: () => ({ top: 500, bottom: 900 }) };
      feed.querySelector = () => ({ closest: () => fakeTurn });
      const scrollCalls = [];
      feed.scrollTo = o => { scrollCalls.push(o); feed.scrollTop = o.top; };
      /* 记录每一次 scrollTop 落值，验跟随/不跟随的时序 */
      const sets = [];
      let cur = 0;
      Object.defineProperty(feed, "scrollTop", {
        configurable: true,
        get: () => cur,
        set: v => { sets.push(v); cur = v; },
      });
      /* 流式预览卡一挂上（paint 已发生过），下一次 read 前玩家把视口翻到 100 回看上文 */
      let painted = false, playerScrolled = false;
      const origAppend = feed.appendChild.bind(feed);
      feed.appendChild = c => { if (String(c.className || "").includes("stream-turn")) painted = true; return origAppend(c); };
      const bytes = enc.encode(sseTextOf(FULL, 5));
      const chunks = [];
      for (let i = 0; i < bytes.length; i += 11) chunks.push(bytes.slice(i, i + 11));
      let ci = 0;
      sandbox.fetch = async () => ({
        ok: true, status: 200,
        headers: { get: k => (/content-type/i.test(k) ? "text/event-stream; charset=utf-8" : null) },
        body: { getReader: () => ({
          read: async () => {
            if (ci >= chunks.length) return { done: true, value: undefined };
            if (painted && !playerScrolled) { playerScrolled = true; feed.scrollTop = 100; }
            return { done: false, value: chunks[ci++] };
          },
          cancel: async () => {},
        }) },
        text: async () => { throw new Error("SSE 响应不该走 text()"); },
        json: async () => { throw new Error("SSE 响应不该走 json()"); },
      });
      await vm.runInContext("doTurn('四处张望')", sandbox);
      await clock.flush();
      ok(snapOf(sandbox).turn === 1, "v77 流式：回合正常落账（turn 1）");
      const upAt = sets.indexOf(100);
      ok(upAt > 0 && sets.slice(0, upAt).filter(v => v === 2000).length >= 3,
        `v77 流式：玩家上翻前贴底跟随成立（落底赋值 ≥3 次：发送渲染/等待卡/流式跟随；实际序列 ${JSON.stringify(sets.slice(0, upAt + 1))}）`);
      ok(upAt > 0 && !sets.slice(upAt + 1).includes(2000), "v77 流式：玩家上翻后不再被拽回底部（100 之后再无落底赋值）");
      ok(scrollCalls.length === 1 && scrollCalls[0].top === 588 && scrollCalls[0].behavior === "smooth",
        `v77 流式：落账后仍定位到正文开头（平滑滚动到 588 = 顶部 600 − 间隙 12；实际 ${JSON.stringify(scrollCalls)}）`);
    }

    /* 失败回合：不定位正文头；失败注记留在视口（底部） */
    {
      const { sandbox, clock, document } = boot();
      await arrange(sandbox, { stream: false });
      const feed = document.querySelector("#story-feed");
      feed.scrollHeight = 4000; feed.clientHeight = 500;
      feed.getBoundingClientRect = () => ({ top: 0, bottom: 500, left: 0, right: 390, width: 390, height: 500 });
      const fakeTurn = { getBoundingClientRect: () => ({ top: -2600, bottom: -1900 }) };
      feed.querySelector = () => ({ closest: () => fakeTurn });
      const fakeNote = { getBoundingClientRect: () => ({ top: 470, bottom: 560 }) };
      feed.querySelectorAll = sel => (sel === ".note-turn" ? [fakeNote] : []);
      const scrollCalls = [];
      feed.scrollTo = o => { scrollCalls.push(o); };
      /* 桩不自带浏览器钳制：给 scrollTop 装上同款钳制，免得发送路径的落底赋值留个假的 4000 */
      let curF = 0;
      Object.defineProperty(feed, "scrollTop", {
        configurable: true,
        get: () => curF,
        set: v => { curF = Math.max(0, Math.min(v, feed.scrollHeight - feed.clientHeight)); },
      });
      sandbox.fetch = async () => jsonResponse({ error: { message: "Invalid API key" } }, 401);
      await vm.runInContext("doTurn('四处张望')", sandbox);
      await clock.flush();
      const snap = snapOf(sandbox);
      ok(snap.turn === 0 && snap.story.some(t => t.role === "note" && t.text.includes("没能写出来")), "v77 失败：回合回滚、失败注记入流（turn 仍 0）");
      ok(scrollCalls.length === 0, "v77 失败：不做正文头定位（无平滑滚动调用——若定位误入失败路径，这里会记到假目标 1388）");
      ok(feed.scrollTop === 3500, `v77 失败：视口停在底部、失败注记在视口内（scrollTop = 最大滚动量 3500；实际 ${feed.scrollTop}）`);
    }

    /* ensureFeedNoteVisible 单元：最小滚动的算术（多一寸都不滚） */
    {
      const { sandbox, document } = boot();
      const feed = document.querySelector("#story-feed");
      feed.scrollHeight = 4000; feed.clientHeight = 500;
      feed.getBoundingClientRect = () => ({ top: 0, bottom: 500, left: 0, right: 390, width: 390, height: 500 });
      let noteRect = { top: 470, bottom: 560 };
      feed.querySelectorAll = sel => (sel === ".note-turn" ? [{ getBoundingClientRect: () => noteRect }] : []);
      feed.scrollTop = 3000;
      vm.runInContext("ensureFeedNoteVisible()", sandbox);
      ok(feed.scrollTop === 3068, `v77 注记：下沿溢出视口 68 → 只下滚 68（3000→3068），不多滚（实际 ${feed.scrollTop}）`);
      noteRect = { top: 100, bottom: 220 };   /* 已完整在视口内 */
      feed.scrollTop = 3000;
      vm.runInContext("ensureFeedNoteVisible()", sandbox);
      ok(feed.scrollTop === 3000, "v77 注记：已在视口内 → 一寸不动");
    }

    /* 源码断言：定位链与默认落底口径都在位 */
    {
      const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
      ok(ui.includes("function positionFeedAtTurn(") && ui.includes("renderStory({ keepScroll: true })") && ui.includes("positionFeedAtTurn(newStoryEntry)"),
        "v77 源码：落账定位链在位（keepScroll 渲染 + 按新条目定位）");
      ok(ui.includes("feedNearBottom(feedEl2)") && ui.includes("if(followTail) feedEl2.scrollTop = feedEl2.scrollHeight"),
        "v77 源码：流式跟随改贴底判定（paintStream 先量后跟）");
      ok(ui.includes("if(!(opts && opts.keepScroll)) feed.scrollTop = feed.scrollHeight"),
        "v77 源码：renderStory 默认仍落底（初始打开老存档的定位维持现状）");
    }
  }

  /* ── 23) v78 心魔劫深色阅读：新图 / 撤糊化 / 只翻配色不翻版式（源码断言；行为断言在 §6） ── */
  console.log("23) v78 心魔劫深色阅读（xinmo2 清晰全幅 / blurred 退役 / 玩家定版色值·无蓝色系）");
  {
    const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    const data = fs.readFileSync(__dirname + "/../js/data.js", "utf8");
    ok(data.includes('const XINMO_IMG = "xinmo2"'), "v78：XINMO_IMG 指向 xinmo2（旧 xinmo 图保留、代码不再引用）");
    ok(ui.includes('bgWrap.classList.add("xinmo")') && ui.includes('"xinmo-dark"') && ui.includes('"xinmo-on"'), "v78：renderStory 劫中打标（wrap xinmo / feed xinmo-dark / view xinmo-on）在位");
    ok(!ui.includes('classList.toggle("blurred", hasText'), "v78：劫中 blurred 糊化开关已撤除（剧情页再无糊化入口）");
    ok(css.includes(".story-bg-wrap.xinmo .story-bg{inset:0;filter:none"), "v78 CSS：劫境底图清晰全幅（inset 归零、无滤镜）");
    ok(css.includes(".story-feed.xinmo-dark .turn:not(.guide-card){color:#F5EEDC}"), "v78 CSS：深色正文暖白 #F5EEDC");
    ok(css.includes(".story-feed.xinmo-dark .pc-q{color:#FFD977}"), "v78 CSS：台词亮金 #FFD977（玩家定版）");
    ok(css.includes(".story-feed.xinmo-dark .pc-sys{color:#E8D19A}"), "v78 CSS：系统000 浅金 #E8D19A（与台词靠署名区分）");
    ok(css.includes("#view-story.xinmo-on .choice-btn .ch-no{border-color:rgba(228,87,61,.65);color:#E4573D}") && css.includes("#view-story.xinmo-on .story-loc::before{color:#E4573D}"), "v78 CSS：亮朱砂 #E4573D 点缀（选项记号 + 题头竖条）");
    ok(css.includes(".story-feed.xinmo-dark .turn p.sys-line{color:#D8D2C4"), "v78 CSS：注记浅灰白 #D8D2C4");
    ok(css.includes("stroke='%23F5EEDC' stroke-opacity='.25'"), "v78 CSS：逐行虚线换低透明暖白版（版式不变、只翻色）");
    ok(!css.includes("#A8BEC4") && !css.includes("#B2CBD1"), "v78 CSS：蓝色系（浅蓝灰/亮青蓝）不入深色配色（玩家弃案）");
    ok(css.includes(".story-feed.xinmo-dark .pc-q{color:#FFD977}") && !css.includes(".story-feed.xinmo-dark .pc-q{color:#57707A}"), "v78 CSS：深色台词色 ≠ 纸面台词色 #57707A（两套配色分得清）");
  }

  /* ── 24) v79 自选图包：NPC 传图 / 底图自选（梅枝默认）/ 心魔底图自选 / 导出带图不带密钥 ── */
  console.log("24) v79 自选图包（NPC 自定义头像优先·可恢复 / 自选=梅枝默认→传图→恢复 / 心魔自选替底 / 旧 storyBg=2 迁移 / 导出含图不含密钥）");
  {
    const { sandbox } = boot();
    await arrange(sandbox, { stream: false });
    const ev = code => vm.runInContext(code, sandbox);

    /* NPC 自定义头像：优先显示、随 state 序列化落存、清掉回池图 */
    ev(`state.npcs["n1"] = { id: "n1", name: "沈清梧", identity: "师姐", affection: 50, portrait: assignPortrait({ name: "沈清梧", identity: "师姐" }, new Set()), prefsKnown: false, prefs: { likeCat: [], likeTag: [], dislikeCat: [], tabooCat: [] } };`);
    const poolP = ev(`state.npcs["n1"].portrait`);
    ok(!!poolP, "v79 NPC：夹具 NPC 有池图可作对照");
    ok(ev(`npcPortrait(state.npcs["n1"])`) === poolP, "v79 NPC：无自定义时 npcPortrait = 池图");
    ev(`state.npcs["n1"].portraitCustom = "data:image/webp;base64,QUJD";`);
    ok(ev(`npcPortrait(state.npcs["n1"])`) === "data:image/webp;base64,QUJD", "v79 NPC：有自定义图时 npcPortrait 优先自定义");
    const charHtml = ev(`PANEL_RENDER.char()`);
    ok(charHtml.includes("data:image/webp;base64,QUJD") && charHtml.includes('data-act="npc-reset"'), "v79 NPC：档案卡显示自定义图 + 有「恢复池图」钮");
    ok(charHtml.includes('data-act="npc-pick"') && charHtml.includes('data-act="npc-cycle"'), "v79 NPC：档案卡有「换成我的图」与「换一张」钮");
    const speak = ev(`renderStoryPara("沈清梧：跟我来。")`);
    ok(speak.includes("data:image/webp;base64,QUJD"), "v79 NPC：剧情说话人行头像也走自定义图");
    ok(JSON.parse(ev(`JSON.stringify(state)`)).npcs["n1"].portraitCustom === "data:image/webp;base64,QUJD", "v79 NPC：自定义图随存档序列化落存（存档/导出同为 state 的 JSON）");
    ev(`delete state.npcs["n1"].portraitCustom;`);
    ok(ev(`npcPortrait(state.npcs["n1"])`) === poolP && !ev(`PANEL_RENDER.char()`).includes('data-act="npc-reset"'), "v79 NPC：清掉自定义 → 回池图、「恢复池图」钮消失");

    /* 设置迁移与面板：旧 storyBg=2 转作自选语义、两自选字段默认空 */
    ev(`localStorage.setItem(LS_SETTINGS, JSON.stringify({ apiProfiles: [], storyBg: 2 })); settings = loadSettings();`);
    ok(ev(`settings.storyBg`) === 2 && ev(`settings.customStoryBg`) === "" && ev(`settings.customXinmoBg`) === "", "v79 迁移：旧 storyBg=2 原样保留转作自选语义、两自选图字段默认空（=梅枝默认/默认劫图）");
    const sysHtml = ev(`PANEL_RENDER.system()`);
    ok(sysHtml.includes("自选") && sysHtml.includes("从相册选图") && sysHtml.includes("story_bg3"), "v79 设置：剧情底图有自选口 + 梅枝默认预览");
    ok(!sysHtml.includes('id="sys-bg-clear-story"'), "v79 设置：没传图时无「恢复梅枝图」钮（本就是梅枝）");
    ok(sysHtml.includes("心魔劫底图") && sysHtml.includes("宜深色"), "v79 设置：心魔劫底图上传口 + 「底图宜深色」小字提示在位");
    ev(`settings.customStoryBg = "data:image/webp;base64,QUJD";`);
    ok(ev(`PANEL_RENDER.system()`).includes('id="sys-bg-clear-story"'), "v79 设置：传了图才出现「恢复梅枝图」钮");

    /* 导出配置：带两张自选图、照旧剥离密钥 */
    ev(`settings.apiProfiles = [{ id: "m", name: "主", base: "https://api.example.com/v1", key: "sk-secret-79", model: "m" }]; settings.customXinmoBg = "data:image/webp;base64,REVG";`);
    const exJson = ev(`JSON.stringify(settingsForExport(settings))`);
    ok(exJson.includes("data:image/webp;base64,QUJD") && exJson.includes("data:image/webp;base64,REVG"), "v79 导出：配置导出带两张自选图（图片不是密钥、照常带）");
    ok(!exJson.includes("sk-secret-79"), "v79 导出：配置导出照旧剥离 API 密钥");

    /* 源码断言：常量与三条管线在位、自选优先口径钉死 */
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    const data = fs.readFileSync(__dirname + "/../js/data.js", "utf8");
    ok(data.includes('const STORY_BG3 = "../assets/story_bg3.webp"'), "v79：梅枝默认图常量 STORY_BG3 在位");
    ok(ui.includes("function npcPortrait(") && ui.includes("function compressNpcImage(") && ui.includes("function compressBgImage("), "v79：npcPortrait / NPC 传图管线 / 底图传图管线在位");
    ok(ui.includes("settings.customXinmoBg || (ASSET_LOC + XINMO_IMG"), "v79：劫中底图自选优先、默认 xinmo2 兜底");
    ok(ui.includes('data-bg="2">自选<'), "v79：设置底图第二钮已改「自选」（纸面二退役）");
  }
  {
    /* ── 24b) v79 信号下限 + 每回合字数（独立沙箱：完整默认设置） ── */
    console.log("24b) v79 信号下限（顶格信号提议被抬 / 无信号回归）+ 每回合字数（默认注入 / 改值跟随 / 改模板 / 清空不注入 / 恢复默认 / 内置文本未改）");
    const { sandbox } = boot();
    await arrange(sandbox, { stream: false });
    const ev = code => vm.runInContext(code, sandbox);

    /* 信号下限：顶格信号齐备的人设，低提议逐项被抬到下限 */
    const FLOOR_D = '{rootGrade:"天灵根",sensitivity:"高",bodyType:"匀称",shame:"高",race:"灵族",physique:"玲珑体",persona:"青云宗圣女，生来便是众人焦点，自幼被献殷勤不断，天生魅魔般的吸引力。"}';
    const low = ev(`parseAiAttrs('{"资质":70,"敏感":50,"体态":40,"柔韧":30,"灵力":40,"声望":20,"媚骨":25}', ${FLOOR_D})`);
    ok(low["资质"] === 85, "v79 下限：天灵根资质提议 70 → 抬到 85");
    ok(low["敏感"] === 78, "v79 下限：敏感档「高」提议 50 → 抬到 78");
    ok(low["体态"] === 82 && low["柔韧"] === 74, "v79 下限：玲珑体体态/柔韧提议 40/30 → 抬到 82/74");
    ok(low["灵力"] === 70, "v79 下限：灵族灵力提议 40 → 抬到 70");
    ok(low["声望"] === 55, "v79 下限：名望信号（圣女/焦点/献殷勤）声望提议 20 → 抬到 55");
    ok(low["媚骨"] === 80, "v79 下限：魅力信号（魅魔/吸引力）媚骨提议 25 → 抬到 80（羞耻感「高」反推区间上限 47 压不住——有魅力信号时反推不生效）");
    const mid = ev(`parseAiAttrs('{"资质":60,"敏感":30,"体态":50}', {rootGrade:"单灵根",sensitivity:"中",bodyType:"匀称",shame:"中",race:"人族",physique:"先天道体",persona:"性子温和的普通弟子。"})`);
    ok(mid["资质"] === 76 && mid["敏感"] === 48 && mid["体态"] === 78, "v79 下限：单灵根资质→76、敏感「中」→48、先天道体体态→78");
    /* 无信号回归：下限表为空、提议原样落值（与旧行为一致） */
    ok(Object.keys(ev(`attrSignalFloors({rootGrade:"五灵根",sensitivity:"低",race:"人族",physique:"凡体",persona:"普通弟子"})`)).length === 0, "v79 下限：无信号 draft 的下限表为空");
    const plain = ev(`parseAiAttrs('{"资质":60,"敏感":35,"声望":20,"媚骨":50,"体态":55}', {rootGrade:"三灵根",sensitivity:"低",bodyType:"匀称",shame:"中",race:"人族",physique:"凡体",persona:"性子温和的普通弟子。"})`);
    ok(plain["资质"] === 60 && plain["敏感"] === 35 && plain["声望"] === 20 && plain["媚骨"] === 50 && plain["体态"] === 55, "v79 下限回归：无任何信号时提议原样落值（与旧行为一致）");

    /* 每回合字数：默认注入行（软基准口径）垫在快照之后、玩家输入之前 */
    ok(ev(`turnCharsLine(settings)`) === "本回合正文以约 800 字为基准，情节需要时可以超出，务必推进到一个完整的落点再收笔，不要在关键处半途截断（覆盖预设中其他字数说法）", "v79 字数：默认 800 注入行 = 出厂模板填 800（含「可以超出 / 完整的落点」软基准语义）");
    const msgs1 = ev(`assembleMessages(settings, state, "继续走")`);
    ok(msgs1[msgs1.length - 1].role === "user" && msgs1[msgs1.length - 2].role === "system" && msgs1[msgs1.length - 2].content.includes("约 800 字"), "v79 字数：注入行垫在玩家输入之前一位（状态快照之后）");
    ev(`settings.turnChars = 1200;`);
    const msgs2 = ev(`assembleMessages(settings, state, "继续走")`);
    ok(msgs2[msgs2.length - 2].content.includes("约 1200 字"), "v79 字数：滑杆改 1200 → 注入行数字跟随（下一回合即生效）");
    ev(`settings.turnCharsTpl = "这一回合写 {字数} 字上下，收好尾。";`);
    ok(ev(`assembleMessages(settings, state, "继续走")`).slice(-2)[0].content === "这一回合写 1200 字上下，收好尾。", "v79 字数：改模板后注入用新文案、{字数} 被替换为滑杆值");
    ev(`settings.turnCharsTpl = "";`);
    const msgs4 = ev(`assembleMessages(settings, state, "继续走")`);
    ok(msgs4[msgs4.length - 1].role === "user" && !msgs4.some(m => m.content.includes("字上下")) && !msgs4.some(m => m.content.includes("完整的落点")), "v79 字数：模板清空 → 不注入（关掉字数覆盖）");
    ev(`settings.turnCharsTpl = DEFAULT_TURNCHARS_TPL; settings.turnChars = 800;`);
    ok(ev(`turnCharsLine(settings)`).includes("约 800 字"), "v79 字数：模板填回出厂文案（恢复默认）→ 注入行回到默认口径");
    const data = fs.readFileSync(__dirname + "/../js/data.js", "utf8");
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    ok(data.includes("每回合正文约 800 字") && data.includes("每回合正文约800字"), "v79 字数：内置文风/总规则里的 800 字本体未被改写（靠注入覆盖）");
    ok(ui.includes('id="sys-turn-chars"') && ui.includes('id="sys-turn-chars-tpl"') && ui.includes('id="sys-turn-chars-reset"'), "v79 字数：API 设置区滑杆 + 模板框 + 恢复默认钮在位");
    ok(ui.includes("settings.turnCharsTpl = DEFAULT_TURNCHARS_TPL"), "v79 字数：恢复默认把模板填回出厂文案");
  }

  /* ── 25) v80 委托实时刷新：只换未接池 / 已接·际遇·主线不动 / 失败保留旧列表 / 防连点 / 落存 ── */
  console.log("25) v80 委托实时刷新（可换判定与提示词同源 / 落账只替未接、构成照换 / 成功落存清待办 / 401 与解析失败保留旧列表 / 无 API 与无可换先 toast 不发调用 / 连点只跑一轮）");
  {
    const QUEST_FIXTURE = `
      state.quests.active = [
        { qid:"D1", kind:"daily", type:"旧日常甲", title:"旧日常甲", desc:"旧差事甲。", reward:30, flavor:"plain", source:"local", day: absDay(state.time) },
        { qid:"D2", kind:"daily", type:"已接日常", title:"已接日常", desc:"已经着手的差事。", reward:30, flavor:"plain", source:"ai", day: absDay(state.time), openedOnce:true },
        { qid:"D3", kind:"daily", type:"旧日常丙", title:"旧日常丙", desc:"旧差事丙。", reward:40, flavor:"tease", source:"local", day: absDay(state.time) },
        { qid:"W1", kind:"weekly", type:"旧周常", title:"旧周常", desc:"旧周常差事。", reward:80, flavor:"plain", source:"local", day: absDay(state.time) },
        { qid:"S1", kind:"story", type:"际遇委托", title:"际遇委托", desc:"江湖际遇。", reward:50, flavor:"plain", source:"ai", day: absDay(state.time), expiresDay: absDay(state.time) + 3 }
      ];
      state.quests.mainClaimed = ["rep50"];
      state.questStep = 2;
      state.quests.dailyDay = absDay(state.time);
      state.quests.weeklyWeek = Math.floor(absDay(state.time) / 7);
      state.quests.pendingGen = { day: absDay(state.time), weekly: false };
    `;
    const QUEST_AI_RAW = "日常|采买灵米|去山下集市替庖厨采买本月灵米|清水事务\n日常|陪师姐练剑|陪同门师姐在演武场对练一个时辰|情感暧昧\n周常|清剿后山妖兽|本周内清剿后山作乱的妖兽|清水事务";
    const qids = sandbox => JSON.parse(vm.runInContext(`JSON.stringify(state.quests.active.map(q => q.qid))`, sandbox));

    /* A) engine 纯逻辑：可换判定 / 提示词同源 / 落账构成与保护 / 空表判失败 */
    {
      const { sandbox } = boot();
      await arrange(sandbox, { stream: false });
      const ev = code => vm.runInContext(code, sandbox);
      ev(QUEST_FIXTURE);
      ok(ev(`refreshableQuests(state).map(q => q.qid).join(",")`) === "D1,D3,W1", "v80 可换判定：只有未点「去完成」的日常/周常可换（已接 D2、际遇 S1 不在内）");
      const msgs = ev(`buildQuestRefreshMessages(state, 2, 1)`);
      ok(msgs[0].content.includes("委托拟稿人") && msgs[1].content.includes("现拟 2 条日常委托") && msgs[1].content.includes("1 条周常"), "v80 提示词：与自动拟稿同系统词，按要换的构成现拟（2 日常 + 1 周常）");
      ok(msgs[1].content.includes("当前地点") && msgs[1].content.includes(ev(`state.location`)) && msgs[1].content.includes("已接日常"), "v80 提示词：上下文带当前地点，且防重复清单含进行中的任务（不重复题材）");
      const beforeMain = ev(`JSON.stringify({ mc: state.quests.mainClaimed, step: state.questStep, done: state.quests.done })`);
      const added = ev(`applyQuestRefresh(state, parseGeneratedQuests(state, ${JSON.stringify(QUEST_AI_RAW)}))`);
      ok(added === 3, `v80 落账：按原构成换上 3 条（实际 ${added}）`);
      const board = JSON.parse(ev(`JSON.stringify(state.quests.active)`));
      const byId = Object.fromEntries(board.map(q => [q.qid, q]));
      ok(!!byId["D2"] && byId["D2"].openedOnce === true && !!byId["S1"] && byId["S1"].kind === "story", "v80 保护：已接日常与际遇委托原样留在板上");
      ok(!byId["D1"] && !byId["D3"] && !byId["W1"], "v80 落账：三条未接旧委托已被撤下");
      ok(board.filter(q => q.kind === "daily").length === 3 && board.filter(q => q.kind === "weekly").length === 1 && board.filter(q => q.kind === "story").length === 1, "v80 落账：板面构成不变（3 日常 + 1 周常 + 1 际遇）");
      const nq = t => board.find(q => q.title === t);
      ok(nq("采买灵米") && nq("采买灵米").source === "ai" && nq("采买灵米").reward >= 20 && nq("采买灵米").reward <= 45, "v80 落账：新日常走 generatedQuestObj（source=ai、清水奖励由代码定 20–45）");
      ok(nq("陪师姐练剑") && nq("陪师姐练剑").reward >= 35 && nq("陪师姐练剑").reward <= 70, "v80 落账：暧昧档奖励由代码定（35–70）");
      ok(nq("清剿后山妖兽") && nq("清剿后山妖兽").reward >= 40 && nq("清剿后山妖兽").reward <= 90, "v80 落账：周常奖励代码定且翻倍（40–90）");
      ok(ev(`JSON.stringify({ mc: state.quests.mainClaimed, step: state.questStep, done: state.quests.done })`) === beforeMain, "v80 保护：主线已领/进程/累计完成纹丝不动");
      const snapIds = qids(sandbox).join(",");
      ok(ev(`applyQuestRefresh(state, [])`) === 0 && qids(sandbox).join(",") === snapIds, "v80 失败口径：空解析结果回 0、旧列表整张不动（不清空）");
      ok(ev(`applyQuestRefresh(state, null)`) === 0 && qids(sandbox).join(",") === snapIds, "v80 失败口径：list 非数组同样回 0、旧列表不动");
      /* 部分合格：AI 只给 1 条日常 → 缺口由固定表补齐（回落口径与自动拟稿一致） */
      ev(QUEST_FIXTURE);
      const added2 = ev(`applyQuestRefresh(state, parseGeneratedQuests(state, "日常|独拟一条|只有这一条合格式的日常委托|清水事务"))`);
      const board2 = JSON.parse(ev(`JSON.stringify(state.quests.active)`));
      ok(added2 === 3 && board2.some(q => q.title === "独拟一条" && q.source === "ai") && board2.filter(q => q.kind === "daily").length === 3 && board2.filter(q => q.kind === "weekly").length === 1, "v80 落账：AI 给不够时缺口由固定表补齐、构成仍照换");
    }

    /* B) 界面流程成功：换板 / 落存 / 清待办 / 忙碌复位 / 面板按钮态 */
    {
      const { sandbox, clock, document } = boot();
      await arrange(sandbox, { stream: false });
      const ev = code => vm.runInContext(code, sandbox);
      ev(QUEST_FIXTURE);
      ev(`saveToSlot = (function(orig){ return function(...a){ state.__sv = (state.__sv || 0) + 1; return orig(...a); }; })(saveToSlot);`);
      let fetches = 0;
      sandbox.fetch = async () => { fetches++; return jsonResponse({ choices: [{ message: { content: QUEST_AI_RAW } }] }); };
      await ev(`refreshQuestsManually()`);
      await clock.flush();
      const titles = JSON.parse(ev(`JSON.stringify(state.quests.active.map(q => q.title))`));
      ok(fetches === 1, `v80 流程：手动刷新恰发一次副 API 调用（实际 ${fetches}）`);
      ok(titles.includes("采买灵米") && titles.includes("清剿后山妖兽") && titles.includes("已接日常") && titles.includes("际遇委托") && !titles.includes("旧日常甲"), "v80 流程：新委托上板、已接与际遇保留、未接旧委托撤下");
      ok(ev(`state.__sv`) >= 1, "v80 流程：换成后走了自动存档（saveToSlot 被调用）");
      ok(JSON.parse(ev(`JSON.stringify(state)`)).quests.active.some(q => q.title === "采买灵米"), "v80 流程：刷新结果随存档序列化落存（读档不回滚）");
      ok(ev(`state.quests.pendingGen`) === null, "v80 流程：手动刷新接管后，自动拟稿待办清掉（不会回头再换一轮）");
      ok(ev(`questRefreshBusy`) === false, "v80 流程：收尾后忙碌锁复位");
      ok(document.querySelector("#toast").textContent.includes("换了"), "v80 流程：成功有可见 toast 回音");
      const panel = ev(`PANEL_RENDER.quest()`);
      ok(panel.includes('data-act="q-refresh"') && panel.includes("采买灵米") && !panel.includes("拟稿中"), "v80 面板：刷新钮在位、新委托立即可见、空闲态不禁用");
      ev(`questRefreshBusy = true;`);
      const panelBusy = ev(`PANEL_RENDER.quest()`);
      ok(panelBusy.includes("拟稿中") && panelBusy.includes("disabled"), "v80 面板：生成中按钮变「拟稿中…」且 disabled");
      ev(`questRefreshBusy = false;`);
    }

    /* C) 界面流程失败：401 / 解析不出 / 无 API / 无可换——旧列表全保留且有回音 */
    {
      const { sandbox, clock, document } = boot();
      await arrange(sandbox, { stream: false });
      const ev = code => vm.runInContext(code, sandbox);
      ev(QUEST_FIXTURE);
      const before = qids(sandbox).join(",");
      sandbox.fetch = async () => jsonResponse({ error: { message: "Invalid API key" } }, 401);
      await ev(`refreshQuestsManually()`);
      await clock.flush();
      ok(qids(sandbox).join(",") === before && ev(`questRefreshBusy`) === false, "v80 失败：接口 401 → 旧列表整张保留、忙碌锁复位");
      ok(document.querySelector("#toast").textContent.includes("没换成"), "v80 失败：401 有可见 toast（不静默）");
      sandbox.fetch = async () => jsonResponse({ choices: [{ message: { content: "今天天气不错，宜出行。" } }] });
      await ev(`refreshQuestsManually()`);
      await clock.flush();
      ok(qids(sandbox).join(",") === before, "v80 失败：回文解析不出合格委托 → 旧列表整张保留");
      ok(document.querySelector("#toast").textContent.includes("没拟出合适的"), "v80 失败：解析不出有可见 toast");
      let fetches2 = 0;
      sandbox.fetch = async () => { fetches2++; return jsonResponse({ choices: [{ message: { content: QUEST_AI_RAW } }] }); };
      ev(`settings.apiProfiles = []; settings.mainApiId = ""; settings.subApiId = ""; settings.activeProfileId = "";`);
      await ev(`refreshQuestsManually()`);
      await clock.flush();
      ok(fetches2 === 0 && document.querySelector("#toast").textContent.includes("还没配好"), "v80 前置：没配副 API → 先 toast 说明、一次调用都不发");
      ev(`settings.apiProfiles = [{ id: "m", name: "主", base: "https://api.example.com/v1", key: "sk-test", model: "test-model" }]; settings.activeProfileId = "m"; settings.mainApiId = "m";`);
      ev(`state.quests.active = state.quests.active.filter(q => q.qid === "D2" || q.qid === "S1");`);
      await ev(`refreshQuestsManually()`);
      await clock.flush();
      ok(fetches2 === 0 && document.querySelector("#toast").textContent.includes("没有能换的委托"), "v80 前置：板上全是已接/际遇（无可换）→ toast 说明、不发调用");
    }

    /* D) 防连点：在途时第二次调用被锁挡下，只跑一轮 */
    {
      const { sandbox, clock } = boot();
      await arrange(sandbox, { stream: false });
      const ev = code => vm.runInContext(code, sandbox);
      ev(QUEST_FIXTURE);
      let fetches = 0, release = null;
      sandbox.fetch = () => { fetches++; return new Promise(res => { release = () => res(jsonResponse({ choices: [{ message: { content: QUEST_AI_RAW } }] })); }); };
      const p1 = ev(`refreshQuestsManually()`);
      const p2 = ev(`refreshQuestsManually()`);
      await clock.flush();
      ok(fetches === 1 && ev(`questRefreshBusy`) === true, `v80 防连点：在途时第二次点击被锁挡下（fetch 实际 ${fetches} 次、忙碌锁在位）`);
      release();
      await p1; await p2;
      await clock.flush();
      const titles = JSON.parse(ev(`JSON.stringify(state.quests.active.map(q => q.title))`));
      ok(titles.includes("采买灵米") && ev(`questRefreshBusy`) === false, "v80 防连点：放行后只落一轮结果、忙碌锁复位");
    }

    /* 源码断言：三件引擎函数 + 钮与流程在位 */
    const eng = fs.readFileSync(__dirname + "/../js/engine.js", "utf8");
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    ok(eng.includes("function refreshableQuests(") && eng.includes("function buildQuestRefreshMessages(") && eng.includes("function applyQuestRefresh("), "v80 源码：engine 刷新三件（可换判定/提示词/落账）在位");
    ok(ui.includes("function refreshQuestsManually(") && ui.includes('data-act="q-refresh"') && ui.includes('act === "q-refresh"'), "v80 源码：ui 手动刷新流程 + 面板钮 + 分发器处理在位");
  }

  /* ── 25b) v80 副 API 附加指令：只进委托生成 / 空时逐字一致 / 其他杂活不带 ── */
  console.log("25b) v80 副 API 附加指令（默认空 / 空与纯空白拼词逐字一致 / 非空附在生成指令末尾·委托三口都带 / 补票·定数不带 / 设置框在位 / 导出带字段不带密钥）");
  {
    const { sandbox, document } = boot();
    await arrange(sandbox, { stream: false });
    const ev = code => vm.runInContext(code, sandbox);
    const SENT = "近来多拟与炼器、坊市有关的差事，少给跑腿活。";
    const SX = JSON.stringify({ subApiExtra: SENT });
    ok(ev(`settings.subApiExtra`) === "", "v80 附加指令：全新设置默认空串（loadSettings 归一）");
    /* 空/缺省/纯空白：三个委托拼装口的产出与不传 settings 时逐字一致 */
    const base1 = ev(`JSON.stringify(buildQuestGenMessages(state, true))`);
    ok(ev(`JSON.stringify(buildQuestGenMessages(state, true, settings))`) === base1, "v80 附加指令：字段为空时自动拟稿提示词与旧版逐字一致");
    ok(ev(`JSON.stringify(buildQuestGenMessages(state, true, { subApiExtra: "   " }))`) === base1, "v80 附加指令：纯空白视同空、不附加");
    const base2 = ev(`JSON.stringify(buildQuestRefreshMessages(state, 2, 1))`);
    ok(ev(`JSON.stringify(buildQuestRefreshMessages(state, 2, 1, settings))`) === base2, "v80 附加指令：字段为空时手动刷新提示词与旧版逐字一致");
    const base3 = ev(`JSON.stringify(buildStoryQuestMessages(state, { kind: "rumor", text: "听闻后山有异光" }))`);
    ok(ev(`JSON.stringify(buildStoryQuestMessages(state, { kind: "rumor", text: "听闻后山有异光" }, settings))`) === base3, "v80 附加指令：字段为空时剧情委托提示词与旧版逐字一致");
    /* 非空：附在生成指令（系统词）末尾，委托三个拼装口都带 */
    ok(ev(`buildQuestGenMessages(state, false, ${SX})[0].content`).endsWith(SENT), "v80 附加指令：非空时附在自动拟稿生成指令末尾");
    ok(ev(`buildQuestRefreshMessages(state, 2, 1, ${SX})[0].content`).endsWith(SENT), "v80 附加指令：非空时附在手动刷新生成指令末尾");
    ok(ev(`buildStoryQuestMessages(state, { kind: "rumor", text: "听闻后山有异光" }, ${SX})[0].content`).endsWith(SENT), "v80 附加指令：非空时附在剧情委托生成指令末尾");
    /* 经真实 settings 端到端：界面层同款传参即带上 */
    ev(`settings.subApiExtra = ${JSON.stringify(SENT)};`);
    ok(ev(`buildQuestGenMessages(state, false, settings)[0].content`).endsWith(SENT), "v80 附加指令：界面层传真实 settings 时同样附上（接线对象无误）");
    /* 其他副 API 杂活不带（全局 settings 已写满附加指令为前提）：补票 / 定数 */
    ok(!ev(`buildReissueMessages(state, "正文一段。", "继续").map(m => m.content).join(" ")`).includes(SENT), "v80 附加指令：结算补票提示词不带附加内容");
    const attrTxt = ev(`(() => { const d = { persona:"性子清冷的剑修", sex:"女", bodyType:"纤细", rootGrade:"天灵根", sensitivity:"高", shame:"低", orientation:"喜欢男性" }; return buildAttrGenMessages(d, personaSourceText(d)).map(m => m.content).join(" "); })()`);
    ok(!attrTxt.includes(SENT), "v80 附加指令：按人设生成数值提示词不带附加内容");
    /* 设置面板：文本框在位且预填当前值；改值绑定走 settings.subApiExtra */
    ev(`renderApiSection()`);
    const apiHtml = document.querySelector("#sys-api").innerHTML;
    ok(apiHtml.includes('id="sys-sub-extra"') && apiHtml.includes("副 API 附加指令") && apiHtml.includes("生成委托时附加，留空则无") && apiHtml.includes(SENT), "v80 附加指令：API 设置区文本框在位（带说明小字、预填当前值）");
    /* 导出：带附加指令字段、照旧剥密钥 */
    ev(`settings.apiProfiles[0].key = "sk-secret-80";`);
    const exJson = ev(`JSON.stringify(settingsForExport(settings))`);
    ok(exJson.includes(SENT) && !exJson.includes("sk-secret-80"), "v80 附加指令：配置导出带该字段（不是密钥）、照旧剥离 API 密钥");
    ev(`settings.subApiExtra = ""; settings.apiProfiles[0].key = "sk-test";`);
    /* 源码断言：接入面只有委托三口 + 设置框与绑定 */
    const eng = fs.readFileSync(__dirname + "/../js/engine.js", "utf8");
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    ok(eng.includes("function questExtraSuffix(") && eng.includes("buildQuestGenMessages(st, wantWeekly, settings)") && eng.includes("buildQuestRefreshMessages(st, nDaily, nWeekly, settings)") && eng.includes("buildStoryQuestMessages(st, trigger, settings)"), "v80 源码：engine 附加指令后缀 + 委托三拼装口签名在位");
    ok(ui.includes("buildQuestGenMessages(st, wantWeekly, settings)") && ui.includes("buildQuestRefreshMessages(st, nD, nW, settings)") && ui.includes("buildStoryQuestMessages(st, trigger, settings)"), "v80 源码：ui 三处委托调用都把 settings 传进拼装口");
    ok(ui.includes('id="sys-sub-extra"') && ui.includes("settings.subApiExtra = sxT.value"), "v80 源码：ui 设置框与存盘绑定在位");
  }

  /* ── 26) v81：心魔劫深色配色泄漏回归——打标幂等（先撤后加）/ 劫毕必清 / 读档按真实状态 / 跨场不残留 / FX 出岔不带崩渲染 ── */
  console.log("26) v81 深色配色泄漏回归（残留标必清 / 劫中照打 / tickXinmo 真判定后回纸面 / 跨地点跨日不复活 / 读档只认当下 active / FX 抛错渲染不中断）");
  {
    const { sandbox, document } = boot();
    await arrange(sandbox, { stream: false });
    const ev = code => vm.runInContext(code, sandbox);
    const feedCls = () => document.querySelector("#story-feed").classList;
    const viewCls = () => document.querySelector("#view-story").classList;
    const wrapCls = () => document.querySelector("#story-bg-wrap").classList;

    /* 泄漏复现（圆圆 13:55 真机截图那一幕）：不在劫中，feed/view 却预先挂着
       上一劫残留的深色标——一次普通渲染必须全清回纸面 */
    ev(`state.xinmo = { active: false, targetRealm: "", turns: 0, pendingNotes: [] };`);
    document.querySelector("#story-feed").classList.add("xinmo-dark");
    document.querySelector("#view-story").classList.add("xinmo-on");
    document.querySelector("#view-story").classList.remove("paper-on");
    ev(`renderStory();`);
    ok(!feedCls().contains("xinmo-dark") && !viewCls().contains("xinmo-on") && viewCls().contains("paper-on") && wrapCls().contains("paper") && !wrapCls().contains("xinmo"),
      "v81 泄漏回归：非劫中渲染先撤残留——xinmo-dark/xinmo-on 全清、paper-on 与纸面底回位");

    /* 反向残留：劫中预挂 paper-on——渲染后必须摘净、深色三标齐 */
    ev(`state.xinmo = { active: true, targetRealm: "筑基", turns: 1, pendingNotes: [] };`);
    document.querySelector("#view-story").classList.add("paper-on");
    ev(`renderStory();`);
    ok(!viewCls().contains("paper-on") && viewCls().contains("xinmo-on") && feedCls().contains("xinmo-dark") && wrapCls().contains("xinmo"),
      "v81 泄漏回归：劫中渲染摘净 paper-on、深色三标齐（wrap xinmo / view xinmo-on / feed xinmo-dark）");

    /* 真判定链：劫中第 3 回合经 tickXinmo 判定落账（active 清零）后，
       紧接着的落账渲染必须回纸面——胜负不论，只看 active 已清 */
    ev(`state.xinmo.turns = 2; tickXinmo(state, { applied: [] }, true);`);
    ok(ev(`state.xinmo.active`) === false, "v81 判定链：tickXinmo 满 3 回合当场判定、active 清零");
    ev(`renderStory();`);
    ok(!feedCls().contains("xinmo-dark") && !viewCls().contains("xinmo-on") && viewCls().contains("paper-on") && wrapCls().contains("paper"),
      "v81 判定链：劫毕落账渲染回纸面配色（截图那一幕不再复现）");

    /* 跨地点 + 跨日：换到截图里那个地点、推进一天再渲染，残留不得复活 */
    ev(`state.location = "合欢宗 · 主峰灵眼洞天"; state.time.day += 1; renderStory();`);
    ok(!feedCls().contains("xinmo-dark") && !viewCls().contains("xinmo-on"),
      "v81 跨场：换地点跨日后渲染仍是纸面配色、无深色残留");

    /* 读档口径：只认读出存档当下的 active——劫毕档首渲染即纸面、劫中档首渲染照打深色 */
    ev(`state = ensureState(JSON.parse(JSON.stringify(state))); renderStory();`);
    ok(!feedCls().contains("xinmo-dark"), "v81 读档：劫毕档经 ensureState 读出、首渲染无深色残留");
    ev(`state.xinmo = { active: true, targetRealm: "金丹", turns: 0, pendingNotes: [] }; state = ensureState(JSON.parse(JSON.stringify(state))); renderStory();`);
    ok(feedCls().contains("xinmo-dark") && viewCls().contains("xinmo-on"), "v81 读档：劫中档读出、首渲染照打深色标（劫中深色是本分）");
    ev(`state.xinmo.active = false; renderStory();`);
    ok(!feedCls().contains("xinmo-dark") && viewCls().contains("paper-on"), "v81 读档：劫中档出劫后渲染回纸面");

    /* FX 出岔不带崩渲染：桩一个会抛错的 FX.setMood，renderStory 必须跑完
       且打标正确（旧实现里 fxSyncMood 无守卫、又排在打标之前，一抛全盘皆输） */
    const fxRes = ev(`(() => { window.FX = { setMood(){ throw new Error("fx boom"); } }; let err = ""; try{ renderStory(); }catch(e){ err = String(e && e.message || e); } delete window.FX; return err; })()`);
    ok(fxRes === "" && !feedCls().contains("xinmo-dark") && viewCls().contains("paper-on"),
      "v81 守卫：FX.setMood 抛错时 renderStory 照常跑完、配色标不错位");

    /* 源码断言：单一事实源 + 先撤后加 + 旧后段打标已撤 + fxSyncMood 守卫 */
    const ui81 = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    ok(ui81.includes("const inXinmo = !!(state.xinmo && state.xinmo.active);") && ui81.includes('classList.remove("xinmo-dark")') && ui81.includes('viewEl.classList.remove("xinmo-on", "paper-on")'),
      "v85 源码：inXinmo 单一事实源 + 打标先无条件撤除在位");
    ok(!ui81.includes("const paperOn = !(state.xinmo && state.xinmo.active);") && !ui81.includes('feed.classList.toggle("xinmo-dark"'),
      "v85 源码：旧后段二次读状态的 toggle 打标已撤除（不再有第二个判定点）");
    ok(ui81.includes("function fxSyncMood(){ try{"), "v85 源码：fxSyncMood 已加 try/catch 守卫");
  }

  /* ── 27) v82：面板体检——单份渲染 / 重渲染仍单份 / 弹窗九宫格源码 ── */
  console.log("27) v82 面板体检（宗门档案/仙府/信匣/物品卡单份渲染 + 弹窗框九宫格）");
  {
    const { sandbox, document } = boot();
    await arrange(sandbox, { stream: false });
    const ev = code => vm.runInContext(code, sandbox);
    const count = (hay, needle) => (hay.split(needle).length - 1);
    const modalHtml = () => document.querySelector("#modal-body").innerHTML;

    /* 宗门档案弹窗：开两次，标题/档案卡/按钮排恒单份 */
    ev(`openSectLore();`);
    const lore1 = modalHtml();
    ev(`openSectLore();`);
    const lore2 = modalHtml();
    ok(count(lore2, "宗门档案") >= 1 && count(lore2, 'class="m-actions"') === 1 && lore1 === lore2, "v82 宗门档案：重开两次内容一致、按钮排单份（无双份渲染）");
    ok(count(lore2, 'class="lore-head"') === 1 && count(lore2, 'class="lore-intro"') === 1, "v82 宗门档案：档案卡单份（lore-head/lore-intro 各一）");

    /* 物品卡：开两次，按钮排与流转记录单份 */
    ev(`addItem(state, { name: "抽奖券" }, "任务奖励");`);
    ev(`(() => { const it = state.inventory.find(i => i.name === "抽奖券"); openItemCard(it.iid); })();`);
    const card1 = modalHtml();
    ev(`(() => { const it = state.inventory.find(i => i.name === "抽奖券"); openItemCard(it.iid); })();`);
    const card2 = modalHtml();
    ok(count(card2, 'class="m-actions"') === 1 && count(card2, "流转记录") === 1 && card1 === card2, "v82 物品卡：重开两次内容一致、按钮排单份、在卡内（.m-actions 恒一份）");

    /* 信匣弹窗：开两次，信纸/回信区/按钮排单份 */
    ev(`state.letters = [{ id: "lt1", name: "沈清寒", date: "仙历1年正月2日", text: "见字如面。", read: true, replied: false }]; openLetter("lt1");`);
    const let1 = modalHtml();
    ev(`openLetter("lt1");`);
    const let2 = modalHtml();
    ok(count(let2, 'class="letter-body"') === 1 && count(let2, 'id="letter-reply-text"') === 1 && count(let2, 'class="m-actions"') === 1 && let1 === let2, "v82 信匣：重开两次信纸/回信区/按钮排恒单份");

    /* 仙府面板：开两次，九宫格与各文字区单份 */
    ev(`openPanel("cave");`);
    const cave1 = document.querySelector("#drawer-body").innerHTML;
    ev(`openPanel("cave");`);
    const cave2 = document.querySelector("#drawer-body").innerHTML;
    ok(count(cave2, 'class="cave-grid"') === 1 && count(cave2, "cave-cell") === 9 && count(cave2, "图鉴 · 造化") === 1 && count(cave2, "江湖传闻") === 1 && cave1 === cave2, "v82 仙府：重开两次九宫格（9 格）与文字区恒单份");

    /* 源码：弹窗已九宫格化、旧整幅拉伸规则已撤 */
    const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
    ok(css.includes('border-image:url("../assets/ui/07_system_message_popup.png") 27% 8% 16% 8% fill'), "v82 源码：.modal 改 border-image 九宫格（切片 27/8/16/8 + fill），框厚恒定不压字");
    ok(!css.includes('.modal{background:url("../assets/ui/07_system_message_popup.png") center/100% 100%'), "v82 源码：.modal 旧整幅 100% 100% 拉伸规则已撤除");
    ok(css.includes(".cave-cell{overflow:hidden}") && css.includes("#letter-reply-text{box-sizing:border-box}"), "v82 源码：仙府瓷砖防溢出 + 回信框 box-sizing 加固在位");
  }

  /* ── 28) v83：物品识别重做 ── */
  console.log("28) v83 物品识别（无关键词猜类 / 文书 / 携带栏硬闸 / 存量迁移）");
  {
    const { sandbox } = boot();
    await arrange(sandbox, { stream: false });
    const ev = code => vm.runInContext(code, sandbox);

    const noGuess = ev(`classifyItem("素女百花春宴帖", {})`);
    ok(noGuess.cat === "杂物" && noGuess.slot === "", "v83 分类：无申报的春宴帖落中性杂物（不再按「百花」猜花草）");
    const doc = ev(`classifyItem("素女百花春宴帖", { cat: "文书", tags: ["雅致"], grade: "珍品", desc: "合欢宗春宴的请柬" })`);
    ok(doc.cat === "文书" && doc.slot === "" && doc.desc.includes("请柬"), "v83 分类：AI 申报文书 → 落文书、不可穿戴、来历照申报");
    const bad = ev(`classifyItem("某件东西", { cat: "不存在的类", slot: "佩" })`);
    ok(bad.cat === "杂物" && bad.slot === "", "v83 分类：申报不合规 → 落杂物、穿戴申报不算数");
    const sword = ev(`classifyItem("青锋长剑", { cat: "法器" })`);
    ok(sword.cat === "法器" && sword.slot === "weapon", "v83 分类：法器由类别入器位（不是因为名字带剑）");

    /* 结算行：来历随结算块解析、分类落账 */
    ev(`(() => { const r = { applied: [], errors: [] }; applySettleLine(state, "物品+极北论剑帖（文书·雅致，珍品，来历：极北剑会论剑的请帖）", r); })();`);
    const lp = ev(`state.inventory.find(i => i.name === "极北论剑帖")`);
    ok(!!lp && lp.cat === "文书" && lp.slot === "" && lp.desc.includes("请帖"), "v83 结算：论剑帖按申报落文书（不再进器位）、来历入档");
    const wearTry = ev(`wearItem(state, state.inventory.find(i => i.name === "极北论剑帖").iid)`);
    ok(wearTry.ok === false && wearTry.msg.includes("文书"), "v83 硬闸：文书点穿戴被拒并给可见原因");
    ev(`(() => { const r = { applied: [], errors: [] }; applySettleLine(state, "物品+寒铁剑（法器·锋锐，珍品，来历：蜀山寒铁所铸）", r); })();`);
    /* 穿戴正路单独用新档验：本套件前段有把 Math.random 钉死的段落（宿主 Math
       被污染，后续沙箱 iid 随机后缀恒同值），同毫秒连加两件会 iid 相撞——
       与本断言无关，隔离验证 */
    const wearOk = ev(`(() => { const st2 = newGameState(JSON.parse(JSON.stringify(state.card))); addItem(st2, { name: "寒铁剑", cat: "法器" }, "测试"); const it = st2.inventory.find(i => i.name === "寒铁剑"); return wearItem(st2, it.iid); })()`);
    ok(wearOk.ok === true && wearOk.slot === "weapon", "v83 硬闸：法器可正常入器位");

    /* 存量迁移：携带栏里的花草自动卸下、误归类的帖重归文书、正经佩件不误伤 */
    const mig = ev(`(() => {
      const st = JSON.parse(JSON.stringify(state));
      st.inventory = [{ iid: "m1", name: "极北论剑帖", cat: "法器", tags: [], grade: "珍品", desc: "一件法器", count: 1, history: [] }];
      st.worn = { clothes: null, pendant: { iid: "m2", name: "流苏玉佩", cat: "饰品", tags: [], grade: "珍品", desc: "", count: 1, history: [] },
        accessory: { iid: "m3", name: "凝露草", cat: "花草", tags: [], grade: "良品", desc: "", count: 1, history: [] }, weapon: null };
      delete st.expRescaled85;
      const out = ensureState(st);
      return { inv: out.inventory, worn: out.worn };
    })()`);
    ok(mig.inv.some(i => i.name === "极北论剑帖" && i.cat === "文书"), "v83 迁移：库存论剑帖（旧误归法器）重归文书");
    ok(mig.worn.accessory === null && mig.inv.some(i => i.name === "凝露草"), "v83 迁移：携带栏里的花草自动卸回背包");
    ok(!!mig.worn.pendant && mig.worn.pendant.name === "流苏玉佩", "v83 迁移：正经佩件（流苏玉佩）仍在佩位、不误伤");

    /* 源码：关键词词典已删、协议带分类格式 */
    const data = fs.readFileSync(__dirname + "/../js/data.js", "utf8");
    const eng = fs.readFileSync(__dirname + "/../js/engine.js", "utf8");
    ok(!data.includes("const KEYWORD_CAT") && !eng.includes("KEYWORD_CAT"), "v83 源码：名字关键词词典已删除（data/engine 均无）");
    ok(data.includes("物品分类（随结算一并申报") && data.includes("文书"), "v83 源码：结算协议（锁定条目）带分类格式说明与文书类");
  }

  /* ── 29) v84：欢愉出口 ── */
  console.log("29) v84 欢愉出口（欢愉抽 / 欢愉兑换 / 累计不动）");
  {
    const { sandbox } = boot();
    await arrange(sandbox, { stream: false });
    const ev = code => vm.runInContext(code, sandbox);

    ev(`state.joy = 100; state.joyTotal = 500;`);
    const ex1 = ev(`exchangeJoy(state, "抽奖券")`);
    ok(ex1.ok === true && ev(`state.joy`) === 85 && ev(`state.joyTotal`) === 500, "v84 兑换：抽奖券扣 15 欢愉（100→85）、累计 500 不动");
    ok(ev(`state.inventory.filter(i => i.name === "抽奖券").reduce((s, i) => s + i.count, 0)`) === 1, "v84 兑换：抽奖券经发物通道入包");
    ok(ev(`state.eventLog.some(l => l.includes("欢愉兑换"))`), "v84 兑换：流水注记落 eventLog");
    const ex2 = ev(`exchangeJoy(state, "秘境改造券")`);
    ok(ex2.ok === true && ev(`state.joy`) === 45, "v84 兑换：秘境改造券扣 40（85→45）");
    ev(`state.joy = 10;`);
    const ex3 = ev(`exchangeJoy(state, "秘境改造券")`);
    ok(ex3.ok === false && ev(`state.joy`) === 10 && ev(`state.inventory.filter(i => i.name === "秘境改造券").reduce((s, i) => s + i.count, 0)`) === 1, "v84 兑换：余额不足拒绝、不扣不发");

    const lot0 = ev(`state.stats.lottery`);
    const dr = ev(`drawLottery(state, "joy")`);
    ok(dr.ok === true && ev(`state.stats.lottery`) === lot0 + 1 && ev(`state.joy`) >= 0 && ev(`state.joyTotal`) >= 500, "v84 欢愉抽：扣 10 欢愉成功发奖（奖池同券抽）、计数 +1、欢愉不为负、累计只增不减");
    ev(`state.joy = 5;`);
    const dr2 = ev(`drawLottery(state, "joy")`);
    ok(dr2.ok === false && ev(`state.joy`) === 5, "v84 欢愉抽：余额不足（5<10）拒绝、余额原样");
    const dr3 = ev(`drawLottery(state)`);
    ok(dr3.ok === true && ev(`state.inventory.filter(i => i.name === "抽奖券").reduce((s, i) => s + i.count, 0)`) === 0, "v84 券抽：默认路径照旧优先耗券（兑换来的券被耗掉）");

    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    ok(ui.includes('data-act="draw-joy"') && ui.includes('data-act="joy-buy"') && ui.includes("欢愉兑换"), "v84 源码：抽奖面欢愉抽钮 + 商城欢愉兑换区在位");
  }

  /* ── 30) v85：成长数值重做 ── */
  console.log("30) v85 成长数值（经验上限/资质倍率/起步境界/年龄/属性成长）");
  {
    const { sandbox } = boot();
    await arrange(sandbox, { stream: false });
    const ev = code => vm.runInContext(code, sandbox);

    ok(ev(`expMaxFor(0,0)`) === 240 && ev(`expMaxFor(0,2)`) === 440 && ev(`expMaxFor(0,0)+expMaxFor(0,1)+expMaxFor(0,2)`) === 1020, "v85 经验：炼气整境 1020（240/340/440）");
    ok(ev(`expMaxFor(1,0)+expMaxFor(1,1)+expMaxFor(1,2)`) === 1560 && ev(`expMaxFor(2,0)+expMaxFor(2,1)+expMaxFor(2,2)`) === 2100, "v85 经验：筑基整境 1560、金丹整境 2100");
    const mult = q => ev(`(() => { state.card.attrs["资质"] = ${q}; return expGainMult(state); })()`);
    ok(Math.abs(mult(36) - 1.10) < 0.01 && Math.abs(mult(55) - 1.42) < 0.01 && Math.abs(mult(78) - 1.80) < 0.01 && Math.abs(mult(90) - 2.00) < 0.01, "v85 倍率：资质 36→×1.10 / 55→×1.42 / 78→×1.80 / 90→×2.00");

    /* 起步境界：默认映射 + AI 建议钳制 + 解析新格式 */
    ok(ev(`startRealmDefault("天灵根")`) === 2 && ev(`startRealmDefault("单灵根")`) === 1 && ev(`startRealmDefault("五灵根")`) === 0, "v85 起步：默认映射 天/混沌=炼气后期、单/双=炼气中期、三四五=炼气初期");
    ok(ev(`clampStartRealm("五灵根", 3)`) === 1 && ev(`clampStartRealm("天灵根", 0)`) === 1 && ev(`clampStartRealm("双灵根", 2)`) === 2, "v85 起步：区间钳制（五灵根最高炼气中期、天灵根最低炼气中期）");
    const sr = ev(`parseAiStartRealm('{"attrs":{},"startRealm":"筑基初期","reason":"自幼家学渊源深厚"}', { rootGrade: "五灵根" })`);
    ok(!!sr && sr.lin === 1 && sr.text === "炼气中期" && sr.reason.includes("家学"), "v85 起步解析：五灵根建议筑基初期超界 → 夹回炼气中期、理由保留");
    const sr2 = ev(`parseAiStartRealm('{"attrs":{},"startRealm":"炼气后期","reason":"自幼修炼"}', { rootGrade: "天灵根" })`);
    ok(!!sr2 && sr2.lin === 2 && sr2.text === "炼气后期", "v85 起步解析：区间内建议原样采纳");
    const nested = ev(`parseAiAttrs('{"attrs":{"容貌":88,"资质":80},"startRealm":"炼气后期","reason":"x"}', { rootGrade: "天灵根", sensitivity: "高", bodyType: "纤细", shame: "低" })`);
    ok(!!nested && nested["容貌"] === 88, "v85 解析：新格式 attrs 嵌套照常抠出并钳制");
    const stNew = ev(`(() => { const c = JSON.parse(JSON.stringify(${JSON.stringify({ name: "测", route: "disciple", sect: "青云宗", sex: "女", rootGrade: "天灵根", rootAttr: ["金"], physique: "凡体", attrs: {} })})); const s = newGameState(c); return s.realmIdx * 3 + s.stageIdx; })()`);
    ok(stNew === 2, "v85 起步：无建议建角 → 天灵根默认炼气后期落 state");
    const stNew2 = ev(`(() => { const c = JSON.parse(JSON.stringify(${JSON.stringify({ name: "测", route: "disciple", sect: "青云宗", sex: "女", rootGrade: "天灵根", rootAttr: ["金"], physique: "凡体", attrs: {}, startRealmLin: 3 })})); const s = newGameState(c); return [s.realmIdx, s.stageIdx]; })()`);
    ok(stNew2[0] === 1 && stNew2[1] === 0, "v85 起步：AI 建议筑基初期（区间内）落 state");

    /* 年龄：派生增长 / 留空不显示 */
    ok(ev(`(() => { const c = JSON.parse(JSON.stringify(${JSON.stringify({ name: "测", route: "disciple", sect: "青云宗", sex: "女", rootGrade: "双灵根", rootAttr: ["金"], physique: "凡体", attrs: {}, age: 20 })})); const s = newGameState(c); const a1 = currentAge(s); s.time.year = 5; return [a1, currentAge(s)]; })()`).join() === "20,24", "v85 年龄：填 20 → 开局 20 岁、仙历 +4 年自动长到 24（派生不落死值）");
    ok(ev(`(() => { const c = JSON.parse(JSON.stringify(${JSON.stringify({ name: "测", route: "master", sect: "青云宗", sex: "女", rootGrade: "天灵根", rootAttr: ["金"], physique: "凡体", attrs: {} })})); return currentAge(newGameState(c)); })()`) === null, "v85 年龄：留空 → currentAge 为 null（角色页不显示年龄行）");

    /* 属性成长行：解析/钳制/验名 + 突破洗礼 */
    ev(`state.card.attrs["敏感"] = 50;`);
    const ar = ev(`(() => { const r = { applied: [], errors: [] }; applySettleLine(state, "属性+敏感 9", r); return { v: state.card.attrs["敏感"], applied: r.applied }; })()`);
    ok(ar.v === 53 && ar.applied.some(s => s.includes("敏感")), "v85 属性行：+9 被钳到 +3（50→53）、注记可见");
    const ar2 = ev(`(() => { const r = { applied: [], errors: [] }; applySettleLine(state, "属性+不存在 2", r); return r.errors.length; })()`);
    ok(ar2 === 1, "v85 属性行：不存在的属性名被拒（记错误行）");
    ev(`state.card.attrs["灵力"] = 50; state.card.attrs["资质"] = 50;`);
    ev(`onMajorBreakthrough(state, null);`);
    ok(ev(`state.card.attrs["灵力"]`) === 53 && ev(`state.card.attrs["资质"]`) === 51, "v85 突破洗礼：灵力 +3、资质 +1");

    /* 老档 exp 折算：占比不变、只折一次 */
    const mig = ev(`(() => { const st = JSON.parse(JSON.stringify(state)); st.realmIdx = 0; st.stageIdx = 0; st.exp = 60; delete st.expRescaled85; const s1 = ensureState(st); const a = s1.exp; const b = ensureState(JSON.parse(JSON.stringify(s1))).exp; return [a, b]; })()`);
    ok(mig[0] === 120 && mig[1] === 120, "v85 迁移：老档 exp 60/120（旧上限）→ 120/240（新上限，占比 50% 不变）、不重复折算");

    /* 首幕衔接：快照含境界+十维+起步来历、首幕指令点明照快照演 */
    ev(`state.card.startRealmReason = "自幼家学渊源深厚";`);
    const snap = ev(`buildStateSnapshot(state)`);
    ok(snap.includes("境界：") && snap.includes("敏感") && snap.includes("起步来历") && snap.includes("自幼家学渊源深厚"), "v85 快照：境界 + 十维 + 起步来历一并注入");
    const dir = ev(`openingDirectiveFor(state)`);
    ok(dir.includes("状态快照") && dir.includes("不许写成刚摸门槛的新人"), "v85 首幕：入门记指令点明照快照境界与来历演（起步高不许写成新人）");
    const msgs = ev(`assembleMessages(settings, state, "继续")`);
    const allMsg = msgs.map(m => m.content).join("\n");
    ok(allMsg.includes("十维：") && allMsg.includes("境界：") && allMsg.includes("起步来历"), "v85 首幕衔接：组装后的请求体含境界、十维数值与起步来历（全经快照）");
  }

  /* ── 31) v86 对齐两修（引言左线钉规 / 带环按钮九宫格） ── */
  console.log("31) v86 对齐两修（引言左线 / 带环按钮金环归正）");
  {
    const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    /* 引言左线：四区引言同为裸 .hint、无横向内联偏移；钉规在位 */
    ok(css.includes(".drawer-body .hint{margin-left:0;margin-right:0;padding-left:0}"), "v86 引言左线：.drawer-body .hint 横向边距钉规在位");
    ok(ui.includes('if(!list.length) return `<p class="hint">四海风平'), "v86 引言左线：传闻空引言为裸 .hint（与各区同式同线）");
    ok(ui.includes('if(!list.length) return `<p class="hint">信匣尚空'), "v86 引言左线：信匣空引言为裸 .hint");
    ok(ui.includes('if(!list.length) return `<p class="hint">尚无留影'), "v86 引言左线：名场面空引言为裸 .hint");
    ok(ui.includes('`<p class="hint">尚无录册'), "v86 引言左线：图鉴空引言为裸 .hint");
    /* 带环按钮：九宫格切片与恒定边框厚在位 */
    ok(css.includes('.btn-ok{border-image:url("../assets/ui/btn_confirm_a.png") 0 40 0 120 fill}'), "v86 金环：btn-ok 改九宫格切片（左 120 环幅 / 右 40 收尾）");
    ok(css.includes('.btn-cancel{border-image:url("../assets/ui/btn_cancel_a.png") 0 40 0 120 fill}'), "v86 金环：btn-cancel 改九宫格切片");
    ok(css.includes("border-width:0 13px 0 36px"), "v86 金环：边框厚恒定（左 36 / 右 13），环不随钮宽拉伸");
    ok(css.includes(".modal .m-actions .btn-ok,.modal .m-actions .btn-cancel{padding:8px 4px"), "v86 金环：弹窗按钮排内距以高特异性压回（不再被 .m-actions button 的 10px 吃掉左距）");
    const v86css = css.slice(css.indexOf("v86 · 对齐两修"));
    ok(!v86css.includes("center/100% 100%"), "v86 金环：v86 段内再无整图 center/100% 100% 拉伸背景");
    /* 算术：环近正圆（横/纵缩放差 ≤8%）、文字起点越过环右缘、窄屏双钮四字标签放得下 */
    const sx = 36 / 120, sy = 47 / 148;
    ok(Math.abs(sx - sy) / sy <= 0.08, `v86 金环算术：横向缩放 ${sx.toFixed(3)} 与纵向 ${sy.toFixed(3)} 相差 ≤8%（环近正圆）`);
    ok(36 + 4 > 36 * 118 / 120, "v86 金环算术：文字起点（边框 36 + 内距 4 = 40px）越过环右缘（≈35.4px），首字不被压");
    const btnW = (Math.min(0.9 * 360, 400) - 84 - 9) / 2;
    ok(btnW - 36 - 13 - 8 >= 4 * 14.4, `v86 金环算术：360 宽视口双钮（每钮 ${btnW.toFixed(1)}px）文字区 ≥ 四字标签（57.6px），不换行不撑高`);
    /* 长标签弹窗（去填 API 设置）改纵排全宽 */
    ok(ui.includes('<div class="m-actions stack"><button class="btn-cancel" data-close>先逛逛</button>'), "v86 金环：API 引导弹窗按钮纵排全宽（长标签不再挤双钮）");
    ok(css.includes(".m-actions.stack{flex-direction:column}"), "v86 金环：.m-actions.stack 纵排规则在位");
  }

  /* ── 32) 游离异步异常清点 ── */
  console.log("32) 游离异步异常");
  await new Promise(r => setTimeout(r, 30));
  ok(!strayErrors.some(e => e.includes("is not defined")), `无游离 ReferenceError（收集到 ${strayErrors.length} 条游离异常，均非未定义引用）`);

  console.log(`\n冒烟测试：${pass} 过 / ${fail} 败`);
  process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error("冒烟测试自身崩溃：", e); process.exitCode = 1; });
