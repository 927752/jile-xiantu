/* ════════════════ 《极乐仙途》内置世界数据 ════════════════
原则（清单第十节·定版1）：内置世界、不内置剧情。
这里只有世界数据（门派/地点/物品目录/规则表），没有任何写死的剧情；
剧情一律由 AI 现场生成。旧壳的内置剧情与魔改内容一律不带入。 */
"use strict";
/* 【 】标记：源文件不直写该字符（会被工具链吞掉），统一用 LB/RB 转义常量生成 */
const LB = "\u3010", RB = "\u3011";

/* ── 门派：路线A/B 共用十五门派（散修为旧存档路线，不再新建） ── */
const SECTS = [
"青云宗","万花谷","太虚门","合欢宗","蜀山剑派","蓬莱仙岛","幽冥殿","烈阳宗",
"寒月宫","丹霞谷","御兽山庄","天机阁","血煞宗","无极道宗","碧波水府"
];

/* ── 宗门阵营（v14）：拜入即定营，判别只看宗门，不设个人善恶轴 ──
正道 7 / 魔道 2 / 中立 6，归属理由见 BUILD_NOTES 第 45 条阵营表。 */
const SECT_CAMP = {
"青云宗":"正道","万花谷":"正道","太虚门":"正道","蜀山剑派":"正道","烈阳宗":"正道","丹霞谷":"正道","无极道宗":"正道",
"幽冥殿":"魔道","血煞宗":"魔道",
"合欢宗":"中立","蓬莱仙岛":"中立","天机阁":"中立","寒月宫":"中立","御兽山庄":"中立","碧波水府":"中立"
};
function campOfSect(sect){ return SECT_CAMP[sect] || ""; }

/* ── 境界：九境三阶 ── */
const REALMS = ["炼气","筑基","金丹","元婴","化神","炼虚","合体","大乘","渡劫"];
const REALM_STAGES = ["初期","中期","后期"];
/* 每阶修为阈值（代码托管，AI 不得改动） */
function expMaxFor(realmIdx, stageIdx){ return 120 + realmIdx*90 + stageIdx*50;}

/* ── 十维属性 ── */
const ATTR_NAMES = ["容貌","体态","灵力","资质","柔韧","敏感","承欢","媚骨","道心","声望"];
/* 分层随机规则（清单第二节·属性面板）：
资质←灵根品级 / 敏感←敏感度 / 体态·柔韧←体型 / 媚骨←羞耻感 / 其余纯随机 */
function rollAttributes(card){
const R = (a,b)=> Math.round(a + Math.random()*(b-a));
const gradeBase = {"单灵根":70,"天灵根":78,"双灵根":66,"三灵根":55,"四灵根":45,"五灵根":36,"混沌灵根":90}[card.rootGrade]?? 50;
const sensBase = {"低":30,"中":55,"高":80}[card.sensitivity]?? 55;
const bodyMap = {"纤细":[72,50],"匀称":[60,62],"丰盈":[58,70],"健美":[48,80]}[card.bodyType]?? [60,60];
const shameBase = {"低":72,"中":55,"高":34}[card.shame]?? 55;
return {
"容貌": R(35,96),
"体态": Math.min(98, Math.max(15, bodyMap[0] + R(-14,14))),
"灵力": R(30,92),
"资质": Math.min(99, Math.max(10, gradeBase + R(-12,14))),
"柔韧": Math.min(98, Math.max(15, bodyMap[1] + R(-14,14))),
"敏感": Math.min(98, Math.max(8, sensBase + R(-13,13))),
"承欢": R(25,92),
"媚骨": Math.min(98, Math.max(10, shameBase + R(-13,13))),
"道心": R(30,95),
"声望": R(0,25)
};
}

/* ── 地点（地图面板；地点是舞台不是剧本，抵达后发生什么由 AI 演） ──
v14：固定地点扩至 11 个；「本宗山门 / 师尊峰头」不在此表，由 engine.allLocations()
按玩家宗门动态生成并置于列表首位（旧版写死的「青云宗 · 山门」条目已移除）。
img = assets/locations/ 下的文件名（不带扩展名）；无专属图的地点给 cat，
取图走 LOC_CAT_IMG 分类兜底（v19：分类正图已补，圆圆自生 P7 五图 →
assets/locations/cat_*.webp；林、谷两类暂借「山」图。v39：「谷」已补正图
（圆圆自生樱花瀑布谷 → cat_gu），仅「林」仍借「山」图。v40：「林」已补正图
（圆圆自生竹林石径 → cat_lin），自此七类兜底图齐全、无一借用）。 */
const LOC_CATS = ["山","水","城","秘境","荒原","林","谷"];
const LOC_CAT_IMG = {"山":"cat_shan","水":"cat_shui","城":"cat_cheng","秘境":"cat_mijing","荒原":"cat_huangye","林":"cat_lin","谷":"cat_gu"};
const LOCATIONS = [
{id:"fangshi", name:"落霞坊市", desc:"散修与宗门弟子混杂的坊市，五店林立，消息最灵通的地方。", img:"loc_fangshi", cat:"城"},
{id:"wanhua", name:"万花谷", desc:"四季花开不败，谷中多医修与花灵，香气有安神之效。", img:"loc_wanhua", cat:"谷"},
{id:"youming", name:"幽冥秘境", desc:"雾锁深渊，机缘与凶险并存。没有把握，不要轻易踏入。", img:"loc_youming", cat:"秘境"},
{id:"yunmeng", name:"云梦山", desc:"清修之地，瀑布与竹海之间散落着几间草庐。", img:"loc_yunmeng", cat:"山"},
{id:"haishi", name:"沧澜海市", desc:"东海之滨的海上集市，楼船千帆，鲛人夜市卖的都是水里的宝贝。", cat:"水"},
{id:"huangyuan", name:"无回荒原", desc:"万里黄沙埋着旧日的战场与洞府，进去的人十个里总有一两个没回来。", cat:"荒原"},
{id:"xueling", name:"寒渊雪岭", desc:"极北苦寒之地，雪莲与寒玉皆出于此，罡风能把低阶修士吹下山去。", cat:"山"},
{id:"qifeng", name:"栖凤林", desc:"梧桐蔽日的古林，传说有凤裔栖居，林深处常有灵禽异兽出没。", cat:"林"},
{id:"linyuan", name:"临渊城", desc:"依灵脉而建的修士大城，散修云集，拍卖行与任务堂都在此城。", cat:"城"},
{id:"guzhanchang", name:"古战场遗迹", desc:"上古正魔大战的旧址，残兵断旗半埋土中，夜里偶有金铁之声。", cat:"荒原"}
];
/* v39/v40：宗门专属山门图（圆圆自生；v40 补合欢宗晚霞花树山门 loc_hehuan、
太虚门白玉山门 loc_taixu、幽冥殿暗紫魔门 loc_youmingdian——后者避开既有
幽冥秘境地点图 loc_youming 的命名）——仅弟子线本宗山门查此表；师尊线峰头
不查、维持 engine.homeLocation 给的 loc_yunmeng；未列宗门回落默认 loc_qingyun。
home 地点由 engine.homeLocation 动态生成：弟子线名为「宗门 · 山门」、
师尊线名为「宗门 · 峰名」，locImgFile 据此识别路线，只给弟子线换图。
v41：补齐余下八宗（蜀山剑派 loc_shushan、烈阳宗 loc_lieyang、丹霞谷
loc_danxia、无极道宗 loc_wuji、血煞宗 loc_xuesha、蓬莱仙岛 loc_penglai、
天机阁 loc_tianji、御兽山庄 loc_yushou）；另补「万花谷」→ 既有专属图
loc_wanhua（不入表时其弟子线 home 会随 homeLocation 的 img 默认落到
loc_qingyun、与自家地点图不一致，故一并查表指向自家图）。至此十五宗
弟子线山门口径：十四宗查本表（含万花谷指既有图）、青云宗走默认
loc_qingyun（即其本宗图），全齐、无一借图。最终口径表见 BUILD_NOTES
的 v41 条目。 */
const SECT_HOME_IMG = {"碧波水府":"loc_bibo","寒月宫":"loc_hanyue","合欢宗":"loc_hehuan","太虚门":"loc_taixu","幽冥殿":"loc_youmingdian","蜀山剑派":"loc_shushan","烈阳宗":"loc_lieyang","丹霞谷":"loc_danxia","无极道宗":"loc_wuji","血煞宗":"loc_xuesha","蓬莱仙岛":"loc_penglai","天机阁":"loc_tianji","御兽山庄":"loc_yushou","万花谷":"loc_wanhua"};
/* v40：心魔劫场景图（圆圆自生：黑水古镜残莲）——素材已备、待心魔劫轮次
接入；本轮只注册常量，不接任何显示出口（心魔劫玩法未建）。 */
const XINMO_IMG = "xinmo";
function sectHomeImgFile(loc){
  if(!loc || !loc.home || !loc.name) return "";
  const suffix = " · 山门";
  if(!loc.name.endsWith(suffix)) return "";
  return SECT_HOME_IMG[loc.name.slice(0, -suffix.length)] || "";
}
/* 地点取图：宗门专属山门图（弟子线 home）→ 专属图 → 分类兜底（返回文件名，不带扩展名） */
function locImgFile(loc){
  if(!loc) return "";
  const home = sectHomeImgFile(loc);
  if(home) return home;
  if(loc.img) return loc.img;
  return LOC_CAT_IMG[loc.cat] || "loc_yunmeng";
}

