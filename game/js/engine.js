/* ════════════════ 引擎：组装 / 世界书 / 结算 / 分类 / 好感 / 输入拦截 ════════════════
核心纪律（清单总原则2、定版3）：AI 出价，代码验价。
AI 回传的一切数值都只是「提议」，必须经本文件的区间校验与钳制才落账。 */
"use strict";

/* ─────────── 结算校验区间（定版3：区间来自原设定好感增减表与修为来源表，一期先定一版） ───────────
好感：日常互动 ±5 以内；重大事件（行尾标注「（重大）」）±20 封顶；总值钳制 [0,100]。
修为：单回合 [-50, +200]（负数对应反噬/受伤，上限对应奇遇）。
欢愉值：单回合 [-100, +200]，余额不低于 0。
灵石：单回合 ±10000，余额不低于 0。
时间：单回合推进不超过 30 天，且只能经 advanceTime 落地。 */
const LIM = { affDaily:5, affMajor:20, expMin:-50, expMax:200, joyMin:-100, joyMax:200, stone:10000, days:30};
const clamp = (v,a,b)=> Math.max(a, Math.min(b, v));

/* ═══════════ 物品分类：四层（定版5） ═══════════
① 内置目录查表 → ② AI 申报验词（类别/标签必须在固定小表内） →
③ 关键词词典按名认类 → ④ 杂物兜底。判断只在入池时发生一次。 */
function classifyItem(name, declared){
declared = declared || {};
const out = { name, cat:"杂物", tags:[], grade:"良品", desc:"", layer:4};
const catHit = ITEM_CATALOG[name];
if(catHit){ out.cat = catHit.cat; out.tags = [...catHit.tags]; out.grade = catHit.grade; out.desc = catHit.desc; out.layer = 1;}
/* 第二层：申报验词（可覆盖查表结果——以申报为准时仍须合规） */
if(declared.cat && ITEM_CATS.includes(declared.cat)){ out.cat = declared.cat; out.layer = out.layer === 1? 1: 2;}
if(Array.isArray(declared.tags)){
const ok = declared.tags.filter(t => ITEM_TAGS.includes(t));
if(ok.length){ out.tags = ok.slice(0,3); if(out.layer > 2) out.layer = 2;}
}
if(declared.grade && ITEM_GRADES.includes(declared.grade)) out.grade = declared.grade;
if(declared.desc) out.desc = String(declared.desc).slice(0,120);
/* 第三层：关键词词典（前两层没定下类别时） */
if(out.layer >= 3 || (!catHit &&!declared.cat)){
for(const rule of KEYWORD_CAT){ if(rule.keys.some(k => name.includes(k))){ out.cat = rule.cat; out.layer = 3; break;}}
if(!out.tags.length){
for(const rule of KEYWORD_TAG){ if(rule.keys.some(k => name.includes(k))) out.tags.push(rule.tag);}
out.tags = out.tags.slice(0,2);
}
}
if(!out.desc) out.desc = `一件${out.cat}，来历见档案记录。`;
return out;
}

/* 物品入池：同名同品阶叠加计数；每次获得都记入档案卡的流转记录（定版6） */
function addItem(state, spec, origin){
const c = classifyItem(spec.name, spec);
const found = state.inventory.find(i => i.name === c.name && i.grade === c.grade);
const rec = `${fmtTime(state.time)} · 得自${origin}`;
if(found){ found.count += spec.count || 1; found.history.push(rec); return found;}
const inst = { iid:"it"+Date.now().toString(36)+Math.floor(Math.random()*999), name:c.name, cat:c.cat,
tags:c.tags, grade:c.grade, desc:spec.desc || c.desc, origin, count:spec.count || 1, history:[rec]};
state.inventory.push(inst);
return inst;
}
function removeItem(state, name, n){
const idx = state.inventory.findIndex(i => i.name === name);
if(idx < 0) return false;
const it = state.inventory[idx];
it.count -= (n || 1);
if(it.count <= 0) state.inventory.splice(idx,1);
return true;
}

/* ═══════════ NPC 档案与好感账本 ═══════════ */
function findNPC(state, name){ return Object.values(state.npcs).find(n => n.name === name) || null;}
function createNPC(state, name, identity, sect){
const exist = findNPC(state, name);
if(exist) return exist;
const pick = (arr,n)=>{ const c=[...arr], o=[]; while(o.length<n && c.length) o.push(c.splice(Math.floor(Math.random()*c.length),1)[0]); return o;};
const npc = {
id:"npc"+(++state.npcSeq), name, identity: identity || "新识", sect: sect || "",
affection: 50, // 定版：好感初始 50（原设定好感表）
prefs: { likeCat: pick(NPC_PREF_POOL.likeCat,2), likeTag: pick(NPC_PREF_POOL.likeTag,2),
dislikeCat: pick(NPC_PREF_POOL.dislikeCat,1), tabooCat: pick(NPC_PREF_POOL.tabooCat,1)},
prefsKnown:false, // 喜好档案：建卡时只有代码知道，玩家需在剧情中「发现」
portrait: assignPortrait({ name, identity: identity || "新识" },
new Set(Object.values(state.npcs).map(n => n.portrait).filter(Boolean))), // 头像：按性别+气质从头像池分配，不重复优先
memories: [] // 该 NPC 的独立记忆（认知隔离：只记其亲历，清单修改点3）
};
state.npcs[npc.id] = npc;
state.memory.long.push(`结识了${identity||""} ${name}。`);
return npc;
}
function applyAffection(state, npc, delta){
const before = npc.affection;
npc.affection = clamp(npc.affection + delta, 0, 100);
return npc.affection - before;
}

