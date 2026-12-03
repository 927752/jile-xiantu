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
    memory: { core: [], long: [] },               // 核心记忆（梗概行）/ 长期记忆（大事记行）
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
    stats: { breakthroughs: 0, realmsDone: 0 }    // 主线触发计数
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

/* ── 梗概（核心记忆）生成：一期用事件流水摘要（二期改 AI 总结，接口不变） ── */
function refreshCoreMemory(state){
  const lines = [];
  const who = state.card.route === "rogue" ? "散修"
    : state.card.route === "master" ? state.card.sect + "师尊（坐镇" + (state.card.peak || "师尊峰") + "）"
    : state.card.sect + "弟子";
  lines.push(`${state.card.name}，${who}，${state.card.rootGrade}（${state.card.rootAttr.join("、")}），现为${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}，身在${state.location}。`);
  const npcNames = Object.values(state.npcs).map(n => `${n.name}（${n.identity}，好感${n.affection}）`);
  if(npcNames.length) lines.push(`已结识：${npcNames.join("；")}。`);
  const key = state.memory.long.slice(-4);
  if(key.length) lines.push(`近来大事：${key.join("；")}。`);
  state.memory.core = lines;
}
