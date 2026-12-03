// v58 热修自检：API 配置判定 / 发送前快速失败 / 报错玩家可读 / ui 拦截与守卫源码断言
// 背景（真机录屏实证）：玩家已配好 DeepSeek（单配置、地址+模型+Key 齐全、已选中），
// 回合发出后无字无报错、界面像卡死。本检覆盖：
//   1) 「单配置齐全已选中」确切形态下 pickApi/hasApi 正确、callLLM 打到正确 URL 与模型；
//   2) 地址没填/格式不对/密钥没填——发请求前快速失败且 fetch 一次都不调；
//   3) HTTP 400/401 与「回了一页 HTML」都翻成玩家可读原因、且不做无谓重试；
//   4) ui.js 源码断言：未接入拦截在 sending 置位之前、压快照在 try 之内、
//      等待卡在流内、失败 note 留痕、rerollTurn 先查 API、引导卡防陈旧。
const fs = require("fs");
const vm = require("vm");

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
function makeLS(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: k => (m.has(k) ? m.get(String(k)) : null),
    setItem: (k, v) => m.set(String(k), String(v)),
    removeItem: k => m.delete(String(k)),
  };
}
function boot(settings) {
  const clock = makeClock();
  const sandbox = {
    console: { log() {}, info() {}, warn() {}, error() {} },
    localStorage: makeLS(),
    window: { matchMedia: () => ({ matches: false }) },
    navigator: {},
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    TextDecoder, TextEncoder, AbortController, Promise, JSON, Math, Date, Object, Array, String, Number, Boolean, Error, TypeError, RegExp, Set, Map, isFinite,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of ["data.js", "state.js", "engine.js"]) {
    vm.runInContext(fs.readFileSync(__dirname + "/../js/" + f, "utf8"), sandbox, { filename: f });
  }
  sandbox.settings = settings;
  return { sandbox, clock };
}
/* 录屏里的确切形态：单个 DeepSeek 配置，地址/模型/Key 齐全，单选已选中 */
const DS_SETTINGS = () => ({
  apiProfiles: [{ id: "p1", name: "DeepSeek", base: "https://api.deepseek.com/v1", key: "sk-test-key", model: "deepseek-flash" }],
  activeProfileId: "p1", mainApiId: "p1", subApiId: "",
  worldbook: [], preset: [], streamStory: true, xinmoBase: 40,
});
function jsonRes(status, obj) {
  return {
    ok: status >= 200 && status < 300, status,
    headers: { get: k => (/content-type/i.test(k) ? "application/json" : null) },
    body: null,
    text: async () => (typeof obj === "string" ? obj : JSON.stringify(obj)),
    json: async () => (typeof obj === "string" ? {} : obj),
  };
}
const GOOD = { choices: [{ message: { content: "山门前云雾初散。" } }] };

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }

