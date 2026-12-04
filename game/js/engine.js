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

/* ═══════════ v14：宗门阵营 ═══════════
判别只看宗门（拜入即定营），不设个人善恶轴。玩家阵营供快照与好感初始修正用。 */
function playerCamp(state){ return state.card.route === "rogue" ? "" : campOfSect(state.card.sect); }
function campsOpposed(a, b){ return (a === "正道" && b === "魔道") || (a === "魔道" && b === "正道"); }

/* ═══════════ v14：属性影响判定表（代码判定，公式汇总见 BUILD_NOTES 第 46 条） ═══════════
十维里没有独立的「体魄 / 神识 / 气运」三项，按下述代行口径执行（判定表注已写明）：
体魄 := 体态（体格） / 神识 := 敏感（感知） / 气运 := 道心（心境澄明则气运自生）。 */
const attrOf = (state, n)=> state.card.attrs[n] != null ? state.card.attrs[n] : 50;
/* 资质 → 修炼收益倍率（v85 拉开差距）：×(0.5 + 资质×0.0167)——
   资质 36→×1.10 / 55→×1.42 / 78→×1.80 / 90→×2.00：天才就是快，杂灵根也不至于爬不动 */
function expGainMult(state){ return 0.5 + attrOf(state, "资质") * 0.0167; }
/* v85：大境界突破成功的代码洗礼——灵力 +3、资质 +1（钳 [1,99]），注记可见。
   两个成功点共用（心魔劫渡过 / 劫后重冲判定成功）；心魔劫的道心 +3 是既有口径，保留不动 */
function onMajorBreakthrough(state, push){
  state.card.attrs["灵力"] = clamp(attrOf(state, "灵力") + 3, 1, 99);
  state.card.attrs["资质"] = clamp(attrOf(state, "资质") + 1, 1, 99);
  if(push) push(`突破洗礼：灵力 +3（现 ${state.card.attrs["灵力"]}）、资质 +1（现 ${state.card.attrs["资质"]}）`);
}
/* 资质 → 大境界突破成功率%：60 + (资质-50)/2，钳制 [35, 90]；小阶进阶仍自动；
   v50：「心魔未退」标记期内再 -10（劫败余威，见下方心魔劫一节） */
function breakthroughChance(state){
  let ch = clamp(60 + (attrOf(state, "资质") - 50) / 2, 35, 90);
  if(xinmoMarkActive(state)) ch = clamp(ch - 10, 5, 90);
  return ch;
}

/* ═══════════ v50：心魔劫完整版（三期收官） ═══════════
口径总纲（与 BUILD_NOTES v50 条目互为表里）：
- 触发：每道大境界关隘（realmIdx → realmIdx+1）首度冲击时，不再当场掷突破率，
  先入心魔劫（grantExp 拦截点）。劫的成败决定这一次突破的最终成败。
- 劫中：固定 3 回合（parseAndApplySettlement 按回合计数，入劫当回合不计），
  玩家正常输入推进剧情；第 3 回合结算落账后由代码掷点判定。
- 判定：胜算 = clamp(基础胜率 + (道心-50), 5, 98)%（基础胜率 v55 起玩家可调，
  settings.xinmoBase 默认 40：道心 50→40% / 90→80%，对玩家明示）。
  劫过 = 突破必成（走现行推进口径）+ 道心 +3 + 记长期记忆；
  劫败 = 修为停六成、不跌境（现行突破失败口径）+ 「心魔未退」标记 30 天。
- 劫败之后：同一道关隘再攒满时改走常规突破判定（breakthroughChance 资质率，
  标记期内 -10——这就是 -10 的落点）；下一道关隘首度冲击时重新入劫。
  已入过劫的关隘记在 state.xinmoTried（from realmIdx）。
- 冻结：xinmo.active 期间 grantExp 只收修为、钳到当前阶满格，境界/小阶一律
  不推进——结算协议此期间提出的跨阶推进在代码层被拦下，AI 只演幻象。
- 标记到期：xinmoMark 存到期仙历日，xinmoMarkActive 按 absDay 惰性判定，
  过期即自动失效（无需清理动作）。 */
/* v55：心魔劫基础胜率开放玩家可调——settings.xinmoBase（默认 40 = v50 旧公式
   常数，老玩家手感不变；系统面板滑杆 10–90、步进 5，loadSettings 负责回填与
   钳制）。胜率全局只此一处出：判定（resolveXinmo）、入劫注记（enterXinmo）、
   快照注入（buildStateSnapshot）、角色面板明示（ui）全部读 xinmoWinRate，
   不许再写死数字。settings 是 ui.js 的顶层 let 全局，engine 的函数都在其
   初始化之后才被调用；typeof + try 兜底：设置未就绪（独立加载/测试）时回落 40 */
function xinmoBaseOf(){
  let b = NaN;
  try{ if(typeof settings !== "undefined" && settings) b = Number(settings.xinmoBase); }catch(e){}
  if(!Number.isFinite(b)) b = 40;
  return clamp(Math.round(b), 10, 90);
}
function xinmoWinRate(state){ return clamp(xinmoBaseOf() + (attrOf(state, "道心") - 50), 5, 98); }
function xinmoActive(state){ return !!(state && state.xinmo && state.xinmo.active); }
function xinmoMarkActive(state){
  return !!(state && typeof state.xinmoMark === "number" && state.xinmoMark > 0 && absDay(state.time) < state.xinmoMark);
}
/* 入劫：置进行态 + 攒一条入劫提示（ui 在回合落账后冲刷为剧情 note 条目） */
function enterXinmo(state){
  const target = REALMS[state.realmIdx + 1];
  state.xinmo = { active: true, targetRealm: target, turns: 0, pendingNotes: [
    { kind: "entry", text: `心魔劫至——冲击${target}之际，识海骤暗，幻象丛生。此劫胜算约 ${Math.round(xinmoWinRate(state))}%（由道心 ${attrOf(state, "道心")} 决定），三回合后见分晓。劫中境界冻结，先渡过眼前这一关。` }
  ]};
  const cap = expMaxFor(state.realmIdx, state.stageIdx);
  if(state.exp > cap) state.exp = cap;
  state.memory.long.push(`冲击${target}之际，心魔劫至。`);
}
/* 判定落账：3 回合满后由 tickXinmo 调用。成败两条路都把结果攒进 pendingNotes，
   ui 冲刷为 note 条目 + toast；applied 同步收一行玩家可见的结算行 */
function resolveXinmo(state, applied){
  const xm = state.xinmo;
  if(!xm || !xm.active) return;
  const target = xm.targetRealm || REALMS[state.realmIdx + 1] || "";
  const ch = xinmoWinRate(state);
  const push = s => { if(applied) applied.push(s); };
  state.xinmo = { active: false, targetRealm: "", turns: 0, pendingNotes: xm.pendingNotes || [] };
  if(Math.random() * 100 < ch){
    state.exp -= expMaxFor(state.realmIdx, state.stageIdx);
    if(state.exp < 0) state.exp = 0;
    state.realmIdx++; state.stageIdx = 0;
    if(state.stats) state.stats.breakthroughs++;
    state.card.attrs["道心"] = clamp(attrOf(state, "道心") + 3, 0, 100);
    push(`心魔劫渡过，突破成功，境界提升至 ${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}！道心 +3（现 ${state.card.attrs["道心"]}）。`);
    onMajorBreakthrough(state, push);
    state.memory.long.push(`渡过心魔劫，突破至${REALMS[state.realmIdx]}，道心愈坚。`);
    state.xinmo.pendingNotes.push({ kind: "result", ok: true,
      text: `心魔劫 · 渡过：幻象尽碎，${target}之门已开——突破成功，境界提升至${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}，道心 +3。` });
  } else {
    state.exp = Math.floor(expMaxFor(state.realmIdx, state.stageIdx) * 0.6);
    state.xinmoMark = absDay(state.time) + 30;
    push(`心魔劫未渡过：冲击${target}未成（胜算约 ${Math.round(ch)}%，由道心决定），修为停在六成，根基未损；心魔未退，此后 30 天内大境界突破率 -10%。`);
    state.memory.long.push(`心魔劫未渡过，冲击${target}未成，心魔未退。`);
    state.xinmo.pendingNotes.push({ kind: "result", ok: false,
      text: `心魔劫 · 未渡过：幻象未碎，冲击${target}未成。修为停在六成，根基未损，攒满可再试；只是心魔未退，30 天内再冲此关更难（突破率 -10%）。` });
  }
}
/* 劫中回合计数：每回合结算解析走完时调用一次（解析成功/失败两条出口都走，
   见 parseAndApplySettlement）。入劫当回合不计（wasActive 为假时直接返回）；
   满 3 回合当场判定——判定点选在主线触发/节拍/成就验算之前，突破计数能被它们读到 */
function tickXinmo(state, result, wasActive){
  if(!wasActive || !xinmoActive(state)) return;
  state.xinmo.turns = Math.max(0, Math.round(Number(state.xinmo.turns) || 0)) + 1;
  if(state.xinmo.turns >= 3) resolveXinmo(state, result ? result.applied : null);
}
/* 修为落账统一入口：正向收益先过资质倍率，再走进阶/突破判定；notes 收集玩家可见的结算行 */
function grantExp(state, base, notes){
  const push = s => { if(notes) notes.push(s); };
  let d = base, mult = 1;
  if(d > 0){ mult = expGainMult(state); d = Math.round(d * mult); }
  state.exp += d;
  if(d) push(`修为${d > 0 ? "+" : ""}${d}${d > 0 && mult !== 1 ? `（资质收益 ×${mult.toFixed(2)}）` : ""}`);
  /* v50 心魔劫冻结：劫中只收修为、钳到当前阶满格，境界/小阶一律不推进——
     结算协议此期间提出的跨阶推进在此被代码层拦下（拦截点就是本函数） */
  if(xinmoActive(state)){
    const capXm = expMaxFor(state.realmIdx, state.stageIdx);
    if(state.exp > capXm) state.exp = capXm;
    if(state.exp < 0) state.exp = 0;
    return d;
  }
  let guard = 0;
  while(state.exp >= expMaxFor(state.realmIdx, state.stageIdx) && guard++ < 9){
    if(state.stageIdx < 2){
      state.exp -= expMaxFor(state.realmIdx, state.stageIdx);
      state.stageIdx++;
      const msg = `境界提升至 ${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}！`;
      push(msg); state.memory.long.push(msg);
    } else if(state.realmIdx < REALMS.length - 1){
      /* v50：大境界跨阶——每道关隘首度冲击先入心魔劫（enterXinmo），劫的成败
         决定本次突破成败，掷突破率的老路让给劫后的重冲（见心魔劫一节口径）；
         已入过劫的关隘（xinmoTried 含当前 realmIdx）走原判定：资质定成功率
         （心魔未退标记期内 -10），失败不掉境界、不伤道基——无死局：
         修为停在六成，攒满再试；突破计数只在成功时 +1（主线触发读它） */
      if(!Array.isArray(state.xinmoTried)) state.xinmoTried = [];
      if(!state.xinmoTried.includes(state.realmIdx)){
        state.xinmoTried.push(state.realmIdx);
        enterXinmo(state);
        break;
      }
      const ch = breakthroughChance(state);
      if(Math.random() * 100 < ch){
        state.exp -= expMaxFor(state.realmIdx, state.stageIdx);
        state.realmIdx++; state.stageIdx = 0;
        if(state.stats) state.stats.breakthroughs++;
        const msg = `突破成功，境界提升至 ${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}！`;
        push(msg); state.memory.long.push(msg);
        onMajorBreakthrough(state, push);
      } else {
        state.exp = Math.floor(expMaxFor(state.realmIdx, state.stageIdx) * 0.6);
        push(`冲击${REALMS[state.realmIdx + 1]}未成（成功率约 ${Math.round(ch)}%，由资质决定），修为停在六成，根基未损，攒满可再试。`);
        state.memory.long.push(`冲击${REALMS[state.realmIdx + 1]}未成，根基未损。`);
        break;
      }
    } else { state.exp = expMaxFor(state.realmIdx, state.stageIdx); break; }
  }
  if(state.exp < 0) state.exp = 0;
  return d;
}
/* 时间流逝的被动结算（由 state.advanceTime 在推进后调用）：
灵力 → 修炼效率：每流逝 1 天积累修为 floor(灵力/12)（灵力 30→2 / 60→5 / 92→7），走 grantExp；
气运（道心代行）→ 奇遇：每次时间推进至多触发一次，概率 clamp(3 + (道心-50)/10, 1, 8)%。 */
function onTimeAdvanced(state, days, notes){
  const per = Math.floor(attrOf(state, "灵力") / 12);
  if(per > 0 && days > 0){
    const at = notes.length;
    grantExp(state, per * days, notes);
    for(let i = at; i < notes.length; i++) if(/^修为/.test(notes[i])) notes[i] = notes[i].replace(/^修为/, "静修积累，修为");
  }
  const ch = clamp(3 + (attrOf(state, "道心") - 50) / 10, 1, 8);
  if(Math.random() * 100 < ch){
    const roll = Math.random();
    if(roll < 0.4){ const g = rnd(20, 80); state.stone += g; notes.push(`奇遇：途中拾得前人遗落的灵石 +${g}。`); }
    else if(roll < 0.75){ const g = rnd(10, 40); state.joy += g; state.joyTotal += g; notes.push(`奇遇：偶遇一场风月雅事，欢愉值 +${g}。`); }
    else { const nm = pickOne(Object.keys(ITEM_CATALOG)); addItem(state, { name: nm }, "奇遇所得"); notes.push(`奇遇：偶得「${nm}」，已入背包。`); }
    state.eventLog.push(`${fmtTime(state.time)}：奇遇触发。`);
  }
}
/* 声望 → 坊市价格：≥80 ×0.85 / ≥50 ×0.92 / ≥30 ×0.97 / <10 ×1.05（生客价）/ 其余 ×1。
   （声望的主线门槛 50/80 为既有触发规则，未动。） */
function shopPrice(state, item){
  const rep = attrOf(state, "声望");
  let factor = rep >= 80 ? 0.85 : rep >= 50 ? 0.92 : rep >= 30 ? 0.97 : rep < 10 ? 1.05 : 1;
  /* v21：江湖传闻的坊市风声——对应大类在有效期内（absDay < expiresDay）再叠一层
     涨/跌系数；到期自动失效，过期记录留着也无害，下次新风声会整体覆盖。
     大类口径：物品实例/目录用 cat，商城货品的游戏大类在 gameCat（cat 是货架名），两者都认 */
  const buzz = state.marketBuzz;
  const itemCat = item ? (item.gameCat || item.cat) : "";
  if(buzz && itemCat && itemCat === buzz.cat && typeof buzz.factor === "number" && absDay(state.time) < buzz.expiresDay)
    factor *= buzz.factor;
  return { price: Math.max(1, Math.ceil(item.price * factor)), factor };
}
/* 抽奖概率（气运微调）：基表 LOTTERY_RATES 的 R55/SR28/SSR12/UR5，
   气运（道心代行）偏移 adj=(道心-50)/25（道心 10→-1.6 / 99→+1.96）：
   UR = clamp(5+adj, 2, 9)，SSR = clamp(12+adj/2, 8, 16)，SR 固定 28，R 取余数。 */
function lotteryWeights(state){
  const adj = (attrOf(state, "道心") - 50) / 25;
  const ur = clamp(5 + adj, 2, 9), ssr = clamp(12 + adj / 2, 8, 16), sr = 28;
  return [["R", 100 - ur - ssr - sr], ["SR", sr], ["SSR", ssr], ["UR", ur]];
}

/* ═══════════ v14：地点——动态本宗家园 + 动态登记 ═══════════
地图列表 = 本宗家园（按路线/宗门动态生成）→ 固定地点 → 本存档注册表。
注册表只存当前存档（state.locRegistry），绝不写回 LOCATIONS 默认数据；
快照只注入当前地点一处（见 buildStateSnapshot）。 */
function homeLocation(state){
  const c = state.card;
  if(c.route === "rogue" || !c.sect) return null;  // 散修旧档无宗门家园，落霞坊市即落脚处（在固定表内）
  if(c.route === "master")
    return { id:"home", name: c.sect + " · " + (c.peak || "师尊峰"), desc:"你坐镇的峰头，洞府、药圃与门下弟子都在此处。", img:"loc_yunmeng", cat:"山", home:true };
  return { id:"home", name: c.sect + " · 山门", desc:"你拜入的宗门山门所在，石阶通云，晨钟暮鼓。", img:"loc_qingyun", cat:"山", home:true };
}
function allLocations(state){
  const out = [];
  const home = homeLocation(state);
  if(home) out.push(home);
  out.push(...LOCATIONS);
  if(Array.isArray(state.locRegistry)) out.push(...state.locRegistry);
  return out;
}
function findLocation(state, name){
  if(!name) return null;
  const all = allLocations(state);
  return all.find(l => l.name === name)
    || all.find(l => name.startsWith(l.name.split(" ")[0]))
    || null;
}
/* 新地点登记（结算协议「新地点」行经此校验）：重名不重复登记、上限 40 条防膨胀、
   分类必须在 LOC_CATS 内（不合规落「山」）、介绍截断 60 字。 */
function registerLocation(state, name, cat, desc){
  name = String(name || "").trim().slice(0, 16);
  if(!name) return null;
  if(!Array.isArray(state.locRegistry)) state.locRegistry = [];
  if(allLocations(state).some(l => l.name === name)) return null;
  if(state.locRegistry.length >= 40) return null;
  const loc = { id:"reg" + Date.now().toString(36) + Math.floor(Math.random() * 999),
    name, cat: LOC_CATS.includes(cat) ? cat : "山",
    desc: String(desc || "").trim().slice(0, 60) || "剧情中抵达的新去处，已记入舆图。" };
  state.locRegistry.push(loc);
  state.memory.long.push(`舆图新增地点：${name}。`);
  return loc;
}

/* ═══════════ 物品分类：三层（v83 重做） ═══════════
① 内置目录查表 → ② AI 申报验词（主 API 在结算块里随回合申报，零额外
调用；类别/标签/品阶必须在固定小表内）→ ③ 中性「杂物」兜底。
v83 起删除旧第三层「关键词词典按名认类」：它把「素女百花春宴帖」（含
「百花」）误归花草、把「极北论剑帖」（含「剑」）误归法器进器位——名字
只是名字，分类只认目录与合规申报。判断只在入池时发生一次。
穿戴位（slot）同样只由类别推导：衣裳→衣、法器→器、饰品→饰（目录或
申报标明 wear/slot 为「佩」且类别为饰品时→佩）；其余类别一律不可穿戴。 */
const SLOT_OF_WEAR = { "衣":"clothes", "佩":"pendant", "饰":"accessory", "器":"weapon" };
function slotForClassified(cat, wearMark){
if(cat === "衣裳") return "clothes";
if(cat === "法器") return "weapon";
if(cat === "饰品") return wearMark === "佩" ? "pendant" : "accessory";
return "";
}
function classifyItem(name, declared){
declared = declared || {};
const out = { name, cat:"杂物", tags:[], grade:"良品", desc:"", slot:"", layer:3};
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
/* v42：宗门标签是特产的档案身份，不许被申报层洗掉——查表命中且
   目录标签带宗门名时强制保留（好感模块的宗门关联靠它识别，见 giftAffection） */
const catSect = catHit ? sectOfTags(catHit.tags) : "";
if(catSect && !out.tags.includes(catSect)) out.tags.push(catSect);
if(!out.desc) out.desc = `一件${out.cat}，来历见档案记录。`;
/* 穿戴位：申报 slot/wear 只作「佩」位标记用（且须与饰品类别一致才算数），
   位次本身一律由类别推导——类别不对，申报什么都不给穿 */
const wearMark = declared.slot === "佩" || declared.wear === "佩" || (catHit && catHit.wear === "佩") ? "佩" : "";
out.slot = slotForClassified(out.cat, wearMark);
return out;
}