/* ── v42：宗门档案（SECT_LORE）──
十五宗全档案：文本逐字取自《宗门档案_Gemini.md》（Gemini 撰写、圆圆
2026-12-03 转交），落数据时不改一字。字段：简介/特色（立派特色）/功法
（功法倾向）/门风/特产（3 样，与下方物品目录一一对应）/关系（江湖关系）。
消费方：建角页预览、地图本宗山门卡、快照注入（玩家本宗摘要 + NPC 门风）、
NPC 小传种子、赠礼宗门关联、传闻上下文。 */
const SECT_LORE = {
"青云宗":{简介:"建宗于东洲云海绝巅，乃千年前道门正朔所立。门中气象清正宏阔，殿宇隐于流云青霭之间，历代皆以护持人间清气、维系正道秩序为己任，威望素著。",特色:"执正道牛耳，每甲子主持天下道门清议与试剑大典。",功法:"青云御风诀、清微剑法、正统导引术",门风:"重礼法而守名节，弟子行事端方自持，进退皆有法度。",特产:["青云茶","扶摇符","天青玉简"],关系:"与蜀山剑派素称正道双璧，唯对魔道二宗寸步不让。"},
"万花谷":{简介:"隐于南疆幽谷，由上古医仙采百花灵露而立。谷中四季芳菲不绝，亭台绕溪，门人既通岐黄活人之术，亦谙百草枯荣之理，于乱世中独守一隅清芳。",特色:"以百花入药、以音律温养灵脉，兼修医道与毒理。",功法:"百草医经、花间点穴、灵植解毒术",门风:"性情恬淡风雅，救人不问出身，然触其逆鳞则百花成毒。",特产:["九转回春露","千芳香囊","玉髓花蜜"],关系:"与各派多有救死扶伤之谊，独厌血煞宗滥伤无辜。"},
"太虚门":{简介:"立宗于云梦泽畔浮空仙山，相传祖师观星河生灭而悟太虚之道。门庭常年笼罩轻岚，殿阁似有若无，弟子多寡言少欲，唯以推演天道虚实为乐。",特色:"护山大阵与星轨相合，山门每逢月晦便隐入虚空。",功法:"太虚星辰诀、周天阵道、缩地幻术",门风:"清心寡欲，不染尘俗烟火，遇事多作壁上观而少动嗔念。",特产:["星砂盘","太虚玉佩","空冥石"],关系:"与天机阁时常论道印证，对红尘纷争向来淡泊处之。"},
"蜀山剑派":{简介:"盘踞西陲万仞险峰，昔年剑祖以三尺青锋劈山立誓，遂成一代剑修圣地。山中终年霜风凛冽，崖壁剑痕纵横，门人一生唯求剑心通明，不问长生而问剑意。",特色:"剑冢蕴养万柄名剑，弟子须以剑意引剑认主方得出师。",功法:"御剑飞行、孤峰剑意、斩妖除魔剑诀",门风:"刚直不阿，嫉恶如仇，重诺轻生而少繁文缛节。",特产:["剑胆石","蜀山寒铁","养剑葫芦"],关系:"与青云宗共抗魔道，曾于千年前重创幽冥殿精锐。"},
"烈阳宗":{简介:"扎根赤炎荒原火山之巅，乃上古逐日修士遗脉所建。宗门建筑皆以赤铜黑岩铸就，终日烈焰腾空，门人浴火锻骨，行事如烈日当空，毫无半分阴翳。",特色:"引地脉真火淬炼肉身，功成者周身如大日煌煌。",功法:"大日真诀、火系法术、刚猛体修炼器",门风:"性如烈火，直来直往，最恨背后算计与鬼祟之行。",特产:["赤阳砂","焚天酒","阳炎玉"],关系:"天生克制幽冥殿阴邪功法，两派数百年来冲突不断。"},
"丹霞谷":{简介:"位于岭南丹霞赤壁之间，地脉温润而多奇矿，千年前由一位丹道大宗师辟谷而建。谷内终日紫烟袅袅，药香十里，天下修士求一灵丹而不得，多来此问津。",特色:"坐拥九座上古地火丹炉，可炼制破境延寿之奇丹。",功法:"丹道火候、控火术、以丹入道之术",门风:"重实务而轻空谈，弟子痴迷炉鼎火候，待客颇讲礼数。",特产:["紫霞破境丹","温火玉鼎","朱砂灵墨"],关系:"广结善缘以换奇珍药材，各派皆敬其三分而不愿交恶。"},
"无极道宗":{简介:"隐于中州终南古林，承太古道统，立宗之初便不设繁杂宗规。山门仅一古朴石坊，内里却别有洞天，门人顺应四时枯荣而修，讲究以柔克刚、返璞归真。",特色:"功法讲究阴阳相济，可化天下至刚之力于无形。",功法:"无极心法、阴阳掌印、道家清静吐纳",门风:"随性自然，不拘一格，既不主动争锋亦不轻易退让。",特产:["太极玄玉","老君茶饼","无极拂尘"],关系:"超然于正道诸派之上，唯与青云宗维持君子之交。"},
"幽冥殿":{简介:"潜藏北冥极夜冰渊之下，传闻乃上古幽魂聚怨所成，历代殿主皆以面具示人。殿宇终年不见天日，唯有幽蓝鬼火摇曳，门人行走世间如影随形，令人难测深浅。",特色:"精擅驱役阴魂与神识潜行，能于无声处夺人心魄。",功法:"幽冥鬼道、神魂秘术、隐匿傀儡术",门风:"阴鸷寡情，重利轻义，凡事必留三分后手以自保。",特产:["引魂灯","玄阴冰魄","幽冥面具"],关系:"视烈阳宗为毕生大敌，暗中亦常在天机阁购置秘辛。"},
"血煞宗":{简介:"盘踞西漠黑风戈壁，由乱世枭雄聚拢桀骜之徒所创。宗门不设礼教，唯以实力定尊卑，赤岩古堡终年煞气凝云，门人皆自绝境厮杀而出，性情孤绝狠戾。",特色:"弟子须经试炼塔百战余生，方能凝成护体煞气。",功法:"煞气炼体、狂暴重器、以战养战秘法",门风:"崇尚弱肉强食，桀骜难驯，对强者俯首而对弱者无情。",特产:["煞气玄晶","黑风令","镇魂铁简"],关系:"与万花谷水火不容，亦常与正道巡山弟子爆发冲突。"},
"合欢宗":{简介:"筑于江南烟雨十里桃林深处，昔年祖师历尽情劫大彻大悟，遂立此宗以证红尘之道。亭台水榭间终年花瓣纷飞，门人皆具绝世风姿，于谈笑顾盼间洞察人心幽微。",特色:"以情丝牵引灵力，双修共鸣可令双方修为倍增。",功法:"红尘双修法、魅惑心术、琴音摄魂术",门风:"风流而不下流，重情亦重利，行事恣意却自有底线。",特产:["合欢醉","千面纱","相思红豆佩"],关系:"与正魔两道皆有往来，江湖客多敬而远之却难拒其邀。"},
"蓬莱仙岛":{简介:"漂泊于东海极远之境，随潮汐雾霭隐现，乃海外散仙聚居之所。岛上奇花异果遍地，白鹤翔集，门人罕涉中原红尘，只求于沧海桑田间觅得一缕长生真意。",特色:"仙岛随海流迁徙无定，非有缘或持仙令者不可登临。",功法:"沧海长生诀、仙丹妙法、御水踏浪术",门风:"散漫逍遥，不争名利，待客极具古风而少染世俗机心。",特产:["碧海仙桃","千年珊瑚枝","蓬莱玉露"],关系:"隔海远观中原风云，偶与碧波水府互通海外奇珍。"},
"天机阁":{简介:"隐于群山云雾交界之高阁，传说创派祖师乃上古卜算大能，以龟甲星图立阁。阁中藏尽天下秘辛与古卷，门人从不轻言站队，唯以天机筹码与世人作价交易。",特色:"一阁知天下事，唯以等价秘宝或气运换取天机一语。",功法:"周易卜算、天机推演、因果遮蔽术",门风:"守口如瓶，唯认筹码不认人，喜怒不形于色。",特产:["天机罗盘","无字密信","龟甲卜签"],关系:"正魔两道皆为其主顾，唯太虚门常与之论道相契。"},
"寒月宫":{简介:"建于极北万载雪峰之巅，昔年太阴女仙感月华清冷而立宫。宫阙皆由玄冰雕琢，月夜下晶莹如琉璃，门人皆修冰心玉骨之法，气质清冽孤高，宛若九天寒月。",特色:"引九天太阴月华淬炼冰心，可冰封万里江山与神识。",功法:"太阴月华诀、玄冰剑气、清心绝念术",门风:"清冷自持，严禁俗世情爱纠葛，对轻薄之徒绝不姑息。",特产:["广寒冰莲","月华琉璃盏","素雪丝袍"],关系:"向来独善其身，唯因门风相悖而最厌合欢宗做派。"},
"御兽山庄":{简介:"坐落西南十万大山深处，乃上古驯兽部族演道而成。山庄依山傍林，罕见华美殿宇，反见奇禽异兽栖息檐下，门人与灵兽自幼结契相伴，视之为生死手足。",特色:"灵契秘法可与异兽心意相通，战时人兽合璧威力倍增。",功法:"御兽灵契、万兽阵法、山林强体术",门风:"豪爽直率，重义轻利，宁负己身而不负契约灵兽。",特产:["驯兽笛","百兽灵粮","异兽精魄"],关系:"鲜少过问江湖纷争，唯与丹霞谷常年互市灵药异宝。"},
"碧波水府":{简介:"潜于南海万丈珊瑚礁底，由上古水神侍从辟水而建。府邸以避水明珠照彻，游鱼穿梭于水晶廊庑间，门人统御四海八方水脉，堪称水中极富极贵之所在。",特色:"居于海底水晶宫阙，可引动江海潮汐与避水结界。",功法:"碧波控水诀、避水遁法、水系法宝术",门风:"温润随和却精于盘算，待客豪阔，唯护短极甚。",特产:["避水珠","鲛人绡","南海夜明珠"],关系:"与蓬莱仙岛素有往来，亦常为各派护送水上珍奇。"}
};
/* ── v42：宗门对头表（SECT_FOES）──
从各宗「江湖关系」逐条提炼的明确对头，只收档案里点名道姓的恩怨，
不凭阵营泛化（正魔互斥另有 SECT_CAMP / campsOpposed 管，不在此表重复）：
- mutual（双向敌对，赠礼两个方向都算对头）：烈阳宗↔幽冥殿（烈阳「冲突
  不断」×幽冥「毕生大敌」）、万花谷↔血煞宗（万花「独厌」×血煞「水火不
  容」）、青云宗↔幽冥殿/血煞宗（青云「对魔道二宗寸步不让」）、蜀山剑派
  ↔幽冥殿/血煞宗（蜀山「共抗魔道、曾重创幽冥殿精锐」，血煞「常与正道
  巡山弟子爆发冲突」）。
- oneway（单向厌恶，[厌者, 被厌者]，赠礼只在厌者收被厌者之物时算）：
  寒月宫→合欢宗（「最厌合欢宗做派」；合欢宗档案对寒月宫无一字厌语，
  故不作双向）。 */
