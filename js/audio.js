// 聲音：用瀏覽器內建的 Web Audio 即時合成，不需要任何音檔。
// 垃圾車音樂是貝多芬〈給愛麗絲〉和巴達潔芙斯卡〈少女的祈禱〉輪流播（兩首都已是公共領域），用程式一個音一個音播出來，
// 所以沒有錄音檔的授權問題。垃圾車越近，音樂越大聲。
window.GameAudio = (function () {
  let ctx = null;
  let master = null;   // 總音量
  let music = null;    // 音樂音量（隨距離改變）
  let muffle = null;   // 「遠的時候聲音比較悶」用的濾波器
  let muted = false;
  let timer = null;
  let nextTime = 0;
  let step = 0;

  // 音名 → 頻率（Hz）。s = 升半音（Ds5 = D#5），b = 降半音（Bb4）
  const N = { D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, Gs4: 415.3, Ab4: 415.3, A4: 440, Bb4: 466.16, B4: 493.88,
              C4: 261.63, C5: 523.25, D5: 587.33, Ds5: 622.25, Eb5: 622.25, E5: 659.25, F5: 698.46, G5: 783.99,
              Ab5: 830.61, Bb5: 932.33, C6: 1046.5, D6: 1174.66, Eb6: 1244.51, E6: 1318.51, F6: 1396.91, G6: 1567.98,
              R: 0 };

  // 〈給愛麗絲〉A 段完整版（原本只有開頭 8 小節，聽起來一直重複，所以加長）
  // 每個音寫成 [音, 長度（十六分音符的倍數）]，一小節 = 6 個十六分音符
  const ELISE_THEME = [   // 主旋律第 1～7 小節（會出現三次）
    ["E5",1],["Ds5",1],["E5",1],["B4",1],["D5",1],["C5",1],
    ["A4",2],["R",1],["C4",1],["E4",1],["A4",1],
    ["B4",2],["R",1],["E4",1],["Gs4",1],["B4",1],
    ["C5",2],["R",1],["E4",1],["E5",1],["Ds5",1],
    ["E5",1],["Ds5",1],["E5",1],["B4",1],["D5",1],["C5",1],
    ["A4",2],["R",1],["C4",1],["E4",1],["A4",1],
    ["B4",2],["R",1],["E4",1],["C5",1],["B4",1],
  ];
  const ELISE = [].concat(
    [["E5",1],["Ds5",1]],                               // 弱起拍
    ELISE_THEME,
    [["A4",2],["R",2],["E5",1],["Ds5",1]],             // 第一結尾：回到開頭再來一次
    ELISE_THEME,
    [["A4",2],["R",1],["B4",1],["C5",1],["D5",1]],     // 第二結尾：接到中段
    [["E5",3],["G4",1],["F5",1],["E5",1],               // 中段（往上爬的那一段）
     ["D5",3],["F4",1],["E5",1],["D5",1],
     ["C5",3],["E4",1],["D5",1],["C5",1],
     ["B4",2],["R",1],["E4",1],["E5",1],["R",1],
     ["R",1],["E5",1],["E6",1],["R",2],["Ds5",1],
     ["E5",1],["R",2],["Ds5",1],["E5",1],["Ds5",1]],
    ELISE_THEME,
    [["A4",4],["R",8]],                                 // 結束，停一下
  );

  // 〈少女的祈禱〉（巴達潔芙斯卡，1856 年，已是公共領域）
  // 音符照 EOP 線上樂譜（tw.everyonepiano.com/Stave-1256.html）第 5～20 小節的右手旋律：
  // 主旋律 8 小節＋變奏 8 小節，也就是垃圾車播的那一段。降 E 大調、4/4 拍。
  // 長度一樣用「十六分音符的倍數」：T = 三連音的八分音符（4/3），0.5 = 三十二分音符
  const T = 4 / 3;
  const PRAYER_UP = [["R",T],["Bb4",T],["Eb5",T],["G5",T],["Bb5",T],["Eb6",T],["G6",6],["F6",2]];  // 往上爬到最高音
  const PRAYER_DOWN = [["F6",3],["Eb6",1],["Eb6",T],["D6",T],["C6",T],["C6",4],["R",4]];            // 慢慢走下來
  const PRAYER_UP2 = [["R",1],["Bb4",1],["G4",1],["Bb4",1],["Eb5",1],["G5",1],["Bb5",1],["Eb6",1],["G6",6],["F6",2]];
  const PRAYER_HOLD = [["Eb6",8],["D6",0.5],["C6",3.5],["R",4]];
  const PRAYER = [].concat(
    // 主旋律（第 5～12 小節）
    PRAYER_UP, PRAYER_DOWN,
    [["R",T],["D4",T],["F4",T],["Bb4",T],["D5",T],["F5",T],["D6",6],["C6",2]],
    [["C6",3],["Bb5",1],["Bb5",T],["Ab5",T],["G5",T],["G5",4],["R",4]],
    PRAYER_UP, PRAYER_DOWN,
    [["R",T],["D4",T],["F4",T],["Ab4",T],["D5",T],["F5",T],["R",T],["G4",T],["Bb4",T],["Eb5",T],["G5",T],["Bb5",T]],
    [["Bb4",6],["A4",0.5],["Bb4",0.5],["G5",0.5],["F5",0.5],["Eb5",4],["R",4]],
    // 變奏（第 13～20 小節）
    PRAYER_UP2, PRAYER_HOLD,
    [["R",1],["F4",1],["D4",1],["F4",1],["Ab4",1],["Bb4",1],["D5",1],["F5",1],["D6",6],["C6",2]],
    [["Bb5",8],["Ab5",0.5],["G5",3.5],["R",4]],
    PRAYER_UP2, PRAYER_HOLD,
    [["R",1],["D4",1],["F4",1],["Ab4",1],["Bb4",1],["D5",1],["F5",1],["D6",1],
     ["R",1],["G4",1],["Bb4",1],["Eb5",1],["G5",1],["Bb5",1],["Eb6",1],["G6",1]],
    [["R",1],["D4",1],["F4",1],["Ab4",1],["Bb4",1],["D5",1],["F5",1],["D6",1],["Eb6",10],["R",6]],
  );

  // 播放清單：一首播完換下一首，〈給愛麗絲〉和〈少女的祈禱〉輪流播放（台灣垃圾車就是這兩首）
  const SONGS = [
    { name: "給愛麗絲", melody: ELISE, sixteenth: 0.14 },
    { name: "少女的祈禱", melody: PRAYER, sixteenth: 0.16 },
  ];
  let song = 0;
  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(ctx.destination);
    // 垃圾車喇叭的聲音路線：音符 → 喇叭音色（濾掉太低和太高的聲音）→ 距離（遠的時候變悶）→ 音量
    //                                                                    ↘ 回音（巷子裡的迴響）↗
    music = ctx.createGain();
    music.gain.value = 0;
    const lowCut = ctx.createBiquadFilter();      // 喇叭很小，發不出低音
    lowCut.type = "highpass"; lowCut.frequency.value = 420;
    const honk = ctx.createBiquadFilter();        // 喇叭特有的「尖尖、扁扁」的中高音
    honk.type = "peaking"; honk.frequency.value = 1800; honk.Q.value = 1.2; honk.gain.value = 7;
    muffle = ctx.createBiquadFilter();            // 距離越遠，高音越少（聽起來像隔著幾條巷子）
    muffle.type = "lowpass"; muffle.frequency.value = 1200; muffle.Q.value = 0.5;
    lowCut.connect(honk).connect(muffle).connect(music);
    const echo = ctx.createDelay();               // 回音：聲音打到兩邊公寓再彈回來
    echo.delayTime.value = 0.16;
    const echoBack = ctx.createGain(); echoBack.gain.value = 0.28;
    const echoOut = ctx.createGain(); echoOut.gain.value = 0.3;
    muffle.connect(echo); echo.connect(echoBack).connect(echo); echo.connect(echoOut).connect(music);
    music.connect(master);
    musicIn = lowCut;
  }
  let musicIn = null;   // 音符要接到這裡（喇叭音色的入口）

  // 垃圾車喇叭的一個音：方波（電子音、比較尖）＋三角波（圓一點）疊在一起，加一點點顫音，
  // 音量「叮」一下就慢慢變小，像電子音樂盒
  function hornNote(freq, start, dur) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.3, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.12, start + Math.min(dur, 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    g.connect(musicIn);
    const vib = ctx.createOscillator(), vibAmt = ctx.createGain();   // 顫音：每秒抖 5.5 次
    vib.frequency.value = 5.5; vibAmt.gain.value = freq * 0.004;
    vib.connect(vibAmt);
    [["square", 0.35], ["triangle", 0.8]].forEach(([type, vol]) => {
      const osc = ctx.createOscillator(), og = ctx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, start); og.gain.value = vol;
      vibAmt.connect(osc.frequency);
      osc.connect(og).connect(g);
      osc.start(start); osc.stop(start + dur + 0.05);
    });
    vib.start(start); vib.stop(start + dur + 0.05);
  }

  function tone(freq, start, dur, type, vol, dest, slideTo) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(dest || master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function schedule() {
    while (nextTime < ctx.currentTime + 0.25) {
      const cur = SONGS[song];
      if (step >= cur.melody.length) {   // 這首播完 → 換下一首
        step = 0;
        song = (song + 1) % SONGS.length;
        continue;
      }
      const [name, len] = cur.melody[step];
      const dur = len * cur.sixteenth;
      if (N[name]) hornNote(N[name], nextTime, Math.max(0.08, dur * 0.95));
      nextTime += dur;
      step++;
    }
  }

  return {
    start() {
      init();
      if (ctx.state === "suspended") ctx.resume();
      if (timer) return;
      nextTime = ctx.currentTime + 0.05;
      step = 0;
      song = 0;
      timer = setInterval(schedule, 50);
    },
    stopMusic() {
      if (timer) { clearInterval(timer); timer = null; }
      if (music) music.gain.value = 0;
    },
    // closeness：0（很遠）～ 1（就在旁邊）
    setTruckCloseness(closeness) {
      if (!music) return;
      const k = Math.max(0, Math.min(1, closeness));
      music.gain.setTargetAtTime(0.05 + 0.95 * k, ctx.currentTime, 0.1);
      muffle.frequency.setTargetAtTime(900 + 6000 * k * k, ctx.currentTime, 0.15);   // 越近越清楚
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.6;
      return muted;
    },
    isMuted() { return muted; },
    sfx(name) {
      if (!ctx) return;
      const t = ctx.currentTime;
      if (name === "jump") tone(300, t, 0.15, "square", 0.12, null, 600);
      if (name === "slide") tone(220, t, 0.18, "sawtooth", 0.08, null, 110);
      if (name === "hit") { tone(160, t, 0.3, "sawtooth", 0.25, null, 60); tone(90, t, 0.35, "square", 0.15); }
      if (name === "bottle") { tone(880, t, 0.08, "square", 0.1); tone(1320, t + 0.07, 0.1, "square", 0.1); }
      if (name === "boba") { [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.06, 0.12, "triangle", 0.15)); }
      if (name === "catch") { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.09, 0.2, "triangle", 0.2)); }
      if (name === "lose") { [392, 349, 311, 262].forEach((f, i) => tone(f, t + i * 0.22, 0.3, "triangle", 0.2)); }
    },
  };
})();