/* 物品入池：同名同品阶叠加计数；每次获得都记入档案卡的流转记录（定版6） */
function addItem(state, spec, origin){
const c = classifyItem(spec.name, spec);
if(state.stats && c.grade === "绝品") state.stats.juepin = true;   /* v48：成就账本——绝品入手标记（入池唯一入口，一次置记、幂等） */
const found = state.inventory.find(i => i.name === c.name && i.grade === c.grade);
const rec = `${fmtTime(state.time)} · 得自${origin}`;
if(found){ found.count += spec.count || 1; found.history.push(rec); return found;}
const inst = { iid:"it"+Date.now().toString(36)+Math.floor(Math.random()*999), name:c.name, cat:c.cat,
tags:c.tags, grade:c.grade, desc:spec.desc || c.desc, slot:c.slot, origin, count:spec.count || 1, history:[rec]};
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
/* v42：宗门归一——结算申报的宗门合规（在十五宗内）则从申报；未申报或
   不合规时按权重随机分配一宗（pickNpcSect：十五宗皆可、与玩家同宗略高）。
   自此新建 NPC 必有宗门，门风/小传种子/赠礼关联都有据可依。 */
if(!SECTS.includes(sect)) sect = pickNpcSect(state.card && state.card.route !== "rogue" ? state.card.sect : "");
/* 初始好感 50（原设定好感表）；v14 阵营初始修正：与主控同营 +5，正魔互斥 -15，中立/无营不变 */
let startAff = 50;
const pc = playerCamp(state), nc = campOfSect(sect || "");
if(pc && nc){ if(pc === nc) startAff = 55; else if(campsOpposed(pc, nc)) startAff = 35; }
const npc = {
id:"npc"+(++state.npcSeq), name, identity: identity || "新识", sect: sect || "",
affection: startAff,
prefs: { likeCat: pick(NPC_PREF_POOL.likeCat,2), likeTag: pick(NPC_PREF_POOL.likeTag,2),
dislikeCat: pick(NPC_PREF_POOL.dislikeCat,1), tabooCat: pick(NPC_PREF_POOL.tabooCat,1)},
prefsKnown:false, // 喜好档案：建卡时只有代码知道，玩家需在剧情中「发现」
portrait: assignPortrait({ name, identity: identity || "新识" },
new Set(Object.values(state.npcs).map(n => n.portrait).filter(Boolean))), // 头像：按性别+气质从头像池分配，不重复优先
memories: [], // 该 NPC 的独立记忆（认知隔离：只记其亲历，清单修改点3）
persona: "", // v17 人设小传：建卡后由副 API 异步润色生成（界面层 runNpcPersona），空 = 尚未生成
lastLetterDay: -999999 // v23 来信冷却：他上封信的绝对天数（极小值 = 从未写过，距今恒 ≥7 日）
};
state.npcs[npc.id] = npc;
state.memory.long.push(`结识了${identity||""} ${name}。`);
return npc;
}
/* v70：同批旧相识（Gemini 回稿三之 4 的钩子，只落这一条）——弟子线建角时
   自动记下一名同批入门的旧相识：与玩家同宗、等阶低玩家一等（亲传 → 内门、
   内门 → 外门、外门 → 外门），好感 55，persona 种子带一句同批渊源。
   state.batchmateId 记其 id 防重：建过就不重建（此人若日后被删档也不复活，
   钩子只抛一次）。老档迁移在 state.ensureState 里调本函数补建（只补一次）。
   姓名走 NPC_SURNAMES × NPC_GIVEN 姓名池，与玩家及既有 NPC 不重名。 */
function randomNpcName(state){
const used = new Set(Object.values(state.npcs || {}).map(n => n.name));
if(state.card) used.add(state.card.name);
for(const s of NPC_SURNAMES) for(const g of NPC_GIVEN){ const nm = s + g; if(!used.has(nm)) return nm; }
return "";
}
function ensureBatchmate(state){
const c = state && state.card;
if(!c || c.route !== "disciple") return null;
if(state.batchmateId) return state.npcs[state.batchmateId] || null;   /* 已建过：防重（含已删档，不重建） */
const myRank = discipleRank(state);
if(!myRank) return null;
const name = randomNpcName(state);
if(!name) return null;
const hisRank = myRank === "亲传" ? "内门" : "外门";
const npc = createNPC(state, name, "同批入门的旧相识", c.sect);
npc.affection = 55;
npc.rank = hisRank;
npc.persona = `与${c.name}同批入门的旧相识，同拜入${c.sect}门下，如今是${hisRank}弟子；当年一同在山门前候选、听执事宣规，彼此知根知底，说话不必绕弯子。`;
state.batchmateId = npc.id;
return npc;
}
/* v17：NPC 气质标签（与 data.js assignPortrait 同一张身份→标签表 NPC_TAG_HINTS）——
   人设小传生成时喂给副 API，让小传的笔触贴着此人的气质走 */
function npcTraitTags(npc){
const want = [];
for(const h of NPC_TAG_HINTS) if(h.keys.some(k => (npc.identity || "").includes(k))) want.push(...h.tags);
return [...new Set(want)];
}
function applyAffection(state, npc, delta){
const before = npc.affection;
npc.affection = clamp(npc.affection + delta, 0, 100);
/* v48：契约好感下限——已结契者的好感不因任何事件跌破其契种下限
   （道侣 80 / 师徒 50 / 灵兽 40）；只拦下跌，不代涨。手动修正走面板直写、
   不经此处，玩家说了算，不在此列 */
if(delta < 0 && typeof contractOf === "function"){
const ct = contractOf(state, npc.id);
if(ct){ const fl = CONTRACT_TYPES[ct.type] ? CONTRACT_TYPES[ct.type].floor : 0; if(npc.affection < fl) npc.affection = fl; }
}
return npc.affection - before;
}

/* ═══════════ 通用好感模块（清单第九节）：赠送结算 ═══════════
公式：基础分（品阶） × 喜好系数 × 场景修正 × 社交修正，全程代码算，AI 只演反应。
系数：忌讳 ×-1.5 / 讨厌 ×-0.5 / 命中喜欢 ×2 / 无感 ×1。场景修正：节日 ×1.2，其余 ×1。
社交修正（v14，容貌+媚骨）：1 + ((容貌-50)+(媚骨-50))/200，钳制 [0.6, 1.5]——
容貌媚骨俱佳时同一件礼更动人（约 ×1.47），俱低时约 ×0.73。
v42 宗门关联层（在个人喜好之后、场景/社交修正之前）：物品带宗门标签且
收礼人有宗门时——本宗特产 ×2（高档口径）；档案对头（SECT_FOES）正向
收益 ×0.5，只降收益不倒扣为负；个人负系数（忌讳/讨厌）优先、不叠加。 */
function giftAffection(state, npc, item){
const base = GRADE_BASE[item.grade]?? 8;
let coef = 1, why = "无感";
if(npc.prefs.tabooCat.includes(item.cat)){ coef = -1.5; why = "忌讳";}
else if(npc.prefs.dislikeCat.includes(item.cat)){ coef = -0.5; why = "讨厌";}
else if(npc.prefs.likeCat.includes(item.cat) || item.tags.some(t => npc.prefs.likeTag.includes(t))){ coef = 2; why = "喜欢";}
/* v42 宗门关联层（档案落活，SECT_LORE/SECT_FOES）：物品带宗门标签时——
   收礼人正是该宗门人，按高档口径 ×2，理由记「本宗特产」；收礼人宗门与
   物品宗门是档案对头，正向收益减半，理由带「对头宗门之物」。个人忌讳/
   讨厌优先于宗门层（系数已为负时不叠加）；对头减分只降收益、绝不把正向
   心意倒扣成负数——沿 v14「社交修正只放大正向、不加重惩罚」的同一先例。 */
let sectNote = "";
const itemSect = itemSectOf(item);
if(coef >= 0 && itemSect && npc.sect){
if(npc.sect === itemSect){ coef = 2; why = "本宗特产"; sectNote = "own"; }
else if(sectDislike(npc.sect, itemSect)){ coef = coef * 0.5; sectNote = "foe"; }
}
const whyTxt = sectNote === "foe" ? `${why}·对头宗门之物` : why;
const fest = FESTIVALS.some(f => f.month === state.time.month && f.day === state.time.day);
const scene = fest? 1.2: 1;
const social = clamp(1 + ((attrOf(state, "容貌") - 50) + (attrOf(state, "媚骨") - 50)) / 200, 0.6, 1.5);
let raw = Math.round(base * coef * scene * (coef > 0 ? social : 1));  // 社交修正只放大正向心意，不加重送错礼的惩罚
/* v48：契约加成——赠礼给已结契之人，正向心意再 ×1.15（契约层，账本明示） */
const contracted = typeof contractOf === "function" ? !!contractOf(state, npc.id) : false;
if(raw > 0 && contracted) raw = Math.round(raw * 1.15);
const delta = clamp(raw, -20, 40);
const real = applyAffection(state, npc, delta);
if(state.stats) state.stats.gifts = (state.stats.gifts || 0) + 1;   /* v48：成就账本——赠礼计数（每次赠送 +1，幂等补记点） */
let discovered = false;
if(coef!== 1 &&!npc.prefsKnown){ npc.prefsKnown = true; discovered = true;}
npc.memories.push(`${fmtTime(state.time)}：收到赠礼「${item.name}」，反应：${whyTxt}。`);
item.history.push(`${fmtTime(state.time)} · 赠予${npc.name}（好感${real>=0?"+":""}${real}）`);
state.eventLog.push(`赠予${npc.name}「${item.name}」：好感${real>=0?"+":""}${real}（${whyTxt}）`);
state.memory.long.push(`将「${item.name}」赠予${npc.name}，对方${why === "本宗特产"? "十分欢喜": sectNote === "foe"? "收是收了，只是碍于宗门恩怨，喜色淡了几分": why === "喜欢"? "十分欢喜": why === "无感"? "平平收下": "面露不悦"}。`);
return { delta: real, why: whyTxt, discovered, festival: fest, social, sect: sectNote, contract: contracted };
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
const camp = playerCamp(state);
const identity = c.route === "rogue" ? "散修（无门无派）"
: c.route === "master" ? `师尊 · ${c.sect}（${camp}阵营，坐镇${c.peak || "师尊峰"}，宗门长老，可收徒授业）`
: `弟子 · ${c.sect}（${camp}阵营）`;
const repNature = camp === "魔道" ? "魔道中人，声望即凶名，越高越令人忌惮"
: camp === "正道" ? "正道中人，声望即美名，越高越受敬重" : "";
/* v42：玩家本宗档案摘要常驻注入（简介要点+门风+功法，≤180 字，sectLoreDigest）——
   AI 写剧情时知道主角师门的底细与体面；散修旧档无宗门，不注入 */
const loreDigest = c.route === "rogue" ? "" : sectLoreDigest(c.sect);
const curLoc = findLocation(state, state.location);
const locTxt = state.location + (curLoc && curLoc.desc ? `（${curLoc.desc}）` : "");  // 快照只注入当前地点一处
const recentCtx = state.story.slice(-8).filter(t => t.role === "player" || t.role === "story").map(t => t.text).join("\n");
/* v33 名单收窄（审查 P1-5）：只注入「最近 8 条剧情里出现过的」与「好感 ≥60 的」并集——
   早就不在场的旧相识不再每回合占额度；核心记忆里的已结识名单另有 3000 字总封顶管着（v74 放宽，原 1800），不在此列 */
const npcs = Object.values(state.npcs)
.filter(n => n.affection >= 60 || recentCtx.includes(n.name))
.map(n => `${n.name}(${n.identity},好感${n.affection})`).join("、") || "暂无";
/* v17 人设小传注入：只带「近来在场者」（名字出现在最近 8 条玩家言行/剧情正文里）的小传，
   单条截断 220 字——不在场的人不注入，省额度也防串味 */
const personaLines = Object.values(state.npcs)
.filter(n => n.persona && recentCtx.includes(n.name))
.map(n => `- ${n.name}：${n.persona.length > 220 ? n.persona.slice(0, 220) : n.persona}`);
/* v42 人物门风注入：与上方名单同一批人（好感 ≥60 或近来在场）、有宗门者，
   带其宗门门风一句（原文截断 40 字）——AI 演此人时照门风立骨，与小传互补 */
const sectStyleLines = Object.values(state.npcs)
.filter(n => n.sect && SECT_LORE[n.sect] && (n.affection >= 60 || recentCtx.includes(n.name)))
.map(n => { const w = SECT_LORE[n.sect].门风; return `- ${n.name}（${n.sect}）：${w.length > 40 ? w.slice(0, 40) : w}`; });
/* v21 江湖传闻注入：最近 2 条一行一条——有未读时优先带未读的，否则带最新的；
   主 AI 可在剧情里自然提及，不必逐条播报 */
const allRumors = Array.isArray(state.rumors) ? state.rumors : [];
const unreadRumors = allRumors.filter(r => !r.read);
const rumorPick = (unreadRumors.length ? unreadRumors : allRumors).slice(-2);
const sts = state.statuses.map(s => s.name).join("、") || "无";
/* v45：师尊线玩家注入本宗师尊特色一句（她执掌此峰的气质底色，原文逐字） */
const masterFlavor = c.route === "master" ? (SECT_MASTER_FLAVOR[c.sect] || "") : "";
/* v69：弟子等阶注入——身份一行（宗门 · 等阶 + 待遇提示，亲传另注师承长老门下）；
   待遇文案 v70 已换成 Gemini 回稿骨架提炼句（RANK_TREAT_HINT）。师尊线/散修不注入 */
const rank = discipleRank(state);
const rankLine = rank ? `身份：${c.sect} · ${rank}弟子${rank === "亲传" ? "，师承长老门下" : ""}（${RANK_TREAT_HINT[rank]}）` : "";
/* v73：防串宗提醒——card.sect 是玩家宗门的唯一真相，快照里明示一遍：
   写到主角的宗门/山门/师门时一律以本宗为准，别串成其他宗门（散修无宗门不带） */
const sectGuard = (c.route !== "rogue" && c.sect)
  ? `宗门归属：主角是${c.sect}的人，凡写到主角的宗门、山门、师门，一律以${c.sect}为准，勿串成其他宗门` : "";
/* v70：当前穿戴一行（携带栏口径 wornDisplay）——行头与自选穿戴合报：
   着 X、佩 X、悬 X、饰 X、携 X，空位略过；让主笔写出门场面时有据。
   弟子线报行头、师尊/散修只报自选穿戴，无可报则整行不出现 */
const wornLine = (() => { const verb = { "衣":"着", "佩":"佩", "印":"悬", "饰":"饰", "器":"携" };
  const parts = wornDisplay(state).filter(d => d.text).map(d => `${verb[d.label] || ""}${d.text}`);
  return parts.length ? `当前穿戴：${parts.join("、")}` : ""; })();
/* v70：等阶世界观动态拼装（Gemini 回稿一、二逐字）——弟子线拼「宗门等阶」
   小节 = 通用骨架全文 + 本宗异化词条一段（只拼玩家所在宗门，他宗不拼）；
   师尊线不拼骨架（她是师尊），改拼镜像提示一句（回稿三之 2 的功能性转述）
   + 本宗词条照拼（她治下的宗门空气仍要对）。散修旧档两样都不拼。 */
let rankWorldBlock = "";
if(c.route === "disciple" && rank){
  const lore = SECT_RANK_LORE[c.sect] || "";
  rankWorldBlock = `\n${LB}宗门等阶${RB}\n${RANK_WORLD_SKELETON}${lore ? `\n本宗（${c.sect}）：${lore}` : ""}`;
} else if(c.route === "master"){
  const lore = SECT_RANK_LORE[c.sect] || "";
  rankWorldBlock = `\n${LB}宗门等阶${RB}\n${RANK_MASTER_MIRROR_HINT}${lore ? `\n本宗（${c.sect}）：${lore}` : ""}`;
}
/* v45：当前入门节拍注入——这一拍要演的事 + 按勘验达标与否分的演法提示 */
const cb = currentBeat(state);
const beatHint = cb ? beatHintText(state, cb.beat) : "";
/* v69：测验/入内两拍（链内第 2、3 拍）的提示带上代码已落定的等阶——
   定等是代码的账，AI 只管当场宣布，不要另行改判 */
const rankBeatHint = (cb && rank && (cb.idx === 1 || cb.idx === 2))
  ? `主角入门定等已落定为${rank}弟子（灵根${c.rootGrade}），这一拍宣布结果时照此演，不要另行改判` : "";
/* v70：节拍画风分流（回稿三之 1）——入门节拍链进行中，按落点等阶追加一句
   画风提示：外门走「熬外门、抱团取暖」，内门/亲传走「灵光惊座、长老争抢、
   直入高阶，随之而来的是老资格同门的审视与盛名之累」（回稿原句意） */
const beatStyleHint = (cb && rank) ? (rank === "外门"
  ? "本链画风：主角落点在外门，这一段照「熬外门、抱团取暖」的路子演——日子清苦、同批人彼此照应，不要写得顺风顺水"
  : "本链画风：主角灵根惊人，这一段照「灵光惊座、长老争抢、跳过外门直入内门/亲传」的路子演，随之而来的是老资格同门的审视、站队债与盛名之累，不要只写风光") : "";
const beatLine = cb ? `当前节拍（${cb.chain.label}进程第 ${cb.idx + 1}/${cb.total} 拍）：${cb.beat.title}——${cb.beat.desc}${beatHint ? `（${beatHint}）` : ""}${rankBeatHint ? `（${rankBeatHint}）` : ""}${beatStyleHint ? `（${beatStyleHint}）` : ""}` : "";
/* v33 背包收窄（审查 P1-5）：只列前 20 件，其余以总数带过——全量清单在背包面板里，prompt 不必每回合全抄 */
const bag = state.inventory.length
? state.inventory.slice(0, 20).map(i => `${i.name}×${i.count}`).join("、") + (state.inventory.length > 20 ? `（等共 ${state.inventory.length} 件）` : "")
: "空";
const qs = state.quests && state.quests.active.length
? state.quests.active.map(q => `${q.qid}《${q.title}》`).join("；") : "无";
/* v48：契约名单注入——已结之契一行带过（名字+契种，≤60 字），AI 演关系时知道分量 */
const contractLine = (Array.isArray(state.contracts) && state.contracts.length)
? "已结之契：" + state.contracts.map(ct => `${ct.name}（${(CONTRACT_TYPES[ct.type] || {}).label || ct.type}）`).join("、").slice(0, 60) : "";
const sr = state.secretRun ? `正在探索秘境「${state.secretRun.name}」（剩 ${state.secretRun.turnsLeft} 回合）` : "无";
/* v50：心魔劫专用注入段——只在劫中出现：明示劫中状态与冻结口径，附执念素材
   （核心记忆最近 3 条 + 长期记忆近 3 条）与劫中写作指令、代码胜算（对玩家明示过） */
let xinmoBlock = "";
if(xinmoActive(state)){
const corePick = (state.memory && Array.isArray(state.memory.core) ? state.memory.core : []).slice(-3);
const longPick = (state.memory && Array.isArray(state.memory.long) ? state.memory.long : []).slice(-3);
xinmoBlock = `\n${LB}心魔劫${RB}
当前状态：心魔劫中（第 ${Math.min((state.xinmo.turns || 0) + 1, 3)}/3 回合），冲击目标：${state.xinmo.targetRealm || REALMS[state.realmIdx + 1]}。劫中境界与修为跨阶已被代码冻结，你只管演这场幻象，结算照常出即可（修为可增减，但不会在此期间跨阶）。
心魔所化幻象的素材（取自此人记忆深处——幻象半真半假，专戳其执念与最不敢思及之处，挑最痛的化，不要心软）：
${corePick.length ? corePick.map(l => "- " + l).join("\n") : "- （暂无核心记忆）"}
${longPick.length ? longPick.map(l => "- " + l).join("\n") : ""}
写作指令：幻象里的人与事可以扭曲、夸大、颠倒，专说此人最不敢听的话；但不要替代码判定成败——胜负在第 3 回合后由代码按道心掷定（当前胜算约 ${Math.round(xinmoWinRate(state))}%，道心 ${attrOf(state, "道心")}）。若本回合已是第 3 回合，把幻象推到最紧处便收住，胜负未分，静待判定。`;
}
/* v71：主控人设注入——玩家亲笔写的主角人设（card.persona），拼在主角档案处
   独成一节：非空才拼、原文照拼不裁剪（3000 字上限已在录入端把住，见
   data.js PERSONA_MAX）；空/未填则整节不出现、不留占位行 */
const personaBlock = (typeof c.persona === "string" && c.persona.trim())
? `\n${LB}主控人设${RB}\n${c.persona}` : "";
return `${LB}主控与当前状态 · 代码快照${RB}
姓名：${c.name}｜身份：${identity}｜种族：${c.race}｜灵根：${c.rootGrade}（${c.rootAttr.join("、")}）｜体质：${c.physique}
外貌：${c.appearance || "未填"}｜触发偏好：${c.triggers || "未填"}${personaBlock}
境界：${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}（修为 ${state.exp}/${expMaxFor(state.realmIdx, state.stageIdx)}）${c.startRealmReason ? `\n起步来历：${c.startRealmReason}（此人的起步境界是这么来的，写他入门前后的底子时照此来历，不要另编一套）` : ""}
灵石：${state.stone}｜欢愉值：${state.joy}｜时间：${fmtTime(state.time)}｜地点：${locTxt}
十维：${attrs}${repNature ? `\n声望性质：${repNature}` : ""}${loreDigest ? `\n宗门档案：${loreDigest}` : ""}${masterFlavor ? `\n本宗师尊风范（你执掌此峰待人接物的气质底色）：${masterFlavor}` : ""}${rankLine ? `\n${rankLine}` : ""}${sectGuard ? `\n${sectGuard}` : ""}${wornLine ? `\n${wornLine}` : ""}
在场/已结识：${npcs}${personaLines.length ? `\n人物小传（近来在场者，演绎时照此立人，不要写变样）：\n${personaLines.join("\n")}` : ""}${sectStyleLines.length ? `\n人物门风（下列人物的出身宗门与门风，演绎其言行时照此立骨）：\n${sectStyleLines.join("\n")}` : ""}${rumorPick.length ? `\n江湖近闻（茶楼酒肆间流传的风声，可在剧情里自然提及一二，不要生硬播报）：\n${rumorPick.map(r => "- " + r.text).join("\n")}` : ""}
当前状态：${sts}
进行中任务：${qs}${contractLine ? `\n${contractLine}` : ""}${beatLine ? `\n${beatLine}` : ""}
秘境：${sr}
背包：${bag}${xinmoBlock}${rankWorldBlock}`;
}

