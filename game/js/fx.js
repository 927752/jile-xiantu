/* ════════════════ 环境粒子层（轻量 canvas） ════════════════
签名动效：灵光微粒 + 花瓣 + 偶发流光（主界面）/ 克制浮尘（剧情页）。
v11：莲花粉花瓣缓落（剧情页不落花瓣，只留灵光）。
v14 特效升级（圆圆把特效菜单 1–6 全点）：
  ① 花瓣拉丝——正弦波浪轨迹 + 边落边翻面打旋 + 渐淡流光拖尾；
  ② 萤火灵光——不规则游走 + 忽明忽暗脉动 + 偶尔快速窜一下；
  ③ 灵气丝缕——极淡光丝如绸带横向缓飘，低频出现；
  ④ 仙鹤掠影——很低频的鹤剪影彩蛋，慢掠画面上方（仅主页）；
  ⑤ 水面涟漪——主页下方莲池区域偶尔漾开淡波纹圈；
  ⑥ 按地点换氛围 FX.setMood：flora 万花谷花瓣加强 / nether 幽冥秘境幽光孢子+雾 /
     market 落霞坊市暖色灯火 / rain 云梦山细雨丝 / gate 山门与默认灵光微尘。
     剧情页一律克制：氛围只保留最轻一档（花瓣仍为 0、雨丝/孢子减量、丝缕/鹤/涟漪不进剧情页）。
v20：位移/相位改 delta-time 驱动（旧版按帧推进，高刷屏 120Hz 下速度翻倍、满屏乱窜）：
  每帧按真实帧间隔算步长 S（钳制 50ms，防切后台回来跳一截），基线速度再 ×0.7 放慢三成；
  乘性衰减（涟漪淡出/迸发摩擦）改 pow(系数, S)，倒计时（窜动/迸发寿命）按 S 递减。
v43：粒子贴图化（圆圆 2026-12-03 亲生成五元素素材：莲瓣/光点/绿叶/雪花/仙鹤）：
  花瓣/灵光/鹤改贴图绘制（assets/fx/fx_*.png，带旋转与透明度），贴图缺失/加载失败时
  静默回落原代码绘制，特效不消失。新增叶（仅 flora 林/谷氛围）与雪（仅雪境）两种漂移粒子。
  密度口径圆圆亲定、严格执行：小、稀、半透明、不压画面——贴图漂移粒子同屏上限
  SPRITE_CAPS（主页 5 / 其他页 3 / 剧情页 0），单颗尺寸花瓣 10–14px、光点 6–10px，
  整体 alpha 上限 SPRITE_ALPHA_MAX = 0.55；速度沿 v20 慢速基线。
  雪境门控：现行 ui 地点映射里寒渊雪岭（cat 山）与寒月宫本宗山门都落 gate 档，
  fx 层按地点名补门控（atSnowPlace）把这两处升级为 snow 氛围；读不到状态时按 ui 给的 mood 走。
鹤帧动画（2026-12-03 追加，圆圆自生四帧图）：鹤彩蛋改帧动画——四帧（上扬/平展/下压/半收）
  按往返序列 CRANE_SEQ 循环（8 步一周期、两端各停一拍），每步 CRANE_FRAME_MS=160ms 按
  绝对时间推进（与刷新率无关）；四帧任一未就绪 → 回落 v43 单图 fx_crane，单图也没有 →
  原代码剪影（兜底链不变）。四帧统一画布 569×537、以红冠为锚点对齐（抠图阶段落定，
  扇翅时躯干不跳），绘制宽仍 112px（新画布宽高比 1.06 与旧单图 1.05 几乎一致，尺寸观感不变）。
v50 三修（圆圆反馈）：
  ① 花瓣/叶/雪取消持续自转——旧版 rot 按 rs 无界累加，看着像在原地转圈。改为恒定
     速度平移飘移（vx/vy 逐粒抽定、整程不变）+ 姿态角慢正弦摇摆（swayAngle：花瓣
     ±12°、叶 ×0.85、雪 ±15°，慢周期）；翻面保留但放慢放浅。
  ② 仙鹤轨迹池：单一参数化路径 cranePoint（进度 u → 点位/尺度/透明度，分段与曲线
     插值表达），十种轨迹按权重抽签——平掠/贴水/斜升/斜降/S 形/盘旋（绕中上部圆心
     1–1.5 圈）/俯冲拉升（U 形）/穿云（中段沉雾、透明度降至约 0.35）/远去（缩至 45%
     渐隐）/迎面（稀有，50%→115% 由远及近）；方向随机镜像（按路径切线定朝向）；
     另有约 1/6 概率双鹤——小一号（70%）伴鹤错后半个身位同轨迹跟随。帧动画序列与
     40–85 秒触发节奏不变，低空贴水扇翅略慢（frameSlow）。
  ③ 灵光行为多样化：常驻灵光按心情权重分四种行为——流星（直掠/微弧/一闪三种
     子型，带短拖尾）、萤火（原游走+脉动，久留）、坠光（自上而下沉落、边落边淡）、
     升光（自下而上气泡式浮起）；配比按 mood 分表（幽冥坠光多、水边升光多、坊市
     流星多）。总数仍走 SPRITE_CAPS、透明度仍钳 SPRITE_ALPHA_MAX，迸发粒子不分行为。
约束：全部受 settings.fx 开关与 prefers-reduced-motion 管辖（开关即 setEnabled）；
粒子总量设上限；帧率持续偏低时自动降密度（densityScale 四档）。 */
"use strict";
(function(){
  let canvas = null, ctx = null, raf = 0, running = false;
  let parts = [], petals = [], leaves = [], snows = [], drops = [], ripples = [], ribbons = [], fogs = [];
  let streak = null, crane = null;
  let nextStreakAt = 0, nextCraneAt = 0, nextRippleAt = 0, nextRibbonAt = 0;
  let scene = "home", mood = "gate", enabled = true, W = 0, H = 0;
  /* 帧率自适应：EMA 帧间隔，每 90 帧评估一次，密度四档 1 / .7 / .45 / .25 */
  let emaDt = 16.7, frameCount = 0, densityScale = 1, lastT = 0;
  const SCALES = [1, 0.7, 0.45, 0.25];

  /* v43 密度口径（圆圆亲定）：贴图漂移粒子（灵光+花瓣+叶+雪合计）同屏上限 */
  const SPRITE_CAPS = { home: 5, other: 3, story: 0 };
  const SPRITE_ALPHA_MAX = 0.55;                                   // 贴图粒子整体 alpha 上限
  const SPRITE_SIZE = { petal: [10, 14], mote: [6, 10], leaf: [10, 14], snow: [7, 11] };  // 绘制宽 px 区间
  /* 各氛围下贴图漂移粒子的构成比：叶只在 flora（林/谷）、雪只在 snow（雪境），不全场景乱撒 */
  const SPRITE_MIX = {
    gate:   { mote: 0.8, petal: 0.2 },
    flora:  { petal: 0.4, leaf: 0.25, mote: 0.35 },
    nether: { mote: 1 },
    market: { mote: 1 },
    rain:   { mote: 1 },
    snow:   { snow: 0.6, mote: 0.4 }
  };
  const CAPS = { parts: 64, petals: 16, leaves: 8, snows: 8, drops: 80, ripples: 4, ribbons: 2, fogs: 3 };
  const PALETTES = {
    gate:   ["94,125,100", "176,141,62", "51,86,91", "217,188,114"],
    flora:  ["232,185,172", "176,141,62", "150,175,140", "217,188,114"],
    nether: ["150,205,175", "120,185,165", "175,225,195", "105,160,150"],
    market: ["255,196,116", "255,168,88", "255,216,150", "240,150,90"],
    rain:   ["150,175,185", "120,155,170", "180,200,205"],
    snow:   ["196,214,232", "226,238,248", "168,192,220", "210,226,240"]
  };
  const PETAL_COLORS = {
    gate: ["232,185,172", "219,158,146"],
    flora: ["232,185,172", "219,158,146", "244,214,205", "226,170,190"]
  };

  function resize(){
    if(!canvas) return;
    const r = canvas.parentElement.getBoundingClientRect();
    W = canvas.width = Math.max(1, Math.floor(r.width));
    H = canvas.height = Math.max(1, Math.floor(r.height));
  }
  function palette(){ return PALETTES[curMood()] || PALETTES.gate; }
  /* ── v43 贴图层：五张贴图预加载（路径按 fx.js 自身位置推导）；加载失败静默回落代码绘制 ── */
  const SPRITES = {};
  (function loadSprites(){
    let base = "assets/fx/";
    try{
      const cs = document.currentScript;
      if(cs && cs.src){ const m = String(cs.src).match(/^(.*\/)js\/[^\/]+$/); if(m) base = m[1] + "assets/fx/"; }
    }catch(e){}
    for(const k of ["petal", "mote", "leaf", "snow", "crane", "crane_f1", "crane_f2", "crane_f3", "crane_f4"]){
      const img = new Image();
      const rec = { img, ok: false, fail: false };
      img.onload = () => { rec.ok = true; };
      img.onerror = () => { rec.fail = true; };
      img.src = base + "fx_" + k + ".png";
      SPRITES[k] = rec;
    }
  })();
  function spriteOk(k){ const s = SPRITES[k]; return !!(s && s.ok && !s.fail && s.img.naturalWidth > 0); }
  /* ── 鹤帧动画：四帧往返序列（上扬→平展→下压→半收→半收→下压→平展→上扬，8 步一周期、两端各停一拍）── */
  const CRANE_FRAME_MS = 160;                       // 每步时长（绝对时间推进，与刷新率无关）
  const CRANE_SEQ = [0, 1, 2, 3, 3, 2, 1, 0];       // 帧序号往返表（下标 = 步数 % 8）
  /* v50：步长可按轨迹放大（低空贴水等慢扇轨迹传 frameSlow 倍率），缺省仍 160ms */
  function craneFrameAt(elapsedMs, stepMs){ const step = stepMs || CRANE_FRAME_MS; return CRANE_SEQ[Math.floor(Math.max(0, elapsedMs) / step) % CRANE_SEQ.length]; }
  function craneFramesOk(){ return spriteOk("crane_f1") && spriteOk("crane_f2") && spriteOk("crane_f3") && spriteOk("crane_f4"); }
  /* 鹤帧绘制（v50 改签名：位置/尺寸/透明度/朝向由轨迹点位传入）：四帧全就绪才走帧动画，任一缺失返回 false 交回落链（单图 → 剪影） */
  function drawCraneFrame(c, tNow, x, y, w, alpha, flip){
    if(!craneFramesOk()) return false;
    const idx = craneFrameAt(tNow - (c.t0 || tNow), CRANE_FRAME_MS * (c.frameSlow || 1));
    return drawSprite("crane_f" + (idx + 1), x, y, w, 0, alpha, flip);
  }
  /* ── v50 鹤轨迹池：十种轨迹共用单一参数化路径 cranePoint（进度 u → 点位）──
     权重表（合计 100）：迎面稀有（3），平掠最常见（16）；每次出现抽一种，
     方向 dir 随机（-1 时整体镜像 x，朝向按路径切线自动判定，盘旋绕圈也对）。
     dur 为基准时长（毫秒，spawn 时再按屏宽微调）；frameSlow 放大帧步长 = 扇翅变慢 */
  const CRANE_PATHS = [
    { key: "flat",   w: 16, dur: 24000, frameSlow: 1    },   // ① 高空平掠
    { key: "low",    w: 12, dur: 30000, frameSlow: 1.35 },   // ② 低空贴水滑翔（慢扇）
    { key: "rise",   w: 10, dur: 22000, frameSlow: 1    },   // ③ 斜升
    { key: "dive",   w: 10, dur: 22000, frameSlow: 1    },   // ④ 斜降
    { key: "wave",   w: 12, dur: 26000, frameSlow: 1    },   // ⑤ 缓 S 形
    { key: "circle", w: 10, dur: 34000, frameSlow: 1.15 },   // ⑥ 盘旋 1–1.5 圈再飞走
    { key: "valley", w: 10, dur: 24000, frameSlow: 1.1  },   // ⑦ 俯冲拉升（U 形谷底）
    { key: "cloud",  w: 8,  dur: 25000, frameSlow: 1    },   // ⑧ 穿云（中段沉雾渐隐）
    { key: "away",   w: 7,  dur: 20000, frameSlow: 1.1  },   // ⑨ 远去（缩至 45% 渐隐）
    { key: "toward", w: 3,  dur: 16000, frameSlow: 1    }    // ⑩ 迎面（稀有：50%→115%）
  ];
  const CRANE_WSUM = CRANE_PATHS.reduce((s, p) => s + p.w, 0);
  function pickCranePath(rand){
    let r = (rand != null ? rand : Math.random()) * CRANE_WSUM;
    for(const p of CRANE_PATHS){ r -= p.w; if(r < 0) return p; }
    return CRANE_PATHS[0];
  }
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth01 = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
  /* 路径点：u∈[0,1] → {x, y, scale, alpha}（基准方向自左向右，未镜像）。
     prm = {r1, r2, r3} 为生成时抽定的随机数（高度带/圈数等逐只不同） */
  function cranePoint(key, u, w, h, prm){
    const M = 70;
    let x = -M + (w + 2 * M) * u, y = h * 0.16, scale = 1, alpha = 0.92;
    switch(key){
      case "low":
        y = h * (0.64 + 0.08 * prm.r1); break;
      case "rise":
        y = lerp(h * 0.55, h * 0.10, smooth01(u)); break;
      case "dive":
        y = lerp(h * 0.10, h * 0.52, smooth01(u)); break;
      case "wave":
        y = h * (0.20 + 0.06 * prm.r1) + Math.sin(u * Math.PI * 2 * 1.6) * h * 0.05; break;
      case "circle": {
        const cx = w * (0.36 + 0.28 * prm.r1), cy = h * 0.26, rx = w * 0.16, ry = h * 0.10;
        const sweep = Math.PI * 2 * (1 + 0.5 * prm.r2);                    // 绕 1–1.5 圈
        const ex = cx + rx * Math.cos(Math.PI + sweep), ey = cy + ry * Math.sin(Math.PI + sweep);
        if(u < 0.22){ const v = smooth01(u / 0.22); x = lerp(-M, cx - rx, v); y = lerp(cy + ry * 0.5, cy, v); }
        else if(u > 0.78){ const v = smooth01((u - 0.78) / 0.22); x = lerp(ex, w + M, v); y = lerp(ey, cy - h * 0.05, v); }
        else { const th = Math.PI + sweep * ((u - 0.22) / 0.56); x = cx + rx * Math.cos(th); y = cy + ry * Math.sin(th); }
        break;
      }
      case "valley": {
        const yT = h * 0.14, yB = h * (0.60 + 0.08 * prm.r1);
        y = yT + (yB - yT) * (1 - Math.pow(2 * u - 1, 2)); break;          // U 形：两端高、中点触底
      }
      case "cloud": {
        y = h * (0.18 + 0.05 * prm.r1);
        const b = Math.sin(Math.PI * clamp01((u - 0.3) / 0.4));            // 中段（u .3–.7）沉雾包络
        y += b * h * 0.05; alpha = 0.92 * (1 - 0.62 * b); break;           // 最低约 0.35
      }
      case "away": {
        x = lerp(-M, w * 0.82, u);
        y = lerp(h * 0.24, h * 0.14, u);
        scale = lerp(1, 0.45, smooth01(u));                                // 飞向远山：等比缩小
        alpha = 0.92 * (u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4); break;         // 尾段渐隐
      }
      case "toward": {
        const x0 = w * (0.30 + 0.25 * prm.r1);
        x = lerp(x0, w + M, Math.pow(u, 1.12));                            // 自远处一点斜掠出屏
        y = lerp(h * 0.18, h * 0.30, u) + Math.sin(u * Math.PI) * h * 0.02;
        scale = lerp(0.5, 1.15, smooth01(u));                              // 由远及近：50%→115%
        alpha = 0.92 * lerp(0.3, 1, smooth01(u * 1.6)); break;             // 雾中浮现
      }
      default: /* flat 高空平掠 */
        y = h * (0.08 + 0.10 * prm.r1);
    }
    return { x, y, scale, alpha };
  }
  /* 生成一只鹤：抽轨迹 + 方向 + 随机参数；约 1/6 概率带一只伴鹤（mateLag 为
     u 进度差——按半个身位 ≈56px 折算，伴鹤同轨迹晚这么多进度出发） */
  function spawnCrane(t){
    const def = pickCranePath();
    const dur = def.dur * Math.max(0.8, Math.min(1.6, W / 420));
    const mate = Math.random() < 1 / 6;
    const mateLag = 56 / (W + 140);
    return { kind: def.key, dir: Math.random() < 0.5 ? 1 : -1, t0: t, dur,
      frameSlow: def.frameSlow, prm: { r1: Math.random(), r2: Math.random(), r3: Math.random() },
      mate, mateLag, mateLagMs: mateLag * dur, ph: Math.random() * 6, bobPh: Math.random() * 6,
      x: 0, y: 0 };
  }
  /* 按轨迹点位绘制一只（主鹤或伴鹤）：伴鹤小一号（70%）、略淡、帧相位错后半个身位 */
  function drawCraneAt(c, t, u, isMate){
    if(u < 0 || u > 1) return;
    const pt = cranePoint(c.kind, u, W, H, c.prm);
    const pt2 = cranePoint(c.kind, Math.min(1, u + 0.005), W, H, c.prm);
    if(c.dir < 0){ pt.x = W - pt.x; pt2.x = W - pt2.x; }
    const flip = (pt2.x - pt.x) < 0;                                       // 朝向 = 路径切线方向
    const y = pt.y + Math.sin((c.bobPh || 0) + (isMate ? 0.8 : 0)) * 3.2;   // 滑翔浮沉（伴鹤相位错开）
    const wdt = 112 * pt.scale * (isMate ? 0.7 : 1);
    const alpha = Math.max(0, Math.min(1, pt.alpha * (isMate ? 0.9 : 1)));
    const tF = t - (isMate ? (c.mateLagMs || 0) : 0);
    if(drawCraneFrame(c, tF, pt.x, y, wdt, alpha, flip)) return;
    if(drawSprite("crane", pt.x, y, wdt, 0, alpha, flip)) return;
    const ox = c.x, oy = c.y, od = c.dir;                                  // 剪影兜底：借位绘制（固定剪影尺寸，不随 scale）
    c.x = pt.x; c.y = y; c.dir = flip ? -1 : 1;
    drawCrane(c, tF);
    c.x = ox; c.y = oy; c.dir = od;
  }
  /* 贴图绘制：居中、宽 w（高按原图比例）、旋转 rot、水平翻转 flip、纵向收放 yScale；成功返回 true */
  function drawSprite(k, x, y, w, rot, alpha, flip, yScale){
    if(!spriteOk(k)) return false;
    const img = SPRITES[k].img, h = w * img.naturalHeight / img.naturalWidth * (yScale || 1);
    ctx.save();
    ctx.translate(x, y);
    if(flip) ctx.scale(-1, 1);
    if(rot) ctx.rotate(rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
    return true;
  }
  /* ── v43 雪境门控：寒渊雪岭 / 寒月宫本宗山门在 ui 映射里落 gate，fx 层按地点名升级为 snow ── */
  function atSnowPlace(){
    try{
      const st = (typeof state !== "undefined") ? state : null;
      if(!st || typeof st.location !== "string") return false;
      return st.location === "寒渊雪岭" || st.location.indexOf("寒月宫") === 0;
    }catch(e){ return false; }
  }
  function curMood(){ return (mood === "gate" && atSnowPlace()) ? "snow" : mood; }
  /* ── v50 灵光行为分化：常驻灵光按心情权重抽行为（流星/萤火/坠光/升光）──
     配比口径：幽冥坠光多（鬼火沉降）、水边（rain 云梦/ flora 万花谷）升光多、
     坊市流星多（灯火窜动）、雪境坠光次多；萤火 everywhere 保底久留 */
  const MOTE_MIX = {
    gate:   { streak: 0.30, firefly: 0.35, fall: 0.15, rise: 0.20 },
    flora:  { streak: 0.22, firefly: 0.38, fall: 0.12, rise: 0.28 },
    nether: { streak: 0.18, firefly: 0.27, fall: 0.45, rise: 0.10 },
    market: { streak: 0.38, firefly: 0.32, fall: 0.10, rise: 0.20 },
    rain:   { streak: 0.18, firefly: 0.27, fall: 0.25, rise: 0.30 },
    snow:   { streak: 0.20, firefly: 0.35, fall: 0.30, rise: 0.15 }
  };
  function pickMoteKind(moodKey, rand){
    const mix = MOTE_MIX[moodKey] || MOTE_MIX.gate;
    let r = (rand != null ? rand : Math.random());
    for(const k of ["streak", "firefly", "fall", "rise"]){ r -= (mix[k] || 0); if(r < 0) return k; }
    return "firefly";
  }
  /* 行为专属字段初始化（spawn 与重生共用；init=true 时生命周期随机错峰，避免同批齐生齐灭） */
  function initMoteKind(p, init){
    p.sub = Math.floor(Math.random() * 3);          // 流星子型：0 直掠 / 1 微弧 / 2 一闪即逝
    p.life = 0; p.lifeMax = 1; p.svx = 0; p.svy = 0;
    if(p.kind === "streak"){
      const sp = p.sub === 2 ? 3.4 + Math.random() * 1.6 : 1.7 + Math.random() * 1.3;
      const ang = (Math.random() - 0.5) * 0.5, dirS = Math.random() < 0.5 ? 1 : -1;
      p.svx = Math.cos(ang) * sp * dirS;
      p.svy = Math.sin(ang) * sp * 0.4;
      p.lifeMax = p.sub === 2 ? 34 + Math.random() * 26 : 110 + Math.random() * 90;
      p.life = init ? Math.random() * p.lifeMax : p.lifeMax;
      if(!init && W > 0){ p.x = p.svx > 0 ? -8 : W + 8; p.y = Math.random() * H * 0.7; }
    } else if(p.kind === "fall"){
      p.lifeMax = 380 + Math.random() * 260;
      p.life = init ? Math.random() * p.lifeMax : p.lifeMax;
      if(!init && H > 0){ p.y = -8; p.x = Math.random() * W; }
    } else if(p.kind === "rise"){
      if(!init && H > 0){ p.y = H + 8; p.x = Math.random() * W; }
    }
    return p;
  }
  /* 单步运动（纯函数式：只动 p 的位置/相位/生命，返回本帧透明度乘子；
     需重生时置 p._dead，调用方负责 Object.assign 重生——便于桩测采样） */
  function moteStep(p, S, w, h){
    p.ph += p.ps * 16 * S;
    let alphaMul = 1;
    if(p.kind === "streak"){
      p.life -= S;
      p.x += p.svx * S; p.y += p.svy * S;
      if(p.sub === 1) p.y += Math.sin(p.life * 0.11) * 0.35 * S;          // 微弧：垂向正弦微弯
      const lf = Math.max(0, p.life / p.lifeMax);
      alphaMul = Math.sin(Math.PI * (1 - lf));                            // 两端淡入淡出
      if(p.life <= 0 || p.x < -16 || p.x > w + 16 || p.y < -16 || p.y > h + 16) p._dead = true;
    } else if(p.kind === "fall"){
      p.life -= S;
      p.x += (p.vx * 0.4 + Math.sin(p.ph * 0.7) * 0.05) * S;
      p.y += p.vy * S;
      alphaMul = 0.25 + 0.75 * Math.max(0, p.life / p.lifeMax);           // 边落边淡
      if(p.life <= 0 || p.y > h + 10) p._dead = true;
    } else if(p.kind === "rise"){
      p.wph += 0.016 * p.ws * S;
      p.x += (p.vx * 0.4 + Math.sin(p.wph) * 0.16) * S;                   // 气泡式横摆
      p.y -= p.vy * S;
      alphaMul = 0.75 + 0.25 * Math.sin(p.ph * 1.4);                      // 轻呼吸
      if(p.y < -10 || p.x < -10 || p.x > w + 10) p._dead = true;
    } else { /* firefly 萤火缓飘：不规则游走，久留（窜动已归 streak，不再 dash） */
      p.wph += 0.016 * p.ws * S;
      const mx = p.vx + Math.sin(p.wph) * 0.22 + Math.sin(p.ph) * 0.10;
      const my = -p.vy + Math.cos(p.wph * 0.8) * 0.10;
      p.x += mx * S; p.y += my * S;
      if(p.y < -8 || p.y > h + 8 || p.x < -8 || p.x > w + 8) p._dead = true;
    }
    return alphaMul;
  }
  function spawn(init){
    const c = palette()[Math.floor(Math.random() * palette().length)];
    const spore = curMood() === "nether";
    const p = {
      x: Math.random() * W,
      y: init ? Math.random() * H : (curMood() === "market" ? Math.random() * H : H + 6),
      r: spore ? 1.6 + Math.random() * 2.6 : 0.8 + Math.random() * 2.1,
      vy: spore ? 0.03 + Math.random() * 0.08 : mood === "market" ? 0.01 + Math.random() * 0.04 : 0.12 + Math.random() * 0.35,
      vx: (Math.random() - 0.5) * 0.16,
      ph: Math.random() * Math.PI * 2,
      ps: 0.004 + Math.random() * 0.01,
      wph: Math.random() * Math.PI * 2,          // 游走相位（②不规则游走）
      ws: 0.5 + Math.random() * 0.9,             // 游走频率
      a: 0.25 + Math.random() * 0.5,
      dashIn: 200 + Math.random() * 420,         // （旧字段保留占位：窜动已由 v50 streak 行为接管，firefly 不再读它）
      dash: 0, dvx: 0, dvy: 0,
      c,
      kind: pickMoteKind(curMood()),             // v50：行为（流星/萤火/坠光/升光）
      _dead: false
    };
    /* 坠光/升光的速度语义与萤火不同（fall 沉落 0.10–0.26、rise 浮起 0.08–0.22），在此覆写 vy */
    if(p.kind === "fall") p.vy = 0.10 + Math.random() * 0.16;
    else if(p.kind === "rise") p.vy = 0.08 + Math.random() * 0.14;
    return initMoteKind(p, init);
  }
  /* ── v50 姿态摇摆角：慢正弦、封顶小角度（花瓣 ±12°、雪 ±15°，叶再 ×0.85）──
     旧版 rot 按 rs 每帧累加、无界打转，是「像在转圈」的病根；新版角度只是相位的
     函数，永远回摆、绝不整圈。位置则恒速平移：vx/vy 逐粒抽定后整程不变 */
  const SWAY_MAX = { petal: 12 * Math.PI / 180, snow: 15 * Math.PI / 180 };
  function swayAngle(ph, max){ return Math.sin(ph) * (max || SWAY_MAX.petal); }
  function spawnPetal(init){
    const cols = PETAL_COLORS[curMood()] || PETAL_COLORS.gate;
    return {
      x: Math.random() * W,
      y: init ? Math.random() * H : -12,
      vx: (Math.random() - 0.5) * 0.22,           // 恒定横移（逐粒微差，整程不变）
      vy: 0.16 + Math.random() * 0.26,            // 恒定缓落
      swayPh: Math.random() * Math.PI * 2,        // 姿态摇摆相位（慢周期）
      swaySp: 0.006 + Math.random() * 0.008,      // 摇摆角速度（慢）
      swayMul: 1,                                 // 摇摆幅倍率（叶 0.85）
      flipPh: Math.random() * Math.PI * 2,        // 翻面相位（与摇摆脱钩、更慢更浅）
      r: 3 + Math.random() * 3.4,                 // 瓣长（半轴）
      a: 0.32 + Math.random() * 0.36,
      trail: [],                                  // ①拖尾：最近数帧位置
      c: cols[Math.floor(Math.random() * cols.length)]
    };
  }
  /* 花瓣/叶共用单步：恒速平移 + 相位推进，返回 {rot, fl, dead}（dead 时调用方重生） */
  function petalStep(p, S, w, h){
    p.swayPh += p.swaySp * 16 * S;
    p.flipPh += p.swaySp * 0.6 * 16 * S;
    p.x += p.vx * S;
    p.y += p.vy * S;
    return {
      rot: swayAngle(p.swayPh) * (p.swayMul || 1),
      fl: 0.45 + 0.55 * Math.abs(Math.sin(p.flipPh)),
      dead: p.y > h + 14 || p.x < -40 || p.x > w + 40
    };
  }
  function spawnLeaf(init){
    const p = spawnPetal(init);
    p.swayMul = 0.85;                             // 叶摇摆比花瓣更收
    p.swaySp = 0.004 + Math.random() * 0.006;     // 也更慢
    p.vy = 0.13 + Math.random() * 0.2;
    return p;
  }
  function spawnSnow(init){
    return {
      x: Math.random() * W,
      y: init ? Math.random() * H : -10,
      vx: (Math.random() - 0.5) * 0.08,           // 恒定微横移
      vy: 0.10 + Math.random() * 0.16,            // 雪落更缓（恒定）
      swayPh: Math.random() * Math.PI * 2,
      swaySp: 0.004 + Math.random() * 0.006,      // 极慢姿态摇摆
      r: 3 + Math.random() * 3,                   // 映射到 SPRITE_SIZE.snow 7–11px
      a: 0.30 + Math.random() * 0.3,
      c: "226,238,248"
    };
  }
  function snowStep(p, S, w, h){
    p.swayPh += p.swaySp * 16 * S;
    p.x += p.vx * S;
    p.y += p.vy * S;
    return { rot: swayAngle(p.swayPh, SWAY_MAX.snow), dead: p.y > h + 12 || p.x < -30 || p.x > w + 30 };
  }
  function spawnDrop(init){
    return { x: Math.random() * (W + 40) - 20, y: init ? Math.random() * H : -14,
      len: 9 + Math.random() * 9, spd: 5.5 + Math.random() * 3.5, a: 0.10 + Math.random() * 0.13 };
  }
  /* v43：贴图漂移粒子按 SPRITE_CAPS 同屏上限 + SPRITE_MIX 构成比分配（最大余数法，合计不超上限）；
     雨丝（代码绘制的天气层）与幽冥雾团沿现行口径，不占贴图名额 */
  function targets(){
    const ds = densityScale;
    const cap = SPRITE_CAPS[scene] != null ? SPRITE_CAPS[scene] : SPRITE_CAPS.other;
    const total = enabled ? Math.round(cap * ds) : 0;
    const mix = SPRITE_MIX[curMood()] || SPRITE_MIX.gate;
    const keys = ["mote", "petal", "leaf", "snow"];
    const want = { mote: 0, petal: 0, leaf: 0, snow: 0 };
    if(total > 0){
      let assigned = 0;
      const frac = keys.map(k => { const v = (mix[k] || 0) * total; const b = Math.floor(v); want[k] = b; assigned += b; return v - b; });
      const order = keys.map((k, i) => [frac[i], k]).sort((a, b) => b[0] - a[0]);
      for(let i = 0; assigned < total && i < order.length; i++){ want[order[i][1]]++; assigned++; }
    }
    let drop = 0;
    if(enabled && curMood() === "rain") drop = Math.round((scene === "story" ? 22 : 52) * ds);
    return { mote: Math.min(want.mote, CAPS.parts), petal: Math.min(want.petal, CAPS.petals),
             leaf: Math.min(want.leaf, CAPS.leaves), snow: Math.min(want.snow, CAPS.snows), drop };
  }
  function refill(){
    const tg = targets();
    /* 灵光：只增删常驻粒子，不动迸发粒子 */
    const ambient = parts.filter(p => !p.burst);
    if(ambient.length < tg.mote){ for(let i = ambient.length; i < tg.mote; i++) parts.push(spawn(true)); }
    else if(ambient.length > tg.mote){
      let cut = ambient.length - tg.mote;
      parts = parts.filter(p => { if(!p.burst && cut > 0){ cut--; return false; } return true; });
    }
    while(petals.length < tg.petal) petals.push(spawnPetal(true));
    if(petals.length > tg.petal) petals.length = tg.petal;
    while(leaves.length < tg.leaf) leaves.push(spawnLeaf(true));
    if(leaves.length > tg.leaf) leaves.length = tg.leaf;
    while(snows.length < tg.snow) snows.push(spawnSnow(true));
    if(snows.length > tg.snow) snows.length = tg.snow;
    while(drops.length < tg.drop) drops.push(spawnDrop(true));
    if(drops.length > tg.drop) drops.length = tg.drop;
    /* 幽冥雾团：固定 3 团，随氛围进出 */
    const wantFog = enabled && curMood() === "nether" ? CAPS.fogs : 0;
    while(fogs.length < wantFog) fogs.push({ x: Math.random() * W, y: H * (0.25 + Math.random() * 0.6),
      r: 90 + Math.random() * 130, vx: (Math.random() - 0.5) * 0.07, ph: Math.random() * Math.PI * 2 });
    if(fogs.length > wantFog) fogs.length = wantFog;
  }
  function burst(x, y){
    if(!enabled || !canvas) return;
    for(let i = 0; i < 14; i++){
      const ang = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 1.9;
      parts.push({ x, y, r: 1 + Math.random() * 1.8, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.4,
        ph: 0, ps: 0, wph: 0, ws: 1, dashIn: 1e9, dash: 0, dvx: 0, dvy: 0,
        a: 0.9, c: palette()[1 + Math.floor(Math.random() * 3)], burst: 46 });
    }
  }
  function drawCrane(c, t){
    /* 仙鹤剪影：极简路径（身/颈/喙/尾羽/双翅扇动/垂腿），黛青半透明 */
    const flap = Math.sin(t * 0.0042 + c.ph) * 0.55;   // v20：扇翅随整体基线放慢三成（t 为绝对时间、本就与刷新率无关）
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.dir, 1);
    ctx.fillStyle = "rgba(38,54,58,0.38)";
    ctx.strokeStyle = "rgba(38,54,58,0.38)";
    /* 翅膀（后） */
    ctx.save(); ctx.rotate(-0.5 - flap * 0.5);
    ctx.beginPath(); ctx.moveTo(-2, -2); ctx.quadraticCurveTo(-16, -13, -30, -10); ctx.quadraticCurveTo(-15, -4, -2, 1); ctx.closePath(); ctx.fill(); ctx.restore();
    /* 身体 */
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 5.5, -0.06, 0, Math.PI * 2); ctx.fill();
    /* 尾羽 */
    ctx.beginPath(); ctx.moveTo(-15, -1); ctx.lineTo(-27, -5); ctx.lineTo(-24, 1); ctx.lineTo(-27, 5); ctx.closePath(); ctx.fill();
    /* 颈 + 头 + 喙 */
    ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(13, -2); ctx.quadraticCurveTo(21, -6, 23, -12); ctx.stroke();
    ctx.beginPath(); ctx.arc(23.5, -12.5, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(26, -12.5); ctx.lineTo(32, -11.5); ctx.stroke();
    /* 垂腿 */
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-10, 4); ctx.lineTo(-19, 9); ctx.moveTo(-7, 4.5); ctx.lineTo(-15, 11); ctx.stroke();
    /* 翅膀（前） */
    ctx.save(); ctx.rotate(-0.25 - flap * 0.65);
    ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(-10, -17, -26, -15); ctx.quadraticCurveTo(-12, -6, 1, 0); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.restore();
  }
  function frame(t){
    if(!running) return;
    /* v20 步长：以 60fps 一帧为 1，按真实间隔缩放并整体放慢三成 */
    const S = (Math.min(50, lastT ? Math.max(0, t - lastT) : 16.7) / 16.667) * 0.7;
    /* 帧率自适应 */
    if(lastT){ emaDt = emaDt * 0.95 + Math.min(100, t - lastT) * 0.05; }
    lastT = t;
    if(++frameCount % 90 === 0){
      const fps = 1000 / Math.max(1, emaDt);
      const idx = SCALES.indexOf(densityScale);
      if(fps < 42 && idx < SCALES.length - 1){ densityScale = SCALES[idx + 1]; refill(); }
      else if(fps > 57 && idx > 0){ densityScale = SCALES[idx - 1]; refill(); }
    }
    ctx.clearRect(0, 0, W, H);
    /* ⑥ 幽冥雾团（最底层） */
    for(const f of fogs){
      f.x += f.vx * S; f.ph += 0.002 * S;
      if(f.x < -f.r) f.x = W + f.r; if(f.x > W + f.r) f.x = -f.r;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      const al = 0.05 + 0.02 * Math.sin(f.ph);
      g.addColorStop(0, `rgba(168,205,180,${al.toFixed(3)})`);
      g.addColorStop(1, "rgba(168,205,180,0)");
      ctx.fillStyle = g;
      ctx.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
    }
    /* ③ 灵气丝缕：低频，横向缓飘的绸带光丝（主页/其他页；剧情页不进） */
    if(enabled && scene !== "story"){
      if(!ribbons.length && t > nextRibbonAt && Math.random() < 0.5){
        ribbons.push({ y: H * (0.2 + Math.random() * 0.45), x: -W * 0.3, vx: 0.22 + Math.random() * 0.18,
          ph: Math.random() * Math.PI * 2, life: 1, decay: 0.00045 + Math.random() * 0.0003, w: 120 + Math.random() * 130 });
      }
      ribbons = ribbons.filter(r => r.life > 0 && r.x - r.w < W + 60);
      for(const r of ribbons){
        r.x += r.vx * S; r.life -= r.decay * S;
        const fade = Math.min(1, r.life * 2.4) * 0.16;
        for(let k = 0; k < 3; k++){
          ctx.beginPath();
          const off = (k - 1) * 5, amp = 7 + k * 2.5;
          for(let sx = -r.w; sx <= r.w; sx += 14){
            const px = r.x + sx, py = r.y + off + Math.sin(sx * 0.02 + r.ph + k) * amp;
            if(sx === -r.w) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = `rgba(226,240,225,${(fade * (1 - k * 0.28)).toFixed(3)})`;
          ctx.lineWidth = 2.6 - k * 0.7;
          ctx.stroke();
        }
      }
    } else ribbons = [];
    /* 偶发流光（仅主界面） */
    if(scene === "home" && enabled){
      if(!streak && t > nextStreakAt){
        streak = { x: -40, y: H * (0.15 + Math.random() * 0.4), vx: 5.2, vy: 1.15, life: 1 };
      }
      if(streak){
        const s = streak;
        const grad = ctx.createLinearGradient(s.x - 90, s.y - 23, s.x, s.y);
        grad.addColorStop(0, "rgba(217,188,114,0)");
        grad.addColorStop(1, "rgba(217,188,114,.85)");
        ctx.strokeStyle = grad; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(s.x - 90, s.y - 23); ctx.lineTo(s.x, s.y); ctx.stroke();
        s.x += s.vx * S; s.y += s.vy * S;
        if(s.x - 90 > W){ streak = null; nextStreakAt = t + 6000 + Math.random() * 9000; }
      }
      /* ④ 仙鹤掠影（主页彩蛋，40~85 秒一只；v50：轨迹池十种 + 约 1/6 双鹤） */
      if(!crane && t > nextCraneAt) crane = spawnCrane(t);
      if(crane){
        const u = (t - crane.t0) / crane.dur;
        if(u >= 1){ crane = null; nextCraneAt = t + 40000 + Math.random() * 45000; }
        else {
          crane.bobPh = (crane.bobPh || 0) + 0.016 * S;
          if(crane.mate) drawCraneAt(crane, t, u - crane.mateLag, true);   // 伴鹤先画（在后/在下）
          drawCraneAt(crane, t, u, false);
        }
      }
      /* ⑤ 水面涟漪（主页下方莲池） */
      if(t > nextRippleAt){
        ripples.push({ x: W * (0.1 + Math.random() * 0.8), y: H * (0.80 + Math.random() * 0.15), r: 2, a: 0.30 });
        nextRippleAt = t + 4200 + Math.random() * 5200;
      }
    }
    ripples = ripples.filter(r => r.a > 0.01);
    for(const r of ripples){
      r.r += 0.55 * S; r.a *= Math.pow(0.965, S);
      for(let k = 0; k < 2; k++){
        const rr = r.r - k * 7; if(rr <= 1) continue;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rr, rr * 0.30, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(240,246,238,${(r.a * (1 - k * 0.4)).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
    /* ⑥ 云梦细雨丝 */
    for(const d of drops){
      d.y += d.spd * S; d.x -= d.spd * 0.16 * S;
      if(d.y > H + 16){ Object.assign(d, spawnDrop(false)); }
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * 0.16, d.y + d.len);
      ctx.strokeStyle = `rgba(168,198,205,${d.a.toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    /* ② 灵光（v50 行为分化：流星/萤火/坠光/升光，运动走 moteStep；迸发粒子仍旧轨） */
    parts = parts.filter(p => p.burst ? (p.burst -= S) > 0 : true);
    for(const p of parts){
      if(p.burst){
        p.x += p.vx * S; p.y += p.vy * S; p.vy += 0.012 * S; const fr = Math.pow(0.985, S); p.vx *= fr; p.vy *= fr;
      } else {
        const alphaMul = moteStep(p, S, W, H);
        if(p._dead) Object.assign(p, spawn(false));
        p._alphaMul = alphaMul;
      }
      const tw = p.burst ? Math.min(1, p.burst / 30)
        : curMood() === "market" ? 0.35 + 0.65 * Math.abs(Math.sin(p.ph * 1.6))   // 灯火忽明忽暗更明显
        : 0.45 + 0.55 * Math.sin(p.ph * 2);                                       // 脉动
      const alpha = Math.max(0, p.a * tw * (p.burst ? 1 : (p._alphaMul != null ? p._alphaMul : 1)));
      if(p.burst){
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.c},${alpha.toFixed(3)})`;
        ctx.fill();
        continue;
      }
      /* v43：常驻灵光贴图绘制（fx_mote 柔光点），alpha 钳制 SPRITE_ALPHA_MAX；贴图未就绪回落圆点 */
      const mSize = SPRITE_SIZE.mote[0] + Math.min(1, Math.max(0, (p.r - 0.8) / 2.1)) * (SPRITE_SIZE.mote[1] - SPRITE_SIZE.mote[0]);
      const mAlpha = Math.min(SPRITE_ALPHA_MAX, alpha);
      if(p.kind === "streak"){   /* v50：流星短拖尾——两颗残影沿速度反方向递减（贴图缺失时自动 no-op） */
        drawSprite("mote", p.x - p.svx * 2.2, p.y - p.svy * 2.2, mSize * 0.8, 0, mAlpha * 0.35);
        drawSprite("mote", p.x - p.svx * 4.4, p.y - p.svy * 4.4, mSize * 0.6, 0, mAlpha * 0.18);
      }
      let drawn = false;
      if(curMood() === "nether"){                                                 // 孢子：大号低透作光晕 + 本体
        drawn = drawSprite("mote", p.x, p.y, mSize * 2.1, 0, mAlpha * 0.4);
        drawn = drawSprite("mote", p.x, p.y, mSize, 0, mAlpha) || drawn;
      } else {
        drawn = drawSprite("mote", p.x, p.y, mSize, 0, mAlpha);
      }
      if(!drawn){
        if(curMood() === "nether"){                                               // 孢子带柔光晕
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 2.6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${p.c},${(mAlpha * 0.16).toFixed(3)})`; ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.c},${mAlpha.toFixed(3)})`;
        ctx.fill();
      }
    }
    /* ① 花瓣（v50：恒速平移飘移 + 姿态慢摇摆，运动走 petalStep；拖尾沿行进方向自然成串） */
    for(const p of petals){
      const stp = petalStep(p, S, W, H);
      if(stp.dead){ Object.assign(p, spawnPetal(false)); p.trail = []; }
      const rot = stp.rot, fl = stp.fl;
      const tw = 0.6 + 0.4 * Math.sin(p.flipPh * 1.7);
      /* 拖尾：旧位置以递减透明度重绘（流光拉丝） */
      p.trail.push({ x: p.x, y: p.y, rot, fl });
      if(p.trail.length > 5) p.trail.shift();
      const pW = SPRITE_SIZE.petal[0] + Math.min(1, Math.max(0, (p.r - 3) / 3.4)) * (SPRITE_SIZE.petal[1] - SPRITE_SIZE.petal[0]);
      const pAlpha = Math.min(SPRITE_ALPHA_MAX, p.a * tw);
      let drawn = false;
      if(spriteOk("petal")){
        for(let k = 0; k < p.trail.length - 1; k++){
          const g = p.trail[k], ga = (k + 1) / p.trail.length * 0.13;
          drawSprite("petal", g.x, g.y, pW, g.rot, ga, false, 0.45 + 0.55 * g.fl);
        }
        drawn = drawSprite("petal", p.x, p.y, pW, rot, pAlpha, false, 0.45 + 0.55 * fl);
      }
      if(!drawn){
        for(let k = 0; k < p.trail.length - 1; k++){
          const g = p.trail[k], ga = (k + 1) / p.trail.length * 0.13;
          ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.rot);
          ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.58 * g.fl, 0, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${p.c},${ga.toFixed(3)})`; ctx.fill(); ctx.restore();
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.58 * fl, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.c},${pAlpha.toFixed(3)})`;
        ctx.fill();
        ctx.restore();
      }
    }
    /* v43 绿叶（仅 flora 林/谷氛围）：与花瓣同运动模型（petalStep）、无拖尾、摇摆更收更慢 */
    for(const p of leaves){
      const stp = petalStep(p, S, W, H);
      if(stp.dead){ Object.assign(p, spawnLeaf(false)); p.trail = []; }
      const rot = stp.rot, fl = stp.fl;
      const tw = 0.6 + 0.4 * Math.sin(p.flipPh * 1.7);
      const lW = SPRITE_SIZE.leaf[0] + Math.min(1, Math.max(0, (p.r - 3) / 3.4)) * (SPRITE_SIZE.leaf[1] - SPRITE_SIZE.leaf[0]);
      const lAlpha = Math.min(SPRITE_ALPHA_MAX, p.a * tw);
      if(!drawSprite("leaf", p.x, p.y, lW, rot, lAlpha, false, 0.45 + 0.55 * fl)){
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.5 * fl, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(110,152,92,${lAlpha.toFixed(3)})`;
        ctx.fill();
        ctx.restore();
      }
    }
    /* v43 雪花（仅雪境 snow 氛围）：恒速缓落 + 极慢姿态摇摆（snowStep） */
    for(const p of snows){
      const stp = snowStep(p, S, W, H);
      if(stp.dead) Object.assign(p, spawnSnow(false));
      const sW = SPRITE_SIZE.snow[0] + Math.min(1, Math.max(0, (p.r - 3) / 3)) * (SPRITE_SIZE.snow[1] - SPRITE_SIZE.snow[0]);
      const sAlpha = Math.min(SPRITE_ALPHA_MAX, p.a * (0.7 + 0.3 * Math.sin(p.swayPh * 1.3)));
      if(!drawSprite("snow", p.x, p.y, sW, stp.rot, sAlpha)){
        ctx.beginPath();
        ctx.arc(p.x, p.y, sW / 3.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(226,238,248,${sAlpha.toFixed(3)})`;
        ctx.fill();
      }
    }
    refill();
    raf = requestAnimationFrame(frame);
  }
  function start(){ if(running || !canvas) return; running = true; raf = requestAnimationFrame(frame); }
  function stop(){ running = false; cancelAnimationFrame(raf); if(ctx) ctx.clearRect(0, 0, W, H); }

  window.FX = {
    init(parent, isEnabled){
      canvas = document.createElement("canvas");
      canvas.id = "fx-canvas";
      canvas.setAttribute("aria-hidden", "true");
      parent.appendChild(canvas);
      ctx = canvas.getContext("2d");
      enabled = !!isEnabled;
      canvas.style.display = enabled ? "" : "none";
      resize();
      window.addEventListener("resize", resize);
      const now = performance.now();
      nextCraneAt = now + 25000 + Math.random() * 30000;   // 首只鹤稍早，让她能撞见
      nextRippleAt = now + 2500;
      nextRibbonAt = now + 6000;
      refill();
      if(enabled) start();
    },
    setScene(s){ scene = s; refill(); },
    /* ⑥ 按地点换氛围：gate 山门/默认 / flora 万花谷 / nether 幽冥秘境 / market 落霞坊市 / rain 云梦山 */
    setMood(m){
      if(!PALETTES[m] || m === mood) { if(m === mood) return; }
      mood = PALETTES[m] ? m : "gate";
      /* 换氛围即换血：现有粒子按新色板/新行为重生，避免旧色残留 */
      parts = parts.filter(p => p.burst);
      petals = []; leaves = []; snows = []; drops = []; ripples = []; ribbons = []; fogs = [];
      refill();
    },
    setEnabled(on){
      enabled = !!on;
      if(!canvas) return;
      canvas.style.display = enabled ? "" : "none";
      if(enabled){ refill(); start(); } else { parts = parts.filter(p => p.burst); petals = []; leaves = []; snows = []; drops = []; ripples = []; ribbons = []; fogs = []; crane = null; stop(); }
    },
    burstAt(cxRatio, cyRatio){ if(canvas) burst(W * (cxRatio || 0.5), H * (cyRatio || 0.42)); },
    resize,
    _debug(){ return { scene, mood, effMood: curMood(), densityScale, parts: parts.length, petals: petals.length, leaves: leaves.length, snows: snows.length, drops: drops.length, ripples: ripples.length, ribbons: ribbons.length, fogs: fogs.length, crane: !!crane, craneKind: crane ? crane.kind : null, craneMate: !!(crane && crane.mate),
      sprites: { petal: spriteOk("petal"), mote: spriteOk("mote"), leaf: spriteOk("leaf"), snow: spriteOk("snow"), crane: spriteOk("crane"),
        craneF: ["crane_f1", "crane_f2", "crane_f3", "crane_f4"].filter(k => spriteOk(k)).length } }; },
    _craneFrameAt(ms){ return craneFrameAt(ms); },
    /* v50 桩测出口：轨迹点位（含镜像）、权重表、灵光行为采样、花瓣/雪单步 */
    _cranePoint(key, u, w, h, prm, dir){ const pt = cranePoint(key, u, w, h, prm || { r1: .5, r2: .5, r3: .5 }); if(dir < 0) pt.x = w - pt.x; return pt; },
    _craneKinds(){ return CRANE_PATHS.map(p => ({ key: p.key, w: p.w, dur: p.dur, frameSlow: p.frameSlow })); },
    _pickCraneKind(rand){ return pickCranePath(rand).key; },
    _moteMix: MOTE_MIX,
    _pickMoteKind(moodKey, rand){ return pickMoteKind(moodKey, rand); },
    _moteStep: moteStep,
    _swayAngle: swayAngle,
    _petalStep: petalStep,
    _snowStep: snowStep
  };
})();
