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
  }
  return s;
}
function saveSettings(s){ try{ localStorage.setItem(LS_SETTINGS, JSON.stringify(s)); }catch(e){} }

/* ── 游戏状态 ── */
function newGameState(card){
  const isMaster = card.route === "master";
  if(!card.portrait) card.portrait = nextPortrait("", card.sex, card.name);   // v14：主角肖像按性别从头像池定（存进卡，随存档走）
  return {
    version: 1,
    createdAt: Date.now(),
    card: card,                                   // 玩家建角原样（含 attrs 十维）
    realmIdx: isMaster ? 2 : 0, stageIdx: 0, exp: 0,  // 境界修为（代码托管）；师尊线金丹初期起（原设定路线B：已是宗门师尊）
    stone: isMaster ? 5000 : 100,                 // 灵石：师尊按宗门长老身家给 / 欢愉值（当前 / 累计）
    joy: 0, joyTotal: 0,
    time: {year:1, month:1, day:1},               // 仙历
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
    choices: [],
    turn: 0,
    questStep: 0,                                 // 主线骨架进度（MAIN_QUEST_STEPS 下标）
    stage: "bind",                                // 开局流程锚点：bind→enter→master→daily（主线追踪条与主线触发用）
    memory: { core: [], long: [], summarizedUpTo: 0 },  // 核心记忆（梗概行）/ 长期记忆（大事记行）/ v16 AI 摘要水位线（已摘要到的 story 下标）
    eventLog: [],                                 // 结算事件流水（供梗概生成与调试）
    snapshots: [],                                // 每回合快照（回溯用），上限 30
    settleLog: [],                                // 结算解析日志（失败也记录，清单：解析失败要留痕）
    /* ── 二期系统状态 ── */
    quests: { active: [], done: 0, dailyDay: -1, weeklyWeek: -1, mainClaimed: [] }, // 任务：进行中/累计完成/刷新标记/主线已领
    heartVoices: [],                              // 心声存档 {npc, text, when, turn}
    secretRun: null,                              // 秘境进行中 {name, turnsLeft, turnsTotal, modded}
    learned: [],                                  // 已领悟功法（商城功法类，限购 1）
    titles: [],                                   // 称号（抽奖等授予）
    shopBought: {},                               // 商城购买计数 {商品名: 次数}
    stats: { breakthroughs: 0, realmsDone: 0 },   // 主线触发计数
    /* ── v21 世界自运转 ── */
    rumors: [],                                   // 江湖传闻 {id, date, type, rel, text, read}，上限 30 条
    marketBuzz: null,                             // 坊市价格风声 {cat, factor, expiresDay}，同一时间只留最新一条
    /* ── v23 NPC 来信 ── */
    letters: [],                                  // 来信 {id, npcId, name, date, absDay, text, read, replied, replyText}，上限 30 封
    /* ── v24 名场面收藏 ── */
    scenes: [],                                   // 名场面 {id, sid, date, loc, text, speaker}，上限 50 条（满提示先删，不自动删）
    storySeq: 0                                   // story 条目稳定 id（sid）分配计数：只增不减，收藏按 sid 判定
  };
}

/* 旧存档迁移：补齐后加的字段，防新系统读到 undefined */
function ensureState(st){
  if(!st) return st;
  if(!st.quests) st.quests = { active: [], done: 0, dailyDay: -1, weeklyWeek: -1, mainClaimed: [] };
  if(!Array.isArray(st.heartVoices)) st.heartVoices = [];
  if(st.secretRun === undefined) st.secretRun = null;
  if(!Array.isArray(st.learned)) st.learned = [];
  if(!Array.isArray(st.titles)) st.titles = [];
  if(!st.shopBought) st.shopBought = {};
  if(!st.stats) st.stats = { breakthroughs: 0, realmsDone: 0 };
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
  /* 旧存档物品来源文案迁移（统一为「造化」） */
  if(Array.isArray(st.inventory)) for(const it of st.inventory){ if(it.origin === "导演造物") it.origin = "造化"; }
  /* 旧存档 NPC 补分配头像（不重复优先） */
  if(st.npcs){
    const used = new Set(Object.values(st.npcs).map(n => n.portrait).filter(Boolean));
    for(const n of Object.values(st.npcs)){
      if(!n.portrait){ n.portrait = assignPortrait(n, used); if(n.portrait) used.add(n.portrait); }
      if(typeof n.persona !== "string") n.persona = "";   // v17：老档 NPC 小传字段迁移（空 = 尚未生成）
      if(typeof n.lastLetterDay !== "number") n.lastLetterDay = -999999;   // v23：老档 NPC 来信冷却迁移（极小值 = 从未写过信）
    }
  }
  return st;
}

/* 绝对天数（时间联动统一口径） */
function absDay(t){ return (t.year-1)*360 + (t.month-1)*30 + t.day; }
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
  return notes;
}

/* ── 存档：多槽位 localStorage + 导出/导入 JSON ── */
function loadSaves(){
  try{ const raw = localStorage.getItem(LS_SAVES); if(raw) return JSON.parse(raw) || {}; }catch(e){}
  return {};
}
function persistSaves(map){ try{ localStorage.setItem(LS_SAVES, JSON.stringify(map)); }catch(e){ toast("存档写入失败：浏览器存储空间不足"); } }
function saveToSlot(slotId, state, name){
  const map = loadSaves();
  map[slotId] = { name: name || (state.card.name + " 的存档"), savedAt: Date.now(), state: deepClone(state) };
  persistSaves(map);
}
function deepClone(o){ return JSON.parse(JSON.stringify(o)); }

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
   梗概时必须原样保留这些行，并执行注入封顶：单条正文 ≤400 字、核心记忆总长
   ≤1800 字；超出时把最旧的两条摘要合并压成一条更短的总述（纯字符串拼接截断，
   不再调 API），合并永远从最旧的开始——最近的提要优先保留。 */
const CORE_SUMMARY_MAX = 400;
const CORE_TOTAL_MAX = 1800;
function isSummaryLine(l){
  return typeof l === "string" && (l.startsWith("前情提要（第") || l.startsWith("前情总述（第") || l.startsWith("前情总述："));
}
function summaryRangeOf(l){
  const m = typeof l === "string" && l.match(/^前情(?:提要|总述)（第(\d+)[-–—](\d+)回合）/);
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
    const head = (ra && rb) ? `前情总述（第${ra[0]}–${rb[1]}回合）：` : "前情总述：";
    const body = (summaryBodyOf(ss[0]) + " " + summaryBodyOf(ss[1])).slice(0, 300);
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