const SECT_FOES = {
mutual: [["烈阳宗","幽冥殿"],["万花谷","血煞宗"],["青云宗","幽冥殿"],["青云宗","血煞宗"],["蜀山剑派","幽冥殿"],["蜀山剑派","血煞宗"]],
oneway: [["寒月宫","合欢宗"]]
};
/* a 是否厌 b：返回 "mutual"（双向对头）/ "oneway"（a 单向厌 b）/ "" */
function sectDislike(a, b){
  if(!a || !b || a === b) return "";
  if(SECT_FOES.mutual.some(p => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a))) return "mutual";
  if(SECT_FOES.oneway.some(p => p[0] === a && p[1] === b)) return "oneway";
  return "";
}
/* 物品所属宗门：实例 tags 优先，其次回查内置目录（实例标签被申报覆盖时兜底） */
function sectOfTags(tags){ return (tags || []).find(t => SECTS.includes(t)) || ""; }
function itemSectOf(item){
  if(!item) return "";
  const own = sectOfTags(item.tags);
  if(own) return own;
  const cat = ITEM_CATALOG[item.name];
  return cat ? sectOfTags(cat.tags) : "";
}
/* 本宗档案摘要（快照注入用）：简介首句（要点）+ 门风 + 功法倾向，≤180 字 */
function sectLoreDigest(sect){
  const L = SECT_LORE[sect];
  if(!L) return "";
  const head = (L.简介.split("。")[0] || L.简介) + "。";
  return `本宗「${sect}」：${head}门风——${L.门风}所修以${L.功法}为主。`;
}
/* NPC 宗门分配（建卡未申报/申报不合规、老档补分配共用）：十五宗皆可；
   与玩家同宗权重略高（同门相遇合理：约三成落回玩家本宗），其余均分 */
function pickNpcSect(playerSect){
  if(playerSect && SECTS.includes(playerSect) && Math.random() < 0.3) return playerSect;
  return SECTS[Math.floor(Math.random() * SECTS.length)];
}

/* ── 物品分类体系（清单第九节） ──
大类固定小表 + 风格标签池：任何物品入池时贴 1 个大类 + 1~3 个标签，
靠组合覆盖无限物品，永不逐件写规则。 */
const ITEM_CATS = ["丹药","食物","酒食","饰品","法器","书籍","花草","材料","杂物"];
const ITEM_TAGS = ["雅致","实用","贵重","清甜","醇香","清雅","锋锐","温润","神秘","辛烈","精巧","古朴"];
const ITEM_GRADES = ["粗品","良品","珍品","绝品","待鉴定"];
/* 品阶 → 赠送基础分（好感模块用） */
const GRADE_BASE = {"粗品":5,"良品":10,"珍品":20,"绝品":35,"待鉴定":8};
/* 品阶 → 参考价（灵石） */
const GRADE_PRICE = {"粗品":20,"良品":80,"珍品":300,"绝品":1200,"待鉴定":50};

