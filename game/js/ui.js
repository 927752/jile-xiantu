/* ════════════════ 界面层 ════════════════ */
"use strict";

let settings = loadSettings();
let state = null;              // 当前游戏状态（null = 尚未建角）
let sending = false;
let pendingAttrs = null, rerollLeft = 3;

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function toast(msg, ms){
  const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.add("hidden"), ms || 2400);
}
function floatText(txt, cls){
  const layer = $("#float-layer");
  const el = document.createElement("div");
  el.className = "float-txt" + (cls ? " " + cls : "");
  el.textContent = txt;
  el.style.top = (38 + Math.random()*14) + "%";
  layer.appendChild(el);
  setTimeout(() => el.remove(), 2300);
}
function showFloats(list){
  list.forEach((s, i) => setTimeout(() => floatText(s, /好感|修为|获得|提升/.test(s) ? "" : (/灵石|欢愉/.test(s) ? "gold" : "")), i * 260));
}

/* ─────────── 视图切换 ─────────── */
function showView(id){
  ["#view-home","#view-create","#view-story"].forEach(v => $(v).classList.add("hidden"));
  $(id).classList.remove("hidden");
  window.scrollTo(0,0);
}

/* ─────────── 主界面 ─────────── */
function renderHome(){
  if(!state){ $("#tb-name").textContent = "未建角"; return; }
  const c = state.card;
  $("#tb-name").textContent = c.name;
  $("#tb-realm").textContent = `${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]} · ${c.route === "rogue" ? "散修" : c.sect}`;
  $("#tb-stone").textContent = state.stone;
  $("#tb-joy").textContent = state.joy;
  $("#home-date").textContent = fmtTime(state.time) + " · " + state.location;
  const step = MAIN_QUEST_STEPS[state.questStep] || MAIN_QUEST_STEPS[MAIN_QUEST_STEPS.length-1];
  $("#qt-title").textContent = step.title;
  $("#qt-desc").textContent = step.desc;
  const bubble = {
    bind:"哟，宿主。点「进入剧情」，本系统带你飞。",
    enter:"测灵根去啊，愣着干嘛？队伍都排到第三棵松树了。",
    master:"自荐会/立足之事就在眼前，本系统看好你。",
    daily:"账我都记着呢。修炼、历练、撩……咳，结交同道，随你安排。"
  }[state.stage] || "";
  $("#sys-bubble-txt").textContent = bubble;
  $("#demo-tag").style.display = isDemo(settings) ? "" : "none";
  $("#demo-tag").textContent = isDemo(settings) ? "演示模式（未接 API）" : "";
}

