/* ════════════════ 状态与存档 ════════════════
   所有数值状态由代码托管（清单总原则2）：AI 只能通过结算协议「提议」，
   经 engine 校验后写入这里。玩家填写的建角内容原样存储，不经 AI 转手。 */
"use strict";

const LS_SETTINGS = "jlt_settings_v1";
const LS_SAVES = "jlt_saves_v1";

/* ── 全局设置：API 配置组 / 预设 / 世界书（酒馆惯例：全局共享，不随存档走） ── */
function loadSettings(){
  try{
    const raw = localStorage.getItem(LS_SETTINGS);
    if(raw){ const s = JSON.parse(raw); if(s && s.apiProfiles) return s; }
  }catch(e){}
  return {
    apiProfiles: [],            // {id, name, base, key, model}
    activeProfileId: "",
    demoMode: true,             // 无可用配置时自动演示模式；有配置后可手动开关
    worldbook: defaultWorldBook(),
    preset: defaultPreset()
  };
}
function saveSettings(s){ try{ localStorage.setItem(LS_SETTINGS, JSON.stringify(s)); }catch(e){} }

/* ── 游戏状态 ── */
function newGameState(card){
  return {
    version: 1,
    createdAt: Date.now(),
    card: card,                                   // 玩家建角原样（含 attrs 十维）
    realmIdx: 0, stageIdx: 0, exp: 0,             // 境界修为（代码托管）
    stone: 100, joy: 0, joyTotal: 0,              // 灵石 / 欢愉值（当前 / 累计）
    time: {year:1, month:1, day:1},               // 仙历
    location: card.route === "rogue" ? "落霞坊市" : (card.sect + " · 山门"),
    inventory: [],                                // 物品实例 {iid,name,cat,tags,grade,desc,origin,count,history[]}
    npcs: {},                                     // id -> NPC 档案
    npcSeq: 0,
    statuses: [],                                 // {id,name,source,expiresDay,note} 结构化状态（生命周期）
    story: [],                                    // {role:'story'|'player'|'note', text}
    choices: [],
    turn: 0,
    questStep: 0,                                 // 主线骨架进度（MAIN_QUEST_STEPS 下标）
    stage: "bind",                                // 开局流程锚点：bind→enter→master→daily（仅供 mock 与追踪条）
    memory: { core: [], long: [] },               // 核心记忆（梗概行）/ 长期记忆（大事记行）
    eventLog: [],                                 // 结算事件流水（供梗概生成与调试）
    snapshots: [],                                // 每回合快照（回溯用），上限 30
    settleLog: [],                                // 结算解析日志（失败也记录，清单：解析失败要留痕）
    mockIdx: 0                                    // 演示模式剧本轮转下标
  };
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
  lines.push(`${state.card.name}，${state.card.route === "rogue" ? "散修" : state.card.sect + "弟子"}，${state.card.rootGrade}（${state.card.rootAttr.join("、")}），现为${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}，身在${state.location}。`);
  const npcNames = Object.values(state.npcs).map(n => `${n.name}（${n.identity}，好感${n.affection}）`);
  if(npcNames.length) lines.push(`已结识：${npcNames.join("；")}。`);
  const key = state.memory.long.slice(-4);
  if(key.length) lines.push(`近来大事：${key.join("；")}。`);
  state.memory.core = lines;
}
