/* ════════════════ 现行 UI 脚本 · 永久名 ui.js ════════════════
   v49（2026-12-03）约定写死：本文件自本轮起定名 ui.js，后续轮次直接改此
   文件、不再逐轮复制改名；缓存版本号靠 index.html 的统一 ?v= 每轮 +1。
   下方历轮版本头注释保留为变更沿革，不得删。 */
/* ui87（2026-12-06）：v87 阅读区字体颜色自选（圆圆原话：「如果用户可以自己选这个阅读背景和字体颜色就好了」——背景自选 v79 已有，本轮补字色）——只动显示层：① style.css 非心魔的正文/台词两条规则改读 CSS 变量 var(--ink-body/--ink-say)（兜底即现行 #45423C / #57707A）；心魔劫 v78 深色段是显式色、不读变量，劫中天然不受影响；逐行虚线格线的 SVG 写死蓝灰 #57707A、不跟随（纸纹不算字色）。② 本文件加 applyFontInk()：把 settings.fontBody/fontSay 以 inline style 写到 #story-feed（与 xinmo-dark 同一个元素）的 --ink-body/--ink-say 上，空/缺省 removeProperty 回落；renderStory 在 v81 打标之后调用一次（幂等），设置变更时也调用并 saveSettings。③ 系统面板「界面与动效」区、剧情底图行下方加「字体颜色」行：四张预设色卡（默认 #45423C/#57707A、墨黑 #26241F/#44545E、黛蓝 #2E3A46/#5B7A99、赭褐 #4A3226/#86644A）点选即把两个值写成预设值（不另设 preset 字段，色卡 .on 态按当前生效色现算）；正文/台词两个 <input type="color"> 的值始终反映当前生效色，input 即存即生效；「恢复默认」小钮清空两值回落 CSS 默认。state.loadSettings 归一：两字段只认 #RRGGBB、坏值清空。其余逻辑与 ui86 一致 */
/* ui81（2026-12-04）：v81 紧急修——心魔劫深色配色泄漏到普通剧情（圆圆真机截图实锤：合欢宗·主峰灵眼洞天第 26 回合、不在劫中，正文却是 v78 的暖白字压在浅色底图上几乎看不见）。根因：renderStory 的底图切换与配色打标是两处独立读 state.xinmo.active，打标点又在本函数后段、与底图段之间隔着 fxSyncMood 外呼——打标不是单一幂等点，任一次渲染没跑完（真机 WebView 里图层/FX 出岔即可中断），上一劫渲染留在 feed 上的 xinmo-dark 就残留下来；劫毕底图已回纸面（底图层无图时还会透出 #app 的 main_bg），而 .story-feed.xinmo-dark 的 p 层规则是直接命中声明、盖过纸面靠继承的墨色，于是题头已回纸面色、正文仍是暖白。修法（只动呈现判定，不动配色值/版式/心魔机制）：① 唯一事实源 inXinmo 在 renderStory 开头只读一次，打标前置到函数最前——view 的 paper-on/xinmo-on 与 feed 的 xinmo-dark 一律先无条件撤除、再按当下状态加回（幂等，残留无从产生）；底图段改读同一 inXinmo，不再各读一次。② fxSyncMood 本体加 try/catch 守卫：氛围层出岔绝不许带崩任何渲染。其余逻辑与 ui80 一致 */
/* ui80（2026-12-04）：v80 委托实时刷新（圆圆原话：「给系统委托任务那做一个实时刷新，根据现在的剧情就刷新，他可能会布置的任务」）——任务面板「系统委托」区加「刷新委托」钮（data-act=q-refresh）：点击经 refreshQuestsManually 请副 API 照当前剧情上下文（engine.buildQuestRefreshMessages，与每日自动拟稿同源：地点/宗门/近期剧情/在场 NPC/境界/防重复清单）现拟一版，engine.applyQuestRefresh 落账——只换未接的委托池（日常/周常里没点过「去完成」的，!openedOnce），已着手的、剧情际遇委托、主线纹丝不动，构成照换（撤几条日常补几条日常），奖励仍由代码按风味定。免费、无次数限制；questRefreshBusy 在途锁 + 按钮 disabled 双保险防连点；没配副 API、没有可换的、调用失败或解析不出合格委托，都给可见 toast 且旧列表整张保留、绝不清空；换成后清掉自动拟稿待办 pendingGen（手动已接管）、走 saveToSlot 落自动存档、面板原地重渲染。⑥ 副 API 附加指令 settings.subApiExtra（API 设置区多行文本框、默认空、说明小字「生成委托时附加，留空则无」）：只接入委托生成——engine.questExtraSuffix 只在 buildQuestGenMessages（自动拟稿含首填）/ buildQuestRefreshMessages（手动刷新）/ buildStoryQuestMessages（剧情委托）拼系统词时，非空才把玩家亲笔附在生成指令末尾，空时拼出的提示词与旧版逐字一致；摘要/人设/传闻/信件/钩子/补票/定数等其他副 API 杂活一律不带；跟配置导出走、照旧只剥密钥。其余逻辑与 ui79 一致 */
/* ui79（2026-12-04）：v79 自选图包（与 v78 一起部署）——① NPC 自定义头像：NPC 档案卡加「换一张（池内轮换）/ 换成我的图 / 恢复池图」三钮，传图与主角同管线（compressNpcImage：canvas 压缩 ≤512px、存 npc.portraitCustom，跟存档与导出走）；各处头像（档案卡 / 剧情说话人行 / 契约 / 心声）统一走 npcPortrait()——自定义优先于池图。② 剧情底图自选（替纸面二）：设置「剧情底图」改 纸面一 / 自选，storyBg=2 语义转作自选（存量不改值、自动迁移）；自选槽没传图默认用梅枝图（data.STORY_BG3 = assets/story_bg3.webp），传了以 settings.customStoryBg 为准（compressBgImage：长边 ≤1440 压缩、跟配置导出走，导出照旧只剥密钥），设置里带上传口与「恢复梅枝图」；renderStory 自选时内联挂图、版式走纸面一口径（全幅 / 无糊化 / 无渐变、不打 pf2 花带标）。纸面二 story_bg2.webp 文件保留在仓库、代码不再引用。③ 心魔劫底图自选：settings.customXinmoBg 传了替 xinmo2 当劫中底图，v78 深色配色照常套用；没传用 xinmo2；设置旁一行小字提示「渡劫底图宜深色」，不做自动判断。④ 开局数值信号下限（data.attrSignalFloors + clampAttrsToBands）：顶格信号（天灵根/混沌灵根 资质≥85、单灵根 ≥76；敏感高 ≥78/中 ≥48；玲珑体 体态≥82·柔韧≥74、其他体态类体质词 体态≥78；灵族 灵力≥70；名望信号 声望≥55；魅力信号 媚骨≥80 且不再被羞耻感反推压低）——AI 提议低于下限抬到下限，仍受绝对上限约束；关键词表在 data.js 可增删，判定只认玩家自选定性与自写文本。⑤ 每回合字数可调：API 设置区加滑杆 settings.turnChars（300–1600 步进 100、默认 800）+ 可编辑注入模板 settings.turnCharsTpl（{字数} 占位、带「恢复默认」、清空 = 不注入）；发送时 engine.assembleMessages 在快照之后、玩家输入之前注入一行覆盖预设字数说法（软基准口径：可以超出、收在完整落点），内置总规则/默认文风的 800 字本体不改。其余逻辑与 ui78 一致 */
/* ui77（2026-12-04）：v77 剧情滚动定位修正（圆圆真机反馈：每回合生成完画面坠到最后一个字、还得自己往前翻到刚生成那段的开头）——三件：① 生成中跟随改「贴底才跟」：paintStream 每块先量 feedNearBottom（距底 ≤ STREAM_FOLLOW_PX=120 才算贴底），贴底才跟随尾部滚动，玩家已往上翻走就不拽回底部；② 落账定位到新正文开头：doTurn 成功落账后 renderStory 改走 {keepScroll}（renderStory 新增 opts，默认仍落底——首次进剧情页开老存档的初始定位维持现状），再由 positionFeedAtTurn 按本回合正文条目的 sid 找到 .turn 元素、turnScrollTarget 纯函数算目标（元素顶部对齐阅读区顶部下 TURN_ANCHOR_GAP=12 处），平滑滚过去顺着往下读；正文短、开头与底部本就同屏时目标经钳制自然落底（atBottom 直落、不做无谓跳动）。普通回合/重试/重演/v68 补票回合/v76 开局首幕凡 doTurn 成功落账都走同一定位（定位点是正文开头、不是其后的选项）。③ 失败回合不定位到正文头：catch 里 renderStory 同走 keepScroll，只由 ensureFeedNoteVisible 把失败注记以最小滚动送进视口（在底部就滚到注记、已在视口内不动）。阅读区既有口径（选项在流内/虚线/首字放大等）一律未动。其余逻辑与 ui76 一致 */
/* ui78（2026-12-04）：v78 心魔劫深色阅读（圆圆真机反馈：渡劫时旧处理「心魔图糊化 + 浅字描影」读感差、灰底白字糊成一片；她自找一张暗红黑肌理图定版）——呈现层三件，机制（FX mood/入劫结算注记/胜算行）一律不动：① 底图换 data.XINMO_IMG 指的 xinmo2.webp，清晰全幅显示——renderStory 劫中分支撤掉 blurred 糊化开关（连同其唯一消费者 hasText），wrap 改挂 xinmo 类、摘 paper 类，劫毕自动回纸面；旧 xinmo.webp 文件保留、代码不再引用。② 只翻配色不翻版式：劫中给 #view-story 打 xinmo-on 标、给 feed 打 xinmo-dark 标，style.css v78 段据此把阅读区整套色翻成深色版（正文暖白 #F5EEDC 字重仍 700、台词亮金 #FFD977、系统000 浅金 #E8D19A 靠「000：」署名与台词区分、点缀亮朱砂 #E4573D 走题头竖条与选项记号、注记/玩家行浅灰白 #D8D2C4、逐行虚线换低透明暖白版；蓝色系全弃——玩家定版），逐行虚线/段首大字/台词分色/选项入流/题头式样等版式与平时完全一致。③ 深底对比度逐项核算（xinmo2 实测亮度 p50≈11、文本区 p99≈66/255）：正文/台词/系统/注记对最亮 1% 区域仍 ≥5:1，朱砂点缀只作记号与竖条（非正文）。其余逻辑与 ui77 一致 */
/* ui76（2026-12-04）：v76 开局首幕（自动开场）——新角色第一次进剧情时不再等玩家开口：enterStory 改走 maybePlayOpening 判定（未落开场标记 openingPlayed + 尚无任何玩家/剧情真实回合 + 已配 API + 非生成中），命中即以 engine.openingDirectiveFor 拼的代码侧开场指令走 doTurn(isOpening) 主线通道（流式/等待卡/结算/补票全套照常，指令不落玩家气泡）；弟子线写「入门记」（登门→测灵根→按已落定等阶宣布来由→被收下→第一个照面），师尊线镜像写「立峰记」（受峰/印信与仙袂来历/峰上第一个人）。开场回合成功落账后 doTurn 调 engine.settleOpeningTurn 落标记 + 补推阶段 + 节拍链头三拍记成已演（自第 4 拍续接，防后续重演登门测验）；失败照普通失败回合回滚、不落标记，之后进剧情自动补发，玩家先自己开口则 openingPending 自然判否、永不补演；没配 API 先不出（只出引导卡），配好后第一次进剧情补触发；老存档由 state.ensureState 迁移直接置 openingPlayed=true，永不触发。取代 v14 起「开局：我睁开眼，环顾四周」的旧一句式开场。其余逻辑与 ui75 一致 */
/* ui75（2026-12-04）：v75「按人设生成数值」抢修（圆圆真机实测：每次要点好几下、提示「没读出数值」/「API 返回为空」、数值纹丝不动）——根因三层：① maxTokens 300 被推理型模型先耗在思考上、正文没出来就截断；② deepseek-flash 这类模型把输出全写进 reasoning_content、content 为空，旧取值直接报「返回为空」；③ 旧解析「首 { 到末 }」一刀切，带围栏/夹长推理必炸。本轮：maxTokens 300→1000；解析器加固在 engine.parseAiAttrs（剥围栏→配平块 parse→末块 parse→正则扫名值对）；取值经 callLLM 的 allowReasoning/returnFull 兜底——content 为空时对 reasoning_content 用同一解析器再抠一遍（只此定数线，全局取值口径不动）；第一次（副口径）无论调用失败还是解析失败，自动换另一口径（主）再试一次，只有一份可用配置时同线降温 0.2 再试，两次都失败才 toast 并写明两次各自原因；成功 toast 报「已按人设生成数值」+ 数值区短暂高亮（#attr-grid.attr-flash）。忙碌态「推演中…」+ disabled + aiAttrsBusy 同步守卫防触摸连点，finally 必放开。其余逻辑与 ui74 一致 */
/* ui74（2026-12-04）：v74 上下文经济包（圆圆连问命中率/手动压缩/记不住事，亲点窗口 30、阈值 50）——四件：① 拼装顺序为缓存让路：易变的状态快照 marker 挪到预设整表之末（默认表在 data.js、存量迁移在 state.loadSettings），assembleMessages 的近期剧情窗口改读 settings.recentWindow（engine 侧）；世界书「角色前/角色后」锚点改以剧情区为界（口径见 engine assembleMessages 头注）。② 原文窗口可调：settings.recentWindow（默认 30，滑杆 6–60），summaryPendingCount 与拼装同口径读它，再无写死的 14。③ 摘要阈值可调 + 加长：settings.summaryThreshold（默认 50，滑杆 10–100）替代写死的 8；摘要目标 150–250 字放宽到 300–450 字，本文件单条截断 400→600，state 侧核心记忆封顶同步放宽（单条 600 / 总量 3000 / 合并体 450）。④ 手动压缩：系统面板「立即压缩」钮（#sys-compress-now）——runAutoSummary 抽出 {manual} 入口并回传收束条数：手动忽略阈值、把滑出窗口的未摘要条目一次清零，忙碌态防连点（与自动摘要共用 summarizing 守卫），完成 toast 报条数，失败不推进水位（与自动同口径）；无待压缩条目时按钮置灰、说明行实时带当前待压缩条数。两个新滑杆在自动摘要行下方（#sys-recent-window / #sys-summary-threshold，徽标显当前值），绑定照 v55 心魔滑杆口径（input 即存、change 补 toast）。另：预设页「＋ 添加条目」的插入点由「末位之前」改为「锁定条目之前」——快照 marker 垫底后，末位之前是快照，新条目须仍落在自定义区（结算协议之前）。其余逻辑与 ui72 一致 */
/* ui72（2026-12-04）：v72 按人设生成数值（圆圆提：能不能根据人设让 AI 给数值，先调用一次 API）——建角页十维区在「重新随机」旁加「按人设生成数值」钮（#btn-ai-attrs）：点击读建角草稿，人设来源 engine.personaSourceText（主控人设优先、外貌+触发偏好兜底、三处皆空先 toast 提示写一点、不发调用）；未配 API 走现行 openApiMissingPrompt 引导；经副 API（callLLM role "sub"、无副回落主、按 v64 口径不落主回合 usage 账）一次性请 engine.buildAttrGenMessages 组装的定数请求（人设全文 + 已选定性项 + data.attrBandsFor 区间——与 rollAttributes 掷骰同源同表），回值经 engine.parseAiAttrs 抠 JSON 并逐项 clamp 进区间，合并落进 pendingAttrs 再 renderAttrs——只是定个底子，之后逐项重随/全部重随照旧兼容。失败口径：调用失败或解析不出 → toast 说清、pendingAttrs 原样不动，绝不清空或锁死表单；生成期间按钮忙碌态（推演中…+ disabled + aiAttrsBusy 守卫）防连点，finally 必放开。只许建角页亲手点，不在任何别处自动触发。其余逻辑与 ui71 一致 */
/* ui71（2026-12-04）：v71 主控人设格（圆圆点破：建角页「外貌」「触发偏好」两个 200 字小框是主控人设的雏形，但格子小、有字数限制，主角没有一段能自由写的人设）——补正式的「主控人设」：建角页在触发偏好后新增长文本域（rows=8、maxlength=PERSONA_MAX 3000、计数小字「已写 N / 3000」，与外貌/触发偏好并存不合并），readCardDraft 落 card.persona（slice 钳制兜底），快速开局留空不拦；角色面板在所在地行与十维属性之间加「主控人设」一节（同款长文本域 + 保存钮，data-act=save-persona 写回 card.persona 并即存自动档）；计数走一份 document 委托 input 监听（建角页/面板两处共用）。注入侧在 engine.buildStateSnapshot：主角档案处独拼一节【主控人设】，非空才拼、原文照拼不裁剪；state.ensureState 给老档 card.persona 缺失按空补齐。persona 随 card 走存档序列化，导出导入不丢。其余逻辑与 ui70 一致 */
/* ui70（2026-12-04）：v70 等阶世界观接线 + 通用携带栏 + 性别明示（素材：Gemini《宗门等阶_Gemini回稿.md》一、二逐字落 data.js RANK_WORLD_SKELETON / SECT_RANK_LORE）——快照拼装在 engine.buildStateSnapshot：弟子线拼「宗门等阶」小节（骨架全文 + 本宗词条一段，只拼本宗）、师尊线拼镜像提示一句 + 本宗词条；RANK_TREAT_HINT 换成骨架提炼句；入门节拍追加画风分流（外门熬/抱团、高阶惊座/盛名之累）；engine.ensureBatchmate 建角/迁移自动记一名同批旧相识（同宗、低一等、好感 55、batchmateId 防重）。携带栏（玩家纠正概念后的定版：行头是穿戴、不是背包物品——先前「信物入背包」方案已整套作废）：等阶行头是 RANK_OUTFIT 派生名目，按等自动着装、晋升自动换、旧腰牌记 state.keepsakeBadges 在携带栏留旧物纪念位；通用穿戴在 engine（wearItem/unwearItem/wornDisplay，四位 衣/佩/饰/器，穿戴中的物品不在背包里、天然不可赠售耗）；本文件动五处：角色面板身份行下方加「性别」明示行（sexTextOf：card.sex 优先、缺失按头像池口径兜底）与「携带」栏（四位小标签、空位淡字「空」、行头缀「行头」、自选件旁「卸下」钮、旧物纪念位）、物品档案卡加「穿戴」入口（类别不对不显示，doWear）、分发器加 unwear 件、快照穿戴一行在 engine 侧。其余逻辑与 ui69 一致 */
/* ui69（2026-12-04）：v69 弟子等阶系统（玩家拍板）——三等 外门 → 内门 → 亲传：弟子线建角按灵根品级定等（混沌/天 → 亲传、单/双 → 内门、三/四/五 → 外门，表在 data.js RANK_BY_GRADE，落 card.rank；师尊线不适用、rank 留空），老档 ensureState 按灵根补定；跨月按等发月例（外门 30 / 内门 100 / 亲传 300，state.advanceTime 落账、lastStipend 防同月重发，注记含「月例」）；晋升挂 engine.checkRankPromotions（结算后与主线触发同处验：外门凭声望 ≥30 或炼气后期晋内门，内门凭筑基初期 + 长老/师尊类 NPC 好感 ≥80 拜师晋亲传，只升不降）；快照注入身份行与待遇提示（RANK_TREAT_HINT 为功能性占位文案，带笔版等 Gemini 回稿替换），测验/入内两拍的节拍提示带上已落定等阶；本文件只动两处：doTurn 在正文入流后冲刷 parsed.rankNotes 为剧情 note（晋升注记，补票合并对象同步带 rankNotes）、角色面板新增「身份」一行（宗门 + 等阶，师尊线照旧显师尊）。其余逻辑与 ui68 一致 */
/* ui68（2026-12-04）：v68 结算补票（代码侧兜底，圆圆真机实证拍板）——她在预设自定义条目贴了破限后，主模型（DeepSeek Flash）连续多回合只写正文、不附结算块：结算被跳过、选项也不出现（选项与结算同在输出协议的隐藏尾块里）；她按约在破限末尾补了桥接句仍不稳。本轮起不再让玩家跟提示词搏斗：doTurn 在 parseAndApplySettlement 判定「未找到结算块」（result.noSettle）且正文非空时，自动经副 API（tryReissueTicket → engine.buildReissueMessages，role "sub"、无副回落主、按 v64 口径不落主回合 usage 账）发起一次补票——只许对方照本回合正文回那张票（结算块+选项块、格式与主协议完全一致），补回的文本走同一套 parseAndApplySettlement（opts.reissue）解析验价：成功则正常落账、选项照常生成、第一遍记的那条 ✗ 由 removeFailedSettleLog 撤下，日志换成带 reissued 标记的 ✓（系统面板渲染时缀「（补开）」，与正票分得清）；补票只试一次，再失败/仍无票就维持原口径（跳过结算、正文保留、日志记 ✗），绝不循环。流式与非流式共用此路：补票发生在主响应收尾后、回合落账前，等待卡/流式预览卡都还挂着，玩家眼里仍是同一个「正在落笔」的过程，不另起提示；补票在途切档照 v33 口径整回合丢弃。正常回合（主响应有票）零额外调用。其余逻辑与 ui67 一致 */
/* ui67（2026-12-04）：v67 两件——① 收藏星/重演钮回合末行内化：两钮自 v24/v38 起是回合右上角的绝对定位浮钮，v62 无框后靠 has-reroll 顶部让位仍「小小挡字」（圆圆真机反馈），本轮 renderStory 把两钮改排到回合末尾的行内小行（.turn-acts，最后一段之后、右对齐），占自己的一行、与正文零重叠；星摘金圈底只留描边星形、重演钮同行小字（样式在 style.css v67 段），收藏/重演行为与 data-act/data-sid 绑定不变，has-reroll 让位类退役。② 正文字重：圆圆说正文字体看着累——霞鹜文楷 fontsource 包只有 300/500/700 三档（600.css 实测 404，无真 600），按定版走 700 + 字色回退一档（index.html 补引 700.css；字重/字色规则在 style.css v67 段，只挂剧情正文段）。其余逻辑与 ui66 一致 */
/* ui66（2026-12-04）：v66 剧情页减法（圆圆原话「不要这个渐变效果了」「直接就全显示吧」「都别做边框了」）——本文件 JS 逻辑零改动：渐变/淡出/罩层/边框的撤除全在 style.css v66 段与 index.html（删 .story-fade 罩条元素）。renderStory 的打标保留原样——paper-on 仅余 style.css v65 墨色作用域的用途；pf2 / pf2w 对应的花带 margin、feed mask、罩条样式已全撤，两标成惰性标记（留着无害，日后若清理须连 smoke 的打标断言一并改）。其余逻辑与 ui65 一致 */
/* ui65（2026-12-03）：v65 真机热修（圆圆 vivo + 百度壳真机截图实证，云端桌面验收没复现）——本文件只动 renderStory 一处：给 #story-feed-wrap 同步打 pf2w 标（与 feed 的 pf2 同条件：纸面模式且 storyBg=2），style.css v65 段据此把花带避让 margin（32vh）落在包裹层上；纸面/心魔的底图类逻辑未动——toggle("blurred") 全文只剩心魔分支一处、纸面分支先 remove("blurred") 再 add("paper") 的顺序保持原样，CSS 侧以 :not(.paper) 作用域 + ID 级 !important 把纸面底图变换归零（见 style.css v65 段）。feed 本人的 mask 与 margin 已在 CSS 侧摘除/移交包裹层，上下渐隐改由 index.html 的 .story-fade 罩条承担。其余逻辑与 ui64 一致 */
/* ui64（2026-12-03）：v64 缓存命中上屏（圆圆问「我的命中缓存高不高」后拍板）——engine 侧主 API 调用（流式/非流式）把响应 usage 落进 localStorage 独立小键（recordMainUsage，见 engine v64 段：DeepSeek 口径命中数、回落 cached_tokens、不报记 null）；本文件只动 renderApiSection：在配置区下方加一行安静小字（#sys-last-usage，lastUsageText() 出文——上回合输入/缓存命中/命中率/输出，没调用过是「暂无调用记录」，接口不报是「该接口未返回缓存数据」）。renderApiSection 每次打开系统面板都会重跑（PANEL_BIND.system），这一行随之刷新，不必另加刷新逻辑。其余逻辑与 ui63 一致 */
/* ui63（2026-12-03）：v63 选项「长进正文里」+ 纸面阅读对齐参照图（圆圆真机反馈 v62：选项就该贴在文字下面、不要单独拎起；其后逐项拆参照图三联图右屏补齐）——① renderStory 把选项 HTML 直接拼在剧情流末尾（.choice-bar.in-feed，紧贴最新一回合下方、随正文滚动），index.html 里流外的独立 #choice-bar 区块删除；选项样式沿用 v62 字标行（朱砂字标/深玉字/整行可点，覆盖规则在 style.css v63 段），出现/消失仍只由 state.choices 决定。附带修 v62 选项点击绑定选择器写错（复合选择器匹配不到按钮、真机点击是死的）——改后代选择器。② renderProseHTML 加首字放大：段首汉字包 .pc-drop（1.35em），【段/引号段/标点开头跳过。③ renderStory 给 #view-story 打 paper-on 标、给 feed 打 pf2 标（纸面二）：花带结构性避让、顶栏浮字与上下渐隐在 style.css v63 段按此生效，心魔劫中不打标。分隔/格线/台词色/题头的细则全在 style.css v63 段。其余逻辑与 ui62 一致 */
/* ui62（2026-12-03）：v62 剧情页改「纸面无框」阅读式（圆圆拍板，参照她给的酒馆美化三联图右屏）——① 底图换专用纸面图（assets/story_bg.webp / story_bg2.webp，系统面板「界面与动效」加「剧情底图」二选一，settings.storyBg 持久化、默认纸面一）：renderStory 不再按地点/节日换图、不再模糊+纸雾，纸面类名 paper/paper1/paper2 挂 bgWrap、图在 style.css 里给；唯心魔劫进行中仍强制心魔图 + 原虚化偷看口径。② 正文/注记/玩家行/选项在剧情页全面无框（细则在 style.css v62 段）；选项改阅读流式：renderStory 给每项前置朱砂字标（壹/贰/叁…，.ch-no），整行可点。③ 酒馆式分色：renderProseHTML 在段落渲染时把 【…】（系统000 插话）拆 .pc-sys 赭金、引号内台词拆 .pc-q 黛色——引号按对切分（「」/“”/『』/""），落单引号配不上对就整段正文色，绝不弄崩渲染；分色 CSS 只挂 .story-feed，信件弹窗等别处共用 renderStoryPara 时只多空 span、不染色。其余逻辑与 ui59 一致 */
/* ui59（2026-12-03）：v59 API 设置加「拉取模型」（圆圆原话：地址和密钥填进去了，能不能做一个拉取模型）——每套配置的「模型」字段旁加「拉取模型」钮：点击经 engine.fetchModelList 以该配置的地址+密钥 GET {base}/models（与 callLLM 同一拼 URL 口径、30 秒超时）；成功把模型 id 列表渲染在该配置卡内（当前已填的那个标「（当前）」+ 金边），点中即填入模型字段并 saveSettings 落盘；列表上方带一个按名字过滤的小输入框（只切显隐、不动数据）；失败原因内嵌显示在卡内（复用 v58 apiHttpError 人话口径，真实拉取失败时补一句「也可以手动填写模型名」），不许静默；拉取中按钮忙碌态（置灰 + 「拉取中…」）且防重复点，任何收尾都放开。列表按配置 id 缓存在模块级 apiModelCache（含拉取时的地址/密钥快照），渲染与点选时都核对快照——地址或密钥改过，旧列表自动作废，免得拿着旧地址的名单填错家。② 引导卡改「配好即消失」（圆圆明确口径）：renderStory 渲染 guide 条目时 hasApi 为真则整条跳过不渲染，删掉 v58 的「仙途已启」版面分支；只动显示层，存档里的旧条目不删不改。其余逻辑与 ui58 一致 */
/* ui58（2026-12-03）：v58 热修「回合别静默卡死」（真机录屏实证：API 已配好、回合发出后无字无报错、界面像卡死）——① 等待指示改剧情流内等待卡（.wait-turn「系统000 正在落笔」+ 呼吸点，发送瞬间即挂、流式首段正文到或回合收尾即撤），退役全屏 #loading 遮罩在 doTurn 的使用：那层幕盖住整个应用（连 v57 停止钮都压在下面），长等时玩家什么都按不了；② doTurn 结构加固：sending 置位后的全部步骤（含压快照/渲染）收进 try，任何出口都走 finally 释放守卫；导演指令段亦加守卫，异常给 toast 不再静默吞掉；③ 失败必可见：回合失败在剧情流留一条 note 说明原因（回滚后写入并存档，不随重试消失）+ 现行重试 toast 保留；错误文本统一经 turnErrText 翻成人话，engine 侧同步把 HTTP 状态/接口原话/回了网页/地址格式错都翻成可读原因（见 engine v58 注）；④ 未接入模型发送时弹引导卡（openApiMissingPrompt：一键跳系统面板 API 设置），不再只闪一条 3.2 秒 toast；rerollTurn 在 pop 快照前先查 hasApi，没配 API 不许先把回合毁了；⑤ 引导卡防陈旧：剧情流里的 guide 条目若渲染时 API 已接通，改出「已接通」版文案，不再假装尚未接入。其余逻辑与 ui57 一致 */
/* ui57（2026-12-03）：v57 主剧情回合改流式输出（圆圆转来克的提醒：非流式 120 秒超时仍可能腰斩长回合）——engine 新增 callLLMStream（SSE 逐块拼全文、45 秒静默超时、非 SSE 响应自动回退整段读取、失败重试口径与 callLLM 对齐）+ streamVisibleText（流式中途只露正文：结算/选项/心声块及其半截标记一律截掉，绝不闪给玩家）；本文件 doTurn 在 settings.streamStory 开（默认开）时走流式：首段正文到达即撤加载幕、在剧情流尾挂一张临时卡（.stream-turn）逐段刷新正文（段落渲染与正式回合共用 renderStoryPara），输入栏旁「停止」钮（#btn-stop-gen）经 currentStreamCtl 中止当前流；流完结仍以完整原文走 parseAndApplySettlement 全流程落账，与非流式逐字一致；中止/失败照现行失败回合处理（回滚 + 回填 + 重试钮，部分文本不落账）。副 API 全部杂活（摘要/小传/传闻/来信/任务/灵感）仍走非流式 callLLM，一行未动。设置「界面与动效」组加「流式输出」开关（关掉即主回合全程非流式，中转流式异常时玩家可自救）。其余逻辑与 ui55 一致 */
/* ui55（2026-12-03）：v55 心魔劫基础胜率开放玩家可调（圆圆点选「设置里加可调项」）——系统面板「界面与动效」组末尾（NPC 来信之后）加滑杆行「心魔劫基础胜率」（10–90、步进 5、右侧实时数值，input 即写 settings.xinmoBase 并落盘、change 时 toast 确认），小注写明实际胜率还随道心浮动、钳制 5%~98%。胜率出数全局收拢 engine.xinmoWinRate（读 settings.xinmoBase，默认 40 = v50 旧公式常数，老玩家手感不变）：本文件角色面板「心魔劫胜算」行改读 xinmoWinRate；判定/入劫注记/快照注入在 engine 侧同函数。心魔未退标记的 -10（breakthroughChance 内）与本项无关，未动。其余逻辑与 ui50 一致 */
/* ui50（2026-12-03）：v50 三期收官——心魔劫完整版的界面侧：① 剧情页背景在心魔劫进行中强制换心魔图（renderStory 读 state.xinmo.active，压过地点图与节日图，劫毕自动恢复地点图）；② flushXinmoNotes：engine 攒在 xinmo.pendingNotes 的入劫/判定提示，在 doTurn 落账后（主路径与导演推进时间路径各一处）冲刷为剧情 note 条目，判定结果另给 toast；③ 角色面板属性影响表：原「心魔抗性」定性行改为「心魔劫胜算（道心）约 N%」明示（engine.xinmoChance），劫中加「心魔劫进行中（第 X/3 回合 · 目标）」行、心魔未退期内加「心魔未退（余 N 天）突破率 -10%」行（大境界突破成功率行读的 breakthroughChance 已含 -10）。劫的触发/冻结/计数/判定全在 engine，本文件不掷点。口径与验证见 BUILD_NOTES 的 v50 条目。 */
/* ui48（2026-12-03）：v48 三期第二+三系统合并轮——成就 + 契约 + 三图接线（圆圆定版）——素材：炼器炉抠图 forge_banner.png 接进炼器面板 banner 位（.forge-banner 居中完整呈现，不再 cover 裁切）；成就徽记六枚 ach_{sword,furnace,bamboo,lotus,seal,star}.png；契约法阵 contract.webp（16:9 全幅）存地点图双份口径。成就：data.ACHIEVEMENTS 18 条四类，engine.checkAchievements 在结算落账后（applySettlement 尾，doTurn 经 parsed.achievements 播报）与各面板动作落账后（本文件 runAchChecks：购买/炼丹/炼器/抽奖/旅行/赠礼/结契）统一验，计数补记点在各系统落账处（幂等、老档自迁移日起记不追溯）；仙府「成」格启用 achieve 面板（分组列表、已解锁彩色徽记+日期、未解锁灰度+条件、顶部进度 N/18）。契约：engine 契约机（门槛/唯一性/下限锁定/赠礼 ×1.15/解契回落），NPC 卡「结契」钮（有任一契式达标才亮）→ 选契弹窗 → 确认卡 → 落账 + 剧情页法阵场景卡（role=contract 全宽图）+ 名场面存一份（scene 带 cover 字段直指法阵图）；契约面板 contract（顶部法阵横幅整幅、已契名单、解契钮）；来信冷却对已结契者减半且优先提笔（applyLetter 补记收信计数）；仙府占位句换新（见 BUILD_NOTES）。灵兽契约符补登记进物品池 + 商城货架。其余逻辑与 ui46 一致 */
/* ui46（2026-12-03）：v46 三期第一个系统——炼器（圆圆定版：三期四样排队，炼器居首）——与炼丹同构：data.js 新增 FORGE_RECIPES 器谱 8 件（法器/武器/饰品/防具向）+ 炼器材料补登记 4 样（紫檀灵木/暖玉髓/蛟筋/星陨铁，进物品目录即入秘境掉落池）+ 商城材料货架 5 条（玄铁与 4 样新料，gameCat=材料）；engine.js 新增 forgeRate/craftForge（成功率 = 器谱基础率 + 灵力驭火 + 体态手稳 + 熟练加成，clamp 35–95，代码掷点；失败不炸炉，材料损耗一半向上取整且每种至少留 1 件；熟练度成功 +2 / 失败 +1、每 10 点成功率 +1 封顶 +10，state.forge 托管，老档 ensureState 补字段）；本文件新增：仙府「器」格去灰启用（forge 面板：顶部 banner 位预留 assets/ui/forge_banner.png，图未到时 onerror 静默隐藏；器谱列表逐项标材料有/缺与现有数、逐件明示成功率、开炼钮），角色面板属性影响表加「炼器熟练加成」一行。成品走现行 addItem 入池（desc 标注「亲手所炼」、来源记「亲手所炼」），可赠礼/使用；背包无出售功能，成品不可售（不新造）。快照不加炼器注入（保持上下文瘦身）。口径与验证见 BUILD_NOTES 的 v46 条目。 */
/* ui45（2026-12-03）：v45 两份 Gemini 文稿同轮落地——① 入门节拍链：data.js 新增 SECT_ENTRY_BEATS（15 宗 × 5 拍，Gemini 撰、圆圆转交，逐字落表）+ MASTER_ENTRY_BEATS（师尊线通用 5 拍）+ SECT_MASTER_FLAVOR（师尊特色 15 句）；engine.js 新增节拍机（entryChainFor/currentBeat/advanceEntryBeats）：弟子线节拍链内嵌「入门 · 测灵根」阶段、师尊线通用链内嵌「拜师 / 立峰」阶段，state.entryBeat 记进度（第几拍/起始日/呈现回合数），每回合结算后验拍推进（属性/灵石/声望为叙事勘验不卡人、只在快照里分「顺利过关 / 勉强过关」两种演法；时间流逝/好感达标为真条件），全拍走完自动推进宏观阶段；主页主线卡与任务面板「入门进程」显示当前拍，快照注入「当前节拍」行引导 AI 演这一拍；师尊线玩家快照注入本宗师尊特色一句，弟子线师父 NPC 的小传种子带本宗师尊特色（runNpcPersona）。② 文案润色替换：Gemini 回稿 01–60 按《文案润色_Gemini吩咐.md》编号逐条替换（第 51 条圆圆不满意现稿、跳过不换、保留原文待重拟，详见 BUILD_NOTES v45 条目修正记）（气泡台词/引导卡/任务面板/各面板空状态与说明/灵感兜底卡/设置说明/建角页/主线描述），占位符与代码表达式一律以源码现状为准、只采纳润色文字；第 50 条路线介绍落建角页路线选择处、第 35 条共用占位说明落仙府炼器/成就/契约三格下方。逐条对账与验证见 BUILD_NOTES 的 v45 条目。 */
/* ui44（2026-12-03）：v44 任务系统改造（圆圆定版口径）——① 日常/周常改走「剧情生成」：每日刷新先由固定表补位（source:local、面板标注「本地生成」），本文件新增副 API 第五件杂活 maybeGenerateDailyQuests/runQuestGeneration，照剧情上下文（engine.buildQuestGenMessages：近期剧情/当前地点/在场人物与门风/江湖传闻/玩家宗门与恩怨/口味引导/防重复清单）拟稿，合格者经 engine.applyGeneratedQuests 换上（source:ai）；副 API 不可用或解析失败则本地委托顶着（回落固定表）。触发点：state.advanceTime 挂钩、doTurn 落账后、renderHome、任务面板打开，均自带守卫。② 剧情委托软触发 maybeStoryQuest：doTurn 落账后新结识 NPC/新登记地点、江湖传闻落账后，各按门控（engine.storyQuestGate：同时只挂一条、至少隔两天）+ 四成机缘偶发一条，同走生成通道，挂 3 天过期、不接无罚。③ 接受度三信号记账：完成（engine.completeQuest）/ 点开（q-go 首次点击）/ 晾过期（engine.ensureQuests 清退时），只用于提示词软调频与面板一句话（engine.acceptProfileLine）——软调频不是硬锁：原设定口味默认放行，代码层不拦截任何一档；冷启动（尚无情欲向完成记录）时提示词注明「宿主偏好未明，先以事务向与情感向为主，情欲向暂缓」，有了意愿信号再逐步放开。主线任务与奖励结算口径不变。逐条口径与验证见 BUILD_NOTES 的 v44 条目。 */
/* ui42（2026-12-03）：v42 宗门档案全关联（圆圆点选「全关联，接成活的」）——档案原文（Gemini 撰、圆圆转交）落 data.js SECT_LORE（15 宗 × 6 字段逐字）+ SECT_FOES 对头表 + 45 样特产入物品目录（各带宗门 tag）；本文件新增：① 建角页门派档案预览（sectLoreHtml 整卡，选宗即展、下拉切换即时刷新，容器 #sect-lore-preview 在 index 建角表单内）；② 游戏内查档：地图页本宗山门卡加「宗门档案」钮（data-act="sect-lore"）→ openSectLore 弹窗整卡，散修旧档给提示不弹窗。其余 v42 逻辑在 data/engine/state：快照常驻注入本宗摘要（sectLoreDigest ≤180 字）+ 人物门风行、NPC 建卡/老档补分配宗门（pickNpcSect）、小传提示词补师门门风+功法种子（runNpcPersona）、赠礼宗门关联（engine.giftAffection：本宗特产 ×2 / 对头正向 ×0.5）、传闻上下文注入本宗江湖关系 + 对头清单（worldContextText）。另含 v42 追加：仙历长条右移避左栏（纯 style.css，见该段注释）。验收数据见 BUILD_NOTES 的 v42 条目。 */
/* ui41（2026-12-03）：v41 八宗山门图接入——JS 侧无逻辑改动：八图接入全在 data.js（SECT_HOME_IMG 补蜀山剑派 loc_shushan、烈阳宗 loc_lieyang、丹霞谷 loc_danxia、无极道宗 loc_wuji、血煞宗 loc_xuesha、蓬莱仙岛 loc_penglai、天机阁 loc_tianji、御兽山庄 loc_yushou，另补万花谷→既有专属图 loc_wanhua；十五宗弟子线山门口径全齐，详见 BUILD_NOTES 的 v41 条目）与新增 webp 素材；style.css 本轮无改动。其余逻辑与 ui40 一致。 */
/* ui40（2026-12-03）：v40 六图接入 + 全站素材薄膜总检——JS 侧无逻辑改动：六图接入全在 data.js（林类兜底 cat_lin；合欢宗/太虚门/幽冥殿弟子线山门 loc_hehuan/loc_taixu/loc_youmingdian；心魔劫场景 xinmo 只注册 XINMO_IMG 常量备用、无显示出口）与 style.css v40 段（引导横幅换 guide_banner.png、标题翻浅金并按新图空白区对位）；薄膜总检在素材层（全量复测 + 超线清洗）与接线层（box-shadow/矩形底色复查），口径与数据见 BUILD_NOTES 的 v40 条目。其余逻辑与 ui38 一致。 */
/* ui38（2026-12-03）：v38 全站「矩形薄膜」扫尾的 JS 侧 + 剧情页「重试本回合」——① 薄膜扫尾全在 style.css v38 段（.turn/.choice-btn/.btn-ok/.btn-cancel/.btn-enter/.quick-sq 的矩形 box-shadow 退役、改 drop-shadow），本文件无对应改动；② 新增重演钮：最新一条剧情正文回合（role=story）右上角、收藏星左侧挂「重试」小钮（.reroll-btn，ICO_REROLL 图标），显隐由纯函数 showReroll 判定（是最新正文回合 && 有快照 && lastTurnInput 非空——刚开局只有开局回合时 lastTurnInput 为空，不挂）；点击走 rerollTurn：popSnapshot 回滚 → 自动存档 → 用 lastTurnInput 原样重发 doTurn（不回填输入框），doTurn 会重新压一份等价快照并在成功后落账，栈深与一次正常发送一致、不重复落账（与 v33 offerRetry 的失败重试是两条路：那个管生成失败，这个管生成成功但不喜欢）；生成中钮置 disabled（syncRerollDisabled 在 doTurn 置位/复位 sending 后同步），rerollTurn 本身亦有 sending 守卫防连点。其余逻辑与 ui37 一致。 */
/* ui37（2026-12-03）：v37 定点修复——JS 侧两处标记改动：① 任务面板「系统委托」标题加专属类 sec-title-ling（仅此一条的 tab 小旗叠「令」字）；② 角色面板肖像行按钮组加包裹 .char-ava-btns（两钮成列对齐，见 style.css v37 段）；其余界面逻辑与 ui36 完全一致，本轮其余改动全在 style.css 与素材层（薄膜清洗 / 矩形阴影退役 / 时间条缩小 / 头像框微移 / 引导标题对位 / 任务横幅叠字）。 */
/* ui36（2026-12-03）：v36 抽奖真转盘——抽奖面板换圆圆自生转盘图（wheel.png，v18/v22 管线抠图 + 饱和度 ×0.8、金色往古金轻移，三背景 QA 存档 assets/ui/audit/wheel_audit.png）；8 扇区几何为原图实测（角度自正上方顺时针：红=UR、米金=SSR、竹青=SR、深玉=R，逐格起止/中心角见 BUILD_NOTES 的 v36 条目），WHEEL_SECTORS 写死在 spinWheel 上方。盘顶代码画 SVG 金水滴指针（盘转时按扫格节拍弹动），盘心白孔上叠「抽」字钮替代原「抽一次」大按钮。流程：点击先 drawLottery 抽定并立即落账+自动存档（动画只演结果，关面板/刷新不丢不重），再按结果稀有度在同色扇区里随机选格、转 5 圈减速停到该格（4.2s cubic-bezier(.12,.8,.08,1)，落点 ±格宽 30% 随机），停稳才揭晓文案；转中禁连点，prefers-reduced-motion 直接揭晓。费用/概率说明保留在盘下（id=lottery-hint，抽后原地刷新，不再整面板重开）。其余逻辑与 ui35 一致。 */
/* ui35（2026-12-03）：v35 三件套实图接入——界面逻辑与 ui34 完全一致，本轮只改 style.css、index.html 与素材：圆圆自生总表（时间长条卷轴 / 进入剧情宽玉牌 / 方形玉钮）已按 v18/v22 管线抠图加工（近白掩膜连通域清透 + 边缘带最近核心色去污染 + alpha 侵蚀 1px，三背景 QA 存档 assets/ui/audit/）；日期条退役 v27 的 CSS 近似卷轴、换 time_scroll.png 实图按自然比例（1024×152）定高，文字居中落在条身底面正中；进入剧情换 btn_enter_img.png 实图（196px 宽、自然比例定高），v27 的 CSS 莲花角花与「极乐」小印退役（图自带莲花与红印），按圆圆指定在牌右端红印上叠白色「仙」字（印面几何与字号口径见 BUILD_NOTES 的 v35 条目）；新/存方钮换 btn_square.png 实图（46px、两枚同图复用），方钮组右距随牌宽改 216px，与进入剧情同线的 v30 排位不变。 */
/* ui34（2026-12-03）：v34 定点修复（圆圆真机截图反馈）——界面逻辑与 ui33 完全一致，本轮只改 style.css、index.html 与素材：① 姓名铭牌图加宽 1.18 倍 + 55vw 封顶、文字左移对位写字区、境界行字号降到 .60rem 并收字距，「境界 · 宗门」末字不再被铭牌尖角吃掉；② 左侧栏底部留白 70px + 全栏均匀微压缩，系统钮合计上抬约 70px，不再被底部「新」钮压住标签；③ 任务卷轴 quest_scroll.png 重抠（撕边软 alpha 分级收紧、去白边污染更彻底，产物半透明像素占比 2.50%→0.71%、余下基本只剩 1px 抗锯齿轮廓）；④ 资源条改按框图自然比例定尺寸 150×28，不再纵向拉伸云纹。逐条口径与验证见 BUILD_NOTES 的 v34 条目。 */
/* ui33（2026-12-03）：v33 DeepSeek 代码审查修复（圆圆确认）——① doTurn 引用钉住（开头 const st = state，await 回来先验 state !== st 就整回合丢弃，catch 里也不许动新档的快照栈）；② 回合失败改带「重试本回合」钮的提示条（offerRetry），回滚/失败时把玩家输入回填输入框（undoTurn 回溯同样回填）；③ AI 摘要标签口径统一为 story 下标（前情提要（剧情第 A–B 条）），与水位线同一把尺；④ 主角换图（compressHeroImage）补存档引用钉住。其余修复在 engine.js（callLLM 60 秒超时 + 一次重试、快照注入收窄、结算块末尾锚定）与 state.js（存档剥离快照、story 2000 条硬上限、日志封顶、persistSaves 的 toast 兜底、ensureState 类型校验）。逐条实况与验证见 BUILD_NOTES 的 v33 条目。 */
/* ui32（2026-12-03）：v32 抽屉页与剧情页体检修复（Gemini 体检清单，圆圆转发）——① 字形图标全灭：抽屉关闭 ✕、剧情发送 ➤、回溯 ↩、重随 ↻、修正 ✎、删除 🗑、收藏 ☆★、结算 ✔✘、进程 ▶ 一律换内联细线 SVG（不依赖任何图标字体，缺字方框根除）；② 彩色 Emoji 清理：仙府九宫格改单字印章式字标、物品无图兜底改单字字标、剧情快捷钮与赠礼/登记/锁定等处 Emoji 全撤（清单与保留项见 BUILD_NOTES 的 v32 条目）；③ mc-go/guide-btn/dir-btn/si-buy/btn-send 弃左浅右深的按钮皮图，统一深玉底 #315F5D + 暖白字；④ openPanel 切抽屉时 #drawer-body 滚动归零；⑤ 任务页卷轴横幅换裁边图 banner_scroll_b（原图实体只占中段、上下大片透明，92px 盒里看着像空白）+「系统委托」标题行加账本小图标、括号注改小字注脚不再孤字换行；⑥ 仙府横幅图加 onerror 自隐（图加载失败时不再只剩一个空圆角框）；⑦ 系统页六个开关行改两段式（标题+开关一行、说明全宽一行），「AI 自动摘要」不再折行、说明不再被挤成竖条；⑧ 剧情页快捷钮行收紧（字号 .72rem、flex 均分收缩、容器内边距收窄），「没灵感了」不再贴边。 */
/* ui31（2026-12-03）：v31 五图接入——界面逻辑与 ui30 完全一致，本轮只改 style.css、index.html 与素材：圆圆自生的五张图（资源条框 res_frame / 灵石晶石 icon_stone / 任务宣纸卷轴 quest_scroll / 朱砂印框 seal_frame / 姓名铭牌 name_plate）已按 v18/v22 管线抠图加工并接线——主页姓名区晕染（.tb-user::before）停用、改铭牌实图作底（牌左端被头像框压住约 10px）；资源条换实图框 + 内腔半透明深玉垫、灵石图标换晶石实图，v27 的 L 形金角随旧背景一并退役；任务卡换宣纸卷轴整图作底（panel_bg 纸纹与 CSS 朱印退役），「主线」改朱砂字竖排写进实图印框内腔。几何实测与接线口径见 BUILD_NOTES 的 v31 条目。 */
/* ui30（2026-12-03）：v30 头像框实图接入 + 底部排位调整——界面逻辑与 ui29 完全一致，本轮只改 style.css 与素材：① 主页头像换圆圆自生的金云纹圆框实图（avatar_frame.png，抠图与内圆几何实测见 BUILD_NOTES 的 v30 条目），.tb-ava-wrap 放大到 88px，v27 的 CSS 齿环（.tb-ava-wrap::before）与顶部菱冠（::after 旧职）停用、框图改由 ::after 承载为最上层，头像 img 按内圆几何内嵌（圆心 49.95%/51.23%、直径 71.86%，CSS 放 73.5% 压边），「弟子/师尊」徽章挪到框图左下角外侧；② 底部「新/存」方钮按 Gemini 建议、圆圆在看的方案移走左下角，改到右下与「进入剧情」同线：[新][存][进入剧情] 整组 bottom:20px、右端 right:12px，方钮组右距 = 12+190+8 = 210px。系统面板内「新的开始」入口不动。 */
/* ui29（2026-12-03）：v29 三处定点修复（圆圆 15:21–15:29 截图反馈）——界面逻辑与 ui27 完全一致，本轮只改 style.css：① .rail-label 摘除 v27 自作主张加的四角 L 形金线，恢复 v26 素面小牌（半透明深玉底 + 1px 古金细边）；② 日期卷轴条左右边距对齐主页 12px 网格、金轴头收进条身内侧不再顶出屏边；③ .tb-user 晕染渐变淡出起点右移并加快收尾，「境界 · 宗门」整行压在实色段上不再被雾吃末字。 */
/* ui27（2026-12-03）：v27 主页按圆圆的概念图对齐 + 两条追加——① 顶部晕染按她对 v25 的反馈收窄：整幅宽的雾撤掉，晕染只做贴着头像+姓名的窄带（.tb-user::before 承载，高度与头像齐平、左实右透中段淡完，日期条与资源牌不在带内）；头像提精致（外圈金色齿纹环 + 顶部小金菱冠饰）。② 资源牌回弹 116×36、圆角改 11px 并补四角 L 形金线。③ 日期条改 CSS 近似卷轴（深玉牌身 + 古金描边 + 两端轴头；banner_scroll_a 实图为浅宣纸面 + 红流苏、比例拉不长，不用，详见 BUILD_NOTES 第 79 条）。④ 左侧栏标签牌在 v26 规则上原行再收细（深玉底加深 + 四角小金角）。⑤ 主线卷轴左加 CSS 朱印（.qt-tag 改朱砂印面、竖排「主线」）；系统000 球不在卷轴边上（独立定位在左下），本轮不碰。⑥ 进入剧情升级为概念图式大玉牌 190×64（古金双描边、两角莲花角花、右侧「极乐」小朱印、金字距 .18em）。⑦ 主页左下加两枚 44px 小方玉牌「新」「存」（圆圆 15:09 定案）：新 = 走原新游戏确认流、存 = 开系统抽屉并定位到存档管理区（绑定在 main.js）。⑧ 剧情页顶部地点横幅条 #story-banner 整条删除（与 v14 全屏地点背景同图重复、挤占阅读高度），peek 改挂背景层 + 点流内空白处（原有），全屏背景虚化/纸罩不变。其余逻辑与 ui26 一致 */
/* ui26（2026-12-03）：v26 微调——左侧栏标签精致度找回：v25 把 .rail-label 白底药丸改裸字后圆圆反馈圆钮整体没了精致度，本轮仅改 style.css 中 .rail-label 一条规则（半透明深玉底 + 1px 古金细描边 + 8px 小圆角的小牌，暖白字、字距 .16em、描边阴影减为极轻一层）；圆钮本体与未读红点定位不动。界面逻辑与 ui25 完全一致 */
/* ════════════════ 界面层 ════════════════ */
/* ui25（2026-12-03）：v25 主页视觉重构（圆圆转来的两份外部评审 + 她本人确认的方向）——除左侧 5 个圆形功能钮外，主页其余底板一律「轻、薄、透」：顶部人物区改半透明深玉水墨晕染底条（.top-wash 伪元素承载渐变、左实右淡、下沿 mask 渐隐），头像放大到 64px 作视觉锚点，仙历·地点取消独立药丸条、并入晕染条内 #home-date 一行（id 不变，renderHome 逻辑零改）；资源条弃 bar_frame 大图与金圆牌，改两条 108×34 细长扁平条（深玉半透底 + 1px 古金边，灵石图取物品图标池 sheet_cailiao-01 青色灵石格、欢愉用 icon_lotus，标签小字在图标旁、数值右对齐）；主线卡去白框/盾牌标/红结挂签，改半透明宣纸小卷轴（panel_bg 纸纹 + 暖白罩 + 不规则圆角），位置由 top:238px 下移到 bottom:182px 让出画面中段；「新游戏」「存档」主页钮撤除（.home-foot 整块删除，main.js 两处绑定同步摘除），新游戏入口移入系统面板「新的开始」区（#sys-new-game，确认文案与原主页钮一致，点后先关抽屉再 beginNewGame），存档管理本就在系统面板；进入剧情钮在 v20 横牌上精修（去两端回纹 SVG、去内细线，改 --pat 祥云暗纹极低透明压底 + 1px 古金边，160×56，金字字距 .12em）；左侧栏标签去白底药丸，改暖白字 + 深色描边阴影直置图标下方（未读红点逻辑不动）；主页字体审计：人名/主线/进入剧情走 --brush、副行/日期/资源/栏标签/主线描述显式走 --body（霞鹜文楷），标题类字距 .08–.12em，无一处落回系统黑体。本轮不新增生图，bar_frame/btn_enter/tag_hanging/tab_gold 等旧件文件留盘。其余逻辑与 ui24 一致 */
/* ui24（2026-12-03）：v24 没灵感按钮 + 名场面收藏（改进清单第 3、4 件，圆圆 14:11 拍板）——① 剧情页快捷钮行加「💡 没灵感了」：点击请副 API（未设副回退主）照近况（核心记忆的前情提要与未了线索/进行中任务/最近传闻/好感最高几位 NPC 与其近况/当前地点）想 3 张灵感卡（固定行格式「标题|钩子|建议行动」）；解析不足或无 API 时代码兜底拼卡（任务 1 + 最高好感 NPC 1 + 地点/传闻 1），永远 3 张不空手、无 API 时注明本地灵感；点卡只把「建议行动」填进输入框，不自动发送。② 名场面收藏：剧情正文回合右上角加小星收藏钮，按 story 条目稳定 id（sid，state.storySeq 分配、ensureState 迁移补齐）切换收藏/取消，落 state.scenes（{id, sid, date, loc, text, speaker}，上限 50 条、满了提示先删不自动删）；仙府面板加「名场面」画廊（封面走 locImgFile 取图链），点开弹窗读全文并可删除；随 state 序列化进存档，导出/导入天然跟随。其余逻辑与 ui23 一致 */
/* ui23（2026-12-03）：v23 NPC 来信（改进清单第 2 件，圆圆 14:11 拍板）——副 API 第四件杂活：时间推进落地后（state.advanceTime 挂钩，与江湖传闻同一处），从好感 ≥70 的已结识 NPC 里挑冷却已满（npc.lastLetterDay，距上封 ≥7 游戏日）的一位（每次推进最多 1 封、六成概率，没中下次再看），请副 API（未设副回退主）贴着他的小传口吻写一封 120–220 字的信（只写文本，不得替玩家做决定、不得承诺数值/物品）。落账存 state.letters（上限 30 封删最旧），更新该 NPC 冷却并在长期记忆记一行。展示：仙府面板「信匣」区（江湖传闻上方）倒序列出，未读红点与传闻共用主页仙府钮红点；点开一封在弹窗里读全文并可回信——回信由代码落账：记进该 NPC 的 memories、好感 +2（走 applyAffection 账本钳制），一封只能回一次。开关 settings.letters 默认开，全程静默（失败/无 API 不打扰，下次推进再试）。其余逻辑与 ui22 一致 */
/* ui22（2026-12-03）：v22 老按钮皮修复——界面逻辑与 ui21 完全一致，本轮只换图：sheet2 时代按钮皮的内部破洞（当年全局近白阈值抠图把浅色牌面也抠穿了）已逐张填补、btn_skin 奶油底已连通域抠透，CSS/HTML 引用全部改指 _a 版新文件（详见 BUILD_NOTES 第 74 条）。 */
/* ui21（2026-12-03）：v21 世界自运转·江湖传闻（改进清单第 1 件，圆圆 14:11 拍板）——时间单次推进 ≥3 天时（挂钩在 state.advanceTime 落地后），异步请副 API（未设副回退主）照世界现状（十五宗门阵营/主角身份境界声望/已结识人物/仙历/坊市品类）生成 2–3 条「类型|关联|文本」传闻；代码验价落账：类型白名单、人物关联必须是已结识 NPC、坊市关联必须是合法大类，不合格整条丢弃。合格者存 state.rumors（上限 30、未读标记），人物传闻同步记进该 NPC 的 memories，坊市传闻生成 7 天有效的价格风声（state.marketBuzz，shopPrice 叠加），长期记忆只记第一条防刷屏。展示：仙府面板「江湖传闻」区倒序列出、未读带红点、打开仙府即标已读；主页仙府钮有未读时带红点；快照注入最近 2 条供主 AI 自然提及。开关 settings.worldTurn 默认开，全程静默（失败/无 API 不打扰，下次推进再试）。其余逻辑与 ui20 一致 */
/* ui20（2026-12-03）：v20 热修轮（圆圆 14:15 截图反馈）——资源胶囊标签/数值拆分定位：renderHome 首次运行时把两条 .res-chip 的裸文本标签（灵石/欢愉）一次性包成 span.res-lab，配合 style.css v20 段把标签压到左侧金圆牌正中、数值留在框内空心区；胶囊整体缩小约两成（158×49→128×40）。其余界面逻辑与 ui19 一致（本轮另有 fx.js 粒子 delta-time 化与进入剧情按钮换横式玉牌，均在 fx/style 侧）。 */
/* ui19（2026-12-03）：v19 接入圆圆自生的 P7 分类兜底地点图五张（山/水/城/秘境/荒原 → assets/locations/cat_*.webp），data.js LOC_CAT_IMG 改指新图（林、谷暂借山图）；取图链路 locImgFile 未动，地图卡与剧情页背景自动生效。界面层逻辑与 ui18 一致，本轮改动全在 data/素材。 */
/* ui18（2026-12-03）：v18 接入圆圆自生的 batch3 五图——主页「进入剧情」金圆钮换 P1 玉牌图（竖排字叠玉面）、顶部资源胶囊换 P4 空心框（撤 v14 CSS 纸内衬 hack）、角色面板名牌换 P5 名卡横幅、物品分类兜底图标换 P2 九宫格裁片（data.js CAT_ICONS）、面板背景换 P6 纸纹（style.css v18 段）。界面层逻辑与 ui17 一致，本轮改动全在 CSS/data/素材。 */
/* ui17（2026-12-03）：v17 副 API 第二件杂活——新 NPC 人设润色：NPC 建卡成功的当回合，异步请副 API（未设副回退主）照其名字/身份/宗门/阵营/气质标签/喜好概要与初登场剧情片段，为他写一段 120–200 字人设小传存入卡片 persona 字段；同一人只写一次（在途标记防并发重复），失败静默、下次他再出场时重试，无 API 跳过，绝不阻塞剧情。注入侧只带近来在场者的小传进快照（engine.buildStateSnapshot，单条截断 220 字）；角色面板人物卡展示「小传」。设置开关 settings.npcPersona 默认开，关了不生成、已生成的保留。其余逻辑与 ui16 一致 */
/* ui16（2026-12-03）：v16 两件——① AI 自动摘要（IB 式前情提要）：原文窗口只带最近 14 条，老剧情滑出窗口前，攒够 8 条未摘要便异步请模型浓缩成一段「前情提要」存入核心记忆（水位线 memory.summarizedUpTo 防重复），玩家亲口说过的话与承诺不随窗口滑走而丢；调用走副 API，全程静默、失败不推进水位、下回合再试，设置里可关（关后退回纯规则流水账）。② 主/副 API 分工（定版「双模型分工」落地）：配置可标 主/副/未指定（settings.mainApiId/subApiId），剧情走主 API、摘要等杂活走副 API（未设副回退主），调用层统一经 engine.pickApi(role)。其余逻辑与 ui15 一致 */
/* ui15（2026-12-03）：v15 小修轮——主页 rail 删除「角色」钮（点头像开面板，间距重新均分）；名卡排版修复（境界行只写境界·宗门、身份改头像角上小徽记、两行均 nowrap 并按最窄屏核算宽度）与 CSS 美化（双层金线内框、头像双环金边）；「进入剧情」圆钮再下移至 bottom:38px；角色面板名牌文案缩为一行「姓名 · 宗门+身份」（去掉「坐镇XX峰」，所在地行已有）并按字数阶梯缩字号防溢出；主角肖像支持从手机选图（canvas 压缩 ≤512px、dataURL ≤约120KB，存 card.portraitCustom，优先级高于池子图，可恢复默认）；系统000 气泡改「默认沉默、双击才说话」（修正 v14 开关漏洞：renderHome 不再自动写气泡，单击只回弹、双击出句、4.5 秒自动淡出，orbTalk 为总静音）。其余逻辑与 ui14 一致 */
/* ui14（2026-12-03）：v14 玩法大轮——路线B 师尊线取代散修新建（开局金丹/长老身家/自名峰头）；动态本宗山门与师尊峰地图卡；宗门阵营展示；属性影响判定在角色/商城/抽奖/炼丹面板明示；地图改走 allLocations（固定 11 + 存档注册表）；剧情页地点全屏背景（无文字清晰/有文字渐变虚化，点横幅或流内空白处切换）；系统000 气泡触发修正（拖动结束绝不说话 + 合成鼠标事件加固 + 设置内静音开关）。其余逻辑与 ui13 一致 */
/* ui13（2026-12-03）：v13 引子换图——剧情横幅 fallback 改用圆圆自生的新山门图 intro_gate.webp。其余逻辑与 ui12 一致 */
/* ui12（2026-12-03）：v12 交互改动——十维属性可逐项单独重随且全部重随不限次数（移除 rerollLeft 上限）；补回单灵根/混沌灵根（品级表与 chips 联动：混沌=全系 8 属性自动全选并锁定）；快速开局品级池加混沌彩蛋（1/20）。其余逻辑与 ui11 一致 */
"use strict";