/* ─────────── 建角 ─────────── */
function segValue(container){ const b = container.querySelector(".seg-btn.on"); return b ? b.dataset.v : ""; }
function initCreate(){
  const sel = $("#sel-sect");
  sel.innerHTML = SECTS.map(s => `<option>${s}</option>`).join("");
  /* 分段控件 */
  $$(".seg").forEach(seg => {
    seg.addEventListener("click", e => {
      const btn = e.target.closest(".seg-btn"); if(!btn) return;
      seg.querySelectorAll(".seg-btn").forEach(b => b.classList.remove("on"));
      btn.classList.add("on");
      if(seg.id === "seg-route") $("#row-sect").style.display = btn.dataset.v === "rogue" ? "none" : "";
    });
  });
  /* 灵根属性 chips：数量受品级约束 */
  $("#chips-root-attr").addEventListener("click", e => {
    const chip = e.target.closest(".chip"); if(!chip) return;
    const gradeCount = {"天灵根":1,"双灵根":2,"三灵根":3,"四灵根":4,"五灵根":5}[$("#sel-root-grade").value] || 2;
    const on = $$("#chips-root-attr .chip.on");
    if(!chip.classList.contains("on") && on.length >= gradeCount){ toast(`「${$("#sel-root-grade").value}」只能选 ${gradeCount} 种属性`); return; }
    chip.classList.toggle("on");
  });
  $("#sel-root-grade").addEventListener("change", () => {
    const gradeCount = {"天灵根":1,"双灵根":2,"三灵根":3,"四灵根":4,"五灵根":5}[$("#sel-root-grade").value] || 2;
    $$("#chips-root-attr .chip.on").slice(gradeCount).forEach(c => c.classList.remove("on"));
  });
  $$("#chips-root-attr .chip")[1].classList.add("on"); // 默认：木
  rollAndRenderAttrs(readCardDraft());
  $("#btn-reroll").addEventListener("click", () => {
    if(rerollLeft <= 0){ toast("重新随机次数已用完（设定上限 3 次）"); return; }
    rerollLeft--; rollAndRenderAttrs(readCardDraft());
  });
  $("#btn-create-confirm").addEventListener("click", confirmCreate);
  $("#btn-quick-start").addEventListener("click", quickStart);
  $("#create-back").addEventListener("click", () => { renderHome(); showView("#view-home"); });
}
function readCardDraft(){
  const f = $("#create-form");
  const route = segValue($("#seg-route")) || "disciple";
  return {
    name: f.name.value.trim(),
    route,
    sect: route === "rogue" ? "" : $("#sel-sect").value,
    race: f.race.value,
    rootGrade: $("#sel-root-grade").value,
    rootAttr: $$("#chips-root-attr .chip.on").map(c => c.dataset.v),
    physique: f.physique.value,
    sex: segValue($('[data-seg="sex"]')) || "女",
    orientation: f.orientation.value,
    bodyType: segValue($('[data-seg="bodyType"]')) || "匀称",
    appearance: f.appearance.value,
    sensitivity: segValue($('[data-seg="sensitivity"]')) || "中",
    shame: segValue($('[data-seg="shame"]')) || "中",
    stamina: segValue($('[data-seg="stamina"]')) || "中",
    triggers: f.triggers.value
  };
}
function rollAndRenderAttrs(draft){
  pendingAttrs = rollAttributes(draft);
  $("#attr-grid").innerHTML = ATTR_NAMES.map(n =>
    `<div class="attr-item"><span class="an">${n}</span><span class="attr-bar"><i style="width:${pendingAttrs[n]}%"></i></span><span class="av">${pendingAttrs[n]}</span></div>`).join("");
  $("#reroll-left").textContent = `剩 ${rerollLeft} 次`;
}
function startGame(card){
  card.attrs = pendingAttrs || rollAttributes(card);
  state = newGameState(card);
  state.memory.long.push(`${card.name}踏入仙途，绑定系统000。`);
  refreshCoreMemory(state);
  saveToSlot("auto", state, "自动存档");
  renderHome(); showView("#view-home");
  toast(`欢迎来到九州，${card.name}`);
}
function confirmCreate(){
  const card = readCardDraft();
  if(!card.name){ toast("先给角色起个名字吧"); return; }
  if(!card.rootAttr.length){ toast("至少选择一种灵根属性"); return; }
  startGame(card);
}
/* 快速开局：按设定规则随机生成合格角色卡，一键入场（优化项·双开局） */
function quickStart(){
  const pick = arr => arr[Math.floor(Math.random()*arr.length)];
  const grade = pick(["天灵根","双灵根","双灵根","三灵根","三灵根","四灵根","五灵根"]);
  const n = {"天灵根":1,"双灵根":2,"三灵根":3,"四灵根":4,"五灵根":5}[grade];
  const pool = ["金","木","水","火","土","雷","冰","风"], attrs = [];
  while(attrs.length < n) { const a = pick(pool); if(!attrs.includes(a)) attrs.push(a); }
  const route = Math.random() < 0.3 ? "rogue" : "disciple";
  const card = {
    name: pick(["林","苏","沈","江","叶","楚"]) + pick(["晚舟","青崖","听澜","南乔","既白","疏桐","明棠","扶光"]),
    route, sect: route === "rogue" ? "" : pick(SECTS),
    race: pick(["人族","人族","人族","妖族","灵族","半妖"]),
    rootGrade: grade, rootAttr: attrs,
    physique: pick(["凡体","纯阳之体","玄阴之体","玲珑体","剑骨天成","药灵体"]),
    sex: pick(["女","男"]), orientation: "无所谓",
    bodyType: pick(["纤细","匀称","丰盈","健美"]),
    appearance: "（快速开局随机生成，可在心中自行为 TA 描摹）",
    sensitivity: pick(["低","中","高"]), shame: pick(["低","中","高"]), stamina: pick(["弱","中","强"]),
    triggers: ""
  };
  pendingAttrs = rollAttributes(card);
  startGame(card);
  toast("快速开局：角色卡已按设定规则随机生成");
}

/* ─────────── 剧情页 ─────────── */
function enterStory(){
if(!state){ showView("#view-create"); return;}
showView("#view-story");
renderStory();
if(state.story.length === 0 &&!sending){
doTurn("（开局）我睁开眼，环顾四周。", true);
}
}
function renderStory(){
if(!state) return;
$("#story-loc").textContent = state.location;
$("#story-time").textContent = fmtTime(state.time) + ` · 第 ${state.turn} 回合`;
const feed = $("#story-feed");
feed.innerHTML = state.story.map(t => {
if(t.role === "player") return `<div class="turn"><p class="player-line">${esc(t.text)}</p></div>`;
if(t.role === "note") return `<div class="turn"><p class="sys-line">${esc(t.text)}</p></div>`;
if(t.role === "gift") return `<div class="turn"><p class="gift-line">${esc(t.text)}</p></div>`;
return `<div class="turn">${t.text.split(/\n+/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join("")}</div>`;
}).join("");
feed.scrollTop = feed.scrollHeight;
$("#choice-bar").innerHTML = state.choices.map((c, i) =>
`<button class="choice-btn" data-choice="${i}">${esc(c)}</button>`).join("");
$$("#choice-bar.choice-btn").forEach(b => b.addEventListener("click", () => doTurn(state.choices[+b.dataset.choice])));
$("#btn-undo").style.opacity = state.snapshots.length? "1": ".4";
}
async function doTurn(input, isOpening){
if(sending ||!state) return;
const text = (input || "").trim();
if(!text) return;
/* 导演指令先经代码解析（括号大法） */
const dir = parseDirectorCommand(state, text);
if(dir && dir.type === "advance-time"){
const notes = advanceTime(state, dir.days);
state.story.push({ role:"note", text:`${LB}导演台${RB}时间推进 ${dir.days} 天。${notes.join("")}`});
state.choices = [];
saveToSlot("auto", state, "自动存档");
renderStory(); renderHome(); return;
}
if(dir && dir.type === "create-item"){ openItemConfirm(dir); return;}

sending = true;
pushSnapshot(state);
if(!isOpening) state.story.push({ role:"player", text});
state.choices = [];
renderStory();
$("#loading").classList.remove("hidden");
try{
let raw;
if(isDemo(settings)){ await new Promise(r => setTimeout(r, 450)); raw = mockRespond(state, text); if(state.stage === "daily") state.mockIdx++;}
else { raw = await callLLM(settings, assembleMessages(settings, state, text));}
const parsed = parseAndApplySettlement(state, raw);
state.story.push({ role:"story", text: parsed.text});
state.choices = parsed.choices;
state.turn++;
if(parsed.errors.length) state.story.push({ role:"note", text:"（本回合结算未完整落账：" + parsed.errors[0] + "。正文已保留，可在系统面板查看结算日志。）"});
refreshCoreMemory(state);
saveToSlot("auto", state, "自动存档");
renderStory(); renderHome();
if(parsed.applied.length) showFloats(parsed.applied.slice(0, 5));
}catch(e){
const snap = popSnapshot(state);
if(snap) state = snap;
renderStory();
toast("生成失败：" + (e.message || e) + "（已回滚本回合）", 3200);
}finally{
sending = false;
$("#loading").classList.add("hidden");
}
}
function undoTurn(){
if(sending ||!state) return;
const snap = popSnapshot(state);
if(!snap){ toast("没有可回溯的回合了"); return;}
state = snap;
saveToSlot("auto", state, "自动存档");
renderStory(); renderHome();
toast("已回溯到上一回合之前");
}