/* ── 内置物品目录（分类第一层：查表） ──
name → {cat, tags, grade, desc}。desc 为设定向简介，可被档案卡沿用。 */
const ITEM_CATALOG = {
"聚灵丹":{cat:"丹药",tags:["实用"],grade:"良品",desc:"引灵气入体的常用丹药，修炼时含服一枚，事半功倍。"},
"回春丹":{cat:"丹药",tags:["实用","温润"],grade:"良品",desc:"疗伤丹药，入口温润，能愈合大多数皮肉与经脉之伤。"},
"凝神丹":{cat:"丹药",tags:["清雅","实用"],grade:"珍品",desc:"凝神静气，突破前夜服下，可压住三分杂念。"},
"筑基丹":{cat:"丹药",tags:["贵重","实用"],grade:"珍品",desc:"炼气圆满冲击筑基的关口丹药，有价无市。"},
"解毒丹":{cat:"丹药",tags:["实用"],grade:"良品",desc:"解百毒的稳妥丹药，秘境行走必备。"},
"驻颜丹":{cat:"丹药",tags:["贵重","温润"],grade:"绝品",desc:"容颜永驻。多少修士求而不得，赠人最显心意。"},
"桂花糕":{cat:"食物",tags:["清甜","精巧"],grade:"粗品",desc:"坊市老字号的桂花糕，甜而不腻，带着秋天的味道。"},
"灵米饼":{cat:"食物",tags:["实用","清甜"],grade:"粗品",desc:"以灵米压制的干粮，顶饿，味道也意外地好。"},
"青梅酒":{cat:"酒食",tags:["醇香","清雅"],grade:"良品",desc:"青梅浸的酒，酸甜开胃，后劲绵长。"},
"桃花酿":{cat:"酒食",tags:["醇香","清雅","雅致"],grade:"珍品",desc:"万花谷的桃花酿，入口是整个春天。"},
"碧玉簪":{cat:"饰品",tags:["雅致","温润","精巧"],grade:"珍品",desc:"通体碧玉的发簪，簪尾雕着一朵半开的莲。"},
"银铃铛":{cat:"饰品",tags:["精巧","清雅"],grade:"良品",desc:"走动时轻响的银铃，声如碎玉。"},
"流苏玉佩":{cat:"饰品",tags:["雅致","贵重"],grade:"珍品",desc:"羊脂玉佩配月白流苏，君子如玉，温润而泽。"},
"珍珠耳坠":{cat:"饰品",tags:["雅致","精巧"],grade:"良品",desc:"东海珍珠磨的耳坠，光晕柔和。"},
"青锋剑":{cat:"法器",tags:["锋锐","实用"],grade:"良品",desc:"制式青锋剑，剑身如一泓秋水，胜在顺手。"},
"玄铁盾":{cat:"法器",tags:["实用","古朴"],grade:"良品",desc:"玄铁铸的小盾，不好看，但真能保命。"},
"储物袋":{cat:"法器",tags:["实用"],grade:"珍品",desc:"内有乾坤的储物袋，修士人手一只的体面。"},
"飞云梭":{cat:"法器",tags:["锋锐","神秘"],grade:"珍品",desc:"御空法器飞云梭，日行千里，遁光如电。"},
"玄天印":{cat:"法器",tags:["贵重","神秘","古朴"],grade:"待鉴定",desc:"来历不明的古印，印底小篆无人能识全。"},
"基础吐纳诀":{cat:"书籍",tags:["实用","古朴"],grade:"粗品",desc:"入门吐纳法诀，字字朴实，是无数修士的起点。"},
"九州风物志":{cat:"书籍",tags:["雅致"],grade:"良品",desc:"记载九州山川风物的游记，读之如亲临。"},
"丹经入门":{cat:"书籍",tags:["实用"],grade:"良品",desc:"丹道入门手札，火候歌诀写得极明白。"},
"凝露草":{cat:"花草",tags:["清雅","实用"],grade:"良品",desc:"叶尖凝着灵露的灵草，是炼制回春丹的主材。"},
"雪莲":{cat:"花草",tags:["清雅","贵重"],grade:"珍品",desc:"极北雪原的雪莲，百年才开一瓣。"},
"朱果":{cat:"花草",tags:["清甜","贵重"],grade:"珍品",desc:"赤红如珠的灵果，服之增进修为。"},
"月光花":{cat:"花草",tags:["清雅","神秘"],grade:"良品",desc:"只在月圆之夜开放的花，花瓣自带微光。"},
"玄铁":{cat:"材料",tags:["实用"],grade:"粗品",desc:"炼器常用的玄铁，沉手，成色不错。"},
"符纸":{cat:"材料",tags:["实用"],grade:"粗品",desc:"黄麻符纸一沓，画符练手正好。"},
"空白玉简":{cat:"材料",tags:["实用","精巧"],grade:"良品",desc:"尚未刻录的玉简，可存功法与讯息。"},
"抽奖券":{cat:"杂物",tags:["实用"],grade:"良品",desc:"系统000 的抽奖券，凭券可在仙府抽奖一次。"},
"秘境改造券":{cat:"杂物",tags:["神秘","实用"],grade:"珍品",desc:"进入秘境前使用，可指定秘境的改造规则，奖励提升。"},
"跳过任务券":{cat:"杂物",tags:["实用"],grade:"良品",desc:"跳过一条日常/周常任务，不计失败。"},
"拒绝免罚券":{cat:"杂物",tags:["实用"],grade:"良品",desc:"拒绝一次任务推送，免除一切惩罚。"},
"双倍欢愉券":{cat:"杂物",tags:["实用"],grade:"珍品",desc:"使用后一日内，欢愉值收益翻倍。"},
"道具试用券":{cat:"杂物",tags:["实用"],grade:"良品",desc:"使用后随机领一件商城器具到背包，归你所有。"},
"共感符":{cat:"材料",tags:["神秘"],grade:"珍品",desc:"贴身收好的一道符箓，效果记在系统账上。"},
/* ── v42：十五宗特产（每宗 3 样，与 SECT_LORE.特产 一一对应）──
手工定表（分类第一层查表，不走 AI 申报）：tags 必带所属宗门名一枚，
供好感模块的宗门关联识别（本宗加成 / 对头减分，见 engine.giftAffection）。
流通口径：并入本通用目录后，奇遇随机拾取、秘境掉落池（花草/材料/丹药
三类）、AI 结算物品行都经 classifyItem 查表自然流通；商城是独立的
SHOP_ITEMS 系统货清单，特产不上商城货架（口径详见 BUILD_NOTES v42）。 */
"青云茶":{cat:"酒食",tags:["清雅","青云宗"],grade:"良品",desc:"青云宗云巅茶园的出品，清气盈盏，是正道待客的体面。"},
"扶摇符":{cat:"材料",tags:["实用","青云宗"],grade:"珍品",desc:"青云宗的御风符箓，贴身携着，登高临虚如履平地。"},
"天青玉简":{cat:"书籍",tags:["雅致","青云宗"],grade:"珍品",desc:"天青玉刻的简册，青云宗记录门规与清议决议之物。"},
"九转回春露":{cat:"丹药",tags:["温润","万花谷"],grade:"绝品",desc:"万花谷的疗伤圣品，九转凝露，垂危之人也能吊回一口气。"},
"千芳香囊":{cat:"饰品",tags:["清雅","万花谷"],grade:"良品",desc:"千种花瓣缝制的香囊，佩在身上，百步之内都是花香。"},
"玉髓花蜜":{cat:"食物",tags:["清甜","万花谷"],grade:"珍品",desc:"玉髓花蕊凝的蜜，入口清甜，带着安神的暖意。"},
"星砂盘":{cat:"法器",tags:["神秘","太虚门"],grade:"珍品",desc:"太虚门的推演法器，盘中星砂随星轨自行流转。"},
"太虚玉佩":{cat:"饰品",tags:["雅致","太虚门"],grade:"珍品",desc:"太虚门弟子人手一枚的玉佩，温润无纹，似有若无。"},
"空冥石":{cat:"材料",tags:["神秘","太虚门"],grade:"良品",desc:"产于太虚门浮空仙山的奇石，入手轻若无物，内蕴虚空。"},
"剑胆石":{cat:"材料",tags:["锋锐","蜀山剑派"],grade:"良品",desc:"蜀山剑冢旁的顽石，常年浸在剑气里，握着能壮剑心。"},
"蜀山寒铁":{cat:"材料",tags:["锋锐","蜀山剑派"],grade:"珍品",desc:"西陲霜峰深处的寒铁，铸剑的上等胚料，触手生寒。"},
"养剑葫芦":{cat:"法器",tags:["古朴","蜀山剑派"],grade:"珍品",desc:"蜀山剑修养剑的葫芦，剑入其中，日夜受灵气与酒气滋养。"},
"赤阳砂":{cat:"材料",tags:["辛烈","烈阳宗"],grade:"良品",desc:"赤炎荒原火山口的砂，终年温热，是淬体的好料。"},
"焚天酒":{cat:"酒食",tags:["辛烈","烈阳宗"],grade:"珍品",desc:"烈阳宗的火酒，入口如吞炭火，后劲如大日升空。"},
"阳炎玉":{cat:"饰品",tags:["贵重","烈阳宗"],grade:"珍品",desc:"地脉真火里养出的玉，佩着如揣一轮小太阳。"},
"紫霞破境丹":{cat:"丹药",tags:["贵重","丹霞谷"],grade:"绝品",desc:"丹霞谷九座地火丹炉的招牌，破境关口服下，胜算陡增。"},
"温火玉鼎":{cat:"法器",tags:["温润","丹霞谷"],grade:"珍品",desc:"温火玉雕的小鼎，火候自稳，新手炼丹也不易炸炉。"},
"朱砂灵墨":{cat:"材料",tags:["精巧","丹霞谷"],grade:"良品",desc:"丹霞谷以奇矿朱砂研的灵墨，画符批丹方都用得着。"},
"太极玄玉":{cat:"饰品",tags:["雅致","无极道宗"],grade:"珍品",desc:"黑白双鱼纹的玄玉，出自无极道宗，佩之心静气和。"},
"老君茶饼":{cat:"酒食",tags:["古朴","无极道宗"],grade:"良品",desc:"无极道宗的老茶饼，年头越久越醇，讲究一个顺其自然。"},
"无极拂尘":{cat:"法器",tags:["清雅","无极道宗"],grade:"珍品",desc:"无极道宗的拂尘，尘尾如云，挥动间能化至刚之力。"},
"引魂灯":{cat:"法器",tags:["神秘","幽冥殿"],grade:"珍品",desc:"幽冥殿的引魂灯，幽蓝火苗专照不见天日的路。"},
"玄阴冰魄":{cat:"材料",tags:["神秘","幽冥殿"],grade:"绝品",desc:"北冥极夜冰渊的冰魄，阴寒入骨，是神魂秘术的引子。"},
"幽冥面具":{cat:"饰品",tags:["神秘","幽冥殿"],grade:"珍品",desc:"幽冥殿门人示人的面具，无脸无相，看久了心里发寒。"},
"煞气玄晶":{cat:"材料",tags:["辛烈","血煞宗"],grade:"珍品",desc:"煞气凝成的玄晶，出自血煞宗试炼塔，握着便觉杀意涌动。"},
"黑风令":{cat:"杂物",tags:["古朴","血煞宗"],grade:"良品",desc:"血煞宗的通行令牌，黑风戈壁里见令如见人。"},
"镇魂铁简":{cat:"书籍",tags:["古朴","血煞宗"],grade:"珍品",desc:"铁铸的简册，记着血煞宗以战养战的秘法残篇。"},
"合欢醉":{cat:"酒食",tags:["醇香","合欢宗"],grade:"珍品",desc:"合欢宗的花酒，入口绵软，后劲却勾人，饮者多笑。"},
"千面纱":{cat:"饰品",tags:["精巧","合欢宗"],grade:"珍品",desc:"合欢宗的轻纱，覆面时容光流转，一人千面。"},
"相思红豆佩":{cat:"饰品",tags:["雅致","合欢宗"],grade:"良品",desc:"红豆串成的佩饰，合欢宗弟子互赠的信物。"},
"碧海仙桃":{cat:"食物",tags:["清甜","蓬莱仙岛"],grade:"绝品",desc:"蓬莱仙岛的仙桃，碧海潮气养出来的，服之延年。"},
"千年珊瑚枝":{cat:"材料",tags:["贵重","蓬莱仙岛"],grade:"珍品",desc:"东海千年的珊瑚枝，通体如血玉，是海外奇珍。"},
"蓬莱玉露":{cat:"酒食",tags:["清雅","蓬莱仙岛"],grade:"珍品",desc:"蓬莱仙岛的玉露，清冽回甘，带着海风的味道。"},
"天机罗盘":{cat:"法器",tags:["神秘","天机阁"],grade:"绝品",desc:"天机阁的卜算罗盘，指针从不指北，只指该去的方向。"},
"无字密信":{cat:"书籍",tags:["神秘","天机阁"],grade:"珍品",desc:"天机阁的密信，纸上无字，该看见的人自会看见。"},
"龟甲卜签":{cat:"杂物",tags:["古朴","天机阁"],grade:"良品",desc:"龟甲刻的卜签，天机阁门人随身之物，摇一摇便知吉凶。"},
"广寒冰莲":{cat:"花草",tags:["清雅","寒月宫"],grade:"绝品",desc:"极北雪峰的冰莲，承九天月华而开，清冷绝艳。"},
"月华琉璃盏":{cat:"饰品",tags:["雅致","寒月宫"],grade:"珍品",desc:"月华凝成的琉璃盏，盛水如盛月，寒月宫待客的珍器。"},
"素雪丝袍":{cat:"饰品",tags:["清雅","寒月宫"],grade:"珍品",desc:"寒月宫的丝袍，素白如雪，入手清凉，不染尘埃。"},
"驯兽笛":{cat:"法器",tags:["古朴","御兽山庄"],grade:"良品",desc:"御兽山庄的驯兽笛，笛声一起，林间异兽侧耳。"},
"百兽灵粮":{cat:"食物",tags:["实用","御兽山庄"],grade:"良品",desc:"喂灵兽的灵粮，人闻着都香，难怪兽肯亲近。"},
"异兽精魄":{cat:"材料",tags:["神秘","御兽山庄"],grade:"珍品",desc:"异兽陨落后凝的精魄，温润不散，是灵契的媒介。"},
"避水珠":{cat:"法器",tags:["贵重","碧波水府"],grade:"绝品",desc:"碧波水府的避水珠，含着入水，水自退开三尺。"},
"鲛人绡":{cat:"饰品",tags:["精巧","碧波水府"],grade:"珍品",desc:"鲛人织的绡纱，入水不湿，薄如月光。"},
"南海夜明珠":{cat:"饰品",tags:["贵重","碧波水府"],grade:"绝品",desc:"南海深处的夜明珠，大如鸽卵，夜里照彻一室。"}
};

