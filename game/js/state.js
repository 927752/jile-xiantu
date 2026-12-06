/* ════════════════ 状态与存档 ════════════════
   所有数值状态由代码托管（清单总原则2）：AI 只能通过结算协议「提议」，
   经 engine 校验后写入这里。玩家填写的建角内容原样存储，不经 AI 转手。 */
"use strict";

const LS_SETTINGS = "jlt_settings_v1";
const LS_SAVES = "jlt_saves_v1";

/* ── 全局设置：API 配置组 / 预设 / 世界书（酒馆惯例：全局共享，不随存档走） ── */
function loadSettings(){
  let s = null;
  try{
    const raw = localStorage.getItem(LS_SETTINGS);
    if(raw){ const p = JSON.parse(raw); if(p && p.apiProfiles) s = p; }
  }catch(e){}
  if(!s){
    s = {
      apiProfiles: [],            // {id, name, base, key, model}
      activeProfileId: "",
      worldbook: defaultWorldBook(),
      preset: defaultPreset()
    };
  }
  /* 动效开关：默认开；系统要求减少动效时默认关 */
  if(typeof s.fx !== "boolean"){
    let reduced = false;
    try{ reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }catch(e){}
    s.fx = !reduced;
  }
  /* 系统000 气泡开关：默认开（关掉后点光球不出台词，光球与拖动不受影响） */
  if(typeof s.orbTalk !== "boolean") s.orbTalk = true;
  /* v16 AI 自动摘要开关：默认开（关掉后核心记忆只走规则流水账梗概） */
  if(typeof s.autoSummary !== "boolean") s.autoSummary = true;
  /* v17 NPC 人设小传开关：默认开（关掉后新人物不再生成小传，已生成的小传保留展示与注入） */
  if(typeof s.npcPersona !== "boolean") s.npcPersona = true;
  /* v21 世界自运转开关：默认开（关掉后时间流逝不再触发江湖演化，已存传闻保留） */
  if(typeof s.worldTurn !== "boolean") s.worldTurn = true;
  /* v23 NPC 来信开关：默认开（关掉后不再生成新信，已收到的信保留可读可回） */
  if(typeof s.letters !== "boolean") s.letters = true;
  /* v57 主剧情流式输出开关：默认开（开 = 剧情一边生成一边落字；关 = 主回合
     改回整段返回。只管主剧情，副 API 杂活始终非流式，与此开关无关） */
  if(typeof s.streamStory !== "boolean") s.streamStory = true;
  /* v62 剧情底图：系统面板「剧情底图」二选一；缺失或坏值一律回落 1
     v79 语义改版：1 = 纸面一（默认）/ 2 = 自选——v78 前 2 指纸面二，存量
     storyBg=2 不改值、自动转作「自选」语义（自选槽见下两字段） */
  if(s.storyBg !== 1 && s.storyBg !== 2) s.storyBg = 1;
  /* v79 自选底图（玩家从相册传的图，dataURL）：空 = 没传——自选槽回落
     默认梅枝图（data.STORY_BG3）；传了以传的为准。跟配置导出走（导出
     只剥 API 密钥，图片不是密钥、照常带，见 settingsForExport） */
  if(typeof s.customStoryBg !== "string") s.customStoryBg = "";
  /* v79 心魔劫底图自选（dataURL）：空 = 用默认劫境图 xinmo2；传了替它
     当劫中底图（v78 的 xinmo-dark 深色配色照常套用） */
  if(typeof s.customXinmoBg !== "string") s.customXinmoBg = "";
  /* v55 心魔劫基础胜率：默认 40（= v50 旧公式常数，老玩家手感不变），玩家可在
     系统面板滑杆调整；非数坏值回落 40，数值越界钳回 [10, 90]（滑杆口径） */
  if(typeof s.xinmoBase !== "number" || !Number.isFinite(s.xinmoBase)) s.xinmoBase = 40;
  s.xinmoBase = Math.max(10, Math.min(90, Math.round(s.xinmoBase)));
  /* v74 原文窗口（近期剧情逐字带多少条）：默认 30（v73 前写死 14，圆圆嫌记
     不住事、亲点 30），系统面板滑杆可调；非数坏值回落 30，越界钳回 [6, 60] */
  if(typeof s.recentWindow !== "number" || !Number.isFinite(s.recentWindow)) s.recentWindow = 30;
  s.recentWindow = Math.max(6, Math.min(60, Math.round(s.recentWindow)));
  /* v74 自动摘要阈值（未摘要条目攒够多少才触发）：默认 50（v73 前写死 8，
     圆圆亲点 50），系统面板滑杆可调；非数坏值回落 50，越界钳回 [10, 100] */
  if(typeof s.summaryThreshold !== "number" || !Number.isFinite(s.summaryThreshold)) s.summaryThreshold = 50;
  s.summaryThreshold = Math.max(10, Math.min(100, Math.round(s.summaryThreshold)));
  /* v79 每回合字数：滑杆 300–1600、步进 100、默认 800（API 设置区）；
     注入模板 turnCharsTpl 可编辑（{字数} 占位、默认 data.
     DEFAULT_TURNCHARS_TPL），清空 = 不注入。发送时由 engine.
     turnCharsLine 拼行、assembleMessages 垫在快照之后、玩家输入之前
     注入覆盖——内置总规则与默认文风里的 800 字本体不改，玩家自改
     过的文风/总规则也不会被动 */
  if(typeof s.turnChars !== "number" || !Number.isFinite(s.turnChars)) s.turnChars = 800;
  s.turnChars = Math.max(300, Math.min(1600, Math.round(s.turnChars / 100) * 100));
  if(typeof s.turnCharsTpl !== "string") s.turnCharsTpl = DEFAULT_TURNCHARS_TPL;
  /* v80 副 API 附加指令（玩家在 API 设置亲笔的多行文本）：只在委托生成
     拼提示词时附在生成指令末尾（engine.questExtraSuffix，只认委托生成
     的三个拼装口：日常/周常自动拟稿、手动刷新、剧情委托），其他副 API
     杂活（摘要/人设/传闻/信件/钩子/补票/定数等）一律不带。默认空 =
     不附加，拼出的提示词与旧版逐字一致。跟配置导出走（导出只剥 API
     密钥，此字段不是密钥、照常带，见 settingsForExport） */
  if(typeof s.subApiExtra !== "string") s.subApiExtra = "";
  /* v87 阅读区字体颜色自选（系统面板「字体颜色」）：正文 fontBody / 台词
     fontSay，只认 #RRGGBB；空串 = 不自选、CSS 回落默认（正文 #45423C /
     台词 #57707A）。坏值一律清空回落，绝不让脏值进 inline style。
     ui.applyFontInk 负责把两值写成 feed 上的 CSS 变量 */
  if(typeof s.fontBody !== "string" || !/^#[0-9a-fA-F]{6}$/.test(s.fontBody)) s.fontBody = "";
  if(typeof s.fontSay !== "string" || !/^#[0-9a-fA-F]{6}$/.test(s.fontSay)) s.fontSay = "";
  /* v16 主/副 API 分工：老设置迁移——当前启用配置自动视为主 API，副 API 留空；
     两个字段只存配置 id，配置本体仍在 apiProfiles 里 */
  if(typeof s.mainApiId !== "string") s.mainApiId = s.activeProfileId || (s.apiProfiles[0] ? s.apiProfiles[0].id : "");
  if(typeof s.subApiId !== "string") s.subApiId = "";
  /* 锁定条目（结算协议）由代码持有：每次加载都刷新为当前版本 */
  if(Array.isArray(s.preset)){
    const locked = s.preset.find(p => p.locked);
    if(locked) locked.content = SETTLEMENT_PROTOCOL;
    /* 内置空白条目（系统000 人设 / 文风 / 自定义 1~4）：老设置缺哪条补哪条，
       插在锁定条目之前；只补不改，玩家已填的内容永不覆盖，重复加载不重复补 */
    const blanks = [
      {id:"p-sys000", name:"系统000 · 人设"},
      {id:"p-style-guide", name:"文风 · 文笔走向"},
      {id:"p-custom-1", name:"自定义条目 1"},
      {id:"p-custom-2", name:"自定义条目 2"},
      {id:"p-custom-3", name:"自定义条目 3"},
      {id:"p-custom-4", name:"自定义条目 4"}
    ].filter(b => !s.preset.some(p => p.id === b.id))
     .map(b => ({ id:b.id, name:b.name, role:"system", enabled:true, locked:false, type:"text", content:"（待填写）" }));
    if(blanks.length){
      const li = s.preset.findIndex(p => p.locked);
      if(li >= 0) s.preset.splice(li, 0, ...blanks); else s.preset.push(...blanks);
    }
    /* v53：系统000 人设内置定稿——老设置里该条目若仍是占位「（待填写）」
       （含上面刚补回的缺失条目），换成内置全文 SYS000_PERSONA；玩家已改过的
       内容一字不动。每次加载结果一致，天然幂等 */
    const sys000 = s.preset.find(p => p.id === "p-sys000");
    if(sys000 && sys000.content === "（待填写）") sys000.content = SYS000_PERSONA;
    /* v54：文风 · 云篆（减弱版）内置定稿——同 v53 口径：p-style-guide 若仍是占位
       「（待填写）」（含上面刚补回的缺失条目），换成内置全文 STYLE_YUNZHUAN；
       玩家已改过的一字不动。每次加载结果一致，天然幂等 */
    const styleGuide = s.preset.find(p => p.id === "p-style-guide");
    if(styleGuide && styleGuide.content === "（待填写）") styleGuide.content = STYLE_YUNZHUAN;
    /* v74：拼装顺序迁移——把 charState 快照 marker 挪到整表之末（锁定条目
       之后），让前面的静态/只增内容形成稳定前缀吃缓存（口径见 data.js
       defaultPreset 的 v74 注）。一次性迁移：ctxOrderV74 标记落盘后不再
       干预，玩家之后在预设页手动排序的结果说了算；新设置天然带标记 */
    if(!s.ctxOrderV74){
      const ci = s.preset.findIndex(p => p && p.type === "marker" && p.marker === "charState");
      if(ci >= 0 && ci !== s.preset.length - 1){
        const entry = s.preset.splice(ci, 1)[0];
        s.preset.push(entry);
      }
      s.ctxOrderV74 = true;
    }
  }
  /* v73：世界书 wb-qingyun 触发词存量迁移——旧默认 key「青云宗,山门,入门」
     里的「山门/入门」是通用词，对任何宗门的剧情都会触发、把青云宗档案喂给
     别宗主笔诱导串宗（详见 data.defaultWorldBook 的 v73 注）。老设置里该条目
     的 key 若仍是旧默认原样（拆分归一后逐字相等），收窄为只认「青云宗」；
     玩家自己改过的 key 一字不动。每次加载结果一致，天然幂等 */
  if(Array.isArray(s.worldbook)){
    const qy = s.worldbook.find(e => e && e.uid === "wb-qingyun");
    if(qy && String(qy.key || "").split(",").map(k => k.trim()).filter(Boolean).join(",") === "青云宗,山门,入门")
      qy.key = "青云宗";
  }
  return s;
}
function saveSettings(s){ try{ localStorage.setItem(LS_SETTINGS, JSON.stringify(s)); }catch(e){} }

/* ── 配置导出/导入（v49，DS 审查第 7 条）：导出剔除全部 API Key ──
   settingsForExport：深拷贝后删去每套配置的 key 字段，导出文本里不含
   任何密钥本体，可放心转交；存档导出（state 本体）与世界书导出本就不
   含 settings，无需处理。importSettingsData：宽容归一——缺 key 补空串
   待玩家回填、缺 id 补新 id、缺世界书/预设补默认；结构不对才抛错，
   由调用方 toast 提示，绝不让半截坏配置落盘。 */
function settingsForExport(s){
  const c = JSON.parse(JSON.stringify(s));
  if(Array.isArray(c.apiProfiles)) c.apiProfiles.forEach(pr => { if(pr) delete pr.key; });
  return c;
}
function importSettingsData(obj){
  if(!obj || typeof obj !== "object" || !Array.isArray(obj.apiProfiles)) throw new Error("bad settings");
  const s = obj;
  s.apiProfiles = s.apiProfiles.map((pr, i) => ({
    id: pr && typeof pr.id === "string" && pr.id ? pr.id : "api-imp-" + i + "-" + Date.now().toString(36),
    name: pr && typeof pr.name === "string" ? pr.name : "导入配置",
    base: pr && typeof pr.base === "string" ? pr.base : "",
    key: pr && typeof pr.key === "string" ? pr.key : "",
    model: pr && typeof pr.model === "string" ? pr.model : ""
  }));
  const ids = new Set(s.apiProfiles.map(p => p.id));
  if(!ids.has(s.activeProfileId)) s.activeProfileId = s.apiProfiles[0] ? s.apiProfiles[0].id : "";
  if(!ids.has(s.mainApiId)) s.mainApiId = s.activeProfileId;
  if(!ids.has(s.subApiId)) s.subApiId = "";
  if(!Array.isArray(s.worldbook) || !s.worldbook.length) s.worldbook = defaultWorldBook();
  if(!Array.isArray(s.preset) || !s.preset.length) s.preset = defaultPreset();
  if(!s.preset.some(p => p && p.locked)){
    const lockedEntry = defaultPreset().find(p => p.locked);
    if(lockedEntry) s.preset.push(lockedEntry);   // 结算协议条目不可缺，导入缺了就补回
  }
  saveSettings(s);
  return loadSettings();   // 走一遍正规加载：补齐开关默认值与锁定条目
}

/* ── 游戏状态 ── */
function newGameState(card){
  const isMaster = card.route === "master";
  /* v69：弟子线建角定等——按灵根品级查 RANK_BY_GRADE 落 card.rank（师尊线不设、留空） */
  if(card.route === "disciple") card.rank = rankForGrade(card.rootGrade);
  /* v85：年龄完全自定义——建角填了才存（card.age = 填入值、ageStartYear =
     开局年份），留空则两字段都不落，角色页不显示年龄行；不设默认、不拦截 */
  if(typeof card.age === "number" && Number.isFinite(card.age)) card.ageStartYear = 1;
  else { card.age = null; delete card.ageStartYear; }
  if(!card.portrait) card.portrait = nextPortrait("", card.sex, card.name);   // v14：主角肖像按性别从头像池定（存进卡，随存档走）
  const st = {
    version: 1,
    createdAt: Date.now(),
    card: card,                                   // 玩家建角原样（含 attrs 十维）
    /* v85：弟子线起步境界——建角时 AI 按人设给过建议（card.startRealmLin，
       已在 engine.parseAiStartRealm 按灵根区间钳过）就用建议，没建议用灵根
       默认映射（clampStartRealm 双保险）；师尊线维持金丹初期起 */
    realmIdx: isMaster ? 2 : Math.floor(clampStartRealm(card.rootGrade, card.startRealmLin != null ? card.startRealmLin : startRealmDefault(card.rootGrade)) / 3),
    stageIdx: isMaster ? 0 : clampStartRealm(card.rootGrade, card.startRealmLin != null ? card.startRealmLin : startRealmDefault(card.rootGrade)) % 3,
    exp: 0, expRescaled85: true,  // 境界修为（代码托管）；expRescaled85：v85 上限折算已过（新档天生已过，见 ensureState 迁移）
    stone: isMaster ? 5000 : 100,                 // 灵石：师尊按宗门长老身家给 / 欢愉值（当前 / 累计）
    joy: 0, joyTotal: 0,
    time: {year:1, month:1, day:1},               // 仙历
    lastStipend: 0,                               // v69 月例防重标记：已发放到的绝对月份序号（absMonthOf 口径，开局正月 = 0）
    /* 开局落点：师尊回自己的峰头；弟子在本宗山门；散修（仅旧存档）落落霞坊市 */
    location: card.route === "rogue" ? "落霞坊市"
      : isMaster ? (card.sect + " · " + (card.peak || "师尊峰"))
      : (card.sect + " · 山门"),
    locRegistry: [],                              // 动态地点注册表（本存档专属，见 engine.registerLocation）
    inventory: [],                                // 物品实例 {iid,name,cat,tags,grade,desc,origin,count,history[]}
    npcs: {},                                     // id -> NPC 档案
    npcSeq: 0,
    statuses: [],                                 // {id,name,source,expiresDay,note} 结构化状态（生命周期）
    story: [],                                    // {role:'story'|'player'|'note', text}
    openingPlayed: false,                         // v76 开局首幕标记：开场回合成功落账后才置 true（engine.settleOpeningTurn），防重复触发的唯一真相
    choices: [],
    turn: 0,
    questStep: 0,                                 // 主线骨架进度（MAIN_QUEST_STEPS 下标）
    stage: "bind",                                // 开局流程锚点：bind→enter→master→daily（主线追踪条与主线触发用）
    entryBeat: { chain:"", idx:0, startDay:1, turnsOnBeat:0, done:false }, // v45 入门节拍进度（engine 节拍机管：chain 链键/第几拍/入链日/当前拍已呈现回合数/是否走完）
    memory: { core: [], long: [], summarizedUpTo: 0 },  // 核心记忆（梗概行）/ 长期记忆（大事记行）/ v16 AI 摘要水位线（已摘要到的 story 下标）
    eventLog: [],                                 // 结算事件流水（供梗概生成与调试）
    snapshots: [],                                // 每回合快照（回溯用），上限 30
    settleLog: [],                                // 结算解析日志（失败也记录，清单：解析失败要留痕）
    /* ── 二期系统状态 ── */
    quests: { active: [], done: 0, dailyDay: -1, weeklyWeek: -1, mainClaimed: [], pendingGen: null, recentTitles: [], lastStoryDay: -999999 }, // 任务：进行中/累计完成/刷新标记/主线已领/v44 生成待办·近期标题（防重复）·上条剧情委托日
    acceptProfile: { plain:{done:0,opened:0,expired:0}, tease:{done:0,opened:0,expired:0}, explicit:{done:0,opened:0,expired:0} }, // v44 接受度记账：三风味 ×（完成/点开/晾过期），只记账不设防，供任务生成的软调频
    heartVoices: [],                              // 心声存档 {npc, text, when, turn}
    secretRun: null,                              // 秘境进行中 {name, turnsLeft, turnsTotal, modded}
    learned: [],                                  // 已领悟功法（商城功法类，限购 1）
    titles: [],                                   // 称号（抽奖等授予）
    shopBought: {},                               // 商城购买计数 {商品名: 次数}
    stats: { breakthroughs: 0, realmsDone: 0, alchemy: 0, forgeMade: 0, gifts: 0, lettersGot: 0, lottery: 0, stonePeak: 0, juepin: false, visited: [] },   // 主线触发计数 + v48 成就账本（炼丹/炼器/赠礼/收信/抽奖计数、灵石峰值、绝品标记、踏足地点）
    achievements: {},                             // v48 成就：id -> {day, date}（解锁时记）
    contracts: [],                                // v48 契约：{npcId, name, type, day, date, note}
    forge: { exp: 0, made: [] },                  // v46 炼器：熟练度（成功 +2 / 失败 +1，每 10 点成功率 +1、封顶 +10）/ 已炼成器物名录
    xinmo: { active: false, targetRealm: "", turns: 0, pendingNotes: [] },   // v50 心魔劫进行态（入劫/判定提示攒在 pendingNotes，ui 落账后冲刷为剧情 note）
    xinmoMark: 0,                               // v50 「心魔未退」标记的到期仙历日（0 = 无标记；期内大境界突破率 -10）
    xinmoTried: [],                             // v50 已入过劫的关隘（from realmIdx）：每道关隘首度冲击入劫，劫败后该关隘改走常规突破判定
    /* ── v21 世界自运转 ── */
    rumors: [],                                   // 江湖传闻 {id, date, type, rel, text, read}，上限 30 条
    marketBuzz: null,                             // 坊市价格风声 {cat, factor, expiresDay}，同一时间只留最新一条
    /* ── v23 NPC 来信 ── */
    letters: [],                                  // 来信 {id, npcId, name, date, absDay, text, read, replied, replyText}，上限 30 封
    /* ── v24 名场面收藏 ── */
    scenes: [],                                   // 名场面 {id, sid, date, loc, text, speaker}，上限 50 条（满提示先删，不自动删）
    storySeq: 0,                                  // story 条目稳定 id（sid）分配计数：只增不减，收藏按 sid 判定
    batchmateId: "",                              // v70：同批旧相识 NPC 的 id（engine.ensureBatchmate 建后记名防重，空 = 尚未建）
    worn: { clothes:null, pendant:null, accessory:null, weapon:null },   // v70：携带栏四个穿戴位（衣/佩/饰/器，存物品实例或 null，engine 穿戴系统管）
    keepsakeBadges: []                            // v70：旧腰牌纪念位（晋升换等时记旧牌名，只记名不进背包）
  };
  /* v70 建角钩子（engine 函数；typeof 守卫——纯 state 环境如 storage 测试
     未加载 engine 时跳过，游戏内全脚本在场时正常执行）：
     弟子线建角即记下一名同批旧相识。等阶行头是派生名目（RANK_OUTFIT 按
     card.rank 现算），无需发放动作、不占背包 */
  if(st.card.route === "disciple"){
    if(typeof ensureBatchmate === "function") ensureBatchmate(st);
  }
  return st;
}

/* 旧存档迁移：补齐后加的字段，防新系统读到 undefined */
/* v85：当前年龄 = 建角时填的岁数 + 已流逝的仙历年数（派生值，不落存档，
   时间推进自动跟涨，永远不会被覆盖出 bug）；没填年龄返回 null（不显示） */
function currentAge(st){
  const c = st && st.card;
  if(!c || typeof c.age !== "number" || !Number.isFinite(c.age)) return null;
  const startYear = typeof c.ageStartYear === "number" && Number.isFinite(c.ageStartYear) ? c.ageStartYear : (st.time ? st.time.year : 1);
  return c.age + Math.max(0, (st.time ? st.time.year : startYear) - startYear);
}
function ensureState(st){
  if(!st) return st;
  if(!st.quests) st.quests = { active: [], done: 0, dailyDay: -1, weeklyWeek: -1, mainClaimed: [], pendingGen: null, recentTitles: [], lastStoryDay: -999999 };
  if(!Array.isArray(st.heartVoices)) st.heartVoices = [];
  if(st.secretRun === undefined) st.secretRun = null;
  if(!Array.isArray(st.learned)) st.learned = [];
  if(!Array.isArray(st.titles)) st.titles = [];
  if(!st.shopBought) st.shopBought = {};
  if(!st.stats) st.stats = { breakthroughs: 0, realmsDone: 0, alchemy: 0, forgeMade: 0, gifts: 0, lettersGot: 0, lottery: 0, stonePeak: 0, juepin: false, visited: [] };
  if(!Array.isArray(st.locRegistry)) st.locRegistry = [];   // v14：动态地点注册表
  /* v21：江湖传闻与坊市风声字段迁移（老档默认空） */
  if(!Array.isArray(st.rumors)) st.rumors = [];
  if(st.marketBuzz === undefined) st.marketBuzz = null;
  /* v23：来信字段迁移（老档默认空信匣） */
  if(!Array.isArray(st.letters)) st.letters = [];
  /* v24：名场面字段迁移（老档默认空画廊）+ story 条目稳定 id（sid）补齐——
     已有 sid 的条目原样保留并把计数推到其最大值之后，缺号的按条目顺序依次
     分配，保证同一条目在历次加载间号码稳定（收藏按 sid 判定，不能漂移） */
  if(!Array.isArray(st.scenes)) st.scenes = [];
  if(typeof st.storySeq !== "number" || !(st.storySeq >= 0)) st.storySeq = 0;
  if(Array.isArray(st.story)) for(const t of st.story){
    if(t && typeof t.sid === "number"){ if(t.sid > st.storySeq) st.storySeq = t.sid; }
    else if(t) t.sid = ++st.storySeq;
  }
  /* v16：记忆结构补齐 + AI 摘要水位线迁移（老档默认 0 = 尚未摘要过） */
  if(!st.memory) st.memory = { core: [], long: [] };
  if(!Array.isArray(st.memory.core)) st.memory.core = [];
  if(!Array.isArray(st.memory.long)) st.memory.long = [];
  if(typeof st.memory.summarizedUpTo !== "number") st.memory.summarizedUpTo = 0;
  if(st.card && !st.card.portrait) st.card.portrait = nextPortrait("", st.card.sex, st.card.name);   // v14：旧档补主角肖像（按性别）
  /* v14 地点兼容：旧版写死的「青云宗 · 山门」已改为按宗门动态生成——
     旧档若正停在那里，按其本人宗门改名（青云宗弟子同名不变）；散修旧档回落霞坊市。 */
  if(st.location === "青云宗 · 山门" && st.card){
    if(st.card.route === "rogue") st.location = "落霞坊市";
    else if(st.card.sect && st.card.sect !== "青云宗") st.location = st.card.sect + " · 山门";
  }
  /* v73 山门名前缀纠偏（v14 兼容的推广）：location 若呈本宗家园名的形状——
     「<某宗> · 山门」（弟子）或「<某宗> · 自家峰名」（师尊）——而宗门前缀与
     card.sect 对不上（旧版写死值、或模型结算串宗落下的他宗山门名），只把
     前缀换回本人宗门，后缀原样不动；舆图注册的其它地点、固定地点、他宗
     的非家园去处一律不碰。card.sect 是玩家宗门的唯一真相 */
  if(st.card && st.card.sect && st.card.route !== "rogue" && typeof st.location === "string"){
    const hm = st.location.match(/^(.+?) · (.+)$/);
    if(hm && SECTS.includes(hm[1]) && hm[1] !== st.card.sect
       && (hm[2] === "山门" || hm[2] === (st.card.peak || "师尊峰")))
      st.location = st.card.sect + " · " + hm[2];
  }
  /* 旧存档物品来源文案迁移（统一为「造化」） */
  if(Array.isArray(st.inventory)) for(const it of st.inventory){ if(it.origin === "导演造物") it.origin = "造化"; }
  /* v83：物品识别存量迁移（读档时复查一遍，只纠明显的错，不动其余）——
     ① 名字含帖/柬/函（或含「信」且现类别非文书/书籍）却被旧关键词词典归进
        花草/器物等类的，一律重归「文书」、描述改中性、清穿戴位；
     ② 每件物品按现类别补齐 slot（穿戴位只由类别推导，见 engine 分类段）；
     ③ 已在携带栏的非穿戴类物品自动卸回背包（流转记录留一笔）。
     迁移只认类别与这张明示的文书名单，不按名字猜其它类别。 */
  if(Array.isArray(st.inventory) || (st.worn && typeof st.worn === "object")){
    const fix83 = it => {
      if(!it || typeof it !== "object") return;
      const nm = String(it.name || "");
      const looksDoc = /[帖柬函]/.test(nm) || (nm.includes("信") && it.cat !== "文书" && it.cat !== "书籍");
      if(looksDoc && it.cat !== "文书"){
        it.cat = "文书";
        it.desc = "一纸文书，来历见档案记录。";
        if(Array.isArray(it.history)) it.history.push("系统校订：旧分类有误，已重归「文书」");
      }
      if(typeof slotForClassified === "function"){
        const catWear = (typeof ITEM_CATALOG === "object" && ITEM_CATALOG[it.name] && ITEM_CATALOG[it.name].wear === "佩") ? "佩" : "";
        const keepPendant = it.slot === "pendant" && it.cat === "饰品" ? "佩" : "";
        it.slot = slotForClassified(it.cat, keepPendant || catWear);
      }
    };
    if(Array.isArray(st.inventory)) for(const it of st.inventory) fix83(it);
    if(st.worn && typeof st.worn === "object"){
      for(const slot of ["clothes","pendant","accessory","weapon"]){
        const it = st.worn[slot];
        if(!it) continue;
        fix83(it);
        const want = (typeof wearableSlotFor === "function") ? wearableSlotFor(it) : it.slot;
        if(want !== slot){
          st.worn[slot] = null;
          if(Array.isArray(it.history)) it.history.push("系统校订：此类物品不可穿戴，已自动卸回背包");
          if(Array.isArray(st.inventory)) st.inventory.push(it);
        }
      }
    }
  }
  /* 旧存档 NPC 补分配头像（不重复优先） */
  if(st.npcs){
    const used = new Set(Object.values(st.npcs).map(n => n.portrait).filter(Boolean));
    for(const n of Object.values(st.npcs)){
      if(!n.portrait){ n.portrait = assignPortrait(n, used); if(n.portrait) used.add(n.portrait); }
      if(typeof n.persona !== "string") n.persona = "";   // v17：老档 NPC 小传字段迁移（空 = 尚未生成）
      if(typeof n.lastLetterDay !== "number") n.lastLetterDay = -999999;   // v23：老档 NPC 来信冷却迁移（极小值 = 从未写过信）
      /* v42：老档 NPC 宗门补分配——无宗门/不在十五宗内者按权重随机分配一宗
         （pickNpcSect，与新建 NPC 同一口径），使门风注入/小传种子/赠礼关联对老档同样生效 */
      if(!SECTS.includes(n.sect)) n.sect = pickNpcSect(st.card && st.card.route !== "rogue" ? st.card.sect : "");
    }
  }
  /* v45：入门节拍进度迁移——老档没有 entryBeat 时按其当前阶段推定：
     已越过本路线节拍链所在阶段的（弟子线已到 master/daily、师尊线已到 daily）
     直接置完成；正处在链阶段的从第一拍起步（起始日 = 今天）；尚在链阶段
     之前的（bind 等）留待入链时由节拍机初始化。字段类型逐个兜底 */
  if(!st.entryBeat || typeof st.entryBeat !== "object"){
    const order45 = ["bind","enter","master","daily"];
    const chainStage = st.card && st.card.route === "master" ? "master" : "enter";
    const past = order45.indexOf(st.stage) > order45.indexOf(chainStage);
    st.entryBeat = { chain:"", idx:0, startDay: absDay(st.time || {year:1,month:1,day:1}), turnsOnBeat:0, done: past };
  }
  if(typeof st.entryBeat.chain !== "string") st.entryBeat.chain = "";
  const ebNum = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };   /* 本块在 v33 的 num() 定义之前，单独备一个 */
  st.entryBeat.idx = Math.max(0, Math.round(ebNum(st.entryBeat.idx, 0)));
  st.entryBeat.startDay = Math.max(1, Math.round(ebNum(st.entryBeat.startDay, 1)));
  st.entryBeat.turnsOnBeat = Math.max(0, Math.round(ebNum(st.entryBeat.turnsOnBeat, 0)));
  st.entryBeat.done = !!st.entryBeat.done;
  /* v33：快照字段兜底——v33 起存档不再序列化快照（见 saveToSlot），读回的档
     snapshots 缺失时补空栈（本会话内新压的快照照常可用，回溯不受影响） */
  if(!Array.isArray(st.snapshots)) st.snapshots = [];
  /* v33：导入/读档类型校验（审查 P2-12）——旧版只补缺失、不验类型，坏档里
     stone 被写成字符串时，后续 += 会变成字符串拼接污染账本。故关键字段一律
     过 num() 强转：合法的数字字符串转回数值，坏值（如 "abc"）回落默认值；
     结构与字符串字段同理兜底，保证结算管线拿到的永远是干净类型 */
  const num = (v, d) => { const n = typeof v === "number" ? v : Number(v); return Number.isFinite(n) ? n : d; };
  st.realmIdx = clamp(Math.round(num(st.realmIdx, 0)), 0, REALMS.length - 1);
  st.stageIdx = clamp(Math.round(num(st.stageIdx, 0)), 0, REALM_STAGES.length - 1);
  st.exp = Math.max(0, num(st.exp, 0));
  /* v85：经验上限公式变长（expMaxFor 240+180/100 替旧 120+90/50）——存量档
     当前 exp 按新旧上限比例折算一次（进度占比不变，不倒退不暴涨），
     expRescaled85 落标记防重复折算；新档在 newGameState 已带标记 */
  if(!st.expRescaled85){
    const oldMax = expMaxForOld(st.realmIdx, st.stageIdx), newMax = expMaxFor(st.realmIdx, st.stageIdx);
    if(st.exp > 0 && oldMax > 0) st.exp = Math.min(newMax, Math.round(st.exp / oldMax * newMax));
    st.expRescaled85 = true;
  }
  /* v85：老档年龄锚点补齐——填过年龄却没锚点的，以读档当年为锚（此后随年增长） */
  if(st.card && typeof st.card.age === "number" && Number.isFinite(st.card.age)
     && typeof st.card.ageStartYear !== "number") st.card.ageStartYear = st.time ? st.time.year : 1;
  st.stone = num(st.stone, 0);
  st.joy = num(st.joy, 0);
  st.joyTotal = num(st.joyTotal, 0);
  st.turn = Math.max(0, Math.round(num(st.turn, 0)));
  st.questStep = Math.max(0, Math.round(num(st.questStep, 0)));
  st.npcSeq = Math.max(0, Math.round(num(st.npcSeq, 0)));
  if(!st.time || typeof st.time !== "object") st.time = { year:1, month:1, day:1 };
  st.time.year = Math.max(1, Math.round(num(st.time.year, 1)));
  st.time.month = clamp(Math.round(num(st.time.month, 1)), 1, 12);
  st.time.day = clamp(Math.round(num(st.time.day, 1)), 1, 30);
  if(typeof st.location !== "string" || !st.location) st.location = "落霞坊市";
  if(!Array.isArray(st.story)) st.story = [];
  if(!Array.isArray(st.choices)) st.choices = [];
  if(!Array.isArray(st.statuses)) st.statuses = [];
  if(!Array.isArray(st.inventory)) st.inventory = [];
  if(!st.npcs || typeof st.npcs !== "object" || Array.isArray(st.npcs)) st.npcs = {};
  if(st.card){
    if(typeof st.card.name !== "string" || !st.card.name) st.card.name = "无名";
    if(!st.card.attrs || typeof st.card.attrs !== "object") st.card.attrs = {};
    for(const n of ATTR_NAMES) st.card.attrs[n] = num(st.card.attrs[n], 50);
    if(typeof st.card.persona !== "string") st.card.persona = "";   // v71：主控人设——老存档无此字段按空处理（快照不拼、不占位）
  }
  for(const it of st.inventory){ if(it && typeof it === "object") it.count = Math.max(1, Math.round(num(it.count, 1))); }
  for(const n of Object.values(st.npcs)){ if(n && typeof n === "object") n.affection = clamp(num(n.affection, 50), 0, 100); }
  if(st.quests){
    st.quests.done = Math.max(0, Math.round(num(st.quests.done, 0)));
    st.quests.dailyDay = Math.round(num(st.quests.dailyDay, -1));
    st.quests.weeklyWeek = Math.round(num(st.quests.weeklyWeek, -1));
    if(!Array.isArray(st.quests.active)) st.quests.active = [];
    if(!Array.isArray(st.quests.mainClaimed)) st.quests.mainClaimed = [];
  }
  /* v44：任务生成待办 / 防重复标题 / 剧情委托冷却 + 接受度记账迁移（老档默认空） */
  if(st.quests){
    if(!("pendingGen" in st.quests)) st.quests.pendingGen = null;
    if(!Array.isArray(st.quests.recentTitles)) st.quests.recentTitles = [];
    st.quests.lastStoryDay = Math.round(num(st.quests.lastStoryDay, -999999));
  }
  if(!st.acceptProfile || typeof st.acceptProfile !== "object" || Array.isArray(st.acceptProfile)) st.acceptProfile = {};
  for(const fid of ["plain","tease","explicit"]){
    const p = (st.acceptProfile[fid] && typeof st.acceptProfile[fid] === "object") ? st.acceptProfile[fid] : {};
    st.acceptProfile[fid] = {
      done: Math.max(0, Math.round(num(p.done, 0))),
      opened: Math.max(0, Math.round(num(p.opened, 0))),
      expired: Math.max(0, Math.round(num(p.expired, 0)))
    };
  }
  if(st.stats){
    st.stats.breakthroughs = Math.max(0, Math.round(num(st.stats.breakthroughs, 0)));
    st.stats.realmsDone = Math.max(0, Math.round(num(st.stats.realmsDone, 0)));
  }
  /* v48：成就账本计数迁移——老档一律从 0 起记（补记只发生在各系统的新落账点，
     幂等不重算：历史炼丹/赠礼次数无从追溯，也不假装追溯）；踏足地点自当前
     所在地点起记。成就/契约容器同轮补齐，逐项类型兜底 */
  if(st.stats){
    for(const k of ["alchemy","forgeMade","gifts","lettersGot","lottery","stonePeak"])
      st.stats[k] = Math.max(0, Math.round(num(st.stats[k], 0)));
    st.stats.juepin = !!st.stats.juepin;
    if(!Array.isArray(st.stats.visited)) st.stats.visited = [];
    st.stats.visited = [...new Set(st.stats.visited.filter(v => typeof v === "string" && v))];
  }
  if(!st.achievements || typeof st.achievements !== "object" || Array.isArray(st.achievements)) st.achievements = {};
  if(!Array.isArray(st.contracts)) st.contracts = [];
  st.contracts = st.contracts.filter(c => c && typeof c === "object" && typeof c.npcId === "string" && CONTRACT_TYPES[c.type]);
  /* v46：炼器字段迁移（老档默认空炉：熟练 0、未炼成任何器物） */
  if(!st.forge || typeof st.forge !== "object" || Array.isArray(st.forge)) st.forge = { exp: 0, made: [] };
  st.forge.exp = Math.max(0, Math.round(num(st.forge.exp, 0)));
  if(!Array.isArray(st.forge.made)) st.forge.made = [];
  st.forge.made = st.forge.made.filter(m => typeof m === "string");
  /* v50：心魔劫字段迁移（老档默认不在劫中、无标记、未入过劫）——逐项类型兜底，
     坏值一律回落安全态：劫进行态若被坏档写坏，宁可作废一劫也不能卡死境界推进 */
  if(!st.xinmo || typeof st.xinmo !== "object" || Array.isArray(st.xinmo)) st.xinmo = { active: false, targetRealm: "", turns: 0, pendingNotes: [] };
  st.xinmo.active = !!st.xinmo.active;
  if(typeof st.xinmo.targetRealm !== "string") st.xinmo.targetRealm = "";
  st.xinmo.turns = Math.max(0, Math.round(num(st.xinmo.turns, 0)));
  if(!Array.isArray(st.xinmo.pendingNotes)) st.xinmo.pendingNotes = [];
  st.xinmo.pendingNotes = st.xinmo.pendingNotes.filter(n => n && typeof n.text === "string");
  st.xinmoMark = Math.max(0, Math.round(num(st.xinmoMark, 0)));
  if(!Array.isArray(st.xinmoTried)) st.xinmoTried = [];
  st.xinmoTried = [...new Set(st.xinmoTried.map(v => Math.round(num(v, -1))).filter(v => v >= 0))];
  if(st.memory) st.memory.summarizedUpTo = (typeof st.memory.summarizedUpTo === "number" && Number.isFinite(st.memory.summarizedUpTo))
    ? Math.max(0, Math.floor(st.memory.summarizedUpTo)) : 0;
  /* v69：弟子等阶迁移——弟子线老档无 rank（或坏值）者按其灵根品级补定（与建角
     同表 RANK_BY_GRADE，玩家现有存档读档即有身份）；月例防重标记缺失/坏值时
     以存档当前月落定（只防重发，不追补历史月份的月例） */
  if(st.card && st.card.route === "disciple" && !RANKS.includes(st.card.rank)) st.card.rank = rankForGrade(st.card.rootGrade);
  if(typeof st.lastStipend !== "number" || !Number.isFinite(st.lastStipend) || st.lastStipend < 0) st.lastStipend = absMonthOf(st.time);
  /* v70 迁移（engine 函数，typeof 守卫同 newGameState）：batchmateId 字段补齐；
     同批旧相识补建——无此人的老档补建一次（batchmateId 标记防重，建过不再建）；
     携带栏字段补齐——worn 四位缺位补 null、坏值清掉，keepsakeBadges 缺失补空表。
     等阶行头是派生名目不占背包，老档无需补发任何东西 */
  if(typeof st.batchmateId !== "string") st.batchmateId = "";
  if(!st.worn || typeof st.worn !== "object" || Array.isArray(st.worn)) st.worn = { clothes:null, pendant:null, accessory:null, weapon:null };
  for(const k of ["clothes","pendant","accessory","weapon"]) if(!(k in st.worn)) st.worn[k] = null;
  if(!Array.isArray(st.keepsakeBadges)) st.keepsakeBadges = [];
  if(typeof ensureBatchmate === "function") ensureBatchmate(st);
  /* v76：开局首幕标记迁移——老档没有此字段时，按「是否已有真实回合」定值：
     已有玩家言行/剧情正文的存档一律视为开局已过（永不补演开场）；尚无任何
     真实回合的（v76 前建的空白新档）置 false，等配好 API 后首次进剧情补触发。
     失败 note、引导卡条目都不算真实回合，不拦补触发 */
  if(typeof st.openingPlayed !== "boolean")
    st.openingPlayed = Array.isArray(st.story) && st.story.some(t => t && (t.role === "player" || t.role === "story"));
  capLogs(st);    /* v33：导入的旧档两本流水一并封顶（审查 P2-11） */
  capStory(st);   /* v33：导入的超长 story 一并执行硬上限（审查 P0-1） */
  return st;
}

/* 绝对天数（时间联动统一口径） */
function absDay(t){ return (t.year-1)*360 + (t.month-1)*30 + t.day; }
/* 绝对月份序号（v69 月例防重口径）：开局正月 = 0，逐月 +1 */
function absMonthOf(t){ return (t.year-1)*12 + (t.month-1); }
function fmtTime(t){ return `仙历${t.year}年${["正","二","三","四","五","六","七","八","九","十","冬","腊"][t.month-1]}月${t.day}日`; }

/* ── 统一时间入口 advanceTime（清单修改点2）──
   所有时间推进只能走这里：推进后统一检查 状态到期 / 节日 / 主线锚点。 */
function advanceTime(state, days){
  if(!days || days <= 0) return [];
  const notes = [];
  const before = absDay(state.time);
  let d = state.time.day + days;
  while(d > 30){ d -= 30; state.time.month++; if(state.time.month > 12){ state.time.month = 1; state.time.year++; } }
  state.time.day = d;
  const after = absDay(state.time);
  /* 状态到期结算：到期移除并记录（生命周期闭环） */
  state.statuses = state.statuses.filter(st => {
    if(st.expiresDay != null && after >= st.expiresDay){ notes.push(`状态「${st.name}」已到期消散。`); return false; }
    return true;
  });
  /* 节日提示 */
  for(const f of FESTIVALS){
    if(f.month === state.time.month && f.day === state.time.day)
      notes.push(`今日是${f.name}，九州上下张灯结彩。`);
  }
  /* v69：月例——弟子线跨月按等发放灵石（RANK_STIPEND：外门 30 / 内门 100 /
     亲传 300），lastStipend 记绝对月份序号防同月重发；一次跨过几个月就补
     几个月（长闭关不吃亏）。师尊线/散修无月例。注记随 notes 入剧情流 */
  {
    const rk = (state.card && state.card.route === "disciple" && RANK_STIPEND[state.card.rank]) ? state.card.rank : "";
    const mNow = absMonthOf(state.time);
    if(typeof state.lastStipend !== "number" || !Number.isFinite(state.lastStipend) || state.lastStipend < 0) state.lastStipend = mNow;
    if(rk && mNow > state.lastStipend){
      const months = mNow - state.lastStipend;
      const gain = RANK_STIPEND[rk] * months;
      state.stone += gain;
      notes.push(`月例：宗门按${rk}弟子之例发放月例灵石 +${gain}${months > 1 ? `（连补 ${months} 个月）` : ""}。`);
      state.eventLog.push(`${fmtTime(state.time)}：月例灵石 +${gain}（${rk}弟子${months > 1 ? `，${months} 个月` : ""}）。`);
    }
    if(mNow > state.lastStipend) state.lastStipend = mNow;
  }
  /* v14：时间流逝的被动结算（修炼积累 + 奇遇）在 engine.onTimeAdvanced，
     公式见 BUILD_NOTES 第 46 条；typeof 守卫保证单独加载 state.js 时不报错 */
  if(typeof onTimeAdvanced === "function") onTimeAdvanced(state, days, notes);
  if(after !== before) state.eventLog.push(`${fmtTime(state.time)}：时间推进 ${days} 天。`);
  /* v21：世界自运转——单次推进 ≥3 天时，请 ui 侧异步演化江湖（江湖传闻，副 API 杂活）；
     typeof 守卫 + try 包裹：ui 未加载/开关关时静默跳过，绝不影响时间结算本身 */
  if(days >= 3 && typeof maybeWorldEvolve === "function"){
    try{ maybeWorldEvolve(state, days); }catch(e){}
  }
  /* v23：NPC 来信——同在时间推进落地后判定（好感门槛/冷却/概率都在 ui 侧
     maybeNpcLetter 里把关，不限推进天数：日子一动，亲近的人就可能提笔）；
     同样 typeof 守卫 + try 包裹，绝不影响时间结算本身 */
  if(typeof maybeNpcLetter === "function"){
    try{ maybeNpcLetter(state, days); }catch(e){}
  }
  /* v44：任务按剧情生成——日子一动，若今日委托待生成（ensureQuests 在刷新时
     立下 quests.pendingGen），请 ui 侧异步请副 API 拟稿；同样的守卫口径 */
  if(typeof maybeGenerateDailyQuests === "function"){
    try{ maybeGenerateDailyQuests(state); }catch(e){}
  }
  /* v45：入门节拍重验——时间一动，「时间流逝」类节拍的条件可能就此达成，
     请 engine 节拍机复验一次（不计呈现回合，只验事件条件）；同样的守卫口径 */
  if(typeof advanceEntryBeats === "function"){
    try{ advanceEntryBeats(state, false); }catch(e){}
  }
  capLogs(state);   /* v33：eventLog 随手封顶（审查 P2-11） */
  return notes;
}

/* ── 存档：IndexedDB 主存 + localStorage 兜底（v52）──
   为什么换：localStorage 每域名约 5MB（Chrome/Safari 都在这个量级），而一档存的是
   整份状态——story 上限 2000 条、外加主角头像的 base64，单档可到 1MB 上下，四槽位
   加自动档很容易顶到上限；一旦超限 setItem 抛异常，进度就静默停写，玩家察觉不到。
   IndexedDB 的配额按磁盘剩余空间比例算（通常几百 MB 起），可长期存。
   兼容口径：对外仍只有 loadSaves() / persistSaves() 两个同步函数，上层调用点一行不改——
   内存缓存 __saves 顶上，写操作异步「写穿」到 IDB。首次启动把 localStorage 里的老档
   自动搬进 IDB 并清掉旧键；IDB 不可用（隐私模式/老浏览器/写失败）时自动退回原来的
   localStorage 行为，行为与 v51 完全一致。 */
const SAVE_DB_NAME = "jlt_saves_db";
const SAVE_DB_STORE = "slots";
let __saves = null;              // 内存存档表；初始化完成前为 null
let __saveMode = "idb";          // "idb" | "ls"：当前实际使用的后端
let __idb = null;
let __saveQueue = Promise.resolve();
let __saveWarned = false;

function lsLoadSaves(){
  try{ const raw = localStorage.getItem(LS_SAVES); if(raw) return JSON.parse(raw) || {}; }catch(e){}
  return {};
}
function lsWriteSaves(map){
  try{ localStorage.setItem(LS_SAVES, JSON.stringify(map)); return true; }
  catch(e){ console.error("存档写入失败：浏览器存储空间不足", e); return false; }
}
/* v33（审查 P1-6）：toast 定义在界面层、比本文件晚加载——启动早期写档失败时它可能
   还不存在，裸调用会在 catch 里再抛 ReferenceError 把真错误吞掉。故先验 typeof。 */
function saveWarnOnce(){
  if(__saveWarned) return;
  __saveWarned = true;
  if(typeof toast === "function") toast("存档写入失败：存储空间不足，建议先导出存档");
}
function openSaveDB(){
  return new Promise((resolve, reject) => {
    let req;
    try{ req = indexedDB.open(SAVE_DB_NAME, 1); }catch(e){ return reject(e); }
    req.onupgradeneeded = () => {
      const db = req.result;
      if(!db.objectStoreNames.contains(SAVE_DB_STORE)) db.createObjectStore(SAVE_DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB 打开失败"));
    req.onblocked = () => reject(new Error("IndexedDB 被其他标签页占用"));
  });
}
function idbReadAll(db){
  return new Promise((resolve, reject) => {
    const out = {};
    const tx = db.transaction(SAVE_DB_STORE, "readonly");
    const req = tx.objectStore(SAVE_DB_STORE).openCursor();
    req.onsuccess = () => { const c = req.result; if(c){ out[c.key] = c.value; c.continue(); } };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => resolve(out);
    tx.onerror = () => reject(tx.error);
  });
}
function idbWriteAll(db, map){
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SAVE_DB_STORE, "readwrite");
    const store = tx.objectStore(SAVE_DB_STORE);
    for(const k of Object.keys(map)) store.put(map[k], k);
    const keysReq = store.getAllKeys();
    keysReq.onsuccess = () => { for(const k of keysReq.result) if(!(k in map)) store.delete(k); };
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("事务中止"));
  });
}
/* 申请持久化存储：降低磁盘紧张时被浏览器回收的概率（Safari 对不常访问的站点尤甚） */
function requestPersistentStorage(){
  try{
    if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }catch(e){}
}
/* 启动时调用一次（main.js 在 DOMContentLoaded 里 await）：建库 → 读档 → 迁移老档 */
async function initStorage(){
  let all = null;                  // IndexedDB 里读到的档（合并前后都存这里）
  try{
    const db = await openSaveDB();
    all = await idbReadAll(db);
    /* 合并 localStorage 老档：库里没有的槽位并入；同槽位取 savedAt 较新的一份。
       回退期间（IDB 打不开 / 写失败）玩的新进度只在 localStorage，不能被库里旧档盖掉 */
    const legacy = lsLoadSaves();
    let merged = 0;
    for(const k of Object.keys(legacy)){
      const l = legacy[k], cur = all[k];
      if(!cur || ((l && l.savedAt) || 0) > ((cur && cur.savedAt) || 0)){ all[k] = l; merged++; }
    }
    if(merged){
      await idbWriteAll(db, all);   // 失败会抛错进 catch：此时旧键保留，下次启动可再并
      console.info("[存档] 已把 localStorage 中的", merged, "个槽位合并进 IndexedDB");
    }
    __idb = db;
    __saves = all;
    try{ localStorage.removeItem(LS_SAVES); }catch(e){}   // 只有合并成功（或无需合并）才清旧键
    requestPersistentStorage();
  }catch(err){
    __saveMode = "ls";
    /* 回退：库里读到的档与 localStorage 的档合并后留在内存，较新者优先，不丢任何一边 */
    const legacy = lsLoadSaves();
    const base = all || {};
    for(const k of Object.keys(legacy)){
      const l = legacy[k], cur = base[k];
      if(!cur || ((l && l.savedAt) || 0) > ((cur && cur.savedAt) || 0)) base[k] = l;
    }
    __saves = base;
    console.warn("[存档] IndexedDB 不可用，回退 localStorage：", err && err.message ? err.message : err);
  }
  return __saveMode;
}
function loadSaves(){ return __saves || lsLoadSaves(); }
function persistSaves(map){
  __saves = map;
  if(__saveMode === "ls" || !__idb){
    /* 存储层未就绪或已回退：直接写 localStorage（initStorage 之后会把老档迁走） */
    if(!lsWriteSaves(map)) saveWarnOnce();
    return __saveQueue;
  }
  /* 冻结一份载荷：异步写入期间上层可能继续改 map（同一回合内会多次落账） */
  let payload;
  try{ payload = JSON.parse(JSON.stringify(map)); }catch(e){ payload = map; }
  __saveQueue = __saveQueue.then(() => idbWriteAll(__idb, payload)).catch(err => {
    console.warn("[存档] 写入 IndexedDB 失败，本次会话回退 localStorage：", err);
    __saveMode = "ls";
    if(!lsWriteSaves(__saves)) saveWarnOnce();
  });
  return __saveQueue;
}
/* 供界面显示存储状态用（非必需）：{ mode, slots, bytes } */
function storageInfo(){
  const slots = Object.keys(loadSaves()).length;
  let bytes = 0;
  try{ bytes = JSON.stringify(loadSaves()).length; }catch(e){}
  return { mode: __saveMode, slots, bytes };
}
function saveToSlot(slotId, state, name){
  capLogs(state);   /* v33：落盘前先把两本流水封顶（审查 P2-11），内存与存档同步收敛 */
  capStory(state);  /* v33：落盘前执行 story 硬上限（审查 P0-1），只截已摘要的旧条目 */
  const map = loadSaves();
  const snap = deepClone(state);
  delete snap.snapshots;   /* v33：快照只活在内存，不随存档序列化（审查 P0-1）——
                              30 份完整状态的深拷贝曾是每次存档的全量负担，也是
                              localStorage 爆仓的主因；读回时 ensureState 补空栈，
                              本会话内新压的快照照常可用，刷新后回溯栈清空（可接受） */
  map[slotId] = { name: name || (state.card.name + " 的存档"), savedAt: Date.now(), state: snap };
  persistSaves(map);
}
function deepClone(o){ return JSON.parse(JSON.stringify(o)); }