let settings = loadSettings();
let state = null;              // 当前游戏状态（null = 尚未建角）
let sending = false;
let currentStreamCtl = null;   // v57：进行中的主剧情流控制柄（停止钮经它中止；无流时为 null）
let pendingAttrs = null;
/* v85：按人设生成数值时同一次调用顺带回的起步境界建议（已按灵根区间钳过）：
   { lin, text, reason }；null = 还没建议过（建角用灵根默认映射） */
let pendingStartRealm = null;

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
function questDonePop(txt){
  const layer = $("#float-layer"); if(!layer) return;
  const el = document.createElement("div");
  el.className = "quest-done-pop";
  el.textContent = txt;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 2750);
}
function showFloats(list){
  if(window.FX) FX.burstAt(0.5, 0.42);
  list.forEach((s, i) => setTimeout(() => {
    if(/^任务《/.test(s)) questDonePop(s);
    else floatText(s, /好感|修为|获得|提升/.test(s) ? "" : (/灵石|欢愉/.test(s) ? "gold" : ""));
  }, i * 260));
}

/* ─────────── 视图切换 ─────────── */
/* v14：环境氛围按当前地点换（fx.js ⑥）——万花谷=花瓣 / 幽冥秘境=幽光孢子 /
   落霞坊市=暖灯火 / 云梦山=细雨 / 其余=灵光微尘；按地点分类兜底同理 */
function fxMoodNow(){
  if(!state || !state.card) return "gate";
  const loc = findLocation(state, state.location);
  const img = loc && loc.img, cat = loc && loc.cat;
  if(img === "loc_wanhua" || cat === "谷" || cat === "林") return "flora";
  if(img === "loc_youming" || cat === "秘境") return "nether";
  if(img === "loc_fangshi" || cat === "城") return "market";
  if(img === "loc_yunmeng" || cat === "水") return "rain";
  return "gate";
}
function fxSyncMood(){ try{ if(window.FX && FX.setMood) FX.setMood(fxMoodNow()); }catch(e){} }   /* v81：氛围层出岔绝不许带崩调用方的渲染（renderStory 的配色打标曾排在它后面） */
function showView(id){
  ["#view-home","#view-create","#view-story","#view-intro"].forEach(v => $(v).classList.add("hidden"));
  $(id).classList.remove("hidden");
  window.scrollTo(0,0);
  if(window.FX) FX.setScene(id === "#view-home" || id === "#view-intro" ? "home" : id === "#view-story" ? "story" : "other");
  fxSyncMood();
}

/* ─────────── 主界面 ─────────── */
/* v15：主角肖像显示优先级——用户自定义图（手机选图）> 头像池图 */
function heroPortrait(c){ return (c && (c.portraitCustom || c.portrait)) || ""; }
/* v79：NPC 头像显示优先级——玩家传的自定义图（npc.portraitCustom）> 头像池图；
   档案卡 / 剧情说话人行 / 契约 / 心声四处统一走这里，不再各读 n.portrait */
function npcPortrait(n){ return (n && (n.portraitCustom || n.portrait)) || ""; }
/* v15：手机选图 → canvas 等比压缩（最长边 512px）→ WebP/JPEG dataURL，
   逐档降质/缩尺寸把体积压进约 120KB（dataURL 字符数 ≈ 字节数 ×4/3，阈值取 160000） */
function compressHeroImage(file){
  const url = URL.createObjectURL(file);
  const img = new Image();
  const st = state;   /* v33：钉住选图那一刻的存档——图片异步读完时若已切档，不往新档写头像 */
  img.onload = () => {
    URL.revokeObjectURL(url);
    if(state !== st) return;
    const draw = (w, h) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.getContext("2d").drawImage(img, 0, 0, w, h); return cv; };
    const enc = (cv, q) => { let d = cv.toDataURL("image/webp", q); if(d.slice(0, 15) !== "data:image/webp") d = cv.toDataURL("image/jpeg", q); return d; };
    let tw = img.naturalWidth, th = img.naturalHeight;
    const s = Math.min(1, 512 / Math.max(tw, th)); tw = Math.max(1, Math.round(tw * s)); th = Math.max(1, Math.round(th * s));
    let cv = draw(tw, th), q = 0.85, data = enc(cv, q);
    while(data.length > 160000 && q > 0.45){ q -= 0.15; data = enc(cv, q); }
    while(data.length > 160000 && tw > 128 && th > 128){ tw = Math.round(tw * 0.75); th = Math.round(th * 0.75); cv = draw(tw, th); data = enc(cv, 0.8); }
    st.card.portraitCustom = data;
    saveToSlot("auto", st, "自动存档"); openPanel("char"); renderHome();
    toast("已换上你选的图");
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast("这张图读不了，换一张试试"); };
  img.src = url;
}
/* v79：NPC 自定义头像——与主角同管线（canvas 等比压缩 ≤512px、体积压进
   约 120KB），存 npc.portraitCustom（跟存档与导出走）；钉住选图那一刻的
   存档与 NPC id，异步读完时若已切档或该 NPC 已不在，不往别处写 */
function compressNpcImage(file, npcId){
  const url = URL.createObjectURL(file);
  const img = new Image();
  const st = state;
  img.onload = () => {
    URL.revokeObjectURL(url);
    if(state !== st || !st.npcs[npcId]) return;
    const draw = (w, h) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.getContext("2d").drawImage(img, 0, 0, w, h); return cv; };
    const enc = (cv, q) => { let d = cv.toDataURL("image/webp", q); if(d.slice(0, 15) !== "data:image/webp") d = cv.toDataURL("image/jpeg", q); return d; };
    let tw = img.naturalWidth, th = img.naturalHeight;
    const s = Math.min(1, 512 / Math.max(tw, th)); tw = Math.max(1, Math.round(tw * s)); th = Math.max(1, Math.round(th * s));
    let cv = draw(tw, th), q = 0.85, data = enc(cv, q);
    while(data.length > 160000 && q > 0.45){ q -= 0.15; data = enc(cv, q); }
    while(data.length > 160000 && tw > 128 && th > 128){ tw = Math.round(tw * 0.75); th = Math.round(th * 0.75); cv = draw(tw, th); data = enc(cv, 0.8); }
    st.npcs[npcId].portraitCustom = data;
    saveToSlot("auto", st, "自动存档"); openPanel("char");
    toast("已换上你选的图");
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast("这张图读不了，换一张试试"); };
  img.src = url;
}
/* v79：设置类底图传图（剧情自选 / 心魔劫自选共用一条管线）——相册选图 →
   canvas 等比压缩（长边 ≤1440px，比头像放宽）→ WebP/JPEG dataURL；体积
   压进约 900KB 字符（底图比头像大，但 settings 存 localStorage，不能无
   上限）；done(dataURL) 回调由调用方落盘 */
function compressBgImage(file, done){
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const draw = (w, h) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.getContext("2d").drawImage(img, 0, 0, w, h); return cv; };
    const enc = (cv, q) => { let d = cv.toDataURL("image/webp", q); if(d.slice(0, 15) !== "data:image/webp") d = cv.toDataURL("image/jpeg", q); return d; };
    let tw = img.naturalWidth, th = img.naturalHeight;
    const s = Math.min(1, 1440 / Math.max(tw, th)); tw = Math.max(1, Math.round(tw * s)); th = Math.max(1, Math.round(th * s));
    let cv = draw(tw, th), q = 0.85, data = enc(cv, q);
    while(data.length > 900000 && q > 0.4){ q -= 0.15; data = enc(cv, q); }
    while(data.length > 900000 && tw > 360 && th > 360){ tw = Math.round(tw * 0.75); th = Math.round(th * 0.75); cv = draw(tw, th); data = enc(cv, 0.8); }
    done(data);
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast("这张图读不了，换一张试试"); };
  img.src = url;
}
/* v79：现造一个 file 输入选一张图（用完即弃，同主角 pick-avatar 口径） */
function pickImageFile(done){
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = "image/*";
  inp.addEventListener("change", () => { const f = inp.files && inp.files[0]; if(f) done(f); });
  inp.click();
}
function renderHome(){
  /* v14：主页头像 = 主角肖像（按性别自头像池，存档持久化）；点头像开角色面板（只绑一次） */
  const avaEl = document.querySelector(".tb-avatar");
  if(avaEl && !renderHome._avaBound){
    renderHome._avaBound = true;
    avaEl.addEventListener("click", () => { if(state) openPanel("char"); });
  }
  if(avaEl && state && heroPortrait(state.card)) avaEl.src = heroPortrait(state.card);
  /* v20：资源胶囊把裸文本标签包成 span.res-lab（只拆一次），供 CSS 把标签定位到金圆牌上、数值留在框内 */
  if(!renderHome._chipSplit){
    renderHome._chipSplit = true;
    $$(".res-chip").forEach(ch => {
      for(const n of [...ch.childNodes]){
        if(n.nodeType === 3 && n.textContent.trim()){
          const lab = document.createElement("span");
          lab.className = "res-lab";
          lab.textContent = n.textContent.trim();
          ch.replaceChild(lab, n);
          break;
        }
      }
    });
  }
  if(!state){ $("#tb-name").textContent = "未建角"; const b0 = $("#tb-badge"); if(b0) b0.hidden = true; orbStageLine = ""; hideOrbBubble(); syncRumorDot(); return; }
  ensureState(state); ensureQuests(state);
  const c = state.card;
  $("#tb-name").textContent = c.name;
  /* v15：第二行只写「境界 · 宗门」（散修旧档写散修），身份改走头像角上的小徽记，不再挤进这一行 */
  $("#tb-realm").textContent = `${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]} · ${c.route === "rogue" ? "散修" : c.sect}`;
  const badge = $("#tb-badge");
  if(badge){
    const bt = c.route === "master" ? "师尊" : c.route === "rogue" ? "" : "弟子";
    badge.textContent = bt; badge.hidden = !bt;
  }
  $("#tb-stone").textContent = state.stone;
  $("#tb-joy").textContent = state.joy;
  $("#home-date").textContent = fmtTime(state.time) + " · " + state.location;
  const step = MAIN_QUEST_STEPS[state.questStep] || MAIN_QUEST_STEPS[MAIN_QUEST_STEPS.length-1];
  /* v45：入门节拍进行中时，主线卡显示当前拍（宏观步 · 拍名 + 拍说明）；无当前拍时照旧显示宏观步 */
  const cbHome = typeof currentBeat === "function" ? currentBeat(state) : null;
  $("#qt-title").textContent = cbHome ? `${step.title} · ${cbHome.beat.title}` : step.title;
  $("#qt-desc").textContent = cbHome ? cbHome.beat.desc : step.desc;
  /* v15 修正（v14 开关漏洞）：气泡改「默认沉默、双击才说话」——旧版在这里无条件把阶段
     台词写进气泡，orbTalk 开关只管点按台词，关了开关主页照样挂着字。现在 renderHome
     不再写气泡，只把阶段台词存进 orbStageLine 供双击光球时取用，并确保气泡处于隐藏态 */
  orbStageLine = {
    bind:"哟，总算来了。点「进入剧情」，本系统领你开局。",
    enter:"还愣着作甚？快去测灵根，队都排到山门第三棵松树下了。",
    master: c.route === "master" ? "收徒大典将近，各路新人的名册本系统都替你理妥了，单等你过目。" : "自荐会在即，去吧，本系统押你赢。",
    daily:"账我都记妥了。打坐、历练、撩……咳，结交同道，任你差遣。"
  }[state.stage] || "";
  hideOrbBubble();
  syncRumorDot();   /* v21：仙府钮未读传闻红点 */
  maybeGenerateDailyQuests(state);   /* v44：今日委托待生成时异步拟稿（自带守卫，无待办不打扰） */
}

