// 遊戲的所有數值都集中在這裡，調難度只要改這個檔。
// 這些物理數值也是之後 AI 障礙片段「檢查程式」（Reflection）用來判斷跳不跳得過的依據。
window.CONFIG = {
  // 畫面（邏輯解析度，實際會依視窗縮放）
  WIDTH: 960,
  HEIGHT: 540,
  GROUND_Y: 462,        // 地面高度
  SIDEWALK_H: 40,       // 人行道的高度（背景圖的騎樓底部從人行道上緣開始）
  PLAYER_X: 210,        // 玩家固定在畫面上的 x 位置（世界往左捲）
  // 畫布清晰度：用幾倍解析度畫圖。依螢幕大小自動選，介於最小和最大之間
  // （大螢幕、手機高解析度螢幕會用 3 倍，比較不會糊；太高會讓手機變慢）
  RENDER_SCALE_MIN: 2,
  RENDER_SCALE_MAX: 3,

  // 跑速（像素／秒）
  SPEED_START: 380,
  SPEED_PER_ROUND: 35,  // 每成功倒一次垃圾，下一站加快
  SPEED_MAX: 640,

  // 跳躍
  GRAVITY: 2600,        // 重力加速度（像素／秒²）
  JUMP_VELOCITY: 960,   // 起跳初速 → 最高約 177px，滯空約 0.74 秒
  FAST_FALL: 2.2,       // 空中按下方向鍵：加快落地
  JUMP_BUFFER: 0.15,    // 落地前幾秒內按跳，落地時自動起跳

  // 滑行
  SLIDE_MIN_TIME: 0.35, // 按一下也至少滑這麼久（秒）

  // 跌倒
  FALL_TIME: 0.9,       // 跌倒趴在地上的時間（秒）
  RECOVER_TIME: 0.8,    // 爬起來後從慢速加速回原速的時間
  INVINCIBLE_TIME: 1.0, // 爬起來後短暫無敵（閃爍）

  // 垃圾車距離（公尺）
  PX_PER_METER: 10,
  TRUCK_START_DISTANCE: 40,   // 每一站開始時，垃圾車在前方幾公尺
  TRUCK_LOSE_DISTANCE: 150,   // 距離超過這個值 → 垃圾車轉彎開走 → 失敗
  TRUCK_SCALE: 1.2,           // 遊戲中垃圾車畫多大（ART.truck.h 的幾倍）：比浣熊大一點才像真的車
  TRUCK_HINT_Y: 175,          // 垃圾車在畫面外時，「垃圾車 ▶ 56 m」提示離地面多高（放高一點，才不會被手機的跳躍按鈕擋住）
  TRUCK_SPEED_RATIO: 0.92,    // 垃圾車速度 = 玩家正常跑速 × 這個比例（越接近 1 越難追）
  TRUCK_SPEED_RATIO_MAX: 0.96,
  TRUCK_RATIO_PER_ROUND: 0.01,

  // 道具
  BOBA_BOOST: 1.3,      // 喝珍奶：跑速倍率
  BOBA_TIME: 3,         // 持續秒數
  BOTTLE_SCORE: 50,     // 撿到寶特瓶（資源回收）
  CATCH_SCORE: 500,     // 成功倒垃圾

  // 片段之間的間隔（秒）。障礙物位置用「秒」而不是像素來描述，
  // 這樣跑速變快時，玩家的反應時間仍然一樣，難度才不會失控。
  // 第 1 站間隔最長、障礙最少，之後每一站縮短，最短 0.6 秒。
  CHUNK_GAP_BY_ROUND: [1.8, 1.4, 1.1, 0.85, 0.7, 0.6],
  FIRST_OBSTACLE_TIME: 2.5,  // 開跑後幾秒才出現第一個障礙
  CLEAR_AFTER_FALL: 1.4,     // 爬起來時，清掉眼前這幾秒內會遇到的障礙（避免來不及反應）

  // 各站抽到「難度 1／2／3」片段的比例
  DIFFICULTY_BY_ROUND: [
    { 1: 10, 2: 0, 3: 0 },   // 第 1 站：只有簡單的
    { 1: 7, 2: 3, 3: 0 },
    { 1: 4, 2: 5, 3: 1 },
    { 1: 2, 2: 5, 3: 3 },
    { 1: 1, 2: 4, 3: 5 },    // 第 5 站之後
  ],
};

// 玩家的碰撞框（相對於腳底中心；單位：邏輯像素）
window.HITBOX = {
  stand: { x: -24, y: -104, w: 48, h: 104 },  // 跑、跳
  slide: { x: -44, y: -58, w: 88, h: 58 },    // 趴滑：高度只剩約一半
};