/* ═══════════ 提示词组装（v74 顺序：为前缀缓存让路） ═══════════
顺序由预设条目列表驱动：总规则→世界书前→世界书后→核心记忆→长期记忆→
近期剧情→（输出要求）→系统000人设→文风→自定义条目→结算协议（锁定）→
主控与状态快照→玩家输入。快照每回合都变，垫到最后，前面的静态/只增
内容便能形成稳定前缀吃接口前缀缓存（v73 前快照夹在世界书前/后之间，
前缀到它为止就断）。世界书「角色前/角色后」的锚点随之改义：不再以
快照为界，而是以剧情区（核心记忆起）为界——角色前 = 世界书区靠前
（总规则之后），角色后 = 世界书区之末（紧贴剧情区之前）；两桶相对
次序与玩家可感知的效果（世界书内容都在记忆与剧情之前、按各自排序
展开）与旧版一致。@指定深度条目仍按 depth 插回近期剧情消息列，不受
影响。快照本身仍由 charState marker 展开，只是位置挪到了整表之末。 */
function assembleMessages(settings, state, playerInput){
refreshCoreMemory(state);
const recentTexts = state.story.slice(-10).map(t => t.text).join("\n");
const wb = activateWorldbook(settings.worldbook, recentTexts + "\n" + playerInput);
const wbText = list => list.map(e => e.content).join("\n");
/* 近期剧情 → 消息序列（最近 N 条，N = settings.recentWindow，v74 起可调，
   默认 30；坏值回落 30——窗口大小只此一处说了算，摘要侧 ui 同口径读设置） */
const win = (settings && Number.isFinite(settings.recentWindow)) ? settings.recentWindow : 30;
const histMsgs = [];
for(const t of state.story.slice(-win)){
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
/* v79：每回合字数注入行——垫在整表之末（状态快照之后）、玩家输入之前，
   每回合现拼：改滑杆/改模板，下一回合即生效；模板清空则不注入 */
const tcLine = turnCharsLine(settings);
if(tcLine) messages.push({role:"system", content: tcLine});
messages.push({role:"user", content: playerInput});
return messages;
}
/* v79：字数滑杆值归一（300–1600、步进 100、默认 800）——与 state.
   loadSettings 的归一同口径，此处再兜一层（设置对象未经加载时） */
function turnCharsOf(settings){
const n = settings && settings.turnChars;
return Number.isFinite(n) ? Math.max(300, Math.min(1600, Math.round(n / 100) * 100)) : 800;
}
/* v79：拼字数注入行——模板（settings.turnCharsTpl，缺省出厂模板）里的
   {字数} 换成滑杆值；模板空/全空白回 ""（assembleMessages 据此不注入，
   等于关掉字数覆盖、字数听预设的） */
function turnCharsLine(settings){
const tpl = settings && typeof settings.turnCharsTpl === "string" ? settings.turnCharsTpl : DEFAULT_TURNCHARS_TPL;
if(!tpl.trim()) return "";
return tpl.replace(/\{字数\}/g, String(turnCharsOf(settings)));
}

/* ═══════════ LLM 调用（OpenAI 兼容） ═══════════
v16：主/副 API 分工（定版「双模型分工」的落地）——剧情生成走主 API；
摘要等杂活走副 API，副未设置时回退主 API。杂活统一经 pickApi(settings, "sub")
取配置，不再各自找配置（已接：AI 摘要 v16、NPC 人设小传 v17）。 */
function pickApi(settings, role){
const list = settings.apiProfiles || [];
const byId = id => list.find(p => p.id === id) || null;
if(role === "sub") return byId(settings.subApiId) || pickApi(settings, "main");
return byId(settings.mainApiId) || byId(settings.activeProfileId) || list[0] || null;
}
function activeProfile(settings){ return pickApi(settings, "main"); }
/* 是否已连接可用的模型：无配置或缺地址/密钥时，剧情页只显示引导卡，不生成任何内容 */
function hasApi(settings){
const p = activeProfile(settings);
return!!(p && p.base && p.key);
}
/* 杂活是否有 API 可用：副 API 未设置时回退主 API，故只看回退后的结果 */
function hasSubApi(settings){
const p = pickApi(settings, "sub");
return!!(p && p.base && p.key);
}
/* v58：报错必须玩家可读——HTTP 状态翻成人话，并尽量带上接口自己回的那句
   错误说明（如「模型不存在」原文）；配置不全/地址格式不对在发请求之前就
   快速失败，绝不让玩家对着空地址干等到超时 */
function providerErrMsg(bodyText){
try{
const j = JSON.parse(bodyText);
const m = j && j.error && (j.error.message || j.error.code);
if(m) return String(m).slice(0, 90);
}catch(e){}
return "";
}
function apiHttpError(status, bodyText){
const hints = {
400: "请求被接口拒绝——模型名或参数可能不对",
401: "密钥可能不对，或已经失效",
403: "密钥没有这个权限，或被接口拒绝",
404: "没找到这个接口——接口地址可能填错",
429: "请求太频繁，或额度不足",
500: "接口那边出了问题", 502: "接口那边出了问题", 503: "接口那边暂时忙不过来", 504: "接口那边响应太慢"
};
let msg = "接口返回 " + status + "：" + (hints[status] || "请求没有成功");
const pm = providerErrMsg(bodyText);
if(pm && !msg.includes(pm)) msg += "（接口原话：" + pm + "）";
const e = new Error(msg);
e.status = status;
return e;
}
/* 发请求前的配置体检：缺地址/缺密钥/地址不是 http(s) 开头——立即抛可读错，不重试 */
function assertApiUsable(p){
if(!p) throw new Error("尚未接入模型：先到「系统 → API 设置」填好接口地址与密钥");
if(!p.base || !String(p.base).trim()) throw new Error("接口地址还没填：到「系统 → API 设置」补上接口地址");
if(!/^https?:\/\//i.test(String(p.base).trim())) throw new Error("接口地址不对：要填以 https:// 开头的完整地址（现在填的像是缺了开头）");
if(!p.key || !String(p.key).trim()) throw new Error("密钥还没填：到「系统 → API 设置」补上密钥");
}
/* 整段响应 → 正文：不是 JSON（如地址填错打到了网页、回了一页 HTML）给可读错 */
function chatContentFromJson(rawText){
let data = null;
try{ data = JSON.parse(rawText); }catch(e){}
if(!data) throw new Error("接口返回的内容不是模型响应——接口地址可能填错（回过来的像是一页网页）");
const txt = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
if(!txt) throw new Error("API 返回为空（模型没有给出任何内容）");
return txt;
}
/* v75：正文与推理内容分开取——带推理的模型（如 deepseek-flash）可能把输出
   全写进 reasoning_content、content 留空。全局口径不变（正文为空照旧报错，
   推理文字绝不许漏进剧情正文）；只有显式声明要兜底的调用方（如定数解析）
   才拿 reasoning 再抠一遍。非 JSON 响应同样给可读错。 */
function chatPartsFromJson(rawText){
let data = null;
try{ data = JSON.parse(rawText); }catch(e){}
if(!data) throw new Error("接口返回的内容不是模型响应——接口地址可能填错（回过来的像是一页网页）");
const msg = (data.choices && data.choices[0] && data.choices[0].message) || {};
return { content: typeof msg.content === "string" ? msg.content : "",
reasoning: typeof msg.reasoning_content === "string" ? msg.reasoning_content : "" };
}
/* v59：拉取模型列表——GET {base}/models，与 callLLM 同一拼 URL 口径
   （base 去尾斜杠再拼），带 Bearer 密钥；配置不全先经 assertApiUsable
   快速失败、不发请求；30 秒超时；失败一律翻成玩家可读的原因。
   返回模型 id 数组（去重、保接口原序）；空列表也作失败报出。 */
async function fetchModelList(p){
assertApiUsable(p);
const url = String(p.base).trim().replace(/\/+$/,"") + "/models";
const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(), 30000);
let res;
try{
res = await fetch(url, { method:"GET", headers:{ "Authorization":"Bearer " + p.key }, signal: ctrl.signal });
}catch(e){
if(ctrl.signal.aborted) throw new Error("拉取超时（30 秒没等到回应）——网络可能不稳，也可以手动填写模型名");
throw new Error("网络错误，连不上这个接口——检查一下地址与网络，也可以手动填写模型名");
}finally{ clearTimeout(timer); }
const rawText = await res.text();
if(!res.ok) throw apiHttpError(res.status, rawText);
let data = null;
try{ data = JSON.parse(rawText); }catch(e){}
if(!data) throw new Error("接口返回的内容不是模型列表——接口地址可能填错，也可以手动填写模型名");
const rows = Array.isArray(data.data) ? data.data : (Array.isArray(data.models) ? data.models : []);
const ids = [];
for(const r of rows){
const id = typeof r === "string" ? r : (r && r.id);
if(id && !ids.includes(String(id))) ids.push(String(id));
}
if(!ids.length) throw new Error("接口没返回可用模型，也可以手动填写模型名");
return ids;
}
/* ═══════════ v64：主 API 调用 usage 落账（缓存命中显示） ═══════════
   圆圆拍板：把每回合的缓存命中情况显示在「系统 → API 设置」那块，让她一眼
   看到烧的钱里有多少是缓存价。口径：
   - 只记主 API 的调用（流式 callLLMStream 与非流式 callLLM 的 main 路）；
     副 API 杂活（role "sub"）不记，免得把主回合的账冲掉；
   - 命中数取 DeepSeek 口径 prompt_cache_hit_tokens / prompt_cache_miss_tokens；
     缺 hit 时回落 OpenAI 口径 prompt_tokens_details.cached_tokens；
     再缺记 null（= 该接口不报，显示层出「该接口未返回缓存数据」）；
   - 记录存 localStorage 独立小键，不进存档槽、不进 settings，
     内容 { t, model, prompt, completion, hit, miss }，只留最近一次。 */
const LAST_USAGE_KEY = "jlt_last_usage_v1";
function usageNumbers(u){
if(!u || typeof u !== "object") return { prompt: null, completion: null, hit: null, miss: null };
const num = v => (typeof v === "number" && isFinite(v)) ? v : null;
const prompt = num(u.prompt_tokens);
const completion = num(u.completion_tokens);
let hit = num(u.prompt_cache_hit_tokens);
if(hit === null && u.prompt_tokens_details && typeof u.prompt_tokens_details === "object")
hit = num(u.prompt_tokens_details.cached_tokens);
let miss = num(u.prompt_cache_miss_tokens);
if(miss === null && prompt !== null && hit !== null) miss = Math.max(0, prompt - hit);
return { prompt, completion, hit, miss };
}
function usageFromJsonText(rawText){
try{
const data = JSON.parse(rawText);
return (data && data.usage) ? data.usage : null;
}catch(e){ return null; }
}
function recordMainUsage(u, model){
const n = usageNumbers(u);
const rec = { t: Date.now(), model: model || "", prompt: n.prompt, completion: n.completion, hit: n.hit, miss: n.miss };
try{ localStorage.setItem(LAST_USAGE_KEY, JSON.stringify(rec)); }catch(e){}
return rec;
}
function loadLastUsage(){
try{
const raw = localStorage.getItem(LAST_USAGE_KEY);
if(!raw) return null;
const r = JSON.parse(raw);
return (r && typeof r === "object") ? r : null;
}catch(e){ return null; }
}
/* 设置里那行小字的全文：三种口径——没调用过 / 接口不报命中数 / 正常报数 */
function lastUsageText(){
const r = loadLastUsage();
if(!r) return "暂无调用记录";
if(r.hit === null || r.hit === undefined){
if(r.prompt !== null && r.prompt !== undefined)
return "上回合调用：输入 " + r.prompt + (r.completion !== null && r.completion !== undefined ? " · 输出 " + r.completion : "") + "（该接口未返回缓存数据）";
return "上回合调用：该接口未返回缓存数据";
}
const pct = (typeof r.prompt === "number" && r.prompt > 0) ? Math.round(r.hit / r.prompt * 100) : 0;
return "上回合调用：输入 " + r.prompt + "（缓存命中 " + r.hit + " · 命中率 " + pct + "%）· 输出 " + (r.completion !== null && r.completion !== undefined ? r.completion : "—");
}

/* v33（审查 P0-3）：单次请求拆出 callLLMOnce，套 60 秒超时（AbortController）——
   此前 fetch 无超时，接口卡住时玩家只能干等浏览器自己的超时（可能数分钟）；
   v58：响应先读文本再解析，HTTP 错误与「回了网页」都翻成玩家可读的原因；
   v64：Full 版连同响应 usage 一并返回（供主路落账），callLLMOnce 仍只回正文 */
async function callLLMOnceFull(url, p, body, opts){
const ctrl = new AbortController();
const timer = setTimeout(() => ctrl.abort(), 120000);
try{
const res = await fetch(url, {
method:"POST",
headers:{ "Content-Type":"application/json", "Authorization":"Bearer " + p.key},
body: JSON.stringify(body),
signal: ctrl.signal
});
const rawText = await res.text();
if(!res.ok) throw apiHttpError(res.status, rawText);
/* v75：默认口径与旧版一致（正文为空即报错）；opts.allowReasoning 时，正文
   为空但带 reasoning_content 不报错，把推理内容一并交回给调用方兜底解析 */
const parts = chatPartsFromJson(rawText);
if(!parts.content && !(opts && opts.allowReasoning && parts.reasoning))
throw new Error("API 返回为空（模型没有给出任何内容）");
return { text: parts.content, reasoning: parts.reasoning, usage: usageFromJsonText(rawText) };
}finally{ clearTimeout(timer); }
}
async function callLLMOnce(url, p, body){
const r = await callLLMOnceFull(url, p, body);
return r.text;
}
async function callLLM(settings, messages, role, opts){
/* v75：opts.profile 可直接指定配置（定数换线重试用——副线倒了改走主线那份
   配置，但 role 仍记 "sub" 杂活口径，不落主回合 usage 账）；
   opts.returnFull 时resolve 成 { text, reasoning }（配合 allowReasoning 兜底） */
const p = (opts && opts.profile) || pickApi(settings, role || "main");
assertApiUsable(p);   /* v58：配置不全先快速失败，不发空请求干等 */
const url = String(p.base).trim().replace(/\/+$/,"") + "/chat/completions";
/* opts（v17）：杂活可传 { maxTokens } 压低单次输出上限省额度；{ temperature } 覆盖默认温度 */
const body = { model: p.model || "gpt-4o-mini", messages,
temperature: (opts && typeof opts.temperature === "number") ? opts.temperature : 0.85 };
if(opts && opts.maxTokens) body.max_tokens = opts.maxTokens;
/* v33：429 / 503 / 网络错误 / 超时自动重试 1 次（退避 2 秒），再失败才抛错走回滚。
   主回合与全部副 API 杂活（摘要/小传/传闻/来信/灵感）共用此封装，一处修全员受益；
   其余 HTTP 错误与「返回为空」不重试（重试也不会变好，只白等） */
/* v64：成功后按角色落账——只有 main 路记 usage（副 API 杂活不冲主回合的账） */
const isMain = (role || "main") === "main";
const pack = r => (opts && opts.returnFull) ? { text: r.text, reasoning: r.reasoning || "" } : r.text;
try{
const r = await callLLMOnceFull(url, p, body, opts);
if(isMain) recordMainUsage(r.usage, p.model);
return pack(r);
}catch(e){
const retryable = (e && (e.status === 429 || e.status === 500 || e.status === 502 || e.status === 503 || e.status === 504)) || (e && e.name === "AbortError") || (e instanceof TypeError);
if(!retryable) throw e;
await new Promise(r => setTimeout(r, 2000));
try{
const r2 = await callLLMOnceFull(url, p, body, opts);
if(isMain) recordMainUsage(r2.usage, p.model);
return pack(r2);
}
catch(e2){
if(e2 && e2.name === "AbortError") throw new Error("API 请求超时（120 秒无响应），请稍后重试");
if(e2 instanceof TypeError) throw new Error("网络请求失败：请检查网络是否通畅、接口地址是否正确");
throw e2;
}
}
}

/* ═══════════ v57：主剧情流式输出 ═══════════
   只供主剧情回合（ui 的 doTurn）使用；副 API 杂活仍走上面的 callLLM 非流式，
   一行不沾。设计口径（圆圆定版）：
   - 请求带 stream:true，按 OpenAI 兼容 SSE（data: 行 / [DONE] / delta.content）
     逐块拼全文；每拼一段就把全文交给 onText 回调，ui 侧只渲染
     streamVisibleText 剥过块尾的正文，半截结算/选项/心声块绝不外泄；
   - 超时改「静默超时」：连续 STREAM_IDLE_MS 收不到新块（首包也算在内）
     才中止，不再设总时长上限——长回合慢慢写不会被腰斩；
   - 兼容兜底：响应不是 SSE（中转不给流、或返回整段 JSON）时，本次响应
     直接按非流式整段读完返回，onText 一次性喂全文，玩家无感；
   - 失败口径与 callLLM 对齐：429/5xx/网络错误/静默超时自动重试 1 次；
     已接收的部分文本不落账（落账只认最终返回的完整原文，与非流式一致）；
   - 玩家手动停止走 ctl（makeStreamControl）：中止后不重试、立即抛错，
     ui 按现行失败回合处理（回滚 + 回填 + 重试钮）。 */
const STREAM_IDLE_MS = 45000;
function makeStreamControl(){
const ctl = { aborted: false, _ac: null,
abort(){ ctl.aborted = true; if(ctl._ac){ try{ ctl._ac.abort(); }catch(e){} } },
_attach(ac){ ctl._ac = ac; if(ctl.aborted){ try{ ac.abort(); }catch(e){} } } };
return ctl;
}
/* 流式中途的可见正文：截掉第一个块标记（结算/选项/心声）起的全部内容；
   标记只流出一半（如尾巴是「【结」）时，若它是某块标记的前缀也截掉——
   半截标记与半截块内容都不给玩家看见。块标记由 LB/RB 运行时生成（data.js） */
function streamVisibleText(full){
if(!full) return "";
let cut = full.length;
for(const tag of ["结算", "选项", "心声"]){
const idx = full.indexOf(LB + tag + RB);
if(idx >= 0 && idx < cut) cut = idx;
}
const lb = full.lastIndexOf(LB);
if(lb >= 0 && lb < cut){
const tail = full.slice(lb);
if(!tail.includes(RB) && tail.length <= 5
&& ["结算", "选项", "心声"].some(t => (LB + t + RB).startsWith(tail))) cut = lb;
}
return full.slice(0, cut).replace(/\s+$/, "");
}
/* v64：withUsage 为真时请求体带 stream_options.include_usage（DeepSeek/ OpenAI
   兼容口径，末帧才回 usage）；接口不认这个参数会以 HTTP 错误拒绝，由
   callLLMStream 兜底去掉参数重试。onUsage 收到每次见到的 usage（末帧为准） */
async function callLLMStreamOnce(url, p, body, onText, ctl, withUsage, onUsage){
const ac = new AbortController();
if(ctl && ctl._attach) ctl._attach(ac);
let idleTimer = null, reader = null;
const armIdle = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => { try{ ac.abort(); }catch(e){} }, STREAM_IDLE_MS); };
try{
armIdle();   /* 首包等待同样受静默超时管辖 */
const reqBody = Object.assign({}, body, { stream: true });
if(withUsage) reqBody.stream_options = { include_usage: true };
const res = await fetch(url, {
method:"POST",
headers:{ "Content-Type":"application/json", "Authorization":"Bearer " + p.key},
body: JSON.stringify(reqBody),
signal: ac.signal
});
if(!res.ok){ let errText = ""; try{ errText = await res.text(); }catch(e){} throw apiHttpError(res.status, errText); }   /* v58：流式同样把状态码翻成人话 */
const ct = (res.headers && typeof res.headers.get === "function") ? (res.headers.get("content-type") || "") : "";
if(!/event-stream/i.test(ct) || !res.body || typeof res.body.getReader !== "function"){
/* 兜底：不是 SSE——按非流式整段读（中转可能直接回整段 JSON）；
   v58：解析失败（回了网页等）走 chatContentFromJson 的可读报错 */
const rawText = await res.text();
const txt = chatContentFromJson(rawText);
if(onUsage) onUsage(usageFromJsonText(rawText));   /* v64：整段 JSON 里若带 usage 照样落账 */
if(onText) onText(txt);
return txt;
}
reader = res.body.getReader();
const decoder = new TextDecoder("utf-8");
let buf = "", full = "";
const eatLine = line => {
line = line.trim();
if(!line.startsWith("data:")) return;
const payload = line.slice(5).trim();
if(!payload || payload === "[DONE]") return;
let delta = "";
try{
const j = JSON.parse(payload);
if(j && j.usage && onUsage) onUsage(j.usage);   /* v64：usage 在末帧（choices 常为空数组） */
const d = j && j.choices && j.choices[0] && j.choices[0].delta;
if(d && typeof d.content === "string") delta = d.content;
}catch(e){}   /* 坏行跳过，不掀翻整回合 */
if(delta){ full += delta; if(onText) onText(full); }
};
armIdle();
for(;;){
const chunk = await reader.read();
if(chunk.done) break;
armIdle();   /* 每来一块重置静默计时 */
buf += decoder.decode(chunk.value, { stream: true });
let nl;
while((nl = buf.indexOf("\n")) >= 0){
eatLine(buf.slice(0, nl));
buf = buf.slice(nl + 1);
}
}
if(buf.trim()) eatLine(buf);   /* 收尾残行（末行无换行符时） */
if(!full) throw new Error("API 返回为空");
return full;
}catch(e){
if(ctl && ctl.aborted){
const ae = new Error("已停止生成");
ae.name = "AbortError"; ae.userAborted = true;
throw ae;
}
if(e && e.name === "AbortError"){
const te = new Error("API 请求超时（45 秒无新内容），请稍后重试");
te.name = "AbortError"; te.streamIdle = true;
throw te;
}
throw e;
}finally{
clearTimeout(idleTimer);
if(reader){ try{ reader.cancel(); }catch(e){} }
}
}
async function callLLMStream(settings, messages, onText, ctl){
const p = pickApi(settings, "main");
assertApiUsable(p);   /* v58：配置不全先快速失败，不发空请求干等 */
const url = String(p.base).trim().replace(/\/+$/,"") + "/chat/completions";
const body = { model: p.model || "gpt-4o-mini", messages, temperature: 0.85 };
/* v64：usage 收集——末帧带回的为准；成功后统一经 recordMainUsage 落账 */
let usage = null;
const keepUsage = u => { if(u) usage = u; };
try{
const txt = await callLLMStreamOnce(url, p, body, onText, ctl, true, keepUsage);
recordMainUsage(usage, p.model);
return txt;
}catch(e){
if(ctl && ctl.aborted) throw e;   /* 玩家手动停止：不重试，立即走失败回合 */
/* v64：带 stream_options 被接口拒绝（400/422 多为「不认这个参数」）——
   去掉该参数原样再试一次，不硬撑：这一路通常没有 usage，落账为空，
   设置里如实显示「该接口未返回缓存数据」；回合本身照常成败 */
if(e && (e.status === 400 || e.status === 422)){
try{
const txt2 = await callLLMStreamOnce(url, p, body, onText, ctl, false, keepUsage);
recordMainUsage(usage, p.model);
return txt2;
}catch(e2){
if(e2 instanceof TypeError) throw new Error("网络请求失败：请检查网络是否通畅、接口地址是否正确");
throw e2;
}
}
const retryable = (e && (e.status === 429 || e.status === 500 || e.status === 502 || e.status === 503 || e.status === 504)) || (e && e.name === "AbortError") || (e instanceof TypeError);
if(!retryable) throw e;
await new Promise(r => setTimeout(r, 2000));
try{
const txt3 = await callLLMStreamOnce(url, p, body, onText, ctl, true, keepUsage);
recordMainUsage(usage, p.model);
return txt3;
}
catch(e2){
/* v58：重试再失败时把浏览器原生的网络错误翻成人话，别给玩家看英文报错 */
if(e2 instanceof TypeError) throw new Error("网络请求失败：请检查网络是否通畅、接口地址是否正确");
throw e2;
}
}
}