/* ─────────── 抽屉面板 ─────────── */
const PANEL_TITLES = { char:"角色", bag:"背包", quest:"任务", map:"九州舆图", cave:"仙府", system:"系统"};
function openPanel(kind){
if(!state && kind!== "system"){ toast("先创建角色吧"); showView("#view-create"); return;}
$("#drawer-title").textContent = PANEL_TITLES[kind] || "面板";
$("#drawer-body").innerHTML = PANEL_RENDER[kind]? PANEL_RENDER[kind](): "";
$("#drawer-mask").classList.remove("hidden");
$("#drawer").classList.remove("hidden");
if(PANEL_BIND[kind]) PANEL_BIND[kind]();
}
function closePanel(){
$("#drawer-mask").classList.add("hidden");
$("#drawer").classList.add("hidden");
}

const ITEM_ICON = {"丹药":"🧪","食物":"🍰","酒食":"🍶","饰品":"💍","法器":"🗡️","书籍":"📖","花草":"🌿","材料":"🧱","杂物":"📦"};

const PANEL_RENDER = {
char(){
const c = state.card, expMax = expMaxFor(state.realmIdx, state.stageIdx);
const npcHtml = Object.values(state.npcs).map(n => `
<div class="npc-card">
<div class="npc-top"><span class="npc-name">${esc(n.name)}</span><span class="npc-id">${esc(n.identity)}${n.sect? " · " + esc(n.sect): ""}</span></div>
<div class="aff-bar"><i style="width:${n.affection}%"></i></div>
<div class="aff-num">好感 ${n.affection} / 100 <button class="icon-btn" data-act="fix-aff" data-id="${n.id}" title="手动修正好感（结算三保险）">✎</button></div>
<div class="hint">${n.prefsKnown
? `喜好档案：喜欢 ${n.prefs.likeCat.join("、")} / ${n.prefs.likeTag.join("、")}；讨厌 ${n.prefs.dislikeCat.join("、")}；忌讳 ${n.prefs.tabooCat.join("、")}`
: "喜好档案：尚未摸清（赠送时若命中或触雷，便能发现）"}</div>
</div>`).join("") || `<p class="hint">尚未结识任何人。进入剧情，世界自会把人送到你面前。</p>`;
return `
<div class="sec-title">${esc(c.name)} · ${c.route === "rogue"? "散修": c.sect + "弟子"}</div>
<div class="kv"><span>境界</span><b>${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}</b></div>
<div class="exp-wrap"><i style="width:${Math.min(100, state.exp/expMax*100)}%"></i></div>
<div class="kv"><span>修为</span><b>${state.exp} / ${expMax}</b></div>
<div class="kv"><span>灵石</span><b>${state.stone} <button class="icon-btn" data-act="fix-res" data-k="stone">✎</button></b></div>
<div class="kv"><span>欢愉值（累计 ${state.joyTotal}）</span><b>${state.joy} <button class="icon-btn" data-act="fix-res" data-k="joy">✎</button></b></div>
<div class="kv"><span>灵根</span><b>${c.rootGrade} · ${c.rootAttr.join("、")}</b></div>
<div class="kv"><span>体质 / 种族</span><b>${c.physique} / ${c.race}</b></div>
<div class="kv"><span>所在地</span><b>${esc(state.location)}</b></div>
<div class="sec-title">十维属性</div>
<div class="attr-grid">${ATTR_NAMES.map(n => `<div class="attr-item"><span class="an">${n}</span><span class="attr-bar"><i style="width:${c.attrs[n]}%"></i></span><span class="av">${c.attrs[n]}</span></div>`).join("")}</div>
<div class="sec-title">当前状态</div>
${state.statuses.length? state.statuses.map(s => `<div class="kv"><span>${esc(s.name)}</span><b>${esc(s.note || "")}</b></div>`).join(""): `<p class="hint">无特殊状态。</p>`}
<div class="sec-title">人物 · 好感账本</div>
${npcHtml}
<p class="hint">✎ 为手动修正入口：AI 结算万一出错，可在这里把数值改回来（结算三保险之三）。</p>`;
},
bag(){
if(!state.inventory.length) return `<p class="hint">背包空空如也。剧情中获得的物品会按「大类 + 标签」入池登记，点开任意物品可看它的档案卡。</p>`;
return `<div class="bag-grid">${state.inventory.map(i => `
<button class="bag-cell" data-act="item" data-iid="${i.iid}">
<span class="bc">×${i.count}</span><div class="bi">${ITEM_ICON[i.cat] || "📦"}</div>
<div class="bn">${esc(i.name)}</div><div class="bcat">${i.cat} · ${i.grade}</div>
</button>`).join("")}</div>
<p class="hint" style="margin-top:10px">点开物品可查看档案卡（来历 / 流转记录），并可赠送给已结识的人——赠送的好感由代码按「物品分类 × 对方喜好」结算。</p>`;
},
quest(){
return `<div class="sec-title">主线（流程骨架）</div>` +
MAIN_QUEST_STEPS.map((s, i) => `<div class="kv"><span>${i < state.questStep? "✔": i === state.questStep? "▶": "·"} ${s.title}</span></div><p class="hint" style="margin:2px 0 8px">${s.desc}</p>`).join("") +
`<div class="sec-title">说明</div><p class="hint">一期只有主线骨架锚点（内置流程、不内置剧情）。完整的任务系统（核心类型池 × 修饰池 × 场景池、日常/周常）在二期落地。</p>`;
},
map(){
return `<div class="map-grid">${LOCATIONS.map(l => `
<div class="map-card ${state.location.startsWith(l.name.split(" ")[0]) || state.location === l.name? "here": ""}">
${l.img === "gate"? `<img src="../assets/media-generation-art-opening-gate-0-65c771dd-876d-442a-9633-02b247cd474e.webp" alt="">`: ""}
<div class="mc-body"><div class="mc-name">${l.name}</div><div class="mc-desc">${l.desc}</div>
<button class="mc-go" data-act="travel" data-loc="${l.name}">前往</button></div>
</div>`).join("")}</div>
<p class="hint" style="margin-top:10px">地图是舞台不是剧本：抵达之后发生什么，由 AI 结合世界书与你的行动现场生成。</p>`;
},
cave(){
const made = state.inventory.filter(i => i.origin === "导演造物");
return `<div class="cave-grid">
${[["🛒","商城","二期"],["⚗️","炼丹","二期"],["🔨","炼器","二期"],["🎡","抽奖","二期"],["🏆","成就","三期"],["💞","契约","三期"],["🫧","心声","二期"],["🗺️","秘境","二期"],["📚","图鉴","见下方"]].map(([i,n,p]) =>
`<div class="cave-cell ${p!== "见下方"? "off": ""}"><span class="ci">${i}</span>${n}<span class="cphase">${p}</span></div>`).join("")}
</div>
<div class="sec-title">图鉴 · 造化（导演造物）</div>
${made.length? made.map(i => `<div class="kv"><span>${esc(i.name)}</span><b>${i.cat} · ${i.grade}</b></div>`).join(""): `<p class="hint">暂无造物。用括号指令（如「（获得物品：玄天印）」）亲手造出的物品会收录在这里。</p>`}`;
},
system(){
return `
<div class="sec-title">API 设置（OpenAI 兼容）</div>
<div id="sys-api"></div>
<div class="sec-title">预设（酒馆式条目）</div>
<div id="sys-preset"></div>
<div class="sec-title">世界书（酒馆规格）</div>
<div id="sys-wb"></div>
<div class="sec-title">存档管理</div>
<div id="sys-saves"></div>
<div class="sec-title">结算日志（最近）</div>
<div class="settle-log">${state && state.settleLog.length? state.settleLog.slice(-8).reverse().map(l => `第${l.turn}回合 ${l.ok? "✔": "✘"} ${esc(l.msg)}`).join("<br>"): "暂无记录"}</div>`;
}
};
const PANEL_BIND = {
system(){ renderApiSection(); renderPresetSection(); renderWBSection(); renderSavesSection();}
};