// 障礙物與道具的定義（目前用程式畫，之後換成 AI 生成的圖）
// label、tip 只用在「遊戲說明」的圖鑑（名稱、小提示），遊戲畫面上不會顯示
// kind: ground＝地上要跳過、air＝頭頂高度要滑過、pickup＝道具
window.OBJECTS = {
  scooter: { kind: "ground", w: 92, h: 58, label: "機車", color: "#e05a47" },
  cone:    { kind: "ground", w: 34, h: 46, label: "三角錐", color: "#f39c34" },
  cart:    { kind: "ground", w: 70, h: 86, label: "攤車", color: "#c98a4b", tip: "要提早跳" },  // 高障礙：有雨棚，要提早跳
  // 理髮廳旋轉燈（12-19 取代原本的鴿子，程式名稱也從 pigeon 改成 pole）。
  // 旋轉燈是直的，碰撞框加高到 105（上緣 177 = 最高跳躍高度）→ 跳不過去，一定要滑
  pole:    { kind: "air", w: 44, h: 105, bottom: 72, label: "理髮燈", color: "#a9adc4", tip: "跳不過，要滑" },
  // 招牌 12-19 換成「直立」的檳榔攤招牌：碰撞框改成窄、高（上緣 177 = 最高跳躍高度 → 跳不過，要滑）
  sign:    { kind: "air", w: 56, h: 101, bottom: 76, label: "招牌", color: "#d64d8a", tip: "跳不過，要滑" },
  bottle:  { kind: "pickup", w: 22, h: 40, label: "寶特瓶", color: "#7fd3f0", tip: "回收 +50 分" },
  boba:    { kind: "pickup", w: 30, h: 42, label: "珍奶", color: "#d7b48a", tip: "3 秒無敵衝刺" },
};

// 場景圖（Gemini 生成，經 tools/remove_bg.py 去背、tools/build_scene.py 縮圖）
// h：在遊戲裡畫多高（邏輯像素），寬度照圖片比例自動算。
// 物件的圖「底部置中」對齊碰撞框的底部；圖可以比碰撞框大一點（例如機車後照鏡、攤車把手），
// 但不要小於碰撞框，不然玩家會覺得「沒碰到卻跌倒」。
// 改了 h 之後要重新執行 python tools/build_scene.py（圖會依這裡的大小輸出）。
window.ART = {
  truck:   { src: "assets/scene/truck.webp",   h: 125,           // 縮放 1 倍時的高度（遊戲中是 TRUCK_SCALE 倍，主畫面 1.45 倍）
             text: { x: 0.485, y: 0.225, size: 0.11 },             // 「清潔隊」的中心點：黃色車廂、綠條紋上方（圖寬、圖高的比例）
             light: { x: 0.78, y: 0.065 },                       // 車頂警示燈的位置（會閃）
             wheels: [{ x: 0.335, y: 0.842 }, { x: 0.795, y: 0.842 }],  // 兩個輪子的中心
             rim: 0.085,                                         // 輪框半徑（圖高的比例）：這個圓裡面的圖會旋轉
             spin: 9 },                                          // 輪子轉速（每秒轉幾弧度）
  scooter: { src: "assets/scene/scooter.webp", h: 74 },
  cone:    { src: "assets/scene/cone.webp",    h: 50 },
  cart:    { src: "assets/scene/cart.webp",    h: 94 },
  pole:    { src: "assets/scene/pole.webp",    h: 136, dy: 4,     // 理髮廳旋轉燈（dy：往下移幾像素）
             cx: 0.634,                                          // 燈柱中心在圖寬的 63%（左邊有支架），對齊碰撞框中心
             rod: 0.124,                                         // 從畫面上方垂下來的吊桿，接在支架（圖寬 12%）上
             glass: { x0: 0.41, x1: 0.85, y0: 0.255, y1: 0.745 } },  // 玻璃管的範圍：條紋由程式畫，會一直往上轉
  sign:    { src: "assets/scene/sign.webp",    h: 210, dy: 3,
             cx: 0.683,                                          // 看板中心在圖寬的 68%（左邊有燈泡、右邊有支架）
             rod: 0.955 },                                       // 吊桿接在右邊的支架上（字已經畫在圖上，不用程式寫）
  bottle:  { src: "assets/scene/bottle.webp",  h: 58, center: true },   // 道具：圖置中在碰撞框中心（外面有一圈光）
  boba:    { src: "assets/scene/boba.webp",    h: 58, center: true },
  title:   { src: "assets/scene/title.webp",   h: 540,            // 主畫面的招牌街景（整張蓋滿畫面）
             road: 0.985 },                                      // 垃圾車停的位置：馬路在圖高的 98.5%
  bg_far:  { src: "assets/scene/bg-far.webp",  h: 230, speed: 0.25, lift: 70,   // 遠景大樓：捲動速度是地面的 25%
             haze: 0.35 },   // 遠景畫小一點、往上抬（lift：底部藏在近景後面幾像素），再蓋一層夜空色的霧 → 看起來比較遠
  bg_near: { src: "assets/scene/bg-near.webp", h: 187, speed: 0.6,    // 近景：一層樓的騎樓（上面的牆切掉了）
             shade: 18 },    // 頂端往下 18 像素蓋一層漸層陰影，讓「平平的屋簷線」和後面的遠景接得比較柔和
};