/* ═══════════ 结算解析与落账 ═══════════
三保险（清单）：宽容解析 → 失败保留正文跳过结算并记录 → 状态可在角色面板手改。
解析失败绝不吞正文：正文照常入剧情流，错误写进 settleLog。 */
/* v56：结算行宽容化——模型常写全角＋/－、Unicode 减号，或「修为：+30」带冒号；
   进匹配前统一成协议标准写法。只动符号位置，不碰物品名/NPC 名里的字符。 */
function normalizeSettleLine(s){
const sg = c => /[＋+]/.test(c) ? "+" : "-";
return String(s).trim()
.replace(/^(修为|欢愉值|灵石)\s*[:：]?\s*([+＋\-－−–—])\s*(\d+)/, (_, k, c, n) => k + sg(c) + n)
.replace(/^(好感[:：].+?)\s*([+＋\-－−–—])\s*(\d+)/, (_, h, c, n) => h + sg(c) + n)
.replace(/^(物品|时间|状态)([＋－−–—])/, (_, k, c) => k + sg(c));
}
/* v68：opts.reissue —— 补票重解析专用口径（见 buildReissueMessages 与 ui 的
   tryReissueTicket）：本回合的第一遍解析已在失败出口记过 ✗ 日志、数过心魔劫
   回合，故补票这一遍两样都跳过（日志由 doTurn 撤 ✗ 换 ✓、劫回合不许数两遍）；
   落账成功时日志条目带 reissued 标记，系统面板据此显示「（补开）」。
   result.noSettle 是「未找到结算块」的程序标记（第一遍与补票遍共用此判据，
   不再靠错误文案字符串比对）。 */
function parseAndApplySettlement(state, raw, opts){
const reissue = !!(opts && opts.reissue);
const result = { text: raw, choices: [], applied: [], errors: [], hearts: []};
const xinmoWasActive = xinmoActive(state);   /* v50：入劫当回合不计劫中回合（tickXinmo 读它） */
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
/* 摘结算块（v33 末尾锚定，审查 P2-9）：只认「位于输出末尾」的结算块——
   取最后一个结算开始标记，其后只允许结算行、结束标记与空白；正文里 NPC 台词
   提到的同名标记（不在末尾、或其后跟的不是结算行）一律不认，防正文被误吞。
   候选内容还须：不含任何方头括号标记、且至少一行长得像结算行（或整块为空），
   否则视同没有结算块——正文一字不动，只记一条未找到的日志。
   （选项块按协议排在结算块之后、已在本函数开头先行剥离，故此处末尾即真末尾。） */
const SETTLE_LINE_RE = /^(修为|欢愉值|灵石|好感[:：]|物品[+-]|新NPC[:：]|新地点[:：]|地点[:：]|时间\+|状态[+-]|推进[:：]|任务完成[:：])/;
let setM = null;
{
const openTag = LB + "结算" + RB, closeTag = LB + "/结算" + RB;
const sIdx = result.text.lastIndexOf(openTag);
if(sIdx >= 0){
let tail = result.text.slice(sIdx + openTag.length).replace(/\s+$/, "");
if(tail.endsWith(closeTag)) tail = tail.slice(0, tail.length - closeTag.length).replace(/\s+$/, "");
const candLines = tail.split("\n").map(normalizeSettleLine).filter(Boolean);
if(!tail.includes(LB) && (candLines.length === 0 || candLines.some(l => SETTLE_LINE_RE.test(l)))){
setM = [null, tail];
result.text = result.text.slice(0, sIdx).trim();
}
}
}
if(!setM){
result.noSettle = true;
result.errors.push("未找到" + LB + "结算" + RB + "块，已跳过结算（正文保留）");
if(!reissue){
state.settleLog.push({ turn: state.turn + 1, ok:false, msg: result.errors[0]});
tickXinmo(state, result, xinmoWasActive);   /* v50：无结算块的回合也算劫中一回合（剧情确已推进）；v68：补票遍不重复数 */
}
return result;
}
const lines = setM[1].split("\n").map(normalizeSettleLine).filter(Boolean);
for(const line of lines){
try{ applySettleLine(state, line, result);}
catch(e){ result.errors.push(`结算行解析失败：「${line}」`);}
}
if(!reissue) tickXinmo(state, result, xinmoWasActive);   /* v50：劫中第 3 回合在此判定（赶在主线/节拍/成就验算之前，突破计数先落账）；v68：补票遍跳过——第一遍失败出口已数过本回合 */
checkMainTriggers(state, result.applied);
result.rankNotes = [];
checkRankPromotions(state, result.applied, result.rankNotes);   /* v69：弟子等阶晋升与主线触发同处验算（feed 注记攒在 rankNotes，ui 在正文后入流） */
advanceEntryBeats(state, true);   /* v45：每回合结算后验一次入门节拍（呈现计数 + 条件复验） */
result.achievements = checkAchievements(state);   /* v48：结算落账后统一验一遍成就（新解锁即入账，ui 侧据此 toast） */
const logEntry = { turn: state.turn + 1, ok: result.errors.length === 0,
msg: result.applied.join("；") || result.errors.join("；") || "无变动"};
if(reissue) logEntry.reissued = true;   /* v68：补开的票，日志里要分得清（ui 渲染时缀「（补开）」） */
state.settleLog.push(logEntry);
if(typeof capLogs === "function") capLogs(state);   /* v33：settleLog 随手封顶（审查 P2-11） */
return result;
}

/* ═══════════ v68：结算补票——补开结算单的提示词 ═══════════
   缘起（圆圆真机实证）：她在预设自定义条目贴了破限后，主模型连续多回合只写
   正文、不附结算块——结算被跳过、选项也不出现（两者同在输出协议的隐藏尾块
   里）；桥接句补了仍不稳。故不再让玩家跟提示词搏斗，改由代码兜底：doTurn
   判定主响应无票且正文非空时，经副 API（ui.tryReissueTicket）把本回合正文
   发到这里组装的补录请求里，只要对方只回那张票（结算块 + 选项块，格式与
   SETTLEMENT_PROTOCOL 完全一致），再走 parseAndApplySettlement 同一套解析
   验价落账。补票只试一次、只在无票时触发，正常回合零额外调用。
   正文过长时截到 3000 字（首 1000 + 尾 2000：开头的场景与结尾的局面都留住，
   结算事实与续写选项最常落在两头）。 */
function buildReissueMessages(state, prose, playerText){
const body = String(prose || "");
const clipped = body.length > 3000
? body.slice(0, 1000) + "\n……（中间略）……\n" + body.slice(-2000)
: body;
const sys = "你是一个修仙文字游戏的结算补录员。游戏主笔刚写完一段剧情正文，却遗漏了按规矩应在末尾附上的结算块与选项块。请你只依据这段正文里实际发生的事，为它补开结算单。\n"
+ "要求：\n"
+ "一、只输出两块内容——先结算块、后选项块，格式与下面给定的样式完全一致；除此之外不要输出任何文字：不续写正文、不解释、不复述正文。\n"
+ "二、只结算正文里真正发生了的事：没有发生的项不要写，绝不虚构正文里没有的收获、人物或地点。\n"
+ "三、若正文里确实没有任何可结算的变化，结算块就留空（只写起止两行标记，中间一行结算行都不写）。\n"
+ "四、选项给 2~4 个，承接正文结尾的局面，写主控接下来可以做的事。\n"
+ "格式（方头括号标记照抄原样）：\n"
+ LB + "结算" + RB + "\n"
+ "修为+30\n欢愉值+15\n灵石+50\n好感：NPC姓名+6\n好感：NPC姓名-10（重大）\n物品+物品名（大类·标签1·标签2，品阶，来历：一句话；大类只能从丹药/食物/酒食/衣裳/饰品/法器/书籍/文书/花草/材料/杂物里选，帖柬信函令牌归文书）\n物品-物品名\n新NPC：姓名|身份|所属\n"
+ "新地点：地点名|分类|一句话介绍（剧情中首次抵达一个有名有姓的新去处时才申报一行，分类只能填山/水/城/秘境/荒原/林/谷之一）\n"
+ "地点：地点名\n时间+1天\n状态+状态名（持续天数）\n任务完成：任务编号\n"
+ LB + "/结算" + RB + "\n"
+ LB + "选项" + RB + "\n选项一文本\n选项二文本\n" + LB + "/选项" + RB + "\n"
+ "规则：好感日常变动幅度不超过±5；只有重大事件才可超过，且必须在该行末尾标注（重大），上限±20。修为单回合不超过200。";
const user = "玩家本回合的行动：" + String(playerText || "") + "\n\n剧情正文如下：\n" + clipped;
return [{ role: "system", content: sys }, { role: "user", content: user }];
}

/* ═══════════ v72：按人设生成数值——定数提示词与回值解析 ═══════════
   玩家提：写完主控人设后，先调一次 API，让 AI 读人设给十维根骨定数，
   替代纯随机。本节只管「递什么话、收什么数」：区间出自 data.attrBandsFor
   （与 rollAttributes 掷骰同源同表），回值经 parseAiAttrs 逐项 clamp 回
   区间才准落进建角页（ui.genAttrsFromPersona 接线）。一次性建角杂活，
   走副 API（role "sub"、无副回落主），按 v64 口径不落主回合 usage 账；
   只许玩家在建角页亲手点按钮触发，任何地方都不自动调用。 */
/* 人设来源：主控人设优先；没写人设时以「外貌 + 触发偏好」两小框兜底；
   三处皆空返回 null（ui 据此先提示玩家写一点，不发调用） */