/* ─────────── 系统000 小光球：可拖拽 + 点击回弹 ─────────── */
const SYS000_LINES = [
  "戳作甚？账目清清楚楚，半枚灵石也没贪你的。",
  "今日风和日丽，本系统破例好说话——过时不候。",
  "你的命格我瞧过：爱折腾，偏生命硬。",
  "有事进剧情，无事多吐纳。实在闲得慌……陪你闲扯两句？",
  "少戳两下，快把今日委托办妥，赏赐少不了你的。",
  "我在呢，一直都在。这话只说这一回。"
];
/* v15：气泡默认沉默——orbStageLine 由 renderHome 按当前阶段存好，双击光球时优先说它、
   无则抽随机池；showOrbBubble 显示后 4.5 秒自动淡出隐藏，hideOrbBubble 立即收起 */
let orbStageLine = "";
let orbBubbleTimer = 0;
function showOrbBubble(text){
  const el = $("#sys-bubble-txt"); if(!el || !text) return;
  el.textContent = text; el.classList.add("show");
  clearTimeout(orbBubbleTimer);
  orbBubbleTimer = setTimeout(hideOrbBubble, 4500);
}
function hideOrbBubble(){
  const el = $("#sys-bubble-txt"); if(!el) return;
  el.classList.remove("show");
  clearTimeout(orbBubbleTimer);
}
function initOrb(){
  const wrap = $("#sys-orb-wrap"), orb = $("#sys-orb");
  if(!wrap || !orb) return;
  const app = $("#app");
  const POS_KEY = "jlt_orb_pos_v1";
  /* 临时诊断：?debug=1 时在屏幕顶部显示小球的触摸事件日志 */
  const DBG = new URLSearchParams(location.search).has("debug");
  let dbgEl = null;
  function dbgLog(s){
    if(!DBG) return;
    if(!dbgEl){
      dbgEl = document.createElement("div");
      dbgEl.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:999;background:rgba(255,255,255,.93);font-size:11px;line-height:1.6;padding:6px 8px;color:#234;white-space:pre-wrap;word-break:break-all";
      document.body.appendChild(dbgEl);
    }
    dbgEl.textContent = (dbgEl.textContent ? dbgEl.textContent + "\n" : "") + s;
    dbgEl.textContent = dbgEl.textContent.split("\n").slice(-9).join("\n");
  }
  dbgLog("initOrb 已启动");
  /* 恢复上次拖到的位置 */
  try{
    const saved = JSON.parse(localStorage.getItem(POS_KEY) || "null");
    if(saved && typeof saved.x === "number"){
      wrap.style.left = saved.x + "px"; wrap.style.top = saved.y + "px"; wrap.style.bottom = "auto";
    }
  }catch(e){}
  /* 拖动：触摸事件为主（安卓 WebView 最稳），鼠标兜底。
     v14 触发修正：圆圆反馈「每次拖动它都一直在输出话」——原实现位移阈值仅 6px，
     且触摸结束后浏览器合成的 mousedown/mouseup 若迟于 500ms 守卫到达，会被误判成一次新点按。
     现在：位移阈值提到 10px；拖动结束打时间戳，其后 400ms 内的「点按」一律不算；
     合成鼠标事件抑制窗加长到 1000ms 且被抑制的 mousedown 连带吞掉配对的 mouseup。
     v15 再改交互（圆圆定版）：单击只回弹不出字，必须双击（两次真点按间隔 ≤300ms、
     各自位移都未过拖动阈值）才说一句——阶段台词优先、无则随机池，显示 4.5 秒自动
     淡出；settings.orbTalk 保留为总静音（关 = 双击也不出）。 */
  let drag = null, lastTouchEnd = 0, lastDragEnd = 0, suppressMouse = false, lastTapAt = 0;
  function dragStart(x, y, tgt){
    const wr = wrap.getBoundingClientRect(), ar = app.getBoundingClientRect();
    drag = { sx:x, sy:y, lx: wr.left - ar.left, ly: wr.top - ar.top, ar, moved:false };
    wrap.classList.add("dragging");
    dbgLog("touchstart " + Math.round(x) + "," + Math.round(y) + " 目标=" + (tgt || "?"));
  }
  function dragMove(x, y){
    if(!drag) return;
    const dx = x - drag.sx, dy = y - drag.sy;
    if(!drag.moved && Math.abs(dx) + Math.abs(dy) < 10) return;
    drag.moved = true;
    let nx = Math.max(2, Math.min(drag.lx + dx, drag.ar.width - 70));
    let ny = Math.max(2, Math.min(drag.ly + dy, drag.ar.height - 70));
    wrap.style.left = nx + "px"; wrap.style.top = ny + "px"; wrap.style.bottom = "auto";
  }
  function dragEnd(){
    if(!drag) return;
    const wasDrag = drag.moved;
    drag = null; wrap.classList.remove("dragging");
    dbgLog("touchend moved=" + wasDrag + " 位置=" + (wrap.style.left || "auto") + "," + (wrap.style.top || "auto"));
    if(wasDrag){
      lastDragEnd = Date.now();   // 拖动结束绝不说话，并拦下同一手势的尾随事件
      lastTapAt = 0;              // 拖动同时作废未完成的双击计数
      try{ localStorage.setItem(POS_KEY, JSON.stringify({ x: parseFloat(wrap.style.left) || 0, y: parseFloat(wrap.style.top) || 0 })); }catch(e){}
      return;
    }
    if(Date.now() - lastDragEnd < 400) return;   // 刚拖完 400ms 内的不算点按
    /* 真点按：回弹 + 粒子（单击到此为止，不出字） */
    orb.classList.remove("pop"); void orb.offsetWidth; orb.classList.add("pop");
    if(window.FX) FX.burstAt(0.22, 0.72);
    /* 双击判定：与上一次真点按间隔 ≤300ms 才触发台词（总静音关着则不出） */
    const nowTap = Date.now();
    if(nowTap - lastTapAt <= 300){
      lastTapAt = 0;
      if(settings.orbTalk !== false) showOrbBubble(orbStageLine || SYS000_LINES[Math.floor(Math.random() * SYS000_LINES.length)]);
    } else lastTapAt = nowTap;
  }
  wrap.addEventListener("contextmenu", e => e.preventDefault());
  wrap.addEventListener("touchstart", e => { dragStart(e.touches[0].clientX, e.touches[0].clientY, (e.target.id || e.target.className || e.target.tagName)); }, { passive:true });
  document.addEventListener("touchmove", e => { if(drag){ e.preventDefault(); dragMove(e.touches[0].clientX, e.touches[0].clientY); } }, { passive:false });
  document.addEventListener("touchend", () => { if(drag){ lastTouchEnd = Date.now(); dragEnd(); } });
  document.addEventListener("touchcancel", () => { dbgLog("touchcancel!"); drag = null; wrap.classList.remove("dragging"); });
  wrap.addEventListener("mousedown", e => { if(Date.now() - lastTouchEnd < 1000){ suppressMouse = true; return; } dragStart(e.clientX, e.clientY); });
  document.addEventListener("mousemove", e => { if(drag) dragMove(e.clientX, e.clientY); });
  document.addEventListener("mouseup", () => { if(suppressMouse){ suppressMouse = false; return; } if(drag) dragEnd(); });
}

/* ─────────── 开局过场（intro） ───────────
新游戏专属：山门图 → 仙山全景交叉淡入 + 缓慢推近，文字逐句点按推进，可跳过。
这只是开场白，不是剧情：不预设主控姓名/性别/门派（建角在过场之后），
系统000 在此不登场说话，只留「识海中有存在正在苏醒」的悬念，落点即主线「绑定系统000」。 */
const INTRO_LINES = [
"山在云上。云海尽头有一道门，门后，是另一个人间。",
"来人拾级而上。石阶很长，长到把来路都落在了身后。",
"风过松林，晨钟未响。空气里浮着极淡的灵光，像谁在暗处轻轻呼吸。",
"走到山门之前，脚步忽然一顿——有什么东西，在识海最深处动了一下。",
"不是风，也不是声响。是一个沉睡了不知多少年的存在，正缓缓睁开眼睛。",
"它还没有开口。可你知道，从这一刻起，这条路，不会再是一个人走了。"
];
function playIntro(onDone){
  showView("#view-intro");
  const view = $("#view-intro"), bgB = $(".intro-bg-b"), txt = $("#intro-text"), skipBtn = $("#intro-skip");
  const wash = $(".intro-wash"), bloom = $(".intro-bloom");
  const RM = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  /* 复位：清掉上一轮过场留下的转场状态 */
  view.classList.remove("bye");
  bgB.classList.remove("on");
  [wash, bloom].forEach(el => { if(el) el.classList.remove("go"); });
  txt.classList.remove("in", "out", "swap");
  let i = 0, fading = false, done = false, timer = 0;
  /* 第四句专属时刻（全程只触发一次）：换图溶解 + 光晕 wash + 苏醒光环 + 粒子小爆发 */
  const ignite = () => {
    bgB.classList.add("on"); // 山门图 → 仙山图：3s 柔和交叉淡入，两层都在 Ken Burns 漂移中溶合
    if(RM) return;
    [wash, bloom].forEach(el => { if(el){ void el.offsetWidth; el.classList.add("go"); } });
    if(window.FX) FX.burstAt(0.5, 0.44);
  };
  const render = first => {
    if(first){
      txt.classList.add("swap"); // 无过渡地就位，再柔和淡入（上浮 + 由虚到实）
      txt.textContent = INTRO_LINES[i];
      void txt.offsetWidth;
      txt.classList.remove("swap"); txt.classList.add("in");
      return;
    }
    if(RM){ txt.textContent = INTRO_LINES[i]; if(i >= 3) ignite(); return; } // 降级：直接切
    fading = true;
    txt.classList.remove("in"); txt.classList.add("out"); // 上一句：淡出 + 微沉 + 虚化
    timer = setTimeout(() => {
      txt.classList.add("swap");
      txt.textContent = INTRO_LINES[i];
      txt.classList.remove("out");
      void txt.offsetWidth;
      txt.classList.remove("swap"); txt.classList.add("in"); // 下一句：淡入 + 上浮 + 由虚到实
      if(i === 3) ignite();
      fading = false;
    }, 480);
  };
  const finish = () => {
    if(done) return; done = true;
    clearTimeout(timer);
    view.removeEventListener("click", next);
    skipBtn.removeEventListener("click", skip);
    if(RM){ if(onDone) onDone(); return; } // 降级：直接切视图
    view.classList.add("bye"); // 落幕：整层柔和淡出 + 极轻微放大，再切视图
    setTimeout(() => { view.classList.remove("bye"); if(onDone) onDone(); }, 840);
  };
  const next = () => { if(done || fading) return; if(i < INTRO_LINES.length - 1){ i++; render(false); } else finish(); };
  const skip = e => { e.stopPropagation(); finish(); };
  view.addEventListener("click", next);
  skipBtn.addEventListener("click", skip);
  render(true);
}
/* 开始新游戏：重置建角表单 → 先放过场 → 再进建角（读档/自动存档恢复不走这里） */
function beginNewGame(){
  state = null;
  const form = $("#create-form"); if(form) form.reset();
  $$("#chips-root-attr .chip").forEach(c => c.classList.remove("on"));
  $("#chips-root-attr").classList.remove("locked");
  const chips = $$("#chips-root-attr .chip"); if(chips[1]) chips[1].classList.add("on");
  rollAndRenderAttrs(readCardDraft());
  playIntro(() => showView("#view-create"));
}
/* 无 API 时的剧情页引导卡：不生成任何假剧情，只把玩家领到 API 设置（一局只放一张） */
function showApiGuide(){
  if(!state) return;
  if(!state.story.some(t => t.role === "guide")) state.story.push({ role:"guide", text:"" });
  renderStory();
}
/* v58：错误文本归一化——engine 的报错已是玩家可读中文，这里兜住浏览器原生
   的英文网络错误（TypeError: Failed to fetch 等），绝不把生英文甩给玩家 */
function turnErrText(e){
  if(!e) return "出了点岔子";
  if(e instanceof TypeError) return "网络请求失败：请检查网络是否通畅、接口地址是否正确";
  const m = e.message ? String(e.message) : String(e);
  return m || "出了点岔子";
}
/* v58：未接入模型时发送行动的拦截弹窗——一句话说清 + 一键直达 API 设置，
   取代旧版一闪而过的 toast（玩家容易错过、错过就只剩「点了没反应」） */
function openApiMissingPrompt(){
  openModal(`<h3 style="text-align:center">尚未接入模型</h3>
<p class="hint" style="margin-bottom:8px">此间剧情全凭你接上的模型随行随写——尚未接入时，行动发不出去。往「系统 → API 设置」填妥接口地址与密钥，归来便能开篇。</p>
<div class="m-actions stack"><button class="btn-cancel" data-close>先逛逛</button><button class="btn-ok" data-goto-api>去填 API 设置</button></div>`);
  $$("#modal [data-close]").forEach(b => b.addEventListener("click", closeModal));
  $$("#modal [data-goto-api]").forEach(b => b.addEventListener("click", () => { closeModal(); openPanel("system"); }));
}

/* ─────────── 建角 ─────────── */
function segValue(container){ const b = container.querySelector(".seg-btn.on"); return b ? b.dataset.v : ""; }
/* v42：宗门档案整卡 HTML（建角页预览与游戏内查档弹窗共用）——
   简介/立派特色/功法倾向/门风/特产/江湖关系六项全出，文本逐字取自 SECT_LORE */
function sectLoreHtml(sect){
  const L = SECT_LORE[sect];
  if(!L) return "";
  const camp = campOfSect(sect);
  return `<div class="lore-head"><span class="lore-name">${esc(sect)}</span>${camp ? `<span class="tag gold">${camp}阵营</span>` : ""}</div>` +
  `<p class="lore-intro">${esc(L.简介)}</p>` +
  `<div class="kv"><span>立派特色</span><b>${esc(L.特色)}</b></div>` +
  `<div class="kv"><span>功法倾向</span><b>${esc(L.功法)}</b></div>` +
  `<div class="kv"><span>门风</span><b>${esc(L.门风)}</b></div>` +
  `<div class="kv"><span>特产</span><b>${L.特产.map(esc).join("、")}</b></div>` +
  `<div class="kv"><span>江湖关系</span><b>${esc(L.关系)}</b></div>`;
}
function initCreate(){
  const sel = $("#sel-sect");
  sel.innerHTML = SECTS.map(s => `<option>${s}</option>`).join("");
  /* v42：门派档案预览——选中哪宗，下方即展示该宗档案（简介+特色+门风+特产），
     拜师之前先看清师门底细；切换下拉即时刷新 */
  const loreBox = $("#sect-lore-preview");
  const renderLore = () => { if(loreBox) loreBox.innerHTML = sectLoreHtml(sel.value); };
  sel.addEventListener("change", renderLore);
  renderLore();
  /* 分段控件 */
  $$(".seg").forEach(seg => {
    seg.addEventListener("click", e => {
      const btn = e.target.closest(".seg-btn"); if(!btn) return;
      seg.querySelectorAll(".seg-btn").forEach(b => b.classList.remove("on"));
      btn.classList.add("on");
      /* v14：弟子/师尊两条路线都要选宗门，门派行常显（旧版散修才隐藏） */
    });
  });
  /* 灵根属性 chips：数量受品级约束；混沌灵根 = 全系贯通，8 种属性全选且锁定不可改 */
  $("#chips-root-attr").addEventListener("click", e => {
    const chip = e.target.closest(".chip"); if(!chip) return;
    if($("#sel-root-grade").value === "混沌灵根"){ toast("混沌灵根全系贯通，灵根属性已全选锁定"); return; }
    const gradeCount = {"单灵根":1,"天灵根":1,"双灵根":2,"三灵根":3,"四灵根":4,"五灵根":5,"混沌灵根":8}[$("#sel-root-grade").value] || 2;
    const on = $$("#chips-root-attr .chip.on");
    if(!chip.classList.contains("on") && on.length >= gradeCount){ toast(`「${$("#sel-root-grade").value}」只能选 ${gradeCount} 种属性`); return; }
    chip.classList.toggle("on");
  });
  $("#sel-root-grade").addEventListener("change", () => {
    const g = $("#sel-root-grade").value;
    const gradeCount = {"单灵根":1,"天灵根":1,"双灵根":2,"三灵根":3,"四灵根":4,"五灵根":5,"混沌灵根":8}[g] || 2;
    const chipsRoot = $("#chips-root-attr");
    chipsRoot.classList.toggle("locked", g === "混沌灵根");
    if(g === "混沌灵根"){ $$("#chips-root-attr .chip").forEach(c => c.classList.add("on")); return; }
    $$("#chips-root-attr .chip.on").slice(gradeCount).forEach(c => c.classList.remove("on"));
    pendingStartRealm = null;   /* v85：换了灵根，旧的起步境界建议作废，回默认映射 */
    renderStartRealmLine();
  });
  $$("#chips-root-attr .chip")[1].classList.add("on"); // 默认：木
  rollAndRenderAttrs(readCardDraft());
  /* 全部重随：不限次数 */
  $("#btn-reroll").addEventListener("click", () => { rollAndRenderAttrs(readCardDraft()); });
  /* v72：按人设生成数值（一次性杂活调用，细则见文件头 ui72 注与 genAttrsFromPersona） */
  $("#btn-ai-attrs").addEventListener("click", genAttrsFromPersona);
  /* 单项重随：点属性行尾的小按钮，只重随这一项（不限次数） */
  $("#attr-grid").addEventListener("click", e => {
    const b = e.target.closest(".attr-reroll"); if(!b) return;
    rerollOneAttr(b.dataset.attr);
  });
  $("#btn-create-confirm").addEventListener("click", confirmCreate);
  $("#btn-quick-start").addEventListener("click", quickStart);
  $("#create-back").addEventListener("click", () => { renderHome(); showView("#view-home"); });
}
function readCardDraft(){
  const f = $("#create-form");
  const route = segValue($("#seg-route")) || "disciple";
  const ageRaw = f.age ? String(f.age.value).trim() : "";
  const ageNum = ageRaw === "" ? null : Math.round(Number(ageRaw));
  return {
    name: f.name.value.trim(),
    /* v85：年龄完全自定义——填多少存多少（不设默认、不拦截），留空/非法 = null（不显示年龄行） */
    age: Number.isFinite(ageNum) ? ageNum : null,
    route,
    sect: $("#sel-sect").value,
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
    triggers: f.triggers.value,
    persona: f.persona.value.slice(0, PERSONA_MAX)   // v71：主控人设（长文本域；maxlength 已把住，slice 再兜一层）
  };
}
function renderAttrs(){
  $("#attr-grid").innerHTML = ATTR_NAMES.map(n =>
    `<div class="attr-item"><span class="an">${n}</span><span class="attr-bar"><i style="width:${pendingAttrs[n]}%"></i></span><span class="av">${pendingAttrs[n]}</span><button type="button" class="attr-reroll" data-attr="${n}" title="单独重随「${n}」（不限次数）">${ICO_REROLL}</button></div>`).join("");
  renderStartRealmLine();
}
/* v85：起步境界在建角确认环节可见——有 AI 建议显建议与理由（注明已按灵根
   区间校准），没有就显灵根默认映射；师尊线不走此逻辑（金丹初期，另行说明） */
function renderStartRealmLine(){
  const el = $("#start-realm-line");
  if(!el) return;
  let draft = null;
  try{ draft = readCardDraft(); }catch(e){}
  if(!draft){ el.textContent = ""; return; }
  if(draft.route === "master"){ el.textContent = "起步境界：金丹初期（师尊线）"; return; }
  if(pendingStartRealm){
    el.textContent = `起步境界：${pendingStartRealm.text}（按人设建议${pendingStartRealm.reason ? "——" + pendingStartRealm.reason : ""}；已按灵根区间校准${pendingStartRealm.clampedFrom ? "，原建议 " + pendingStartRealm.clampedFrom + " 超出区间，已夹回" : ""}）`;
  } else {
    el.textContent = `起步境界：${realmTextOfLin(startRealmDefault(draft.rootGrade))}（按灵根默认；点「按人设生成数值」可请 AI 结合人设家世师承另给建议）`;
  }
}
function rollAndRenderAttrs(draft){
  pendingAttrs = rollAttributes(draft);
  renderAttrs();
}
/* 单项重随：用同一套 rollAttributes 规则（data.js）整表掷一次、只取该项，
   取值范围与联动基准（品级/敏感度/体型/羞耻感）和整表重随完全一致，数值规则零改动 */
function rerollOneAttr(n){
  const fresh = rollAttributes(readCardDraft());
  if(!pendingAttrs) pendingAttrs = fresh; else pendingAttrs[n] = fresh[n];
  renderAttrs();
}
/* ─────────── v72 按人设生成数值 · v75 抢修 ───────────
   玩家写完主控人设后亲手点一次：请副 API（无副回落主）读人设给十维定数，
   替代纯随机掷骰——只是定个底子，落值后逐项重随/全部重随照旧。
   区间与解析在 data.attrBandsFor / engine.buildAttrGenMessages /
   engine.parseAiAttrs：回值逐项 clamp 进与掷骰同源的区间才准落控件。
   v75 抢修（根因见文件头 ui75 注）：maxTokens 1000 防推理截断；content 为空
   时对 reasoning_content 再抠一遍；第一次失败自动换线重试一次（另一口径，
   或同线降温），两次都失败才 toast 并写明两次各自的原因——绝不静默。
   失败绝不动 pendingAttrs：没写人设先提示、没配 API 走引导弹窗；
   生成中忙碌态防连点（同步守卫 + disabled），任何出口都放开。 */