/* ═══════════ 通用好感模块（清单第九节）：赠送结算 ═══════════
公式：基础分（品阶） × 喜好系数 × 场景修正，全程代码算，AI 只演反应。
系数：忌讳 ×-1.5 / 讨厌 ×-0.5 / 命中喜欢 ×2 / 无感 ×1。场景修正：节日 ×1.2，其余 ×1。 */
function giftAffection(state, npc, item){
const base = GRADE_BASE[item.grade]?? 8;
let coef = 1, why = "无感";
if(npc.prefs.tabooCat.includes(item.cat)){ coef = -1.5; why = "忌讳";}
else if(npc.prefs.dislikeCat.includes(item.cat)){ coef = -0.5; why = "讨厌";}
else if(npc.prefs.likeCat.includes(item.cat) || item.tags.some(t => npc.prefs.likeTag.includes(t))){ coef = 2; why = "喜欢";}
const fest = FESTIVALS.some(f => f.month === state.time.month && f.day === state.time.day);
const scene = fest? 1.2: 1;
const raw = Math.round(base * coef * scene);
const delta = clamp(raw, -20, 40);
const real = applyAffection(state, npc, delta);
let discovered = false;
if(coef!== 1 &&!npc.prefsKnown){ npc.prefsKnown = true; discovered = true;}
npc.memories.push(`${fmtTime(state.time)}：收到赠礼「${item.name}」，反应：${why}。`);
item.history.push(`${fmtTime(state.time)} · 赠予${npc.name}（好感${real>=0?"+":""}${real}）`);
state.eventLog.push(`赠予${npc.name}「${item.name}」：好感${real>=0?"+":""}${real}（${why}）`);
state.memory.long.push(`将「${item.name}」赠予${npc.name}，对方${why === "喜欢"? "十分欢喜": why === "无感"? "平平收下": "面露不悦"}。`);
return { delta: real, why, discovered, festival: fest};
}

/* ═══════════ 世界书（酒馆规格，审计结论照此实现） ═══════════
激活上下文 = 最近 10 条剧情拼接；constant 直接激活；关键词包含匹配（或正则）；
概率门掷骰。position：0→前 / 1,2,3,6→后 / 4→@深度插入历史 / 5→前。 */
function activateWorldbook(entries, contextText){
const ctx = (contextText || "").toLowerCase();
const before = [], after = [], depth = [];
for(const e of entries){
if(e.disable) continue;
let on =!!e.constant;
if(!on){
const keys = String(e.key || "").split(",").map(k => k.trim()).filter(Boolean);
if(!keys.length) continue;
if(e.use_regex){
on = keys.some(k => { try{ return new RegExp(k, "i").test(contextText);}catch(err){ return false;}});
}else{
on = keys.some(k => ctx.includes(k.toLowerCase()));
}
if(on && e.useProbability && typeof e.probability === "number" && e.probability < 100){
if(Math.random()*100 >= e.probability) on = false;
}
}
if(!on) continue;
const pos = (typeof e.position === "number")? e.position: 0;
if(pos === 4) depth.push(e);
else if(pos === 0 || pos === 5) before.push(e);
else after.push(e);
}
const byOrder = (a,b)=> (a.insertion_order||100) - (b.insertion_order||100);
before.sort(byOrder); after.sort(byOrder); depth.sort(byOrder);
return { before, after, depth};
}

/* ── 状态快照（代码生成，不从历史解析；审计结论） ── */
function buildStateSnapshot(state){
const c = state.card;
const attrs = ATTR_NAMES.map(n => `${n}${c.attrs[n]}`).join(" ");
const npcs = Object.values(state.npcs).map(n => `${n.name}(${n.identity},好感${n.affection})`).join("、") || "暂无";
const sts = state.statuses.map(s => s.name).join("、") || "无";
const bag = state.inventory.map(i => `${i.name}×${i.count}`).join("、") || "空";
const qs = state.quests && state.quests.active.length
? state.quests.active.map(q => `${q.qid}《${q.title}》`).join("；") : "无";
const sr = state.secretRun ? `正在探索秘境「${state.secretRun.name}」（剩 ${state.secretRun.turnsLeft} 回合）` : "无";
return `${LB}主控与当前状态 · 代码快照${RB}
姓名：${c.name}｜路线：${c.route === "rogue"? "散修": "弟子 · " + c.sect}｜种族：${c.race}｜灵根：${c.rootGrade}（${c.rootAttr.join("、")}）｜体质：${c.physique}
外貌：${c.appearance || "未填"}｜触发偏好：${c.triggers || "未填"}
境界：${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}（修为 ${state.exp}/${expMaxFor(state.realmIdx, state.stageIdx)}）
灵石：${state.stone}｜欢愉值：${state.joy}｜时间：${fmtTime(state.time)}｜地点：${state.location}
十维：${attrs}
在场/已结识：${npcs}
当前状态：${sts}
进行中任务：${qs}
秘境：${sr}
背包：${bag}`;
}

/* ═══════════ 提示词组装（固定槽位顺序，审计结论） ═══════════
顺序由预设条目列表驱动：系统规则→世界书前→主控与状态快照→世界书后→
核心记忆→长期记忆→近期剧情→（输出要求）→结算协议（锁定，永远在场）。 */
function assembleMessages(settings, state, playerInput){
refreshCoreMemory(state);
const recentTexts = state.story.slice(-10).map(t => t.text).join("\n");
const wb = activateWorldbook(settings.worldbook, recentTexts + "\n" + playerInput);
const wbText = list => list.map(e => e.content).join("\n");
/* 近期剧情 → 消息序列（最近 14 条） */
const histMsgs = [];
for(const t of state.story.slice(-14)){
if(t.role === "player") histMsgs.push({role:"user", content:t.text});
else if(t.role === "story") histMsgs.push({role:"assistant", content:t.text});
}
/* @深度世界书：按 depth 从最新往回插入 */
for(const e of wb.depth){
const at = Math.max(0, histMsgs.length - (e.depth || 4));
histMsgs.splice(at, 0, {role:"system", content:e.content});
}
const slots = {
worldInfoBefore: wbText(wb.before),
worldInfoAfter: wbText(wb.after),
charState: buildStateSnapshot(state),
memoryCore: state.memory.core.length? LB + "核心记忆" + RB + "\n" + state.memory.core.map(l => "- " + l).join("\n"): "",
memoryLong: state.memory.long.length? LB + "长期记忆 · 大事记" + RB + "\n" + state.memory.long.slice(-10).map(l => "- " + l).join("\n"): ""
};
const expand = s => s.replace(/\{\{char\}\}/g, state.card.name).replace(/\{\{user\}\}/g, state.card.name);
const messages = [];
for(const p of settings.preset){
if(p.type === "marker"){
if(p.marker === "history"){ messages.push(...histMsgs); continue;}
const txt = slots[p.marker] || "";
if(txt && p.enabled) messages.push({role:"system", content:txt});
continue;
}
if(!p.enabled &&!p.locked) continue; // 锁定条目（结算协议）强制在场
if(p.content) messages.push({role: p.role || "system", content: expand(p.content)});
}
messages.push({role:"user", content: playerInput});
return messages;
}