function personaSourceText(draft){
const persona = String((draft && draft.persona) || "").trim();
if(persona) return { text: persona, label: "主控人设" };
const parts = [];
if(draft && String(draft.appearance || "").trim()) parts.push("外貌：" + String(draft.appearance).trim());
if(draft && String(draft.triggers || "").trim()) parts.push("触发偏好：" + String(draft.triggers).trim());
if(parts.length) return { text: parts.join("\n"), label: "外貌与触发偏好" };
return null;
}
/* 十维各自的一句释义——递给 AI 对照人设拿捏分寸 */
const ATTR_GLOSS = {"容貌":"相貌出众程度","体态":"身形体魄","灵力":"灵力浑厚程度","资质":"修炼天赋","柔韧":"身段柔韧","敏感":"五感与体感敏锐","承欢":"亲近交欢时的承受与回应","媚骨":"天生媚态","道心":"向道之心坚定程度","声望":"江湖名声"};
function buildAttrGenMessages(draft, src){
/* v85 提示词定稿（玩家过目拍板）：身份改「角色数值拟定人」，十项逐项给
   基调与浮动幅（与 data.attrBandsFor / v79 信号下限同源——解析后仍经
   clampAttrsToBands 照常钳制，提示词只管拟得有来历）；起步境界并入同一
   次调用、同一份 JSON（attrs + startRealm + reason 严格格式）。师尊线不
   走起步境界：第二节与 startRealm/reason 两键略去 */
const isDisciple = !draft || draft.route !== "master";
const r = isDisciple ? (START_REALM_RANGE[draft.rootGrade] || [0,1]) : null;
const rangeList = r ? (() => { const t = []; for(let i = r[0]; i <= r[1]; i++) t.push(realmTextOfLin(i)); return t.join("、"); })() : "";
const sys = "你是修仙文字游戏的角色数值拟定人。根据玩家填写的人设与已选定项，为这个角色拟定初始数值" + (isDisciple ? "与起步境界" : "") + "。只输出一个 JSON，不要任何解释文字。\n"
+ "\n一、十项数值（0–99 的整数），各有来历，不许全员中间值：\n"
+ "- 资质：由灵根定基调——混沌灵根约 90、天灵根约 78、单灵根约 70、双灵根约 66、三灵根约 55、四灵根约 45、五灵根约 36，上下浮动不超过 12。\n"
+ "- 敏感：由敏感偏好定基调——低约 30、中约 55、高约 80，浮动不超过 13。\n"
+ "- 媚骨：与羞耻偏好反着来——羞耻低约 72、中约 55、高约 34，浮动不超过 13；但人设里若有天生媚态、魅惑相关的明确描写，以人设为准往高拟。\n"
+ "- 体态、柔韧：由体型定基调——纤细（体态72/柔韧50）、匀称（60/62）、丰盈（58/70）、健美（48/80），浮动不超过 14；体质是玲珑体一类时，体态与柔韧都要往高拟。\n"
+ "- 容貌、灵力、承欢、道心、声望：在 8–98 间按人设自由拟，但必须读信号：人设里写明的家世、名声、容貌、经历、性格，有多强就拟多强——写了出身名门、名动一方，声望就不许低于 55；写了容貌出众，容貌就不许压到中游；写了清冷寡欲，承欢就往低拟。没写到的方面才可以给中游值。人设通篇平平无奇时，各项给中游即可，不要硬编亮点。"
+ (isDisciple ? "\n\n二、起步境界：在给定区间内选一个（可选区间：「" + rangeList + "」）。判据只看人设里的修炼底子：写明自幼修炼、家学渊源、已有师承或曾得机缘的，往区间上端选；写明刚测出灵根、此前从未接触修炼的，选区间下端；人设对此只字未提的，选区间中下。附一句不超过 20 字的理由，点明依据人设里的哪处信息。" : "")
+ "\n\n输出格式（严格）：\n"
+ (isDisciple
? "{\"attrs\":{\"容貌\":0,\"资质\":0,\"敏感\":0,\"媚骨\":0,\"体态\":0,\"柔韧\":0,\"灵力\":0,\"承欢\":0,\"道心\":0,\"声望\":0},\"startRealm\":\"炼气后期\",\"reason\":\"一句理由\"}"
: "{\"attrs\":{\"容貌\":0,\"资质\":0,\"敏感\":0,\"媚骨\":0,\"体态\":0,\"柔韧\":0,\"灵力\":0,\"承欢\":0,\"道心\":0,\"声望\":0}}");
const user = "先天定性：性别 " + (draft.sex || "") + "；种族 " + (draft.race || "") + "；体质 " + (draft.physique || "") + "；体型 " + (draft.bodyType || "") + "；灵根品级 " + (draft.rootGrade || "") + "；敏感偏好 " + (draft.sensitivity || "") + "；羞耻偏好 " + (draft.shame || "") + "；性取向 " + (draft.orientation || "") + "。\n\n"
+ "玩家为他写下的" + (src ? src.label : "人设") + "：\n" + (src ? src.text : "");
return [{ role: "system", content: sys }, { role: "user", content: user }];
}
/* v75 解析加固：玩家实测旧解析三连败——① maxTokens 300 被推理型模型先耗在
   思考上、正文没出来就截断（ui 侧已提到 1000）；② content 为空、内容全进
   reasoning_content（ui 侧经 allowReasoning 把推理内容也递进来抠）；
   ③ 回文带围栏/夹长推理时，旧「首 { 到末 }」一刀切 parse 必炸。
   现顺序：剥围栏 → 第一个括号配平块 JSON.parse → 最后一个配平块再试 →
   正则扫描全文的「属性名[:：=] 数字」对（含带引号键）→ 全空才判没读出。
   每个候选都经 clampAttrsToBands 验进区间，一项合法值都没有不算成功。 */
/* 剥 markdown 代码围栏（```json … ``` 或光秃秃的 ```） */
function stripCodeFences(text){
return String(text || "").replace(/```[a-zA-Z]*\s*\n?/g, "").replace(/```/g, "");
}
/* 扫出全部顶层括号配平的 {...} 块（字符串内的括号不计），截断的半截块不收 */
function balancedJsonBlocks(text){
const s = String(text || ""), blocks = [];
let depth = 0, start = -1, inStr = false, esc = false;
for(let i = 0; i < s.length; i++){
const ch = s[i];
if(inStr){ if(esc) esc = false; else if(ch === "\\") esc = true; else if(ch === '"') inStr = false; continue; }
if(ch === '"'){ inStr = true; continue; }
if(ch === "{"){ if(depth === 0) start = i; depth++; }
else if(ch === "}" && depth > 0){ depth--; if(depth === 0 && start >= 0){ blocks.push(s.slice(start, i + 1)); start = -1; } }
}
return blocks;
}
function parseAiAttrs(text, draft){
const raw = stripCodeFences(text);
const clampObj = o => { const out = clampAttrsToBands(o, draft); return Object.keys(out).length ? out : null; };
const blocks = balancedJsonBlocks(raw);
const tries = blocks.length ? [blocks[0]] : [];
if(blocks.length > 1) tries.push(blocks[blocks.length - 1]);
for(const blk of tries){
let obj = null;
try{ obj = JSON.parse(blk); }catch(e){}
if(obj){
/* v85 新格式：数值嵌在 attrs 键里（{"attrs":{...},"startRealm":...}）——优先认它 */
if(obj.attrs && typeof obj.attrs === "object"){ const out = clampObj(obj.attrs); if(out) return out; }
const out = clampObj(obj); if(out) return out;
}
}
/* 正则兜底：全文扫「属性名[:：=] 数字」对（键可带引号、冒号可全角） */
const found = {};
for(const n of ATTR_NAMES){
const m = raw.match(new RegExp('"?' + n + '"?\\s*[:：=＝]\\s*"?(-?\\d+(?:\\.\\d+)?)'));
if(m) found[n] = parseFloat(m[1]);
}
if(Object.keys(found).length){ const out = clampObj(found); if(out) return out; }
return null;
}
/* v85：起步境界建议解析（与 parseAiAttrs 同一份回文、同一种抠法）——
   先在 JSON 块里找「起步境界/起步理由」两键，再正则兜底扫全文的境界全称；
   认出的境界换成线性序号后经 clampStartRealm 按灵根区间钳制（超界夹回
   边界），认不出返回 null（ui 据此用默认映射，绝不因建议缺失卡住建角） */
function parseAiStartRealm(text, draft){
const raw = stripCodeFences(text);
let realmTxt = "", reason = "";
for(const blk of balancedJsonBlocks(raw)){
let obj = null;
try{ obj = JSON.parse(blk); }catch(e){}
if(!obj) continue;
/* v85 定稿格式：startRealm / reason（英文键）；旧中文键一并兼容 */
if(typeof obj.startRealm === "string"){ realmTxt = obj.startRealm; reason = String(obj.reason || ""); break; }
if(typeof obj["起步境界"] === "string"){ realmTxt = obj["起步境界"]; reason = String(obj["起步理由"] || ""); break; }
}
if(!realmTxt){
const km = raw.match(/"?(?:startRealm|起步境界)"?\s*[:：]\s*"([^"]+)"/);
if(km) realmTxt = km[1];
}
let lin = null;
const probe = realmTxt || raw;
for(let i = 0; i < REALMS.length && lin === null; i++){
for(let j = 0; j < REALM_STAGES.length; j++){
if(probe.includes(REALMS[i] + REALM_STAGES[j])){ lin = i * 3 + j; break; }
}
}
if(lin === null) return null;
const clamped = clampStartRealm(draft && draft.rootGrade, lin);
return { lin: clamped, text: realmTextOfLin(clamped), reason: reason.slice(0, 60), clampedFrom: clamped !== lin ? realmTextOfLin(lin) : "" };
}