/* ════════════════ 美术接线（assets/MANIFEST.md 对照表） ════════════════
纯显示层数据：物品图标按「名称专属 → 大类代表格 → 无图（界面回退文字块）」三级取图；
NPC 头像按性别 + 气质标签从头像池分配。格图路径相对 game/ 目录。 */
const ASSET_LOC = "../assets/locations/";
const ITEM_ICONS = {
"聚灵丹":"sheet_danyao-01","回春丹":"sheet_danyao-05","凝神丹":"sheet_danyao-03","筑基丹":"sheet_danyao-13",
"解毒丹":"sheet_danyao-11","驻颜丹":"sheet_danyao-04","情毒丹":"sheet_danyao-02","催淫丹":"sheet_danyao-02",
"逆灵丹":"sheet_danyao-02","媚药·口服":"sheet_danyao-12","媚药·气体":"sheet_faqi-03","媚药·接触型":"sheet_danyao-10",
"迷魂散":"sheet_danyao-11","敏感药剂":"sheet_danyao-14","强制好感提升":"sheet_danyao-03","体质临时强化":"sheet_danyao-03",
"敏感度调整":"sheet_danyao-14","发情香":"sheet_danyao-16","炉鼎体质赋予":"sheet_danyao-16",
"安眠香":"sheet_life-04","真言香":"sheet_life-04",
"桂花糕":"sheet_life-07","灵米饼":"sheet_life-07","青梅酒":"sheet_life-05","桃花酿":"sheet_life-08",
"碧玉簪":"sheet_life-01","银铃铛":"sheet_faqi-04","流苏玉佩":"sheet_life-03","珍珠耳坠":"sheet_cailiao-13",
"淫纹刻印":"sheet_faqi-02","伪造身份令牌":"sheet_faqi-02","媚体激发":"sheet_life-13","易容术强化":"sheet_life-13",
"青锋剑":"sheet_faqi-01","玄天印":"sheet_faqi-02","储物袋":"sheet_life-16","随机福袋":"sheet_life-16",
"基础吐纳诀":"sheet_life-09","九州风物志":"sheet_life-10","丹经入门":"sheet_life-09","暗示术":"sheet_life-09",
"认知篡改":"sheet_life-10","基础双修功法":"sheet_life-09","进阶双修功法":"sheet_life-10","采补术":"sheet_life-09",
"元阳/元阴采集术":"sheet_life-10","合欢宗秘传":"sheet_life-10","定身术":"sheet_life-09",
"凝露草":"sheet_danyao-15","雪莲":"sheet_danyao-09","月光花":"sheet_danyao-09","朱果":"sheet_cailiao-16",
"玄铁":"sheet_cailiao-02","符纸":"sheet_cailiao-07","空白玉简":"sheet_life-10","共感符":"sheet_cailiao-07",
"催眠符":"sheet_cailiao-07","隐身符":"sheet_cailiao-07","换身符":"sheet_cailiao-07","春梦符":"sheet_cailiao-07",
"抽奖券":"sheet_cailiao-07","秘境改造券":"sheet_cailiao-07","跳过任务券":"sheet_cailiao-07",
"拒绝免罚券":"sheet_cailiao-07","双倍欢愉券":"sheet_cailiao-07","道具试用券":"sheet_cailiao-07",
"兽化特征觉醒":"sheet_cailiao-03","束缚绳":"sheet_cailiao-15","串珠":"sheet_cailiao-13",
"跳蛋":"sheet_faqi-07","口塞·球形":"sheet_faqi-07","仿真阳具":"sheet_faqi-16","按摩棒":"sheet_faqi-16",
"吮吸器":"sheet_faqi-03","乳夹":"sheet_life-15","眼罩":"sheet_life-15","龟头环":"sheet_faqi-04",
"口塞·环形":"sheet_faqi-04","肛塞·基础":"sheet_cailiao-12","肛塞·尾巴":"sheet_cailiao-04","共感娃娃":"sheet_faqi-11",
"结界·外人勿扰":"sheet_faqi-05","阵法·春色满园":"sheet_faqi-05","情趣法衣":"sheet_life-11"
};
/* 大类代表图（名称未命中时的兜底图）：v18 起用圆圆自生 P2 九宫格裁片（assets/ui/cat_*.png），
   v28 起改指边缘去污染版 cat_*_a.png（原图留盘），
   分不清类别时返回空串，界面层再退到 emoji 兜底（ui 的 ITEM_ICON） */
const CAT_ICONS = {"丹药":"cat_danyao_a","食物":"cat_food_a","酒食":"cat_wine_a","饰品":"cat_jewel_a",
"法器":"cat_weapon_a","书籍":"cat_book_a","花草":"cat_herb_a","材料":"cat_material_a","杂物":"cat_misc_a"};
function itemIconPath(name, cat){
  const named = ITEM_ICONS[name];
  if(named) return "../assets/icons/cells/" + named + ".webp";
  const cc = CAT_ICONS[cat];
  return cc ? "../assets/ui/" + cc + ".png" : "";
}

/* ── NPC 头像池（MANIFEST 逐格标签；sex 为空 = 不限性别） ── */
const PORTRAIT_POOL = [
{file:"pool_m1-1", sex:"男", tags:["清冷","剑修","疏离"]},
{file:"pool_m1-2", sex:"男", tags:["温润","书生","儒雅"]},
{file:"pool_m1-3", sex:"男", tags:["冷峻","威严","锐利"]},
{file:"pool_m1-4", sex:"男", tags:["灵动","稚气","明朗","少年"]},
{file:"pool_m2-1", sex:"男", tags:["妖异","邪魅","美男"]},
{file:"pool_m2-2", sex:"男", tags:["粗犷","体修","豪爽"]},
{file:"pool_m2-3", sex:"男", tags:["仙风道骨","老年","长者"]},
{file:"pool_m2-4", sex:"男", tags:["商贾","富态","精明"]},
{file:"pool_f1-1", sex:"女", tags:["清冷","仙子","出尘"]},
{file:"pool_f1-2", sex:"女", tags:["明艳","明媚","活泼","少女"]},
{file:"pool_f1-3", sex:"女", tags:["端庄","温婉","沉稳"]},
{file:"pool_f1-4", sex:"女", tags:["英气","女修","飒爽"]},
{file:"pool_f2-1", sex:"女", tags:["妩媚","风情"]},
{file:"pool_f2-2", sex:"女", tags:["稚气","天真","少女"]},
{file:"pool_f2-3", sex:"女", tags:["冷艳","魔修","凌厉"]},
{file:"pool_f2-4", sex:"女", tags:["老年","慈祥","威严"]},
{file:"pool_x-1", sex:"", tags:["少年","清秀","疏朗"]},
{file:"pool_x-2", sex:"男", tags:["慈和","僧人","佛修"]},
{file:"pool_x-3", sex:"女", tags:["异域","异族"]},
{file:"pool_x-4", sex:"", tags:["神秘","面具"]}
];
function portraitPath(file){ return "../assets/portraits/cells/" + file + ".webp"; }
/* 身份文本 → 性别推断（推不出则不限） */
function inferNpcSex(identity){
  const id = identity || "";
  if(/师姐|师妹|仙子|姑娘|夫人|婆婆|女修/.test(id)) return "女";
  if(/师兄|师弟|和尚|僧人|公子/.test(id)) return "男";
  return "";
}
/* 身份关键词 → 想要的气质标签 */
const NPC_TAG_HINTS = [
{keys:["剑修","剑峰"], tags:["剑修","清冷"]},
{keys:["师尊","长老","掌门"], tags:["威严","仙风道骨","端庄"]},
{keys:["丹师","医修"], tags:["温润","书生"]},
{keys:["掌柜","商贾"], tags:["商贾","精明"]},
{keys:["僧","佛修"], tags:["僧人","慈和"]},
{keys:["魔修","魔"], tags:["魔修","冷艳","妖异"]},
{keys:["妖"], tags:["妖异","妩媚"]},
{keys:["师姐"], tags:["清冷","出尘","飒爽"]},
{keys:["师妹","谷中弟子"], tags:["活泼","明媚","天真"]},
{keys:["师兄"], tags:["温润","儒雅"]},
{keys:["师弟"], tags:["明朗","灵动"]},
{keys:["游方","散修"], tags:["疏朗","神秘"]}
];
/* 给 NPC 分配头像：性别硬过滤（池中性別为空者不限）→ 气质标签重合计分 → 已用图重罚；
   同分时用姓名哈希做稳定打散，同一 NPC 每次结果一致。used 为已占用路径的 Set，可空。 */
function assignPortrait(npc, used){
  const sex = inferNpcSex(npc.identity);
  const want = [];
  for(const h of NPC_TAG_HINTS) if(h.keys.some(k => (npc.identity || "").includes(k))) want.push(...h.tags);
  let seed = 0; const nm = npc.name || "";
  for(let i = 0; i < nm.length; i++) seed = (seed * 31 + nm.charCodeAt(i)) >>> 0;
  let best = null, bestScore = -Infinity;
  PORTRAIT_POOL.forEach((p, i) => {
    if(sex && p.sex && p.sex !== sex) return;
    let s = p.tags.filter(t => want.includes(t)).length * 3 + (sex && p.sex === sex ? 1 : 0);
    if(used && used.has(portraitPath(p.file))) s -= 100;
    s += ((seed + i * 7) % 5) / 10;
    if(s > bestScore){ bestScore = s; best = p; }
  });
  return best ? portraitPath(best.file) : "";
}

/* 主角肖像（v14）：与 NPC 共用同一头像池——按性别过滤（池中性别为空者不限），
   首次按姓名哈希定一张（同名稳定），「换一张」沿池顺序轮换下一张。 */
function portraitPoolFor(sex){ return PORTRAIT_POOL.filter(p => !sex || !p.sex || p.sex === sex); }
function nextPortrait(currentPath, sex, name){
  const pool = portraitPoolFor(sex);
  if(!pool.length) return currentPath || "";
  const cur = pool.findIndex(p => portraitPath(p.file) === currentPath);
  if(cur >= 0) return portraitPath(pool[(cur + 1) % pool.length].file);
  let seed = 0; const nm = name || "";
  for(let i = 0; i < nm.length; i++) seed = (seed * 31 + nm.charCodeAt(i)) >>> 0;
  return portraitPath(pool[seed % pool.length].file);
}

