// v59 自检：API 设置「拉取模型」（engine.fetchModelList）+ guide 卡配好即消失（ui 源码断言）
// 覆盖：
//   1) 正常名单：GET {base}/models（与 callLLM 同一拼 URL 口径，含带尾斜杠的 base）、
//      Bearer 密钥、id 去重保序；
//   2) 401/404/网络错误三类失败都翻成玩家可读原因（复用 v58 apiHttpError 口径）；
//   3) 地址/密钥没填——不发请求（fetch 零调用）、直接给提示；
//   4) 空名单报「没返回可用模型」；非 JSON 响应报地址可能填错；
//   5) 30 秒超时：挂死请求被 abort，报超时原因（按钮释放是 ui 侧 finally，源码断言）；
//   6) ui.js 源码断言：拉取钮与忙碌态、点选写回并 saveSettings、过滤框、
//      guide 条目 hasApi 为真时整条跳过（return ""）、「仙途已启」版面已删、
//      未配 API 时「仙途未启」卡照常在位。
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
function jsonRes(status, obj) {
  return {
    ok: status >= 200 && status < 300, status,
    headers: { get: k => (/content-type/i.test(k) ? "application/json" : null) },
    body: null,
    text: async () => (typeof obj === "string" ? obj : JSON.stringify(obj)),
    json: async () => (typeof obj === "string" ? {} : obj),
  };
}
const DS = { id: "p1", name: "DeepSeek", base: "https://api.deepseek.com/v1", key: "sk-test-key", model: "deepseek-flash" };
const SETTINGS = () => ({
  apiProfiles: [Object.assign({}, DS)],
  activeProfileId: "p1", mainApiId: "p1", subApiId: "",
  worldbook: [], preset: [], streamStory: true, xinmoBase: 40,
});

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }
async function errOf(promise) { try { await promise; return ""; } catch (e) { return (e && e.message) || ""; } }