function applySettleLine(state, line, result){
let m;
const push = s => result.applied.push(s);
if(m = line.match(/^修为\s*([+-]?\d+)/)){
const d = clamp(parseInt(m[1]), LIM.expMin, LIM.expMax);
grantExp(state, d, result.applied);   // v14：正向收益过资质倍率，大境界突破过成功率判定（见 grantExp）
return;
}
if(m = line.match(/^属性\s*([+-])\s*(\S+?)\s+([+-]?\d+)\s*$/)){
/* v85：属性成长——主笔只在剧情确有对应经历时申报；代码验名（须在十维内）、
   单项单回合钳 ±3、落值钳 [1,99]，落账进注记可见 */
const name = m[2].trim();
if(!ATTR_NAMES.includes(name)){ result.errors.push(`属性行指向不存在的属性：「${name}」`); return; }
const d = clamp(parseInt(m[3]) * (m[1] === "-" ? -1 : 1), -3, 3);
if(!d) return;
const before = attrOf(state, name);
state.card.attrs[name] = clamp(before + d, 1, 99);
const real = state.card.attrs[name] - before;
if(real) push(`属性 ${name} ${real > 0 ? "+" : ""}${real}（现 ${state.card.attrs[name]}）`);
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
/* v83：第三段为来历（可带「来历：」前缀）——分类与来历都搭结算块的车，
   零额外调用；验词与兜底在 classifyItem 里（不合规落中性杂物） */
if(parts[2]) declared.desc = parts.slice(2).join("，").replace(/^来历[:：]\s*/, "").trim();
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
if(m = line.match(/^新地点[:：]\s*(.+?)\|(.+?)(?:\|(.+))?$/)){
/* 动态地点登记：AI 申报 → 代码校验（重名/分类/上限）→ 存入本存档注册表，地图多出一张卡 */
const loc = registerLocation(state, m[1].trim(), m[2].trim(), (m[3] || "").trim());
if(loc) push(`舆图新增地点「${loc.name}」`);
return;
}
if(m = line.match(/^地点[:：]\s*(.+)$/)){
let dest = m[1].trim();
/* v73：他宗山门纠偏——结算若把主角写到「<他宗> · 山门」（或师尊线的
   「<他宗> · 自家峰名」），那是模型串宗（多半受世界书旧触发词之害），不是
   真旅行：本宗家园只有一个，改落自家山门/峰头，别让顶栏地点名跟着串。
   他宗的其它去处（别院/分舵等非家园形状）与舆图地点一律照原样落账 */
const home73 = homeLocation(state);
if(home73 && dest !== home73.name && state.card && state.card.sect && state.card.route !== "rogue"){
const hm = dest.match(/^(.+?) · (.+)$/);
if(hm && SECTS.includes(hm[1]) && hm[1] !== state.card.sect
&& (hm[2] === "山门" || hm[2] === (state.card.peak || "师尊峰")))
dest = home73.name;
}
state.location = dest; push(`抵达 ${state.location}`); return;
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

/* ═══════════ v45 入门节拍机 ═══════════
宏观四步（MAIN_QUEST_STEPS）之下再嵌一层节拍链：弟子线走本宗
SECT_ENTRY_BEATS（内嵌「入门 · 测灵根」阶段），师尊线走 MASTER_ENTRY_BEATS
（内嵌「拜师 / 立峰」阶段）。state.entryBeat 记进度。推进口径（定版）：
- 每拍至少要「呈现」一回合（在剧情里演过）才谈得上验过——防条件预达标时整链瞬间跳完；
- 属性勘验（资质/体态/灵力/道心/敏感/容貌/声望）与灵石花销是「叙事勘验」，
  不卡人：演过即过，达标与否（属性 ≥50 为过线）只决定快照里给 AI 的演法提示
  （顺利过关 / 勉强过关、长老另眼相看），绝不写成卡关失败；
- 「时间流逝」（入链后至少过去 1 天）与「好感达标」（任一 NPC 好感 ≥60）是真条件，
  未达标时节拍停在当前拍，快照持续提示往那个方向演；
- 「拜师完成」：链的正式阶段印记在整链走完时才由 setStage 落（弟子线
  enter→master），故链内此验读作「拜师这一拍已在剧情里演过」（呈现满一回合即过）；
  若 AI 结算先行申报「推进：master/daily」使阶段越过链所在阶段，未走完的拍
  视为随阶段完成，整链收官，不回头补演。
全拍走完：弟子线自动 setStage("master")，师尊线自动 setStage("daily")。 */
const BEAT_STAGE_ORDER = ["bind","enter","master","daily"];
function entryChainFor(state){
const c = state && state.card;
if(!c || c.route === "rogue") return null;
if(c.route === "master") return { key:"master", beats: MASTER_ENTRY_BEATS, stage:"master", label:"立峰" };
const beats = SECT_ENTRY_BEATS[c.sect];
if(!beats) return null;
return { key:"sect:" + c.sect, beats, stage:"enter", label:"入门" };
}
function entryBeatOf(state){
if(!state.entryBeat || typeof state.entryBeat !== "object")
state.entryBeat = { chain:"", idx:0, startDay: absDay(state.time), turnsOnBeat:0, done:false };
return state.entryBeat;
}
/* 当前拍（链已启动、未走完、且正处在链所在阶段时才有）；返回 {chain, beat, idx, total}。
   刚踏进链所在阶段、节拍机还没跑过时在此惰性入链（只记账不推进），
   保证进阶段的第一回合快照与主页主线卡就有当前拍 */
function currentBeat(state){
const ch = entryChainFor(state);
if(!ch) return null;
const eb = entryBeatOf(state);
if(eb.done) return null;
if(eb.chain !== ch.key){
if(state.stage !== ch.stage) return null;
eb.chain = ch.key; eb.idx = 0; eb.startDay = absDay(state.time); eb.turnsOnBeat = 0;
}
if(state.stage !== ch.stage) return null;
const beat = ch.beats[eb.idx];
if(!beat) return null;
return { chain: ch, beat, idx: eb.idx, total: ch.beats.length };
}
function beatCheckMet(state, beat){
const eb = entryBeatOf(state);
if(!beat.check) return true;
if(ATTR_NAMES.includes(beat.check)) return true;   /* 属性勘验：叙事验，不卡人（过线与否只分演法） */
if(beat.check === "灵石") return true;             /* 叙事花销：宽裕与否只分演法 */
if(beat.check === "时间流逝") return absDay(state.time) - (eb.startDay || absDay(state.time)) >= 1;
if(beat.check === "好感达标") return Object.values(state.npcs || {}).some(n => (n.affection || 0) >= 60);
if(beat.check === "拜师完成") return BEAT_STAGE_ORDER.indexOf(state.stage) > BEAT_STAGE_ORDER.indexOf("enter") || eb.turnsOnBeat >= 1;
return true;
}
/* 给 AI 的演法提示（随快照注入）：勘验类按达标与否分两种演法，事件类按达成与否分说法 */
function beatHintText(state, beat){
if(!beat.check) return "";
const c = state.card;
if(ATTR_NAMES.includes(beat.check)){
const v = (c.attrs && c.attrs[beat.check]) || 0;
return v >= 50
? `主角${beat.check} ${v}，根基够看，这一拍的勘验可顺利过关，演得从容些`
: `主角${beat.check}只有 ${v}，这一拍请演成勉强过关——被长老另眼相看、得了额外指点或凭别项长处补上，不要写成卡关失败，更不要让主角出丑受辱`;
}
if(beat.check === "灵石")
return state.stone >= 100 ? "主角手头灵石宽裕，这一拍的花销可从容些" : "主角囊中灵石不多，这一拍的花销请演得精打细算些";
if(beat.check === "时间流逝")
return beatCheckMet(state, beat) ? "入链至今时日已够，这一课可从容演足" : "这一拍需要时日沉淀：请在本回合安排静修、过夜、赶路等让时间流逝的情节，日子到了这一拍才算数";
if(beat.check === "好感达标")
return beatCheckMet(state, beat) ? "已有同道与主角交情够深（好感 ≥60），这一拍可自然演成同门相护、彼此照应" : "这一拍要等主角与任一同道的好感达 60 才算数：请往结交同门、彼此照应的方向演，先把交情攒起来";
if(beat.check === "拜师完成") return "这一拍就是拜师入籍本身，请把仪式与师长的分量演足";
return "";
}
/* 节拍推进：fromTurn=true 时（每回合结算后）先给当前拍记一次「呈现」再验；
   fromTurn=false 时（时间推进后复验）只验事件条件。每回合至多推进一拍。 */
function advanceEntryBeats(state, fromTurn){
const ch = entryChainFor(state);
if(!ch) return;
const eb = entryBeatOf(state);
if(eb.done) return;
if(eb.chain !== ch.key){
if(state.stage !== ch.stage) return;             /* 还没走到这一阶段：等入链 */
eb.chain = ch.key; eb.idx = 0; eb.startDay = absDay(state.time); eb.turnsOnBeat = 0;
}
if(state.stage !== ch.stage){
/* 阶段已越过链所在阶段（AI 先行申报推进）：整链随阶段收官 */
if(BEAT_STAGE_ORDER.indexOf(state.stage) > BEAT_STAGE_ORDER.indexOf(ch.stage)) eb.done = true;
return;
}
if(fromTurn) eb.turnsOnBeat = (eb.turnsOnBeat || 0) + 1;
if(eb.turnsOnBeat < 1) return;                     /* 这一拍还没在剧情里演过 */
const beat = ch.beats[eb.idx];
if(!beat){ eb.done = true; return; }
if(!beatCheckMet(state, beat)) return;
eb.idx++; eb.turnsOnBeat = 0;
state.eventLog.push(`入门节拍推进：《${beat.title}》已成，下一拍 ${eb.idx < ch.beats.length ? "《" + ch.beats[eb.idx].title + "》" : "无（节拍链走完）"}。`);
if(eb.idx >= ch.beats.length){
eb.done = true;
if(ch.key === "master") setStage(state, "daily");
else setStage(state, "master");
state.memory.long.push(ch.key === "master" ? "立峰诸事已毕，一脉气象初成。" : `走完${c_sectName(state)}入门节拍，正式入得门墙。`);
}
}
function c_sectName(state){ return (state.card && state.card.sect) || "本宗"; }

/* ═══════════ v76 开局首幕（自动开场） ═══════════
痛点（圆圆真机反馈）：旧开局只有一句「我睁开眼，环顾四周」，主笔接得随意，
玩家莫名其妙就已是弟子——亲传怎么来的、师父是谁，全没人交代。本轮起，新
角色第一次进剧情时由代码自动发起一个开场回合（ui.maybePlayOpening 以
isOpening 走 doTurn 主线通道），请主笔现写一整场入门记/立峰记。触发与防重
的真相是 state.openingPlayed：只在开场回合成功落账后由 settleOpeningTurn
置 true；失败回滚不落标记，之后进剧情会自动补发，玩家先自己开口也行
（有了真实回合，ui.openingPending 自然判否，永不补演）。老存档（已有剧情）
由 ensureState 迁移时直接置 true，永不触发。 */

/* 开场指令（代码内置，玩家不可见原文：isOpening 回合不落玩家气泡，等待卡
   只出「系统000 正在落笔」）。内容按路线分两式，拼料全取自本档既有事实：
   宗门档案与等阶词条在快照里常驻、主控人设在快照的主角档案节，指令里只点
   本程要演的仪程骨架——本宗节拍链头三拍的标题与原文描述照表拼入，让主笔
   演的正是节拍机认的那三程，落账后由 settleOpeningTurn 把链进度接上。 */
function openingDirectiveFor(state){
const c = state && state.card;
if(!c) return "";
const ch = entryChainFor(state);
const beats = ch ? ch.beats.slice(0, 3) : [];
const beatTxt = beats.length
? `仪程照本程节拍头三拍来：${beats.map(b => `《${b.title}》${b.desc}`).join("；")}。` : "";
if(c.route === "disciple"){
const rank = discipleRank(state);
const rankWhy = rank === "亲传"
? "灵根惊座、长老亲自出面收为亲传的来由要写足——为何破格、谁争谁让，都要有个说法"
: rank === "内门"
? "凭这灵根直接入内门的来由要交代清楚——执事如何勘验、玉牒如何录名"
: rank === "外门"
? "灵根寻常、只能从外门熬起的来由要照实写——不要破格、不要怜悯施舍，就从寻常人入门的样子演"
: "定等的来由须与灵根品级相称，照规矩当场宣布";
return `开局第一幕 · 入门记：这是主角踏入仙途的第一回合，不要等主角开口，直接以开场第一幕，把主角的入门全过程一气写完。`
+ `主角${c.name}，${c.rootGrade}（${(c.rootAttr || []).join("、")}），投${c.sect}门下。主角如今的修为是${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}——若人设里写过此前修炼的年头，这一幕要与这个起点对得上，不要把他写成别的境界。${beatTxt}`
+ `这一幕要演足五件事：一、主角如何登门；二、如何测灵根、勘验根骨；三、测验当场如何定等——主角的入门等阶已由规矩落定为「${rank || "外门"}弟子」，${rankWhy}，宣布时照此演、不要另行改判；四、由谁出面收下主角（这位师长要立住，是主角在师门里的第一个人）；五、入门礼成后的第一个照面。开场之前，系统000 在主角识海苏醒的那一瞬可以轻轻带过，不必另起一场。`
+ `收束：演到入门礼成、第一个照面落定、局面停在主角能接话应答处为止，不要再往后多演日常。`
+ `主角的境界、十维根骨与起步来历都写在状态快照里，这一幕照快照演：起步境界高（炼气后期乃至筑基）的，要写出这份底子的来源（家学、师承或机缘），不许写成刚摸门槛的新人；起步低的，就按初入门的新人写。`
+ `结算照常申报：阶段申报「推进：enter」；本幕登场的新人物照常以「新NPC」申报；其余变动照实申报，并照常给出行动选项。`;
}
if(c.route === "master"){
const peak = c.peak || "师尊峰";
return `开局第一幕 · 立峰记：这是主角自立一峰的第一回合，不要等主角开口，直接以开场第一幕，把受峰立峰的来历一气写完。`
+ `主角${c.name}，${c.sect}师尊，新受${peak}。${beatTxt}`
+ `这一幕要演足四件事：一、主角如何受领这座${peak}（掌门如何交割、峰头气象如何）；二、峰主印信与本峰仙袂的来历——印从何来、袂出谁手，要有个说法；三、峰上第一个照面是谁——门下首名弟子或峰上执事，要立住这个人；四、立峰之礼如何收束。系统000 在主角识海苏醒的那一瞬可以轻轻带过，不必另起一场。`
+ `收束：演到立峰礼成、第一个照面落定、局面停在主角能开口吩咐处为止，不要再往后多演日常。`
+ `主角的境界（金丹初期）与十维根骨写在状态快照里，这一幕照快照写他的分量与底蕴，不要写成初出茅庐的新人。`
+ `结算照常申报：阶段申报「推进：master」；本幕登场的新人物照常以「新NPC」申报；其余变动照实申报，并照常给出行动选项。`;
}
return "";   /* 散修旧档等无节拍链的路线不自动开场（其存档本已有剧情，不会走到这） */
}

/* 开场回合落账衔接（ui.doTurn 在开场回合成功落账后调用一次）：
   ① 落开场标记 openingPlayed —— 此后永不重复触发；
   ② 阶段衔接：开场演的正是「绑定之后、入门礼成」这一程——若主笔没在结算
      里申报推进、阶段还停在链所在阶段之前，由代码补推到链所在阶段（弟子
      enter / 师尊 master）；已越过的阶段不回拉；
   ③ 节拍衔接：链头三拍（弟子：登门/测验/入籍；师尊：选址/昭告/收徒）已由
      开场整场演完，把链进度直接记到第 4 拍（第一课）续接，免得后续回合被
      快照的当前节拍提示带着重演登门测验。链已自然入链并推进的（主笔申报
      推进后 advanceEntryBeats 已记过呈现），只往前补、不回退。 */
function settleOpeningTurn(state){
if(!state) return;
state.openingPlayed = true;
const ch = entryChainFor(state);
if(!ch) return;
if(BEAT_STAGE_ORDER.indexOf(state.stage) < BEAT_STAGE_ORDER.indexOf(ch.stage))
setStage(state, ch.stage);
if(state.stage !== ch.stage) return;
const eb = entryBeatOf(state);
if(eb.done) return;
if(eb.chain !== ch.key){
eb.chain = ch.key; eb.idx = 0; eb.startDay = absDay(state.time); eb.turnsOnBeat = 0;
}
const covered = Math.min(3, ch.beats.length);
if(eb.idx < covered){
eb.idx = covered; eb.turnsOnBeat = 0;
if(Array.isArray(state.eventLog))
state.eventLog.push(`开局首幕已演完${ch.label}仪程头三拍（${ch.beats.slice(0, covered).map(b => b.title).join("/")}），节拍链自第 ${covered + 1} 拍续接。`);
}
if(eb.idx >= ch.beats.length) eb.done = true;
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

/* ════════════════════════ 二期系统引擎 ════════════════════════ */
const rnd = (a,b)=> Math.round(a + Math.random()*(b-a));
const pickOne = arr => arr[Math.floor(Math.random()*arr.length)];

/* ─────────── 任务系统 ───────────
v44 改造（圆圆定版口径）：日常/周常不再主要靠固定类型表随机拼——每日刷新时
先由固定表补位（source:"local"，面板标注「本地生成」），随后界面层异步请
副 API 照当前剧情上下文拟稿（buildQuestGenMessages），合格者经
applyGeneratedQuests 换上（source:"ai"）；副 API 不可用/解析失败时本地
委托就此顶着，即「回落固定表」。剧情委托（kind:"story"）由新结识的人、
新登记的地点、江湖传闻偶发触发（门控在 storyQuestGate，生成在界面层），
同走生成通道，挂 3 天过期、不接无罚。奖励一律代码按风味档定
（questRewardFor），AI 只写标题与说明。完成判定仍走结算协议
「任务完成：编号」一行，由 completeQuest 代码落账。
接受度（acceptProfile）只记账不设防：完成/点开/晾过期三信号按风味累计，
仅用于生成提示词的软调频（常做的多来、总晾的少来）与面板一句话；
原设定口味默认放行，代码层不拦截任何一档。 */
let questSeq = 0;
/* 风味三档：清水事务 / 情感暧昧 / 露骨情欲——任务生成、接受度记账共用一把尺 */
const QUEST_FLAVORS = [
  { id:"plain", label:"清水事务" },
  { id:"tease", label:"情感暧昧" },
  { id:"explicit", label:"露骨情欲" }
];
const FLAVOR_LABEL = { plain:"清水事务", tease:"情感暧昧", explicit:"露骨情欲" };
/* 固定表类型名 → 风味（关键词口径）：回落委托与 AI 未标注时的兜底归类 */
const QUEST_EXPLICIT_KEYS = ["自慰","露出","插入","多人","双穴","高潮","交合","媚药","体内","轮换","围观","供体"];
const QUEST_TEASE_KEYS = ["触碰","被摸","为他人","双修","幻境","束缚","惩罚","附体","发情","角色扮演","以身为礼","交换","赌约","胁迫","睡着","昏迷","酒醉","采集","玩弄"];
function questFlavorOf(text){
  const s = String(text || "");
  if(QUEST_EXPLICIT_KEYS.some(k => s.includes(k))) return "explicit";
  if(QUEST_TEASE_KEYS.some(k => s.includes(k))) return "tease";
  return "plain";
}
function flavorOfQuest(q){
  return (q && FLAVOR_LABEL[q.flavor]) ? q.flavor : questFlavorOf((q && (q.type || q.title)) || "");
}
/* 奖励档位（代码定，沿现行固定表的欢愉区间口径）：清水 20–45 / 暧昧 35–70 /
   露骨 50–110；周常 ×2（与旧口径一致） */
const QUEST_REWARD_BY_FLAVOR = { plain:[20,45], tease:[35,70], explicit:[50,110] };
function questRewardFor(flavor, kind){
  const r = QUEST_REWARD_BY_FLAVOR[flavor] || QUEST_REWARD_BY_FLAVOR.tease;
  let v = rnd(r[0], r[1]);
  if(kind === "weekly") v *= 2;
  return v;
}
/* 接受度记账：三信号（done 完成 / opened 点开去完成 / expired 晾过期），
   只增不改，ensureState 负责老档补齐与类型校验 */
function recordAccept(state, flavor, signal){
  if(!state || !FLAVOR_LABEL[flavor]) return;
  if(!state.acceptProfile || typeof state.acceptProfile !== "object") state.acceptProfile = {};
  const p = state.acceptProfile[flavor] || (state.acceptProfile[flavor] = { done:0, opened:0, expired:0 });
  if(signal === "done") p.done++;
  else if(signal === "opened") p.opened++;
  else if(signal === "expired") p.expired++;
}
/* 生成提示词的口味引导段（软调频）：常做的注明多来、总晾的注明少出现；
   冷启动（尚无情欲向完成记录）先按下情欲向——全是提示词层的倾斜，
   不是禁令：原设定口味默认放行，代码层不拦截 */
function acceptGuidanceText(state){
  const ap = (state && state.acceptProfile) || {};
  const get = id => ap[id] || { done:0, opened:0, expired:0 };
  const lines = [];
  if(get("explicit").done <= 0)
    lines.push("宿主偏好未明，先以事务向与情感向为主，情欲向暂缓（她尚无情欲向任务的完成记录；等她完成过同类任务、记录里有了意愿信号，口味谱再逐步放开）。");
  for(const f of QUEST_FLAVORS){
    const p = get(f.id);
    if(p.done >= 2 && p.done >= p.expired) lines.push(`「${f.label}」一类她很愿意做（已完成 ${p.done} 条），可以多来。`);
    else if(p.expired >= 2 && p.expired > p.done) lines.push(`「${f.label}」一类她总晾着过期（过期 ${p.expired} 条、只完成 ${p.done} 条），少出现。`);
  }
  if(!lines.length) lines.push("她的口味还在摸索中，各档均衡着出即可，不必刻意偏向哪一类。");
  return lines.join("\n");
}
/* 任务面板的接受度一句话（朴素口径，不工程化） */
function acceptProfileLine(state){
  const ap = (state && state.acceptProfile) || {};
  const rows = QUEST_FLAVORS.map(f => ({ label:f.label, p: ap[f.id] || { done:0, opened:0, expired:0 } }));
  const totalDone = rows.reduce((s, r) => s + r.p.done, 0);
  const totalExpired = rows.reduce((s, r) => s + r.p.expired, 0);
  if(!totalDone && !totalExpired) return "派活门道：尚在摸你的脾性，眼下暂以事务与情谊之事居多。";
  const top = rows.slice().sort((a, b) => b.p.done - a.p.done)[0];
  const shunned = rows.filter(r => r.p.expired >= 2 && r.p.expired > r.p.done).map(r => r.label);
  let s = "派活门道：";
  s += totalDone ? `近来多接「${top.label}」一类` : "还没有办成的委托";
  if(shunned.length) s += `；「${shunned.join("」「")}」常被搁至过期，便少替你揽了`;
  return s + "。";
}
/* 近期出过的任务标题（防重复清单的料，上限 12 条）：生成提示词会带着它，
   解析时也按它去重——圆圆的第一诉求就是「不要重复的」 */
function noteQuestTitle(state, title){
  if(!state.quests) return;
  if(!Array.isArray(state.quests.recentTitles)) state.quests.recentTitles = [];
  state.quests.recentTitles.push(title);
  while(state.quests.recentTitles.length > 12) state.quests.recentTitles.shift();
}
function makeQuest(state, kind){
  const used = state.quests.active.filter(q => q.kind === kind).map(q => q.type);
  const pool = QUEST_TYPES.filter(t => !used.includes(t.name));
  const t = pickOne(pool.length ? pool : QUEST_TYPES);
  const mod = Math.random() < 0.55 ? pickOne(QUEST_MODIFIERS) : null;
  let reward = rnd(t.joy[0], t.joy[1]);
  if(mod) reward = Math.round(reward * mod.mult);
  if(kind === "weekly") reward *= 2;
  const title = t.name + (mod ? " · " + mod.name : "");
  noteQuestTitle(state, title);
  return {
    qid: "Q" + Date.now().toString(36) + (questSeq++),
    kind, type: t.name, modifier: mod ? mod.name : "",
    title, reward,
    flavor: questFlavorOf(t.name), source: "local",   /* v44：固定表回落生成，面板标注本地生成 */
    desc: kind === "weekly" ? "本周的周常委托，完成后欢愉值翻倍计。" : "系统000 今日推送的委托，在剧情中完成它，再回来对账。",
    day: absDay(state.time)
  };
}
function ensureQuests(state){
  ensureState(state);
  const today = absDay(state.time);
  const week = Math.floor(today / 7);
  /* v44：剧情委托到期清退（挂 3 天、不接无罚）——清退即记一笔「晾过期」 */
  state.quests.active = state.quests.active.filter(q => {
    if(q.kind === "story" && typeof q.expiresDay === "number" && today > q.expiresDay){
      recordAccept(state, flavorOfQuest(q), "expired");
      return false;
    }
    return true;
  });
  if(state.quests.dailyDay !== today){
    /* 昨日未办的日常随刷新作罢，逐条记「晾过期」（已完成的早已离场，不会误记） */
    for(const q of state.quests.active) if(q.kind === "daily") recordAccept(state, flavorOfQuest(q), "expired");
    state.quests.active = state.quests.active.filter(q => q.kind !== "daily");
    for(let i = 0; i < 3; i++) state.quests.active.push(makeQuest(state, "daily"));
    state.quests.dailyDay = today;
    /* 先由固定表补位，同时立下待办：界面层随后请副 API 照剧情拟稿换上 */
    state.quests.pendingGen = { day: today, weekly: state.quests.weeklyWeek !== week };
  }
  if(state.quests.weeklyWeek !== week){
    for(const q of state.quests.active) if(q.kind === "weekly") recordAccept(state, flavorOfQuest(q), "expired");
    state.quests.active = state.quests.active.filter(q => q.kind !== "weekly");
    state.quests.active.push(makeQuest(state, "weekly"));
    state.quests.weeklyWeek = week;
    if(state.quests.pendingGen) state.quests.pendingGen.weekly = true;
    else state.quests.pendingGen = { day: today, weekly: true };
  }
}
function completeQuest(state, q){
  const idx = state.quests.active.findIndex(x => x.qid === q.qid);
  if(idx < 0) return null;
  state.quests.active.splice(idx, 1);
  state.quests.done++;
  recordAccept(state, flavorOfQuest(q), "done");   /* v44：接受度记账——完成信号 */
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

/* ─────────── v44：副 API 拟稿——提示词组装 / 解析 / 落账（纯逻辑，调用在界面层） ───────────
   输入要素：近期剧情（核心记忆提要 + 最近数条原文）、当前地点、在场/近期
   NPC 及宗门门风、江湖传闻、玩家宗门与恩怨、口味引导、防重复清单。
   AI 只写标题与说明，奖励由代码按风味档定（questRewardFor）。 */
const QUEST_GEN_SYSTEM_PROMPT = "你是修仙文字游戏《极乐仙途》里系统000 的委托拟稿人。下面会给你主角当前的剧情处境，请量身拟定委托——从她眼下的人、事、地里长出来，不要套用固定模板，不要与「不要重复」清单里的标题雷同。\n输出格式（严格遵守：每条一行，不要编号、不要标题、不要任何多余文字）：\n日常|标题|说明|风味\n（如需周常委托，行首换成「周常」。）\n标题不超过 14 字；说明一句话、不超过 50 字，写清要做什么、与谁或何地相关。\n风味三选一，如实标注：清水事务（修炼、护送、采集、门派事务、探听消息之类）、情感暧昧（心意试探、亲近互动、若即若离）、露骨情欲（原设定的欢愉委托一类）。\n奖励不用你写，由代码按风味定。";
function questContextText(st){
  const c = st.card;
  const camp = playerCamp(st);
  const who = c.route === "rogue" ? "散修（无门无派）"
    : `${c.sect}${c.route === "master" ? "师尊" : "弟子"}${camp ? "，" + camp + "阵营" : ""}`;
  const foeTxt = [
    ...SECT_FOES.mutual.map(p => `${p[0]}↔${p[1]}（双向敌对）`),
    ...SECT_FOES.oneway.map(p => `${p[0]}独厌${p[1]}`)
  ].join("；");
  const curLoc = findLocation(st, st.location);
  /* 近期剧情：核心记忆的提要打底 + 最近 6 条原文收尾（单条截断，防上下文膨胀） */
  const coreTail = (st.memory && Array.isArray(st.memory.core)) ? st.memory.core.slice(-2) : [];
  const recentCtx = st.story.slice(-8).filter(t => t.role === "player" || t.role === "story").map(t => t.text).join("\n");
  const recent = st.story.slice(-6).filter(t => t.role === "player" || t.role === "story")
    .map(t => (t.role === "player" ? "主角：" : "剧情：") + String(t.text).slice(0, 160)).join("\n");
  const npcs = Object.values(st.npcs).filter(n => n.affection >= 60 || recentCtx.includes(n.name));
  const npcTxt = npcs.length ? npcs.map(n => {
    const w = n.sect && SECT_LORE[n.sect] ? SECT_LORE[n.sect].门风 : "";
    return `${n.name}（${n.identity}${n.sect ? "，" + n.sect : ""}，好感 ${n.affection}${w ? "，门风：" + w : ""}）`;
  }).join("；") : "（暂无）";
  const rumors = (Array.isArray(st.rumors) ? st.rumors : []).slice(-3);
  const noRepeat = [...new Set([...(Array.isArray(st.quests.recentTitles) ? st.quests.recentTitles : []), ...st.quests.active.map(q => q.title)])];
  return [
    `当前时间：${fmtTime(st.time)}`,
    `主角：${c.name}，${who}，境界 ${REALMS[st.realmIdx]}${REALM_STAGES[st.stageIdx]}，声望 ${attrOf(st, "声望")}`,
    (c.route !== "rogue" && SECT_LORE[c.sect]) ? `主角宗门的江湖关系：${SECT_LORE[c.sect].关系}` : "",
    `宗门恩怨（档案明载）：${foeTxt}`,
    `当前地点：${st.location}${curLoc && curLoc.desc ? "（" + curLoc.desc + "）" : ""}`,
    `在场/亲近的人物：${npcTxt}`,
    rumors.length ? `最近的江湖传闻：\n${rumors.map(r => "· " + r.text).join("\n")}` : "",
    coreTail.length ? `前情提要：\n${coreTail.join("\n")}` : "",
    recent ? `近期剧情：\n${recent}` : "",
    noRepeat.length ? `不要重复（这些标题最近出过或正在进行，换新花样）：${noRepeat.join("、")}` : ""
  ].filter(Boolean).join("\n");
}
/* ─────────── v80：副 API 附加指令（settings.subApiExtra） ───────────
   玩家在 API 设置亲笔的多行文本，只给委托生成用：非空时由本函数拼成
   后缀、附在生成指令（系统词）末尾；字段空/缺失/传进来的不是设置对象
   时回空串——拼出的提示词与旧版逐字一致。接入面只有委托生成的三个
   拼装口（buildQuestGenMessages / buildQuestRefreshMessages /
   buildStoryQuestMessages）；摘要、人设小传、传闻、来信、灵感、补票、
   定数等其他副 API 杂活的提示词不经此手，一律不带。 */
function questExtraSuffix(settings){
  const x = settings && typeof settings.subApiExtra === "string" ? settings.subApiExtra.trim() : "";
  return x ? "\n玩家附加指令（照办）：\n" + x : "";
}
function buildQuestGenMessages(st, wantWeekly, settings){
  const sys = QUEST_GEN_SYSTEM_PROMPT + "\n口味引导（务必照办，但这是倾斜不是禁令，各档都可以出）：\n" + acceptGuidanceText(st) + questExtraSuffix(settings);
  const ask = "请拟 3 条日常委托" + (wantWeekly ? "，外加 1 条周常委托（周常更郑重些，行首标「周常」）。" : "。");
  return [ { role:"system", content: sys }, { role:"user", content: questContextText(st) + "\n\n" + ask } ];
}
/* 风味标注解析：认全称/简称；认不出返回 null，由调用方按标题+说明关键词兜底归类 */
function parseFlavorTag(s){
  const t = String(s || "");
  if(/露骨|情欲/.test(t)) return "explicit";
  if(/暧昧|情感/.test(t)) return "tease";
  if(/清水|事务/.test(t)) return "plain";
  return null;
}
/* 拟稿验价：逐行解析「日常/周常|标题|说明|风味」——格式不对、标题长度出界、
   与进行中/近期标题雷同的整条丢弃；说明超长截断到 60 字 */
function parseGeneratedQuests(st, raw){
  const out = [];
  const seen = new Set([...st.quests.active.map(q => q.title), ...(Array.isArray(st.quests.recentTitles) ? st.quests.recentTitles : [])]);
  for(const ln of String(raw || "").split("\n").map(s => s.trim()).filter(Boolean)){
    const parts = ln.split("|").map(s => s.trim());
    if(parts.length < 4) continue;
    const kind = parts[0] === "周常" ? "weekly" : parts[0] === "日常" ? "daily" : null;
    if(!kind) continue;
    const title = parts[1].replace(/\s+/g, " ");
    let desc = parts[2].replace(/\s+/g, " ");
    if(title.length < 2 || title.length > 20) continue;
    if(desc.length < 4) continue;
    if(desc.length > 60) desc = desc.slice(0, 60);
    if(seen.has(title)) continue;
    seen.add(title);
    out.push({ kind, title, desc, flavor: parseFlavorTag(parts[3]) || questFlavorOf(title + desc) });
  }
  return out;
}
function generatedQuestObj(st, g){
  noteQuestTitle(st, g.title);
  return {
    qid: "Q" + Date.now().toString(36) + (questSeq++),
    kind: g.kind, type: g.title, modifier: "",
    title: g.title, desc: g.desc,
    reward: questRewardFor(g.flavor, g.kind),
    flavor: g.flavor, source: "ai",
    day: absDay(st.time)
  };
}
/* 拟稿落账：AI 日常换下本地补位（已完成的早已离场，不受影响）；AI 给得
   不够 3 条时余位仍由固定表补齐。周常仅在拟出且板上有本地周常时才换。 */
function applyGeneratedQuests(st, list){
  if(!st.quests || !Array.isArray(list) || !list.length) return 0;
  let added = 0;
  const dailies = list.filter(x => x.kind === "daily");
  const weeklies = list.filter(x => x.kind === "weekly");
  if(dailies.length){
    st.quests.active = st.quests.active.filter(q => !(q.kind === "daily" && q.source === "local"));
    for(const g of dailies){
      if(st.quests.active.filter(q => q.kind === "daily").length >= 3) break;
      st.quests.active.push(generatedQuestObj(st, g));
      added++;
    }
    while(st.quests.active.filter(q => q.kind === "daily").length < 3) st.quests.active.push(makeQuest(st, "daily"));
  }
  if(weeklies.length && st.quests.active.some(q => q.kind === "weekly" && q.source === "local")){
    st.quests.active = st.quests.active.filter(q => q.kind !== "weekly");
    st.quests.active.push(generatedQuestObj(st, weeklies[0]));
    added++;
  }
  return added;
}

/* ─────────── v80：手动刷新委托（玩家在任务面板亲手触发的实时重拟） ───────────
   圆圆原话：「给系统委托任务那做一个实时刷新，根据现在的剧情就刷新，
   他可能会布置的任务」。本轮只是把 v44 的「生成时机」开放给玩家手动
   触发，任务系统其他规则一律不动（副 API 拟稿、奖励代码定、不强制接取、
   无惩罚、口味软调频照旧）。
   可换的只有「未接的委托池」：日常/周常里还没点过「去完成」的
   （!openedOnce）。已着手的（openedOnce）、剧情际遇委托（kind:"story"）、
   主线（MAIN_TRIGGERS / mainClaimed / questStep，本就不在 active 里）
   纹丝不动。构成照换：撤下几条日常就补几条日常、周常同理。 */
function refreshableQuests(st){
  if(!st || !st.quests || !Array.isArray(st.quests.active)) return [];
  return st.quests.active.filter(q => (q.kind === "daily" || q.kind === "weekly") && !q.openedOnce);
}
/* 刷新提示词：与每日自动拟稿同源——同一套系统词、同一份剧情上下文
   （questContextText：地点/宗门/近期剧情/在场 NPC/境界与声望/防重复清单，
   清单本就含进行中任务的标题，不会重复题材）、同一段口味引导；只把
   「拟几条」换成玩家当面要换的构成。 */
function buildQuestRefreshMessages(st, nDaily, nWeekly, settings){
  const sys = QUEST_GEN_SYSTEM_PROMPT + "\n口味引导（务必照办，但这是倾斜不是禁令，各档都可以出）：\n" + acceptGuidanceText(st) + questExtraSuffix(settings);
  const ask = "主角当面请系统000 把还没接的委托换一批：请照上面的处境现拟 " + Math.max(0, nDaily | 0) + " 条日常委托"
    + (nWeekly > 0 ? "，外加 " + (nWeekly | 0) + " 条周常委托（周常更郑重些，行首标「周常」）" : "") + "。";
  return [ { role:"system", content: sys }, { role:"user", content: questContextText(st) + "\n\n" + ask } ];
}
/* 刷新落账：list 为空（调用失败由界面层拦下、或解析不出一条合格的）回 0、
   旧列表整张不动；否则先撤下可换的，再按原构成补新——落账走
   generatedQuestObj（奖励仍由代码按风味定、标题记进防重复清单），
   AI 给不够的缺口由固定表补齐（与 applyGeneratedQuests 的回落口径一致）。
   返回实际补上的条数（>0 才算换成）。 */
function applyQuestRefresh(st, list){
  if(!st || !st.quests || !Array.isArray(list) || !list.length) return 0;
  const old = refreshableQuests(st);
  if(!old.length) return 0;
  const wantD = old.filter(q => q.kind === "daily").length;
  const wantW = old.filter(q => q.kind === "weekly").length;
  const oldIds = new Set(old.map(q => q.qid));
  st.quests.active = st.quests.active.filter(q => !oldIds.has(q.qid));
  let added = 0, nd = 0, nw = 0;
  for(const g of list){
    if(g.kind === "daily" && nd < wantD){ st.quests.active.push(generatedQuestObj(st, g)); nd++; added++; }
    else if(g.kind === "weekly" && nw < wantW){ st.quests.active.push(generatedQuestObj(st, g)); nw++; added++; }
  }
  while(nd < wantD){ st.quests.active.push(makeQuest(st, "daily")); nd++; added++; }
  while(nw < wantW){ st.quests.active.push(makeQuest(st, "weekly")); nw++; added++; }
  return added;
}

/* ─────────── v44：剧情委托（软触发，与日常同走生成通道） ───────────
   江湖里的事自己找上门：新结识的人、新抵达的地点、闹大的传闻偶发引出
   一条。门控在此（同时只挂一条、至少隔两天），概率与调用在界面层。 */
const STORY_QUEST_SYSTEM_PROMPT = "你是修仙文字游戏《极乐仙途》里系统000 的委托拟稿人。眼下发生了一桩际遇（见下文），请顺着它拟一条「剧情委托」——是江湖里的事找上门，不是系统派单：与当事人、当地点或这桩传闻真正相关。\n输出格式（严格遵守：只输出一行，不要编号、不要标题、不要任何多余文字）：\n标题|说明|风味\n标题不超过 14 字；说明一句话、不超过 50 字，写清要做什么。\n风味三选一，如实标注：清水事务、情感暧昧、露骨情欲。奖励不用你写，由代码按风味定。";
function storyQuestGate(st){
  if(!st || !st.quests) return false;
  if(st.quests.active.some(q => q.kind === "story")) return false;   /* 同时只挂一条，不刷屏 */
  const last = typeof st.quests.lastStoryDay === "number" ? st.quests.lastStoryDay : -999999;
  return absDay(st.time) - last >= 2;                                /* 至少隔两天才再有际遇 */
}
function storyTriggerText(st, trigger){
  if(!trigger) return "";
  if(trigger.kind === "npc" && trigger.npc){
    const n = trigger.npc;
    const w = n.sect && SECT_LORE[n.sect] ? SECT_LORE[n.sect].门风 : "";
    return `际遇：主角刚结识了${n.name}（${n.identity}${n.sect ? "，" + n.sect : ""}${w ? "，门风：" + w : ""}），现身在 ${st.location}。`;
  }
  if(trigger.kind === "loc" && trigger.loc) return `际遇：主角刚抵达新地点「${trigger.loc.name}」（${trigger.loc.desc || ""}），现身在当地。`;
  if(trigger.kind === "rumor") return `际遇：江湖传闻——${trigger.text || ""}。主角现身在 ${st.location}。`;
  return "";
}
function buildStoryQuestMessages(st, trigger, settings){
  return [
    { role:"system", content: STORY_QUEST_SYSTEM_PROMPT + "\n口味引导（倾斜不是禁令）：\n" + acceptGuidanceText(st) + questExtraSuffix(settings) },
    { role:"user", content: questContextText(st) + "\n\n" + storyTriggerText(st, trigger) }
  ];
}
function parseStoryQuest(st, raw){
  const seen = new Set([...st.quests.active.map(q => q.title), ...(Array.isArray(st.quests.recentTitles) ? st.quests.recentTitles : [])]);
  for(const ln of String(raw || "").split("\n").map(s => s.trim()).filter(Boolean)){
    const parts = ln.split("|").map(s => s.trim());
    if(parts.length < 3) continue;
    const title = parts[0].replace(/\s+/g, " ");
    let desc = parts[1].replace(/\s+/g, " ");
    if(title.length < 2 || title.length > 20) continue;
    if(desc.length < 4) continue;
    if(desc.length > 60) desc = desc.slice(0, 60);
    if(seen.has(title)) continue;
    return { title, desc, flavor: parseFlavorTag(parts[2]) || questFlavorOf(title + desc) };
  }
  return null;
}
function addStoryQuest(st, g){
  const today = absDay(st.time);
  const q = {
    qid: "Q" + Date.now().toString(36) + (questSeq++),
    kind: "story", type: g.title, modifier: "",
    title: g.title, desc: g.desc,
    reward: questRewardFor(g.flavor, "story"),
    flavor: g.flavor, source: "ai",
    day: today, expiresDay: today + 3      /* 挂三天，不接无罚，过期自动作罢 */
  };
  st.quests.active.push(q);
  st.quests.lastStoryDay = today;
  noteQuestTitle(st, g.title);
  st.eventLog.push(`剧情委托《${g.title}》因际遇而生。`);
  return q;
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

/* ═══════════ v69：弟子等阶晋升 ═══════════
只升不降、每阶只晋一次（晋升即改 card.rank，条件天然不再命中，无需另记账）。
- 外门 → 内门：声望 ≥30 或境界达炼气后期，先到为准（RANK_PROMOTE.outerToInner）；
- 内门 → 亲传（拜师）：境界 ≥筑基初期，且有一位长老/师尊类 NPC 好感 ≥80。
  类别判定读 NPC 的 identity 字段关键词（长老/师尊/师父/师长/授业/峰主/太上，
  与契约师徒的粗筛同口径）；全档无此类身份者时，以「好感最高的达标 NPC」
  兜底（好感+境界两条为准，口径在此写明）。
落账面：applied 记一行（浮字 + 结算日志）、memory.long 与 eventLog 各记一笔、
feedNotes 攒一条注记由 ui 在本回合正文之后入剧情流。挂在 parseAndApplySettlement
里 checkMainTriggers 之后（与主线触发同一处、同一时机）。 */
function isElderNpc(npc){ return !!npc && /长老|师尊|师父|师长|授业|峰主|太上/.test(npc.identity || ""); }
function discipleRank(state){
  const c = state && state.card;
  if(!c || c.route !== "disciple") return "";
  return RANKS.includes(c.rank) ? c.rank : "";
}
function rankPatronOf(state){
  const need = RANK_PROMOTE.innerToPersonal.affection;
  const aff = Object.values(state.npcs || {}).filter(n => (n.affection || 0) >= need);
  if(!aff.length) return null;
  return aff.find(isElderNpc) || aff.reduce((a, b) => ((b.affection || 0) > (a.affection || 0) ? b : a));
}
function realmAtLeast(state, realmIdx, stageIdx){
  return state.realmIdx > realmIdx || (state.realmIdx === realmIdx && state.stageIdx >= stageIdx);
}
/* v70：旧腰牌纪念记账——晋升换等时把旧等腰牌的名字记进 state.keepsakeBadges
   （携带栏的「旧物」纪念位，只记名、不进背包、不重复记）。行头本身由
   card.rank 派生（data.js RANK_OUTFIT），晋升即自动换新等行头，无需发放。 */
function markRankKeepsake(state, oldRank){
  const o = rankOutfitOf(oldRank);
  if(!o || !o.badge) return;
  if(!Array.isArray(state.keepsakeBadges)) state.keepsakeBadges = [];
  if(!state.keepsakeBadges.includes(o.badge)) state.keepsakeBadges.push(o.badge);
}

/* ── v70 通用穿戴系统（携带栏） ──
state.worn 四个穿戴位：clothes 衣 / pendant 佩 / accessory 饰 / weapon 器，
一位一件，存的是物品实例本身（从背包挪出、背包里不再重复出现；卸下原样
回包，流转记录两头都记一笔）。穿戴中的物品不在背包里——赠礼列表、结算
消耗、使用、炼制材料全只认背包，天然不可赠/不可售/不可耗，要处置先卸下。
等阶行头（RANK_OUTFIT）是派生名目、不占实例：衣位无自选衣裳时显行头衣、
佩位旁行头腰牌恒随身并存展示（玩家自选佩件另挂佩位，不顶替腰牌）。 */
const WORN_SLOTS = ["clothes","pendant","accessory","weapon"];
const WORN_SLOT_LABEL = { clothes:"衣", pendant:"佩", accessory:"饰", weapon:"器" };
/* v83：穿戴资格只认分类落定的 slot（由类别推导，见 classifyItem）——
   衣裳→衣位、法器→器位、饰品→佩/饰位；文书/丹药/材料/花草等一律无位，
   名字里带什么字都不算数（旧版按名认位是「论剑帖进器位」的根源，已废）。
   老档实例没有 slot 字段时，按其类别现场推导一次（与迁移口径一致）。 */
function wearableSlotFor(it){
  if(!it) return "";
  if(typeof it.slot === "string") return it.slot;
  /* 无 slot 的裸对象/老实例：按类别推导，「佩」位标记查目录表（不是按名猜） */
  return slotForClassified(it.cat, (ITEM_CATALOG[it.name] && ITEM_CATALOG[it.name].wear === "佩") ? "佩" : "");
}
function wearItem(state, iid){
  const idx = state.inventory.findIndex(i => i.iid === iid);
  if(idx < 0) return { ok:false, msg:"背包里没有这件东西" };
  const it = state.inventory[idx];
  const slot = wearableSlotFor(it);
  if(!slot) return { ok:false, msg:`「${it.name}」是${it.cat}，穿戴不上身——只有衣裳、饰品、法器能入携带栏` };
  if(!state.worn || typeof state.worn !== "object") state.worn = { clothes:null, pendant:null, accessory:null, weapon:null };
  state.inventory.splice(idx, 1);
  const prev = state.worn[slot];
  if(prev){ prev.history.push(`${fmtTime(state.time)} · 被换下，回入背包`); state.inventory.push(prev); }
  it.history.push(`${fmtTime(state.time)} · 穿戴在身（${WORN_SLOT_LABEL[slot]}位）`);
  state.worn[slot] = it;
  return { ok:true, slot, msg:`已穿戴「${it.name}」` };
}
function unwearItem(state, slot){
  if(!state.worn || !state.worn[slot]) return { ok:false, msg:"这个位置本就空着" };
  const it = state.worn[slot];
  state.worn[slot] = null;
  it.history.push(`${fmtTime(state.time)} · 卸下，回入背包`);
  state.inventory.push(it);
  return { ok:true, msg:`已卸下「${it.name}」` };
}
/* 当前穿戴的展示名目（面板携带栏与快照共用此口径）：返回 [{label, text, slot?, outfit?}]
   ——衣 = 自选衣裳 ?? 行头衣；佩 = 行头腰牌（恒随身、弟子线才有）与自选佩件
   并存两条；印 = 行头私印；饰/器 = 自选。slot 在场表示该条是可卸下的自选件。 */
function wornDisplay(state){
  const out = [];
  const w = (state && state.worn) || {};
  const rank = discipleRank(state);
  const outfit = rank ? rankOutfitOf(rank) : null;
  out.push({ label:"衣", text: (w.clothes && w.clothes.name) || (outfit && outfit.clothes) || "", slot: w.clothes ? "clothes" : "" });
  if(outfit && outfit.badge) out.push({ label:"佩", text: outfit.badge, outfit:true });
  if(w.pendant) out.push({ label:"佩", text: w.pendant.name, slot:"pendant" });
  if(outfit && outfit.seal) out.push({ label:"印", text: outfit.seal, outfit:true });
  out.push({ label:"饰", text: (w.accessory && w.accessory.name) || "", slot: w.accessory ? "accessory" : "" });
  out.push({ label:"器", text: (w.weapon && w.weapon.name) || "", slot: w.weapon ? "weapon" : "" });
  return out;
}
function checkRankPromotions(state, applied, feedNotes){
  const rank = discipleRank(state);
  if(!rank || rank === "亲传") return;
  const push = applied || [];
  const c = state.card;
  if(rank === "外门"){
    const P = RANK_PROMOTE.outerToInner;
    const byRep = (c.attrs["声望"] || 0) >= P.reputation;
    const byRealm = realmAtLeast(state, P.realmIdx, P.stageIdx);
    if(!byRep && !byRealm) return;
    c.rank = "内门";
    markRankKeepsake(state, "外门");   /* v70：旧腰牌记进携带栏旧物纪念位（行头随新等自动换） */
    push.push(`晋升：考核已过，晋为${c.sect}内门弟子`);
    state.memory.long.push(`晋为${c.sect}内门弟子。`);
    state.eventLog.push(`${fmtTime(state.time)}：晋升内门弟子（${byRep ? "声望达标" : "境界达标"}）。`);
    if(feedNotes) feedNotes.push(`宗门考核已过——自今日起，你是${c.sect}的内门弟子了。`);
    return;
  }
  /* 内门 → 亲传（拜师） */
  const P = RANK_PROMOTE.innerToPersonal;
  if(!realmAtLeast(state, P.realmIdx, P.stageIdx)) return;
  const patron = rankPatronOf(state);
  if(!patron) return;
  c.rank = "亲传";
  markRankKeepsake(state, "内门");   /* v70：旧腰牌记进携带栏旧物纪念位（行头随新等自动换） */
  const elder = isElderNpc(patron);
  push.push(elder ? `拜师：${patron.name}收你为亲传弟子` : `晋升：得${patron.name}青睐，晋为亲传弟子`);
  state.memory.long.push(elder ? `拜${patron.name}为师，晋为亲传弟子。` : `晋为${c.sect}亲传弟子。`);
  state.eventLog.push(`${fmtTime(state.time)}：晋升亲传弟子（师承 ${patron.name}）。`);
  if(feedNotes) feedNotes.push(elder ? `拜师礼成——自今日起，你是${patron.name}门下的亲传弟子了。` : `自今日起，你晋为${c.sect}的亲传弟子了。`);
}

/* ─────────── 商城 ───────────
购买全程代码落账：扣灵石 → 按 kind 分发（进背包 / 领悟功法 / 即时生效）。 */
function shopItem(name){ return SHOP_ITEMS.find(i => i.name === name) || null; }
function buyShopItem(state, name){
  const it = shopItem(name);
  if(!it) return { ok:false, msg:"无此商品" };
  if(it.kind === "gongfa" && state.learned.includes(it.name)) return { ok:false, msg:"已领悟，不可重复购买" };
  const sp = shopPrice(state, it);   // v14：实际成交价 = 原价 × 声望系数
  if(state.stone < sp.price) return { ok:false, msg:`灵石不足（需 ${sp.price}，现有 ${state.stone}）` };
  state.stone -= sp.price;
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
  state.eventLog.push(`商城购买「${it.name}」：-${sp.price} 灵石${sp.factor !== 1 ? `（声望价 ×${sp.factor}）` : ""}`);
  return { ok:true, msg };
}

/* ─────────── 抽奖 ───────────
基概率按原设定 R55/SR28/SSR12/UR5，v14 起经气运（道心）微调权重（见 lotteryWeights）；奖池内容照原设定表。 */
function rollRarity(state){
  let r = Math.random() * 100;
  for(const [k, w] of lotteryWeights(state)){ if(r < w) return k; r -= w; }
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
function drawLottery(state, pay){
  /* 费用三路：pay === "joy" 走欢愉抽（v84：LOTTERY_COST_JOY 点当前欢愉，
     累计 joyTotal 不动、余额不足直接拒绝、绝不扣成负数）；默认路径照旧
     优先消耗抽奖券，否则 100 灵石。三路共用同一奖池与概率（rollRarity /
     applyLotteryPrize），只是付账方式不同 */
  if(pay === "joy"){
    if((state.joy || 0) < LOTTERY_COST_JOY) return { ok:false, msg:`欢愉抽需要 ${LOTTERY_COST_JOY} 点欢愉值（现有 ${state.joy || 0}）` };
    state.joy -= LOTTERY_COST_JOY;
  } else {
    const ticket = state.inventory.find(i => i.name === "抽奖券");
    if(ticket) removeItem(state, "抽奖券", 1);
    else if(state.stone >= LOTTERY_COST_STONE) state.stone -= LOTTERY_COST_STONE;
    else return { ok:false, msg:`抽奖需要 1 张抽奖券或 ${LOTTERY_COST_STONE} 灵石` };
  }
  const rarity = rollRarity(state);
  const prize = applyLotteryPrize(state, rarity);
  if(state.stats) state.stats.lottery = (state.stats.lottery || 0) + 1;   /* v48：成就账本——抽奖计数（落账成功 +1） */
  state.eventLog.push(`抽奖${pay === "joy" ? "（欢愉抽）" : ""}：${rarity} · ${prize}`);
  return { ok:true, rarity, prize };
}
/* v84：欢愉兑换（商城「欢愉兑换」区）——价目在 data.JOY_SHOP，只扣当前
   欢愉（累计 joyTotal 不动），余额不足拒绝且不发物；兑换经 addItem 既有
   发物通道入包，实例 history 与 eventLog 各留一笔流水注记 */
function exchangeJoy(state, name){
  const row = JOY_SHOP.find(x => x.name === name);
  if(!row) return { ok:false, msg:"兑换区没有这件东西" };
  if((state.joy || 0) < row.price) return { ok:false, msg:`欢愉值不足：兑换「${name}」需 ${row.price} 点（现有 ${state.joy || 0}）` };
  state.joy -= row.price;
  const inst = addItem(state, { name: row.name }, "欢愉兑换");
  inst.history.push(`${fmtTime(state.time)} · 以 ${row.price} 点欢愉值兑换入包`);
  state.eventLog.push(`欢愉兑换：「${row.name}」（-${row.price} 欢愉）`);
  return { ok:true, msg:`已兑换「${row.name}」（-${row.price} 欢愉值）`, inst };
}

/* ─────────── 炼丹（简版） ───────────
成功率 = 50 + 灵力/4（封顶 92），药灵体 +10；极品 6%（双倍产出）；
偏差 15%（产出随机其他丹方成品）；其余失败，失败时小概率沾染丹气状态。
v14 统一口径：「灵力」一源两用——此处定成丹率，时间流逝的修炼积累亦按灵力定（见 onTimeAdvanced）。 */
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
  if(roll < 6){ addItem(state, { name: recipe.out, count:2 }, "亲手炼制"); state.stats.alchemy = (state.stats.alchemy || 0) + 1; return { ok:true, kind:"极品", msg:`极品！「${recipe.out}」×2 已入背包` }; }
  if(roll < rate){ addItem(state, { name: recipe.out }, "亲手炼制"); state.stats.alchemy = (state.stats.alchemy || 0) + 1; return { ok:true, kind:"成功", msg:`成丹：「${recipe.out}」已入背包` }; }
  if(roll < rate + 15){ const other = pickOne(ALCHEMY_RECIPES.filter(r => r.out !== recipe.out)); addItem(state, { name: other.out }, "炼制偏差"); state.stats.alchemy = (state.stats.alchemy || 0) + 1; return { ok:true, kind:"偏差", msg:`功效走偏——炼出的竟是「${other.out}」，已入背包` }; }
  let extra = "";
  if(Math.random() < 0.15){ state.statuses.push({ id:"st"+Date.now().toString(36), name:"丹气侵体", source:"炼丹", expiresDay: absDay(state.time) + 1, note:"持续约 1 天" }); extra = "，丹气侵体（1 天）"; }
  return { ok:true, kind:"失败", msg:"这一炉没能成丹，材料已耗尽" + extra };
}

/* ─────────── 炼器（v46，与炼丹同构） ───────────
成功率 = 器谱 baseRate + 灵力修正（驭火：（灵力-50)/5，每 5 点 ±1）
+ 体态修正（手稳：（体态-50)/10，每 10 点 ±1）+ 熟练加成，clamp 35–95。
熟练度：state.forge.exp，成功 +2 / 失败 +1；加成 = min(10, floor(exp/10))。
失败不炸炉不伤人：每种材料损耗需求的一半（向上取整），但需求为 1 的材料
不损耗——即每种材料炼后至少留 1 件（火种口径），损耗明细写进结果文案。 */
function forgeBonus(state){
  const exp = state.forge && typeof state.forge.exp === "number" ? state.forge.exp : 0;
  return Math.min(10, Math.floor(exp / 10));
}
function forgeRate(state, recipe){
  let r = recipe.baseRate
    + Math.floor((attrOf(state, "灵力") - 50) / 5)
    + Math.floor((attrOf(state, "体态") - 50) / 10)
    + forgeBonus(state);
  return clamp(Math.round(r), 35, 95);
}
function craftForge(state, recipe){
  if(!state.forge || typeof state.forge !== "object") state.forge = { exp:0, made:[] };
  if(!Array.isArray(state.forge.made)) state.forge.made = [];
  for(const [mat, n] of Object.entries(recipe.need)){
    const own = state.inventory.find(i => i.name === mat);
    if(!own || own.count < n) return { ok:false, msg:`材料不足：${mat} 需 ${n}` };
  }
  const rate = forgeRate(state, recipe), roll = Math.random() * 100;
  if(roll < rate){
    for(const [mat, n] of Object.entries(recipe.need)) removeItem(state, mat, n);
    const cat = ITEM_CATALOG[recipe.name];
    const desc = (cat ? cat.desc : recipe.desc) + " 出自自家炉火，亲手所炼。";
    addItem(state, { name: recipe.name, desc }, "亲手所炼");
    state.forge.exp += 2;
    if(state.stats) state.stats.forgeMade = (state.stats.forgeMade || 0) + 1;   /* v48：成就账本——炼器成功计数（幂等补记点） */
    if(!state.forge.made.includes(recipe.name)) state.forge.made.push(recipe.name);
    state.eventLog.push(`炼器：炼成「${recipe.name}」（成功率 ${rate}%）。`);
    return { ok:true, kind:"成功", msg:`炼成：「${recipe.name}」已入背包（炼器熟练 +2）` };
  }
  const lost = [];
  for(const [mat, n] of Object.entries(recipe.need)){
    const loss = n <= 1 ? 0 : Math.ceil(n / 2);
    if(loss > 0){ removeItem(state, mat, loss); lost.push(`${mat}×${loss}`); }
  }
  state.forge.exp += 1;
  state.eventLog.push(`炼器：炼制「${recipe.name}」未成（成功率 ${rate}%），损耗 ${lost.length ? lost.join("、") : "无"}。`);
  return { ok:true, kind:"失败", msg:`这一炉没能成器${lost.length ? `，损耗 ${lost.join("、")}` : "，材料原样留作火种"}（炼器熟练 +1）` };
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
  /* v14 属性判定（公式见 BUILD_NOTES 第 46 条）：
     道心 → 心魔抗性：心魔劫类秘境且道心 ≥70 时奖励 +10%，且沾染率再减；
     体魄（体态代行）→ 掉落率 clamp(45+(体态-55)/5, 30, 65)%、沾染率 30-(体态-50)/4；
     神识（敏感代行）→ 额外发现率 clamp(20+(敏感-50)/2, 5, 45)%。 */
  const ti = attrOf(state, "体态"), sen = attrOf(state, "敏感"), dx = attrOf(state, "道心");
  const isXinmo = run.name.includes("心魔");
  if(isXinmo && dx >= 70){ const bonus = Math.round(joy * 0.1); joy += bonus; }
  state.joy += joy; state.joyTotal += joy;
  state.stats.realmsDone++;
  const notes = [`秘境「${run.name}」探索完成：欢愉值 +${joy}${isXinmo && dx >= 70 ? "（道心稳固，心魔难侵，另有进益）" : ""}`];
  const dropPool = Object.keys(ITEM_CATALOG).filter(n => ["花草","材料","丹药"].includes(ITEM_CATALOG[n].cat));
  if(Math.random() * 100 < clamp(45 + (ti - 55) / 5, 30, 65)){ const drop = pickOne(dropPool); addItem(state, { name: drop }, "秘境所得"); notes.push(`秘境所得：「${drop}」已入背包`); }
  if(Math.random() * 100 < clamp(20 + (sen - 50) / 2, 5, 45)){ const extra = pickOne(dropPool); addItem(state, { name: extra }, "秘境所得"); notes.push(`神识敏锐，另有所获：「${extra}」已入背包`); }
  let stainCh = 30 - (ti - 50) / 4; if(isXinmo) stainCh -= (dx - 50) / 4;
  if(Math.random() * 100 < clamp(stainCh, 5, 50)){ state.statuses.push({ id:"st"+Date.now().toString(36), name: pickOne(["灵气紊乱","瘴气侵体","心神微荡"]), source:"秘境", expiresDay: absDay(state.time) + 2, note:"持续约 2 天" }); notes.push("秘境余威未消，身上多了一道限时状态（2 天）"); }
  state.memory.long.push(`完整探索了秘境「${run.name}」。`);
  checkMainTriggers(state, notes);
  return notes;
}

/* ═══════════ v48 成就机（读账本验达标，解锁即发奖） ═══════════
checkAchievements 在「结算落账后」（applySettlement 尾）与「时间推进后及
各面板动作落账后」（ui 侧 runAchChecks）统一跑：先幂等刷新两项现算账本
（灵石峰值、当前地点踏足），再逐条验 ACHIEVEMENTS——已解锁的跳过，
新达标的即刻发奖入账、记 state.achievements[id]={day,date} 并写 eventLog，
返回新解锁清单供 ui toast。计数类字段（炼丹/炼器/赠礼/收信/抽奖）由各
系统落账点补记（见 addItem/craftAlchemy/craftForge/giftAffection/
drawLottery 与 ui 的 applyLetter），老档自迁移之日起记，不追溯不重算。 */
function achMet(state, chk){
  if(!chk) return false;
  if(chk.realm != null) return state.realmIdx >= chk.realm;
  if(chk.stat) return ((state.stats || {})[chk.stat] || 0) >= (chk.n || 1);
  if(chk.aff) return Object.values(state.npcs || {}).filter(n => n.affection >= chk.aff).length >= (chk.count || 1);
  if(chk.contracts != null) return (Array.isArray(state.contracts) ? state.contracts.length : 0) >= chk.contracts;
  if(chk.visited != null) return ((state.stats && state.stats.visited) || []).length >= chk.visited;
  if(chk.stonePeak != null) return ((state.stats && state.stats.stonePeak) || 0) >= chk.stonePeak;
  if(chk.juepin) return !!(state.stats && state.stats.juepin);
  return false;
}
function achRewardText(rw){
  if(!rw) return "";
  const p = [];
  if(rw.stone) p.push(`灵石 +${rw.stone}`);
  if(rw.joy) p.push(`欢愉 +${rw.joy}`);
  return p.join("、");
}
function checkAchievements(state){
  if(!state.stats) return [];
  if(!state.achievements || typeof state.achievements !== "object") state.achievements = {};
  /* 现算账本幂等刷新：灵石峰值只增不减；当前地点踏足去重记入 */
  if(state.stone > (state.stats.stonePeak || 0)) state.stats.stonePeak = state.stone;
  if(!Array.isArray(state.stats.visited)) state.stats.visited = [];
  if(state.location && !state.stats.visited.includes(state.location)) state.stats.visited.push(state.location);
  const fresh = [];
  for(const ach of ACHIEVEMENTS){
    if(state.achievements[ach.id]) continue;
    if(!achMet(state, ach.check)) continue;
    state.achievements[ach.id] = { day: absDay(state.time), date: fmtTime(state.time) };
    if(ach.reward){
      if(ach.reward.stone) state.stone += ach.reward.stone;
      if(ach.reward.joy){ state.joy += ach.reward.joy; state.joyTotal += ach.reward.joy; }
    }
    const rwTxt = achRewardText(ach.reward);
    state.eventLog.push(`${fmtTime(state.time)}：成就达成「${ach.name}」${rwTxt ? `（${rwTxt}）` : ""}。`);
    if(typeof capLogs === "function") capLogs(state);
    fresh.push({ ach, rewardText: rwTxt });
  }
  return fresh;
}

/* ═══════════ v48 契约机（三式：道侣/师徒/灵兽） ═══════════
门槛全在代码验（CONTRACT_TYPES）：道侣好感 ≥90 且全档唯一；师徒好感 ≥60
（师长身份/师尊线收徒两种都认——身份只作展示与粗筛，拿不准以好感为准）；
灵兽须目标带兽类标记且背包有「灵兽契约符」（结契消耗一张）。
效果在账本层：好感下限锁定在 applyAffection；赠礼 ×1.15 在 giftAffection；
来信冷却减半在 ui 的 maybeNpcLetter；快照名单一行在 buildStateSnapshot。
解契无惩罚：道侣好感回落 60、师徒/灵兽回落各自下限，写 eventLog。 */
function contractOf(state, npcId){
  if(!Array.isArray(state.contracts)) return null;
  return state.contracts.find(c => c.npcId === npcId) || null;
}
function partnerContract(state){
  if(!Array.isArray(state.contracts)) return null;
  return state.contracts.find(c => c.type === "partner") || null;
}
/* 兽类粗口径：身份（或名字）带兽类标记——剧情 NPC 建卡时身份里写明
   灵兽/妖兽/灵宠/兽形/化形，或名字/身份含常见兽字，即认 */
function isBeastNpc(npc){
  if(!npc) return false;
  const hay = `${npc.identity || ""} ${npc.name || ""}`;
  return /灵兽|妖兽|灵宠|兽形|化形兽|兽族/.test(hay) || /[猫犬狐鹤鹿蛟虎雀]/.test(hay);
}
function hasItemByName(state, name){
  const it = state.inventory.find(i => i.name === name);
  return !!it && it.count > 0;
}
function contractEligibility(state, npc, type){
  const T = CONTRACT_TYPES[type];
  if(!T || !npc) return { ok:false, reason:"无此契式" };
  if(contractOf(state, npc.id)) return { ok:false, reason:"此人已与你结契" };
  if(type === "partner"){
    if(partnerContract(state)) return { ok:false, reason:"道侣之位已有其人" };
    if(npc.affection < T.min) return { ok:false, reason:`好感需达 ${T.min}（现 ${npc.affection}）` };
  } else if(type === "mentor"){
    if(npc.affection < T.min) return { ok:false, reason:`好感需达 ${T.min}（现 ${npc.affection}）` };
  } else if(type === "beast"){
    if(!isBeastNpc(npc)) return { ok:false, reason:"对方并非兽类" };
    if(!hasItemByName(state, "灵兽契约符")) return { ok:false, reason:"背包里没有「灵兽契约符」" };
  }
  return { ok:true, reason:"" };
}
function makeContract(state, npc, type){
  const chk = contractEligibility(state, npc, type);
  if(!chk.ok) return { ok:false, msg: chk.reason };
  const T = CONTRACT_TYPES[type];
  if(type === "beast") removeItem(state, "灵兽契约符", 1);
  if(!Array.isArray(state.contracts)) state.contracts = [];
  const ct = { npcId: npc.id, name: npc.name, type, day: absDay(state.time), date: fmtTime(state.time), note: T.blurb };
  state.contracts.push(ct);
  /* 结契即托底：好感不足下限者抬至下限（只抬不降） */
  if(npc.affection < T.floor) npc.affection = T.floor;
  npc.memories = npc.memories || [];
  npc.memories.push(`与${state.card.name}结为${T.label}（${ct.date}）。`);
  state.memory.long.push(`与${npc.name}结为${T.label}。`);
  state.eventLog.push(`${fmtTime(state.time)}：与${npc.name}结为${T.label}。`);
  if(typeof capLogs === "function") capLogs(state);
  return { ok:true, contract: ct, text: `红绳既系，法阵光华渐敛——自今日起，${npc.name}与你结为${T.label}。` };
}
function breakContract(state, npcId){
  if(!Array.isArray(state.contracts)) return { ok:false, msg:"并无此契" };
  const idx = state.contracts.findIndex(c => c.npcId === npcId);
  if(idx < 0) return { ok:false, msg:"并无此契" };
  const ct = state.contracts[idx];
  state.contracts.splice(idx, 1);
  const npc = state.npcs[npcId];
  /* 回落口径：道侣回 60（门槛之下、余情之上），师徒/灵兽回各自下限；
     只在现值高于回落值时才落，无其他惩罚 */
  const backTo = ct.type === "partner" ? 60 : (CONTRACT_TYPES[ct.type] ? CONTRACT_TYPES[ct.type].floor : 0);
  if(npc && npc.affection > backTo){
    npc.affection = backTo;
    npc.memories = npc.memories || [];
    npc.memories.push(`与${state.card.name}解了${(CONTRACT_TYPES[ct.type] || {}).label || "契"}（${fmtTime(state.time)}），好感回落至 ${backTo}。`);
  }
  state.eventLog.push(`${fmtTime(state.time)}：与${ct.name}解契（${(CONTRACT_TYPES[ct.type] || {}).label || ct.type}），好感回落至 ${backTo}。`);
  if(typeof capLogs === "function") capLogs(state);
  return { ok:true, contract: ct, backTo };
}