/* 抽屉内事件委托 */
document.addEventListener("click", e => {
const el = e.target.closest("[data-act]");
if(!el) return;
const act = el.dataset.act;
if(act === "item") openItemCard(el.dataset.iid);
if(act === "travel"){
state.location = el.dataset.loc;
state.story.push({ role:"note", text:`你来到了${state.location}。`});
saveToSlot("auto", state, "自动存档");
closePanel(); renderHome(); toast("已抵达 " + state.location);
}
if(act === "fix-res"){
const k = el.dataset.k, cur = state[k];
const v = prompt(`手动修正${k === "stone"? "灵石": "欢愉值"}（当前 ${cur}）`, cur);
if(v!== null &&!isNaN(+v)){ state[k] = Math.max(0, Math.floor(+v)); saveToSlot("auto", state, "自动存档"); openPanel("char"); renderHome();}
}
if(act === "fix-aff"){
const n = state.npcs[el.dataset.id]; if(!n) return;
const v = prompt(`手动修正 ${n.name} 的好感（当前 ${n.affection}，范围 0~100）`, n.affection);
if(v!== null &&!isNaN(+v)){ n.affection = clamp(Math.floor(+v), 0, 100); saveToSlot("auto", state, "自动存档"); openPanel("char");}
}
});

/* ─────────── 模态框 ─────────── */
function openModal(html){
$("#modal-body").innerHTML = html;
$("#modal-mask").classList.remove("hidden");
$("#modal").classList.remove("hidden");
}
function closeModal(){
$("#modal-mask").classList.add("hidden");
$("#modal").classList.add("hidden");
}