/* ── v33：体积兜底（审查 P0-1 / P2-11）──
   settleLog / eventLog 各只留最近 100 条：两本流水只供梗概生成与调试，留尾巴足够，
   不必陪着存档无限长。story 硬上限 2000 条：超出时只从「已摘要」的最旧条目起截
   （水位线之前的部分已浓缩进核心记忆的前情提要，原文截掉不丢信息；回溯阅读靠
   名场面收藏的抄本与提要兜底）；未摘要的条目绝不截——宁可暂时超限，也不能把
   还没摘要的剧情原文弄丢。截断后同步下移水位线下标，两边口径保持一致。 */
const LOG_MAX = 100;
function capLogs(st){
  if(!st) return;
  if(Array.isArray(st.settleLog) && st.settleLog.length > LOG_MAX) st.settleLog = st.settleLog.slice(-LOG_MAX);
  if(Array.isArray(st.eventLog) && st.eventLog.length > LOG_MAX) st.eventLog = st.eventLog.slice(-LOG_MAX);
}
const STORY_MAX = 2000;
function capStory(st){
  if(!st || !Array.isArray(st.story) || st.story.length <= STORY_MAX) return;
  const wm = (st.memory && typeof st.memory.summarizedUpTo === "number" && Number.isFinite(st.memory.summarizedUpTo)) ? st.memory.summarizedUpTo : 0;
  const cut = Math.min(st.story.length - STORY_MAX, Math.max(0, wm));
  if(cut <= 0) return;
  st.story.splice(0, cut);
  if(st.memory) st.memory.summarizedUpTo = wm - cut;
}

