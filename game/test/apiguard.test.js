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

  /* ── 5) v64：主 API usage 落账（缓存命中）与显示口径 ── */
  console.log("5) v64 缓存命中落账与显示");
  {
    const sseRes = text => {
      const bytes = new TextEncoder().encode(text);
      let sent = false;
      return {
        ok: true, status: 200,
        headers: { get: k => (/content-type/i.test(k) ? "text/event-stream; charset=utf-8" : null) },
        body: { getReader: () => ({
          read: async () => { if (sent) return { done: true, value: undefined }; sent = true; return { done: false, value: bytes }; },
          cancel: async () => {},
        }) },
        text: async () => { throw new Error("SSE 不走 text()"); },
        json: async () => ({}),
      };
    };
    /* 5a) 没调用过 + DeepSeek 口径四数落账与算率 */
    const { sandbox } = boot(DS_SETTINGS());
    ok(sandbox.lastUsageText() === "暂无调用记录", "从没调用过：显示「暂无调用记录」");
    sandbox.fetch = async () => jsonRes(200, { choices: [{ message: { content: "正文。" } }], usage: { prompt_tokens: 1000, completion_tokens: 300, prompt_cache_hit_tokens: 800, prompt_cache_miss_tokens: 200 } });
    await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "走" }]);
    const u = sandbox.loadLastUsage();
    ok(u && u.prompt === 1000 && u.completion === 300 && u.hit === 800 && u.miss === 200 && u.model === "deepseek-flash", "非流式：DeepSeek 口径四数落账（含模型名）");
    ok(sandbox.lastUsageText() === "上回合调用：输入 1000（缓存命中 800 · 命中率 80%）· 输出 300", "显示行：命中率 = 命中/输入 = 80%");
    ok(!!sandbox.localStorage.getItem("jlt_last_usage_v1") && !("lastUsage" in sandbox.settings), "记录存独立小键、不进 settings/存档");
    /* 5b) OpenAI 口径回落 cached_tokens，miss 由输入-命中推得 */
    sandbox.fetch = async () => jsonRes(200, { choices: [{ message: { content: "正文。" } }], usage: { prompt_tokens: 500, completion_tokens: 100, prompt_tokens_details: { cached_tokens: 250 } } });
    await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "走" }]);
    const u2 = sandbox.loadLastUsage();
    ok(u2 && u2.hit === 250 && u2.miss === 250, "回落 prompt_tokens_details.cached_tokens，miss 推得 250");
    ok(sandbox.lastUsageText() === "上回合调用：输入 500（缓存命中 250 · 命中率 50%）· 输出 100", "显示行：回落口径命中率 50%");
    /* 5c) 副 API 杂活不冲主回合的账 */
    sandbox.fetch = async () => jsonRes(200, { choices: [{ message: { content: "杂活。" } }], usage: { prompt_tokens: 10, completion_tokens: 5, prompt_cache_hit_tokens: 0, prompt_cache_miss_tokens: 10 } });
    await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "杂活" }], "sub");
    const u3 = sandbox.loadLastUsage();
    ok(u3 && u3.hit === 250 && u3.prompt === 500, "role sub 调用不落账（主回合记录原样）");
    /* 5d) 接口不报命中数：有 usage 无缓存字段 / 干脆没 usage */
    sandbox.fetch = async () => jsonRes(200, { choices: [{ message: { content: "正文。" } }], usage: { prompt_tokens: 500, completion_tokens: 100 } });
    await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "走" }]);
    ok(sandbox.lastUsageText() === "上回合调用：输入 500 · 输出 100（该接口未返回缓存数据）", "有总数没缓存字段：带数显示「未返回缓存数据」");
    sandbox.fetch = async () => jsonRes(200, GOOD);
    await sandbox.callLLM(sandbox.settings, [{ role: "user", content: "走" }]);
    const u4 = sandbox.loadLastUsage();
    ok(u4 && u4.hit === null && u4.prompt === null && sandbox.lastUsageText() === "上回合调用：该接口未返回缓存数据", "完全没 usage：命中记 null、显示纯「未返回缓存数据」");
    /* 5e) 流式：请求带 stream_options、末帧 usage 落账 */
    const sse = 'data: {"choices":[{"delta":{"content":"正文。"}}]}\n\n'
      + 'data: {"choices":[],"usage":{"prompt_tokens":2000,"completion_tokens":400,"prompt_cache_hit_tokens":1500,"prompt_cache_miss_tokens":500}}\n\n'
      + 'data: [DONE]\n\n';
    let sbody = null;
    sandbox.fetch = async (url, opt) => { sbody = JSON.parse(opt.body); return sseRes(sse); };
    const raw = await sandbox.callLLMStream(sandbox.settings, [{ role: "user", content: "走" }], () => {});
    const u5 = sandbox.loadLastUsage();
    ok(raw === "正文。" && sbody.stream_options && sbody.stream_options.include_usage === true, "流式请求带 stream_options.include_usage");
    ok(u5 && u5.hit === 1500 && u5.miss === 500 && sandbox.lastUsageText() === "上回合调用：输入 2000（缓存命中 1500 · 命中率 75%）· 输出 400", "流式末帧 usage 落账、命中率 75%");
    /* 5f) 流式被拒 stream_options（400）→ 去参重试成功、命中留空 */
    const sseBare = 'data: {"choices":[{"delta":{"content":"正文。"}}]}\n\ndata: [DONE]\n\n';
    let n = 0; const bodies = [];
    sandbox.fetch = async (url, opt) => {
      n++; bodies.push(JSON.parse(opt.body));
      if (n === 1) return jsonRes(400, { error: { message: "Unknown parameter: 'stream_options'" } });
      return sseRes(sseBare);
    };
    const raw2 = await sandbox.callLLMStream(sandbox.settings, [{ role: "user", content: "走" }], () => {});
    const u6 = sandbox.loadLastUsage();
    ok(raw2 === "正文。" && n === 2, "被拒后去参重试、回合照常完成");
    ok(bodies[0].stream_options && bodies[1].stream_options === undefined, "第二次请求已去掉 stream_options");
    ok(u6 && u6.hit === null && sandbox.lastUsageText() === "上回合调用：该接口未返回缓存数据", "回落路落账为空：显示「该接口未返回缓存数据」");
    /* 5g) ui 源码断言：设置区有这行小字、文案走 lastUsageText */
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    ok(ui.includes('id="sys-last-usage"') && ui.includes("lastUsageText()"), "ui：API 设置区挂 #sys-last-usage 且文案走 lastUsageText()");
  }

  /* ── 6) v68 结算补票：解析层口径（noSettle 标记 / reissue 不重记日志不重数心魔 / 补票提示词） ── */
  console.log("6) v68 结算补票解析口径");
  {
    const { sandbox } = boot(DS_SETTINGS());
    const LB = String.fromCharCode(0x3010), RB = String.fromCharCode(0x3011);
    const TICKET = LB + "结算" + RB + "\n灵石+50\n" + LB + "/结算" + RB + "\n"
      + LB + "选项" + RB + "\n上前见礼\n绕道而行\n" + LB + "/选项" + RB;
    const mkState = () => sandbox.newGameState({ name: "测试", route: "disciple", sect: "青云宗", sex: "女", attrs: { "道心": 60, "资质": 55 } });

    /* 6a) 第一遍无票：noSettle 标记 + ✗ 日志，正文一字不动 */
    const st1 = mkState();
    const r1 = sandbox.parseAndApplySettlement(st1, "青云山门前，云雾初散。");
    ok(r1.noSettle === true && r1.text === "青云山门前，云雾初散。", "无票解析：noSettle 标记立起、正文原样");
    ok(st1.settleLog.length === 1 && st1.settleLog[0].ok === false, "无票解析：结算日志记一条 ✗");

    /* 6b) 补票遍（reissue）：同套解析落账，日志条目带 reissued；失败时不另记日志 */
    const r2 = sandbox.parseAndApplySettlement(st1, TICKET, { reissue: true });
    ok(r2.noSettle !== true && st1.stone === 150 && r2.choices.length === 2, "补票解析：票面落账（灵石 150）、选项摘出 2 条");
    const okEntry = st1.settleLog[st1.settleLog.length - 1];
    ok(okEntry.ok === true && okEntry.reissued === true, "补票解析：落账日志条目带 reissued 标记（显示层据此缀「（补开）」）");
    const st2 = mkState();
    const r3 = sandbox.parseAndApplySettlement(st2, "补录员什么也没写出来。", { reissue: true });
    ok(r3.noSettle === true && st2.settleLog.length === 0, "补票解析：补回的仍无票——noSettle 照立、但不另记 ✗（第一遍那条留作本回合的账）");

    /* 6c) 心魔劫回合不许数两遍：第一遍失败出口数一次，补票遍不再数 */
    const st3 = mkState();
    st3.xinmo = { active: true, turns: 1, targetRealm: "筑基", pendingNotes: [] };
    sandbox.parseAndApplySettlement(st3, "幻象之中，师父的声音自雾里传来。");
    ok(st3.xinmo.turns === 2, `心魔：无票回合在第一遍数一次（turns=2，实际 ${st3.xinmo.turns}）`);
    sandbox.parseAndApplySettlement(st3, TICKET, { reissue: true });
    ok(st3.xinmo.turns === 2, `心魔：补票遍不再重复计数（turns 仍为 2，实际 ${st3.xinmo.turns}）`);

    /* 6d) 补票提示词：只许回票的口径与格式标记齐全；超长正文截断 */
    const msgs = sandbox.buildReissueMessages(st1, "青云山门前，云雾初散。", "四处张望");
    ok(msgs[0].content.includes("补开结算单") && msgs[0].content.includes(LB + "结算" + RB) && msgs[0].content.includes(LB + "选项" + RB), "补票提示词：含补开结算单口径与结算/选项两块的原样格式标记");
    ok(msgs[0].content.includes("不续写正文") && msgs[1].content.includes("青云山门前"), "补票提示词：明令不许续写正文、正文全文随请求发出");
    const longMsgs = sandbox.buildReissueMessages(st1, "长".repeat(5000), "走");
    ok(longMsgs[1].content.includes("中间略") && longMsgs[1].content.length < 3400, "补票提示词：超长正文截到 3000 字（首尾保留、中段略去）");

    /* 6e) ui 源码断言：doTurn 的补票接线与日志「（补开）」渲染在位 */
    const ui = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    ok(ui.includes("tryReissueTicket") && ui.includes("parsed0.noSettle") && ui.includes("{ reissue: true }"), "ui：doTurn 无票时经 tryReissueTicket 补票、补回文本以 reissue 口径重解析");
    ok(ui.includes("removeFailedSettleLog") && ui.includes("（补开）"), "ui：补开成功撤 ✗ 换 ✓、结算日志渲染缀「（补开）」");
  }

  console.log(`\n结果：${pass} 通过，${fail} 失败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("测试异常：", e); process.exit(1); });