/* 物品档案卡（定版6）：属性 + 简介来历 + 流转记录，随经历生长 */
function openItemCard(iid){
const it = state.inventory.find(i => i.iid === iid);
if(!it) return;
const npcs = Object.values(state.npcs);
openModal(`
<div class="item-ico-big">${ITEM_ICON[it.cat] || "📦"}</div>
<h3 style="text-align:center">${esc(it.name)}</h3>
<div style="text-align:center;margin-bottom:8px">
<span class="tag gold">${it.cat}</span>${it.tags.map(t => `<span class="tag">${t}</span>`).join("")}<span class="tag">${it.grade}</span><span class="tag">来源 · ${esc(it.origin)}</span>
</div>
<p class="hint" style="font-size:.85rem;color:var(--ink)">${esc(it.desc)}</p>
<div class="sec-title">流转记录</div>
<div class="settle-log">${it.history.map(h => esc(h)).join("<br>")}</div>
<div class="sec-title">赠送给</div>
${npcs.length? `<div style="display:flex;gap:7px;flex-wrap:wrap">${npcs.map(n =>
`<button class="mini-btn" data-gift="${it.iid}" data-npc="${n.id}">🎁 ${esc(n.name)}（好感 ${n.affection}）</button>`).join("")}</div>`
: `<p class="hint">尚未结识任何人，无法赠送。</p>`}
<div class="m-actions">
<button class="btn-cancel" data-close>关闭</button>
<button class="btn-ok" data-use="${it.iid}">使用</button>
</div>`);
$$("#modal [data-close]").forEach(b => b.addEventListener("click", closeModal));
$$("#modal [data-gift]").forEach(b => b.addEventListener("click", () => doGift(b.dataset.gift, b.dataset.npc)));
$$("#modal [data-use]").forEach(b => b.addEventListener("click", () => useItem(b.dataset.use)));
}
/* 赠送：好感由代码结算（通用好感模块），AI 不参与定价 */
function doGift(iid, npcId){
const it = state.inventory.find(i => i.iid === iid);
const npc = state.npcs[npcId];
if(!it ||!npc) return;
const r = giftAffection(state, npc, it);
removeItem(state, it.name, 1);
state.story.push({ role:"gift", text:`你将「${it.name}」赠予${npc.name} —— ${npc.name}的反应：${r.why}${r.festival? "（节日氛围加成）": ""}，好感 ${r.delta >= 0? "+": ""}${r.delta}${r.discovered? "；你摸清了 TA 的喜好档案！": ""}`});
saveToSlot("auto", state, "自动存档");
closeModal(); closePanel();
renderStory(); renderHome();
floatText(`好感 ${npc.name} ${r.delta >= 0? "+": ""}${r.delta}`, r.delta < 0? "neg": "");
toast(`已赠予${npc.name}（好感结算由代码完成：${r.why}）`);
}
/* 使用（代码侧简易效果，一期）：丹药→修为，食物/酒食→欢愉，书籍→修为 */
function useItem(iid){
const it = state.inventory.find(i => i.iid === iid);
if(!it) return;
let msg = "";
if(it.cat === "丹药"){ state.exp += 15; msg = `服下「${it.name}」，修为 +15`;}
else if(it.cat === "食物" || it.cat === "酒食"){ state.joy += 10; state.joyTotal += 10; msg = `享用「${it.name}」，欢愉值 +10`;}
else if(it.cat === "书籍"){ state.exp += 8; msg = `研读「${it.name}」，修为 +8`;}
else { toast("此物不宜直接使用（可赠送或留待剧情）"); return;}
it.history.push(`${fmtTime(state.time)} · 被使用`);
removeItem(state, it.name, 1);
saveToSlot("auto", state, "自动存档");
closeModal(); closePanel(); renderHome();
floatText(msg, "gold"); toast(msg);
}