/* ═══════════ LLM 调用（OpenAI 兼容） ═══════════ */
function activeProfile(settings){
return settings.apiProfiles.find(p => p.id === settings.activeProfileId) || settings.apiProfiles[0] || null;
}
function isDemo(settings){
const p = activeProfile(settings);
return settings.demoMode ||!p ||!p.key;
}
async function callLLM(settings, messages){
const p = activeProfile(settings);
if(!p) throw new Error("未配置 API");
const url = p.base.replace(/\/+$/,"") + "/chat/completions";
const res = await fetch(url, {
method:"POST",
headers:{ "Content-Type":"application/json", "Authorization":"Bearer " + p.key},
body: JSON.stringify({ model: p.model || "gpt-4o-mini", messages, temperature: 0.85})
});
if(!res.ok) throw new Error("API 请求失败：" + res.status);
const data = await res.json();
const txt = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
if(!txt) throw new Error("API 返回为空");
return txt;
}

/* ═══════════ 结算解析与落账 ═══════════
三保险（清单）：宽容解析 → 失败保留正文跳过结算并记录 → 状态可在角色面板手改。
解析失败绝不吞正文：正文照常入剧情流，错误写进 settleLog。 */
function parseAndApplySettlement(state, raw){
const result = { text: raw, choices: [], applied: [], errors: [], hearts: []};
/* 摘选项块 */
const optM = raw.match(new RegExp(LB + "选项" + RB + "([\\s\\S]*?)(?:" + LB + "/选项" + RB + "|$)"));
if(optM){
result.choices = optM[1].split("\n").map(s => s.replace(/^\s*(?:\d+[.、．)]|[-·•])\s*/, "").trim()).filter(Boolean).slice(0,4);
result.text = raw.replace(new RegExp(LB + "选项" + RB + "[\\s\\S]*?(?:" + LB + "/选项" + RB + "|$)"), "").trim();
}
/* 摘心声块：剥离后单独存档，绝不进剧情正文（清单修改点4） */
const heartM = result.text.match(new RegExp(LB + "心声" + RB + "([\\s\\S]*?)(?:" + LB + "/心声" + RB + "|$)"));
if(heartM){
for(const ln of heartM[1].split("\n").map(s => s.trim()).filter(Boolean)){
const hm = ln.match(/^(.+?)[:：]\s*(.+)$/);
if(hm) result.hearts.push({ npc: hm[1].trim(), text: hm[2].trim()});
}
result.text = result.text.replace(new RegExp(LB + "心声" + RB + "[\\s\\S]*?(?:" + LB + "/心声" + RB + "|$)"), "").trim();
for(const h of result.hearts){
state.heartVoices.push({ npc: h.npc, text: h.text, when: fmtTime(state.time), turn: state.turn + 1});
}
if(state.heartVoices.length > 60) state.heartVoices = state.heartVoices.slice(-60);
}
/* 摘结算块 */
const setM = result.text.match(new RegExp(LB + "结算" + RB + "([\\s\\S]*?)(?:" + LB + "/结算" + RB + "|$)"));
if(!setM){
result.errors.push("未找到" + LB + "结算" + RB + "块，已跳过结算（正文保留）");
state.settleLog.push({ turn: state.turn + 1, ok:false, msg: result.errors[0]});
return result;
}
result.text = result.text.replace(new RegExp(LB + "结算" + RB + "[\\s\\S]*?(?:" + LB + "/结算" + RB + "|$)"), "").trim();
const lines = setM[1].split("\n").map(s => s.trim()).filter(Boolean);
for(const line of lines){
try{ applySettleLine(state, line, result);}
catch(e){ result.errors.push(`结算行解析失败：「${line}」`);}
}
checkMainTriggers(state, result.applied);
state.settleLog.push({ turn: state.turn + 1, ok: result.errors.length === 0,
msg: result.applied.join("；") || result.errors.join("；") || "无变动"});
return result;
}

function applySettleLine(state, line, result){
let m;
const push = s => result.applied.push(s);
if(m = line.match(/^修为\s*([+-]?\d+)/)){
const d = clamp(parseInt(m[1]), LIM.expMin, LIM.expMax);
state.exp += d;
if(d) push(`修为${d>0?"+":""}${d}`);
/* 境界进阶（基础版）：修为满格自动进阶一小阶，渡劫等复杂规则二期 */
let guard = 0;
while(state.exp >= expMaxFor(state.realmIdx, state.stageIdx) && guard++ < 9){
state.exp -= expMaxFor(state.realmIdx, state.stageIdx);
if(state.stageIdx < 2) state.stageIdx++;
else if(state.realmIdx < REALMS.length - 1){ state.realmIdx++; state.stageIdx = 0; if(state.stats) state.stats.breakthroughs++;}
else { state.exp = expMaxFor(state.realmIdx, state.stageIdx); break;}
const msg = `境界提升至 ${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}！`;
push(msg); state.memory.long.push(msg);
}
if(state.exp < 0) state.exp = 0;
return;
}
if(m = line.match(/^欢愉值\s*([+-]?\d+)/)){
let d = clamp(parseInt(m[1]), LIM.joyMin, LIM.joyMax);
/* 双倍欢愉券生效中：正向收益翻倍（代码记账，状态到期自动失效） */
if(d > 0 && state.statuses.some(s => s.name.includes("双倍欢愉"))) d *= 2;
const real = Math.max(d, -state.joy);
state.joy += real; if(real > 0) state.joyTotal += real;
if(real) push(`欢愉值${real>0?"+":""}${real}`);
return;
}
if(m = line.match(/^灵石\s*([+-]?\d+)/)){
const d = clamp(parseInt(m[1]), -LIM.stone, LIM.stone);
const real = Math.max(d, -state.stone);
state.stone += real;
if(real) push(`灵石${real>0?"+":""}${real}`);
return;
}
if(m = line.match(/^好感[:：]\s*(.+?)\s*([+-]\d+)\s*(（重大）)?/)){
const name = m[1].trim();
const major =!!m[3];
const cap = major? LIM.affMajor: LIM.affDaily;
const want = parseInt(m[2]);
const d = clamp(want, -cap, cap); // 验价：超区间直接钳制
const npc = findNPC(state, name) || createNPC(state, name, "新识", "");
const real = applyAffection(state, npc, d);
push(`好感 ${name} ${real>=0?"+":""}${real}${want!== d? "（已按区间钳制）": ""}`);
if(Math.abs(real) >= 10) state.memory.long.push(`与${name}之间发生了重大变故（好感${real>=0?"+":""}${real}）。`);
return;
}
if(m = line.match(/^物品\+\s*(.+?)(?:（(.+)）)?$/)){
const name = m[1].trim();
let declared = {};
if(m[2]){
const parts = m[2].split(/[，,]/);
const tagPart = (parts[0] || "").split(/[·・]/).map(s => s.trim()).filter(Boolean);
if(tagPart.length){ declared.cat = tagPart[0]; declared.tags = tagPart.slice(1);}
if(parts[1]) declared.grade = parts[1].trim();
}
const inst = addItem(state, { name,...declared}, "剧情所得");
push(`获得物品「${name}」`);
state.memory.long.push(`获得「${name}」（${inst.cat}）。`);
return;
}
if(m = line.match(/^物品-\s*(.+)$/)){
if(removeItem(state, m[1].trim())) push(`失去物品「${m[1].trim()}」`);
return;
}
if(m = line.match(/^新NPC[:：]\s*(.+?)\|(.+?)(?:\|(.+))?$/)){
createNPC(state, m[1].trim(), m[2].trim(), (m[3] || "").trim());
push(`结识 ${m[1].trim()}`);
return;
}
if(m = line.match(/^地点[:：]\s*(.+)$/)){
state.location = m[1].trim(); push(`抵达 ${state.location}`); return;
}
if(m = line.match(/^时间\+\s*(\d+)\s*天/)){
const d = clamp(parseInt(m[1]), 0, LIM.days);
const notes = advanceTime(state, d);
if(d) push(`时间推进 ${d} 天`);
notes.forEach(n => push(n));
return;
}
if(m = line.match(/^状态\+\s*(.+?)(?:（(\d+)天）)?$/)){
const days = m[2]? parseInt(m[2]): 3;
state.statuses.push({ id:"st"+Date.now().toString(36), name:m[1].trim(), source:"剧情",
expiresDay: absDay(state.time) + days, note:`持续约 ${days} 天`});
push(`获得状态「${m[1].trim()}」`);
return;
}
if(m = line.match(/^状态-\s*(.+)$/)){
state.statuses = state.statuses.filter(s => s.name!== m[1].trim());
push(`状态「${m[1].trim()}」解除`);
return;
}
if(m = line.match(/^推进[:：]\s*(\w+)/)){
setStage(state, m[1]); return;
}
if(m = line.match(/^任务完成[:：]\s*(.+)$/)){
const key = m[1].trim();
const q = state.quests.active.find(x => x.qid === key || x.title === key || x.type === key);
if(q){ const r = completeQuest(state, q); if(r) push(r); }
else result.errors.push(`任务完成行指向不存在的任务：「${key}」`);
return;
}
result.errors.push(`无法识别的结算行：「${line}」`);
}