let aiAttrsBusy = false;
async function genAttrsFromPersona(){
  if(aiAttrsBusy) return;
  const draft = readCardDraft();
  const src = personaSourceText(draft);
  if(!src){ toast("先写一点主控人设（或填上外貌、触发偏好），AI 才有据可依", 3000); return; }
  if(!hasSubApi(settings)){ openApiMissingPrompt(); return; }
  const btn = $("#btn-ai-attrs");
  aiAttrsBusy = true;
  if(btn){ btn.disabled = true; btn.textContent = "推演中…"; }
  const msgs = buildAttrGenMessages(draft, src);
  const sub = pickApi(settings, "sub"), main = pickApi(settings, "main");
  const twoLines = !!(sub && main && sub.id !== main.id);
  /* 一次尝试：指定配置发定数请求；正文先抠、正文空/抠不出再对推理内容抠。
     返回 { got } 或 { why }（why 已是玩家可读的原因） */
  const attempt = async (profile, temperature) => {
    let r;
    try{
      r = await callLLM(settings, msgs, "sub", { maxTokens: 1000, temperature, profile, returnFull: true, allowReasoning: true });
    }catch(e){ return { why: turnErrText(e) }; }
    let got = parseAiAttrs(r && r.text, draft);
    if(!got && r && r.reasoning) got = parseAiAttrs(r.reasoning, draft);
    /* v85：同一次回文顺带抠起步境界建议（弟子线才问、才收） */
    let sr = null;
    if(draft.route === "disciple"){
      sr = parseAiStartRealm(r && r.text, draft);
      if(!sr && r && r.reasoning) sr = parseAiStartRealm(r.reasoning, draft);
    }
    return got ? { got, sr } : { why: "没读出数值（接口回了内容，但里面认不出十维数值）" };
  };
  const land = (got, sr) => {
    if(!pendingAttrs) pendingAttrs = rollAttributes(draft);
    Object.assign(pendingAttrs, got);
    if(sr) pendingStartRealm = sr;   /* 没给建议不清空旧建议之外的任何东西：保持 null 即走默认映射 */
    renderAttrs();
    const grid = $("#attr-grid");
    if(grid && grid.classList){ grid.classList.remove("attr-flash"); void grid.offsetWidth; grid.classList.add("attr-flash"); setTimeout(() => grid.classList.remove("attr-flash"), 1400); }
  };
  try{
    const first = await attempt(sub, 0.4);
    if(first.got){ land(first.got, first.sr); toast("已按人设生成数值——哪项不合意，点它行尾的小钮还能逐项重随", 3000); return; }
    const second = twoLines ? await attempt(main, 0.4) : await attempt(sub, 0.2);
    if(second.got){ land(second.got, second.sr); toast("已按人设生成数值（换了条线才推演出来）——哪项不合意，点它行尾的小钮还能逐项重随", 3200); return; }
    toast("这次数值没推演出来——头一次（" + (twoLines ? "副线" : "这条线") + "）：" + first.why
      + "；再试（" + (twoLines ? "主线" : "同线降温") + "）：" + second.why + "。原有数值没动，可以再点一次", 5200);
  }finally{
    aiAttrsBusy = false;
    if(btn){ btn.disabled = false; btn.textContent = "按人设生成数值"; }
  }
}
function startGame(card){
  card.attrs = pendingAttrs || rollAttributes(card);
  /* v85：起步境界建议落卡（弟子线；newGameState 据此定 realmIdx/stageIdx，
     没建议时它自己走默认映射）；年龄已在 readCardDraft 落 card.age */
  if(card.route === "disciple" && pendingStartRealm){ card.startRealmLin = pendingStartRealm.lin; card.startRealmReason = pendingStartRealm.reason || ""; }
  pendingStartRealm = null;
  if(card.route === "master"){
    /* 师尊线开局身家：声望按宗门长老给（60~85）；峰头以名字后两字命名，存进卡供地图/快照/面板共用。
       境界（金丹初期）与灵石（5000）在 newGameState 里按路线给。 */
    card.attrs["声望"] = Math.round(60 + Math.random() * 25);
    if(!card.peak) card.peak = (card.name.length >= 2 ? card.name.slice(-2) : card.name) + "峰";
  }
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
  let grade = pick(["天灵根","双灵根","双灵根","三灵根","三灵根","四灵根","五灵根"]);
  if(Math.random() < 0.05) grade = "混沌灵根"; // 彩蛋：1/20 概率传说级混沌灵根（全系贯通，属性 chips 全取 8 种）
  const n = {"单灵根":1,"天灵根":1,"双灵根":2,"三灵根":3,"四灵根":4,"五灵根":5,"混沌灵根":8}[grade];
  const pool = ["金","木","水","火","土","雷","冰","风"], attrs = [];
  while(attrs.length < n) { const a = pick(pool); if(!attrs.includes(a)) attrs.push(a); }
  const route = Math.random() < 0.3 ? "master" : "disciple";   // v14：快速开局路线池 = 弟子/师尊（散修已下线）
  const card = {
    name: pick(["林","苏","沈","江","叶","楚"]) + pick(["晚舟","青崖","听澜","南乔","既白","疏桐","明棠","扶光"]),
    route, sect: pick(SECTS),
    race: pick(["人族","人族","人族","妖族","灵族","半妖"]),
    rootGrade: grade, rootAttr: attrs,
    physique: pick(["凡体","纯阳之体","玄阴之体","玲珑体","剑骨天成","药灵体"]),
    sex: pick(["女","男"]), orientation: "无所谓",
    bodyType: pick(["纤细","匀称","丰盈","健美"]),
    appearance: "（快速开局随机生成，可在心中自行为 TA 描摹）",
    sensitivity: pick(["低","中","高"]), shame: pick(["低","中","高"]), stamina: pick(["弱","中","强"]),
    triggers: "",
    persona: ""   // v71：快速开局主控人设留空，不拦；日后在角色面板补写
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
if(!hasApi(settings)){ showApiGuide(); return;}
return maybePlayOpening();
}
/* v76：开局首幕待发判定——没落开场标记、且剧情流里还没有任何真实回合
   （玩家言行/剧情正文一条都没有）。失败 note、引导卡条目不算真实回合：
   开场失败后仍可补发；玩家先自己开了口（有了真实回合）则永不补演 */
function openingPending(st){
if(!st || st.openingPlayed) return false;
if(!Array.isArray(st.story)) return false;
return !st.story.some(t => t && (t.role === "player" || t.role === "story"));
}
/* v76：开局首幕发起——新角色第一次进剧情时不等玩家开口，代码侧以开场指令
   （engine.openingDirectiveFor，玩家不可见原文）走 doTurn 的 isOpening 通道
   发起一整场入门记/立峰记。没配 API 先不出：标记不落，配好后第一次进剧情
   再补触发（enterStory 的无 API 分支在本函数之前已 return，此处再兜一层） */
function maybePlayOpening(){
if(sending || !state) return null;
if(!hasApi(settings)) return null;
if(!openingPending(state)) return null;
const directive = openingDirectiveFor(state);
if(!directive) return null;
return doTurn(directive, true);
}
/* v38：最新剧情正文回合（role=story）的下标与重演钮显隐判定——抽成纯函数，
   供渲染调用与 Node 逻辑断言共用同一份代码（断言见 BUILD_NOTES 的 v38 条目）。
   v60 紧急修复：这三个函数自 v38 起一直误嵌在 renderStory 函数体内（函数级作用域），
   renderStory 内部调用没事，但 doTurn 在置位/复位 sending 后调用的 syncRerollDisabled
   够不着它——真机 v59 发送回合在发请求前就被 ReferenceError 打断（报错原文
   「syncRerollDisabled is not defined」，且 v57 时代该异常被旧失败路径吞掉、
   表现为无字无报错）。现按 v38 本意提升到文件顶层：定义内容一字未改，
   renderStory 与 doTurn 共用同一份。冒烟测试见 test/smoke.test.js。 */
function lastStoryIndex(st){
let idx = -1;
if(st && Array.isArray(st.story)) st.story.forEach((t, i) => { if(t.role === "story") idx = i; });
return idx;
}
function showReroll(idx){
return !!state && idx >= 0 && idx === lastStoryIndex(state)
&& Array.isArray(state.snapshots) && state.snapshots.length > 0 && !!lastTurnInput;
}
function syncRerollDisabled(){
$$("#story-feed .reroll-btn").forEach(b => { b.disabled = sending; });
}
/* ─────────── v77：剧情流滚动定位 ───────────
   病灶：renderStory 此前每次渲染都把 feed 无条件拽到底，回合落账后玩家
   落在最后一个字上，要自己往前翻找本回合正文的开头。口径分三段：
   生成中——贴底才跟随（feedNearBottom），玩家上翻回看就不打扰；
   落账后——positionFeedAtTurn 把视口平滑定位到本回合新正文的开头；
   失败时——不定位正文头，只把失败注记最小滚动送进视口。
   初始打开存档的定位不在此列：renderStory 默认仍落底（见其 opts）。 */
const STREAM_FOLLOW_PX = 120;   /* 流式跟随阈值：距底在此以内算「贴底」，跟随尾部 */
const TURN_ANCHOR_GAP = 12;     /* 落账定位时，新正文顶部停在阅读区顶部之下的小间隙（px） */
function feedNearBottom(feed){
if(!feed) return false;
return (feed.scrollHeight - feed.scrollTop - feed.clientHeight) <= STREAM_FOLLOW_PX;
}
/* 按条目 sid 在 feed 里找它渲染出的 .turn 元素——正文回合的收藏钮带
   data-sid（renderStory 渲染时落），closest 回到回合外框 */
function feedTurnEl(feed, entry){
if(!feed || !entry || typeof entry.sid !== "number" || typeof feed.querySelector !== "function") return null;
const btn = feed.querySelector('.fav-btn[data-sid="' + entry.sid + '"]');
if(!btn || typeof btn.closest !== "function") return null;
return btn.closest(".turn");
}
/* 纯函数：由 feed 与目标元素的视口几何算落账定位的 scrollTop。
   元素顶部（内容坐标）= 两 rect 的 top 差 + 当前 scrollTop；目标 = 顶部
   再让出 TURN_ANCHOR_GAP。正文短、开头与底部本就同屏时，目标不小于
   最大滚动量 → atBottom（直落底部、不做无谓跳动）。几何取不到回 null。 */
function turnScrollTarget(feed, el){
if(!feed || !el || typeof el.getBoundingClientRect !== "function" || typeof feed.getBoundingClientRect !== "function") return null;
const fr = feed.getBoundingClientRect(), er = el.getBoundingClientRect();
if(!fr || !er) return null;
const turnTop = er.top - fr.top + feed.scrollTop;
const maxScroll = Math.max(0, feed.scrollHeight - feed.clientHeight);
const target = turnTop - TURN_ANCHOR_GAP;
if(target >= maxScroll) return { top: maxScroll, atBottom: true };
return { top: Math.max(0, target), atBottom: false };
}
/* 落账定位：平滑滚到本回合新正文的开头（选项在其后同流出现、不是定位点）；
   atBottom 时直接落底。找不到元素/几何就静默不滚——定位是锦上添花，
   绝不许反过来把落账路径带崩。老 WebView 无 scrollTo 时直设 scrollTop。 */
function positionFeedAtTurn(entry){
try{
const feed = $("#story-feed"); if(!feed) return false;
const el = feedTurnEl(feed, entry); if(!el) return false;
const r = turnScrollTarget(feed, el); if(!r) return false;
if(r.atBottom){ feed.scrollTop = r.top; return true; }
if(typeof feed.scrollTo === "function") feed.scrollTo({ top: r.top, behavior: "smooth" });
else feed.scrollTop = r.top;
return true;
}catch(e){ return false; }
}
/* 失败注记入视口：失败回合不做正文头定位，但刚落的那条失败注记（流内
   最后一个 .note-turn）要看得见——只做最小滚动：注记下沿超出视口就往下
   滚到刚好露出，已在视口内一寸不动；注记在上方（玩家停在更下边）同理上滚。 */
function ensureFeedNoteVisible(){
try{
const feed = $("#story-feed");
if(!feed || typeof feed.querySelectorAll !== "function" || typeof feed.getBoundingClientRect !== "function") return;
const notes = feed.querySelectorAll(".note-turn");
if(!notes || !notes.length) return;
const el = notes[notes.length - 1];
if(!el || typeof el.getBoundingClientRect !== "function") return;
const fr = feed.getBoundingClientRect(), er = el.getBoundingClientRect();
if(!fr || !er) return;
const MARGIN = 8;
const maxScroll = Math.max(0, feed.scrollHeight - feed.clientHeight);
if(er.bottom > fr.bottom - MARGIN){
feed.scrollTop = Math.min(feed.scrollTop + (er.bottom - (fr.bottom - MARGIN)), maxScroll);
}else if(er.top < fr.top + MARGIN){
feed.scrollTop = Math.max(0, feed.scrollTop - (fr.top + MARGIN - er.top));
}
}catch(e){ /* 注记滚动只是可见性兜底，失败静默 */ }
}
/* 剧情段落：以「NPC名：」开头的段落渲染为带头像的说话人行，其余为普通叙述段 */
function renderStoryPara(p){
const m = p.match(/^([^：:\n]{1,10})：(.*)$/s);
if(m){
const npc = Object.values(state.npcs).find(n => n.name === m[1].trim());
if(npc && npcPortrait(npc)) return `<div class="speak"><img class="sp-ava" src="${npcPortrait(npc)}" alt=""><div class="sp-main"><div class="sp-name">${esc(npc.name)}</div><p>${esc(m[2])}</p></div></div>`;
}
return `<p>${renderProseHTML(p)}</p>`;
}
/* v62 酒馆式分色（只在剧情页阅读流生效，分色规则挂 .story-feed，见 style.css v62 段）：
   段落先按方头括号段切开——那是系统000 的插话，染赭金（.pc-sys）；其余文字再按
   引号对切分，引号内台词染黛色（.pc-q）。引号配对失败（落单引号）就整段正文色，
   任何异常都退回整段 esc，绝不让分色把渲染弄崩。括号标记用 data.js 的 LB/RB 拼接，
   不在源码直写（工具链会吞直写的标记段落，见 BUILD_NOTES 技术备注）。 */
function colorizeQuotes(text){
const PAIRS = { "\u300C": "\u300D", "\u300E": "\u300F", "\u201C": "\u201D", "\"": "\"" };
let out = "", buf = "", i = 0;
const flush = () => { if(buf){ out += esc(buf); buf = ""; } };
while(i < text.length){
const close = PAIRS[text[i]];
if(close){
const j = text.indexOf(close, i + 1);
if(j > i){ flush(); out += `<span class="pc-q">${esc(text.slice(i, j + 1))}</span>`; i = j + 1; continue; }
}
buf += text[i]; i++;
}
flush();
return out;
}
function renderProseHTML(p){
try{
const s = String(p);
const re = new RegExp("(" + LB + "[^" + LB + RB + "]*" + RB + ")", "g");
let html = s.split(re).map(part =>
(part.startsWith(LB) && part.endsWith(RB)) ? `<span class="pc-sys">${esc(part)}</span>` : colorizeQuotes(part)
).join("");
/* v63 首字放大（参照图口径）：段首第一个汉字包 .pc-drop 放大——仅当段首
   本身就是汉字时才包；以【开头的系统段、引号/标点/数字开头的段一律跳过
   （不放大标点）。合格时成品 HTML 必以该字原文开头（非系统段、非引号起头
   ⇒ 首段是纯文本、esc 不改汉字），直接在头部包一层 span，伤不到结构 */
const cp0 = s.codePointAt(0);
if(cp0 >= 0x4E00 && cp0 <= 0x9FFF && html.startsWith(s.charAt(0))){
html = `<span class="pc-drop">${s.charAt(0)}</span>` + html.slice(1);
}
return html;
}catch(e){ return esc(p); }
}
/* v14：剧情页地点背景的「偷看原图」状态（点流内空白处/点背景层切换；换地点自动复位）
   v27：顶部地点横幅条（#story-banner）整条删除——与全屏背景同图重复、还挤占阅读
   高度；peek 入口迁到背景层本身 + 原有的点流内空白处，两处都在，不丢功能 */
let storyBgPeek = false, storyBgLoc = "";
/* v87：阅读区字体颜色——把 settings.fontBody/fontSay 以 CSS 变量写到剧情
   feed 元素（#story-feed，与 xinmo-dark 打标同一个元素）上；style.css 非
   心魔的正文/台词规则读 var(--ink-body/--ink-say) 并带现行色兜底，空值
   removeProperty 即回落默认。心魔深色段是显式色、不读变量，劫中照旧 */
function applyFontInk(){
const feedInkEl = $("#story-feed");
if(!feedInkEl || !feedInkEl.style || typeof feedInkEl.style.setProperty !== "function") return;
const fb = settings && settings.fontBody, fs = settings && settings.fontSay;
if(fb) feedInkEl.style.setProperty("--ink-body", fb); else feedInkEl.style.removeProperty("--ink-body");
if(fs) feedInkEl.style.setProperty("--ink-say", fs); else feedInkEl.style.removeProperty("--ink-say");
}
function renderStory(opts){
if(!state) return;
$("#story-loc").textContent = state.location;
$("#story-time").textContent = fmtTime(state.time) + ` · 第 ${state.turn} 回合`;
/* v81：深色配色打标前置 + 幂等（根因见文件头 ui81 注）——唯一事实源
   inXinmo 只在此读一次 state.xinmo.active；view 的 paper-on/xinmo-on 与
   feed 的 xinmo-dark 一律先无条件撤除、再按当下状态加回，且赶在底图
   切换与 fxSyncMood 之前落定。此前打标点在本函数后段、与底图段两处
   各读一次状态，任一次渲染没跑完，上一劫的 xinmo-dark 就残留在 feed
   上：劫毕底图回了纸面、正文仍是暖白（圆圆真机截图实锤）。 */
const inXinmo = !!(state.xinmo && state.xinmo.active);
const paperOn = !inXinmo;
const viewEl = $("#view-story");
if(viewEl){ viewEl.classList.remove("xinmo-on", "paper-on"); viewEl.classList.add(inXinmo ? "xinmo-on" : "paper-on"); }
const feedMarkEl = $("#story-feed");
if(feedMarkEl){ feedMarkEl.classList.remove("xinmo-dark"); if(inXinmo) feedMarkEl.classList.add("xinmo-dark"); }
/* v87：字体颜色变量与打标同点落定（同一元素、幂等） */
applyFontInk();
/* v14 地点全屏背景（无专属图/分类图时按分类兜底，再无则回退主背景）；
   无剧情文字时清晰呈现，有文字呈现/输出中则渐变虚化；点背景可切换偷看原图 */
const bgWrap = $("#story-bg-wrap"), bgEl = $("#story-bg");
if(bgWrap && bgEl){
if(storyBgLoc !== state.location){ storyBgLoc = state.location; storyBgPeek = false; }
/* v50：心魔劫进行中，剧情页背景强制换心魔图（压过节日图与地点图）；劫毕自动恢复 */
/* v62：底图改专用纸面图——不再按地点/节日换图、不再模糊罩雾；纸面一/二由
   settings.storyBg 决定，类名 paper/paper1/paper2 挂在 bgWrap 上、图在 style.css
   里给（CSS 相对路径对 game/assets/）。
   v78：心魔劫进行中改深色阅读——强制心魔图 xinmo2 清晰全幅（不糊化、不罩
   雾，与 v66「全显示、无渐变」同口径），wrap 挂 xinmo 类；配色翻深色版靠
   下方 view/feed 的 xinmo-on / xinmo-dark 标（style.css v78 段），版式与
   平时完全一致；劫毕自动回到纸面。v50 起的「心魔图 + .blurred 虚化」老
   口径至此退役（blurred 类在剧情页再无 JS 入口）。
   v79：纸面二退役——settings.storyBg 改 纸面一 / 自选：自选没传图默认
   梅枝图（STORY_BG3）、传了用 settings.customStoryBg，均内联挂图、版式
   走 paper1 口径；劫中底图也可自选（settings.customXinmoBg 替 xinmo2）。
   下方 v63 段注里「纸面二」云云为当年口径，类名 pf2/pf2w 自本轮恒不打。 */
const xinmoOn = inXinmo;   /* v81：与开头打标共用同一事实源，不再各读一次 */
if(xinmoOn){
/* v79：劫中底图可自选——settings.customXinmoBg 传了就用玩家的图当劫境
   底（v78 深色配色照常套用），没传用默认 xinmo2 */
bgEl.style.backgroundImage = `url("${settings.customXinmoBg || (ASSET_LOC + XINMO_IMG + ".webp")}")`;
bgWrap.classList.remove("paper", "paper1", "paper2", "blurred");
bgWrap.classList.add("xinmo");
}else{
/* v79：底图二选——纸面一（图走 CSS .paper1）/ 自选（内联挂图：玩家传的
   settings.customStoryBg，没传默认梅枝图 STORY_BG3）；自选版式走纸面一
   口径（paper1 类只管版式、图以内联为准——内联样式压过 .paper1 的 CSS
   图）。纸面二退役：paper2 类不再挂，story_bg2.webp 文件保留、代码不
   再引用 */
const customBg = settings.storyBg === 2 ? (settings.customStoryBg || STORY_BG3) : "";
bgEl.style.backgroundImage = customBg ? `url("${customBg}")` : "";
bgWrap.classList.remove("blurred", "xinmo");
bgWrap.classList.add("paper");
bgWrap.classList.add("paper1");
bgWrap.classList.remove("paper2");
}
if(!renderStory._bgBound){
renderStory._bgBound = true;
const togglePeek = () => { storyBgPeek = !storyBgPeek; renderStory(); };
bgWrap.addEventListener("click", togglePeek);
const feedEl = $("#story-feed");
if(feedEl) feedEl.addEventListener("click", e => { if(e.target === feedEl) togglePeek(); });
}
}
fxSyncMood();   /* v14：地点可能因结算旅行变化，氛围跟着换 */
const feed = $("#story-feed");
/* v63：纸面模式给 view/feed 打标——花带结构性避让（feed 视口自花带下沿起）、
   顶栏浮字、上下渐隐全靠 paper-on / pf2 类在 style.css v63 段里生效；心魔劫
   中不打标，剧情页回到 v62 以前的老口径（心魔图 + 在流顶栏）
   v78：劫中改打深色标——view 挂 xinmo-on、feed 挂 xinmo-dark（style.css
   v78 段据此翻配色，版式不动）；paper-on/pf2 仍只属纸面，劫中照旧不打 */
/* v81：paper-on / xinmo-on / xinmo-dark 三标已在本函数开头按 inXinmo 幂等
   落定（先无条件撤除、再按当下状态加回），此处不再重复打标——旧打标点
   就在本行，心魔劫深色泄漏的残留正出在这里（见文件头 ui81 注） */
/* v79：pf2 花带避让本是纸面二专属（其实测花带下沿更深）；纸面二退役、
   自选（含梅枝默认）走纸面一口径，pf2/pf2w 自此恒不打——toggle 调用
   保留，将来若有新底图需要花带避让，改回这里的条件即可 */
const pf2On = false;
feed.classList.toggle("pf2", paperOn && pf2On);
/* v65：花带避让的 margin-top 已从 feed 移到包裹层（feed 本人摘 mask 后不再
   承担视口偏移）——包裹层的 pf2w 标与 feed 的 pf2 同条件同步打（v79 起同为恒否） */
const feedWrapEl = $("#story-feed-wrap");
if(feedWrapEl) feedWrapEl.classList.toggle("pf2w", paperOn && pf2On);
/* v60：lastStoryIndex / showReroll / syncRerollDisabled 三个纯函数已提升到
   renderStoryPara 之前的文件顶层（见彼处 v60 注）——此前它们误嵌在本函数体内，
   doTurn 里的调用够不着，v59 真机发送回合当场 ReferenceError。此处不再重复定义。 */
/* v63：选项并入剧情流——选项 HTML 拼在回合流末尾（紧贴最新一回合下方、随
   正文一起滚动），不再写流外的独立 #choice-bar 区块（圆圆真机反馈：选项就该
   贴在文字下面，不要单独拎起） */
const CH_NO = ["壹", "贰", "叁", "肆", "伍", "陆", "柒", "捌", "玖", "拾"];
const choicesHTML = state.choices && state.choices.length
? `<div class="choice-bar in-feed">${state.choices.map((c, i) => `<button class="choice-btn" data-choice="${i}"><span class="ch-no">${CH_NO[i] || i + 1}</span><span class="ch-txt">${esc(c)}</span></button>`).join("")}</div>`
: "";
feed.innerHTML = state.story.map((t, idx) => {
/* v24：story 条目稳定 id（sid）惰性补齐——ensureState 已给老档批量分配，这里兜住
   本回合刚 push、还没经迁移的新条目；收藏钮按 sid 判定，渲染前人人有号 */
if(typeof t.sid !== "number"){ if(typeof state.storySeq !== "number") state.storySeq = 0; t.sid = ++state.storySeq; }
if(t.role === "player") return `<div class="turn"><p class="player-line">${esc(t.text)}</p></div>`;
/* v59（圆圆明确口径，取代 v58 的「仙途已启」版面）：guide 卡是存进剧情流的
   历史条目——配好 API 之后它必须直接消失，整条跳过不渲染；只动显示层，
   存档结构与旧条目不删不改；没配 API 时照常出「仙途未启」卡 */
if(t.role === "guide"){
if(hasApi(settings)) return "";
return `<div class="turn guide-card"><div class="guide-banner"><span class="guide-title">仙途未启</span></div><p>此间江湖并无既定戏文——它全凭你接上的模型，照着你的身世、设定与世界书，随行随写。眼下尚未接入模型，这一页便先停在此处等你落笔。</p><p>往「系统 → API 设置」填妥接口地址与密钥，归来之时，第一卷便就此开篇。</p><button class="guide-btn" data-guide-api>去填写 API 设置</button></div>`;
}
if(t.role === "note") return `<div class="turn note-turn"><p class="sys-line">${esc(t.text)}</p></div>`;
if(t.role === "contract") return `<div class="turn contract-turn"><img class="contract-img" src="${ASSET_LOC}contract.webp" alt=""><p class="contract-line">${esc(t.text)}</p></div>`;   /* v48：结契法阵场景卡——全宽整幅法阵图 + 一行结契文案（圆圆定版呈现） */
if(t.role === "gift") return `<div class="turn"><p class="gift-line">${esc(t.text)}</p></div>`;
/* v24：剧情正文回合挂一颗小星收藏钮（名场面）——已收藏实心金星、未收藏空心 */
/* v38：最新正文回合挂「重试」小钮——不喜欢刚生成的这一回合时一键回滚重演；
   显隐走 showReroll（无快照/开局回合不挂），生成中由 syncRerollDisabled 置 disabled */
/* v67：两钮改住回合末尾的行内小行（.turn-acts，排在最后一段之后、右对齐）——
   浮钮时代靠 has-reroll 顶部让位仍小小挡字（圆圆真机反馈），行内行占自己的一
   行、与正文字符零重叠；星摘金圈底只留描边星形（样式在 style.css v67 段）。
   收藏/重演行为与 data-act / data-sid 绑定一律不变，has-reroll 让位类随之退役 */
const fav = isSceneFav(t.sid);
const canReroll = showReroll(idx);
const rerollBtn = canReroll ? `<button class="reroll-btn" data-act="reroll" title="不喜欢这一回合？回滚并按原来的输入重新生成">${ICO_REROLL}<span>重试</span></button>` : "";
return `<div class="turn">${t.text.split(/\n+/).filter(Boolean).map(renderStoryPara).join("")}<div class="turn-acts">${rerollBtn}<button class="fav-btn${fav ? " on" : ""}" data-act="fav" data-sid="${t.sid}" title="${fav ? "已收藏 · 再点取消" : "收藏这一幕"}">${ICO_STAR}</button></div></div>`;
}).join("") + choicesHTML;
/* v77：默认渲染完落底（首次进剧情页开老存档的初始定位维持此现状）；
   doTurn 落账/失败两条路径传 {keepScroll:true}——滚动由定位逻辑接管
   （成功定位到新正文开头、失败只送注记入视口），不在这里先坠一次底 */
if(!(opts && opts.keepScroll)) feed.scrollTop = feed.scrollHeight;
/* v63：选项钮的点击绑定随选项一起搬进流内（点中即以该选项文本走 doTurn，
   与旧独立条行为一致）；选项的出现/消失仍只由 state.choices 决定——发送时
   doTurn 先清 choices 再 renderStory，流内自然不留残影，重演/失败重试同理。
   附带修 v62 的一处真 bug：旧绑定写的 $$("#choice-bar.choice-btn") 是复合
   选择器（同元素既要 id 又要 class），真机匹配不到任何按钮、点击本是死的；
   本轮改成后代选择器，选项点击才真正生效 */
$$("#story-feed .choice-btn").forEach(b => b.addEventListener("click", () => doTurn(state.choices[+b.dataset.choice])));
$$("#story-feed [data-guide-api]").forEach(b => b.addEventListener("click", () => openPanel("system")));
$("#btn-undo").style.opacity = state.snapshots.length? "1": ".4";
}
/* v33：最近一次玩家输入 + 失败重试条（审查 P2-10 / P2-14）——生成失败或回溯后，
   玩家刚才打的字回填输入框；失败提示条带一枚「重试本回合」钮，点它用同一输入
   重发。关于快照：失败回滚时已把发送前快照 pop 还原，重试走正常 doTurn 会对
   还原后的状态重新压一份等价快照——栈深与一次正常发送完全一致，不存在重复压栈 */
let lastTurnInput = "";
function offerRetry(text, isOpening, e){
if(!isOpening && text){
lastTurnInput = text;
const inp = $("#story-input");
if(inp) inp.value = text;   /* 输入先回填：改不改、发不发，都由玩家 */
}
const t = $("#toast"); if(!t) return;
t.innerHTML = "";
const span = document.createElement("span");
span.textContent = "生成失败：" + (e && e.message ? e.message : e) + "（已回滚本回合）";
const btn = document.createElement("button");
btn.type = "button"; btn.className = "toast-retry"; btn.textContent = "重试本回合";
btn.addEventListener("click", () => { clearTimeout(t._h); t.classList.add("hidden"); doTurn(text, isOpening); });
t.appendChild(span); t.appendChild(btn);
t.classList.remove("hidden");
clearTimeout(t._h); t._h = setTimeout(() => t.classList.add("hidden"), 9000);
}
/* v48：成就统一验点（面板动作落账后调用）——新解锁逐个 toast 并落盘；
   结算路径的新解锁走 parsed.achievements 在 doTurn 内播报，不经此处防重复 */
function runAchChecks(){
if(!state || typeof checkAchievements !== "function") return;
const fresh = checkAchievements(state);
if(fresh.length){
fresh.forEach((f, i) => setTimeout(() => toast(`成就达成：「${f.ach.name}」${f.rewardText ? `（${f.rewardText}）` : ""}`, 2800), i * 450));
saveToSlot("auto", state, "自动存档");
}
}
/* v48：结契三步——NPC 卡「结契」→ 选契弹窗（三式逐式标门槛与达标与否）→
   确认卡（法阵图 + 效力说明）→ engine.makeContract 落账 */
function openContractPicker(npcId){
const npc = state.npcs[npcId]; if(!npc) return;
const rows = ["partner","mentor","beast"].map(t => {
const T = CONTRACT_TYPES[t]; const e = contractEligibility(state, npc, t);
return `<div class="shop-item"><div class="si-top"><span class="si-name">${T.label}契</span><span class="q-reward">${t === "beast" ? "需灵兽契约符一张" : `好感门槛 ${T.min}`}</span></div>
<p class="si-desc">${esc(T.blurb)}。${e.ok ? "门槛已达，可以结契。" : esc(e.reason) + "。"}</p>
<button class="si-buy" data-contract-pick="${t}" data-id="${npc.id}" ${e.ok ? "" : "disabled"}>${e.ok ? "就结此契" : "尚未达标"}</button></div>`;
}).join("");
openModal(`<h3 style="text-align:center">与${esc(npc.name)}结契</h3>
<p class="hint" style="margin-bottom:8px">契由心生，账由规矩落定：门槛、消耗与效力皆由代码核验；结成之后，好感自有下限护持，他日解契亦无惩处。</p>
${rows}
<div class="m-actions"><button class="btn-cancel" data-close>再想想</button></div>`);
$$("#modal [data-close]").forEach(b => b.addEventListener("click", closeModal));
$$("#modal [data-contract-pick]").forEach(b => b.addEventListener("click", () => openContractConfirm(b.dataset.id, b.dataset.contractPick)));
}
function openContractConfirm(npcId, type){
const npc = state.npcs[npcId]; if(!npc) return;
const T = CONTRACT_TYPES[type];
openModal(`<h3 style="text-align:center">焚香结契</h3>
<img class="contract-banner" src="${ASSET_LOC}contract.webp" alt="">
<p class="hint" style="font-size:.88rem;color:var(--ink)">与${esc(npc.name)}结为${T.label}——${esc(T.blurb)}。${type === "beast" ? "将消耗「灵兽契约符」一张。" : ""}契成之后，其好感不低于 ${T.floor}，来信更勤，赠礼心意 ×1.15；若他日缘尽，可在契约面板解契，无有惩处。</p>
<div class="m-actions"><button class="btn-cancel" data-close>暂且作罢</button><button class="btn-ok" id="contract-do">结契</button></div>`);
$$("#modal [data-close]").forEach(b => b.addEventListener("click", closeModal));
const btn = $("#contract-do");
if(btn) btn.addEventListener("click", () => doContract(npcId, type));
}
function doContract(npcId, type){
const npc = state.npcs[npcId]; if(!npc) return;
const r = makeContract(state, npc, type);
if(!r.ok){ toast(r.msg); return; }
const fresh = checkAchievements(state);   /* 结契成就（红绳初系等）即刻验 */
/* 法阵场景卡入剧情流（全宽图 + 结契文案），并以 scene 形式存进名场面一份（封面直指法阵图） */
state.story.push({ role:"contract", text: r.text });
if(!Array.isArray(state.scenes)) state.scenes = [];
if(state.scenes.length < SCENE_MAX)
state.scenes.push({ id: "scn" + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), sid: 0, date: fmtTime(state.time), loc: state.location, text: r.text, speaker: "", cover: ASSET_LOC + "contract.webp" });
saveToSlot("auto", state, "自动存档");
closeModal(); closePanel();
enterStory(); renderStory(); renderHome();
toast(`已与${npc.name}结为${CONTRACT_TYPES[type].label}`, 2800);
fresh.forEach((f, i) => setTimeout(() => toast(`成就达成：「${f.ach.name}」${f.rewardText ? `（${f.rewardText}）` : ""}`, 2800), 500 + i * 450));
}
/* v50：心魔劫提示冲刷——入劫与判定结果由 engine 攒在 state.xinmo.pendingNotes，
   回合落账后在这里入剧情流（role=note 条目）；判定结果另给一条长 toast。
   入劫可能发生在主回合结算里，也可能发生在导演推进时间的被动积累里，两条路径都冲刷 */
function flushXinmoNotes(st){
if(!st || !st.xinmo || !Array.isArray(st.xinmo.pendingNotes)) return;
while(st.xinmo.pendingNotes.length){
const n = st.xinmo.pendingNotes.shift();
if(!n || !n.text) continue;
st.story.push({ role:"note", text: n.text });
if(n.kind === "result") toast(n.text, 4200);
}
}
/* ─────────── v68：结算补票 ───────────
   主笔漏开结算单时，请副 API 照本回合正文补开一张（提示词在 engine 的
   buildReissueMessages）。只试一次：副 API 不可用、调用失败、或拿不到文本，
   一律返回 null，doTurn 维持原口径（跳过结算、正文保留、日志记 ✗），
   绝不连环补。走 role "sub"（副未设回落主），按 v64 口径不落主回合 usage 账。 */
async function tryReissueTicket(st, prose, playerText){
try{
if(!hasSubApi(settings)) return null;
const raw = await callLLM(settings, buildReissueMessages(st, prose, playerText), "sub", { maxTokens: 512, temperature: 0.3 });
return raw || null;
}catch(e){ return null; }
}
/* 补票落账后，把第一遍解析记下的那条 ✗ 从结算日志里撤掉——换成补开的 ✓
   （补票遍解析时已落账），免得同一回合在日志里一正一反挂两条 */
function removeFailedSettleLog(st){
const log = st.settleLog || [];
for(let i = log.length - 1; i >= 0; i--){
if(log[i].turn === st.turn + 1 && !log[i].ok){ log.splice(i, 1); return; }
}
}

async function doTurn(input, isOpening){
if(sending ||!state) return;
const text = (input || "").trim();
if(!text) return;
const st = state;   /* v33 引用钉住（审查 P0-2）：本回合只认这个存档对象。请求在途时
                       玩家切档/回溯会换掉全局 state，await 回来先验明正身——不是它，
                       整回合结果直接丢弃，绝不把旧档的结算写进新档 */
/* v58：本地指令段（推进时间/造物确认）也套守卫——这里抛错若不接住，doTurn 的
   Promise 会静默 reject：输入已被清空、界面毫无反应，玩家只觉得「卡住了」 */
try{
const dir = parseDirectorCommand(st, text);
if(dir && dir.type === "advance-time"){
const notes = advanceTime(st, dir.days);
ensureQuests(st);
st.story.push({ role:"note", text:`时光流转，${dir.days} 天过去了。${notes.join("")}`});
flushXinmoNotes(st);   /* v50：被动积累若在此入劫，入劫提示随这条路径一并入流 */
st.choices = [];
saveToSlot("auto", st, "自动存档");
renderStory(); renderHome();
runAchChecks();   /* v48：时间推进落账后验一遍成就（境界/灵石峰值/踏足等可能在此达标） */
return;
}
if(dir && dir.type === "create-item"){ openItemConfirm(dir); return;}
}catch(dirErr){
toast("这一手没能落下：" + turnErrText(dirErr), 3600);
return;
}

/* 未连接模型：不生成任何内容、不进 sending、不落玩家回合卡——出引导卡 + 弹窗把人领去 API 设置 */
if(!hasApi(settings)){ showApiGuide(); openApiMissingPrompt(); return;}

if(!isOpening) lastTurnInput = text;   /* v33：记下输入，回滚/失败时回填（审查 P2-10） */
sending = true;
/* v58：置位后的每一步（压快照/落玩家卡/渲染/挂等待卡/备流）全部收进下方 try——
   此前这段在 try 之外裸奔，任一步抛错都会连 sending 与加载幕一起泄漏，界面
   就此「卡死」且无任何报错。本轮一并退役全屏 #loading 遮罩在 doTurn 的使用
   （它盖住整个应用，连 v57 的停止钮都压在下面，长等时玩家什么都按不了），
   改用剧情流内等待卡（见 try 内 waitEl），输入区与停止钮全程可按 */
/* v57：主回合流式——settings.streamStory 开（默认）时逐块渲染正文预览；
   完结后仍拿完整原文走下面同一条落账路径，与非流式逐字一致 */
const useStream = settings.streamStory !== false;
let snapPushed = false;
let streamEl = null;
let waitEl = null;
const paintStream = full => {
if(state !== st) return;   /* 已切档：预览卡是别人家的，别再往上刷 */
const vis = streamVisibleText(full);   /* engine：块尾（结算/选项/心声）及其半截标记一律截掉 */
if(!vis) return;
const feedEl2 = $("#story-feed");
/* v77：跟随与否要在动内容之前量——玩家本来贴在底部附近（阈值内）才跟随
   尾部；她已经往上翻走回看时，新字再长也不许把她拽回底部 */
const followTail = feedNearBottom(feedEl2);
if(!streamEl){
if(waitEl){ waitEl.remove(); waitEl = null; }   /* v58：首段正文已到——撤等待卡，改看逐字落笔 */
streamEl = document.createElement("div");
streamEl.className = "turn stream-turn";
streamEl.innerHTML = `<div class="stream-body"></div>`;
feedEl2.appendChild(streamEl);
}
streamEl.firstChild.innerHTML = vis.split(/\n+/).filter(Boolean).map(renderStoryPara).join("");
if(followTail) feedEl2.scrollTop = feedEl2.scrollHeight;
};
let streamCtl = null;
try{
pushSnapshot(st); snapPushed = true;
if(!isOpening) st.story.push({ role:"player", text});
st.choices = [];
renderStory();
syncRerollDisabled();   /* v38：生成中——上一回合的重演钮置 disabled 防连点（本回合的钮要等落账渲染才出现） */
/* v58：等待卡发送瞬间即挂到剧情流尾——流式/非流式同等待遇，位置就在玩家
   视线之内；首段正文到达由 paintStream 撤下，任何收尾路径亦必撤（见 finally） */
waitEl = document.createElement("div");
waitEl.className = "turn wait-turn";
waitEl.innerHTML = `<p class="wait-line">系统000 正在落笔<span class="wait-dots"><i></i><i></i><i></i></span></p>`;
$("#story-feed").appendChild(waitEl);
{ const feedW = $("#story-feed"); if(feedW) feedW.scrollTop = feedW.scrollHeight; }
if(useStream){
streamCtl = makeStreamControl();
currentStreamCtl = streamCtl;
const sb = $("#btn-stop-gen");
if(sb){
sb.classList.remove("hidden");
if(!sb._bound){ sb._bound = true; sb.addEventListener("click", () => { if(currentStreamCtl) currentStreamCtl.abort(); }); }
}
}
const raw = useStream
? await callLLMStream(settings, assembleMessages(settings, st, text), paintStream, streamCtl)
: await callLLM(settings, assembleMessages(settings, st, text));
if(state !== st) return;   /* v33：期间已切档/回溯——丢弃本回合，不写别人的档（finally 照常收尾） */
const npcIdsBefore = new Set(Object.keys(st.npcs));   /* v17：建卡侦测——结算后 diff 出本回合新结识的人 */
const locCountBefore = Array.isArray(st.locRegistry) ? st.locRegistry.length : 0;   /* v44：地点登记侦测——结算后 diff 出本回合新登记的地点（剧情委托软触发用） */
const parsed0 = parseAndApplySettlement(st, raw);
let parsed = parsed0;
/* v68 补票：主响应没附结算块（正文在、票不在）且正文非空——当场请副 API 照
   正文补开一张，走同一套解析验价落账，不让玩家再跟提示词搏斗。补票只试
   一次：补回的文本仍无票（p2.noSettle）就维持 parsed0 的原口径。合并口径：
   正文与心声认第一遍的（票里没有正文），选项认补票的（第一遍若已摘到选项
   则在补票没给选项时兜底），applied 两遍拼接（第一遍失败出口可能已攒下
   心魔劫判定语），成就不成就认补票遍的（第一遍失败出口不验成就）。 */
if(parsed0.noSettle && parsed0.text && parsed0.text.trim()){
const ticketRaw = await tryReissueTicket(st, parsed0.text, text);
if(state !== st) return;   /* v33 口径：补票在途时切了档——整回合丢弃，不写别人的档（finally 照常收尾） */
if(ticketRaw){
const p2 = parseAndApplySettlement(st, ticketRaw, { reissue: true });
if(!p2.noSettle){
removeFailedSettleLog(st);
parsed = { text: parsed0.text, choices: p2.choices.length ? p2.choices : parsed0.choices,
applied: parsed0.applied.concat(p2.applied), errors: [], hearts: parsed0.hearts,
achievements: p2.achievements, reissued: true, rankNotes: (parsed0.rankNotes || []).concat(p2.rankNotes || []) };
}
}
}
const newStoryEntry = { role:"story", text: parsed.text };   /* v77：留住本回合正文条目的引用，落账渲染后按它的 sid 定位视口到正文开头 */
st.story.push(newStoryEntry);
st.choices = parsed.choices;
st.turn++;
if(isOpening) settleOpeningTurn(st);   /* v76：开场回合落账衔接——落开场标记 + 补推阶段 + 节拍头三拍记已演（失败走 catch 回滚、不到此处，标记不落） */
if(parsed.errors.length) st.story.push({ role:"note", text:"（本回合结算未完整落账：" + parsed.errors[0] + "。正文已保留，可在系统面板查看结算日志。）"});
/* 秘境倒数：回合结束由代码 tick，出境结算在这里落账 */
const srNotes = tickSecretRealm(st);
if(srNotes && srNotes.length){
st.story.push({ role:"note", text: srNotes.join(" ")});
parsed.applied.push(...srNotes);
}
if(parsed.rankNotes && parsed.rankNotes.length) for(const rn of parsed.rankNotes) st.story.push({ role:"note", text: rn });   /* v69：本回合若有晋升，注记在正文之后入流 */
flushXinmoNotes(st);   /* v50：本回合若入劫/劫满判定，提示入流（判定结果另有 toast） */
refreshCoreMemory(st);
saveToSlot("auto", st, "自动存档");
renderStory({ keepScroll: true }); renderHome();   /* v77：落账渲染不先坠底——紧接着定位到本回合正文开头 */
positionFeedAtTurn(newStoryEntry);
if(parsed.applied.length) showFloats(parsed.applied.slice(0, 5));
if(parsed.achievements && parsed.achievements.length) parsed.achievements.forEach((f, i) => setTimeout(() => toast(`成就达成：「${f.ach.name}」${f.rewardText ? `（${f.rewardText}）` : ""}`, 2800), 500 + i * 450));   /* v48：本回合新解锁成就播报（奖励已在落账时入账） */
maybeAutoSummarize();   /* v16：回合落账后异步蒸馏老剧情（不 await、不阻塞、失败静默） */
maybeGenerateNpcPersonas(npcIdsBefore, parsed.text, text);   /* v17：新结识/再出场且尚无小传的人，异步请副 API 补人设小传 */
maybeGenerateDailyQuests(st);   /* v44：今日委托若还待生成，异步拟稿替换本地占位 */
{ /* v44 剧情委托软触发：本回合新结识的人 / 新登记的地点，偶发引出一条际遇委托 */
  const newNpc = Object.values(st.npcs).find(n => !npcIdsBefore.has(n.id));
  const newLoc = (Array.isArray(st.locRegistry) && st.locRegistry.length > locCountBefore) ? st.locRegistry[st.locRegistry.length - 1] : null;
  if(newNpc) maybeStoryQuest(st, { kind:"npc", npc: newNpc });
  else if(newLoc) maybeStoryQuest(st, { kind:"loc", loc: newLoc });
}
}catch(e){
if(state !== st) return;   /* v33：已切档——连回滚都不许动新档的快照栈，静默收场（finally 收尾） */
if(snapPushed){ const snap = popSnapshot(st); if(snap) state = snap; }   /* v58：只回滚真压过的快照（置位段中途抛错时栈还没动） */
/* v58：失败必须在剧情流里留痕——此前只闪 9 秒 toast，错过就等于静默失败
   （录屏实证：回合无字、无报错）。原因经 turnErrText 翻成人话，note 在回滚
   之后写入并存档，不随下一次重试消失 */
const reason = turnErrText(e);
if(state){
state.story.push({ role:"note", text:"（这一回合没能写出来：" + reason + "。刚才的话已回填输入框，可直接重试；若反复如此，去「系统 → API 设置」核对接口地址、模型名与密钥。）" });
saveToSlot("auto", state, "自动存档");
}
renderStory({ keepScroll: true });   /* v77：失败回合不定位到正文头——停在原地，只把刚落的失败注记最小滚动送进视口 */
ensureFeedNoteVisible();
offerRetry(text, isOpening, e instanceof TypeError ? new Error(reason) : e);   /* v33：失败提示带重试钮 + 输入回填（审查 P2-14 / P2-10） */
}finally{
sending = false;
currentStreamCtl = null;   /* v57：流已收尾——停止钮随之收起，临时预览卡残留一并清掉（落账/回滚路径的 renderStory 本会重绘整个剧情流，这里兜住切档早退等没重绘的出口） */
const sb2 = $("#btn-stop-gen");
if(sb2) sb2.classList.add("hidden");
if(streamEl){ streamEl.remove(); streamEl = null; }
if(waitEl){ waitEl.remove(); waitEl = null; }   /* v58：等待卡任何出口必撤（落账/回滚路径的 renderStory 本会重绘整个剧情流，这里兜住切档早退等没重绘的出口） */
syncRerollDisabled();   /* v38：生成结束——最新回合的重演钮恢复可用 */
$("#loading").classList.add("hidden");   /* v58：全屏旧幕兜底收起（doTurn 已改用等待卡，此行只防残留） */
}
}
/* ─────────── v16：AI 自动摘要（IB 式前情提要） ───────────
   原文窗口只带最近 N 条剧情（N = settings.recentWindow，v74 起可调、
   默认 30，v73 前写死 14）；滑出窗口的老剧情若直接丢掉，玩家早先说过
   的话、许下的承诺就会被忘掉。故设水位线 memory.summarizedUpTo（已摘
   要到的 story 下标）：未摘要且已滑出窗口的条目攒够阈值（settings.
   summaryThreshold，v74 起可调、默认 50，v73 前写死 8），便异步请模型
   （副 API，未设副回退主）浓缩成一段前情提要存入核心记忆。全程静默：
   失败不推进水位、下回合再试，绝不弹窗打断剧情；开关关掉则自动不
   触发，退回规则流水账（手动「立即压缩」是玩家亲手点的事，不受此
   开关拦阻，见 runManualCompress）。 */
