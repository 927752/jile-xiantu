// v57 流式主剧情自检：桩 fetch + 假时钟，加载真实的 data/state/engine.js
// 验：流式拼文与落账 / 非 SSE 回退 / 静默超时 / 中途块不外泄 / 开关与请求体 /
//     手动停止 / v55 心魔与 v56 结算归一化不回退
const fs = require("fs");
const vm = require("vm");

const LB = String.fromCharCode(0x3010), RB = String.fromCharCode(0x3011);

/* ---------- 假时钟（engine 的 setTimeout 全部走它，静默超时可秒级驱动） ---------- */
function makeClock() {
  let now = 0, seq = 1;
  const timers = new Map();
  const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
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

/* ---------- 装配沙箱 ---------- */
function boot() {
  const clock = makeClock();
  const sandbox = {
    console: { log() {}, info() {}, warn() {}, error() {} },
    localStorage: makeLS(),
    window: { matchMedia: () => ({ matches: false }) },
    navigator: {},
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    TextDecoder, TextEncoder, AbortController, Promise, JSON, Math, Date, Object, Array, String, Number, Boolean, Error, TypeError, RegExp, Set, Map, isFinite, Number,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of ["data.js", "state.js", "engine.js"]) {
    vm.runInContext(fs.readFileSync(__dirname + "/../js/" + f, "utf8"), sandbox, { filename: f });
  }
  sandbox.settings = {
    apiProfiles: [{ id: "m", name: "主", base: "https://api.example.com/v1", key: "sk-test", model: "test-model" }],
    activeProfileId: "m", mainApiId: "m", subApiId: "",
    worldbook: [], preset: [], streamStory: true, xinmoBase: 40,
  };
  return { sandbox, clock };
}

/* ---------- 桩响应 ---------- */
const enc = new TextEncoder();
function sseBytes(text, sliceSize) {
  const bytes = enc.encode(text);
  const out = [];
  for (let i = 0; i < bytes.length; i += sliceSize) out.push(bytes.slice(i, i + sliceSize));
  return out;
}
function sseResponse(byteChunks) {
  let i = 0;
  return {
    ok: true, status: 200,
    headers: { get: k => (/content-type/i.test(k) ? "text/event-stream; charset=utf-8" : null) },
    body: {
      getReader: () => ({
        read: async () => (i < byteChunks.length ? { done: false, value: byteChunks[i++] } : { done: true, value: undefined }),
        cancel: async () => {},
      }),
    },
    text: async () => { throw new Error("SSE 响应不该走 text()"); },
    json: async () => { throw new Error("SSE 响应不该走 json()"); },
  };
}
function hangResponse(getSignal) {
  return {
    ok: true, status: 200,
    headers: { get: k => (/content-type/i.test(k) ? "text/event-stream" : null) },
    body: {
      getReader: () => ({
        read: () => new Promise((_, rej) => {
          const sig = getSignal();
          const onAbort = () => { const e = new Error("The operation was aborted"); e.name = "AbortError"; rej(e); };
          if (sig && sig.aborted) return onAbort();
          if (sig) sig.addEventListener("abort", onAbort);
        }),
        cancel: async () => {},
      }),
    },
    text: async () => "", json: async () => ({}),
  };
}
function jsonResponse(obj) {
  return {
    ok: true, status: 200,
    headers: { get: k => (/content-type/i.test(k) ? "application/json" : null) },
    body: null,
    text: async () => JSON.stringify(obj),
    json: async () => obj,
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

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }

const PROSE = "青云山门前，云雾初散。\n林晚舟按剑而立，望向石阶尽头。";
const FULL = PROSE + "\n" + LB + "心声" + RB + "\n守山弟子：这位师妹的剑意好生凌厉。\n" + LB + "/心声" + RB + "\n"
  + LB + "结算" + RB + "\n修为+30\n灵石+50\n" + LB + "/结算" + RB + "\n"
  + LB + "选项" + RB + "\n上前见礼\n绕道而行\n" + LB + "/选项" + RB;
const CARD = { name: "林晚舟", route: "disciple", sect: "青云宗", sex: "女", attrs: { "道心": 60, "资质": 55 } };

(async () => {
  /* ── 1) 正常分块流：拼文逐字一致 + 中途不外泄 + 落账与非流式一致 ── */
  console.log("1) SSE 分块流（字节级乱切，含标记中途断裂）");
  {
    const { sandbox } = boot();
    const bodies = [];
    sandbox.fetch = async (url, opts) => { bodies.push(JSON.parse(opts.body)); return sseResponse(sseBytes(sseTextOf(FULL, 5), 13)); };
    const snaps = [];
    const raw = await sandbox.callLLMStream(sandbox.settings, [{ role: "user", content: "走" }], t => snaps.push(sandbox.streamVisibleText(t)), null);
    ok(raw === FULL, "流式拼出的全文与原文逐字一致");
    ok(bodies.length === 1 && bodies[0].stream === true, "请求体带 stream:true");
    ok(snaps.length > 3, `中途回调多次（${snaps.length} 次）`);
    const leak = snaps.find(s => s.includes("修为+50") || s.includes("修为+30") || s.includes("上前见礼") || s.includes("守山弟子") || s.includes(LB));
    ok(!leak, "任何一帧预览都不含结算/选项/心声内容与块标记");
    ok(snaps[snaps.length - 1] === PROSE, "最后一帧预览恰为纯正文");
    /* 落账一致：同一全文，流式返回值 vs 非流式 callLLM 返回值，分别落账比对 */
    sandbox.fetch = async () => jsonResponse({ choices: [{ message: { content: FULL } }] });
    const raw2 = await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "走" }]);
    const stA = sandbox.newGameState(JSON.parse(JSON.stringify(CARD)));
    const stB = sandbox.newGameState(JSON.parse(JSON.stringify(CARD)));
    const pA = sandbox.parseAndApplySettlement(stA, raw);
    const pB = sandbox.parseAndApplySettlement(stB, raw2);
    const pick = (st, p) => JSON.stringify({ exp: st.exp, stone: st.stone, text: p.text, choices: p.choices, applied: p.applied, errors: p.errors, hearts: st.heartVoices });
    ok(pick(stA, pA) === pick(stB, pB), "流式与非流式落账结果完全一致");
    ok(stA.exp > 0 && stA.stone === 150, `结算数值入账（修为 ${stA.exp} / 灵石 ${stA.stone}）`);
  }

  /* ── 2) 非 SSE 响应：回退整段读取 ── */
  console.log("2) 接口不给流（整段 JSON）时自动回退");
  {
    const { sandbox } = boot();
    sandbox.fetch = async () => jsonResponse({ choices: [{ message: { content: FULL } }] });
    const seen = [];
    const raw = await sandbox.callLLMStream(sandbox.settings, [{ role: "user", content: "走" }], t => seen.push(t), null);
    ok(raw === FULL, "回退路径返回全文");
    ok(seen.length === 1 && seen[0] === FULL, "onText 一次性喂全文（玩家无感）");
  }

  /* ── 3) 静默超时：45 秒无新块 → 中止 + 重试 1 次 + 友好报错 ── */
  console.log("3) 静默超时（假时钟驱动）");
  {
    const { sandbox, clock } = boot();
    let calls = 0, lastSignal = null;
    sandbox.fetch = async (url, opts) => { calls++; lastSignal = opts.signal; return hangResponse(() => lastSignal); };
    let settled = null;
    const prom = sandbox.callLLMStream(sandbox.settings, [{ role: "user", content: "走" }], () => {}, null)
      .then(v => { settled = { v }; }, e => { settled = { e }; });
    for (let i = 0; i < 200 && !settled; i++) await clock.tick(1000);
    await prom;
    ok(!!(settled && settled.e), "挂死流最终失败（未无限等下去）");
    ok(settled && settled.e && /45 秒无新内容/.test(settled.e.message), "报错为静默超时口径：" + (settled && settled.e && settled.e.message));
    ok(calls === 2, `自动重试 1 次（共 ${calls} 次请求）`);
  }

  /* ── 4) streamVisibleText 单元 ── */
  console.log("4) 流式可见正文剥离");
  {
    const { sandbox } = boot();
    const v = sandbox.streamVisibleText;
    ok(v("正文" + LB + "结") === "正文", "半截标记「【结」被截掉");
    ok(v("正文" + LB + "结算" + RB + "\n修为+30") === "正文", "完整结算块起截断");
    ok(v("正文\n\n第二段") === "正文\n\n第二段", "无块正文原样");
    ok(v("正文" + LB + "设定集" + RB + "云云") === "正文" + LB + "设定集" + RB + "云云", "正文里的其他括号不误伤");
    ok(v("") === "", "空串安全");
  }

  /* ── 5) 开关与请求体口径 ── */
  console.log("5) settings.streamStory 默认/保真 + 非流式请求不带 stream");
  {
    const { sandbox } = boot();
    const s1 = sandbox.loadSettings();
    ok(s1.streamStory === true, "全新设置默认开");
    sandbox.localStorage.setItem("jlt_settings_v1", JSON.stringify({ apiProfiles: [], activeProfileId: "", worldbook: [], preset: [], streamStory: false }));
    const s2 = sandbox.loadSettings();
    ok(s2.streamStory === false, "老设置里关着的保持关（不被默认值顶掉）");
    let body = null;
    sandbox.fetch = async (url, opts) => { body = JSON.parse(opts.body); return jsonResponse({ choices: [{ message: { content: "好" } }] }); };
    await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "走" }]);
    ok(body && body.stream === undefined, "非流式 callLLM 请求体不带 stream 字段（杂活/关开关路径原样）");
    /* ui 分支为源码断言（ui.js 需 DOM，沿用历轮口径） */
    const uiSrc = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    ok(/settings\.streamStory !== false/.test(uiSrc) && /callLLMStream\(/.test(uiSrc), "ui.doTurn 按 streamStory 开关分流（源码断言）");
  }

  /* ── 6) 手动停止：不重试、立即失败 ── */
  console.log("6) 玩家手动停止");
  {
    const { sandbox, clock } = boot();
    let calls = 0, lastSignal = null;
    const first = "data: " + JSON.stringify({ choices: [{ delta: { content: "正文开头。" } }] }) + "\n\n";
    sandbox.fetch = async (url, opts) => {
      calls++; lastSignal = opts.signal;
      let n = 0;
      return {
        ok: true, status: 200,
        headers: { get: k => (/content-type/i.test(k) ? "text/event-stream" : null) },
        body: {
          getReader: () => ({
            read: () => {
              if (n++ === 0) return Promise.resolve({ done: false, value: enc.encode(first) });
              return new Promise((_, rej) => {
                const onAbort = () => { const e = new Error("The operation was aborted"); e.name = "AbortError"; rej(e); };
                if (lastSignal.aborted) return onAbort();
                lastSignal.addEventListener("abort", onAbort);
              });
            },
            cancel: async () => {},
          }),
        },
        text: async () => "", json: async () => ({}),
      };
    };
    const ctl = sandbox.makeStreamControl();
    let got = "";
    let settled = null;
    const prom = sandbox.callLLMStream(sandbox.settings, [{ role: "user", content: "走" }], t => { got = t; }, ctl)
      .then(v => { settled = { v }; }, e => { settled = { e }; });
    await clock.flush();
    ok(got === "正文开头。", "停止前已收到首段");
    ctl.abort();
    for (let i = 0; i < 50 && !settled; i++) await clock.tick(100);
    await prom;
    ok(!!(settled && settled.e && settled.e.userAborted), "中止后以「已停止生成」失败");
    ok(calls === 1, "手动停止不重试");
  }

  /* ── 7) v55 心魔 / v56 归一化回归 ── */
  console.log("7) v55 心魔胜率与 v56 结算行归一化不回退");
  {
    const { sandbox } = boot();
    const st = sandbox.newGameState(JSON.parse(JSON.stringify(CARD)));
    sandbox.settings.xinmoBase = 40;
    ok(sandbox.xinmoWinRate(st) === 50, "道心 60 + 基础 40 → 胜率 50%");
    st.card.attrs["道心"] = 90;
    ok(sandbox.xinmoWinRate(st) === 80, "道心 90 → 80%");
    st.card.attrs["道心"] = 10;
    ok(sandbox.xinmoWinRate(st) === 5, "道心 10 → 钳到 5%");
    ok(sandbox.normalizeSettleLine("修为：+30") === "修为+30", "v56：全角冒号归一");
    ok(sandbox.normalizeSettleLine("灵石＋50") === "灵石+50", "v56：全角加号归一");
    ok(sandbox.normalizeSettleLine("好感：张三－5") === "好感：张三-5", "v56：好感行全角减号归一");
    const st2 = sandbox.newGameState(JSON.parse(JSON.stringify(CARD)));
    const p = sandbox.parseAndApplySettlement(st2, "正文。\n" + LB + "结算" + RB + "\n修为：+30\n灵石＋50\n" + LB + "/结算" + RB);
    ok(st2.exp > 0 && st2.stone === 150 && p.errors.length === 0, "v56：全角结算行照常落账无误报");
  }

  console.log(`\n结果：${pass} 通过，${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("测试异常：", e); process.exit(1); });