/* 主线锚点推进（骨架流程，非剧情） */
function setStage(state, stage){
const order = ["bind","enter","master","daily"];
const idx = order.indexOf(stage);
if(idx < 0) return;
state.stage = stage;
state.questStep = Math.min(idx, MAIN_QUEST_STEPS.length - 1);
}

/* ═══════════ 输入侧代码拦截：特定格式的输入先经代码处理，不直达 AI ═══════════
支持：登记物品（→分类+确认卡）、时间推进。其余内容原样作为行动发送。
注：此机制只存在于代码层，游戏内一切可见文案均不提及、不教学。 */
function parseDirectorCommand(state, input){
const t = (input || "").trim();
const m = t.match(/^[（(]([\s\S]*?)[）)]\s*$/);
if(!m) return null;
const inner = m[1].trim();
let mm;
if(mm = inner.match(/^(?:获得物品|造物|得到)[:：]?\s*(.+)$/)){
const raw = mm[1].trim();
const parts = raw.split(/[，,]/).map(s => s.trim());
const name = parts[0];
const declared = {};
if(parts[1]){
const tp = parts[1].split(/[·・]/).map(s => s.trim()).filter(Boolean);
if(tp.length){ declared.cat = tp[0]; declared.tags = tp.slice(1);}
}
if(parts[2]) declared.grade = parts[2];
if(parts[3]) declared.desc = parts[3];
return { type:"create-item", name, declared, classified: classifyItem(name, declared)};
}
if(mm = inner.match(/^(?:时间推进|推进时间|跳过|跳月)[:：]?\s*(\d+)\s*天?/)){
return { type:"advance-time", days: clamp(parseInt(mm[1]), 0, 90)};
}
return null;
}

