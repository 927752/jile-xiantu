/* ════════════════ 《极乐仙途》内置世界数据 ════════════════
原则（清单第十节·定版1）：内置世界、不内置剧情。
这里只有世界数据（门派/地点/物品目录/规则表），没有任何写死的剧情；
剧情一律由 AI 现场生成。旧壳的内置剧情与魔改内容一律不带入。 */
"use strict";
/* 【 】标记：源文件不直写该字符（会被工具链吞掉），统一用 LB/RB 转义常量生成 */
const LB = "\u3010", RB = "\u3011";

/* ── 门派：路线A 十五门派（散修为独立路线，不在此列） ── */
const SECTS = [
"青云宗","万花谷","太虚门","合欢宗","蜀山剑派","蓬莱仙岛","幽冥殿","烈阳宗",
"寒月宫","丹霞谷","御兽山庄","天机阁","血煞宗","无极道宗","碧波水府"
];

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
const gradeBase = {"天灵根":78,"双灵根":66,"三灵根":55,"四灵根":45,"五灵根":36}[card.rootGrade]?? 50;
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

/* ── 地点（地图面板；地点是舞台不是剧本，抵达后发生什么由 AI 演） ── */
const LOCATIONS = [
{id:"qingyun", name:"青云宗 · 山门", desc:"云海之上的正道大宗，石阶九千级，晨钟暮鼓。", img:"gate"},
{id:"fangshi", name:"落霞坊市", desc:"散修与宗门弟子混杂的坊市，五店林立，消息最灵通的地方。", img:""},
{id:"wanhua", name:"万花谷", desc:"四季花开不败，谷中多医修与花灵，香气有安神之效。", img:""},
{id:"youming", name:"幽冥秘境", desc:"雾锁深渊，机缘与凶险并存。没有把握，不要轻易踏入。", img:""},
{id:"yunmeng", name:"云梦山", desc:"清修之地，瀑布与竹海之间散落着几间草庐。", img:""}
];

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
"空白玉简":{cat:"材料",tags:["实用","精巧"],grade:"良品",desc:"尚未刻录的玉简，可存功法与讯息。"}
};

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
{id:"master", title:"拜师 / 立足", desc:"弟子路线完成拜师礼；散修则在坊市找到自己的立足之地。"},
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
LB+"输出协议 · 结算"+RB+"\n正文之后，必须另起一段输出结算块，格式严格如下（没有发生的项不要写）：\n"+LB+"结算"+RB+"\n修为+30\n欢愉值+15\n灵石+50\n好感：NPC姓名+6\n好感：NPC姓名-10（重大）\n物品+物品名（大类·标签1·标签2，品阶）\n物品-物品名\n新NPC：姓名|身份|所属\n地点：地点名\n时间+1天\n状态+状态名（持续天数）\n"+LB+"/结算"+RB+"\n再另起一段给出 2~4 个行动选项：\n"+LB+"选项"+RB+"\n选项一文本\n选项二文本\n"+LB+"/选项"+RB+"\n规则：好感日常变动幅度不超过±5；只有重大事件才可超过，且必须在该行末尾标注（重大），上限±20。修为单回合不超过200。不要在正文中提及结算块的存在。";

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
{id:"p-settle", name:"结算协议（锁定）", role:"system", enabled:true, locked:true, type:"text", content:SETTLEMENT_PROTOCOL}
];
}