/* 回合快照：每回合发送前压栈，支持「回溯一回合」 */
function pushSnapshot(state){
  const snap = deepClone(state);
  snap.snapshots = [];                       // 快照本身不再嵌套快照，防膨胀
  state.snapshots.push(snap);
  if(state.snapshots.length > 30) state.snapshots.shift();
}
function popSnapshot(state){
  const snap = state.snapshots.pop();
  if(!snap) return null;
  snap.snapshots = state.snapshots;          // 保留剩余快照栈
  return snap;
}

/* ── v16：核心记忆里的 AI 摘要行（前情提要 / 前情总述）──
   摘要由 ui16 的 AI 自动摘要写入 memory.core；refreshCoreMemory 每次重建规则
   梗概时必须原样保留这些行，并执行注入封顶：单条正文 ≤600 字、核心记忆总长
   ≤3000 字（v74 随摘要目标长度 300–450 字按比例放宽，v73 前为 400/1800）；
   超出时把最旧的两条摘要合并压成一条更短的总述（纯字符串拼接截断，
   不再调 API），合并永远从最旧的开始——最近的提要优先保留。 */
const CORE_SUMMARY_MAX = 600;
const CORE_TOTAL_MAX = 3000;
function isSummaryLine(l){
  /* v33（审查 P1-7）：新标签用 story 下标口径「剧情第 A–B 条」；旧标签「第 A–B 回合」
     是正文条数口径，老档里已存的行继续认（只读不改写，合并时按其原数字沿用） */
  return typeof l === "string" && (l.startsWith("前情提要（剧情第") || l.startsWith("前情总述（剧情第")
    || l.startsWith("前情提要（第") || l.startsWith("前情总述（第") || l.startsWith("前情总述："));
}
function summaryRangeOf(l){
  const m = typeof l === "string" && l.match(/^前情(?:提要|总述)（(?:剧情)?第(\d+)[-–—](\d+)(?:条|回合)）/);
  return m ? [parseInt(m[1], 10), parseInt(m[2], 10)] : null;
}
function summaryBodyOf(l){
  const i = typeof l === "string" ? l.indexOf("：") : -1;
  return i >= 0 ? l.slice(i + 1) : l;
}
function capCoreMemory(lines){
  const rules = [], sums = [];
  for(const l of lines){ if(typeof l !== "string") continue; (isSummaryLine(l) ? sums : rules).push(l); }
  const truncSum = (l, n) => {
    const i = l.indexOf("：");
    const head = i >= 0 ? l.slice(0, i + 1) : "";
    const body = summaryBodyOf(l);
    return body.length > n ? head + body.slice(0, n) + "…" : l;
  };
  let ss = sums.map(l => truncSum(l, CORE_SUMMARY_MAX));
  const total = () => rules.join("").length + ss.join("").length;
  while(total() > CORE_TOTAL_MAX && ss.length > 1){
    const ra = summaryRangeOf(ss[0]), rb = summaryRangeOf(ss[1]);
    const head = (ra && rb) ? `前情总述（剧情第${ra[0]}–${rb[1]}条）：` : "前情总述：";
    const body = (summaryBodyOf(ss[0]) + " " + summaryBodyOf(ss[1])).slice(0, 450);
    ss = [head + body, ...ss.slice(2)];
  }
  if(total() > CORE_TOTAL_MAX && ss.length === 1){
    ss = [truncSum(ss[0], Math.max(120, CORE_TOTAL_MAX - rules.join("").length - 16))];
  }
  return [...rules, ...ss];
}

/* ── 梗概（核心记忆）生成：规则梗概按事件流水生成；v16 起 AI 摘要行（前情提要）
   由自动摘要另行写入 memory.core，本函数保留它们并封顶（接口不变） ── */
function refreshCoreMemory(state){
  const prev = (state.memory && Array.isArray(state.memory.core)) ? state.memory.core : [];
  const sums = prev.filter(isSummaryLine);
  const lines = [];
  const who = state.card.route === "rogue" ? "散修"
    : state.card.route === "master" ? state.card.sect + "师尊（坐镇" + (state.card.peak || "师尊峰") + "）"
    : state.card.sect + "弟子";
  lines.push(`${state.card.name}，${who}，${state.card.rootGrade}（${state.card.rootAttr.join("、")}），现为${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}，身在${state.location}。`);
  const npcNames = Object.values(state.npcs).map(n => `${n.name}（${n.identity}，好感${n.affection}）`);
  if(npcNames.length) lines.push(`已结识：${npcNames.join("；")}。`);
  const key = state.memory.long.slice(-4);
  if(key.length) lines.push(`近来大事：${key.join("；")}。`);
  state.memory.core = capCoreMemory([...lines, ...sums]);
}