let summarizing = false;
const SUMMARY_SYSTEM_PROMPT = "你是这个修仙文字游戏的记事者。下面给你的是一段已经发生的剧情（玩家言行与剧情正文）。请把它浓缩成一段 300–450 字的「前情提要」，供日后续写剧情时回望前事。\n要求：\n一、必须覆盖：玩家亲口说过的重要的话、许下的承诺与约定；与各人物的关键互动和关系变化；重大事件与重要物品的获得或失去；尚未了结的线索；当时的情绪走向。\n二、第三人称、记事口吻，只记事实：不续写剧情、不发表评论、不抒情。\n三、人名、地名、物品名照原文写明，不要含糊带过。\n四、只输出提要正文一段，不要标题、不要条目符号。";
/* v74：窗口与阈值的唯一读口——与 state.loadSettings 的回填/钳制同口径，
   设置缺失或坏值时回落默认（窗口 30 / 阈值 50），拼装侧 engine 读同一设置 */
function recentWindowN(){
  const n = settings && settings.recentWindow;
  return Number.isFinite(n) ? Math.max(6, Math.min(60, Math.round(n))) : 30;
}
function summaryThresholdN(){
  const n = settings && settings.summaryThreshold;
  return Number.isFinite(n) ? Math.max(10, Math.min(100, Math.round(n))) : 50;
}
function summaryWatermark(st){
  return (st && st.memory && typeof st.memory.summarizedUpTo === "number") ? st.memory.summarizedUpTo : 0;
}
function summaryPendingCount(st){
  if(!st || !Array.isArray(st.story)) return 0;
  return Math.max(0, st.story.length - recentWindowN() - summaryWatermark(st));
}
function maybeAutoSummarize(){
  try{
    if(summarizing || !state) return;
    if(settings.autoSummary === false) return;      /* 开关关：退回纯规则流水账 */
    if(!hasSubApi(settings)) return;                /* 主/副都不可用：无感跳过 */
    if(summaryPendingCount(state) < summaryThresholdN()) return;      /* 没攒够一批 */
    summarizing = true;
    runAutoSummary(state)
      .catch(() => {})
      .finally(() => { summarizing = false; });
  }catch(e){ summarizing = false; }
}
/* 摘要一遍：把 [水位线, 窗口边缘) 的未摘要条目浓缩成一条前情提要。
   返回本次收束的条数（0 = 没动成：无可摘 / 调用失败 / 期间换了档）；
   失败绝不推进水位（与 v16 起的自动口径一致）。
   opts.manual（v74 手动「立即压缩」）：忽略阈值，待压缩条目有几条摘几条。 */
async function runAutoSummary(st, opts){
  const manual = !!(opts && opts.manual);
  const upTo = summaryWatermark(st);
  const end = st.story.length - recentWindowN();    /* 摘要到原文窗口边缘为止（下标不含） */
  const pending = end - upTo;
  if(pending <= 0) return 0;
  if(!manual && pending < summaryThresholdN()) return 0;
  const batch = st.story.slice(upTo, end);
  const convo = batch.filter(t => t.role === "player" || t.role === "story");
  if(!convo.length){                                /* 整批都是系统注记：无可记事，直接推进水位 */
    st.memory.summarizedUpTo = end;
    saveToSlot("auto", st, "自动存档");
    return pending;
  }
  /* v33 序号口径统一（审查 P1-7）：水位线是 story 下标，标签就用同口径的
     「剧情第 A–B 条」（A = 水位线 +1，B = 本批末尾下标）——旧版按「第几段正文」
     另算一套回合号，story 里混着 note 注记，注记越多两套口径差得越大，
     标签曾与实际摘要范围对不上；统一后一把尺，也省掉两趟 O(n) 计数遍历 */
  const fromBar = upTo + 1;
  const toBar = Math.max(fromBar, end);
  const script = convo.map(t => (t.role === "player" ? "玩家：" : "剧情：") + t.text).join("\n");
  let text = "";
  try{
    text = await callLLM(settings, [
      { role: "system", content: SUMMARY_SYSTEM_PROMPT },
      { role: "user", content: script }
    ], "sub");
  }catch(e){ return 0; }                            /* 失败静默：水位不动，下回合再试 */
  if(state !== st) return 0;                        /* 期间已回溯/换档：丢弃本次结果，不写别人的档 */
  text = String(text || "").replace(/\s+/g, " ").trim();
  if(!text) return 0;
  if(text.length > 600) text = text.slice(0, 600);  /* 单条封顶（v74 放宽，原 400；state.capCoreMemory 还会再兜底） */
  if(!Array.isArray(st.memory.core)) st.memory.core = [];
  st.memory.core.push(`前情提要（剧情第${fromBar}–${toBar}条）：${text}`);
  st.memory.summarizedUpTo = end;
  refreshCoreMemory(st);                            /* 规则梗概照常刷新，摘要行保留并执行总封顶 */
  saveToSlot("auto", st, "自动存档");
  return pending;
}
/* ─────────── v74：手动压缩（系统面板「立即压缩」） ───────────
   玩家亲手点：忽略阈值，把当前全部未摘要条目立刻走一遍 runAutoSummary
   的手动入口。与自动摘要共用 summarizing 守卫防并发；忙碌态落在按钮
   本人身上（置灰 + 「收束中…」），收尾必复原并刷新待压缩计数。失败
   （接口没应声）只 toast 说明，水位不动（runAutoSummary 已保证）。 */
let compressBusy = false;
async function runManualCompress(){
  if(compressBusy || summarizing || !state) return;
  if(!hasSubApi(settings)){ toast("尚未接入模型，无法收束前情——先到「API 设置」填好接口地址与密钥"); return; }
  const st = state;
  const pending = summaryPendingCount(st);
  if(pending <= 0){ toast("眼下没有滑出窗口的旧剧情可收束"); return; }
  compressBusy = true; summarizing = true;
  const btn = $("#sys-compress-now"), cnt = $("#sys-compress-count");
  if(btn){ btn.disabled = true; btn.textContent = "收束中…"; }
  try{
    const n = await runAutoSummary(st, { manual: true });
    if(state === st){
      if(n > 0) toast(`已将 ${n} 条旧剧情收束为前情提要，存进核心记忆`);
      else toast("这次没能收束成（接口未给出提要），水位未动，稍后再试");
    }
  }catch(e){
    if(state === st) toast("收束时出了岔子，水位未动，稍后再试");
  }finally{
    compressBusy = false; summarizing = false;
    if(btn){ btn.disabled = summaryPendingCount(st) <= 0; btn.textContent = "立即压缩"; }
    if(cnt && state === st) cnt.textContent = String(summaryPendingCount(st));
  }
}
/* ─────────── v17：新 NPC 人设小传（副 API 第二件杂活） ───────────
   建卡当下只有代码模板（身份/喜好/头像/初始好感），人物是张空脸。故在建卡
   回合落账后，异步请副 API（未设副回退主）照此人的资料与初登场片段写一段
   小传存进 npc.persona——往后他出场，快照会把小传带给主 API，人就不容易
   写变样。全程静默：失败不写、下次他再出场（名字出现在剧情正文里）时重试；
   同一人只生成一次，personaBusy 在途标记防同回合多次触发重复调用。
   每回合最多补 3 位，防一场群戏一次打出一串调用。 */
const NPC_PERSONA_SYSTEM_PROMPT = "你是这个修仙文字游戏的人物设定者。下面给你一位刚刚登场的人物的基本资料与他初次登场的剧情片段。请为他写一段 120–200 字的「人物小传」，供日后他再出场时照此演绎。\n要求：\n一、写清五样：性情底色、说话习惯、外貌上一两个好记的特征、一桩小执念或心结、一点来历上的钩子。\n二、第三人称，只写这个人本身；与已有资料不冲突。资料没写的，可以合理地轻轻补一点日常细节，但不要编造重大身世与惊天秘密。\n三、不要替他编造与主角的既往关系；片段里已写明的交集，照实轻轻带过即可。\n四、不续写剧情、不发表评论、不抒情；只输出小传正文一段，不要标题、不要条目符号。";
const personaBusy = new Set();   /* 正在生成小传的 NPC 对象（防并发重复触发） */
function maybeGenerateNpcPersonas(idsBefore, storyText, playerText){
  try{
    if(!state || settings.npcPersona === false) return;   /* 开关关：不生成（已生成的保留） */
    if(!hasSubApi(settings)) return;                      /* 主/副都不可用：无感跳过 */
    const st = state;
    let launched = 0;
    for(const npc of Object.values(st.npcs)){
      if(launched >= 3) break;                           /* 单回合发起上限，余者下次出场再补 */
      if(npc.persona || personaBusy.has(npc)) continue;  /* 已有小传 / 正在生成：跳过 */
      const isNew = idsBefore && !idsBefore.has(npc.id);
      const appeared = (storyText && storyText.includes(npc.name)) || (playerText && playerText.includes(npc.name));
      if(!isNew && !appeared) continue;                  /* 不是新人、这回合也没露面：不打扰 */
      personaBusy.add(npc);
      launched++;
      runNpcPersona(st, npc, storyText || "")
        .catch(() => {})
        .finally(() => { personaBusy.delete(npc); });
    }
  }catch(e){}
}
async function runNpcPersona(st, npc, contextText){
  const camp = campOfSect(npc.sect || "");
  const tags = npcTraitTags(npc);
  const prefs = npc.prefs
    ? `喜欢 ${npc.prefs.likeCat.join("、")}${npc.prefs.likeTag.length ? "，偏好 " + npc.prefs.likeTag.join("、") : ""}；不喜 ${npc.prefs.dislikeCat.join("、")}；忌讳 ${npc.prefs.tabooCat.join("、")}`
    : "未定";
  const info = [
    `姓名：${npc.name}`,
    `身份：${npc.identity || "新识"}`,
    npc.sect ? `宗门：${npc.sect}${camp ? `（${camp}阵营）` : ""}` : "宗门：无门无派",
    /* v42：小传种子补师门门风+功法原文——只报宗门名时模型无从贴门风写，
       把档案里的门风与所修功法一并喂过去，小传笔触才有宗门骨 */
    npc.sect && SECT_LORE[npc.sect] ? `师门门风：${SECT_LORE[npc.sect].门风}；所修功法：${SECT_LORE[npc.sect].功法}（小传的性情与笔触请贴着这门风与功法来写）` : "",
    /* v45：弟子线师父 NPC 的小传种子带本宗师尊特色——判定：主角是弟子、此 NPC
       与主角同宗、身份看得出是授业师长（师父/师尊/师长/授业字样）；无则跳过 */
    (st.card && st.card.route === "disciple" && npc.sect && npc.sect === st.card.sect && SECT_MASTER_FLAVOR[npc.sect] && /师父|师尊|师长|授业/.test(npc.identity || "")) ? `他是主角的授业师长，本宗师尊风范：${SECT_MASTER_FLAVOR[npc.sect]}（小传请贴着这股风范，写他待徒弟的样子）` : "",
    tags.length ? `气质：${tags.join("、")}` : "",
    `喜好概要：${prefs}`,
    "初登场片段：",
    String(contextText || "").slice(0, 600) || "（无片段）"
  ].filter(Boolean).join("\n");
  let text = "";
  try{
    text = await callLLM(settings, [
      { role: "system", content: NPC_PERSONA_SYSTEM_PROMPT },
      { role: "user", content: info }
    ], "sub", { maxTokens: 384 });   /* 输出封顶：够 200 字小传即可，省额度 */
  }catch(e){ return; }                /* 失败静默：persona 留空，下次出场再试 */
  if(state !== st) return;            /* 期间已回溯/换档：丢弃结果，不写别人的档 */
  text = String(text || "").replace(/\s+/g, " ").trim();
  if(!text) return;
  if(text.length > 300) text = text.slice(0, 300);   /* 落卡封顶（注入时还会再截到 220） */
  npc.persona = text;
  saveToSlot("auto", st, "自动存档");
}
/* ─────────── v21：世界自运转 · 江湖传闻（副 API 第三件杂活） ───────────
   玩家闭关、赶路、养伤的那些日子，世界不该停摆。故时间单次推进 ≥3 天时
   （state.advanceTime 落地后挂钩触发），异步请副 API（未设副回退主）照世界
   现状生成 2–3 条江湖传闻。AI 只负责「造风声」，落账全经代码验价：类型
   白名单、人物关联必须是已结识的人、坊市关联必须是合法大类——编造的一律
   丢弃。传闻本身不直接改玩家数值，唯一的实际效力是坊市价格风声（7 天内
   对应大类价格 ×1.15 或 ×0.85，shopPrice 叠加）。全程静默：失败不落账，
   下次时间推进再试；开关关掉则世界静候玩家亲临。 */
const WORLD_EVOLVE_SYSTEM_PROMPT = "你是这个修仙世界背后的「江湖」本身。主角不在场的这段时间里，世界会自己运转：宗门有聚散，人物有悲欢，坊市有涨落，天地有异象。下面会给你当前的世界现状，请据此生成 2–3 条最近流传的江湖传闻。\n输出格式（严格遵守：每条一行，不要编号、不要标题、不要任何多余文字）：\n类型|关联|文本\n类型只能四选一：宗门、人物、坊市、天地。\n一、宗门：关联写涉及的宗门名，内容为宗门间的恩怨纠葛、门派大比、秘境开启、长老出关、联姻结盟之类。\n二、人物：关联必须是「已结识人物」名单中的一人（名字一字不差），写他的近况：闭关突破、受伤卧床、远行历练、婚讯喜事、收徒授业之类；名单里没有的人，一个字也不要提。\n三、坊市：关联必须是给定的坊市品类之一，写这类货物最近的价格风声，文本里要写明是涨了（紧俏）还是跌了（滞销）。\n四、天地：关联填「无」，写天地异象、古迹现世、节气物候之类。\n每条文本 30–60 字，传闻口吻，可用「听说」「坊间传」「有消息说」开头。只写风声见闻：不要替主角做任何决定，不要直接增减主角的任何数值，不要写主角本人做了什么。";
let worldEvolving = false;   /* 演化在途锁（防同回合多次时间推进重复触发） */
function maybeWorldEvolve(st, days){
  try{
    if(worldEvolving || !st) return;
    if(!days || days < 3) return;                 /* 流逝不到三天：世界来不及生变，也省额度 */
    if(settings.worldTurn === false) return;      /* 开关关：世界静候玩家亲临 */
    if(state !== st) return;                      /* 只为当前档演化 */
    if(!hasSubApi(settings)) return;              /* 主/副都不可用：无感跳过 */
    worldEvolving = true;
    runWorldEvolve(st)
      .catch(() => {})
      .finally(() => { worldEvolving = false; });
  }catch(e){ worldEvolving = false; }
}
/* 世界现状打包：宗门与阵营 / 主角 / 已结识人物 / 仙历 / 坊市品类 */
function worldContextText(st){
  const c = st.card;
  const camp = playerCamp(st);
  const who = c.route === "rogue" ? "散修（无门无派）"
    : `${c.sect}${c.route === "master" ? "师尊" : "弟子"}${camp ? "，" + camp + "阵营" : ""}`;
  const sects = SECTS.map(s => `${s}（${campOfSect(s) || "中立"}）`).join("、");
  const npcs = Object.values(st.npcs);
  const npcTxt = npcs.length
    ? npcs.map(n => `${n.name}（${n.identity}${n.sect ? "，" + n.sect : ""}，与主角好感 ${n.affection}）`).join("；")
    : "（暂无）";
  /* v42：传闻上下文补宗门恩怨——玩家本宗的「江湖关系」原文一行 + 档案
     对头清单（SECT_FOES），宗门类传闻优先围绕这些明载的纠葛生事，
     不再泛泛而谈；散修旧档无宗门，只给对头清单 */
  const foeTxt = [
    ...SECT_FOES.mutual.map(p => `${p[0]}↔${p[1]}（双向敌对）`),
    ...SECT_FOES.oneway.map(p => `${p[0]}独厌${p[1]}`)
  ].join("；");
  return [
    `当前时间：${fmtTime(st.time)}`,
    `主角：${c.name}，${who}，境界 ${REALMS[st.realmIdx]}${REALM_STAGES[st.stageIdx]}，声望 ${attrOf(st, "声望")}，现居 ${st.location}`,
    `十五宗门及阵营：${sects}`,
    (c.route !== "rogue" && SECT_LORE[c.sect]) ? `主角宗门的江湖关系：${SECT_LORE[c.sect].关系}` : "",
    `宗门恩怨（档案明载，宗门传闻可优先围绕这些纠葛生事）：${foeTxt}`,
    `已结识人物：${npcTxt}`,
    `坊市主要品类：${ITEM_CATS.join("、")}`
  ].filter(Boolean).join("\n");
}
/* 传闻验价：逐行解析「类型|关联|文本」——格式不对、类型不在白名单、人物关联
   不是已结识的人、坊市关联不是合法大类，整条丢弃；每批最多收 3 条 */
const RUMOR_TYPES = ["宗门", "人物", "坊市", "天地"];
function parseRumors(st, raw){
  const out = [];
  for(const ln of String(raw || "").split("\n").map(s => s.trim()).filter(Boolean)){
    if(out.length >= 3) break;
    const parts = ln.split("|").map(s => s.trim());
    if(parts.length < 3) continue;
    const type = parts[0];
    const rel = parts[1];
    let text = parts.slice(2).join("|").replace(/\s+/g, " ").trim();
    if(!RUMOR_TYPES.includes(type) || !rel || !text) continue;
    if(text.length > 90) text = text.slice(0, 90);
    if(type === "人物" && !findNPC(st, rel)) continue;        /* 编造的人名：丢弃 */
    if(type === "坊市" && !ITEM_CATS.includes(rel)) continue; /* 非法大类：丢弃 */
    out.push({ type, rel: type === "天地" ? "无" : rel, text });
  }
  return out;
}
/* 传闻落账：存档（上限 30 条删最旧）+ 人物近况记进其 memories + 坊市价格风声
   （涨/紧俏 ×1.15、跌/滞销 ×0.85，判不出方向就不生成；有效期 7 天，只留最新
   一条）+ 长期记忆只记第一条，防刷屏 */
function applyRumors(st, list){
  if(!list || !list.length) return 0;
  if(!Array.isArray(st.rumors)) st.rumors = [];
  const date = fmtTime(st.time);
  list.forEach((r, i) => {
    st.rumors.push({ id: "rum" + Date.now().toString(36) + i, date, type: r.type, rel: r.rel, text: r.text, read: false });
    if(r.type === "人物"){
      const npc = findNPC(st, r.rel);
      if(npc){ if(!Array.isArray(npc.memories)) npc.memories = []; npc.memories.push(`近况：${r.text}`); }
    }
    if(r.type === "坊市"){
      const up = /涨|紧俏/.test(r.text), down = /跌|滞销/.test(r.text);
      if(up !== down) st.marketBuzz = { cat: r.rel, factor: up ? 1.15 : 0.85, expiresDay: absDay(st.time) + 7 };
    }
  });
  while(st.rumors.length > 30) st.rumors.shift();
  if(st.memory && Array.isArray(st.memory.long)) st.memory.long.push(`江湖传闻：${list[0].text}`);
  return list.length;
}
async function runWorldEvolve(st){
  let raw = "";
  try{
    raw = await callLLM(settings, [
      { role: "system", content: WORLD_EVOLVE_SYSTEM_PROMPT },
      { role: "user", content: worldContextText(st) }
    ], "sub", { maxTokens: 512 });   /* 2–3 条短传闻，输出封顶省额度 */
  }catch(e){ return; }               /* 失败静默：不落账，下次时间推进再试 */
  if(state !== st) return;           /* 期间已回溯/换档：丢弃结果，不写别人的档 */
  const list = parseRumors(st, raw);
  if(!list.length) return;
  applyRumors(st, list);
  maybeStoryQuest(st, { kind:"rumor", text: list[0].text });   /* v44：传闻闹大了，偶发引出一条剧情委托 */
  saveToSlot("auto", st, "自动存档");
  if(typeof renderHome === "function") renderHome();   /* 主页仙府钮的未读红点即时亮起 */
}
/* ─────────── v23：NPC 来信（副 API 第四件杂活） ───────────
   关系亲近的人不该只活在剧情回合里。故时间推进落地后（state.advanceTime
   挂钩，与江湖传闻同一处），从好感 ≥70 的已结识 NPC 中筛出冷却已满的人
   （npc.lastLetterDay，距上封 ≥7 游戏日），每次推进至多请一位（随机挑、
   六成概率，没中就下次）提笔写信，副 API 照他的小传口吻成文。来信只是
   文本：不替玩家做决定、不承诺数值与物品，奖励永不走信件。玩家回信则由
   代码落账：记进对方 memories、好感 +2（applyAffection 钳制），一封只
   能回一次。全程静默：失败不落账，冷却不更新，下次推进再试。 */
const NPC_LETTER_SYSTEM_PROMPT = "你是这个修仙世界里的一位人物，正提笔给与你关系亲近的主角写一封短信。下面会给你你的资料：身份、宗门、你们之间的好感、你的气质、你的人设小传，以及你记得的事；还有主角的近况。请以第一人称、完全贴合你小传里的性情与说话习惯来写（有执念便带执念，有心结可轻轻露一点），字数 120–220 字。\n内容从你的性情出发，自然就好：可以是问候近况、邀她得空来相聚、报个平安、为某桩小事微微吃味、或有个由头想请她帮忙。\n规矩：\n一、不要替收信人做任何决定，不要要求她必须如何如何。\n二、信里不要承诺任何具体的数值、物品或好处——来信只是书信往来。\n三、只输出信的正文：第一行可以是一句称呼（按你们的关系写，如唤她的名字），末尾可以自然落款；不要标题、不要编号、不要任何解释或格式标记。";
let letterBusy = false;   /* 来信在途锁（防同一时间多次推进重复触发） */
function maybeNpcLetter(st, days){
  try{
    if(letterBusy || !st) return;
    if(settings.letters === false) return;        /* 开关关：不再有新信（旧信保留） */
    if(state !== st) return;                      /* 只为当前档写信 */
    if(!hasSubApi(settings)) return;              /* 主/副都不可用：无感跳过 */
    if(!st.npcs) return;
    const now = absDay(st.time);
    /* v48：已结契者来信冷却减半（(now-last)×2 ≥ 7），且优先提笔——契约的「来信优先」账本口径 */
    const eligible = Object.values(st.npcs).filter(n =>
      n.affection >= 70 && (typeof n.lastLetterDay !== "number" || (now - n.lastLetterDay) * (contractOf(st, n.id) ? 2 : 1) >= 7));
    if(!eligible.length) return;                  /* 没人够亲近、或都还在冷却里 */
    if(Math.random() >= 0.6) return;              /* 六成概率提笔，没中下次推进再看 */
    const contractedPool = eligible.filter(n => contractOf(st, n.id));
    const pickPool = contractedPool.length ? contractedPool : eligible;
    const npc = pickPool[Math.floor(Math.random() * pickPool.length)];
    letterBusy = true;
    runNpcLetter(st, npc)
      .catch(() => {})
      .finally(() => { letterBusy = false; });
  }catch(e){ letterBusy = false; }
}
/* 写信人资料打包：身份/宗门阵营/好感/气质/小传/他自己的最近记忆 + 玩家近况 */
function letterContextText(st, npc){
  const c = st.card;
  const camp = campOfSect(npc.sect || "");
  const tags = npcTraitTags(npc);
  const mems = Array.isArray(npc.memories) ? npc.memories.slice(-3) : [];
  const latestRumor = Array.isArray(st.rumors) && st.rumors.length ? st.rumors[st.rumors.length - 1].text : "";
  return [
    `写信人：${npc.name}`,
    `身份：${npc.identity || "新识"}`,
    npc.sect ? `宗门：${npc.sect}${camp ? `（${camp}阵营）` : ""}` : "宗门：无门无派",
    `与收信人的好感：${npc.affection}（满值 100，你们关系亲近）`,
    tags.length ? `气质：${tags.join("、")}` : "",
    npc.persona ? `你的人设小传：${npc.persona}` : "你的人设小传：（暂无，凭身份与气质把握口吻）",
    mems.length ? `你记得的事（最近几件）：\n${mems.map(m => "· " + m).join("\n")}` : "你记得的事：（暂无）",
    `收信人近况：${c.name}，现为 ${REALMS[st.realmIdx]}${REALM_STAGES[st.stageIdx]}，身在 ${st.location}；当前时间 ${fmtTime(st.time)}`,
    latestRumor ? `最近的一条江湖传闻：${latestRumor}` : ""
  ].filter(Boolean).join("\n");
}
/* 来信正文清洗：去首尾空白、压连空行；空信丢弃，超 400 字截断（段落换行保留，信要像信） */
function cleanLetterText(raw){
  let text = String(raw || "").replace(/\r/g, "").trim();
  text = text.replace(/\n{3,}/g, "\n\n");
  if(!text) return "";
  if(text.length > 400) text = text.slice(0, 400);
  return text;
}
/* 来信落账：存档（上限 30 封删最旧）+ 更新寄信人冷却 + 长期记忆记一行 */
function applyLetter(st, npc, text){
  if(!Array.isArray(st.letters)) st.letters = [];
  st.letters.push({
    id: "let" + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
    npcId: npc.id, name: npc.name,
    date: fmtTime(st.time), absDay: absDay(st.time),
    text, read: false, replied: false, replyText: ""
  });
  while(st.letters.length > 30) st.letters.shift();
  npc.lastLetterDay = absDay(st.time);
  if(st.stats) st.stats.lettersGot = (st.stats.lettersGot || 0) + 1;   /* v48：成就账本——收信计数（落账点补记，幂等） */
  if(st.memory && Array.isArray(st.memory.long)) st.memory.long.push(`收到${npc.name}的来信。`);
}
async function runNpcLetter(st, npc){
  let raw = "";
  try{
    raw = await callLLM(settings, [
      { role: "system", content: NPC_LETTER_SYSTEM_PROMPT },
      { role: "user", content: letterContextText(st, npc) }
    ], "sub", { maxTokens: 512 });   /* 一封短信的量，输出封顶省额度 */
  }catch(e){ return; }               /* 失败静默：不落账、冷却不动，下次推进再试 */
  if(state !== st) return;           /* 期间已回溯/换档：丢弃结果，不写别人的档 */
  const cur = st.npcs ? st.npcs[npc.id] : null;
  if(!cur) return;                   /* 寄信人已不在此档（回溯洗掉）：丢弃 */
  const text = cleanLetterText(raw);
  if(!text) return;
  applyLetter(st, cur, text);
  saveToSlot("auto", st, "自动存档");
  if(typeof renderHome === "function") renderHome();   /* 主页仙府钮的未读红点即时亮起 */
}
/* 回信落账（代码发放，弹窗与自测共用）：记进对方 memories（截 60 字）、
   好感 +2 走 applyAffection 账本通道（内部钳制 0~100）；一封只能回一次 */
function applyLetterReply(st, letter, text){
  if(!st || !letter || letter.replied) return false;
  const body = String(text || "").trim();
  if(!body) return false;
  letter.replied = true;
  letter.replyText = body;
  const npc = st.npcs ? st.npcs[letter.npcId] : null;
  if(npc){
    if(!Array.isArray(npc.memories)) npc.memories = [];
    npc.memories.push(`她回信说：${body.slice(0, 60)}`);
    applyAffection(st, npc, 2);
  }
  return true;
}
/* ─────────── v44：任务按剧情生成（副 API 第五件杂活） ───────────
   日常/周常不再主要靠固定表随机拼（圆圆：「不要重复的，要根据剧情生成的」）。
   节奏与前几件杂活一致：ensureQuests（engine）在每日/每周刷新时先用固定表
   补位并立下 quests.pendingGen，本杂活随后异步请副 API 照剧情上下文拟稿
   （提示词组装/解析/落账都在 engine，本节只负责调用与守卫），合格者换上、
   标 source:"ai"；副 API 不可用就留着待办等下个触发点，调用失败或解析
   不出就清掉待办、由本地委托（source:"local"）顶着——即回落固定表，
   全程静默。触发点：advanceTime 挂钩（state.js）/ doTurn 落账后 /
   renderHome / 任务面板打开，处处自带守卫，无待办不打扰。 */
let questGenBusy = false;   /* 日常拟稿在途锁 */
function maybeGenerateDailyQuests(st){
  try{
    if(questGenBusy || !st) return;
    if(state !== st) return;                          /* 只为当前档拟稿 */
    if(!st.quests || !st.quests.pendingGen) return;   /* 没有待办：不打扰 */
    if(!hasSubApi(settings)) return;                  /* 主/副都不可用：待办留着，下个触发点再试 */
    questGenBusy = true;
    runQuestGeneration(st)
      .catch(() => {})
      .finally(() => { questGenBusy = false; });
  }catch(e){ questGenBusy = false; }
}
async function runQuestGeneration(st){
  const wantWeekly = !!(st.quests.pendingGen && st.quests.pendingGen.weekly);
  let raw = "";
  try{
    raw = await callLLM(settings, buildQuestGenMessages(st, wantWeekly, settings), "sub", { maxTokens: 640 });
  }catch(e){
    if(st.quests) st.quests.pendingGen = null;   /* 失败：本地委托顶着，待办清掉免得反复重试 */
    return;
  }
  if(state !== st) return;                        /* 期间已回溯/换档：丢弃结果，不写别人的档 */
  const list = parseGeneratedQuests(st, raw);
  const added = applyGeneratedQuests(st, list);
  if(st.quests) st.quests.pendingGen = null;      /* 解析不出（list 为空）同样清待办：回落固定表成立 */
  if(added > 0){
    saveToSlot("auto", st, "自动存档");
    refreshQuestPanelIfOpen();
  }
}
/* 拟稿落账时若任务面板正开着，原地重渲染让新委托立刻可见 */
function refreshQuestPanelIfOpen(){
  const d = $("#drawer");
  if(!d || d.classList.contains("hidden")) return;
  const t = $("#drawer-title");
  if(t && t.textContent === PANEL_TITLES.quest) openPanel("quest");
}
/* ─────────── v80：手动刷新委托（玩家亲手触发，第六件副 API 杂活） ───────────
   与自动拟稿的分工：自动拟稿是日子 rollover 时代码先补位、再悄悄换；
   手动刷新是玩家在任务面板当面点名要换——时机归玩家，口径归 v44
   （同源提示词、同条校验与落账路径）。免费、无次数限制；失败必可见
   （与自动拟稿的静默回落不同：玩家亲手点的，必须给她回音），且任何
   失败都不许动旧列表。 */
let questRefreshBusy = false;   /* 手动刷新在途锁（与面板按钮 disabled 同步） */
async function refreshQuestsManually(){
  const st = state;
  if(questRefreshBusy || !st) return;
  if(!hasSubApi(settings)){ toast("副 API 还没配好——先到系统面板接上，再来换委托", 3200); return; }
  const pool = refreshableQuests(st);
  if(!pool.length){ toast("眼下没有能换的委托——板上的都已着手了", 2600); return; }
  const nD = pool.filter(q => q.kind === "daily").length;
  const nW = pool.filter(q => q.kind === "weekly").length;
  questRefreshBusy = true;
  refreshQuestPanelIfOpen();              /* 先重渲染出禁用态，眼睛看得见锁上了 */
  try{
    const raw = await callLLM(settings, buildQuestRefreshMessages(st, nD, nW, settings), "sub", { maxTokens: 640 });
    if(state !== st) return;              /* 期间已回溯/换档：丢弃结果，不写别人的档 */
    const list = parseGeneratedQuests(st, raw);
    const added = applyQuestRefresh(st, list);
    if(added > 0){
      if(st.quests) st.quests.pendingGen = null;   /* 手动刷新已接管：自动拟稿待办作罢，免得回头又换一轮 */
      saveToSlot("auto", st, "自动存档");
      toast(`已照眼下剧情换了 ${added} 桩委托`, 2400);
    }else{
      toast("系统000 这回没拟出合适的委托——旧委托原样留着，待会儿再试", 3200);
    }
  }catch(e){
    if(state === st) toast("这回没换成（" + turnErrText(e) + "）——旧委托原样保留", 3200);
  }finally{
    questRefreshBusy = false;
    refreshQuestPanelIfOpen();
  }
}
/* ─────────── v44：剧情委托（软触发） ───────────
   江湖里的事自己找上门：新结识的人、新抵达的地点、闹大的传闻，偶发引出
   一条际遇委托（kind:"story"），与日常同走生成通道。门控在
   engine.storyQuestGate（同时只挂一条、至少隔两天），此处再叠四成
   机缘——不逢事就发；挂 3 天过期、不接无罚（engine.ensureQuests
   清退时记一笔「晾过期」）。全程静默，失败不落账、下次际遇再说。 */
let storyQuestBusy = false;   /* 剧情委托拟稿在途锁 */
function maybeStoryQuest(st, trigger){
  try{
    if(storyQuestBusy || !st || !trigger) return;
    if(state !== st) return;
    if(!hasSubApi(settings)) return;
    if(!storyQuestGate(st)) return;
    if(Math.random() >= 0.4) return;              /* 偶发：机缘不到，事就只是事 */
    storyQuestBusy = true;
    runStoryQuest(st, trigger)
      .catch(() => {})
      .finally(() => { storyQuestBusy = false; });
  }catch(e){ storyQuestBusy = false; }
}
async function runStoryQuest(st, trigger){
  let raw = "";
  try{
    raw = await callLLM(settings, buildStoryQuestMessages(st, trigger, settings), "sub", { maxTokens: 256 });
  }catch(e){ return; }                            /* 失败静默：际遇没成形，下次再说 */
  if(state !== st) return;
  const g = parseStoryQuest(st, raw);
  if(!g) return;
  addStoryQuest(st, g);
  saveToSlot("auto", st, "自动存档");
  refreshQuestPanelIfOpen();
}
/* 仙府面板「信匣」区：按收到倒序（最新在前），未读带红点，已回信带小签 */
function lettersHtml(){
  const list = state && Array.isArray(state.letters) ? state.letters : [];
  if(!list.length) return `<p class="hint">信匣尚空。情分深厚之人（好感 70 以上）在岁月流转间，偶会提笔寄来尺素——或问寒暖，或约一晤，或只道一句平安。</p>`;
  return list.slice().reverse().map(l => {
    const first = String(l.text || "").split("\n").map(s => s.trim()).filter(Boolean)[0] || "";
    const sum = first.length > 34 ? first.slice(0, 34) + "…" : first;
    return `<div class="letter-item" data-act="letter-open" data-id="${l.id}">${l.read ? "" : `<span class="rumor-dot"></span>`}<span class="letter-from">${esc(l.name)}</span><span class="letter-sum">${esc(sum)}</span>${l.replied ? `<span class="letter-done">已回信</span>` : ""}
<div class="rumor-meta">${esc(l.date)}</div></div>`;
  }).join("");
}
/* 读信弹窗：点开即标已读；未回时带回信框，回过则只读展示她的回信 */
function openLetter(id){
  if(!state || !Array.isArray(state.letters)) return;
  const l = state.letters.find(x => x.id === id);
  if(!l) return;
  if(!l.read){
    l.read = true;
    saveToSlot("auto", state, "自动存档");
    syncRumorDot();
    const dr = $("#drawer");
    if(dr && !dr.classList.contains("hidden")) openPanel("cave");   /* 抽屉里的列表同步去掉红点 */
  }
  const body = esc(l.text).replace(/\n/g, "<br>");
  openModal(`
<div class="sec-title">${esc(l.name)} · 来信</div>
<p class="hint" style="margin-bottom:8px">${esc(l.date)} 寄到</p>
<div class="letter-body">${body}</div>
${l.replied ? `
<div class="sec-title">你的回信</div>
<div class="letter-body reply">${esc(l.replyText || "").replace(/\n/g, "<br>")}</div>
<p class="hint">已回信——这封信，他会好好收着。</p>
<div class="m-actions"><button class="btn-cancel" data-close>合上信笺</button></div>`
: `
<div class="sec-title">回信</div>
<textarea id="letter-reply-text" rows="4" maxlength="500" placeholder="想对他说的话，写在这里……"></textarea>
<p class="hint">回信寄出后，他会记在心上（记进他的记忆，好感 +2）。一封信只能回一次，写之前想好哦。</p>
<div class="m-actions"><button class="btn-cancel" data-close>先合上</button><button class="btn-ok" id="letter-send">寄出回信</button></div>`}`);
  $$("#modal [data-close]").forEach(b => b.addEventListener("click", closeModal));
  const send = $("#letter-send");
  if(send) send.addEventListener("click", () => {
    const ta = $("#letter-reply-text");
    const txt = ta ? ta.value.trim() : "";
    if(!txt){ toast("先写点什么，再寄出去吧"); return; }
    if(!applyLetterReply(state, l, txt)){ toast("这封信已经回过了"); return; }
    saveToSlot("auto", state, "自动存档");
    toast(`回信已寄出（${l.name} 好感 +2）`);
    const dr = $("#drawer");
    if(dr && !dr.classList.contains("hidden")) openPanel("cave");
    openLetter(l.id);   /* 弹窗刷新为已回信态 */
  });
}
/* 仙府面板「江湖传闻」区：按日期倒序（最新在前），未读带红点 */
function rumorHtml(){
  const list = state && Array.isArray(state.rumors) ? state.rumors : [];
  if(!list.length) return `<p class="hint">四海风平，暂无传闻。若日子一晃过去三日以上，宗门变故、故人近况、坊市行情与天地异动，自会化作风声吹进此间。</p>`;
  return list.slice().reverse().map(r => `
<div class="rumor-item">${r.read ? "" : `<span class="rumor-dot"></span>`}<span class="rumor-txt">${esc(r.text)}</span>
<div class="rumor-meta">${esc(r.date)} · ${esc(r.type)}${r.rel && r.rel !== "无" ? " · " + esc(r.rel) : ""}</div></div>`).join("");
}
/* 主页仙府钮未读红点同步（renderHome 与打开仙府标已读后调用）
   v23：未读来信与未读传闻共用这颗红点——任一未读就亮 */