/* ═══════════ 演示模式（内置 mock）：未配 API 也能跑通全流程 ═══════════
mock 严格按结算协议返回 正文 + + ，与真实模型同一条管线。
文案为开局流程骨架的示范叙事，不属于「内置剧情」：正式剧情由玩家接的模型生成。 */
function npcName0(state){ const n = Object.values(state.npcs)[0]; return n ? n.name : "同行者"; }
function mockRespond(state, input){
const c = state.card, name = c.name;
const sect = c.sect || "青云宗";
const masterName = "沈清寒", rogueName = "陆九章";
const stage = state.stage;
const S = (body, settle, opts, heart) => body +
(heart ? "\n" + LB + "心声" + RB + "\n" + heart + "\n" + LB + "/心声" + RB : "") +
"\n" + LB + "结算" + RB + "\n" + settle + "\n" + LB + "/结算" + RB + "\n" + LB + "选项" + RB + "\n" + opts.join("\n") + "\n" + LB + "/选项" + RB;

if(stage === "bind"){
const body =
`晨光落在山门前的青石阶上时，你的脑海里忽然响起一个懒洋洋的声音。

${LB}000：哟，宿主，醒啦？自我介绍一下——我是系统000，你这辈子……哦不，这趟仙途的专属搭子。别紧张，我不收钱，只收热闹。${RB}

${name}——这是你的名字。从今日起，你将以${c.route === "rogue"? "散修": sect + "弟子"}的身份踏入九州。${c.rootGrade}的灵根在你丹田里安安静静地伏着，像一粒还没发芽的种子。山风穿过松林，九千级石阶尽头，晨钟正好敲到第三声。

${LB}000：规矩就三条。第一，你的命是你的，我只负责递刀和看戏；第二，修为、灵石、好感，账都在我这儿记着，谁也别想赖；第三——好好活着，这破地方的风景，值得多看几年。${RB}

你抬起头。${c.route === "rogue"? "落霞坊市的长街在晨光里苏醒过来，听风茶馆的幌子晃了晃，有人正等着给你测一测灵根。": sect + "的山门大开着，两名值守弟子抱剑而立，入门测试的队伍已经排到了第三棵古松下。"}`;
return S(body, "欢愉值+10\n推进：enter",
["前往参加入门测试，测一测灵根成色", "先在附近转转，熟悉环境"]);
}

if(stage === "enter"){
if(c.route === "rogue"){
const body =
`听风茶馆的掌柜是个笑眯眯的中年人，听你说想测灵根，二话不说从柜底摸出一块测灵石。

「手放上去，心里什么都别想。」他说。

测灵石在你掌心下缓缓亮起——${c.rootAttr.join("、")}之光交织，品级正是你填在命格上的${c.rootGrade}。茶馆里几个闲客抬了抬眼皮，其中靠窗的一位游方修士放下茶盏，多看了你两眼。

${LB}000：看见没，靠窗那个，叫陆九章，走南闯北的老散修。他看你的眼神，跟看一块璞玉似的——宿主，你的仙途开场，比我想的热闹。${RB}

掌柜把测灵石收回去，笑呵呵道：「散修这条路不好走，但自由。小友若缺个引路人，茶馆西巷的陆先生，倒是常帮衬新人。」`;
return S(body, `新NPC：${rogueName}|游方修士|散修\n修为+15\n推进：master`,
["去西巷拜访陆九章", "在坊市逛逛，置办些行走江湖的物件"]);
}
const body =
`测灵台前排着长队，轮到你时，执事长老连眼皮都没抬：「手，按上去。」

测灵石应声而亮。${c.rootAttr.join("、")}色光华自石心漫出，品级一栏，分明映着「${c.rootGrade}」四字。长老终于抬起头，上下打量你一眼，提笔在名册上勾了一笔：「根骨不差。下一关，师尊自荐——三日后，四峰长老齐聚揽月台，看上谁，是你的造化；没人看上，就去外门从杂役做起。」

${LB}000：听见没宿主，三日后就是你的「选秀大会」。别慌，就你这${c.attrs["容貌"]}分的脸和${c.attrs["资质"]}分的资质，本系统把话放这儿——抢手的命。${RB}

你收回手，掌心还残留着测灵石的微凉。揽月台的方向云雾缭绕，隐约有鹤唳传来。`;
return S(body, "修为+20\n时间+1天\n推进：master",
["回住处调息，为三日后做准备", "去藏书阁翻翻入门功法"]);
}

if(stage === "master"){
if(c.route === "rogue"){
const body =
`西巷尽头的小院里，陆九章正在晒一院子的草药。见你来，他也不起身，只指了指对面的石凳：「坐。测灵石的光，我在茶馆看见了。」

「散修没有师门，」他倒了杯粗茶推给你，「但可以有朋友。我走过的地方多，认识的人杂，你若不嫌弃，往后这条路上，多个照应。」他顿了顿，又笑，「当然，我这人有个毛病——爱管闲事。你要真出了事，我多半会去捞你。」

${LB}000：宿主，瞧见没，这就是散修的「拜师礼」——没有三跪九叩，一杯粗茶，人情就算是定下了。这老陆，是个能处的人。${RB}

茶香混着草药的苦气，院墙外是坊市的喧闹。你的仙途，没有山门，却也有了第一个落脚处。临走时，陆九章塞给你一本旧书：「拿着，路上解闷，也长见识。」`;
return S(body, `好感：${rogueName}+5（重大）\n物品+九州风物志（书籍·雅致，良品）\n推进：daily`,
["回住处翻看《九州风物志》", "向陆九章请教附近的修炼之地"]);
}
const body =
`揽月台上，四峰长老列座。轮到你上前时，剑峰的方向忽然安静了一瞬——一位青衣长老放下茶盏，目光落在你身上，像落在一段没写完的剑谱上。

「${name}。」他开口，声音不高，却压住了满台的风，「我是${sect}剑峰${masterName}。你的灵根与剑有缘，性子也合我的眼。从今日起，你入我门下。」

满台哗然。三跪九叩的拜师礼行得仓促又郑重，你额头触到揽月台冰凉的石面时，听见他在你头顶轻轻说了一句：「起来吧。往后剑道长夜，我替你掌灯。」

${LB}000：宿主！瞧见没！剑峰首座亲自收徒！本系统就说你是抢手的命——哎哎，你稳住，别笑得太明显，仙风道骨，仙风道骨懂不懂？${RB}

礼成。${masterName}袖中滑出一只玉瓶落在你掌心：「凝神丹，今夜调息时服下。明日卯时，剑峰演武场，我亲自看你的根基。」`;
return S(body, `新NPC：${masterName}|师尊|${sect}\n好感：${masterName}+8（重大）\n物品+凝神丹（丹药·清雅·实用，珍品）\n推进：daily`,
["回房服下凝神丹，潜心调息", "先去剑峰熟悉环境，认认路"],
`${masterName}：这孩子的眼睛太干净了……罢了，既然入了我门下，便护到底。`);
}

/* ── 秘境进行中：探索回合（出境结算由代码 tick 完成） ── */
if(state.secretRun){
const sr = state.secretRun;
const left = sr.turnsLeft - 1;
const body =
`秘境「${sr.name}」深处，灵气浓得几乎凝成水雾。你小心翼翼地向前探去，脚下的路时隐时现，耳边只有自己的呼吸和远处不知名的轻响。

${LB}000：稳住，宿主。这地方的规矩就一条——走完它，活着出去。还剩 ${Math.max(left,0)} 段路，本系统陪你数着。${RB}

行至一处岔口，左侧有微光透出，右侧隐隐有流水声。你屏息凝神，把神识缓缓探了出去——这一探，竟真探到了些门道，丹田里的灵气也跟着活络了几分。`;
return S(body, "修为+25",
left > 0 ? ["向微光处探去", "循着流水声走", "原地调息片刻再前进"] : ["推开最后一道石门"],
`${npcName0(state)}：这地方……比传闻中还要邪门。跟紧我，别走散。`);
}

/* ── 任务完成回合：玩家在剧情中完成委托后回来对账 ── */
if(/完成任务/.test(input) && state.quests && state.quests.active.length){
const q = state.quests.active.find(x => input.includes(x.qid) || input.includes(x.type) || input.includes(x.title)) || state.quests.active[0];
const body =
`你把这一趟的经过细细说与系统000 听。它安静了片刻，识海里响起一声清脆的落账声。

${LB}000：核验完毕——委托《${q.title}》，确实是你亲手办成的，没有偷工减料。奖励这就发，别催。${RB}

暖流自识海深处漫开，像谁在你耳边轻轻笑了一声。这一日的奔波，总算有了着落。`;
return S(body, `任务完成：${q.qid}`,
["看看还有什么新委托", "回住处歇一歇"]);
}

/* ── daily：按关键词与轮转给出日常回合 ── */
const npc = Object.values(state.npcs)[0];
const npcName = npc? npc.name: masterName;
const idx = state.mockIdx % 3;
if(/修炼|调息|打坐|吐纳/.test(input) || idx === 0){
const body =
`演武场边的静室里，你盘膝坐下，按入门功法运转周天。灵气自百会而入，沿经脉缓缓下行，在丹田里聚成薄薄的一汪。${c.rootAttr[0]}属性的灵气与你最亲近，运转到第三十六周天时，竟比昨日顺畅了许多。

窗外有剑鸣声断续传来，是早课的师兄师姐在练剑。你收功睁眼，指尖萦绕的灵光散去，浑身经脉微微发烫，像泡过一回温泉。

${LB}000：不错不错，这进度本系统很满意。跟你说个实话——修仙这事，天赋定上限，勤奋定下限，你这两样，暂时都不缺。${RB}

静室的门被敲了两下，是送饭的小童：「${name}师${c.sex === "女"? "姐": "兄"}，食堂今日有桂花糕，去晚了可就没啦。」`;
return S(body, "修为+45\n时间+1天",
["去食堂抢桂花糕", "再运转十二周天，巩固修为", "去坊市把手头的材料卖掉"]);
}
if(/坊市|买|卖|逛/.test(input) || idx === 1){
const body =
`落霞坊市一如既往地热闹。丹铺的伙计在门口支了口大锅试药香，器阁二楼有人为一柄飞剑争得面红耳赤。你在一个卖灵植的摊子前蹲下来——摊主是个精瘦的老头，眼皮半耷拉着，摊上却有一株品相极好的凝露草，叶尖的灵露还没散。

「小友识货。」老头掀了掀眼皮，「这株是今晨从云梦山采的，你要诚心要，给你个实在价。」

一番讨价还价，你拿下了凝露草，顺手把怀里多余的符纸匀给了隔壁摊位，换回一串沉甸甸的灵石。

${LB}000：宿主，你这砍价的本事，不去坊市开个摊子真是屈才了。账我记好了——凝露草入包，灵石进账，漂亮。${RB}`;
return S(body, "物品+凝露草（花草·清雅·实用，良品）\n灵石+60\n欢愉值+15",
["拿凝露草去丹房试着炼一炉回春丹", "去听风茶馆坐坐，听听最近的消息"]);
}
const body =
`${npcName}今日在云梦山的瀑布边讲剑理，你赶到时，ta正用一根竹枝在水面上写字，水痕未散，字已成形。

「剑道不在快，在准。」ta头也不回，「你看这瀑布，千钧之力，只落一线——」竹枝轻点，水面应声分开一道笔直的裂口，又缓缓合拢。

你在旁边站着看了一下午，似懂非懂，却把那道水痕记在了心里。临走时，${npcName}从袖中摸出一只小巧的玉簪抛给你：「束发的。整日披头散发，像什么样子。」语气嫌弃，玉簪却是上好的碧玉，簪尾雕着半朵莲。

${LB}000：哟——宿主，有人嘴上嫌弃你，手却很诚实嘛。这簪子，本系统替你记在账上了，收好。${RB}`;
return S(body, `好感：${npcName}+4\n物品+碧玉簪（饰品·雅致·温润，珍品）`,
["郑重道谢，把玉簪束在发间", "请教今日水痕那一剑的道理"],
`${npcName}：披头散发地乱跑，也不怕人笑话……簪子倒衬 ta。`);
}

