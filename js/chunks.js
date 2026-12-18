// 障礙片段卡（chunks）
// 目前是「手寫範例」，用來確認遊戲能正確讀取格式；之後會換成 AI 生產線（LLM ＋ Reflection）生成的結果，
// 格式完全相同，直接覆蓋這個檔即可。
//
// 格式說明：
//   id          片段名稱
//   difficulty  1 簡單／2 中等／3 困難
//   dur         片段長度（秒）
//   items       片段裡的物件；t = 片段開始後第幾秒出現在玩家腳下，type 對應 config.js 的 OBJECTS
//               道具可加 y：離地高度（像素），例如 130 代表要跳起來才拿得到
window.CHUNKS = [
  // ── 難度 1：一次只考一件事 ──
  { id: "單一三角錐", difficulty: 1, dur: 0.4, items: [{ type: "cone", t: 0 }] },
  { id: "單一機車", difficulty: 1, dur: 0.5, items: [{ type: "scooter", t: 0 }] },
  { id: "低掛旋轉燈", difficulty: 1, dur: 0.4, items: [{ type: "pole", t: 0 }] },
  { id: "回收寶特瓶", difficulty: 1, dur: 0.5, items: [
      { type: "bottle", t: 0, y: 0 }, { type: "bottle", t: 0.12, y: 0 }, { type: "bottle", t: 0.24, y: 0 }] },
  { id: "跳過三角錐拿瓶子", difficulty: 1, dur: 0.4, items: [
      { type: "cone", t: 0 }, { type: "bottle", t: 0.05, y: 130 }] },

  // ── 難度 2：兩個障礙，中間有喘息 ──
  { id: "雙三角錐", difficulty: 2, dur: 1.2, items: [{ type: "cone", t: 0 }, { type: "cone", t: 1.0 }] },
  { id: "機車接旋轉燈", difficulty: 2, dur: 1.3, items: [{ type: "scooter", t: 0 }, { type: "pole", t: 1.1 }] },
  { id: "招牌後的珍奶", difficulty: 1, dur: 0.9, items: [{ type: "sign", t: 0 }, { type: "boba", t: 0.7, y: 0 }] },
  { id: "夜市攤車", difficulty: 2, dur: 1.3, items: [
      { type: "cart", t: 0 }, { type: "bottle", t: 0.1, y: 140 }, { type: "cart", t: 1.05 }] },

  // ── 難度 3：三連發，跳與滑交錯 ──
  { id: "巷弄三連發", difficulty: 3, dur: 2.1, items: [
      { type: "scooter", t: 0 }, { type: "cone", t: 0.95 }, { type: "pole", t: 1.9 }] },
  { id: "兩盞旋轉燈加機車", difficulty: 3, dur: 1.9, items: [
      { type: "pole", t: 0 }, { type: "pole", t: 0.8 }, { type: "scooter", t: 1.7 }] },
  { id: "招牌街", difficulty: 3, dur: 2.3, items: [
      { type: "sign", t: 0 }, { type: "cone", t: 1.0 }, { type: "sign", t: 1.9 }] },
];