(async () => {
  /* ── 1) 正常名单：URL 口径 / 方法 / 密钥头 / 去重保序 ── */
  console.log("1) 正常拉取模型名单");
  {
    const { sandbox } = boot(SETTINGS());
    let seen = null;
    sandbox.fetch = async (url, opt) => {
      seen = { url, method: opt.method, auth: opt.headers && opt.headers.Authorization };
      return jsonRes(200, { data: [{ id: "deepseek-flash" }, { id: "deepseek-v4-pro" }, { id: "deepseek-flash" }] });
    };
    const ids = await sandbox.fetchModelList(sandbox.settings.apiProfiles[0]);
    ok(Array.isArray(ids) && ids.join(",") === "deepseek-flash,deepseek-v4-pro", "返回 id 名单且去重保序");
    ok(seen && seen.url === "https://api.deepseek.com/v1/models", "请求 URL = 地址 + /models（与 callLLM 同口径）");
    ok(seen && seen.method === "GET", "用 GET 请求");
    ok(seen && seen.auth === "Bearer sk-test-key", "带 Bearer 密钥头");
    /* base 带尾斜杠：拼出来仍是单斜杠 */
    const b2 = boot(SETTINGS());
    let url2 = "";
    b2.sandbox.fetch = async (url) => { url2 = url; return jsonRes(200, { data: [{ id: "m1" }] }); };
    await b2.sandbox.fetchModelList({ id: "x", base: "https://api.deepseek.com/v1/", key: "k", model: "" });
    ok(url2 === "https://api.deepseek.com/v1/models", "base 带尾斜杠时 URL 不出双斜杠");
    /* 字符串形态的条目也认（个别中转直接给字符串数组） */
    const b3 = boot(SETTINGS());
    b3.sandbox.fetch = async () => jsonRes(200, { data: ["a-model", { id: "b-model" }] });
    const ids3 = await b3.sandbox.fetchModelList(b3.sandbox.settings.apiProfiles[0]);
    ok(ids3.join(",") === "a-model,b-model", "字符串条目与 {id} 条目都认");
  }

  /* ── 2) HTTP 错误三类：401 密钥 / 404 地址，都翻人话 ── */
  console.log("2) HTTP 错误可读化");
  {
    const { sandbox } = boot(SETTINGS());
    sandbox.fetch = async () => jsonRes(401, { error: { message: "Authentication Fails" } });
    const m401 = await errOf(sandbox.fetchModelList(sandbox.settings.apiProfiles[0]));
    ok(m401.includes("401") && m401.includes("密钥"), "401 报「密钥可能不对」：" + m401);
    sandbox.fetch = async () => jsonRes(404, { error: { message: "not found" } });
    const m404 = await errOf(sandbox.fetchModelList(sandbox.settings.apiProfiles[0]));
    ok(m404.includes("404") && m404.includes("地址"), "404 报「地址可能填错」：" + m404);
  }

  /* ── 3) 网络错误：翻人话 + 带「手动填写」兜底句 ── */
  console.log("3) 网络错误");
  {
    const { sandbox } = boot(SETTINGS());
    sandbox.fetch = async () => { throw new TypeError("Failed to fetch"); };
    const m = await errOf(sandbox.fetchModelList(sandbox.settings.apiProfiles[0]));
    ok(m.includes("网络错误") && m.includes("手动填写"), "网络错误可读且带手动填写兜底：" + m);
  }

  /* ── 4) 没填地址/密钥：不发请求 ── */
  console.log("4) 配置不全不发请求");
  {
    const { sandbox } = boot(SETTINGS());
    let calls = 0;
    sandbox.fetch = async () => { calls++; return jsonRes(200, { data: [{ id: "x" }] }); };
    const mBase = await errOf(sandbox.fetchModelList({ id: "x", base: "", key: "k", model: "" }));
    ok(calls === 0 && mBase.includes("地址"), "地址没填：零请求 + 提示补地址");
    const mKey = await errOf(sandbox.fetchModelList({ id: "x", base: "https://api.deepseek.com/v1", key: "", model: "" }));
    ok(calls === 0 && mKey.includes("密钥"), "密钥没填：零请求 + 提示补密钥");
    const mHttp = await errOf(sandbox.fetchModelList({ id: "x", base: "api.deepseek.com/v1", key: "k", model: "" }));
    ok(calls === 0 && mHttp.includes("https://"), "地址缺 https 开头：零请求 + 提示格式");
  }

  /* ── 5) 空名单 / 非 JSON ── */
  console.log("5) 空名单与非 JSON 响应");
  {
    const { sandbox } = boot(SETTINGS());
    sandbox.fetch = async () => jsonRes(200, { data: [] });
    const mEmpty = await errOf(sandbox.fetchModelList(sandbox.settings.apiProfiles[0]));
    ok(mEmpty.includes("没返回可用模型"), "空名单报「没返回可用模型」：" + mEmpty);
    sandbox.fetch = async () => jsonRes(200, "<html><body>首页</body></html>");
    const mHtml = await errOf(sandbox.fetchModelList(sandbox.settings.apiProfiles[0]));
    ok(mHtml.includes("不是模型列表"), "回了一页 HTML 报「不是模型列表」：" + mHtml);
  }

  /* ── 6) 30 秒超时：挂死请求被中止并报超时 ── */
  console.log("6) 超时");
  {
    const { sandbox, clock } = boot(SETTINGS());
    sandbox.fetch = (url, opt) => new Promise((_, rej) => {
      opt.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" })));
    });
    const prom = sandbox.fetchModelList(sandbox.settings.apiProfiles[0]).then(() => "", e => (e && e.message) || "");
    await clock.tick(30000);
    const m = await prom;
    ok(m.includes("超时") && m.includes("30 秒"), "30 秒无回应报超时：" + m);
  }

  /* ── 7) ui.js 源码断言：拉取钮 / 忙碌态 / 点选落盘 / 过滤 / guide 跳过 ── */
  console.log("7) ui.js 源码断言");
  {
    const src = fs.readFileSync(__dirname + "/../js/ui.js", "utf8");
    ok(src.includes('data-api-models="${pr.id}"') && src.includes("拉取模型"), "模型字段旁有「拉取模型」钮（按配置 id）");
    ok(src.includes("if(!pr || apiModelBusy[id]) return;"), "拉取中防重复点（忙碌守卫在发起前）");
    ok(src.includes("delete apiModelBusy[id]; renderApiSection();"), "拉取收尾（finally）放开忙碌态并重渲");
    ok(src.includes("pr.model = b.dataset.apiModelPick;"), "点选名单把模型 id 写回配置");
    const pickAt = src.indexOf("pr.model = b.dataset.apiModelPick;");
    ok(pickAt >= 0 && src.slice(pickAt, pickAt + 200).includes("saveSettings(settings);"), "点选后紧跟 saveSettings 落盘");
    ok(src.includes('data-api-models-filter="${pr.id}"'), "名单上方有按名字过滤的输入框");
    ok(src.includes("也可以手动填写模型名"), "拉取失败提示带「也可以手动填写模型名」");
    /* guide 卡：配好 API 整条跳过；v58 的「仙途已启」版面必须已删净 */
    ok(src.includes('if(hasApi(settings)) return "";'), "guide 条目：已配 API 时整条跳过不渲染");
    ok(!src.includes("guide-done") && !src.includes("仙途已启</span>"), "v58「仙途已启」版面已删除干净（注释沿革提及不算）");
    ok(src.includes("仙途未启") && src.includes("去填写 API 设置"), "未配 API 时「仙途未启」引导卡照常在位");
    const css = fs.readFileSync(__dirname + "/../css/style.css", "utf8");
    ok(!css.includes(".guide-done"), "style.css 的 .guide-done 死规则已清");
    ok(css.includes(".api-models-list") && css.includes("max-height:180px"), "名单样式在位（可滚动）");
  }

  console.log(`\n合计：${pass} 过 / ${fail} 败`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("测试异常：", e); process.exit(1); });
