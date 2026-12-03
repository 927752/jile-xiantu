/* ════════════════ 启动装配 ════════════════ */
"use strict";

document.addEventListener("DOMContentLoaded", async () => {
  /* v52：存档改由 IndexedDB 承载——先等存储层就绪（内部失败会静默回退 localStorage），
     再装配界面；此后 loadSaves() 读的是内存缓存，仍为同步调用 */
  await initStorage();
  initCreate();

  /* 主界面 */
  $("#btn-enter-story").addEventListener("click", enterStory);
  /* v25：「新游戏」「存档」主页钮已撤除——新游戏入口在系统面板内（ui25 的 #sys-new-game 绑定），存档管理本就在系统面板 */
  /* v27：主页左下两枚小方玉牌（圆圆 15:09 定案）——「新」走与系统面板 #sys-new-game 相同的确认流；
     「存」开系统抽屉并把存档管理区滚到眼前（系统面板「新的开始」区保留，两处入口并存） */
  $("#btn-quick-new").addEventListener("click", () => {
    if(state && !confirm("开始新游戏？当前进度已自动存档，可在系统面板的存档管理中找回。")) return;
    beginNewGame();
  });
  $("#btn-quick-save").addEventListener("click", () => {
    openPanel("system");
    requestAnimationFrame(() => { const el = $("#sys-saves"); if(el) el.scrollIntoView({ block:"start" }); });
  });
  $$(".rail-btn").forEach(b => b.addEventListener("click", () => openPanel(b.dataset.panel)));
  $("#quest-tracker").addEventListener("click", () => openPanel("quest"));

  /* 抽屉与模态 */
  $("#drawer-close").addEventListener("click", closePanel);
  $("#drawer-mask").addEventListener("click", closePanel);
  $("#modal-mask").addEventListener("click", closeModal);

  /* 剧情页 */
  $("#story-back").addEventListener("click", () => { renderHome(); showView("#view-home"); });
  $("#btn-undo").addEventListener("click", undoTurn);
  const send = () => { const v = $("#story-input").value; $("#story-input").value = ""; doTurn(v); };
  $("#btn-send").addEventListener("click", send);
  $("#story-input").addEventListener("keydown", e => { if(e.key === "Enter") send(); });
  $$(".dir-btn").forEach(b => b.addEventListener("click", () => {
    const d = b.dataset.dir;
    if(d === "time"){
      if(!state || sending) return;
      const notes = advanceTime(state, 1);
      ensureQuests(state);
      state.story.push({ role:"note", text:`时光流转，一日过去了。${notes.join("")}`});
      state.choices = [];
      saveToSlot("auto", state, "自动存档");
      renderStory(); renderHome();
    }
    if(d === "rest") doTurn("我寻了一处僻静之地，休整调息，恢复精神。");
    if(d === "quests") openPanel("quest");
  }));

  /* 环境粒子层 + 系统000 小光球 */
  if(window.FX) FX.init($("#app"), settings.fx);
  document.body.classList.toggle("fx-off", !settings.fx);
  initOrb();

  /* 启动：有自动存档则恢复到主界面（不播过场）；否则按新游戏走（过场 → 建角） */
  const auto = loadSaves()["auto"];
  if(auto && auto.state && auto.state.card){
    state = ensureState(auto.state);
    renderHome(); showView("#view-home");
  }else{
    beginNewGame();
  }
});
