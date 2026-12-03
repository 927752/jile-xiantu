/* ════════════════ 环境粒子层（轻量 canvas） ════════════════
签名动效：灵光微粒上浮 + 偶发流光（主界面）/ 极淡浮尘（剧情页）。
v11 新增：莲花粉花瓣缓落（主界面 7 / 其他 4 / 剧情页 0——剧情页只留灵光，不抢阅读）。
结算落账时在飘字处迸开一小簇——动效挂在状态变化上。
开关在系统面板（settings.fx）；默认遵循 prefers-reduced-motion。 */
"use strict";
(function(){
  let canvas = null, ctx = null, raf = 0, running = false;
  let parts = [], petals = [], streak = null, nextStreakAt = 0;
  let scene = "home", enabled = true, W = 0, H = 0;

  const DENSITY = { home: 46, story: 15, other: 24 };
  const COLORS = ["94,125,100", "176,141,62", "51,86,91", "217,188,114"]; // 竹青 / 古金 / 黛青 / 浅金
  /* 花瓣（v11）：莲花粉缓落，数量克制；剧情页只留灵光、不落花瓣 */
  const PETALS = { home: 7, story: 0, other: 4 };
  const PETAL_COLORS = ["232,185,172", "219,158,146"]; // 莲花粉 / 深一号粉

  function resize(){
    if(!canvas) return;
    const r = canvas.parentElement.getBoundingClientRect();
    W = canvas.width = Math.max(1, Math.floor(r.width));
    H = canvas.height = Math.max(1, Math.floor(r.height));
  }
  function spawn(init){
    const c = COLORS[Math.floor(Math.random() * COLORS.length)];
    return {
      x: Math.random() * W,
      y: init ? Math.random() * H : H + 6,
      r: 0.8 + Math.random() * 2.1,
      vy: 0.12 + Math.random() * 0.35,
      vx: (Math.random() - 0.5) * 0.16,
      ph: Math.random() * Math.PI * 2,
      ps: 0.004 + Math.random() * 0.01,
      a: 0.25 + Math.random() * 0.5,
      c
    };
  }
  function spawnPetal(init){
    return {
      x: Math.random() * W,
      y: init ? Math.random() * H : -12,
      r: 3 + Math.random() * 3.4,               // 瓣长（半轴）
      vy: 0.16 + Math.random() * 0.26,          // 缓落
      vx: (Math.random() - 0.5) * 0.12,
      ph: Math.random() * Math.PI * 2,
      ps: 0.006 + Math.random() * 0.012,        // 摆动/翻转相位
      rot: Math.random() * Math.PI * 2,
      rs: (Math.random() - 0.5) * 0.008,        // 自转（慢）
      a: 0.32 + Math.random() * 0.36,
      c: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)]
    };
  }
  function refill(){
    const target = enabled ? (DENSITY[scene] || 24) : 0;
    while(parts.length < target) parts.push(spawn(true));
    if(parts.length > target) parts.length = target;
    const pTarget = enabled ? (PETALS[scene] || 0) : 0;
    while(petals.length < pTarget) petals.push(spawnPetal(true));
    if(petals.length > pTarget) petals.length = pTarget;
  }
  function burst(x, y){
    if(!enabled || !canvas) return;
    for(let i = 0; i < 14; i++){
      const ang = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 1.9;
      parts.push({ x, y, r: 1 + Math.random() * 1.8, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.4,
        ph: 0, ps: 0, a: 0.9, c: COLORS[1 + Math.floor(Math.random() * 3)], burst: 46 });
    }
  }
  function frame(t){
    if(!running) return;
    ctx.clearRect(0, 0, W, H);
    /* 偶发流光（仅主界面）：一道斜划而过的金色细光 */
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
        s.x += s.vx; s.y += s.vy;
        if(s.x - 90 > W){ streak = null; nextStreakAt = t + 6000 + Math.random() * 9000; }
      }
    }
    parts = parts.filter(p => p.burst ? --p.burst > 0 : true);
    for(const p of parts){
      if(p.burst){
        p.x += p.vx; p.y += p.vy; p.vy += 0.012; p.vx *= 0.985; p.vy *= 0.985;
      } else {
        p.ph += p.ps * 16;
        p.y -= p.vy; p.x += p.vx + Math.sin(p.ph) * 0.14;
        if(p.y < -8 || p.x < -8 || p.x > W + 8) Object.assign(p, spawn(false));
      }
      const tw = p.burst ? Math.min(1, p.burst / 30) : 0.55 + 0.45 * Math.sin(p.ph * 2);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.c},${(p.a * tw).toFixed(3)})`;
      ctx.fill();
    }
    /* 花瓣：缓落 + 横摆 + 翻转（椭圆纵轴随相位收放，伪造翻面感） */
    for(const p of petals){
      p.ph += p.ps * 16;
      p.rot += p.rs * 16;
      p.y += p.vy;
      p.x += p.vx + Math.sin(p.ph) * 0.32;
      if(p.y > H + 14 || p.x < -14 || p.x > W + 14) Object.assign(p, spawnPetal(false));
      const fl = 0.35 + 0.65 * Math.abs(Math.sin(p.ph));   // 翻转收放
      const tw = 0.6 + 0.4 * Math.sin(p.ph * 1.7);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r, p.r * 0.58 * fl, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.c},${(p.a * tw).toFixed(3)})`;
      ctx.fill();
      ctx.restore();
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
      refill();
      if(enabled) start();
    },
    setScene(s){ scene = s; refill(); },
    setEnabled(on){
      enabled = !!on;
      if(!canvas) return;
      canvas.style.display = enabled ? "" : "none";
      if(enabled){ refill(); start(); } else { parts = parts.filter(p => p.burst); petals = []; stop(); }
    },
    burstAt(cxRatio, cyRatio){ if(canvas) burst(W * (cxRatio || 0.5), H * (cyRatio || 0.42)); },
    resize
  };
})();
