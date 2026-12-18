// 追垃圾車大作戰 — 遊戲主程式
// 流程：載入 → 主畫面（垃圾車）→ 開場動畫（垃圾車開走、浣熊追上來）→ 遊戲中
//       → 追到垃圾車：「成功倒垃圾」→ 下一站 …… → 距離太遠：結算畫面
(function () {
  const C = window.CONFIG;
  const W = C.WIDTH, H = C.HEIGHT, GROUND = C.GROUND_Y;
  const CHARACTER = "raccoon";
  const SPR = window.SPRITES[CHARACTER];
  const FONT = '"Huninn", "Microsoft JhengHei", "PingFang TC", sans-serif';

  const $ = (id) => document.getElementById(id);
  const show = (id) => $(id).classList.remove("hidden");
  const hide = (id) => $(id).classList.add("hidden");

  const canvas = $("game");
  const ctx = canvas.getContext("2d");
  // 畫布用幾倍解析度繪製：螢幕越大、越清晰（devicePixelRatio 越高），就用越高倍率，放大才不會糊
  const screenPx = window.screen
    ? Math.max(window.screen.width, window.screen.height) * (window.devicePixelRatio || 1)
    : W * C.RENDER_SCALE_MIN;
  const RES = Math.min(C.RENDER_SCALE_MAX, Math.max(C.RENDER_SCALE_MIN, Math.ceil(screenPx / W)));
  canvas.width = W * RES;
  canvas.height = H * RES;
  ctx.scale(RES, RES);

  // ───────────── 載入圖片與字型 ─────────────
  // 角色圖用動作名稱（run-1⋯⋯）當名字；場景圖（垃圾車、障礙物、背景）用 "art:" 開頭，例如 "art:cart"
  const images = {};
  let loaded = 0, loadError = null, fontReady = !document.fonts;
  const sources = {};
  Object.keys(SPR).forEach((k) => { sources[k] = SPR[k].src; });
  Object.keys(window.ART).forEach((k) => { sources["art:" + k] = window.ART[k].src; });
  const names = Object.keys(sources);
  names.forEach((k) => {
    const img = new Image();
    img.onload = () => { loaded++; };
    img.onerror = () => { loadError = sources[k]; };
    img.src = sources[k];
    images[k] = img;
  });
  // 場景圖：回傳 { img, w, h }（w、h 是遊戲裡要畫的大小），還沒載入好就回傳 null
  function art(name, scale) {
    const a = window.ART[name], img = images["art:" + name];
    if (!a || !img || !img.naturalWidth) return null;
    const h = a.h * (scale || 1);
    return { img, h, w: h * img.naturalWidth / img.naturalHeight, def: a };
  }
  if (document.fonts) {
    document.fonts.load(`20px "Huninn"`).finally(() => { fontReady = true; });
    setTimeout(() => { fontReady = true; }, 2500); // 字型載入失敗也不要卡住
  }

  // ───────────── 狀態 ─────────────
  // loading | title | intro | play | pause | catch | over
  let state = "loading";
  let g = null;
  let titleT = 0;
  let showHitbox = false;
  let best = Number(localStorage.getItem("trashRunBest") || 0);
  const input = { jump: false, down: false };

  function setState(s) {
    state = s;
    const inGame = s === "intro" || s === "play" || s === "pause" || s === "catch";
    $("scrTitle").classList.toggle("hidden", s !== "title");
    if (s !== "title") hide("scrHelp");
    $("toolbar").classList.toggle("hidden", !(s === "play" || s === "pause" || s === "catch"));
    $("controls").classList.toggle("hidden", !(s === "play" || s === "intro"));
    $("scrPause").classList.toggle("hidden", s !== "pause");
    $("tPause").classList.toggle("active", s === "pause");      // 暫停中：暫停按鈕亮起來
    $("scrCatch").classList.toggle("hidden", s !== "catch");
    $("scrOver").classList.toggle("hidden", s !== "over");
    if (s === "title") $("bestTitle").textContent = best > 0 ? `最高分 ${best}` : "";
    if (!inGame) input.down = false;
  }

  // ───────────── 輸入 ─────────────
  function pressJump() {
    if (state === "title") { if ($("scrHelp").classList.contains("hidden")) startGame(); else hide("scrHelp"); return; }
    if (state === "over") { startGame(); return; }
    input.jump = true;
  }
  function togglePause() {
    if (state === "play") setState("pause");
    else if (state === "pause") setState("play");
  }
  function toggleMute() {
    const m = window.GameAudio.toggleMute();
    $("tMute").classList.toggle("muted", m);
    $("tMute").classList.toggle("active", m);                  // 靜音中：靜音按鈕亮起來
  }
  function toggleHitbox() {
    showHitbox = !showHitbox;
    $("tHitbox").classList.toggle("active", showHitbox);
  }
  function goHome() {
    window.GameAudio.stopMusic();
    g = null;
    setState("title");
  }

  window.addEventListener("keydown", (e) => {
    if (["Space", "ArrowUp", "ArrowDown", "KeyW", "KeyS"].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Enter") pressJump();
    if (e.code === "ArrowDown" || e.code === "KeyS") input.down = true;
    if (e.code === "KeyH") toggleHitbox();
    if (e.code === "KeyM") toggleMute();
    if (e.code === "KeyP" || e.code === "Escape") {
      if (state === "title") hide("scrHelp"); else togglePause();
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowDown" || e.code === "KeyS") input.down = false;
  });

  const tap = (id, fn) => $(id).addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
  tap("btnStart", startGame);
  // 手機按「開始遊戲」時順便進入全螢幕、鎖定橫向（Android 可以；iPhone 的 Safari 不允許網頁全螢幕，
  // 要用「加入主畫面」再從圖示打開）。要用 pointerup：手指「放開」才算瀏覽器認可的點擊
  $("btnStart").addEventListener("pointerup", () => {
    const el = document.documentElement;
    if (!matchMedia("(pointer: coarse)").matches || document.fullscreenElement || !el.requestFullscreen) return;
    el.requestFullscreen({ navigationUI: "hide" })
      .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape"))
      .catch(() => {});   // 不支援或被拒絕就算了，照常玩
  });
  tap("btnHelp", () => show("scrHelp"));
  tap("btnHelpClose", () => hide("scrHelp"));
  tap("tPause", togglePause);
  tap("tMute", toggleMute);
  tap("tHitbox", toggleHitbox);
  tap("tRestart", startGame);
  tap("tHome", goHome);
  tap("btnResume", togglePause);
  tap("btnPauseRestart", startGame);
  tap("btnPauseHome", goHome);
  tap("btnRetry", startGame);
  tap("btnOverHome", goHome);
  tap("btnJump", pressJump);
  $("btnSlide").addEventListener("pointerdown", (e) => { e.preventDefault(); input.down = true; });
  ["pointerup", "pointerleave", "pointercancel"].forEach((ev) =>
    $("btnSlide").addEventListener(ev, () => { input.down = false; }));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "play") setState("pause");
  });

  // ───────────── 一局的資料 ─────────────
  function newPlayer() {
    return { y: 0, vy: 0, mode: "run", slideT: 0, fallT: 0, recoverT: 0, invT: 0, anim: 0, jumpBuffer: 0 };
  }

  function startGame() {
    g = {
      round: 0,
      cam: 0,
      distance: C.TRUCK_START_DISTANCE,
      truckRatio: C.TRUCK_SPEED_RATIO,
      objects: [],
      nextChunkX: 0,
      lastChunkId: null,
      player: newPlayer(),
      bobaT: 0,
      score: 0, meters: 0, bottles: 0, catches: 0, hits: 0,
      catchT: 0, shake: 0, introT: 0,
      popups: [],
    };
    g.nextChunkX = C.PLAYER_X + 2 * W; // 開場動畫結束前不會有障礙
    setState("intro");
    window.GameAudio.start();
  }

  function baseSpeed() {
    return Math.min(C.SPEED_MAX, C.SPEED_START + g.round * C.SPEED_PER_ROUND);
  }

  function playerSpeed() {
    const p = g.player;
    let f = 1;
    if (p.mode === "fall") f = 0;
    else if (p.recoverT > 0) f = 1 - 0.65 * (p.recoverT / C.RECOVER_TIME);
    if (g.bobaT > 0) f *= C.BOBA_BOOST;
    return baseSpeed() * f;
  }

  const byRound = (arr) => arr[Math.min(g.round, arr.length - 1)];

  // 手寫的片段卡 ＋ AI 產生的片段卡（chunks_ai.js，從 Colab 匯出）
  const ALL_CHUNKS = window.CHUNKS.concat(window.CHUNKS_AI || []);

  // ───────────── 產生障礙（依難度抽片段卡）─────────────
  function pickChunk() {
    const w = byRound(C.DIFFICULTY_BY_ROUND);
    let pool = ALL_CHUNKS.filter((c) => w[c.difficulty] > 0 && c.id !== g.lastChunkId);
    if (!pool.length) pool = ALL_CHUNKS;
    const total = pool.reduce((s, c) => s + (w[c.difficulty] || 1), 0);
    let r = Math.random() * total;
    for (const c of pool) { r -= w[c.difficulty] || 1; if (r <= 0) return c; }
    return pool[pool.length - 1];
  }

  function spawnChunks() {
    const v = baseSpeed();
    while (g.nextChunkX < g.cam + W + 300) {
      const chunk = pickChunk();
      g.lastChunkId = chunk.id;
      for (const it of chunk.items) {
        const def = window.OBJECTS[it.type];
        if (!def) { console.warn("未知的物件類型：", it.type); continue; }
        g.objects.push({ type: it.type, def, chunk: chunk.id, x: g.nextChunkX + it.t * v, y: it.y || 0, hit: false, taken: false });
      }
      g.nextChunkX += (chunk.dur + byRound(C.CHUNK_GAP_BY_ROUND)) * v;
    }
  }

  function objectBox(o) {
    const d = o.def, x = o.x - g.cam;
    if (d.kind === "ground") return { x, y: GROUND - d.h, w: d.w, h: d.h };
    if (d.kind === "air") return { x, y: GROUND - d.bottom - d.h, w: d.w, h: d.h };
    return { x, y: GROUND - o.y - d.h, w: d.w, h: d.h };
  }

  function playerBox() {
    const p = g.player;
    const hb = p.mode === "slide" ? window.HITBOX.slide : window.HITBOX.stand;
    return { x: C.PLAYER_X + hb.x, y: GROUND - p.y + hb.y, w: hb.w, h: hb.h };
  }

  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  // ───────────── 更新 ─────────────
  function updatePlayer(dt) {
    const p = g.player;
    p.anim += dt;
    p.invT = Math.max(0, p.invT - dt);
    p.recoverT = Math.max(0, p.recoverT - dt);

    if (p.mode === "fall") {
      p.fallT -= dt;
      if (p.fallT <= 0) getUp();
      input.jump = false;
      return;
    }

    // 跳躍緩衝：落地前一點點按下跳，會在落地瞬間自動起跳
    if (input.jump) p.jumpBuffer = C.JUMP_BUFFER;
    input.jump = false;
    p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    const onGround = p.y <= 0;
    if (p.jumpBuffer > 0 && onGround) {
      p.vy = C.JUMP_VELOCITY; p.mode = "jump"; p.slideT = 0; p.jumpBuffer = 0;
      window.GameAudio.sfx("jump");
    }

    if (p.mode === "jump") {
      p.vy -= C.GRAVITY * (input.down ? C.FAST_FALL : 1) * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) { p.y = 0; p.vy = 0; p.mode = "run"; }
    }

    if (p.mode === "run" || p.mode === "slide") {
      if (input.down && p.mode !== "slide") { p.mode = "slide"; p.slideT = C.SLIDE_MIN_TIME; window.GameAudio.sfx("slide"); }
      if (p.mode === "slide") {
        p.slideT -= dt;
        if (!input.down && p.slideT <= 0) p.mode = "run";
      }
    }
  }

  // 爬起來：清掉眼前很快會遇到的障礙，給玩家反應時間
  function getUp() {
    const p = g.player;
    p.mode = "run"; p.recoverT = C.RECOVER_TIME; p.invT = C.INVINCIBLE_TIME;
    const reach = C.PLAYER_X + baseSpeed() * C.CLEAR_AFTER_FALL;
    for (const o of g.objects) {
      const sx = o.x - g.cam;
      if (o.def.kind !== "pickup" && !o.hit && sx + o.def.w > C.PLAYER_X - 20 && sx < reach) {
        o.hit = true; o.vanish = 0;
      }
    }
  }

  function update(dt) {
    titleT += dt;
    updatePopups(dt);
    if (state === "intro") return updateIntro(dt);
    if (state === "catch") {
      g.catchT -= dt;
      if (g.catchT <= 0) nextRound();
      return;
    }
    if (state !== "play") return;

    updatePlayer(dt);
    g.bobaT = Math.max(0, g.bobaT - dt);
    g.shake = Math.max(0, g.shake - dt);

    const v = playerSpeed();
    g.cam += v * dt;
    g.meters += v * dt / C.PX_PER_METER;

    const truckSpeed = baseSpeed() * g.truckRatio;
    g.distance += (truckSpeed - v) * dt / C.PX_PER_METER;
    window.GameAudio.setTruckCloseness(1 - g.distance / C.TRUCK_LOSE_DISTANCE);

    spawnChunks();

    const pb = playerBox();
    for (const o of g.objects) {
      if (o.hit || o.taken) continue;
      const ob = objectBox(o);
      if (ob.x > W || ob.x + ob.w < 0 || !overlap(pb, ob)) continue;
      if (o.def.kind === "pickup") {
        o.taken = true;
        if (o.type === "bottle") { g.bottles++; g.score += C.BOTTLE_SCORE; popup(`+${C.BOTTLE_SCORE}`, ob, "#7fd3f0"); window.GameAudio.sfx("bottle"); }
        if (o.type === "boba") { g.bobaT = C.BOBA_TIME; popup("無敵衝刺！", ob, "#ffd28a"); window.GameAudio.sfx("boba"); }
      } else if (g.bobaT > 0) {
        // 珍奶衝刺中無敵：障礙直接撞飛（衝刺會讓障礙間隔變短，不無敵的話可能根本過不去）
        o.hit = true; o.knocked = 0;
        popup("撞飛！", ob, "#ffd28a");
        window.GameAudio.sfx("bottle");
      } else if (g.player.mode !== "fall" && g.player.invT <= 0) {
        o.hit = true;
        g.hits++;
        const p = g.player;
        p.mode = "fall"; p.fallT = C.FALL_TIME; p.y = 0; p.vy = 0;
        g.shake = 0.25;
        popup("哎唷！", ob, "#ff8a8a");
        window.GameAudio.sfx("hit");
      }
    }
    g.objects = g.objects.filter((o) => o.x - g.cam > -300);

    if (g.distance <= 0) catchTruck();
    else if (g.distance >= C.TRUCK_LOSE_DISTANCE) gameOver();
  }

  // 開場：垃圾車從畫面中間加速開走，浣熊從左邊跑進來
  const INTRO_TIME = 2.2;
  function updateIntro(dt) {
    g.introT += dt;
    g.player.anim += dt;
    const k = Math.min(1, g.introT / INTRO_TIME);
    g.cam += baseSpeed() * k * dt;
    window.GameAudio.setTruckCloseness(1 - k * 0.3);
    if (g.introT >= INTRO_TIME) {
      g.nextChunkX = g.cam + C.PLAYER_X + baseSpeed() * C.FIRST_OBSTACLE_TIME;
      setState("play");
    }
  }

  function catchTruck() {
    g.distance = 0;
    g.catches++;
    g.score += C.CATCH_SCORE;
    g.player = newPlayer();
    g.catchT = 2.2;
    setState("catch");
    window.GameAudio.sfx("catch");
  }

  function nextRound() {
    g.round++;
    g.distance = C.TRUCK_START_DISTANCE + 5 * g.round;
    g.truckRatio = Math.min(C.TRUCK_SPEED_RATIO_MAX, C.TRUCK_SPEED_RATIO + C.TRUCK_RATIO_PER_ROUND * g.round);
    g.objects = g.objects.filter((o) => o.x - g.cam > W + 100);
    g.nextChunkX = Math.max(g.nextChunkX, g.cam + W + 150);
    setState("play");
  }

  function gameOver() {
    g.score += Math.floor(g.meters);
    g.newBest = g.score > best;
    if (g.newBest) { best = g.score; localStorage.setItem("trashRunBest", best); }
    $("sCatch").textContent = `${g.catches} 次`;
    $("sBottle").textContent = `${g.bottles} 個`;
    $("sHit").textContent = `${g.hits} 次`;
    $("sMeter").textContent = `${Math.floor(g.meters)} m`;
    $("sScore").textContent = g.score;
    $("sBest").textContent = g.newBest ? "新紀錄！" : `最高分 ${best}`;
    window.GameAudio.stopMusic();
    window.GameAudio.sfx("lose");
    setState("over");
  }

  function popup(text, box, color) {
    if (!g) return;
    g.popups.push({ text, color, x: box.x + box.w / 2, y: box.y - 10, t: 0.9 });
  }
  function updatePopups(dt) {
    if (!g) return;
    g.popups.forEach((p) => { p.t -= dt; p.y -= 40 * dt; });
    g.popups = g.popups.filter((p) => p.t > 0);
  }

  // ───────────── 繪圖：背景 ─────────────
  function seeded(n) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }

  function drawBackground(cam) {
    // 夜空、月亮、星星（程式畫）
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, "#141a3c");
    sky.addColorStop(1, "#2a3468");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff4c9";
    for (let i = 0; i < 24; i++) {
      const sx = (seeded(i) * W * 1.3 - cam * 0.05) % (W * 1.3);
      ctx.globalAlpha = 0.35 + 0.4 * seeded(i + 99);
      ctx.fillRect(sx < 0 ? sx + W * 1.3 : sx, seeded(i + 7) * 150, 2, 2);
    }
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(880, 70, 26, 0, Math.PI * 2); ctx.fill();

    // 遠景大樓、近景騎樓（Gemini 生成的圖，左右重複排；越遠的捲得越慢 → 有景深）
    const SIDEWALK_TOP = GROUND - C.SIDEWALK_H;
    for (const name of ["bg_far", "bg_near"]) {
      const b = art(name);
      if (!b) continue;
      const off = (cam * b.def.speed) % b.w;
      const bottom = SIDEWALK_TOP - (b.def.lift || 0);
      for (let x = -off; x < W; x += b.w) {
        ctx.drawImage(b.img, Math.floor(x), bottom - b.h, Math.ceil(b.w) + 1, b.h);
      }
      if (b.def.haze) {
        // 遠方的東西會被空氣「霧化」：蓋一層夜空色，越下面越濃，和近景接起來比較自然
        const fog = ctx.createLinearGradient(0, bottom - b.h, 0, bottom);
        fog.addColorStop(0, `rgba(36,46,96,${b.def.haze * 0.6})`);
        fog.addColorStop(1, `rgba(36,46,96,${Math.min(1, b.def.haze * 1.6)})`);
        ctx.fillStyle = fog; ctx.fillRect(0, bottom - b.h, W, b.h);
      }
      if (b.def.shade) {
        const sh = ctx.createLinearGradient(0, bottom - b.h, 0, bottom - b.h + b.def.shade);
        sh.addColorStop(0, "rgba(20,26,60,0.7)"); sh.addColorStop(1, "rgba(20,26,60,0)");
        ctx.fillStyle = sh; ctx.fillRect(0, bottom - b.h, W, b.def.shade);
      }
    }

    // 人行道和馬路（程式畫，跟著玩家一起捲動）
    ctx.fillStyle = "#6f6b66"; ctx.fillRect(0, SIDEWALK_TOP, W, C.SIDEWALK_H);
    ctx.fillStyle = "#5d5955";
    const t = cam % 60;
    for (let x = -t; x < W; x += 60) ctx.fillRect(x, SIDEWALK_TOP, 2, C.SIDEWALK_H);   // 地磚的縫
    ctx.fillStyle = "#8b8781"; ctx.fillRect(0, GROUND - 6, W, 6);                          // 路緣石
    ctx.fillStyle = "#43465a"; ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = "#d9d9d9";
    const d = cam % 90;
    for (let x = -d; x < W; x += 90) ctx.fillRect(x, GROUND + 38, 46, 6);
  }

  // ───────────── 繪圖：障礙物與道具（也用在「遊戲說明」的圖鑑）─────────────
  // 有圖就畫圖（Gemini 生成的），圖還沒載入好就用下面的簡單圖形代替
  function drawShape(c, type, b, time) {
    const a = art(type);
    if (a) {
      const x = b.x + b.w / 2 - a.w * (a.def.cx || 0.5);
      const y = a.def.center ? b.y + b.h / 2 - a.h / 2 : b.y + b.h - a.h + (a.def.dy || 0);
      if (a.def.rod) {   // 吊桿：從畫面最上面垂下來
        c.fillStyle = "#8d93a8";
        c.fillRect(x + a.w * a.def.rod - 2, Math.min(y, b.y) - 600, 4, 600 + Math.max(0, y - Math.min(y, b.y)) + a.h * 0.16);
      }
      c.drawImage(a.img, x, y, a.w, a.h);
      if (a.def.glass) drawBarberStripes(c, a, x, y, time);
      if (a.def.text) {   // 招牌上直寫「檳榔」
        const T = a.def.text, fs = a.h * T.size;
        const cx = x + a.w * T.x, cy = y + a.h * T.y;
        c.fillStyle = "#fff6fb"; c.font = `${fs}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
        c.shadowColor = "#ff4fa8"; c.shadowBlur = fs * 0.4;
        c.fillText("檳", cx, cy - fs * 0.55);   // 兩個字以看板中心上下對稱
        c.fillText("榔", cx, cy + fs * 0.55);
        c.shadowBlur = 0; c.textBaseline = "alphabetic";
      }
      return;
    }
    const d = window.OBJECTS[type];
    c.fillStyle = d.color;
    c.strokeStyle = "#2b1d14"; c.lineWidth = 3;
    const r = (x, y, w, h, rad) => { c.beginPath(); c.roundRect(x, y, w, h, rad); c.fill(); c.stroke(); };
    if (type === "scooter") {
      r(b.x + 10, b.y + 8, b.w - 20, b.h - 26, 12);
      c.fillStyle = "#222"; c.beginPath();
      c.arc(b.x + 18, b.y + b.h - 12, 12, 0, 7); c.arc(b.x + b.w - 18, b.y + b.h - 12, 12, 0, 7); c.fill();
    } else if (type === "cone") {
      c.beginPath(); c.moveTo(b.x + b.w / 2, b.y); c.lineTo(b.x + b.w, b.y + b.h); c.lineTo(b.x, b.y + b.h); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#fff"; c.fillRect(b.x + 9, b.y + b.h * 0.5, b.w - 18, 6);
    } else if (type === "cart") {
      r(b.x, b.y + 14, b.w, b.h - 26, 6);
      c.fillStyle = "#e9e0c8"; r(b.x - 4, b.y, b.w + 8, 16, 4);
      c.fillStyle = "#222"; c.beginPath(); c.arc(b.x + 14, b.y + b.h - 8, 8, 0, 7); c.arc(b.x + b.w - 14, b.y + b.h - 8, 8, 0, 7); c.fill();
    } else if (type === "pole") {
      const flap = Math.sin(time / 70) * 8;
      c.beginPath(); c.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2.4, 0, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(b.x + 18, b.y + 14); c.lineTo(b.x + 34, b.y - 6 + flap); c.lineTo(b.x + 40, b.y + 14); c.fill(); c.stroke();
      c.fillStyle = "#222"; c.beginPath(); c.arc(b.x + 8, b.y + b.h / 2 - 3, 3, 0, 7); c.fill();
    } else if (type === "sign") {
      c.fillStyle = "#555"; c.fillRect(b.x + b.w / 2 - 3, Math.min(0, b.y - 40), 6, b.y - Math.min(0, b.y - 40));
      c.fillStyle = d.color; r(b.x, b.y, b.w, b.h, 8);
      c.fillStyle = "#fff"; c.font = `24px ${FONT}`; c.textAlign = "center";
      c.fillText("檳榔", b.x + b.w / 2, b.y + b.h / 2 + 9);
    } else if (type === "bottle") {
      r(b.x + 3, b.y + 8, b.w - 6, b.h - 8, 6);
      c.fillStyle = "#3a7bd5"; c.fillRect(b.x + 7, b.y, b.w - 14, 9);
    } else if (type === "boba") {
      r(b.x, b.y + 6, b.w, b.h - 6, 5);
      c.fillStyle = "#3b2414";
      for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(b.x + 6 + i * 5, b.y + b.h - 7 - (i % 2) * 5, 3, 0, 7); c.fill(); }
      c.strokeStyle = "#e05a47"; c.beginPath(); c.moveTo(b.x + b.w / 2, b.y + 8); c.lineTo(b.x + b.w / 2 + 6, b.y - 8); c.stroke();
    }
  }

  // 理髮廳旋轉燈的條紋：在玻璃管範圍裡畫紅白藍斜條紋，隨時間往上移，看起來就像在旋轉
  function drawBarberStripes(c, a, x, y, time) {
    const G = a.def.glass;
    const gx = x + a.w * G.x0, gy = y + a.h * G.y0, gw = a.w * (G.x1 - G.x0), gh = a.h * (G.y1 - G.y0);
    const band = gh * 0.11, colors = ["#e2483a", "#f7f0e4", "#3c5fc4", "#f7f0e4"];
    const shift = ((time / 1000) * band * 2.2) % (band * 4);
    c.save();
    c.beginPath(); c.roundRect(gx, gy, gw, gh, gw * 0.2); c.clip();
    for (let i = -6; i < gh / band + 6; i++) {
      c.fillStyle = colors[((i % 4) + 4) % 4];
      const yy = gy + i * band - shift + band * 4;
      c.beginPath();   // 斜的平行四邊形：右邊比左邊高 0.8 個玻璃寬
      c.moveTo(gx, yy); c.lineTo(gx + gw, yy - gw * 0.8);
      c.lineTo(gx + gw, yy - gw * 0.8 + band); c.lineTo(gx, yy + band); c.closePath(); c.fill();
    }
    c.globalAlpha = 0.35;   // 把原圖的玻璃反光、陰影疊回去，看起來才像在玻璃管裡
    c.drawImage(a.img, x, y, a.w, a.h);
    c.restore();
  }

  function drawObject(o) {
    const b = objectBox(o);
    if (b.x > W + 50 || b.x + b.w < -50 || o.taken) return;
    ctx.save();
    if (o.knocked !== undefined) {
      o.knocked += 1 / 60;
      const k = o.knocked;
      ctx.translate(b.x + b.w / 2 + k * 500, b.y + b.h / 2 - k * 600 + k * k * 900);
      ctx.rotate(k * 12);
      ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
    } else if (o.vanish !== undefined) {
      // 爬起來時被清掉的障礙：往上淡出
      o.vanish += 1 / 60;
      if (o.vanish > 0.35) { ctx.restore(); return; }
      ctx.globalAlpha = 1 - o.vanish / 0.35;
      ctx.translate(0, -o.vanish * 120);
    } else if (o.hit) ctx.globalAlpha = 0.45;
    drawShape(ctx, o.type, b, performance.now());
    ctx.restore();
    if (showHitbox) { ctx.strokeStyle = "#ff0"; ctx.lineWidth = 1; ctx.strokeRect(b.x, b.y, b.w, b.h); }
  }

  // ───────────── 繪圖：垃圾車 ─────────────
  // (x, y) = 車子左下角（輪子著地處），s = 縮放
  function drawTruckShape(x, y, s, time) {
    ctx.save();
    ctx.translate(x, y + Math.sin(time / 120) * 2 * s);
    ctx.scale(s, s);
    const t0 = art("truck");
    if (t0) {
      // Gemini 生成的垃圾車圖：左下角對齊 (0, 0)
      ctx.drawImage(t0.img, 0, -t0.h, t0.w, t0.h);
      // 輪子轉動：把輪框那一圈的圖「剪下來」轉一個角度再畫回去（輪框是圓的，所以看起來像在轉）
      const R = t0.h * t0.def.rim, ang = (time / 1000) * t0.def.spin;
      const sw = t0.img.naturalWidth / t0.w, sh = t0.img.naturalHeight / t0.h;   // 遊戲大小 → 原圖像素
      for (const wh of t0.def.wheels) {
        const cx = t0.w * wh.x, cy = -t0.h + t0.h * wh.y;
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
        ctx.translate(cx, cy); ctx.rotate(ang);
        ctx.drawImage(t0.img, (cx - R) * sw, (cy + t0.h - R) * sh, 2 * R * sw, 2 * R * sh, -R, -R, 2 * R, 2 * R);
        ctx.restore();
      }
      const T = t0.def.text;
      ctx.fillStyle = "#2f7d3e"; ctx.font = `${t0.h * T.size}px ${FONT}`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";      // 用「中心點」對齊，字才會剛好在車廂中間
      ctx.fillText("清潔隊", t0.w * T.x, -t0.h + t0.h * T.y);
      ctx.textBaseline = "alphabetic";
      const L = t0.def.light;
      if (Math.floor(time / 300) % 2) {   // 警示燈閃爍
        const glow = ctx.createRadialGradient(t0.w * L.x, -t0.h + t0.h * L.y, 2, t0.w * L.x, -t0.h + t0.h * L.y, 34);
        glow.addColorStop(0, "rgba(255,170,60,0.7)"); glow.addColorStop(1, "rgba(255,170,60,0)");
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(t0.w * L.x, -t0.h + t0.h * L.y, 34, 0, 7); ctx.fill();
      }
      drawNotes(t0.w * 0.62, -t0.h - 10, time);
      ctx.restore();
      return;
    }
    ctx.lineWidth = 3; ctx.strokeStyle = "#2b1d14";
    const r = (x, y, w, h, rad, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, rad); ctx.fill(); ctx.stroke(); };
    r(4, -108, 46, 74, 10, "#5d6275");              // 後方投入口
    r(14, -96, 28, 40, 6, "#2e3142");
    r(36, -128, 140, 96, 16, "#ffd23f");            // 車身
    ctx.fillStyle = "#3f9a55"; ctx.fillRect(38, -70, 136, 12);   // 綠色條紋
    ctx.fillStyle = "#fff"; ctx.font = `20px ${FONT}`; ctx.textAlign = "center";
    ctx.fillText("清潔隊", 106, -86);
    r(170, -104, 70, 72, 12, "#f4f6fb");             // 駕駛座
    r(196, -96, 36, 28, 6, "#9ad3f5");
    ctx.fillStyle = "#2b1d14"; ctx.fillRect(30, -36, 214, 8);     // 底盤
    // 車頂警示燈（會閃）
    const blink = Math.floor(time / 300) % 2;
    ctx.fillStyle = blink ? "#ff9a3c" : "#ffcf8a";
    ctx.beginPath(); ctx.roundRect(196, -116, 26, 12, 4); ctx.fill(); ctx.stroke();
    if (blink) { ctx.fillStyle = "rgba(255,154,60,0.25)"; ctx.beginPath(); ctx.arc(209, -110, 26, 0, 7); ctx.fill(); }
    // 喇叭
    ctx.fillStyle = "#c9ccd8"; ctx.beginPath(); ctx.moveTo(140, -128); ctx.lineTo(166, -142); ctx.lineTo(166, -118); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 輪子
    for (const wx of [64, 206]) {
      ctx.fillStyle = "#1d1d24"; ctx.beginPath(); ctx.arc(wx, -18, 19, 0, 7); ctx.fill();
      ctx.fillStyle = "#9aa0b2"; ctx.beginPath(); ctx.arc(wx, -18, 8, 0, 7); ctx.fill();
    }
    drawNotes(150, -150, time);
    ctx.restore();
  }

  // 主畫面的街景（Gemini 生成的招牌街）。alpha = 透明度，回傳 false 代表圖還沒載入
  function drawTitleScene(alpha) {
    const t = art("title");
    if (!t || alpha <= 0) return !!t;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(t.img, 0, 0, W, H);
    // 上方加一層暗色漸層，標題和按鈕才看得清楚
    const top = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    top.addColorStop(0, "rgba(12,16,44,0.78)"); top.addColorStop(1, "rgba(12,16,44,0)");
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, H * 0.62);
    ctx.restore();
    return true;
  }
  // 主畫面上垃圾車的位置：停在街景圖裡的馬路上（沒有街景圖時就用遊戲的地面）
  function titleTruckY() {
    return art("title") ? H * window.ART.title.road : GROUND + 6;
  }

  // 垃圾車上方飄出來的音符
  function drawNotes(x, y, time) {
    ctx.fillStyle = "#fff"; ctx.font = `26px ${FONT}`; ctx.textAlign = "center";
    const t = time / 500;
    for (let i = 0; i < 3; i++) {
      const k = (t + i / 3) % 1;
      ctx.globalAlpha = 1 - k;
      ctx.fillText(i % 2 ? "♫" : "♪", x + i * 18 + Math.sin(k * 6) * 6, y - k * 50);
    }
    ctx.globalAlpha = 1;
  }

  function drawTruckInGame() {
    const x = C.PLAYER_X + 100 + g.distance * 12;
    if (x > W + 10) {
      ctx.fillStyle = "#ffd23f"; ctx.font = `20px ${FONT}`; ctx.textAlign = "right";
      ctx.fillText(`垃圾車 ▶ ${Math.ceil(g.distance)} m`, W - 14, GROUND - C.TRUCK_HINT_Y);
      return;
    }
    drawTruckShape(x, GROUND + 6, C.TRUCK_SCALE, performance.now());
  }

  // ───────────── 繪圖：角色 ─────────────
  function drawSprite(key, x, footY, alpha) {
    const s = SPR[key], img = images[key];
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.drawImage(img, x - s.ax, footY - s.ay, s.w, s.h);
    ctx.restore();
  }

  function playerFrame() {
    const p = g.player;
    if (p.mode === "fall") return p.fallT > C.FALL_TIME - 0.28 ? "fall-1" : "fall-2";
    if (p.mode === "jump") return p.vy > 320 ? "jump-1" : p.vy > -320 ? "jump-2" : "jump-3";
    if (p.mode === "slide") return Math.floor(p.anim * 8) % 2 ? "slide-2" : "slide-1";
    const fps = 10 * Math.max(playerSpeed(), 200) / C.SPEED_START;
    return "run-" + (1 + (Math.floor(p.anim * fps) % 4));
  }

  function drawPlayer(x) {
    const p = g.player;
    const key = playerFrame();
    let lift = 0;
    if (key === "fall-1") lift = Math.sin((1 - (p.fallT - (C.FALL_TIME - 0.28)) / 0.28) * Math.PI) * 30;
    const blink = p.invT > 0 && Math.floor(p.invT * 10) % 2 === 0;
    drawSprite(key, x, GROUND - p.y - lift + 4, blink ? 0.35 : 1);
    if (g.bobaT > 0) {
      ctx.strokeStyle = "rgba(255,210,120,0.8)"; ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) { const yy = GROUND - p.y - 30 - i * 25; ctx.beginPath(); ctx.moveTo(x - 70 - i * 10, yy); ctx.lineTo(x - 40, yy); ctx.stroke(); }
    }
    if (showHitbox) { const b = playerBox(); ctx.strokeStyle = "#0f0"; ctx.lineWidth = 1; ctx.strokeRect(b.x, b.y, b.w, b.h); }
  }

  // ───────────── 繪圖：上方資訊 ─────────────
  function drawHUD() {
    const bx = 300, by = 20, bw = 360, bh = 20;
    const ratio = Math.max(0, Math.min(1, g.distance / C.TRUCK_LOSE_DISTANCE));
    ctx.fillStyle = "rgba(10,14,40,0.55)"; ctx.beginPath(); ctx.roundRect(bx - 12, by - 10, bw + 24, bh + 38, 12); ctx.fill();
    ctx.fillStyle = "#333a5c"; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 10); ctx.fill();
    ctx.fillStyle = ratio < 0.3 ? "#5fd068" : ratio < 0.7 ? "#ffd23f" : "#ff5d5d";
    ctx.beginPath(); ctx.roundRect(bx, by, Math.max(bh, bw * ratio), bh, 10); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 10); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = `16px ${FONT}`; ctx.textAlign = "center";
    ctx.fillText(`距離垃圾車 ${Math.max(0, Math.ceil(g.distance))} m`, bx + bw / 2, by + bh + 21);

    ctx.fillStyle = "rgba(10,14,40,0.55)"; ctx.beginPath(); ctx.roundRect(10, 10, 250, g.bobaT > 0 ? 88 : 64, 12); ctx.fill();
    ctx.textAlign = "left"; ctx.fillStyle = "#ffd23f"; ctx.font = `24px ${FONT}`;
    ctx.fillText(`分數 ${g.score + Math.floor(g.meters)}`, 22, 40);
    ctx.fillStyle = "#fff"; ctx.font = `15px ${FONT}`;
    ctx.fillText(`第 ${g.round + 1} 站・倒垃圾 ${g.catches} 次・回收 ${g.bottles} 個`, 22, 64);
    if (g.bobaT > 0) { ctx.fillStyle = "#ffd28a"; ctx.fillText(`珍奶無敵衝刺 ${g.bobaT.toFixed(1)} 秒`, 22, 88); }

    g.popups.forEach((p) => {
      ctx.globalAlpha = Math.min(1, p.t * 2);
      ctx.fillStyle = p.color || "#fff"; ctx.font = `20px ${FONT}`; ctx.textAlign = "center";
      ctx.strokeStyle = "#2b1d14"; ctx.lineWidth = 4; ctx.strokeText(p.text, p.x, p.y);
      ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    });
  }

  // ───────────── 畫面組合 ─────────────
  function draw() {
    const now = performance.now();
    if (state === "loading") {
      ctx.fillStyle = "#141a3c"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#fff"; ctx.font = `20px sans-serif`; ctx.textAlign = "center";
      ctx.fillText(loadError ? `圖片載入失敗：${loadError}` : `載入中⋯⋯ ${loaded}/${names.length}`, W / 2, H / 2);
      return;
    }
    if (state === "title") {
      if (!drawTitleScene(1)) drawBackground(titleT * 60);
      drawTruckShape(W / 2 - 180, titleTruckY(), 1.45, now);
      return;
    }

    ctx.save();
    if (g.shake > 0) ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6);
    drawBackground(g.cam);

    if (state === "intro") {
      const k = Math.min(1, g.introT / INTRO_TIME);
      const fade = Math.min(1, k / 0.4);                    // 前 40% 的時間：主畫面街景慢慢淡出，變成遊戲背景
      drawTitleScene(1 - fade);
      const truckX = W / 2 - 180 + 1100 * k * k;           // 垃圾車加速開走
      const truckS = 1.45 - (1.45 - C.TRUCK_SCALE) * Math.min(1, k * 1.5);   // 慢慢縮小成遊戲中的大小
      const truckY = titleTruckY() + (GROUND + 6 - titleTruckY()) * fade;   // 從街景的馬路移到遊戲的馬路
      drawTruckShape(truckX, truckY, truckS, now);
      const runIn = Math.min(1, g.introT / (INTRO_TIME * 0.7));
      const px = -80 + (C.PLAYER_X + 80) * (1 - (1 - runIn) * (1 - runIn));
      drawPlayer(px);
      ctx.restore();
      return;
    }

    drawTruckInGame();
    g.objects.forEach(drawObject);
    if (state !== "catch") drawPlayer(C.PLAYER_X);
    ctx.restore();
    if (state !== "over") drawHUD();
  }

  // ───────────── 遊戲說明裡的圖鑑：用同一套繪圖函式畫小圖示 ─────────────
  function buildHelpIcons() {
    document.querySelectorAll(".icons").forEach((box) => {
      box.dataset.types.split(",").forEach((type) => {
        const d = window.OBJECTS[type];
        const wrap = document.createElement("div");
        wrap.className = "icon";
        const cv = document.createElement("canvas");
        cv.width = 160; cv.height = 120;
        const c = cv.getContext("2d");
        const a = art(type);   // 有圖的話，用圖的大小來縮放，才不會超出格子
        const bw = a ? Math.max(d.w, a.w) : d.w, bh = a ? a.h : d.h + 10;
        const sc = Math.min(1.6, 110 / Math.max(bw, bh));
        c.translate(80, 60); c.scale(sc, sc);
        const top = a && !a.def.center ? a.h / 2 - d.h - (a.def.dy || 0) : -d.h / 2;
        drawShape(c, type, { x: -d.w / 2, y: top, w: d.w, h: d.h }, 0);
        const label = document.createElement("span");
        label.textContent = d.label;
        wrap.appendChild(cv); wrap.appendChild(label);
        if (d.tip) {   // 小提示（例如「比較高，要提早跳」）
          const tip = document.createElement("small");
          tip.textContent = d.tip;
          wrap.appendChild(tip);
        }
        box.appendChild(wrap);
      });
    });
  }

  // ───────────── 主迴圈 ─────────────
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    if (state === "loading" && loaded === names.length && fontReady) { buildHelpIcons(); setState("title"); }
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  setState("loading");
  requestAnimationFrame(frame);

  // 除錯用：在瀏覽器主控台輸入 game 可以看目前狀態
  window.game = { get state() { return state; }, get data() { return g; }, startGame, goHome };
})();