/* ════════════════════════ 二期系统引擎 ════════════════════════ */
const rnd = (a,b)=> Math.round(a + Math.random()*(b-a));
const pickOne = arr => arr[Math.floor(Math.random()*arr.length)];

/* ─────────── 任务系统 ───────────
日常：每日刷新 3 条（类型不重复，随机 0~1 条修饰）；周常：每 7 天 1 条（奖励 ×2）。
完成判定走结算协议「任务完成：编号」一行，由 completeQuest 代码落账。 */
let questSeq = 0;
function makeQuest(state, kind){
  const used = state.quests.active.filter(q => q.kind === kind).map(q => q.type);
  const pool = QUEST_TYPES.filter(t => !used.includes(t.name));
  const t = pickOne(pool.length ? pool : QUEST_TYPES);
  const mod = Math.random() < 0.55 ? pickOne(QUEST_MODIFIERS) : null;
  let reward = rnd(t.joy[0], t.joy[1]);
  if(mod) reward = Math.round(reward * mod.mult);
  if(kind === "weekly") reward *= 2;
  return {
    qid: "Q" + Date.now().toString(36) + (questSeq++),
    kind, type: t.name, modifier: mod ? mod.name : "",
    title: t.name + (mod ? " · " + mod.name : ""),
    reward,
    desc: kind === "weekly" ? "本周的周常委托，完成后欢愉值翻倍计。" : "系统000 今日推送的委托，在剧情中完成它，再回来对账。",
    day: absDay(state.time)
  };
}
function ensureQuests(state){
  ensureState(state);
  const today = absDay(state.time);
  const week = Math.floor(today / 7);
  if(state.quests.dailyDay !== today){
    state.quests.active = state.quests.active.filter(q => q.kind !== "daily");
    for(let i = 0; i < 3; i++) state.quests.active.push(makeQuest(state, "daily"));
    state.quests.dailyDay = today;
  }
  if(state.quests.weeklyWeek !== week){
    state.quests.active = state.quests.active.filter(q => q.kind !== "weekly");
    state.quests.active.push(makeQuest(state, "weekly"));
    state.quests.weeklyWeek = week;
  }
}
function completeQuest(state, q){
  const idx = state.quests.active.findIndex(x => x.qid === q.qid);
  if(idx < 0) return null;
  state.quests.active.splice(idx, 1);
  state.quests.done++;
  let joy = q.reward;
  if(state.statuses.some(s => s.name.includes("双倍欢愉"))) joy *= 2;
  state.joy += joy; state.joyTotal += joy;
  let extra = "";
  if(state.quests.done % 3 === 0){ addItem(state, { name:"抽奖券" }, "任务奖励"); extra = "；里程碑奖励：抽奖券 +1"; }
  state.eventLog.push(`完成任务《${q.title}》：欢愉值 +${joy}`);
  state.memory.long.push(`完成了系统任务《${q.title}》。`);
  return `任务《${q.title}》完成：欢愉值+${joy}${extra}`;
}
function skipQuest(state, q){
  const idx = state.quests.active.findIndex(x => x.qid === q.qid);
  if(idx < 0) return false;
  state.quests.active.splice(idx, 1);
  return true;
}
/* 主线触发点：条件达成即发放（系统000 记账），每条只领一次 */
function checkMainTriggers(state, applied){
  if(!state.quests) return;
  const push = applied || [];
  for(const t of MAIN_TRIGGERS){
    if(state.quests.mainClaimed.includes(t.id)) continue;
    let met = false;
    if(t.cond === "stage-daily") met = state.stage === "daily";
    else if(t.cond === "breakthrough") met = state.stats.breakthroughs >= 1;
    else if(t.cond === "realm-done") met = state.stats.realmsDone >= 1;
    else if(t.cond === "rep50") met = (state.card.attrs["声望"] || 0) >= 50;
    else if(t.cond === "rep80") met = (state.card.attrs["声望"] || 0) >= 80;
    else if(t.cond === "aff100") met = Object.values(state.npcs).some(n => n.affection >= 100);
    if(met){
      state.quests.mainClaimed.push(t.id);
      state.joy += t.joy; state.joyTotal += t.joy;
      push.push(`主线《${t.title}》达成：欢愉值+${t.joy}`);
      state.memory.long.push(`主线达成：《${t.title}》。`);
    }
  }
}