function syncRumorDot(){
  try{
    const btn = document.querySelector('.rail-btn[data-panel="cave"]');
    if(!btn) return;
    const unread = !!((state && Array.isArray(state.rumors) && state.rumors.some(r => !r.read)) ||
      (state && Array.isArray(state.letters) && state.letters.some(l => !l.read)));
    btn.classList.toggle("has-dot", unread);
  }catch(e){}
}
/* ─────────── v24：没灵感了（副 API 第五件杂活） ───────────
   玩家卡住不知道做什么时，给三个「现在就能迈出去的一步」。副 API 照近况
   （前情提要与未了线索/进行中任务/最近传闻/最亲近的人/当前地点）想卡，
   固定行格式便于解析；模型给不足三张、格式坏掉、或根本没接 API 时，代码
   兜底拼卡补齐——永远三张、永不空手。点卡只把行动填进输入框：发不发、
   改不改，都是玩家说了算，绝不替她按下发送。 */
const INSPIRE_SYSTEM_PROMPT = "你是这个修仙文字游戏的「灵感缪斯」。玩家卡住了，不知道接下来做什么。请根据给你的近况（前情提要、未了结的线索、进行中的任务、江湖传闻、关系亲近的人物、当前地点），给出 3 个可以立刻行动的故事由头。\n输出格式（严格遵守：共 3 行，每行一张卡，不要编号、不要标题、不要任何多余文字）：\n标题|钩子|建议行动\n一、标题 4–10 字，点出这张卡的戏眼。\n二、钩子一句话（20–40 字）：为什么值得去——悬念、牵挂或好处，要落在给定的线索上，不要凭空编造新人物、新地点。\n三、建议行动一句话：以玩家第一人称口吻写成一句可以直接发出的行动（例如「我去后山看看那株泛着异光的灵草」），具体、可执行。\n三张卡各走一路：可以一张顺着未了结的线索、一张去见某个人、一张与当前地点或最近的传闻相关；不要三张都写同一件事。";
let inspireBusy = false;      /* 灵感生成在途锁（按钮显「想一想…」期间防重复点） */
let inspireCardsNow = [];     /* 当前弹窗里的卡（点卡时按下标取行动） */
/* 近况打包：核心记忆（前情提要优先）+ 长期记忆近 5 条 / 进行中任务 / 最近传闻 /
   好感最高 3 位 NPC（带各自最近一条记忆）/ 当前地点与境界 */
function inspireContextText(st){
  const c = st.card;
  const core = (st.memory && Array.isArray(st.memory.core)) ? st.memory.core : [];
  const summaries = core.filter(l => typeof isSummaryLine === "function" && isSummaryLine(l));
  const coreTxt = (summaries.length ? summaries : core).slice(-4);
  const longs = (st.memory && Array.isArray(st.memory.long)) ? st.memory.long.slice(-5) : [];
  const quests = (st.quests && Array.isArray(st.quests.active)) ? st.quests.active : [];
  const step = MAIN_QUEST_STEPS[st.questStep] || MAIN_QUEST_STEPS[MAIN_QUEST_STEPS.length - 1];
  const rumors = Array.isArray(st.rumors) ? st.rumors.slice(-2) : [];
  const npcs = Object.values(st.npcs || {}).slice().sort((a, b) => b.affection - a.affection).slice(0, 3);
  return [
    `主角：${c.name}，现为 ${REALMS[st.realmIdx]}${REALM_STAGES[st.stageIdx]}，身在 ${st.location}；当前时间 ${fmtTime(st.time)}`,
    coreTxt.length ? `前情（核心记忆）：\n${coreTxt.join("\n")}` : "前情：（暂无）",
    longs.length ? `近来大事与未了线索：\n${longs.map(l => "· " + l).join("\n")}` : "",
    quests.length ? `进行中的任务：\n${quests.map(q => `· 《${q.title}》`).join("\n")}` : `进行中的任务：（暂无；眼下主线是「${step.title}」——${step.desc}）`,
    rumors.length ? `最近的江湖传闻：\n${rumors.map(r => "· " + r.text).join("\n")}` : "",
    npcs.length ? `关系最亲近的人：\n${npcs.map(n => {
      const mem = Array.isArray(n.memories) && n.memories.length ? n.memories[n.memories.length - 1] : "";
      return `· ${n.name}（${n.identity || "新识"}，好感 ${n.affection}）${mem ? "；近况：" + mem : ""}`;
    }).join("\n")}` : "关系最亲近的人：（暂无）"
  ].filter(Boolean).join("\n");
}
/* 灵感卡验格式：逐行解析「标题|钩子|建议行动」——段数不足/任一段为空整行丢弃，
   每段截断封顶；最多收 3 张（不足由代码兜底补齐，见 openInspire） */
function parseInspireCards(raw){
  const out = [];
  for(const ln of String(raw || "").split("\n").map(s => s.trim()).filter(Boolean)){
    if(out.length >= 3) break;
    const parts = ln.split("|").map(s => s.trim());
    if(parts.length < 3) continue;
    const title = parts[0].slice(0, 14), hook = parts[1].slice(0, 60), action = parts.slice(2).join("|").slice(0, 80);
    if(!title || !hook || !action) continue;
    out.push({ title, hook, action });
  }
  return out;
}
/* 代码兜底拼卡：任务 1（无进行中任务则主线）+ 最高好感 NPC 1（无人则静修）+
   地点/传闻 1（有传闻探传闻、无传闻逛本地）——全部取自本档真实状态，不编造 */
function fallbackInspireCards(st){
  const out = [];
  const qs = (st.quests && Array.isArray(st.quests.active)) ? st.quests.active : [];
  if(qs.length){
    out.push({ title: "悬着的差事", hook: `《${qs[0].title}》仍悬在簿上，办妥自有酬劳，也算了却一桩旧事。`, action: `我来着手完成任务：${qs[0].title}` });
  } else {
    const step = MAIN_QUEST_STEPS[st.questStep] || MAIN_QUEST_STEPS[MAIN_QUEST_STEPS.length - 1];
    out.push({ title: "主线在前", hook: step.desc || step.title, action: `我照着眼下的要紧事去做：${step.title}` });
  }
  const npcs = Object.values(st.npcs || {}).slice().sort((a, b) => b.affection - a.affection);
  if(npcs.length){
    const n = npcs[0];
    const mem = Array.isArray(n.memories) && n.memories.length ? n.memories[n.memories.length - 1] : "";
    out.push({ title: "故人可访", hook: mem ? `${n.name}那边的近况：${mem}` : `与${n.name}情分已至 ${n.affection}，久未晤面，不妨去探探他近况如何。`, action: `我去找${n.name}，叙叙旧，看看他近来如何` });
  } else {
    out.push({ title: "静坐观云", hook: "眼下尚未结交故人，不如先稳固根基，待他日再广结善缘。", action: "我寻一处灵脉清幽之地，静坐吐纳片刻" });
  }
  const rumors = Array.isArray(st.rumors) ? st.rumors : [];
  if(rumors.length){
    const r = rumors[rumors.length - 1];
    out.push({ title: "风声可探", hook: r.text, action: `我去打听打听这桩传闻的虚实：${r.text.slice(0, 24)}…` });
  } else {
    out.push({ title: "近处闲行", hook: `${st.location}今日风光正好，信步闲行，或有意外机缘。`, action: `我在${st.location}四处走走，看看有什么新鲜事` });
  }
  return out;
}
/* 灵感弹窗：三张卡纵列；点任意一张 → 行动填进剧情输入框（不发送）、弹窗关闭 */
function showInspireCards(cards, local){
  inspireCardsNow = cards;
  openModal(`
<div class="sec-title">没灵感了？</div>
<p class="hint">${local ? "这是本地灵感：没接上模型（或它一时没想好）时，系统按你的任务、熟人与所在之地临时拼的由头。" : "照你的近况想的三个由头。"}点一张卡，行动就填进输入框——改不改、发不发，都由你。</p>
${cards.map((cd, i) => `<button class="inspire-card" data-inspire="${i}"><div class="ic-title">${esc(cd.title)}</div><div class="ic-hook">${esc(cd.hook)}</div><div class="ic-act">${esc(cd.action)}</div></button>`).join("")}
<div class="m-actions"><button class="btn-cancel" data-close>再想想</button></div>`);
  $$("#modal [data-close]").forEach(b => b.addEventListener("click", closeModal));
  $$("#modal [data-inspire]").forEach(b => b.addEventListener("click", () => {
    const card = inspireCardsNow[+b.dataset.inspire];
    if(!card) return;
    const inp = $("#story-input");
    if(inp){ inp.value = card.action; try{ inp.focus(); }catch(e){} }
    closeModal();
  }));
}
/* 「没灵感了」入口：生成中按钮变「想一想…」并禁用；无 API 直接兜底卡（注明本地灵感）；
   副 API 返回不足 3 张时用兜底卡补齐到 3 张（同行动不重复补） */
async function openInspire(){
  if(!state){ toast("先创建角色吧"); return; }
  if(inspireBusy) return;
  if(sending){ toast("等这一回合写完，再来想下一步"); return; }
  const st = state;
  const fb = fallbackInspireCards(st);
  if(!hasSubApi(settings)){ showInspireCards(fb, true); return; }
  const btn = $("#btn-inspire");
  inspireBusy = true;
  if(btn){ btn.disabled = true; btn.textContent = "想一想…"; }
  let cards = [];
  try{
    const raw = await callLLM(settings, [
      { role: "system", content: INSPIRE_SYSTEM_PROMPT },
      { role: "user", content: inspireContextText(st) }
    ], "sub", { maxTokens: 512 });   /* 三张短卡，输出封顶省额度 */
    cards = parseInspireCards(raw);
  }catch(e){ cards = []; }            /* 失败静默：走兜底卡，玩家无感 */
  inspireBusy = false;
  if(btn){ btn.disabled = false; btn.textContent = "没灵感了"; }
  if(state !== st || !state) return;  /* 期间已换档：不弹别人的卡 */
  const merged = cards.slice(0, 3);
  for(const f of fb){ if(merged.length >= 3) break; if(!merged.some(m => m.action === f.action)) merged.push(f); }
  showInspireCards(merged.slice(0, 3), cards.length === 0);
}
/* ─────────── v24：名场面收藏 ───────────
   打动人的一幕不该随窗口滑走。剧情正文回合右上角的小星按条目 sid 切换收藏：
   收藏时把整回合正文原样抄进 state.scenes（抄本独立存档，日后回溯/原文滑出
   都不影响回看），上限 50 条——满了只提示先删，绝不偷偷删旧的。仙府画廊的
   封面取收藏时所在地点之图（走 findLocation → locImgFile 取图链，与地图卡、
   剧情横幅同源；查无此地回退主背景）。 */
const SCENE_MAX = 50;
function isSceneFav(sid){
  return !!(state && Array.isArray(state.scenes) && state.scenes.some(s => s.sid === sid));
}
/* 说话人侦测：与 renderStoryPara 同口径——首段以「NPC名：」开头且确有其人才记 */
function sceneSpeaker(text){
  const first = String(text || "").split(/\n+/).filter(Boolean)[0] || "";
  const m = first.match(/^([^：:\n]{1,10})：/);
  if(!m || !state) return "";
  const npc = Object.values(state.npcs || {}).find(n => n.name === m[1].trim());
  return npc ? npc.name : "";
}
/* 收藏切换：已收藏再点即取消；未收藏时先查上限（满 → 提示去仙府删，不落账） */
function toggleScene(sid){
  if(!state) return;
  if(!Array.isArray(state.scenes)) state.scenes = [];
  const i = state.scenes.findIndex(s => s.sid === sid);
  if(i >= 0){
    state.scenes.splice(i, 1);
    saveToSlot("auto", state, "自动存档");
    renderStory();
    toast("已取消收藏");
    return;
  }
  const entry = (state.story || []).find(t => t.sid === sid && t.role === "story");
  if(!entry) return;
  if(state.scenes.length >= SCENE_MAX){ toast(`名场面已经收满 ${SCENE_MAX} 条了，先去仙府删几条吧`, 3000); return; }
  state.scenes.push({
    id: "scn" + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
    sid, date: fmtTime(state.time), loc: state.location,
    text: entry.text, speaker: sceneSpeaker(entry.text)
  });
  saveToSlot("auto", state, "自动存档");
  renderStory();
  toast("已收进名场面，去仙府可以回看");
}
/* 画廊封面：收藏地点 → 地点图（固定/注册表地点都走 findLocation），无图回退主背景 */
function sceneCoverSrc(s){
  if(s.cover) return s.cover;   /* v48：结契场景卡自带封面（法阵图），不走地点图链 */
  const loc = state ? findLocation(state, s.loc) : null;
  return loc ? ASSET_LOC + locImgFile(loc) + ".webp" : "../assets/main_bg.webp";
}
/* 仙府面板「名场面」区：画廊卡片（封面 + 地点 + 首行节选 + 日期），最新收藏在前 */
function scenesHtml(){
  const list = state && Array.isArray(state.scenes) ? state.scenes : [];
  if(!list.length) return `<p class="hint">尚无留影。行至动心处，轻点回合右上角小星，便可将那一幕收进此处，日后慢慢翻看。</p>`;
  return `<div class="scene-grid">${list.slice().reverse().map(s => {
    const first = String(s.text || "").split("\n").map(x => x.trim()).filter(Boolean)[0] || "";
    const ex = first.length > 42 ? first.slice(0, 42) + "…" : first;
    return `<div class="scene-card" data-act="scene-open" data-id="${s.id}"><img class="scene-cover" src="${sceneCoverSrc(s)}" alt=""><div class="scene-info"><div class="scene-loc">${esc(s.loc || "")}</div><div class="scene-ex">${esc(ex)}</div><div class="scene-date">${esc(s.date || "")}</div></div></div>`;
  }).join("")}</div>`;
}
/* 名场面全文弹窗：正文按剧情同款段落渲染（说话人行带头像），带删除钮；
   删除后落账、关弹窗、仙府列表与剧情页星标一并刷新 */
function openScene(id){
  if(!state || !Array.isArray(state.scenes)) return;
  const s = state.scenes.find(x => x.id === id);
  if(!s) return;
  openModal(`
<div class="sec-title">名场面</div>
<p class="hint" style="margin-bottom:8px">${esc(s.date)} · ${esc(s.loc)}${s.speaker ? " · " + esc(s.speaker) : ""}</p>
<img class="scene-full-cover" src="${sceneCoverSrc(s)}" alt="">
<div class="letter-body scene-body">${String(s.text || "").split(/\n+/).filter(Boolean).map(renderStoryPara).join("")}</div>
<div class="m-actions"><button class="btn-cancel" data-close>合上</button><button class="btn-ok" id="scene-del">删除这条</button></div>`);
  $$("#modal [data-close]").forEach(b => b.addEventListener("click", closeModal));
  const del = $("#scene-del");
  if(del) del.addEventListener("click", () => {
    state.scenes = state.scenes.filter(x => x.id !== s.id);
    saveToSlot("auto", state, "自动存档");
    closeModal();
    const dr = $("#drawer");
    if(dr && !dr.classList.contains("hidden")) openPanel("cave");
    renderStory();
    toast("已删除这条名场面");
  });
}
function undoTurn(){
if(sending ||!state) return;
const snap = popSnapshot(state);
if(!snap){ toast("没有可回溯的回合了"); return;}
state = snap;
saveToSlot("auto", state, "自动存档");
renderStory(); renderHome();
const undoInp = $("#story-input");   /* v33：被回溯那回合的输入回填输入框（审查 P2-10），想改想重发都行 */
if(undoInp && lastTurnInput) undoInp.value = lastTurnInput;
toast("已回溯到上一回合之前");
}
/* v38：重试本回合（重演）——生成成功但不喜欢最新一回合时用：回滚到该回合的
   发送前快照，再用 lastTurnInput 原样重发。与 undoTurn 的差别只在收尾：不回填
   输入框（输入不经过输入框、直接重发）、回滚后立即自动存档（与 undoTurn 同口径，
   中途关页不丢档）；与 v33 offerRetry 的差别在时机：那个管生成失败，这个管
   生成成功后的反悔。落账口径：快照先 pop、doTurn 再 push 一份等价快照，成功后
   才结算落账——栈深与一次正常发送完全一致，不重复压栈、不重复落账 */
function rerollTurn(){
if(sending || !state) return;
/* v58：先查 API 再动快照——没配 API 时若先 pop 回滚再被 doTurn 拦下，玩家
   会白白丢掉这一回合且只看到一句提示 */
if(!hasApi(settings)){ showApiGuide(); openApiMissingPrompt(); return; }
const text = lastTurnInput;
if(!text || !state.snapshots || !state.snapshots.length){ toast("没有可重试的回合了"); return; }
const snap = popSnapshot(state);
if(!snap){ toast("没有可重试的回合了"); return; }
state = snap;
saveToSlot("auto", state, "自动存档");
renderHome();
doTurn(text, false);
}

/* ─────────── 抽屉面板 ─────────── */
const PANEL_TITLES = { char:"角色", bag:"背包", quest:"任务", map:"九州舆图", cave:"仙府", system:"系统",
  shop:"商城", alchemy:"炼丹", forge:"炼器", lottery:"抽奖", heart:"心声", realm:"秘境", achieve:"成就", contract:"契约"};
function openPanel(kind){
if(!state && kind!== "system"){ toast("先创建角色吧"); showView("#view-create"); return;}
$("#drawer-title").textContent = PANEL_TITLES[kind] || "面板";
$("#drawer-body").innerHTML = PANEL_RENDER[kind]? PANEL_RENDER[kind](): "";
$("#drawer-body").scrollTop = 0;   /* v32：切抽屉滚动归零——否则在任务页滑过再开地图，第一张地点卡会被裁掉半截 */
$("#drawer-mask").classList.remove("hidden");
$("#drawer").classList.remove("hidden");
if(PANEL_BIND[kind]) PANEL_BIND[kind]();
/* v21：打开仙府即把江湖传闻标已读——本次打开的列表仍带红点（渲染在前），
   落账后主页红点随之熄灭，下次打开列表也不再带点 */
if(kind === "cave" && state && Array.isArray(state.rumors) && state.rumors.some(r => !r.read)){
state.rumors.forEach(r => { r.read = true; });
saveToSlot("auto", state, "自动存档");
syncRumorDot();
}
}
function closePanel(){
$("#drawer-mask").classList.add("hidden");
$("#drawer").classList.add("hidden");
}

const ITEM_ICON = {"丹药":"丹","食物":"食","酒食":"酒","饰品":"饰","法器":"器","书籍":"书","花草":"草","材料":"材","杂物":"杂"};   /* v32：原为彩色 Emoji，无图兜底改单字字标（.bi/.item-ico-big 走 --brush 书法体 + 深玉色，印章式） */

/* v32：细线 SVG 图标集（描边随 currentColor）——替代 ✕/➤/✎/🗑/↻/★☆/✔✘/▶ 等字形图标：
   这些字符在部分安卓字体里缺字形、会渲染成缺字方框；内联 SVG 不依赖任何图标字体 */