/* ── 分类第三层：关键词词典（AI 未申报/申报不合规时，代码按名认类） ──
顺序敏感：先饰品后材料，避免「玉佩」被「玉」误判。 */
const KEYWORD_CAT = [
{cat:"饰品", keys:["簪","钗","玉佩","耳坠","耳环","铃铛","手镯","项链","戒指","发冠","步摇","坠"]},
{cat:"丹药", keys:["丹","丸","散","膏","药"]},
{cat:"酒食", keys:["酒","酿","茶"]},
{cat:"食物", keys:["糕","饼","果脯","糖","蜜饯","点心","馒头","粥"]},
{cat:"法器", keys:["剑","盾","梭","印","鼎","钟","镜","幡","珠","塔","伞","扇","弓","枪"]},
{cat:"书籍", keys:["书","诀","经","卷","图谱","手札","秘籍","志"]},
{cat:"花草", keys:["草","莲","花","芝","参","藤","叶"]},
{cat:"材料", keys:["铁","玉简","符纸","矿石","晶","砂","木料"]}
];
const KEYWORD_TAG = [
{tag:"雅致", keys:["玉","莲","花","月","云","雪"]},
{tag:"贵重", keys:["玄天","九天","万年","极品","天"]},
{tag:"锋锐", keys:["剑","锋","刃"]},
{tag:"清甜", keys:["桂花","蜜","糖","桃"]},
{tag:"醇香", keys:["酒","酿"]},
{tag:"神秘", keys:["玄","冥","幽","古"]}
];

/* ── NPC 生成素材（代码抽取建卡，AI 只负责演；清单第二节·NPC 生成 一期基础） ── */
const NPC_SURNAMES = ["沈","陆","顾","苏","萧","楚","江","白","叶","秦","洛","温"];
const NPC_GIVEN = ["清寒","九章","明棠","疏桐","既白","南乔","听澜","砚秋","扶光","青崖","晚照","玄度"];
const NPC_IDENTITIES = ["师尊","师姐","师兄","同门师妹","同门师弟","坊市掌柜","游方修士","丹师","剑修","谷中弟子"];
/* 喜好推导池：面具/内核 → 偏好类别与标签（好感模块用，一部分建卡即定，一部分待剧情发现） */
const NPC_PREF_POOL = {
likeCat:["饰品","书籍","酒食","花草","丹药","法器","食物"],
likeTag:["雅致","清雅","醇香","温润","精巧","古朴"],
dislikeCat:["法器","食物","材料","酒食"],
tabooCat:["酒食","法器"]
};

/* ── 主线骨架（只有流程锚点，没有剧情文本；清单定版1） ── */
const MAIN_QUEST_STEPS = [
{id:"bind", title:"绑定系统000", desc:"与系统000完成绑定，听它把规矩讲完。"},
{id:"enter", title:"入门 · 测灵根", desc:"前往山门，通过入门测试，测出你的灵根。"},
{id:"master", title:"拜师 / 立峰", desc:"弟子路线完成拜师礼；师尊路线办一场收徒大典，正式立峰。"},
{id:"daily", title:"日常修行", desc:"修炼、历练、结交同道——仙途自此徐徐展开。（一期自由游玩区）"}
];

/* ── 节日（时间联动用，一期仅登记名称与日期，供场景修正与提示） ── */
const FESTIVALS = [
{name:"上元灯会", month:1, day:15},
{name:"花朝节", month:2, day:12},
{name:"中秋月会", month:8, day:15},
{name:"冬至围炉", month:11, day:1}
];

/* ── 默认世界书（酒馆规格条目；玩家可增删改，可导入 ST JSON 覆盖/追加） ── */
function defaultWorldBook(){
return [
{uid:"wb-world", comment:"世界观总纲", key:"", content:LB+"世界观"+RB+"此界名为九州，灵气充盈，修士以灵根纳灵修行。境界分九重：炼气、筑基、金丹、元婴、化神、炼虚、合体、大乘、渡劫，每境分初、中、后三阶。宗门林立，正魔并存；秘境藏机缘亦藏凶险。灵石为通用货币，坊市通商贾之事。",
constant:true, disable:false, position:0, depth:4, insertion_order:10, probability:100, useProbability:false, use_regex:false, role:0},
{uid:"wb-sys000", comment:"系统000", key:"", content:LB+"系统000"+RB+"主控绑定的系统，自称「系统000」，有自主意识，语气不正经、自来熟、爱吐槽，但办事靠谱。它负责推送任务、点评主控的言行、在关键时刻给出提示。它说话时以系统口吻插入叙事（如在段首以"+LB+"000：…"+RB+"的形式出现），不要抢主角的戏。",
constant:true, disable:false, position:1, depth:4, insertion_order:10, probability:100, useProbability:false, use_regex:false, role:0},
{uid:"wb-qingyun", comment:"青云宗", key:"青云宗,山门,入门", content:LB+"青云宗"+RB+"正道魁首，立宗三千年，门规森严而护短。山门石阶九千级，山顶有晨钟暮鼓。宗内分剑、丹、符、器四峰，弟子入门需过测灵根一关。",
constant:false, disable:false, position:0, depth:4, insertion_order:20, probability:100, useProbability:false, use_regex:false, role:0},
{uid:"wb-fangshi", comment:"落霞坊市", key:"坊市,落霞,黑市", content:LB+"落霞坊市"+RB+"九州最大的散修坊市，五店林立：丹铺、器阁、符楼、灵植行与消息最灵通的听风茶馆。坊市里不问出身，只认灵石；入夜后西巷有黑市，卖些见不得光的东西。",
constant:false, disable:false, position:0, depth:4, insertion_order:20, probability:100, useProbability:false, use_regex:false, role:0},
{uid:"wb-xinmo", comment:"心魔", key:"心魔,突破,渡劫", content:LB+"心魔"+RB+"修士突破大境界时，心魔趁虚而入，幻象皆由执念而生。道心越稳，劫越轻。心魔劫中说的话半真半假，最擅长挑人最不敢想的事来说。",
constant:false, disable:false, position:1, depth:4, insertion_order:30, probability:40, useProbability:true, use_regex:false, role:0}
];
}

/* ── 结算协议（锁定条目：不可编辑、不可停用、不可移位；清单第八节） ── */
const SETTLEMENT_PROTOCOL =
LB+"输出协议 · 结算"+RB+"\n正文之后，先另起一段输出心声块（在场 NPC 此刻没有说出口的心里话，每人至多一句，没有合适的就不写）：\n"+LB+"心声"+RB+"\nNPC姓名：心声内容\n"+LB+"/心声"+RB+"\n再另起一段输出结算块，格式严格如下（没有发生的项不要写）：\n"+LB+"结算"+RB+"\n修为+30\n欢愉值+15\n灵石+50\n好感：NPC姓名+6\n好感：NPC姓名-10（重大）\n物品+物品名（大类·标签1·标签2，品阶）\n物品-物品名\n新NPC：姓名|身份|所属\n新地点：地点名|分类|一句话介绍（剧情中首次抵达一个有名有姓的新去处时申报一行，分类只能填山/水/城/秘境/荒原/林/谷之一；已在舆图上的地点不要重复申报）\n地点：地点名\n时间+1天\n状态+状态名（持续天数）\n任务完成：任务编号\n"+LB+"/结算"+RB+"\n再另起一段给出 2~4 个行动选项：\n"+LB+"选项"+RB+"\n选项一文本\n选项二文本\n"+LB+"/选项"+RB+"\n规则：好感日常变动幅度不超过±5；只有重大事件才可超过，且必须在该行末尾标注（重大），上限±20。修为单回合不超过200。主控名下有进行中的任务（见状态快照）时，若本回合剧情确实完成了某条任务，在结算块写「任务完成：任务编号」。心声与结算块都不要在正文中提及。";

/* ── 默认预设（酒馆式条目列表；marker 条目在组装时展开为对应槽位） ── */
function defaultPreset(){
return [
{id:"p-rules", name:"游戏总规则", role:"system", enabled:true, locked:false, type:"text",
content:"你是一款修仙文字游戏《极乐仙途》的叙事引擎。回合制推进：玩家给出行动，你续写剧情。每回合正文约800字，完整成段，禁止拆成聊天气泡，禁止替玩家（主控）做决定或说台词——主控的言行只能由玩家决定，你只写世界与 NPC 的反应。文风细腻有画面感，节奏张弛有度。系统000会在合适时机以"+LB+"000：…"+RB+"插话吐槽，不要每回合都出现。"},
{id:"p-wb-before", name:"〈世界书 · 前〉", role:"system", enabled:true, locked:false, type:"marker", marker:"worldInfoBefore", content:""},
{id:"p-char", name:"〈主控设定与状态〉", role:"system", enabled:true, locked:false, type:"marker", marker:"charState", content:""},
{id:"p-wb-after", name:"〈世界书 · 后〉", role:"system", enabled:true, locked:false, type:"marker", marker:"worldInfoAfter", content:""},
{id:"p-mem-core", name:"〈核心记忆〉", role:"system", enabled:true, locked:false, type:"marker", marker:"memoryCore", content:""},
{id:"p-mem-long", name:"〈长期记忆〉", role:"system", enabled:true, locked:false, type:"marker", marker:"memoryLong", content:""},
{id:"p-history", name:"〈近期剧情〉", role:"system", enabled:true, locked:false, type:"marker", marker:"history", content:""},
{id:"p-style", name:"输出要求（可编辑）", role:"user", enabled:true, locked:false, type:"text",
content:"请续写这一回合：承接上文，写 NPC 的言行与世界的反应，给主控留出行动空间。结尾按协议附结算块与选项。"},
/* 内置空白条目：内容由玩家自填（人设与文风都归玩家），代码只给位置与开关，不替玩家定调 */
{id:"p-sys000", name:"系统000 · 人设", role:"system", enabled:true, locked:false, type:"text", content:"（待填写）"},
{id:"p-style-guide", name:"文风 · 文笔走向", role:"system", enabled:true, locked:false, type:"text", content:"（待填写）"},
{id:"p-custom-1", name:"自定义条目 1", role:"system", enabled:true, locked:false, type:"text", content:"（待填写）"},
{id:"p-custom-2", name:"自定义条目 2", role:"system", enabled:true, locked:false, type:"text", content:"（待填写）"},
{id:"p-custom-3", name:"自定义条目 3", role:"system", enabled:true, locked:false, type:"text", content:"（待填写）"},
{id:"p-custom-4", name:"自定义条目 4", role:"system", enabled:true, locked:false, type:"text", content:"（待填写）"},
{id:"p-settle", name:"结算协议（锁定）", role:"system", enabled:true, locked:true, type:"text", content:SETTLEMENT_PROTOCOL}
];
}