/* ─────────── 商城 ───────────
购买全程代码落账：扣灵石 → 按 kind 分发（进背包 / 领悟功法 / 即时生效）。 */
function shopItem(name){ return SHOP_ITEMS.find(i => i.name === name) || null; }
function buyShopItem(state, name){
  const it = shopItem(name);
  if(!it) return { ok:false, msg:"无此商品" };
  if(it.kind === "gongfa" && state.learned.includes(it.name)) return { ok:false, msg:"已领悟，不可重复购买" };
  if(state.stone < it.price) return { ok:false, msg:`灵石不足（需 ${it.price}，现有 ${state.stone}）` };
  state.stone -= it.price;
  state.shopBought[it.name] = (state.shopBought[it.name] || 0) + 1;
  let msg = "";
  if(it.name === "随机福袋"){
    if(Math.random() < 0.5){ const j = rnd(80, 260); state.joy += j; state.joyTotal += j; msg = `福袋开出：欢愉值 +${j}`; }
    else { const g = pickOne(SHOP_ITEMS.filter(x => x.kind === "item" && x.name !== "随机福袋"));
      addItem(state, { name: g.name, cat: g.gameCat, tags: g.tags, grade: g.grade, desc: g.desc }, "商城福袋"); msg = `福袋开出：「${g.name}」已入背包`; }
  } else if(it.kind === "gongfa"){
    state.learned.push(it.name); msg = `已领悟《${it.name}》`;
  } else if(it.kind === "service"){
    const ef = it.effect || {};
    if(ef.attr){ state.card.attrs[ef.attr] = clamp((state.card.attrs[ef.attr] || 0) + (ef.amt || 0), 0, 99); msg = `生效：${ef.attr} +${ef.amt}（永久）`; }
    else if(ef.status){ state.statuses.push({ id:"st"+Date.now().toString(36)+Math.floor(Math.random()*99), name: ef.status, source:"商城", expiresDay: absDay(state.time) + (ef.days || 1), note:`持续约 ${ef.days || 1} 天` }); msg = `生效：状态「${ef.status}」（${ef.days || 1} 天）`; }
  } else {
    addItem(state, { name: it.name, cat: it.gameCat, tags: it.tags, grade: it.grade, desc: it.desc }, "商城购买");
    msg = `「${it.name}」已入背包`;
  }
  state.eventLog.push(`商城购买「${it.name}」：-${it.price} 灵石`);
  return { ok:true, msg };
}

/* ─────────── 抽奖 ───────────
概率按原设定 R55/SR28/SSR12/UR5 代码掷骰；奖池内容亦按原设定表。 */
function rollRarity(){
  let r = Math.random() * 100;
  for(const [k, w] of LOTTERY_RATES){ if(r < w) return k; r -= w; }
  return "R";
}
function applyLotteryPrize(state, rarity){
  const shopPool = f => SHOP_ITEMS.filter(f);
  const gainItem = it => { addItem(state, { name: it.name, cat: it.gameCat, tags: it.tags, grade: it.grade, desc: it.desc }, "抽奖"); return `「${it.name}」`; };
  const gainJoy = (a,b) => { const j = rnd(a,b); state.joy += j; state.joyTotal += j; return `欢愉值 +${j}`; };
  const gainAttr = amt => { const n = pickOne(ATTR_NAMES); state.card.attrs[n] = clamp((state.card.attrs[n] || 0) + amt, 0, 99); return `属性「${n}」永久 +${amt}`; };
  const roll = Math.random();
  if(rarity === "R"){
    if(roll < 0.30) return gainJoy(50, 120);
    if(roll < 0.55) return gainItem(pickOne(shopPool(x => x.kind === "item" && (x.cat === "药物/情毒" || x.cat === "催眠/精神"))));
    if(roll < 0.75){ addItem(state, { name:"跳过任务券" }, "抽奖"); return "「跳过任务券」"; }
    if(roll < 0.90){ state.statuses.push({ id:"st"+Date.now().toString(36), name:"灵光乍现（属性临时+8）", source:"抽奖", expiresDay: absDay(state.time) + 1, note:"持续约 1 天" }); return "临时状态：灵光乍现（1 天）"; }
    addItem(state, { name:"拒绝免罚券" }, "抽奖"); return "「拒绝免罚券」";
  }
  if(rarity === "SR"){
    if(roll < 0.25) return gainJoy(150, 350);
    if(roll < 0.45) return gainItem(pickOne(shopPool(x => x.kind === "item" && x.price <= 500)));
    if(roll < 0.60){ addItem(state, { name:"秘境改造券", count:2 }, "抽奖"); return "「秘境改造券」×2"; }
    if(roll < 0.75) return gainAttr(3);
    if(roll < 0.88){ addItem(state, { name:"道具试用券", count:2 }, "抽奖"); return "「道具试用券」×2"; }
    addItem(state, { name:"共感符" }, "抽奖"); return "「共感符」";
  }
  if(rarity === "SSR"){
    if(roll < 0.25) return gainJoy(400, 800);
    if(roll < 0.45){ const g = [0,1,2].map(() => gainItem(pickOne(shopPool(x => x.kind === "item")))); return g.join("、"); }
    if(roll < 0.60){ const g = pickOne(shopPool(x => x.kind === "gongfa" && !state.learned.includes(x.name))) || pickOne(shopPool(x => x.kind === "gongfa")); if(!state.learned.includes(g.name)) state.learned.push(g.name); return `稀有功法《${g.name}》已领悟`; }
    if(roll < 0.75) return gainAttr(6);
    if(roll < 0.90) return gainItem(pickOne(shopPool(x => x.price >= 500)));
    addItem(state, { name:"秘境改造券", count:5 }, "抽奖"); return "「秘境改造券」×5";
  }
  /* UR */
  if(roll < 0.25) return gainJoy(800, 1500);
  if(roll < 0.45){ const g = [0,1,2,3,4].map(() => gainItem(pickOne(shopPool(x => x.kind === "item")))); return g.join("、"); }
  if(roll < 0.60){ const g = shopItem("合欢宗秘传"); if(g && !state.learned.includes(g.name)) state.learned.push(g.name); return "顶级功法《合欢宗秘传》已领悟"; }
  if(roll < 0.75) return gainAttr(10);
  if(roll < 0.90){ const g = [0,1].map(() => gainItem(pickOne(shopPool(x => x.price >= 500)))); return g.join("、"); }
  if(!state.titles.includes("星图宠儿")) state.titles.push("星图宠儿");
  return "称号「星图宠儿」";
}
function drawLottery(state){
  /* 费用：优先消耗抽奖券，否则 100 灵石 */
  const ticket = state.inventory.find(i => i.name === "抽奖券");
  if(ticket) removeItem(state, "抽奖券", 1);
  else if(state.stone >= LOTTERY_COST_STONE) state.stone -= LOTTERY_COST_STONE;
  else return { ok:false, msg:`抽奖需要 1 张抽奖券或 ${LOTTERY_COST_STONE} 灵石` };
  const rarity = rollRarity();
  const prize = applyLotteryPrize(state, rarity);
  state.eventLog.push(`抽奖：${rarity} · ${prize}`);
  return { ok:true, rarity, prize };
}