(async () => {
  /* ── 1) 单配置齐全已选中：pickApi/hasApi 正确，请求打到正确 URL 与模型 ── */
  console.log("1) 单配置（DeepSeek 形态）判定与请求");
  {
    const { sandbox } = boot(DS_SETTINGS());
    ok(sandbox.hasApi(sandbox.settings) === true, "hasApi 为真（填了不判无 API）");
    const p = sandbox.pickApi(sandbox.settings, "main");
    ok(p && p.model === "deepseek-flash" && p.base === "https://api.deepseek.com/v1", "pickApi(main)  picked 到该配置");
    let seen = null;
    sandbox.fetch = async (url, opt) => { seen = { url, body: JSON.parse(opt.body) }; return jsonRes(200, GOOD); };
    const out = await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "四处张望" }]);
    ok(out === "山门前云雾初散。", "callLLM 正常返回正文");
    ok(seen && seen.url === "https://api.deepseek.com/v1/chat/completions", "请求 URL = 地址 + /chat/completions");
    ok(seen && seen.body.model === "deepseek-flash", "请求体模型名原样带上");
    /* 变体：mainApiId 空着、只有 activeProfileId 选中——照样 picked */
    const s2 = DS_SETTINGS(); s2.mainApiId = "";
    const b2 = boot(s2);
    ok(b2.sandbox.hasApi(b2.sandbox.settings) === true, "mainApiId 空、active 选中时 hasApi 仍为真");
    /* 变体：两个 id 都空——回退第一个配置 */
    const s3 = DS_SETTINGS(); s3.mainApiId = ""; s3.activeProfileId = "";
    const b3 = boot(s3);
    ok(b3.sandbox.hasApi(b3.sandbox.settings) === true, "两个 id 都空时回退首个配置");
    /* 全空：没有配置 */
    const b4 = boot({ apiProfiles: [], activeProfileId: "", mainApiId: "", subApiId: "" });
    ok(b4.sandbox.hasApi(b4.sandbox.settings) === false, "零配置时 hasApi 为假");
  }

  /* ── 2) 配置不全：发请求前快速失败，fetch 一次不调 ── */
  console.log("2) 配置不全快速失败");
  {
    const cases = [
      ["地址没填", s => { s.apiProfiles[0].base = ""; }, /接口地址还没填/],
      ["地址缺 https 开头", s => { s.apiProfiles[0].base = "api.deepseek.com/v1"; }, /接口地址不对/],
      ["密钥没填", s => { s.apiProfiles[0].key = ""; }, /密钥还没填/],
    ];
    for (const [name, mutate, re] of cases) {
      const s = DS_SETTINGS(); mutate(s);
      const { sandbox } = boot(s);
      let calls = 0;
      sandbox.fetch = async () => { calls++; return jsonRes(200, GOOD); };
      let err = null;
      try { await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "x" }]); } catch (e) { err = e; }
      ok(!!err && re.test(err.message) && calls === 0, `非流式·${name}：可读报错且未发请求`);
      err = null; calls = 0;
      try { await sandbox.callLLMStream(sandbox.settings, [{ role: "user", content: "x" }], () => {}); } catch (e) { err = e; }
      ok(!!err && re.test(err.message) && calls === 0, `流式·${name}：可读报错且未发请求`);
    }
    /* 零配置：callLLM 直接报「尚未接入模型」 */
    const { sandbox } = boot({ apiProfiles: [], activeProfileId: "", mainApiId: "", subApiId: "" });
    let err = null;
    try { await sandbox.callLLM(sandbox.settings, []); } catch (e) { err = e; }
    ok(!!err && /尚未接入模型/.test(err.message), "零配置：callLLM 报「尚未接入模型」");
  }

  /* ── 3) HTTP 错误与 HTML 响应：可读原因、不无谓重试 ── */
  console.log("3) 报错可读化");
  {
    const { sandbox } = boot(DS_SETTINGS());
    let calls = 0;
    sandbox.fetch = async () => { calls++; return jsonRes(400, { error: { message: "model 'deepseek-flash' does not exist" } }); };
    let err = null;
    try { await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "x" }]); } catch (e) { err = e; }
    ok(!!err && /400/.test(err.message) && /模型名或参数可能不对/.test(err.message), "400 翻成人话（模型名可能不对）");
    ok(!!err && /does not exist/.test(err.message), "400 带上接口原话");
    ok(calls === 1, "400 不重试（重试也不会变好）");
  }
  {
    const { sandbox } = boot(DS_SETTINGS());
    sandbox.fetch = async () => jsonRes(401, { error: { message: "Authentication Fails" } });
    let err = null;
    try { await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "x" }]); } catch (e) { err = e; }
    ok(!!err && /401/.test(err.message) && /密钥/.test(err.message), "401 翻成人话（密钥问题）");
  }
  {
    /* 地址填错打到网页：200 + 一页 HTML——快速失败且不重试 */
    const { sandbox, clock } = boot(DS_SETTINGS());
    let calls = 0;
    sandbox.fetch = async () => { calls++; return jsonRes(200, "<html><head><title>某网站</title></head><body>首页</body></html>"); };
    let err = null;
    const pr = sandbox.callLLM(sandbox.settings, [{ role: "user", content: "x" }]).catch(e => { err = e; });
    await clock.tick(3000); await pr;
    ok(!!err && /不是模型响应/.test(err.message), "回了 HTML：报「不是模型响应」");
    ok(calls === 1, "回了 HTML：不重试、不干等");
    /* 流式同路径（非 SSE 回退读整段） */
    const b2 = boot(DS_SETTINGS());
    b2.sandbox.fetch = async () => jsonRes(200, "<html><body>首页</body></html>");
    err = null;
    try { await b2.sandbox.callLLMStream(b2.sandbox.settings, [{ role: "user", content: "x" }], () => {}); } catch (e) { err = e; }
    ok(!!err && /不是模型响应/.test(err.message), "流式回了 HTML：同样可读报错");
    /* 流式 400 */
    const b3 = boot(DS_SETTINGS());
    b3.sandbox.fetch = async () => jsonRes(400, { error: { message: "bad model" } });
    err = null;
    try { await b3.sandbox.callLLMStream(b3.sandbox.settings, [{ role: "user", content: "x" }], () => {}); } catch (e) { err = e; }
    ok(!!err && /400/.test(err.message) && /模型名或参数可能不对/.test(err.message), "流式 400：同样翻成人话");
  }

  /* ── 4) ui.js 源码断言：拦截顺序 / 守卫 / 等待卡 / 失败留痕 / 防陈旧 ── */
  console.log("4) ui.js 源码断言");
  {
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    const doTurnSrc = ui.slice(ui.indexOf("async function doTurn"), ui.indexOf("/* ─────────── v16"));
    ok(doTurnSrc.indexOf("openApiMissingPrompt(); return") >= 0
      && doTurnSrc.indexOf("openApiMissingPrompt(); return") < doTurnSrc.indexOf("sending = true"),
      "未接入拦截在 sending 置位之前（不产生玩家回合卡）");
    ok(doTurnSrc.indexOf("pushSnapshot(st); snapPushed = true") > doTurnSrc.indexOf("sending = true")
      && doTurnSrc.indexOf("try{", doTurnSrc.indexOf("sending = true")) < doTurnSrc.indexOf("pushSnapshot(st); snapPushed = true")
      && doTurnSrc.indexOf("try{", doTurnSrc.indexOf("sending = true")) > 0,
      "压快照在 try 之内（置位段抛错也走 finally 释放）");
    ok(doTurnSrc.includes("wait-turn") && doTurnSrc.includes("正在落笔"), "等待卡挂进剧情流（流式/非流式共用）");
    ok(!doTurnSrc.includes('$("#loading").classList.remove("hidden")'), "doTurn 不再亮全屏加载幕（停止钮不再被盖住）");
    ok(doTurnSrc.includes("这一回合没能写出来") && doTurnSrc.includes("turnErrText(e)"), "失败在剧情流留 note 且原因经人话归一化");
    ok(/finally\{[\s\S]*?sending = false/.test(doTurnSrc), "finally 释放 sending 守卫");
    const rr = ui.slice(ui.indexOf("function rerollTurn"), ui.indexOf("function rerollTurn") + 700);
    ok(rr.indexOf("hasApi(settings)") >= 0 && rr.indexOf("hasApi(settings)") < rr.indexOf("popSnapshot"), "rerollTurn 先查 API 再动快照");
    /* v59 口径更新（圆圆定版，取代 v58 的「已接通」版面）：guide 条目在已配 API 时整条跳过不渲染 */
    ok(ui.includes('if(hasApi(settings)) return "";') && !ui.includes("guide-done") && !ui.includes("仙途已启</span>"), "引导卡配好 API 后整条不渲染（v59 口径）");
    ok(ui.includes("data-goto-api") && ui.includes('openPanel("system")'), "拦截弹窗带直达 API 设置的按钮");
    ok(ui.includes("function turnErrText"), "turnErrText 归一化函数在位");
  }

  console.log(`\n结果：${pass} 通过，${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("测试异常：", e); process.exit(1); });