const ICO_CHECK = `<svg class="ic ic-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5"/></svg>`;
const ICO_CROSS = `<svg class="ic ic-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/></svg>`;
const ICO_PLAY = `<svg class="ic ic-inline" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 4.8 19 12 7.5 19.2z"/></svg>`;
const ICO_PENCIL = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.6 19.4 5.7 14.9 16.9 3.7a1.9 1.9 0 0 1 2.7 0l.7.7a1.9 1.9 0 0 1 0 2.7L9.1 18.3l-4.5 1.1Z"/><path d="M14.9 5.7l3.4 3.4"/></svg>`;
const ICO_TRASH = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6.5h16"/><path d="M6.5 6.5 7.4 20h9.2l.9-13.5"/><path d="M9.5 6.5v-3h5v3"/><path d="M10.2 10.5v6M13.8 10.5v6"/></svg>`;
const ICO_STAR = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.4l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.9 6.6 19.9l1.2-6L3.3 9.7l6.1-.7z"/></svg>`;
const ICO_REROLL = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.8 3.2v4.6h-4.6"/></svg>`;
const ICO_LEDGER = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="3.5" width="13" height="17" rx="1.5"/><path d="M9.3 8.2h6M9.3 12h6M9.3 15.8h3.8"/></svg>`;

/* ─────────── v36 抽奖转盘 ───────────
   扇区几何为转盘原图实测（角度 = 自正上方顺时针，单位度；测法与逐格数据见
   BUILD_NOTES 的 v36 条目）：红格 = UR、米金格 = SSR、竹青格 = SR、深玉格 = R。 */
const WHEEL_SECTORS = [
  { rarity:"SR", center:51.7, width:43.6 }, { rarity:"UR", center:91.0, width:35.1 },
  { rarity:"SSR", center:129.6, width:42.0 }, { rarity:"R", center:180.2, width:59.3 },
  { rarity:"SR", center:231.1, width:42.3 }, { rarity:"R", center:269.1, width:33.8 },
  { rarity:"SR", center:307.8, width:43.6 }, { rarity:"R", center:359.8, width:60.3 },
];
let wheelRot = 0, wheelSpinning = false;
function lotteryHintHTML(){
const tickets = state.inventory.filter(i => i.name === "抽奖券").reduce((s, i) => s + i.count, 0);
const w = Object.fromEntries(lotteryWeights(state));
const fmtW = n => Math.round(n * 10) / 10;
return `概率基准（系统000 亲口承认的）：R 55% · SR 28% · SSR 12% · UR 5%；你的气运（道心 ${state.card.attrs["道心"]}）微调后，当前实际为 R ${fmtW(w.R)}% · SR ${fmtW(w.SR)}% · SSR ${fmtW(w.SSR)}% · UR ${fmtW(w.UR)}%。<br>费用：抽奖券 ×1${tickets ? `（现有 ${tickets} 张）` : ""}，或 ${LOTTERY_COST_STONE} 灵石（现有 ${state.stone}）。<br>也可以用欢愉值抽：<button class="mini-btn" data-act="draw-joy" ${state.joy >= LOTTERY_COST_JOY ? "" : "disabled"}>欢愉抽 · ${LOTTERY_COST_JOY} 欢愉</button> <span>现有欢愉 ${state.joy}${state.joy >= LOTTERY_COST_JOY ? "" : "（不足，攒够再来）"}</span>，奖池与概率与券抽完全一致。`;
}
/* 按稀有度选格并转动盘面：总转角 = 当前角 + 5 圈 + 对位差角（含落点随机偏移），
   停稳（transitionend，超时兜底）后回调揭晓。reduced-motion 或无盘面时直接回调。 */
function spinWheel(rarity, done){
const disc = $("#wheel-disc"), btn = $("#btn-draw"), ptr = $("#wheel-pointer");
const reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
if(!disc || reduced){ if(done) done(); return; }
const cands = WHEEL_SECTORS.filter(s => s.rarity === rarity);
const sec = cands[Math.floor(Math.random() * cands.length)];
const off = (Math.random() * 2 - 1) * sec.width * 0.3;
const curMod = ((wheelRot % 360) + 360) % 360;
const delta = ((off - sec.center - curMod) % 360 + 360) % 360;
const target = wheelRot + 5 * 360 + delta;
wheelSpinning = true;
if(btn) btn.disabled = true;
let revealed = false;
const reveal = () => {
if(revealed) return; revealed = true;
wheelRot = ((target % 360) + 360) % 360;
disc.style.transition = "none";
disc.style.transform = `rotate(${wheelRot}deg)`;
wheelSpinning = false;
if(btn) btn.disabled = false;
if(done) done();
};
disc.style.transition = "none";
disc.style.transform = `rotate(${wheelRot}deg)`;
void disc.offsetWidth;
disc.style.transition = "transform 4.2s cubic-bezier(.12,.8,.08,1)";
disc.style.transform = `rotate(${target}deg)`;
disc.addEventListener("transitionend", reveal, { once:true });
setTimeout(reveal, 4600);
/* 指针弹动：rAF 追踪盘面累计转角，每扫过约一格（45°）拨一下指针根部 */
let lastAng = null, cum = wheelRot, lastTick = Math.floor(wheelRot / 45);
const t0 = performance.now();
const frame = now => {
if(revealed) return;
const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(disc).transform || "");
if(m && ptr){
const p = m[1].split(",").map(Number);
let ang = Math.atan2(p[1], p[0]) * 180 / Math.PI; if(ang < 0) ang += 360;
if(lastAng !== null){
let d = ang - lastAng; if(d < -180) d += 360; if(d > 180) d -= 360;
cum += d;
const tick = Math.floor(cum / 45);
if(tick !== lastTick){
lastTick = tick;
ptr.animate([{ transform:"rotate(0deg)" }, { transform:"rotate(-17deg)", offset:.35 }, { transform:"rotate(0deg)" }], { duration:120, easing:"ease-out" });
}
}
lastAng = ang;
}
if(now - t0 < 4500) requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
}

/* v70：性别明示——取 card.sex；老档字段缺失时按现有头像池口径兜底
   （主角肖像在池中的那张自带 sex 字段，据肖像反推），再兜不住显「未录」，不显空 */
function sexTextOf(c){
if(c.sex === "男" || c.sex === "女") return c.sex;
const hit = PORTRAIT_POOL.find(p => portraitPath(p.file) === c.portrait);
return (hit && hit.sex) || "未录";
}
/* v70：携带栏（角色面板身份行下方）——四位以小标签挂出当前穿戴名，空位
   显淡字「空」；等阶行头（派生名目）缀「行头」，自选穿戴件旁挂「卸下」钮
   （data-act=unwear），晋升留下的旧腰牌在末尾以「旧物」纪念位并列 */
function carryBarHtml(state, c){
const disp = wornDisplay(state);
const tag = d => {
if(!d.text) return (d.label === "佩" || d.label === "印") ? "" : `<span class="tag" style="opacity:.45">${d.label}〔空〕</span>`;
return `<span class="tag${d.outfit ? " gold" : ""}">${d.label}〔${esc(d.text)}〕${d.outfit ? " · 行头" : ""}</span>${d.slot ? `<button class="mini-btn" data-act="unwear" data-slot="${d.slot}">卸下</button>` : ""}`;
};
const keeps = (state.keepsakeBadges || []).map(nm => `<span class="tag">旧物〔${esc(nm)}〕</span>`).join("");
return `<div class="kv"><span>携带</span><b style="line-height:2.1">${disp.map(tag).join("")}${keeps}</b></div>`;
}
const PANEL_RENDER = {
char(){
const c = state.card, expMax = expMaxFor(state.realmIdx, state.stageIdx);
const camp = playerCamp(state);
/* v14 属性影响（代码判定，公式见 BUILD_NOTES 第 46 条）：把当前生效的修正值明示给玩家 */
const judgeHtml = `
<div class="kv"><span>修炼收益（资质 ${c.attrs["资质"]}）</span><b>×${expGainMult(state).toFixed(2)}</b></div>
<div class="kv"><span>大境界突破成功率（资质）</span><b>约 ${Math.round(breakthroughChance(state))}%</b></div>
<div class="kv"><span>炼丹成丹率（灵力 ${c.attrs["灵力"]}）</span><b>${alchemyRate(state)}%</b></div>
<div class="kv"><span>炼器熟练加成（熟练 ${state.forge ? state.forge.exp : 0} 点）</span><b>+${forgeBonus(state)}%</b></div>
<div class="kv"><span>静修积累（灵力）</span><b>每日 +${Math.floor((c.attrs["灵力"] || 0) / 12)} 修为</b></div>
<div class="kv"><span>坊市价格（声望 ${c.attrs["声望"]}）</span><b>×${shopPrice(state, { price:100 }).factor}</b></div>
<div class="kv"><span>心魔劫胜算（道心 ${c.attrs["道心"]}）</span><b>约 ${Math.round(xinmoWinRate(state))}%</b></div>
${state.xinmo && state.xinmo.active ? `<div class="kv"><span>心魔劫</span><b>进行中（第 ${Math.min((state.xinmo.turns || 0) + 1, 3)}/3 回合 · 目标 ${esc(state.xinmo.targetRealm)}）</b></div>` : ""}
${xinmoMarkActive(state) ? `<div class="kv"><span>心魔未退（余 ${state.xinmoMark - absDay(state.time)} 天）</span><b>大境界突破率 -10%（已计入上方）</b></div>` : ""}
<div class="kv"><span>探索发现（敏感 ${c.attrs["敏感"]}）</span><b>${c.attrs["敏感"] >= 70 ? "敏锐" : c.attrs["敏感"] >= 45 ? "寻常" : "迟钝"}</b></div>
<div class="kv"><span>赠礼心意（容貌+媚骨）</span><b>×${clamp(1 + ((c.attrs["容貌"] - 50) + (c.attrs["媚骨"] - 50)) / 200, 0.6, 1.5).toFixed(2)}</b></div>`;
const npcHtml = Object.values(state.npcs).map(n => `
<div class="npc-card">
<div class="npc-top"><span class="npc-head">${npcPortrait(n)? `<img class="npc-ava" src="${npcPortrait(n)}" alt="">`: ""}<span class="npc-name">${esc(n.name)}</span></span><span class="npc-id">${esc(n.identity)}${n.sect? " · " + esc(n.sect): ""}</span></div>
<div class="aff-bar"><i style="width:${n.affection}%"></i></div>
<div class="aff-num">好感 ${n.affection} / 100 <button class="icon-btn" data-act="fix-aff" data-id="${n.id}" title="手动修正好感（结算三保险）">${ICO_PENCIL}</button></div>
<div style="margin-top:6px"><button class="mini-btn" data-act="npc-cycle" data-id="${n.id}">换一张</button> <button class="mini-btn" data-act="npc-pick" data-id="${n.id}">换成我的图</button>${n.portraitCustom? ` <button class="mini-btn" data-act="npc-reset" data-id="${n.id}">恢复池图</button> <span class="hint">头像用的是你选的图</span>`: ""}</div>
<div class="hint">${n.prefsKnown
? `喜好档案：喜欢 ${n.prefs.likeCat.join("、")} / ${n.prefs.likeTag.join("、")}；讨厌 ${n.prefs.dislikeCat.join("、")}；忌讳 ${n.prefs.tabooCat.join("、")}`
: "喜好档案：尚未摸清（赠送时若命中或触雷，便能发现）"}</div>
${n.persona ? `<div class="hint">小传：${esc(n.persona)}</div>` : ""}
${(() => { const ct = contractOf(state, n.id); if(ct){ const T = CONTRACT_TYPES[ct.type]; return `<div class="hint">已结之契 · ${T.label}（${ct.date}）：好感不低于 ${T.floor}，赠礼心意另有加成，来信也更勤。</div>`; } const okAny = ["partner","mentor","beast"].some(t => contractEligibility(state, n, t).ok); const why = contractEligibility(state, n, "mentor").reason || contractEligibility(state, n, "beast").reason; return `<div style="margin-top:6px"><button class="mini-btn" data-act="contract-open" data-id="${n.id}" ${okAny ? "" : "disabled"}>结契</button>${okAny ? "" : ` <span class="hint">${esc(why)}</span>`}</div>`; })()}
</div>`).join("") || `<p class="hint">尚未结识任何人。进入剧情，世界自会把人送到你面前。</p>`;
/* v15：名牌文案缩为一行「姓名 · 宗门+身份」（「坐镇XX峰」拿掉——下方所在地行已有完整显示）；
   字号按总字数阶梯缩放，配合 CSS 的 nowrap，保证任何宗门名+身份组合都单行落在牌面内区 */
const plateText = `${c.name} · ${c.route === "rogue"? "散修": c.sect + (c.route === "master"? "师尊": "弟子")}`;
const plateLen = [...plateText].length;
const plateFs = plateLen > 20? ".58rem": plateLen > 18? ".60rem": plateLen > 16? ".68rem": plateLen > 14? ".78rem": plateLen > 12? ".88rem": plateLen > 10? "1.06rem": "";
const heroImg = heroPortrait(c);
return `
<div class="nameplate-banner"><span${plateFs? ` style="font-size:${plateFs}"`: ""}>${esc(plateText)}</span></div>
<div class="kv"><span>肖像</span><b class="char-ava-cell">${heroImg? `<img class="char-ava" src="${heroImg}" alt="">`: ""}<span class="char-ava-btns"><button class="mini-btn" data-act="cycle-avatar">换一张</button><button class="mini-btn" data-act="pick-avatar">从手机选图</button>${c.portraitCustom? `<button class="mini-btn" data-act="reset-avatar">恢复默认</button>`: ""}</span></b></div>
<div class="kv"><span>境界</span><b>${REALMS[state.realmIdx]}${REALM_STAGES[state.stageIdx]}</b></div>
${c.route === "master" ? `<div class="kv"><span>身份</span><b>${esc(c.sect)} · 师尊（坐镇${esc(c.peak || "师尊峰")}）</b></div>` : c.route === "rogue" ? `<div class="kv"><span>身份</span><b>散修（无门无派）</b></div>` : `<div class="kv"><span>身份</span><b>${esc(c.sect)} · ${esc(discipleRank(state) || "外门")}弟子</b></div>`}
<div class="kv"><span>性别</span><b>${esc(sexTextOf(c))}</b></div>
${currentAge(state) != null ? `<div class="kv"><span>年龄</span><b>${currentAge(state)} 岁</b></div>` : ""}
${carryBarHtml(state, c)}
${camp? `<div class="kv"><span>阵营</span><b>${camp}（声望在此界是${camp === "魔道"? "凶名": camp === "正道"? "美名": "不偏不倚的名声"}）</b></div>`: ""}
<div class="exp-wrap"><i style="width:${Math.min(100, state.exp/expMax*100)}%"></i></div>
<div class="kv"><span>修为</span><b>${state.exp} / ${expMax}</b></div>
<div class="kv"><span>灵石</span><b>${state.stone} <button class="icon-btn" data-act="fix-res" data-k="stone">${ICO_PENCIL}</button></b></div>
<div class="kv"><span>欢愉值（累计 ${state.joyTotal}）</span><b>${state.joy} <button class="icon-btn" data-act="fix-res" data-k="joy">${ICO_PENCIL}</button></b></div>
<div class="kv"><span>灵根</span><b>${c.rootGrade} · ${c.rootAttr.join("、")}</b></div>
<div class="kv"><span>体质 / 种族</span><b>${c.physique} / ${c.race}</b></div>
<div class="kv"><span>所在地</span><b>${esc(state.location)}</b></div>
<div class="sec-title">主控人设</div>
<textarea class="persona-edit" id="panel-persona" rows="8" maxlength="3000" placeholder="主角的性子、来历、说话的味儿……（留空则不递给主笔）">${esc(c.persona || "")}</textarea>
<div class="char-count" id="panel-persona-count">已写 ${(c.persona || "").length} / 3000</div>
<div style="margin-top:6px"><button class="mini-btn" data-act="save-persona">保存人设</button> <span class="hint">改完点保存，即存进本存档；此后每回合原样递给主笔，照此立人。</span></div>
<div class="sec-title">十维属性</div>
<div class="attr-grid">${ATTR_NAMES.map(n => `<div class="attr-item"><span class="an">${n}</span><span class="attr-bar"><i style="width:${c.attrs[n]}%"></i></span><span class="av">${c.attrs[n]}</span></div>`).join("")}</div>
<div class="sec-title">属性影响（代码判定）</div>
${judgeHtml}
<div class="sec-title">当前状态</div>
${state.statuses.length? state.statuses.map(s => `<div class="kv"><span>${esc(s.name)}</span><b>${esc(s.note || "")}</b></div>`).join(""): `<p class="hint">无特殊状态。</p>`}
<div class="sec-title">人物 · 好感账本</div>
${npcHtml}
<p class="hint">数值行末的铅笔钮为手动修正入口：AI 结算万一出错，可在这里把数值改回来（结算三保险之三）。</p>`;
},
bag(){
if(!state.inventory.length) return `<p class="hint">背包空空如也。剧情中获得的物品会按「大类 + 标签」入池登记，点开任意物品可看它的档案卡。</p>`;
return `<div class="bag-grid">${state.inventory.map(i => `
<button class="bag-cell" data-act="item" data-iid="${i.iid}">
<span class="bc">×${i.count}</span><div class="bi">${itemIconPath(i.name, i.cat)? `<img class="bi-img" src="${itemIconPath(i.name, i.cat)}" alt="">`: (ITEM_ICON[i.cat] || "物")}</div>
<div class="bn">${esc(i.name)}</div><div class="bcat">${i.cat} · ${i.grade}</div>
</button>`).join("")}</div>
<p class="hint" style="margin-top:10px">点开物品可查看档案卡（来历 / 流转记录），并可赠送给已结识的人——赠送的好感由代码按「物品分类 × 对方喜好」结算。</p>`;
},
quest(){
ensureQuests(state);
maybeGenerateDailyQuests(state);   /* v44：今日委托若还待副 API 拟稿，打开面板时顺手催一下（落账后本面板自会重渲染） */
const hasSkip = state.inventory.some(i => i.name === "跳过任务券");
const kindLabel = q => q.kind === "weekly" ? "【周常】" : q.kind === "story" ? "【剧情】" : "【日常】";
const qCard = q => `
<div class="quest-card">
<div class="si-top"><span class="si-name">${kindLabel(q)}${q.source === "local" ? "【本地生成】" : ""}${esc(q.title)}</span><span class="q-reward">欢愉 +${q.reward}</span></div>
<p class="si-desc">${esc(q.desc)}${q.kind === "story" && typeof q.expiresDay === "number" ? `<br><span class="hint">江湖际遇：再搁 ${Math.max(0, q.expiresDay - absDay(state.time))} 日便算作罢，不接亦无妨。</span>` : ""}</p>
<div style="display:flex;gap:7px">
<button class="mini-btn" data-act="q-go" data-qid="${q.qid}">去完成</button>
${hasSkip ? `<button class="mini-btn" data-act="q-skip" data-qid="${q.qid}">用券跳过</button>` : ""}
</div></div>`;
const mainHtml = MAIN_TRIGGERS.map(t => {
const done = state.quests.mainClaimed.includes(t.id);
return `<div class="kv"><span>${done ? ICO_CHECK : "·"} ${t.title}</span><b>${done ? "已达成 · 欢愉 +" + t.joy : "欢愉 +" + t.joy}</b></div><p class="hint" style="margin:2px 0 8px">${t.desc}</p>`;
}).join("");
/* v45：入门节拍进度（链已启动才出：逐拍打勾/进行中/未至，附拍说明） */
const beatsHtml = (() => {
if(typeof entryChainFor !== "function") return "";
const ch = entryChainFor(state); if(!ch) return "";
const eb = state.entryBeat; if(!eb || eb.chain !== ch.key) return "";
const rows = ch.beats.map((b, i) => `<div class="kv"><span>${eb.done || i < eb.idx ? ICO_CHECK : i === eb.idx ? ICO_PLAY : "·"} ${b.title}</span><b>${esc(b.desc)}</b></div>`).join("");
return `<div class="sec-title">${ch.key === "master" ? "立峰节拍" : "入门节拍 · " + esc(state.card.sect)}</div>` + rows;
})();
return `<div class="scroll-banner" aria-hidden="true"></div><div class="sec-title sec-title-ling">${ICO_LEDGER}系统委托<span class="sec-note">随剧情日日更迭 · 每七日另添一桩周常</span></div>` +
`<div class="quest-refresh-row"><button class="mini-btn" data-act="q-refresh"${questRefreshBusy ? " disabled" : ""}>${questRefreshBusy ? "系统000 拟稿中…" : "刷新委托"}</button><span class="hint">照眼下剧情现拟一批：没接的才换，已点「去完成」的与际遇委托不动，免费。</span></div>` +
(state.quests.active.length ? state.quests.active.map(qCard).join("") : `<p class="hint">今日差事已了，明日再来讨活。</p>`) +
`<p class="hint">规矩：点「去完成」入局，在故事里把差事办妥，归来时系统000 自会替你对账记功。累计已办成 ${state.quests.done} 桩（每满 3 桩赠抽奖券 1 张）。</p>` +
`<p class="hint">${esc(acceptProfileLine(state))}</p>` +
`<div class="sec-title">主线（触发达成即发放）</div>` + mainHtml +
`<div class="sec-title">入门进程</div>` +
MAIN_QUEST_STEPS.map((s, i) => `<div class="kv"><span>${i < state.questStep ? ICO_CHECK : i === state.questStep ? ICO_PLAY : "·"} ${s.title}</span></div>`).join("") +
beatsHtml;
},
map(){
return `<div class="map-grid">${allLocations(state).map(l => `
<div class="map-card ${state.location === l.name || state.location.startsWith(l.name.split(" ")[0])? "here": ""}">
<img src="${ASSET_LOC}${locImgFile(l)}.webp" alt="">
<div class="mc-body"><div class="mc-name">${esc(l.name)}${l.home? ` <span class="tag gold">本宗</span>`: ""}</div><div class="mc-desc">${esc(l.desc)}</div>
<button class="mc-go" data-act="travel" data-loc="${esc(l.name)}">前往</button>${l.home? `<button class="mc-go" data-act="sect-lore">宗门档案</button>`: ""}</div>
</div>`).join("")}</div>
<p class="hint" style="margin-top:10px">舆图只画山水，不写戏文：踏足之后逢何人何事，全凭天地法则与你的举止当场化生。途经的新地界，皆会添入此图。</p>`;
},
cave(){
const made = state.inventory.filter(i => i.origin === "造化");
const cells = [["商","商城","shop",""],["丹","炼丹","alchemy",""],["奖","抽奖","lottery",""],["心","心声","heart",""],["境","秘境","realm",""],
["器","炼器","forge",""],["成","成就","achieve",""],["契","契约","contract",""],["鉴","图鉴","","见下方"]];   /* v32：格面原为彩色 Emoji，改单字字标（.ci 走 --brush + 金圈，印章式）；v46：「器」格启用（炼器落地）；v48：「成」「契」格启用（成就/契约落地） */
return `<img class="cave-banner" src="${ASSET_LOC}xianfu_bg.webp" alt="" onerror="this.style.display='none'">
<div class="cave-grid">
${cells.map(([i,n,k,p]) => k
? `<button class="cave-cell" data-act="cave" data-k="${k}"><span class="ci">${i}</span>${n}${state.secretRun && k === "realm" ? '<span class="cphase">进行中</span>' : ""}</button>`
: `<div class="cave-cell off"><span class="ci">${i}</span>${n}<span class="cphase">${p}</span></div>`).join("")}
</div>
<p class="hint">仙府虽小，五脏俱全——行囊之外，别有洞天。</p>
<div class="sec-title">图鉴 · 造化</div>
${made.length? made.map(i => `<div class="kv"><span>${esc(i.name)}</span><b>${i.cat} · ${i.grade}</b></div>`).join(""): `<p class="hint">尚无录册。凡亲手收入池中之物，皆会留名于此。</p>`}
${state.learned.length ? `<div class="sec-title">已领悟功法</div>` + state.learned.map(g => `<div class="kv"><span>《${esc(g)}》</span><b>已掌握</b></div>`).join("") : ""}
${state.titles.length ? `<div class="sec-title">称号</div>` + state.titles.map(t => `<div class="kv"><span>「${esc(t)}」</span></div>`).join("") : ""}
<div class="sec-title">名场面</div>
${scenesHtml()}
<div class="sec-title">信匣</div>
${lettersHtml()}
<div class="sec-title">江湖传闻</div>
${rumorHtml()}`;
},

shop(){
const byCat = {};
for(const it of SHOP_ITEMS){ (byCat[it.cat] = byCat[it.cat] || []).push(it); }
const repF = shopPrice(state, { price:100 }).factor;
return `<p class="hint" style="margin-bottom:10px">系统000 的货铺，只认灵石。你手头现有 <b style="color:var(--gold)">${state.stone}</b> 灵石。秘籍买下即刻领悟（限购 1）；改造之物买下立效；余者悉数入囊。${repF !== 1 ? `<br>你这点声望（${state.card.attrs["声望"]}）在坊市颇有薄面：全场作价 ×${repF}，已按折后标明。` : ""}</p>` +
`<div class="sec-title">欢愉兑换</div>` +
`<p class="hint" style="margin-bottom:8px">这一区不收灵石，只收欢愉值（现有 <b style="color:var(--gold)">${state.joy}</b> 点；花的是当前欢愉，累计之数不动）。</p>` +
JOY_SHOP.map(row => `<div class="shop-item"><div class="si-main"><div class="si-top"><span class="si-name">${esc(row.name)}</span><span class="si-price">${row.price} 欢愉</span></div><button class="si-buy" data-act="joy-buy" data-name="${esc(row.name)}" ${state.joy < row.price ? "disabled" : ""}>${state.joy < row.price ? "欢愉不足" : "兑换"}</button></div></div>`).join("") +
SHOP_CATS.map(cat => `<div class="sec-title">${cat}</div>` + byCat[cat].map(it => {
const learned = it.kind === "gongfa" && state.learned.includes(it.name);
const sp = shopPrice(state, it);
const cant = learned || state.stone < sp.price;
return `<div class="shop-item with-ico">
${itemIconPath(it.name, it.gameCat)? `<img class="si-ico" src="${itemIconPath(it.name, it.gameCat)}" alt="">`: ""}
<div class="si-main">
<div class="si-top"><span class="si-name">${esc(it.name)}</span><span class="si-price">${sp.factor !== 1 ? `<s>${it.price}</s> ` : ""}${sp.price} 灵石</span></div>
<p class="si-desc">${esc(it.desc)}${state.shopBought[it.name] ? `（已购 ${state.shopBought[it.name]}）` : ""}</p>
<button class="si-buy" data-act="buy" data-name="${esc(it.name)}" ${cant ? "disabled" : ""}>${learned ? "已领悟" : state.stone < sp.price ? "灵石不足" : "购买"}</button>
</div></div>`; }).join("")).join("");
},
alchemy(){
const rate = alchemyRate(state);
const own = n => { const it = state.inventory.find(i => i.name === n); return it ? it.count : 0; };
return `<p class="hint" style="margin-bottom:10px">丹房小灶：凑齐药材便能开炉。眼下成丹约 <b>${rate}%</b>（随灵力与体质高低而动）；火候极佳可得双份极品，亦或药性走偏；纵使炸炉，也有微末可能沾染丹气。</p>` +
ALCHEMY_RECIPES.map((r, i) => {
const needTxt = Object.entries(r.needs).map(([m, n]) => `${m} ${own(m)}/${n}`).join(" · ");
const ok = Object.entries(r.needs).every(([m, n]) => own(m) >= n);
return `<div class="shop-item">
<div class="si-top"><span class="si-name">${esc(r.out)}</span><span class="q-reward">${ITEM_CATALOG[r.out] ? ITEM_CATALOG[r.out].grade : ""}</span></div>
<p class="si-desc">材料：${needTxt}</p>
<button class="si-buy" data-act="craft" data-i="${i}" ${ok ? "" : "disabled"}>${ok ? "开炉炼制" : "材料不足"}</button>
</div>`; }).join("") +
`<p class="hint">药材多得自历练与秘境所获，如凝露草、朱果、雪莲、月光花之属。</p>`;
},
forge(){
const fg = state.forge || { exp:0, made:[] };
const own = n => { const it = state.inventory.find(i => i.name === n); return it ? it.count : 0; };
/* 顶部 banner 位：炼器炉图（v48 接线，圆圆自生抠图）——炉体近方形，
   走 .forge-banner 居中完整呈现（contain 口径，不 cover 裁切）；文件缺失时 onerror 静默隐藏 */
return `<img class="forge-banner" src="assets/ui/forge_banner.png" alt="" onerror="this.style.display='none'">
<p class="hint" style="margin-bottom:10px">器房炉火：凑齐矿、玉、兽材、灵木便能开炉。成功率随灵力（驭火）、体态（手稳）与炼器熟练而动；纵使炼废，材料也只损耗一半上下，每样总留一件作火种。眼下炼器熟练 <b>${fg.exp}</b> 点（成功率 +${forgeBonus(state)}）。</p>` +
FORGE_RECIPES.map((r, i) => {
const rate = forgeRate(state, r);
const needTxt = Object.entries(r.need).map(([m, n]) => `${m} ${own(m)}/${n}`).join(" · ");
const ok = Object.entries(r.need).every(([m, n]) => own(m) >= n);
return `<div class="shop-item">
<div class="si-top"><span class="si-name">${esc(r.name)}</span><span class="q-reward">${r.grade} · 成功率 ${rate}%</span></div>
<p class="si-desc">${esc(r.desc)}</p>
<p class="si-desc">材料：${needTxt}</p>
<button class="si-buy" data-act="forge-craft" data-i="${i}" ${ok ? "" : "disabled"}>${ok ? "开炉炼制" : "材料不足"}</button>
</div>`; }).join("") +
(fg.made.length ? `<p class="hint">已亲手炼成：${fg.made.map(esc).join("、")}。</p>` : "") +
`<p class="hint">材料多得自历练与秘境所获，坊市货架上也常备玄铁、灵木、玉髓之属。</p>`;
},
achieve(){
/* v48 成就面板：顶部进度 + 四类分组；已解锁彩色徽记 + 解锁日期，
   未解锁灰度徽记（.off 走 CSS filter）+ 条件与奖励文案 */
const got = Object.keys(state.achievements || {}).length;
const groups = ACH_GROUPS.map(g => `<div class="sec-title">${g}</div>` + ACHIEVEMENTS.filter(a => a.group === g).map(a => {
const un = (state.achievements || {})[a.id];
return `<div class="ach-row">
<img class="ach-ico${un ? "" : " off"}" src="assets/ui/ach_${a.icon}.png" alt="">
<div class="ach-main"><div class="si-top"><span class="si-name">${esc(a.name)}</span>${un ? `<span class="q-reward">${esc(un.date)} 达成</span>` : ""}</div>
<p class="si-desc">${esc(a.desc)}${un ? "" : `（尚未达成${a.reward ? ` · 达成奖励 ${achRewardText(a.reward)}` : ""}）`}</p></div></div>`;
}).join("")).join("");
return `<p class="hint" style="margin-bottom:10px">成就名录：已达成 <b style="color:var(--gold)">${got} / ${ACHIEVEMENTS.length}</b>。行过的路、炼过的器、系过的人，皆在此处留名。</p>` + groups;
},
contract(){
/* v48 契约面板：顶部法阵横幅整幅（16:9 全宽，不缩略不裁切）+ 已契名单 */
const list = Array.isArray(state.contracts) ? state.contracts : [];
const rows = list.map(ct => {
const n = state.npcs[ct.npcId]; const T = CONTRACT_TYPES[ct.type] || {};
return `<div class="npc-card">
<div class="npc-top"><span class="npc-head">${n && npcPortrait(n) ? `<img class="npc-ava" src="${npcPortrait(n)}" alt="">` : ""}<span class="npc-name">${esc(ct.name)}</span></span><span class="npc-id">${T.label || ct.type} · 结于 ${esc(ct.date)}</span></div>
<div class="hint">${esc(ct.note || T.blurb || "")}；好感不低于 ${T.floor}，来信更勤，赠礼心意 ×1.15。</div>
<div style="margin-top:6px"><button class="mini-btn" data-act="contract-break" data-id="${ct.npcId}">解契</button></div>
</div>`; }).join("");
return `<img class="contract-banner" src="${ASSET_LOC}contract.webp" alt="">
${rows || `<p class="hint">尚未与任何人缔契。情投意合至深处，可在角色面板的人物卡上提出结契——道侣须好感 90、师徒 60，灵兽须备一张「灵兽契约符」。</p>`}`;
},
lottery(){
return `<div class="lottery-box">
<div class="wheel-wrap">
<img class="wheel-disc" id="wheel-disc" src="assets/ui/wheel.png" alt="" style="transform:rotate(${wheelRot}deg)">
<svg class="wheel-pointer" id="wheel-pointer" viewBox="0 0 36 44" aria-hidden="true"><path d="M18 43 C9.5 31 4 23.5 4 14.5 A14 14 0 1 1 32 14.5 C32 23.5 26.5 31 18 43 Z" fill="#D4AF37" stroke="#294C50" stroke-width="2.4" stroke-linejoin="round"/><circle cx="18" cy="14.5" r="5" fill="#F5EEDC" stroke="#294C50" stroke-width="2"/></svg>
<button class="wheel-draw" id="btn-draw" data-act="draw" aria-label="抽奖">抽</button>
</div>
<p class="hint" id="lottery-hint">${lotteryHintHTML()}</p>
<div class="lottery-result" id="lottery-result">池中皆是名录上的实货，只管放心一试手气。</div>
</div>`;
},
heart(){
if(!state.heartVoices.length) return `<p class="hint">尚未听见谁的肺腑声。风云流转间，在场之人咽回肚里的半句真话，会悄悄落在此处——独你一人可见。</p>`;
return state.heartVoices.slice().reverse().map(h => { const hn = findNPC(state, h.npc); return `
<div class="heart-item"><span class="hi-npc">${hn && npcPortrait(hn)? `<img class="hi-ava" src="${npcPortrait(hn)}" alt="">`: ""}${esc(h.npc)}</span>
<div class="hi-txt">${esc(h.text)}</div><div class="hi-when">${esc(h.when)} · 第 ${h.turn} 回合</div></div>`; }).join("");
},
realm(){
if(state.secretRun){
const sr = state.secretRun;
return `<div class="sec-title">正在探索</div>
<div class="realm-card"><div class="si-top"><span class="si-name">秘境 · ${esc(sr.name)}</span><span class="q-reward">剩 ${sr.turnsLeft} 回合</span></div>
<p class="si-desc">${sr.modded ? "已按改造规则运行，奖励 ×1.5。" : ""}回剧情页接着行步便是；走罢最后一程，系统000 自会替你点清赏赐与所得。</p></div>`;
}
const hasTicket = state.inventory.some(i => i.name === "秘境改造券");
return `<p class="hint" style="margin-bottom:10px">择一处秘境踏入，在故事里步步探行数个回合，出境时依秘境欢愉区间核算收成，亦可能携回奇珍或染上几日异状。${hasTicket ? "你持有秘境改造券，可选择「改造进入」：奖励 ×1.5，消耗 1 张。" : ""}</p>` +
SECRET_REALMS.map((r, i) => `
<div class="realm-card">
<div class="si-top"><span class="si-name">${esc(r.name)}</span><span class="q-reward">${r.turns} 回合 · 欢愉 ${r.joy[0]}~${r.joy[1]}</span></div>
<p class="si-desc">${esc(r.rule)}</p>
<div style="display:flex;gap:7px">
<button class="mini-btn" data-act="realm-enter" data-i="${i}">进入</button>
${hasTicket ? `<button class="mini-btn" data-act="realm-mod" data-i="${i}">改造进入（×1.5）</button>` : ""}
</div></div>`).join("");
},
system(){
return `
<div class="sec-title">界面与动效</div>
<div class="set-row"><div class="set-top"><span class="set-name">动效</span>
<label class="switch"><input type="checkbox" id="sys-fx" ${settings.fx ? "checked" : ""}><i></i></label></div>
<p class="set-desc">开 = 周遭灵光流转与系统000 吐息微浮；关 = 万象归静（若觉眼晕或惜电，不妨闭之）</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">系统000 气泡</span>
<label class="switch"><input type="checkbox" id="sys-orb-talk" ${settings.orbTalk !== false ? "checked" : ""}><i></i></label></div>
<p class="set-desc">开 = 双击光球时它会开口搭话（轻点则只回弹）；关 = 总静音，再敲也不作声（光球与挪动照常）</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">AI 自动摘要</span>
<label class="switch"><input type="checkbox" id="sys-auto-summary" ${settings.autoSummary !== false ? "checked" : ""}><i></i></label></div>
<p class="set-desc">开 = 故事行远后，旧事会自动收束为「前情提要」存进核心记忆，你说过的话、许下的诺言都不会淡忘（每积满一段会多耗些许接口额度，优先交由副 API 料理）；关 = 仅记要事流水，更为节省额度</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">原文窗口</span>
<b class="set-val" id="sys-recent-window-val">${Number.isFinite(settings.recentWindow) ? settings.recentWindow : 30} 条</b></div>
<input type="range" class="set-range" id="sys-recent-window" min="6" max="60" step="1" value="${Number.isFinite(settings.recentWindow) ? settings.recentWindow : 30}">
<p class="set-desc">每回合原样带给模型的最近剧情条数：窗口越大，旧事记得越牢，每回合的耗费也越长；窗口之外的旧剧情靠「前情提要」留存</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">自动收束阈值</span>
<b class="set-val" id="sys-summary-threshold-val">${Number.isFinite(settings.summaryThreshold) ? settings.summaryThreshold : 50} 条</b></div>
<input type="range" class="set-range" id="sys-summary-threshold" min="10" max="100" step="5" value="${Number.isFinite(settings.summaryThreshold) ? settings.summaryThreshold : 50}">
<p class="set-desc">滑出窗口的旧剧情攒够多少条，才自动请模型收束成一段前情提要：阈值越大，摘要越晚发生、单段记得越全，也越费一次调用</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">立即压缩</span>
<button class="mini-btn" id="sys-compress-now" ${state && summaryPendingCount(state) > 0 ? "" : "disabled"}>立即压缩</button></div>
<p class="set-desc">不等攒够阈值，立刻把滑出窗口的旧剧情收束为前情提要存进核心记忆（交由副 API 料理，耗些许额度）。当前待收束 <b id="sys-compress-count">${state ? summaryPendingCount(state) : 0}</b> 条</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">新人物小传</span>
<label class="switch"><input type="checkbox" id="sys-npc-persona" ${settings.npcPersona !== false ? "checked" : ""}><i></i></label></div>
<p class="set-desc">开 = 新相识之人登台后，会顺手替他立一段小传（写明性情、口癖与心结），此后他再现身皆依此而行，不致前后判若两人（每位新人只立一回，交由副 API 操持，仅耗微末额度）；关 = 不立新传，已成之传照旧留存</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">世界自运转</span>
<label class="switch"><input type="checkbox" id="sys-world-turn" ${settings.worldTurn !== false ? "checked" : ""}><i></i></label></div>
<p class="set-desc">开 = 若光阴一晃过去三日以上，你未曾踏足的江湖亦会暗自生变——各宗风波、故人行止、坊市涨落乃至天地异象，皆会凝成「江湖传闻」递入仙府（坊市风声还会令对应货物市价微涨或小跌数日；交由副 API 打理，只费少许额度）；关 = 天地静候，万事皆待你亲历，旧传闻仍留存</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">NPC 来信</span>
<label class="switch"><input type="checkbox" id="sys-letters" ${settings.letters !== false ? "checked" : ""}><i></i></label></div>
<p class="set-desc">开 = 情分深厚之人（好感 70 以上）在岁月流逝间，偶会提笔投书至你仙府的「信匣」，你若亲手回笺，他定会记挂在心（交由副 API 执笔，只耗些许额度）；关 = 此后不再有新笺寄来，旧信仍存，随时可展读作答</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">流式输出</span>
<label class="switch"><input type="checkbox" id="sys-stream-story" ${settings.streamStory !== false ? "checked" : ""}><i></i></label></div>
<p class="set-desc">开 = 剧情一边生成一边落字，长回合不必整段等齐，生成中可随时点输入栏旁的「停止」收笔；关 = 每回合等全文写完再一并呈现（若接口中转对流式支持不佳、出现断流或迟迟不出字，可关掉自救）。只管主剧情，副 API 的杂活不受影响</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">剧情底图</span></div>
<div class="storybg-seg" id="sys-story-bg">
<button type="button" class="storybg-btn${settings.storyBg === 2 ? "" : " on"}" data-bg="1">纸面一</button>
<button type="button" class="storybg-btn${settings.storyBg === 2 ? " on" : ""}" data-bg="2">自选</button>
</div>
<div class="bg-pick-row">
<img class="bg-thumb" src="${settings.customStoryBg || STORY_BG3}" alt="">
<button type="button" class="mini-btn" id="sys-bg-pick-story">从相册选图</button>
${settings.customStoryBg? `<button type="button" class="mini-btn" id="sys-bg-clear-story">恢复梅枝图</button>`: ""}
<span class="hint">${settings.customStoryBg? "自选底图用的是你选的图。": "自选底图暂用默认的梅枝图，选一张你自己的就换成你的。"}</span>
</div>
<p class="set-desc">剧情页的纸面底图：纸面一是内置宣纸图；自选默认一幅梅枝图，也可从相册选你自己的图当底——正文直接落在图上，不再套框。地点图仍是主页与地图的景致，不受此项影响</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">字体颜色</span></div>
<div class="ink-presets" id="sys-ink-presets">
<button type="button" class="ink-card" data-name="默认" data-body="#45423C" data-say="#57707A"><i style="background:#45423C"></i><i style="background:#57707A"></i>默认</button>
<button type="button" class="ink-card" data-name="墨黑" data-body="#26241F" data-say="#44545E"><i style="background:#26241F"></i><i style="background:#44545E"></i>墨黑</button>
<button type="button" class="ink-card" data-name="黛蓝" data-body="#2E3A46" data-say="#5B7A99"><i style="background:#2E3A46"></i><i style="background:#5B7A99"></i>黛蓝</button>
<button type="button" class="ink-card" data-name="赭褐" data-body="#4A3226" data-say="#86644A"><i style="background:#4A3226"></i><i style="background:#86644A"></i>赭褐</button>
</div>
<div class="ink-pick-row">
<label>正文 <input type="color" id="sys-ink-body" value="${(settings.fontBody || "#45423C").toLowerCase()}"></label>
<label>台词 <input type="color" id="sys-ink-say" value="${(settings.fontSay || "#57707A").toLowerCase()}"></label>
<button type="button" class="mini-btn" id="sys-ink-reset">恢复默认</button>
</div>
<p class="set-desc">剧情页正文与台词的字色：点一张色卡成套换上，或用取色器自己挑——改了立刻生效。逐行的虚线格是纸纹，不跟着变；渡劫（心魔劫）时的深色字另有一套，不受此项影响</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">心魔劫底图</span></div>
<div class="bg-pick-row">
<img class="bg-thumb" src="${settings.customXinmoBg || (ASSET_LOC + XINMO_IMG + ".webp")}" alt="">
<button type="button" class="mini-btn" id="sys-bg-pick-xinmo">从相册选图</button>
${settings.customXinmoBg? `<button type="button" class="mini-btn" id="sys-bg-clear-xinmo">恢复默认</button>`: ""}
<span class="hint">${settings.customXinmoBg? "渡劫底图用的是你选的图。": "渡劫底图暂用默认劫境图。"}</span>
</div>
<p class="set-desc">渡劫（心魔劫）时剧情页的底图，可从相册自选替换；渡劫的字是深色模式的亮字，底图宜深色——浅图会压不住字</p></div>
<div class="set-row"><div class="set-top"><span class="set-name">心魔劫基础胜率</span>
<b class="set-val" id="sys-xinmo-base-val">${Number.isFinite(settings.xinmoBase) ? settings.xinmoBase : 40}%</b></div>
<input type="range" class="set-range" id="sys-xinmo-base" min="10" max="90" step="5" value="${Number.isFinite(settings.xinmoBase) ? settings.xinmoBase : 40}">
<p class="set-desc">冲击大境界时先过的那场心魔劫，以此为胜算底数（道心恰为 50 时即是此数）；实际胜率还随道心浮动——道心愈坚胜算愈高，最终钳制在 5%~98% 之间</p></div>
<div class="sec-title">API 设置（OpenAI 兼容）</div>
<div id="sys-api"></div>
<div class="sec-title">预设（酒馆式条目）</div>
<div id="sys-preset"></div>
<div class="sec-title">世界书（酒馆规格）</div>
<div id="sys-wb"></div>
<div class="sec-title">新的开始</div>
<div style="display:flex;gap:8px">
<button class="btn-sub" id="sys-new-game" style="flex:1;margin-top:0">开始新游戏</button>
</div>
<p class="hint" style="margin-top:7px">眼下历练已妥善存录，日后想重续前缘，于本页下方存档处读取便是。</p>
<div class="sec-title">存档管理</div>
<div id="sys-saves"></div>
<div class="sec-title">结算日志（最近）</div>
<div class="settle-log">${state && state.settleLog.length? state.settleLog.slice(-8).reverse().map(l => `第${l.turn}回合 ${l.ok? ICO_CHECK: ICO_CROSS} ${esc(l.msg)}${l.reissued ? "（补开）" : ""}`).join("<br>"): "暂无记录"}</div>`;
}
};
const PANEL_BIND = {
system(){
renderApiSection(); renderPresetSection(); renderWBSection(); renderSavesSection();
/* v25：「新游戏」入口自主页移入系统面板（原主页钮与 main.js 绑定已撤）——确认文案与原主页钮一致 */
const ngB = $("#sys-new-game");
if(ngB) ngB.addEventListener("click", () => {
if(state && !confirm("开始新游戏？当前进度已自动存档，可在系统面板的存档管理中找回。")) return;
closePanel(); beginNewGame();
});
const fxT = $("#sys-fx");
if(fxT) fxT.addEventListener("change", () => {
settings.fx = fxT.checked; saveSettings(settings);
document.body.classList.toggle("fx-off", !settings.fx);
if(window.FX) FX.setEnabled(settings.fx);
});
const orbT = $("#sys-orb-talk");
if(orbT) orbT.addEventListener("change", () => {
settings.orbTalk = orbT.checked; saveSettings(settings);
if(!orbT.checked) hideOrbBubble();
toast(settings.orbTalk ? "系统000 气泡已开启：双击光球唤它说话" : "系统000 气泡已关闭：双击光球也不出声");
});
const sumT = $("#sys-auto-summary");
if(sumT) sumT.addEventListener("change", () => {
settings.autoSummary = sumT.checked; saveSettings(settings);
toast(settings.autoSummary ? "AI 自动摘要已开启：老剧情会被整理成前情提要" : "AI 自动摘要已关闭：只记大事流水账");
});
/* v74：原文窗口 / 摘要阈值两根滑杆（口径同心魔滑杆：input 即存并同步徽标，
   change 时补一句 toast）；待收束计数与压缩钮的可用态在面板打开时按当前
   存档渲染，压缩完成后由 runManualCompress 的 finally 就地刷新 */
const rwR = $("#sys-recent-window"), rwV = $("#sys-recent-window-val");
if(rwR) rwR.addEventListener("input", () => {
settings.recentWindow = Number(rwR.value); saveSettings(settings);
if(rwV) rwV.textContent = rwR.value + " 条";
const cc = $("#sys-compress-count"), cb = $("#sys-compress-now");
if(state && cc) cc.textContent = String(summaryPendingCount(state));
if(state && cb) cb.disabled = summaryPendingCount(state) <= 0;
});
if(rwR) rwR.addEventListener("change", () => {
toast(`原文窗口已设为最近 ${rwR.value} 条（窗口外的旧事靠前情提要留存）`);
});
const stR = $("#sys-summary-threshold"), stV = $("#sys-summary-threshold-val");
if(stR) stR.addEventListener("input", () => {
settings.summaryThreshold = Number(stR.value); saveSettings(settings);
if(stV) stV.textContent = stR.value + " 条";
});
if(stR) stR.addEventListener("change", () => {
toast(`自动收束阈值已设为 ${stR.value} 条（攒够才自动收束，手动压缩不受此限）`);
});
const cpB = $("#sys-compress-now");
if(cpB) cpB.addEventListener("click", () => { runManualCompress(); });
const perT = $("#sys-npc-persona");
if(perT) perT.addEventListener("change", () => {
settings.npcPersona = perT.checked; saveSettings(settings);
toast(settings.npcPersona ? "新人物小传已开启：新结识的人物会有一段小传" : "新人物小传已关闭：不再为新人物写小传");
});
const wtT = $("#sys-world-turn");
if(wtT) wtT.addEventListener("change", () => {
settings.worldTurn = wtT.checked; saveSettings(settings);
toast(settings.worldTurn ? "世界自运转已开启：江湖会自己动起来，传闻送进仙府" : "世界自运转已关闭：江湖静候你亲身经历");
});
const ltT = $("#sys-letters");
if(ltT) ltT.addEventListener("change", () => {
settings.letters = ltT.checked; saveSettings(settings);
toast(settings.letters ? "NPC 来信已开启：亲近的人会偶尔写信来" : "NPC 来信已关闭：不再有新信，旧信保留可读可回");
});
const ssT = $("#sys-stream-story");
if(ssT) ssT.addEventListener("change", () => {
settings.streamStory = ssT.checked; saveSettings(settings);
toast(settings.streamStory ? "流式输出已开启：剧情会一边生成一边落字" : "流式输出已关闭：每回合等全文写完再呈现");
});
$$("#sys-story-bg .storybg-btn").forEach(b => b.addEventListener("click", () => {
settings.storyBg = +b.dataset.bg === 2 ? 2 : 1; saveSettings(settings);
$$("#sys-story-bg .storybg-btn").forEach(x => x.classList.toggle("on", x === b));
if(state) renderStory();
toast(settings.storyBg === 2 ? (settings.customStoryBg ? "剧情底图已换自选（你选的图）" : "剧情底图已换自选（默认梅枝图，可在下方从相册换成你的图）") : "剧情底图已换纸面一");
}));
/* v87：字体颜色绑定——预设色卡 / 正文·台词取色 / 恢复默认，一律改动
   即存（saveSettings）即生效（applyFontInk 写 feed 上的 CSS 变量）；
   色卡 .on 态与取色器取值都按「当前生效色」现算（空值 = CSS 默认） */
const inkBodyIn = $("#sys-ink-body"), inkSayIn = $("#sys-ink-say");
const syncInkUI = () => {
const eb = (settings.fontBody || "#45423C").toUpperCase(), es = (settings.fontSay || "#57707A").toUpperCase();
$$("#sys-ink-presets .ink-card").forEach(c => c.classList.toggle("on", c.dataset.body.toUpperCase() === eb && c.dataset.say.toUpperCase() === es));
if(inkBodyIn && inkBodyIn.value.toUpperCase() !== eb) inkBodyIn.value = eb.toLowerCase();
if(inkSayIn && inkSayIn.value.toUpperCase() !== es) inkSayIn.value = es.toLowerCase();
};
$$("#sys-ink-presets .ink-card").forEach(c => c.addEventListener("click", () => {
settings.fontBody = c.dataset.body; settings.fontSay = c.dataset.say;
saveSettings(settings); applyFontInk(); syncInkUI();
toast(`字体颜色已换上「${c.dataset.name}」`);
}));
if(inkBodyIn) inkBodyIn.addEventListener("input", () => {
settings.fontBody = inkBodyIn.value; saveSettings(settings); applyFontInk(); syncInkUI();
});
if(inkSayIn) inkSayIn.addEventListener("input", () => {
settings.fontSay = inkSayIn.value; saveSettings(settings); applyFontInk(); syncInkUI();
});
const inkReset = $("#sys-ink-reset");
if(inkReset) inkReset.addEventListener("click", () => {
settings.fontBody = ""; settings.fontSay = "";
saveSettings(settings); applyFontInk(); syncInkUI();
toast("字体颜色已恢复默认");
});
syncInkUI();
/* v79：底图传图两口——剧情自选 / 心魔劫自选，共用 compressBgImage 管线；
   落盘后重开本面板刷新预览与按钮态，剧情页在场时同步换底 */
const bgPickStory = $("#sys-bg-pick-story");
if(bgPickStory) bgPickStory.addEventListener("click", () => {
pickImageFile(f => compressBgImage(f, data => {
settings.customStoryBg = data; saveSettings(settings);
if(state) renderStory(); openPanel("system");
toast("自选底图已换上你的图");
}));
});
const bgClearStory = $("#sys-bg-clear-story");
if(bgClearStory) bgClearStory.addEventListener("click", () => {
settings.customStoryBg = ""; saveSettings(settings);
if(state) renderStory(); openPanel("system");
toast("已恢复默认梅枝图");
});
const bgPickXinmo = $("#sys-bg-pick-xinmo");
if(bgPickXinmo) bgPickXinmo.addEventListener("click", () => {
pickImageFile(f => compressBgImage(f, data => {
settings.customXinmoBg = data; saveSettings(settings);
if(state) renderStory(); openPanel("system");
toast("心魔劫底图已换上你的图");
}));
});
const bgClearXinmo = $("#sys-bg-clear-xinmo");
if(bgClearXinmo) bgClearXinmo.addEventListener("click", () => {
settings.customXinmoBg = ""; saveSettings(settings);
if(state) renderStory(); openPanel("system");
toast("心魔劫底图已恢复默认");
});
const xmR = $("#sys-xinmo-base"), xmV = $("#sys-xinmo-base-val");
if(xmR) xmR.addEventListener("input", () => {
settings.xinmoBase = Number(xmR.value); saveSettings(settings);
if(xmV) xmV.textContent = xmR.value + "%";
});
if(xmR) xmR.addEventListener("change", () => {
toast(`心魔劫基础胜率已设为 ${xmR.value}%（实际胜率还随道心浮动）`);
});
}
};

/* v71：主控人设计数小字——建角页（#create-persona）与角色面板（#panel-persona）
   两处长文本域共用一份委托 input 监听，计数格式「已写 N / 3000」 */
document.addEventListener("input", e => {
const id = e.target && e.target.id;
if(id !== "create-persona" && id !== "panel-persona") return;
const n = $("#" + id + "-count");
if(n) n.textContent = `已写 ${e.target.value.length} / ${PERSONA_MAX}`;
});

/* 抽屉内事件委托 */
document.addEventListener("click", e => {
const el = e.target.closest("[data-act]");
if(!el) return;
const act = el.dataset.act;
if(act === "item") openItemCard(el.dataset.iid);
if(act === "unwear"){
/* v70：携带栏卸下——穿戴件回入背包（engine.unwearItem），存档后重开角色面板 */
const r = unwearItem(state, el.dataset.slot);
if(r.ok){ saveToSlot("auto", state, "自动存档"); openPanel("char"); renderHome(); }
toast(r.msg);
}
if(act === "save-persona"){
/* v71：角色面板主控人设保存——写回 card.persona（随存档走、导出导入不丢），即存自动档 */
const ta = $("#panel-persona"); if(!ta) return;
state.card.persona = ta.value.slice(0, PERSONA_MAX);
saveToSlot("auto", state, "自动存档"); openPanel("char");
toast("主控人设已保存");
}
if(act === "cycle-avatar"){
/* 主角换肖像：沿头像池（按性别）轮换下一张，存进卡随存档持久化 */
state.card.portrait = nextPortrait(state.card.portrait, state.card.sex, state.card.name);
saveToSlot("auto", state, "自动存档"); openPanel("char"); renderHome();
}
if(act === "pick-avatar"){
/* v15：从手机选图当主角肖像——现造一个 file 输入（用完即弃，不留常驻 DOM），
   选中后走 compressHeroImage 压缩存 card.portraitCustom（优先级高于池子图） */
const inp = document.createElement("input");
inp.type = "file"; inp.accept = "image/*";
inp.addEventListener("change", () => { const f = inp.files && inp.files[0]; if(f) compressHeroImage(f); });
inp.click();
}
if(act === "reset-avatar"){
/* v15：清除自定义图，回落头像池图 */
delete state.card.portraitCustom;
saveToSlot("auto", state, "自动存档"); openPanel("char"); renderHome();
toast("已恢复默认肖像");
}
if(act === "npc-cycle"){
/* v79：NPC 头像池内轮换——按身份推断性别沿池走下一张（nextPortrait 同
   主角口径）；有自定义图时池图照换、显示仍以自定义为准（npcPortrait
   优先级），恢复池图后才见新池图 */
const n = state.npcs[el.dataset.id]; if(!n) return;
n.portrait = nextPortrait(n.portrait, inferNpcSex(n.identity), n.name);
saveToSlot("auto", state, "自动存档"); openPanel("char");
toast(n.portraitCustom ? "池图已换（当前显示的是你选的图，恢复池图后可见）" : "已换一张");
}
if(act === "npc-pick"){
/* v79：给 NPC 换成自己的图——现造 file 输入，选中走 compressNpcImage
   压缩存 npc.portraitCustom（与主角同管线） */
const n = state.npcs[el.dataset.id]; if(!n) return;
pickImageFile(f => compressNpcImage(f, n.id));
}
if(act === "npc-reset"){
/* v79：清掉 NPC 自定义图，回落头像池图 */
const n = state.npcs[el.dataset.id]; if(!n) return;
delete n.portraitCustom;
saveToSlot("auto", state, "自动存档"); openPanel("char");
toast("已恢复池图");
}
if(act === "sect-lore") openSectLore();   /* v42：地图本宗山门卡查本宗档案 */
if(act === "travel"){
state.location = el.dataset.loc;
state.story.push({ role:"note", text:`你来到了${state.location}。`});
saveToSlot("auto", state, "自动存档");
closePanel(); renderHome(); toast("已抵达 " + state.location);
runAchChecks();   /* v48：踏足新地点可能达成「游遍九州」 */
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
if(act === "cave") openPanel(el.dataset.k);
if(act === "letter-open") openLetter(el.dataset.id);
if(act === "fav") toggleScene(+el.dataset.sid);
if(act === "reroll") rerollTurn();   /* v38：最新回合重演（回滚 + 原输入重发） */
if(act === "inspire") openInspire();
if(act === "scene-open") openScene(el.dataset.id);
if(act === "contract-open") openContractPicker(el.dataset.id);   /* v48：NPC 卡结契钮 → 选契弹窗 */
if(act === "contract-break"){
const ct = contractOf(state, el.dataset.id);
if(ct && confirm(`与${ct.name}解契？解契后好感回落至 ${ct.type === "partner" ? 60 : CONTRACT_TYPES[ct.type].floor}，此外别无惩处。`)){
const r = breakContract(state, el.dataset.id);
if(r.ok){ saveToSlot("auto", state, "自动存档"); openPanel("contract"); renderHome(); toast(`已与${ct.name}解契`); }
else toast(r.msg);
}
}
if(act === "buy"){
const r = buyShopItem(state, el.dataset.name);
toast(r.msg, 2600);
if(r.ok){ saveToSlot("auto", state, "自动存档"); openPanel("shop"); renderHome(); if(window.FX) FX.burstAt(0.5, 0.35); runAchChecks(); }
}
if(act === "joy-buy"){
/* v84：欢愉兑换——扣费/发物/流水都在 engine.exchangeJoy，余额不足在那里拒绝 */
const r = exchangeJoy(state, el.dataset.name);
toast(r.msg, 2600);
if(r.ok){ saveToSlot("auto", state, "自动存档"); openPanel("shop"); renderHome(); runAchChecks(); }
}
if(act === "q-refresh"){
refreshQuestsManually().catch(() => {});   /* v80：函数内已自带失败 toast 与守卫，这里只兜底防游离异常 */
}
if(act === "q-go"){
const q = state.quests.active.find(x => x.qid === el.dataset.qid);
if(!q) return;
if(!q.openedOnce){ q.openedOnce = true; recordAccept(state, flavorOfQuest(q), "opened"); }   /* v44：接受度「点开」信号——同一条只记一次 */
closePanel(); enterStory();
doTurn(`我来完成任务：${q.title}（编号 ${q.qid}）`);
}
if(act === "q-skip"){
const q = state.quests.active.find(x => x.qid === el.dataset.qid);
if(!q) return;
if(!state.inventory.some(i => i.name === "跳过任务券")){ toast("没有跳过任务券"); return; }
removeItem(state, "跳过任务券", 1);
skipQuest(state, q);
saveToSlot("auto", state, "自动存档"); openPanel("quest");
toast(`已用券跳过《${q.title}》`);
}
if(act === "realm-enter" || act === "realm-mod"){
const def = SECRET_REALMS[+el.dataset.i];
const r = enterSecretRealm(state, def, act === "realm-mod");
if(!r.ok){ toast(r.msg); return; }
saveToSlot("auto", state, "自动存档");
closePanel(); enterStory();
state.story.push({ role:"note", text:`你踏入了秘境「${def.name}」。${def.rule}`});
state.choices = [];
renderStory(); renderHome();
toast("已进入秘境：" + def.name);
}
if(act === "craft"){
const r = craftAlchemy(state, ALCHEMY_RECIPES[+el.dataset.i]);
toast(r.msg, 2800);
if(r.ok){ saveToSlot("auto", state, "自动存档"); openPanel("alchemy"); renderHome(); if(window.FX) FX.burstAt(0.5, 0.35); runAchChecks(); }
}
if(act === "forge-craft"){
const r = craftForge(state, FORGE_RECIPES[+el.dataset.i]);
toast(r.msg, 2800);
if(r.ok){ saveToSlot("auto", state, "自动存档"); openPanel("forge"); renderHome(); if(window.FX) FX.burstAt(0.5, 0.35); runAchChecks(); }
}
if(act === "draw" || act === "draw-joy"){
if(wheelSpinning) return;
const r = drawLottery(state, act === "draw-joy" ? "joy" : undefined);
if(!r.ok){ toast(r.msg); return; }
/* v36：抽定即落账——drawLottery 已在点击瞬间完成扣费/发奖/日志，随即自动存档；
   转盘动画只负责把结果演出来。中途关面板或刷新页面，奖已入包落盘，不丢不重。
   面板不再整页重开（会打断动画），费用行原地刷新。 */
saveToSlot("auto", state, "自动存档"); renderHome();
runAchChecks();   /* v48：抽奖落账后验一遍成就 */
const hintEl = $("#lottery-hint"); if(hintEl) hintEl.innerHTML = lotteryHintHTML();
spinWheel(r.rarity, () => {
const box = $("#lottery-result");
if(box) box.innerHTML = `${r.rarity} · ${esc(r.prize)}`;
if(window.FX) FX.burstAt(0.5, 0.45);
floatText(r.rarity + "！", "gold");
});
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
/* v42：游戏内查本宗档案——地图页本宗山门卡上的「宗门档案」钮打开整卡弹窗；
   散修旧档无宗门，给一句提示不弹窗 */
function openSectLore(){
const sect = state && state.card ? state.card.sect : "";
if(!sect || !SECT_LORE[sect]){ toast("无门无派，没有宗门档案可看"); return; }
openModal(`<h3 style="text-align:center">宗门档案</h3>${sectLoreHtml(sect)}
<div class="m-actions"><button class="btn-cancel" data-close>关闭</button></div>`);
$$("#modal [data-close]").forEach(b => b.addEventListener("click", closeModal));
}

/* 物品档案卡（定版6）：属性 + 简介来历 + 流转记录，随经历生长 */
function openItemCard(iid){
const it = state.inventory.find(i => i.iid === iid);
if(!it) return;
const npcs = Object.values(state.npcs);
openModal(`
<div class="item-ico-big">${itemIconPath(it.name, it.cat)? `<img class="item-ico-img" src="${itemIconPath(it.name, it.cat)}" alt="">`: (ITEM_ICON[it.cat] || "物")}</div>
<h3 style="text-align:center">${esc(it.name)}</h3>
<div style="text-align:center;margin-bottom:8px">
<span class="tag gold">${it.cat}</span>${it.tags.map(t => `<span class="tag">${t}</span>`).join("")}<span class="tag">${it.grade}</span><span class="tag">来源 · ${esc(it.origin)}</span>
</div>
<p class="hint" style="font-size:.85rem;color:var(--ink)">${esc(it.desc)}</p>
<div class="sec-title">流转记录</div>
<div class="settle-log">${it.history.map(h => esc(h)).join("<br>")}</div>
<div class="sec-title">赠送给</div>
${npcs.length? `<div style="display:flex;gap:7px;flex-wrap:wrap">${npcs.map(n =>
`<button class="mini-btn" data-gift="${it.iid}" data-npc="${n.id}">${esc(n.name)}（好感 ${n.affection}）</button>`).join("")}</div>`
: `<p class="hint">尚未结识任何人，无法赠送。</p>`}
<div class="m-actions">
<button class="btn-cancel" data-close>关闭</button>
${wearableSlotFor(it) ? `<button class="btn-ok" data-wear="${it.iid}">穿戴</button>` : ""}
<button class="btn-ok" data-use="${it.iid}">使用</button>
</div>`);
$$("#modal [data-close]").forEach(b => b.addEventListener("click", closeModal));
$$("#modal [data-gift]").forEach(b => b.addEventListener("click", () => doGift(b.dataset.gift, b.dataset.npc)));
$$("#modal [data-wear]").forEach(b => b.addEventListener("click", () => doWear(b.dataset.wear)));
$$("#modal [data-use]").forEach(b => b.addEventListener("click", () => useItem(b.dataset.use)));
}
/* v70：穿戴——物品从背包挪进携带栏对应位（engine.wearItem：类别判定、
   同位已有件自动换回背包）；穿戴中不在背包里，赠礼/消耗天然够不着 */
function doWear(iid){
const r = wearItem(state, iid);
toast(r.msg);
if(r.ok){ saveToSlot("auto", state, "自动存档"); closeModal(); closePanel(); renderHome(); }
}
/* 赠送：好感由代码结算（通用好感模块），AI 不参与定价 */
function doGift(iid, npcId){
const it = state.inventory.find(i => i.iid === iid);
const npc = state.npcs[npcId];
if(!it ||!npc) return;
const r = giftAffection(state, npc, it);
removeItem(state, it.name, 1);
state.story.push({ role:"gift", text:`你将「${it.name}」赠予${npc.name} —— ${npc.name}的反应：${r.why}${r.contract? "（契约加成 ×1.15）": ""}${r.festival? "（节日氛围加成）": ""}${r.social && r.social !== 1 && r.delta > 0? `（你的容貌与媚骨令这份心意更动人，结算 ×${r.social.toFixed(2)}）`: ""}，好感 ${r.delta >= 0? "+": ""}${r.delta}${r.discovered? "；你摸清了 TA 的喜好档案！": ""}`});
saveToSlot("auto", state, "自动存档");
closeModal(); closePanel();
renderStory(); renderHome();
runAchChecks();   /* v48：赠礼计数/好感达标可能解锁成就 */
floatText(`好感 ${npc.name} ${r.delta >= 0? "+": ""}${r.delta}`, r.delta < 0? "neg": "");
toast(`已赠予${npc.name}（好感结算由代码完成：${r.why}）`);
}
/* 使用（代码侧效果）：丹药→修为，食物/酒食→欢愉，书籍→修为；券类各有去处 */
function useItem(iid){
const it = state.inventory.find(i => i.iid === iid);
if(!it) return;
/* 券类 */
if(it.name === "道具试用券"){
const pool = SHOP_ITEMS.filter(x => x.cat === "道具/法器");
const g = pool[Math.floor(Math.random() * pool.length)];
it.history.push(`${fmtTime(state.time)} · 被使用`);
removeItem(state, it.name, 1);
addItem(state, { name: g.name, cat: g.gameCat, tags: g.tags, grade: g.grade, desc: g.desc }, "试用券领取");
saveToSlot("auto", state, "自动存档"); closeModal(); closePanel(); renderHome();
toast(`试用券兑现：「${g.name}」已入背包`); return;
}
if(it.name === "双倍欢愉券"){
it.history.push(`${fmtTime(state.time)} · 被使用`);
removeItem(state, it.name, 1);
state.statuses.push({ id:"st"+Date.now().toString(36), name:"双倍欢愉", source:"道具", expiresDay: absDay(state.time) + 1, note:"1 日内欢愉值收益翻倍" });
saveToSlot("auto", state, "自动存档"); closeModal(); closePanel(); renderHome();
toast("双倍欢愉生效（1 日）"); return;
}
if(it.name === "随机福袋"){
/* v84：开袋随机得一件商城器具（与道具试用券同池），经 addItem 既有通道入包 */
const pool = SHOP_ITEMS.filter(x => x.kind === "item");
const g = pool[Math.floor(Math.random() * pool.length)];
it.history.push(`${fmtTime(state.time)} · 被拆开`);
removeItem(state, it.name, 1);
addItem(state, { name: g.name, cat: g.gameCat, tags: g.tags, grade: g.grade, desc: g.desc }, "福袋");
saveToSlot("auto", state, "自动存档"); closeModal(); closePanel(); renderHome();
toast(`福袋拆开：「${g.name}」已入背包`); return;
}
if(it.name === "抽奖券"){ closeModal(); openPanel("lottery"); return; }
if(it.name === "秘境改造券"){ closeModal(); openPanel("realm"); return; }
if(it.name === "跳过任务券" || it.name === "拒绝免罚券"){ closeModal(); openPanel("quest"); return; }
let msg = "";
if(it.cat === "丹药"){ const notes = []; grantExp(state, 15, notes); msg = `服下「${it.name}」：${notes.join("；")}`;}
else if(it.cat === "食物" || it.cat === "酒食"){ state.joy += 10; state.joyTotal += 10; msg = `享用「${it.name}」，欢愉值 +10`;}
else if(it.cat === "书籍"){ const notes = []; grantExp(state, 8, notes); msg = `研读「${it.name}」：${notes.join("；")}`;}
else { toast("此物不宜直接使用（可赠送或留待剧情）"); return;}
it.history.push(`${fmtTime(state.time)} · 被使用`);
removeItem(state, it.name, 1);
saveToSlot("auto", state, "自动存档");
closeModal(); closePanel(); renderHome();
floatText(msg, "gold"); toast(msg);
}

/* 新物品登记确认卡（定版7）：分类预填可改，品阶默认「待鉴定」，可在卡上自选定级 */
function openItemConfirm(dir){
const c = dir.classified;
openModal(`
<h3>新物品 · 确认登记</h3>
<p class="hint">系统已按内置目录预分类（目录里没有的暂落中性「杂物」），类别与穿戴位都在这张卡上明示，你可以改。确认后它将正式登记进物品池，参与一切结算。</p>
<div class="f-row"><label>名称</label><input id="ci-name" value="${esc(dir.name)}"></div>
<div class="f-row"><label>大类</label><select id="ci-cat">${ITEM_CATS.map(x => `<option ${x === c.cat? "selected": ""}>${x}</option>`).join("")}</select></div>
<div class="f-row"><label>穿戴位</label><select id="ci-slot">${[["","不可穿戴"],["clothes","衣"],["pendant","佩"],["accessory","饰"],["weapon","器"]].map(([v, t]) => `<option value="${v}" ${v === (c.slot || "")? "selected": ""}>${t}</option>`).join("")}</select></div>
<div class="f-row"><label>标签</label><input id="ci-tags" value="${esc(c.tags.join("、"))}" placeholder="从 ${ITEM_TAGS.slice(0,6).join("/")}… 中选，用顿号分隔"></div>
<div class="f-row"><label>品阶</label><select id="ci-grade">${ITEM_GRADES.map(x => `<option ${x === c.grade? "selected": ""}>${x}</option>`).join("")}</select></div>
<p class="hint">品阶默认为「待鉴定」：首次在剧情中使用时，按你当时的境界定发挥上限；你也可以现在就在上面直接定级，你说了算。</p>
<div class="f-row"><label>来历</label><textarea id="ci-desc" rows="2" placeholder="一句话来历（可空，代码会补一句）">${esc(dir.declared.desc || "")}</textarea></div>
<div class="m-actions"><button class="btn-cancel" id="ci-cancel">取消</button><button class="btn-ok" id="ci-ok">确认入池</button></div>`);
$("#ci-cancel").addEventListener("click", closeModal);
$("#ci-ok").addEventListener("click", () => {
const name = $("#ci-name").value.trim() || dir.name;
const tags = $("#ci-tags").value.split(/[、,，]/).map(s => s.trim()).filter(t => ITEM_TAGS.includes(t));
const slotSel = $("#ci-slot") ? $("#ci-slot").value : "";
const slotMark = slotSel === "pendant" ? "佩" : "";
const inst = addItem(state, { name, cat: $("#ci-cat").value, tags, grade: $("#ci-grade").value,
desc: $("#ci-desc").value.trim(), slot: slotMark}, "造化");
state.story.push({ role:"note", text:`「${inst.name}」已登记入池（${inst.cat} · ${inst.grade}），收录于图鉴「造化」。`});
state.choices = [];
saveToSlot("auto", state, "自动存档");
closeModal(); renderStory();
toast(`「${inst.name}」已入池`);
});
}

/* ─────────── 系统面板：API 配置（v16：主/副分工） ───────────
   每套配置可标角色：主 API 写剧情、副 API 干杂活（摘要等），未指定不参与。
   角色只存配置 id（settings.mainApiId / subApiId）；activeProfileId 与主 API
   保持同步（旧字段兼容）。一套配置不能同时是主和副，后标的为准。 */
/* v59：拉取模型的名单缓存与忙碌态——按配置 id 存，条目带拉取那一刻的
   地址/密钥快照；渲染与点选时都核对快照，地址或密钥改过则旧名单作废 */
const apiModelCache = {};
const apiModelBusy = {};
function apiModelBoxHtml(pr){
const c = apiModelCache[pr.id];
if(!c || c.base !== pr.base || c.key !== pr.key) return "";
if(c.error) return `<p class="api-models-err">${esc(c.error)}</p>`;
return `<div class="api-models"><input type="text" class="api-models-filter" data-api-models-filter="${pr.id}" placeholder="按名字过滤模型…"><div class="api-models-list">${c.list.map(id => `<button class="api-model-item${id === pr.model ? " cur" : ""}" data-api-model-pick="${esc(id)}" data-id="${pr.id}">${esc(id)}${id === pr.model ? "（当前）" : ""}</button>`).join("")}</div></div>`;
}
function renderApiSection(){
const box = $("#sys-api"); if(!box) return;
const p = activeProfile(settings);
const roleOf = pr => settings.mainApiId === pr.id ? "main" : settings.subApiId === pr.id ? "sub" : "none";
box.innerHTML = `
${settings.apiProfiles.map(pr => `
<div class="wb-item"><div class="wi-head">
<input type="radio" name="api-active" data-api-active="${pr.id}" ${p && p.id === pr.id? "checked": ""}>
<input type="text" data-api-f="name" data-id="${pr.id}" value="${esc(pr.name)}" placeholder="配置名">
<button class="icon-btn" data-api-del="${pr.id}">${ICO_TRASH}</button></div>
<div class="wb-opts">地址 <input type="text" data-api-f="base" data-id="${pr.id}" value="${esc(pr.base)}" placeholder="https://…/v1" style="max-width:190px">
模型 <input type="text" data-api-f="model" data-id="${pr.id}" value="${esc(pr.model)}" placeholder="模型名">
<button class="mini-btn" data-api-models="${pr.id}" ${apiModelBusy[pr.id] ? "disabled" : ""}>${apiModelBusy[pr.id] ? "拉取中…" : "拉取模型"}</button></div>
<div data-api-models-box="${pr.id}">${apiModelBoxHtml(pr)}</div>
<div class="wb-opts">Key <input type="text" data-api-f="key" data-id="${pr.id}" value="${esc(pr.key)}" placeholder="sk-…" style="max-width:230px"></div>
<div class="wb-opts">分工 ${[["main","主 API"],["sub","副 API"],["none","未指定"]].map(([r, label]) => `<button class="mini-btn" data-api-role="${r}" data-id="${pr.id}" style="${roleOf(pr) === r ? "font-weight:700;box-shadow:inset 0 0 0 1.5px var(--gold)" : ""}">${label}</button>`).join("")}
<span class="hint">${roleOf(pr) === "main" ? "写剧情用它" : roleOf(pr) === "sub" ? "干杂活用它" : "暂不参与"}</span></div>
</div>`).join("")}
<button class="btn-sub" id="api-add">＋ 添加一套配置</button>
<div style="display:flex;gap:8px;margin-top:8px">
<button class="btn-sub" id="api-export" style="flex:1;margin-top:0">导出配置（不含密钥）</button>
<button class="btn-sub" id="api-import" style="flex:1;margin-top:0">导入配置</button>
<input type="file" id="api-file" accept=".json" class="hidden">
</div>
<p class="hint" id="sys-last-usage" style="margin-top:7px">${esc(lastUsageText())}</p>
<div class="set-row" style="margin-top:10px"><div class="set-top"><span class="set-name">每回合字数</span>
<b class="set-val" id="sys-turn-chars-val">${turnCharsOf(settings)} 字</b></div>
<input type="range" class="set-range" id="sys-turn-chars" min="300" max="1600" step="100" value="${turnCharsOf(settings)}">
<textarea id="sys-turn-chars-tpl" rows="3" style="width:100%;border:1px solid var(--line);border-radius:8px;background:#fffdf6;padding:7px 9px;margin-top:7px;font-size:.82rem;line-height:1.55;outline:none">${esc(typeof settings.turnCharsTpl === "string" ? settings.turnCharsTpl : DEFAULT_TURNCHARS_TPL)}</textarea>
<div style="margin-top:6px"><button class="mini-btn" id="sys-turn-chars-reset">恢复默认</button> <span class="hint">发送时这行垫在剧情末尾递给模型，{字数} 自动换成滑杆的数；把文本框清空 = 不再递这行，字数听预设的</span></div>
<p class="set-desc">每回合正文的字数基准：内置文风与总规则里写死的字数不动，靠这一行在发送时覆盖——滑杆与文案改完，下一回合即生效</p></div>
<div class="set-row" style="margin-top:10px"><div class="set-top"><span class="set-name">副 API 附加指令</span></div>
<textarea id="sys-sub-extra" rows="3" style="width:100%;border:1px solid var(--line);border-radius:8px;background:#fffdf6;padding:7px 9px;margin-top:7px;font-size:.82rem;line-height:1.55;outline:none">${esc(typeof settings.subApiExtra === "string" ? settings.subApiExtra : "")}</textarea>
<p class="set-desc">生成委托时附加，留空则无</p></div>
<p class="hint" style="margin-top:7px">主 API 专司铺陈正文，择你最称心的模型即可；副 API 照应杂务（如梳理前情、传递传闻），可选快捷省费的模型以节流额度。若不设副 API 亦无妨，诸般琐事自会由主 API 一并代劳。所有配置仅留存于本机浏览器，绝不外传。若未填妥地址与密钥，剧情页便停在引路牌前，不会擅自落笔。密钥以明文存于本机浏览器，公用设备或做公开演示前请清空配置。</p>`;
const setMain = id => { settings.mainApiId = id; settings.activeProfileId = id; if(settings.subApiId === id) settings.subApiId = ""; };
const setSub = id => { settings.subApiId = id; if(settings.mainApiId === id){ settings.mainApiId = ""; settings.activeProfileId = ""; } };
const setNone = id => { if(settings.mainApiId === id){ settings.mainApiId = ""; settings.activeProfileId = ""; } if(settings.subApiId === id) settings.subApiId = ""; };
$("#api-add").addEventListener("click", () => {
settings.apiProfiles.push({ id:"api"+Date.now().toString(36), name:"新配置", base:"", key:"", model:""});
if(settings.apiProfiles.length === 1){ settings.activeProfileId = settings.apiProfiles[0].id; settings.mainApiId = settings.apiProfiles[0].id; }
saveSettings(settings); renderApiSection();
});
/* v79：每回合字数——滑杆 input 即存（下一回合即生效）、change 补 toast；
   模板框 change 才存（打字中途不打扰），清空 = 关掉字数覆盖；
   「恢复默认」把模板填回出厂文案并重渲染本区 */
const tcR = $("#sys-turn-chars"), tcV = $("#sys-turn-chars-val");
if(tcR) tcR.addEventListener("input", () => { settings.turnChars = Number(tcR.value); saveSettings(settings); if(tcV) tcV.textContent = settings.turnChars + " 字"; });
if(tcR) tcR.addEventListener("change", () => toast("每回合字数已设为约 " + settings.turnChars + " 字，下一回合生效"));
const tcT = $("#sys-turn-chars-tpl");
if(tcT) tcT.addEventListener("change", () => { settings.turnCharsTpl = tcT.value; saveSettings(settings); toast(tcT.value.trim() ? "字数指令已更新，下一回合生效" : "字数指令已清空——之后不再覆盖字数，听预设的"); });
const tcReset = $("#sys-turn-chars-reset");
if(tcReset) tcReset.addEventListener("click", () => { settings.turnCharsTpl = DEFAULT_TURNCHARS_TPL; saveSettings(settings); renderApiSection(); toast("字数指令已恢复默认"); });
/* v80：副 API 附加指令——change 才存（打字中途不打扰）；只在委托生成
   （自动拟稿/手动刷新/剧情委托）拼提示词时由 engine.questExtraSuffix
   附在生成指令末尾，其他副 API 杂活一律不带 */
const sxT = $("#sys-sub-extra");
if(sxT) sxT.addEventListener("change", () => { settings.subApiExtra = sxT.value; saveSettings(settings); toast(sxT.value.trim() ? "副 API 附加指令已记下，下回生成委托时生效" : "副 API 附加指令已清空"); });
/* v49：配置导出/导入——导出经 state.js 的 settingsForExport 剔除全部 Key，
   导出的文件可放心转交他人；导入兼容缺 key 的文件（key 留空待填，不报错） */
$("#api-export").addEventListener("click", () => {
downloadFile("jilexianxia-settings.json", JSON.stringify(settingsForExport(settings), null, 2));
toast("配置已导出（不含密钥，导入后需重新填写 Key）");
});
$("#api-import").addEventListener("click", () => $("#api-file").click());
$("#api-file").addEventListener("change", ev => {
const file = ev.target.files[0]; if(!file) return;
file.text().then(txt => {
try{
settings = importSettingsData(JSON.parse(txt));
renderApiSection(); renderPresetSection(); renderWBSection(); renderHome();
toast("配置导入成功：密钥为空，请在上方逐套填回 Key");
}catch(err){ toast("导入失败：不是有效的配置文件"); }
});
});
box.querySelectorAll("[data-api-active]").forEach(r => r.addEventListener("change", () => {
setMain(r.dataset.apiActive); saveSettings(settings); renderApiSection(); renderHome(); toast("已设为主 API：写剧情用它");
}));
box.querySelectorAll("[data-api-role]").forEach(b => b.addEventListener("click", () => {
const role = b.dataset.apiRole, id = b.dataset.id;
if(role === "main") setMain(id); else if(role === "sub") setSub(id); else setNone(id);
saveSettings(settings); renderApiSection(); renderHome();
toast(role === "main" ? "已设为主 API：写剧情用它" : role === "sub" ? "已设为副 API：摘要等杂活归它" : "已取消这套配置的分工");
}));
box.querySelectorAll("[data-api-del]").forEach(b => b.addEventListener("click", () => {
const delId = b.dataset.apiDel;
settings.apiProfiles = settings.apiProfiles.filter(x => x.id!== delId);
if(settings.mainApiId === delId){ settings.mainApiId = ""; settings.activeProfileId = ""; }
if(settings.subApiId === delId) settings.subApiId = "";
if(settings.activeProfileId === delId) settings.activeProfileId = "";
saveSettings(settings); renderApiSection();
}));
box.querySelectorAll("[data-api-f]").forEach(inp => inp.addEventListener("change", () => {
const pr = settings.apiProfiles.find(x => x.id === inp.dataset.id);
if(pr){ pr[inp.dataset.apiF] = inp.value.trim(); saveSettings(settings); renderHome();}
}));
/* v59：拉取模型——忙碌态防重复点；成败都落进 apiModelCache 再重渲本区，
   失败原因内嵌显示在配置卡里（不静默）；确已发起过请求才失败的，补一句
   「也可以手动填写模型名」（没填地址/密钥的提示本身已说清，不重复补） */
box.querySelectorAll("[data-api-models]").forEach(b => b.addEventListener("click", async () => {
const id = b.dataset.apiModels;
const pr = settings.apiProfiles.find(x => x.id === id);
if(!pr || apiModelBusy[id]) return;
apiModelBusy[id] = true; renderApiSection();
try{
const ids = await fetchModelList(pr);
apiModelCache[id] = { base: pr.base, key: pr.key, list: ids };
}catch(err){
let msg = (err && err.message) || "拉取失败";
if(pr.base && pr.key && !msg.includes("手动填写")) msg += "；也可以手动填写模型名";
apiModelCache[id] = { base: pr.base, key: pr.key, error: msg };
}finally{
delete apiModelBusy[id]; renderApiSection();
}
}));
/* v59：点选名单里的模型——先核对快照（地址/密钥改过则名单作废、提示重拉），
   再写回该配置的模型字段并按现行机制 saveSettings 落盘 */
box.querySelectorAll("[data-api-model-pick]").forEach(b => b.addEventListener("click", () => {
const pr = settings.apiProfiles.find(x => x.id === b.dataset.id);
if(!pr) return;
const c = apiModelCache[pr.id];
if(!c || c.base !== pr.base || c.key !== pr.key){ delete apiModelCache[pr.id]; renderApiSection(); toast("地址或密钥已变更，请重新拉取模型"); return; }
pr.model = b.dataset.apiModelPick;
saveSettings(settings);
const inp = box.querySelector(`[data-api-f="model"][data-id="${pr.id}"]`);
if(inp) inp.value = pr.model;
box.querySelectorAll(`[data-api-model-pick][data-id="${pr.id}"]`).forEach(x => {
const on = x.dataset.apiModelPick === pr.model;
x.classList.toggle("cur", on);
x.textContent = x.dataset.apiModelPick + (on ? "（当前）" : "");
});
renderHome();
toast("已填入模型：" + pr.model);
}));
/* v59：名单过滤——只按名字切显隐，不动名单数据 */
box.querySelectorAll("[data-api-models-filter]").forEach(f => f.addEventListener("input", () => {
const q = f.value.trim().toLowerCase();
const wrap = f.closest(".api-models");
if(!wrap) return;
wrap.querySelectorAll(".api-model-item").forEach(it => {
it.style.display = (!q || it.dataset.apiModelPick.toLowerCase().includes(q)) ? "" : "none";
});
}));
}

/* ─────────── 系统面板：预设编辑 ─────────── */
function renderPresetSection(){
const box = $("#sys-preset"); if(!box) return;
box.innerHTML = settings.preset.map((p, i) => `
<div class="preset-item">
<div class="pi-head">
<label class="switch"><input type="checkbox" data-pre-on="${i}" ${p.enabled? "checked": ""} ${p.locked? "disabled": ""}><i></i></label>
<span class="pi-name">${p.locked
? `${esc(p.name)} <span class="lock-note">锁定：不可编辑/停用/移位</span>`
: p.type === "marker"
? esc(p.name)
: `<input type="text" data-pre-name="${i}" value="${esc(p.name)}" placeholder="条目名">`}</span>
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
box.querySelectorAll("[data-pre-name]").forEach(t => t.addEventListener("change", () => {
const v = t.value.trim(); if(v) settings.preset[+t.dataset.preName].name = v; saveSettings(settings);
}));
const swap = (i, j) => { const a = settings.preset; [a[i], a[j]] = [a[j], a[i]]; saveSettings(settings); renderPresetSection();};
box.querySelectorAll("[data-pre-up]").forEach(b => b.addEventListener("click", () => swap(+b.dataset.preUp, +b.dataset.preUp - 1)));
box.querySelectorAll("[data-pre-down]").forEach(b => b.addEventListener("click", () => swap(+b.dataset.preDown, +b.dataset.preDown + 1)));
$("#pre-add").addEventListener("click", () => {
/* v74：插入点改为锁定条目（结算协议）之前——快照 marker 垫底后，「末位
   之前」是快照，新条目须仍落在自定义区、结算协议之前（与默认表同序） */
const li = settings.preset.findIndex(p => p.locked);
settings.preset.splice(li >= 0 ? li : settings.preset.length - 1, 0, { id:"p"+Date.now().toString(36), name:"自定义条目", role:"system", enabled:true, locked:false, type:"text", content:""});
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
<button class="icon-btn" data-wb-del="${i}">${ICO_TRASH}</button>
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
state = ensureState(s.state);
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
state = ensureState(st); saveToSlot("auto", state, "自动存档");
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