/* ─────────── 炼丹（简版） ───────────
成功率 = 50 + 灵力/4（封顶 92），药灵体 +10；极品 6%（双倍产出）；
偏差 15%（产出随机其他丹方成品）；其余失败，失败时小概率沾染丹气状态。 */
function alchemyRate(state){
  let r = 50 + Math.floor((state.card.attrs["灵力"] || 50) / 4);
  if(state.card.physique === "药灵体") r += 10;
  return clamp(r, 40, 92);
}
function craftAlchemy(state, recipe){
  for(const [mat, n] of Object.entries(recipe.needs)){
    const own = state.inventory.find(i => i.name === mat);
    if(!own || own.count < n) return { ok:false, msg:`材料不足：${mat} 需 ${n}` };
  }
  for(const [mat, n] of Object.entries(recipe.needs)) removeItem(state, mat, n);
  const rate = alchemyRate(state), roll = Math.random() * 100;
  if(roll < 6){ addItem(state, { name: recipe.out, count:2 }, "亲手炼制"); return { ok:true, kind:"极品", msg:`极品！「${recipe.out}」×2 已入背包` }; }
  if(roll < rate){ addItem(state, { name: recipe.out }, "亲手炼制"); return { ok:true, kind:"成功", msg:`成丹：「${recipe.out}」已入背包` }; }
  if(roll < rate + 15){ const other = pickOne(ALCHEMY_RECIPES.filter(r => r.out !== recipe.out)); addItem(state, { name: other.out }, "炼制偏差"); return { ok:true, kind:"偏差", msg:`功效走偏——炼出的竟是「${other.out}」，已入背包` }; }
  let extra = "";
  if(Math.random() < 0.15){ state.statuses.push({ id:"st"+Date.now().toString(36), name:"丹气侵体", source:"炼丹", expiresDay: absDay(state.time) + 1, note:"持续约 1 天" }); extra = "，丹气侵体（1 天）"; }
  return { ok:true, kind:"失败", msg:"这一炉没能成丹，材料已耗尽" + extra };
}

/* ─────────── 秘境 ───────────
进入后复用剧情管线：每回合 tick 倒数，到 0 自动出境结算（欢愉区间掷骰 + 掉落/状态）。
改造券进入：奖励 ×1.5 并消耗 1 张秘境改造券。 */
function enterSecretRealm(state, def, modded){
  ensureState(state);
  if(state.secretRun) return { ok:false, msg:"已在秘境之中" };
  if(modded){
    const t = state.inventory.find(i => i.name === "秘境改造券");
    if(!t) return { ok:false, msg:"没有秘境改造券" };
    removeItem(state, "秘境改造券", 1);
  }
  state.secretRun = { name: def.name, turnsLeft: def.turns, turnsTotal: def.turns, modded: !!modded, joy: def.joy };
  state.location = "秘境 · " + def.name;
  state.eventLog.push(`进入秘境「${def.name}」${modded ? "（已改造）" : ""}。`);
  return { ok:true };
}
function tickSecretRealm(state){
  ensureState(state);
  if(!state.secretRun) return null;
  state.secretRun.turnsLeft--;
  if(state.secretRun.turnsLeft > 0) return null;
  const run = state.secretRun;
  state.secretRun = null;
  let joy = rnd(run.joy[0], run.joy[1]);
  if(run.modded) joy = Math.round(joy * 1.5);
  state.joy += joy; state.joyTotal += joy;
  state.stats.realmsDone++;
  const notes = [`秘境「${run.name}」探索完成：欢愉值 +${joy}`];
  if(Math.random() < 0.45){ const drop = pickOne(Object.keys(ITEM_CATALOG).filter(n => ["花草","材料","丹药"].includes(ITEM_CATALOG[n].cat))); addItem(state, { name: drop }, "秘境所得"); notes.push(`秘境所得：「${drop}」已入背包`); }
  if(Math.random() < 0.30){ state.statuses.push({ id:"st"+Date.now().toString(36), name: pickOne(["灵气紊乱","瘴气侵体","心神微荡"]), source:"秘境", expiresDay: absDay(state.time) + 2, note:"持续约 2 天" }); notes.push("秘境余威未消，身上多了一道限时状态（2 天）"); }
  state.memory.long.push(`完整探索了秘境「${run.name}」。`);
  checkMainTriggers(state, notes);
  return notes;
}