/* 括号造物确认卡（定版7）：分类预填可改，品阶默认「待鉴定」，可在卡上自选定级 */
function openItemConfirm(dir){
const c = dir.classified;
openModal(`
<h3>🎁 导演造物 · 确认入池</h3>
<p class="hint">代码已按「查表 → 关键词词典」预分类，你可以改。确认后它将正式登记进物品池，参与一切结算。</p>
<div class="f-row"><label>名称</label><input id="ci-name" value="${esc(dir.name)}"></div>
<div class="f-row"><label>大类</label><select id="ci-cat">${ITEM_CATS.map(x => `<option ${x === c.cat? "selected": ""}>${x}</option>`).join("")}</select></div>
<div class="f-row"><label>标签</label><input id="ci-tags" value="${esc(c.tags.join("、"))}" placeholder="从 ${ITEM_TAGS.slice(0,6).join("/")}… 中选，用顿号分隔"></div>
<div class="f-row"><label>品阶</label><select id="ci-grade">${ITEM_GRADES.map(x => `<option ${x === c.grade? "selected": ""}>${x}</option>`).join("")}</select></div>
<p class="hint">品阶默认为「待鉴定」：首次在剧情中使用时，按你当时的境界定发挥上限；你也可以现在就在上面直接定级——你是导演，你说了算。</p>
<div class="f-row"><label>来历</label><textarea id="ci-desc" rows="2" placeholder="一句话来历（可空，代码会补一句）">${esc(dir.declared.desc || "")}</textarea></div>
<div class="m-actions"><button class="btn-cancel" id="ci-cancel">取消</button><button class="btn-ok" id="ci-ok">确认入池</button></div>`);
$("#ci-cancel").addEventListener("click", closeModal);
$("#ci-ok").addEventListener("click", () => {
const name = $("#ci-name").value.trim() || dir.name;
const tags = $("#ci-tags").value.split(/[、,，]/).map(s => s.trim()).filter(t => ITEM_TAGS.includes(t));
const inst = addItem(state, { name, cat: $("#ci-cat").value, tags, grade: $("#ci-grade").value,
desc: $("#ci-desc").value.trim()}, "导演造物");
state.story.push({ role:"note", text:`${LB}导演台${RB}「${inst.name}」已登记入池（${inst.cat} · ${inst.grade}），收录于图鉴「造化」。`});
state.choices = [];
saveToSlot("auto", state, "自动存档");
closeModal(); renderStory();
toast(`「${inst.name}」已入池`);
});
}

/* ─────────── 系统面板：API 配置 ─────────── */
function renderApiSection(){
const box = $("#sys-api"); if(!box) return;
const p = activeProfile(settings);
box.innerHTML = `
<div class="f-row"><label>演示模式</label>
<label class="switch"><input type="checkbox" id="api-demo" ${settings.demoMode? "checked": ""}><i></i></label>
<span class="hint" style="align-self:center">开 = 用内置 mock 跑全流程（无需 Key）；关且已配 Key = 真实模型</span></div>
${settings.apiProfiles.map(pr => `
<div class="wb-item"><div class="wi-head">
<input type="radio" name="api-active" data-api-active="${pr.id}" ${p && p.id === pr.id? "checked": ""}>
<input type="text" data-api-f="name" data-id="${pr.id}" value="${esc(pr.name)}" placeholder="配置名">
<button class="icon-btn" data-api-del="${pr.id}">🗑</button></div>
<div class="wb-opts">地址 <input type="text" data-api-f="base" data-id="${pr.id}" value="${esc(pr.base)}" placeholder="https://…/v1" style="max-width:190px">
模型 <input type="text" data-api-f="model" data-id="${pr.id}" value="${esc(pr.model)}" placeholder="模型名"></div>
<div class="wb-opts">Key <input type="text" data-api-f="key" data-id="${pr.id}" value="${esc(pr.key)}" placeholder="sk-…" style="max-width:230px"></div>
</div>`).join("")}
<button class="btn-sub" id="api-add">＋ 添加一套配置</button>
<p class="hint" style="margin-top:7px">多套配置一键切换（中转容灾）。配置只存本机 localStorage，不上传任何地方。</p>`;
$("#api-demo").addEventListener("change", e => { settings.demoMode = e.target.checked; saveSettings(settings); renderHome();});
$("#api-add").addEventListener("click", () => {
settings.apiProfiles.push({ id:"api"+Date.now().toString(36), name:"新配置", base:"", key:"", model:""});
if(settings.apiProfiles.length === 1) settings.activeProfileId = settings.apiProfiles[0].id;
saveSettings(settings); renderApiSection();
});
box.querySelectorAll("[data-api-active]").forEach(r => r.addEventListener("change", () => {
settings.activeProfileId = r.dataset.apiActive; saveSettings(settings); renderHome(); toast("已切换 API 配置");
}));
box.querySelectorAll("[data-api-del]").forEach(b => b.addEventListener("click", () => {
settings.apiProfiles = settings.apiProfiles.filter(x => x.id!== b.dataset.apiDel);
saveSettings(settings); renderApiSection();
}));
box.querySelectorAll("[data-api-f]").forEach(inp => inp.addEventListener("change", () => {
const pr = settings.apiProfiles.find(x => x.id === inp.dataset.id);
if(pr){ pr[inp.dataset.apiF] = inp.value.trim(); saveSettings(settings); renderHome();}
}));
}