/* ════════════════ 二期数据池（原设定各表，代码托管） ════════════════ */

/* ── 任务系统（原设定〖任务系统〗）：核心类型池（欢愉值区间）× 修饰池（倍率） ── */
const QUEST_TYPES = [
{name:"自慰·基础", joy:[20,35]},{name:"自慰·道具", joy:[25,40]},{name:"自慰·羞耻场景", joy:[35,55]},
{name:"自慰·在NPC面前", joy:[40,65]},{name:"自慰·被指挥", joy:[35,50]},{name:"露出·薄纱出门", joy:[30,50]},
{name:"露出·户外自慰", joy:[40,65]},{name:"露出·被看到", joy:[45,75]},{name:"露出·体内塞道具出门", joy:[40,70]},
{name:"露出·在NPC注视下", joy:[45,70]},{name:"被动触碰·被无意碰到", joy:[20,40]},{name:"被动触碰·被纠正姿势", joy:[25,45]},
{name:"被动触碰·被检查身体", joy:[30,50]},{name:"被摸至高潮·手", joy:[40,70]},{name:"被摸至高潮·口", joy:[45,75]},
{name:"被摸至高潮·尾巴/触手", joy:[50,85]},{name:"被摸至高潮·法器", joy:[50,90]},{name:"为他人用口", joy:[35,60]},
{name:"为他人用手", joy:[25,45]},{name:"为他人用腿/足/胸", joy:[30,50]},{name:"被插入·基础", joy:[50,95]},
{name:"被插入·条件限制", joy:[55,110]},{name:"被插入·连续", joy:[70,130]},{name:"被插入·姿势挑战", joy:[55,100]},
{name:"被插入·露天", joy:[60,110]},{name:"被插入·水中", joy:[55,105]},{name:"多人·同时", joy:[80,160]},
{name:"多人·轮换", joy:[75,150]},{name:"多人·围观", joy:[70,140]},{name:"道具·体内出门", joy:[40,75]},
{name:"道具·双穴同时", joy:[50,85]},{name:"道具·搭配束缚", joy:[55,90]},{name:"道具·公开掉落", joy:[60,105]},
{name:"媚药·被动承受", joy:[40,75]},{name:"媚药·找人解决", joy:[45,80]},{name:"媚药·公共场合", joy:[55,95]},
{name:"双修·被引导", joy:[45,80]},{name:"双修·主动引导", joy:[45,75]},{name:"双修·公共场合伪装", joy:[60,100]},
{name:"幻境·自定义", joy:[50,100]},{name:"幻境·随机", joy:[55,110]},{name:"幻境·有观众", joy:[65,120]},
{name:"妖/魔/鬼修·交合", joy:[40,85]},{name:"灵兽·发情期", joy:[35,70]},{name:"禁止高潮·被持续玩弄", joy:[50,85]},
{name:"高潮次数达标", joy:[50,100]},{name:"被唤醒·睡着时", joy:[60,110]},{name:"假装昏迷/酒醉", joy:[55,105]},
{name:"交换/赌约·身体为筹码", joy:[45,130]},{name:"以身为礼", joy:[40,75]},{name:"角色扮演·被胁迫", joy:[55,105]},
{name:"角色扮演·被师尊惩罚", joy:[55,100]},{name:"邪物附体", joy:[60,120]},{name:"供体/采集", joy:[50,100]}
];
const QUEST_MODIFIERS = [
{name:"不可出声", mult:1.2},{name:"不可高潮", mult:1.3},{name:"必须对视", mult:1.1},{name:"边做边说话", mult:1.2},
{name:"计时挑战", mult:1.3},{name:"道具叠加", mult:1.3},{name:"真气同步", mult:1.2},{name:"姿势限制", mult:1.2},
{name:"束缚执行", mult:1.3},{name:"灵力封印", mult:1.4},{name:"反向要求", mult:1.2},{name:"事后不清理", mult:1.1},
{name:"不用手", mult:1.2},{name:"限制被动", mult:1.2},{name:"室外限定", mult:1.3},{name:"隔墙有耳", mult:1.3},
{name:"高潮后不许休息", mult:1.3}
];
/* 主线触发点（原设定主线表；cond 由代码检查，达成即由系统000 发放奖励并记档） */
const MAIN_TRIGGERS = [
{id:"mt-master", title:"师门初聚", desc:"完成拜师 / 立峰后，与最亲近的人完成一次系统指定的深度互动。", joy:100, cond:"stage-daily"},
{id:"mt-break", title:"破境之喜", desc:"首次突破大境界后，系统000 发布庆祝任务。", joy:150, cond:"breakthrough"},
{id:"mt-realm", title:"秘境初探", desc:"首次完整探索一处秘境并活着出来。", joy:250, cond:"realm-done"},
{id:"mt-rep50", title:"声名鹊起", desc:"声望达到 50，解锁社交挑战。", joy:200, cond:"rep50"},
{id:"mt-rep80", title:"名动九州", desc:"声望达到 80，解锁高阶社交挑战。", joy:300, cond:"rep80"},
{id:"mt-aff100", title:"情深不渝", desc:"任意一位同道的好感达到 100。", joy:300, cond:"aff100"}
];