/* ─────────── 系统面板：预设编辑 ─────────── */
function renderPresetSection(){
const box = $("#sys-preset"); if(!box) return;
box.innerHTML = settings.preset.map((p, i) => `
<div class="preset-item">
<div class="pi-head">
<label class="switch"><input type="checkbox" data-pre-on="${i}" ${p.enabled? "checked": ""} ${p.locked? "disabled": ""}><i></i></label>
<span class="pi-name">${esc(p.name)} ${p.locked? '<span class="lock-note">🔒 锁定：不可编辑/停用/移位</span>': ""}</span>
<button class="icon-btn" data-pre-up="${i}" ${p.locked || i === 0? "disabled": ""}>↑</button>
<button class="icon-btn" data-pre-down="${i}" ${p.locked || i === settings.preset.length-1? "disabled": ""}>↓</button>
</div>
${p.type === "marker"? `<p class="hint" style="margin-top:6px">槽位标记：组装时自动展开为「${esc(p.name)}」的内容。</p>`
: `<textarea rows="4" data-pre-text="${i}" ${p.locked? "readonly": ""}>${esc(p.content)}</textarea>`}
</div>`).join("") +
`<button class="btn-sub" id="pre-add">＋ 添加条目</button>
<button class="btn-sub" id="pre-reset">恢复默认预设</button>`;
box.querySelectorAll("[data-pre-on]").forEach(s => s.addEventListener("change", () => {
settings.preset[+s.dataset.preOn].enabled = s.checked; saveSettings(settings);
}));
box.querySelectorAll("[data-pre-text]").forEach(t => t.addEventListener("change", () => {
settings.preset[+t.dataset.preText].content = t.value; saveSettings(settings);
}));
const swap = (i, j) => { const a = settings.preset; [a[i], a[j]] = [a[j], a[i]]; saveSettings(settings); renderPresetSection();};
box.querySelectorAll("[data-pre-up]").forEach(b => b.addEventListener("click", () => swap(+b.dataset.preUp, +b.dataset.preUp - 1)));
box.querySelectorAll("[data-pre-down]").forEach(b => b.addEventListener("click", () => swap(+b.dataset.preDown, +b.dataset.preDown + 1)));
$("#pre-add").addEventListener("click", () => {
settings.preset.splice(settings.preset.length - 1, 0, { id:"p"+Date.now().toString(36), name:"自定义条目", role:"system", enabled:true, locked:false, type:"text", content:""});
saveSettings(settings); renderPresetSection();
});
$("#pre-reset").addEventListener("click", () => { settings.preset = defaultPreset(); saveSettings(settings); renderPresetSection(); toast("预设已恢复默认");});
}

/* ─────────── 系统面板：世界书编辑 ─────────── */
const WB_POS_LABELS = {0:"角色前",1:"角色后",2:"作者注前",3:"作者注后",4:"@指定深度",5:"示例前",6:"示例后",7:"出口"};
function renderWBSection(){
const box = $("#sys-wb"); if(!box) return;
box.innerHTML = settings.worldbook.map((e, i) => `
<div class="wb-item">
<div class="wi-head">
<label class="switch"><input type="checkbox" data-wb-on="${i}" ${!e.disable? "checked": ""}><i></i></label>
<input type="text" data-wb-f="comment" data-i="${i}" value="${esc(e.comment || "")}" placeholder="条目名">
<button class="icon-btn" data-wb-del="${i}">🗑</button>
</div>
<textarea rows="3" data-wb-f="content" data-i="${i}">${esc(e.content || "")}</textarea>
<div class="wb-opts">
<label><input type="checkbox" data-wb-f="constant" data-i="${i}" ${e.constant? "checked": ""}> 常驻</label>
关键词 <input type="text" data-wb-f="key" data-i="${i}" value="${esc(e.key || "")}" placeholder="逗号分隔">
位置 <select data-wb-f="position" data-i="${i}">${Object.entries(WB_POS_LABELS).map(([v,l]) => `<option value="${v}" ${+v === (e.position?? 0)? "selected": ""}>${l}</option>`).join("")}</select>
深度 <input type="text" data-wb-f="depth" data-i="${i}" value="${e.depth?? 4}" style="max-width:38px">
排序 <input type="text" data-wb-f="insertion_order" data-i="${i}" value="${e.insertion_order?? 100}" style="max-width:44px">
<label><input type="checkbox" data-wb-f="useProbability" data-i="${i}" ${e.useProbability? "checked": ""}> 概率</label>
<input type="text" data-wb-f="probability" data-i="${i}" value="${e.probability?? 100}" style="max-width:38px">%
<label><input type="checkbox" data-wb-f="use_regex" data-i="${i}" ${e.use_regex? "checked": ""}> 正则</label>
</div>
</div>`).join("") + `
<div style="display:flex;gap:8px;flex-wrap:wrap">
<button class="btn-sub" id="wb-add" style="flex:1">＋ 添加条目</button>
<button class="btn-sub" id="wb-import-btn" style="flex:1">导入 ST 世界书</button>
<button class="btn-sub" id="wb-export-btn" style="flex:1">导出</button>
<input type="file" id="wb-file" accept=".json" class="hidden">
</div>
<p class="hint" style="margin-top:7px">酒馆规格：常驻/关键词触发（上下文取最近 10 条剧情）、位置、深度、排序、概率、正则，与 SillyTavern JSON 互通。</p>`;
box.querySelectorAll("[data-wb-on]").forEach(s => s.addEventListener("change", () => {
settings.worldbook[+s.dataset.wbOn].disable =!s.checked; saveSettings(settings);
}));
box.querySelectorAll("[data-wb-del]").forEach(b => b.addEventListener("click", () => {
settings.worldbook.splice(+b.dataset.wbDel, 1); saveSettings(settings); renderWBSection();
}));
box.querySelectorAll("[data-wb-f]").forEach(inp => inp.addEventListener("change", () => {
const e = settings.worldbook[+inp.dataset.i], f = inp.dataset.wbF;
if(inp.type === "checkbox") e[f] = inp.checked;
else if(["depth","insertion_order","probability"].includes(f)) e[f] = +inp.value || 0;
else if(f === "position") e[f] = +inp.value;
else e[f] = inp.value;
saveSettings(settings);
}));
$("#wb-add").addEventListener("click", () => {
settings.worldbook.push({ uid:"wb"+Date.now().toString(36), comment:"新条目", key:"", content:"",
constant:false, disable:false, position:0, depth:4, insertion_order:100, probability:100, useProbability:false, use_regex:false, role:0});
saveSettings(settings); renderWBSection();
});
$("#wb-import-btn").addEventListener("click", () => $("#wb-file").click());
$("#wb-file").addEventListener("change", ev => {
const file = ev.target.files[0]; if(!file) return;
file.text().then(txt => {
try{
const imported = importSTWorldBook(JSON.parse(txt));
settings.worldbook.push(...imported);
saveSettings(settings); renderWBSection();
toast(`已导入 ${imported.length} 条世界书条目`);
}catch(err){ toast("导入失败：不是有效的世界书 JSON");}
});
});
$("#wb-export-btn").addEventListener("click", () => {
const out = { entries: {}};
settings.worldbook.forEach(e => { out.entries[e.uid] = {...e, order: e.insertion_order};});
downloadFile("worldbook.json", JSON.stringify(out, null, 2));
});
}
/* SillyTavern 世界书 JSON → 内部条目（兼容 {entries:{uid:{…}}} 与数组两种形态） */
function importSTWorldBook(json){
const rawList = Array.isArray(json)? json
: (json.entries? Object.values(json.entries): (json.data && json.data.character_book? json.data.character_book.entries: null));
if(!rawList) throw new Error("bad format");
return rawList.map(e => ({
uid: "wb" + Date.now().toString(36) + Math.floor(Math.random()*9999),
comment: e.comment || e.name || "",
key: Array.isArray(e.key)? e.key.join(","): (e.key || (Array.isArray(e.keys)? e.keys.join(","): "")),
content: e.content || "",
constant:!!e.constant, disable:!!e.disable,
position: (typeof e.position === "number"? e.position: 0),
depth: e.depth?? 4,
insertion_order: e.insertion_order?? e.order?? 100,
probability: e.probability?? 100,
useProbability:!!(e.useProbability?? e.use_probability),
use_regex:!!e.use_regex,
role: e.role?? 0
}));
}

/* ─────────── 系统面板：存档 ─────────── */
function renderSavesSection(){
const box = $("#sys-saves"); if(!box) return;
const saves = loadSaves();
const slots = ["auto","s1","s2","s3"];
box.innerHTML = slots.map(id => {
const s = saves[id];
return `<div class="save-slot"><div class="ss-main">
<div class="ss-name">${id === "auto"? "自动存档": "存档位 " + id.slice(1)}${s? " · " + esc(s.name): ""}</div>
<div class="ss-meta">${s? new Date(s.savedAt).toLocaleString() + " · " + esc(s.state.card.name) + " · " + REALMS[s.state.realmIdx] + REALM_STAGES[s.state.stageIdx]: "（空）"}</div></div>
${id!== "auto"? `<button class="mini-btn" data-save-to="${id}">保存</button>`: ""}
${s? `<button class="mini-btn" data-load-from="${id}">读取</button><button class="mini-btn" data-exp="${id}">导出</button>`: ""}
</div>`;
}).join("") + `
<div style="display:flex;gap:8px">
<button class="btn-sub" id="save-import-btn" style="flex:1">导入存档文件</button>
<input type="file" id="save-file" accept=".json" class="hidden">
</div>
<p class="hint" style="margin-top:7px">游戏每回合自动存档；每回合开始前留有快照，剧情页可「回溯」一回合。</p>`;
box.querySelectorAll("[data-save-to]").forEach(b => b.addEventListener("click", () => {
if(!state){ toast("尚无进行中的游戏"); return;}
saveToSlot(b.dataset.saveTo, state); renderSavesSection(); toast("已保存");
}));
box.querySelectorAll("[data-load-from]").forEach(b => b.addEventListener("click", () => {
const s = loadSaves()[b.dataset.loadFrom];
if(!s) return;
state = s.state;
saveToSlot("auto", state, "自动存档");
closePanel(); renderHome(); showView("#view-home");
toast("已读取存档：" + s.name);
}));
box.querySelectorAll("[data-exp]").forEach(b => b.addEventListener("click", () => {
const s = loadSaves()[b.dataset.exp];
if(s) downloadFile("jilexianxia-save.json", JSON.stringify(s.state, null, 2));
}));
$("#save-import-btn").addEventListener("click", () => $("#save-file").click());
$("#save-file").addEventListener("change", ev => {
const file = ev.target.files[0]; if(!file) return;
file.text().then(txt => {
try{
const st = JSON.parse(txt);
if(!st.card ||!st.card.name) throw new Error("bad");
state = st; saveToSlot("auto", state, "自动存档");
closePanel(); renderHome(); showView("#view-home");
toast("存档导入成功");
}catch(err){ toast("导入失败：不是有效的存档文件");}
});
});
}
function downloadFile(name, text){
const a = document.createElement("a");
a.href = URL.createObjectURL(new Blob([text], { type:"application/json"}));
a.download = name; a.click();
setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