/* ── 商城（原设定〖商城系统〗商品清单：6 大类、价格灵石） ──
kind：item=进背包 / gongfa=购买即领悟（限购 1）/ service=购买即生效（属性或限时状态，写在 effect 里）
gameCat：入池大类（供好感模块与分类用）。 */
const SHOP_CATS = ["催眠/精神","药物/情毒","身体改造","道具/法器","功法/双修","环境/身份"];
const SHOP_ITEMS = [
{name:"催眠符", cat:"催眠/精神", price:200, kind:"item", gameCat:"材料", tags:["神秘"], grade:"珍品", desc:"一道符箓，效果记在系统账上，剧情中由系统000 判定生效。"},
{name:"暗示术", cat:"催眠/精神", price:300, kind:"item", gameCat:"书籍", tags:["神秘"], grade:"珍品", desc:"植入一条持续一日的暗示，具体内容在剧情中提出。"},
{name:"认知篡改", cat:"催眠/精神", price:500, kind:"item", gameCat:"书籍", tags:["神秘","贵重"], grade:"绝品", desc:"改写目标对你的一段记忆，一次性消耗。"},
{name:"强制好感提升", cat:"催眠/精神", price:400, kind:"item", gameCat:"材料", tags:["神秘"], grade:"绝品", desc:"对指定之人使用，好感 +20（每人限用一次，由系统000 记账）。"},
{name:"情毒丹", cat:"药物/情毒", price:150, kind:"item", gameCat:"丹药", tags:["辛烈"], grade:"良品", desc:"服下后一段时间内状态记入面板，到期自动消散。"},
{name:"媚药·口服", cat:"药物/情毒", price:100, kind:"item", gameCat:"丹药", tags:["辛烈"], grade:"良品", desc:"基础款，服后状态持续约一日（游戏内时间）。"},
{name:"媚药·气体", cat:"药物/情毒", price:180, kind:"item", gameCat:"丹药", tags:["辛烈"], grade:"良品", desc:"点燃后小范围内生效，剧情道具。"},
{name:"媚药·接触型", cat:"药物/情毒", price:120, kind:"item", gameCat:"丹药", tags:["辛烈"], grade:"良品", desc:"涂抹生效，剧情道具。"},
{name:"发情香", cat:"药物/情毒", price:200, kind:"item", gameCat:"材料", tags:["醇香","辛烈"], grade:"珍品", desc:"点燃后持续一阵，剧情道具。"},
{name:"迷魂散", cat:"药物/情毒", price:250, kind:"item", gameCat:"丹药", tags:["神秘"], grade:"珍品", desc:"使人昏睡，醒后不记事，剧情道具。"},
{name:"催淫丹", cat:"药物/情毒", price:300, kind:"item", gameCat:"丹药", tags:["辛烈","贵重"], grade:"珍品", desc:"强效，剧情道具。"},
{name:"敏感药剂", cat:"药物/情毒", price:180, kind:"item", gameCat:"丹药", tags:["实用"], grade:"良品", desc:"临时提升敏感，状态持续约一日。"},
{name:"安眠香", cat:"药物/情毒", price:150, kind:"item", gameCat:"材料", tags:["醇香"], grade:"良品", desc:"助眠香，点燃后周围人沉睡，剧情道具。"},
{name:"敏感度调整", cat:"身体改造", price:300, kind:"service", gameCat:"丹药", tags:["实用"], grade:"珍品", desc:"购买即生效：十维「敏感」永久 +10。", effect:{attr:"敏感", amt:10}},
{name:"体质临时强化", cat:"身体改造", price:200, kind:"service", gameCat:"丹药", tags:["实用"], grade:"良品", desc:"购买即生效：「承欢」临时 +20，持续 1 日。", effect:{status:"体质强化（承欢+20）", days:1}},
{name:"淫纹刻印", cat:"身体改造", price:500, kind:"service", gameCat:"饰品", tags:["神秘","雅致"], grade:"绝品", desc:"购买即生效：刻印入体，状态持续 2 日，可自行消除（在角色面板移除状态）。", effect:{status:"淫纹刻印", days:2}},
{name:"炉鼎体质赋予", cat:"身体改造", price:800, kind:"service", gameCat:"丹药", tags:["贵重"], grade:"绝品", desc:"购买即生效：临时体质，持续 2 日。", effect:{status:"炉鼎体质", days:2}},
{name:"兽化特征觉醒", cat:"身体改造", price:400, kind:"service", gameCat:"丹药", tags:["神秘"], grade:"珍品", desc:"购买即生效：临时觉醒妖族特征，持续 1 日。", effect:{status:"兽化特征", days:1}},
{name:"媚体激发", cat:"身体改造", price:600, kind:"service", gameCat:"丹药", tags:["贵重"], grade:"绝品", desc:"购买即生效：媚体效果持续 2 日。", effect:{status:"媚体激发", days:2}},
{name:"跳蛋", cat:"道具/法器", price:150, kind:"item", gameCat:"法器", tags:["精巧"], grade:"良品", desc:"器具类，可重复使用。"},
{name:"仿真阳具", cat:"道具/法器", price:200, kind:"item", gameCat:"法器", tags:["精巧"], grade:"良品", desc:"器具类，可重复使用。"},
{name:"串珠", cat:"道具/法器", price:180, kind:"item", gameCat:"法器", tags:["精巧"], grade:"良品", desc:"器具类，可重复使用。"},
{name:"按摩棒", cat:"道具/法器", price:220, kind:"item", gameCat:"法器", tags:["精巧"], grade:"良品", desc:"器具类，可重复使用。"},
{name:"吮吸器", cat:"道具/法器", price:250, kind:"item", gameCat:"法器", tags:["精巧"], grade:"珍品", desc:"器具类，可重复使用。"},
{name:"乳夹", cat:"道具/法器", price:150, kind:"item", gameCat:"法器", tags:["精巧"], grade:"良品", desc:"器具类，可重复使用。"},
{name:"龟头环", cat:"道具/法器", price:150, kind:"item", gameCat:"法器", tags:["精巧"], grade:"良品", desc:"器具类，可重复使用。"},
{name:"口塞·球形", cat:"道具/法器", price:120, kind:"item", gameCat:"法器", tags:["精巧"], grade:"良品", desc:"器具类，可重复使用。"},
{name:"口塞·环形", cat:"道具/法器", price:130, kind:"item", gameCat:"法器", tags:["精巧"], grade:"良品", desc:"器具类，可重复使用。"},
{name:"束缚绳", cat:"道具/法器", price:200, kind:"item", gameCat:"法器", tags:["实用"], grade:"良品", desc:"注入灵力的绳索，器具类，可重复使用。"},
{name:"眼罩", cat:"道具/法器", price:100, kind:"item", gameCat:"法器", tags:["实用"], grade:"粗品", desc:"完全遮光，器具类。"},
{name:"肛塞·基础", cat:"道具/法器", price:150, kind:"item", gameCat:"法器", tags:["精巧"], grade:"良品", desc:"器具类，可重复使用。"},
{name:"肛塞·尾巴", cat:"道具/法器", price:250, kind:"item", gameCat:"法器", tags:["精巧","雅致"], grade:"珍品", desc:"带尾巴的款式，器具类。"},
{name:"共感娃娃", cat:"道具/法器", price:500, kind:"item", gameCat:"法器", tags:["神秘","贵重"], grade:"绝品", desc:"共感法器，具体玩法在剧情中展开。"},
{name:"基础双修功法", cat:"功法/双修", price:200, kind:"gongfa", gameCat:"书籍", tags:["实用","古朴"], grade:"良品", desc:"购买即领悟，永久掌握。"},
{name:"进阶双修功法", cat:"功法/双修", price:500, kind:"gongfa", gameCat:"书籍", tags:["贵重"], grade:"珍品", desc:"购买即领悟，永久掌握。"},
{name:"采补术", cat:"功法/双修", price:400, kind:"gongfa", gameCat:"书籍", tags:["神秘"], grade:"珍品", desc:"购买即领悟，永久掌握。"},
{name:"元阳/元阴采集术", cat:"功法/双修", price:350, kind:"gongfa", gameCat:"书籍", tags:["神秘"], grade:"珍品", desc:"购买即领悟，永久掌握。"},
{name:"合欢宗秘传", cat:"功法/双修", price:800, kind:"gongfa", gameCat:"书籍", tags:["贵重","神秘"], grade:"绝品", desc:"合欢宗不传之秘，购买即领悟。"},
{name:"定身术", cat:"功法/双修", price:300, kind:"gongfa", gameCat:"书籍", tags:["实用"], grade:"珍品", desc:"购买即领悟，永久掌握。"},
{name:"秘境改造券", cat:"环境/身份", price:300, kind:"item", gameCat:"杂物", tags:["神秘","实用"], grade:"珍品", desc:"进入秘境时使用，奖励提升。"},
{name:"结界·外人勿扰", cat:"环境/身份", price:250, kind:"item", gameCat:"法器", tags:["实用"], grade:"珍品", desc:"布下结界，剧情道具。"},
{name:"阵法·春色满园", cat:"环境/身份", price:400, kind:"item", gameCat:"法器", tags:["雅致","神秘"], grade:"珍品", desc:"阵法类，剧情道具。"},
{name:"隐身符", cat:"环境/身份", price:200, kind:"item", gameCat:"材料", tags:["神秘"], grade:"良品", desc:"一次性符箓。"},
{name:"伪造身份令牌", cat:"环境/身份", price:300, kind:"item", gameCat:"杂物", tags:["实用"], grade:"珍品", desc:"以假乱真的令牌，剧情道具。"},
{name:"易容术强化", cat:"环境/身份", price:250, kind:"item", gameCat:"书籍", tags:["实用"], grade:"良品", desc:"易容辅助，剧情道具。"},
{name:"换身符", cat:"环境/身份", price:500, kind:"item", gameCat:"材料", tags:["神秘","贵重"], grade:"绝品", desc:"一次性符箓，效果在剧情中展开。"},
{name:"真言香", cat:"环境/身份", price:300, kind:"item", gameCat:"材料", tags:["醇香","神秘"], grade:"珍品", desc:"点燃后使人吐露真言，剧情道具。"},
{name:"春梦符", cat:"环境/身份", price:200, kind:"item", gameCat:"材料", tags:["神秘"], grade:"良品", desc:"一次性符箓。"},
{name:"情趣法衣", cat:"环境/身份", price:350, kind:"item", gameCat:"饰品", tags:["雅致","精巧"], grade:"珍品", desc:"法衣类，可穿戴。"},
{name:"逆灵丹", cat:"环境/身份", price:400, kind:"item", gameCat:"丹药", tags:["贵重","神秘"], grade:"珍品", desc:"效果在剧情中展开。"},
{name:"随机福袋", cat:"环境/身份", price:150, kind:"item", gameCat:"杂物", tags:["神秘"], grade:"良品", desc:"买下即开：随机得一件商城物品或一笔欢愉值。"}
];

/* ── 秘境（原设定〖秘境改造系统〗类型池 15 种；rule 为机制摘要，回合数代码定） ── */
const SECRET_REALMS = [
{name:"合欢洞", joy:[60,100], turns:4, rule:"与同行者协力完成秘境试炼，双双通过方可出境；超时有额外状态。"},
{name:"媚雾林", joy:[50,80], turns:4, rule:"雾气弥漫，每回合推进都可能沾染状态，需稳步穿越全程。"},
{name:"淫纹殿", joy:[40,90], turns:3, rule:"地面古纹随机触发效果，找到三处关键纹路即可寻得出口。"},
{name:"镜花洞", joy:[50,70], turns:3, rule:"灵镜映照心念，破镜而出即通关。"},
{name:"情毒沼", joy:[60,100], turns:4, rule:"瘴气带毒，久留会叠加中毒状态，需尽快穿越。"},
{name:"欲念迷宫", joy:[50,80], turns:4, rule:"每次进入随机抽一条迷宫规则，达成即可出迷宫。"},
{name:"催情灵泉", joy:[40,60], turns:3, rule:"灵泉灵气浓郁，泡得越久状态越重，平息灵泉即通关。"},
{name:"心魔劫·欲劫", joy:[80,150], turns:4, rule:"心魔幻境层层递进，撑过全部幻境即渡劫成功。"},
{name:"双修塔", joy:[100,200], turns:5, rule:"逐层登塔，每层一位守塔者（或幻象），层层通关。"},
{name:"合欢遗府", joy:[60,80], turns:4, rule:"上古遗府试炼，完成府中展示试炼即得传承认可。"},
{name:"妖祭坛", joy:[80,120], turns:4, rule:"正值妖族祭典，完成祭典仪轨即通关。"},
{name:"灵兽巢", joy:[50,90], turns:3, rule:"灵兽躁动，安抚或脱身，达成其一即通关。"},
{name:"丹房·错炼", joy:[55,95], turns:3, rule:"丹气弥漫的遗迹，熄灭炉火即开启出口。"},
{name:"书阁·禁卷", joy:[70,130], turns:3, rule:"读完禁卷即认主通关，中途状态会持续叠加。"},
{name:"剑冢·万剑", joy:[80,150], turns:4, rule:"万剑洗礼，撑过全部剑气即得剑冢认可。"}
];

/* ── 炼丹（简版配方表：材料 → 成丹；成功率由代码按灵力属性算） ── */
const ALCHEMY_RECIPES = [
{out:"回春丹", needs:{"凝露草":2}},
{out:"聚灵丹", needs:{"凝露草":1,"朱果":1}},
{out:"解毒丹", needs:{"凝露草":1,"月光花":1}},
{out:"凝神丹", needs:{"月光花":1,"雪莲":1}},
{out:"筑基丹", needs:{"雪莲":1,"朱果":1}}
];

/* ── 抽奖（原设定〖奖励系统〗：概率 R55/SR28/SSR12/UR5，奖池代码掷骰） ── */
const LOTTERY_RATES = [["R",55],["SR",28],["SSR",12],["UR",5]];
const LOTTERY_COST_STONE = 100;   // 无抽奖券时，一次 100 灵石
