// 第1→2の進化の『葉が舞う（leaves）』型の、葉の置き方と飛び方の計算（ワスレハテ。要件定義書 §3-9）。画面には触らない。
// 座標は、ボスの絵（正方形）の中の割合 0〜100。

export const LEAF_LEN = 13; // 葉1枚の長さ・幅。となりと重なる大きさ（すき間があくと、切り残しが出る）
export const LEAF_WIDTH = 8.4;
const STEP = 7; // 葉を置く間隔
const LEAVE_SPAN = 1.05; // 最初の葉から最後の葉までが体を離れる長さ（秒）
export const LEAF_FLY = 1.5; // 1枚が渦を巻いて消えるまで（秒）
export const LEAF_TOTAL = LEAVE_SPAN + LEAF_FLY; // 全部が飛び終わるまで（秒）

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * 体をおおう葉の一覧。inside(x, y) が true の場所（体の絵がある所）だけに置く。
 * 戻り値: [{ x, y, ang（葉の向き。ラジアン）, delay（体を離れる時刻。秒）, back（渦の奥がわへ回り始めるか。手前と奥に分けて、葉が片がわに固まらないようにする）, r1（渦の広がり）, turn（回る量）, rise（上がる高さ）, spin }]。裾の外がわから離れはじめ、頭が最後。
 */
export function leafPieces(inside, seed = 11) {
  const rnd = rng(seed);
  const out = [];
  for (let row = 0, y = 8; y <= 94; y += STEP * 0.87, row++) {
    for (let x = 6 + (row % 2) * (STEP / 2); x <= 96; x += STEP) {
      const px = x + (rnd() - 0.5) * 2; const py = y + (rnd() - 0.5) * 2;
      const a = rnd(); const b = rnd(); const c = rnd(); const d = rnd(); const e = rnd(); // 置かない場所でも同じ数だけ引く（絵が少し変わっても、ほかの葉の動きは変わらない）
      if (!inside(px, py)) continue;
      const low = Math.min(1, Math.max(0, (90 - py) / 76)); // 裾 0 〜 頭 1
      const mid = 1 - Math.min(1, Math.abs(px - 50) / 40); // 端 0 〜 真ん中 1
      out.push({
        x: px, y: py,
        ang: Math.PI / 2 + (px - 50) / 40 * -0.7 + (a - 0.5) * 0.9,
        delay: LEAVE_SPAN * Math.min(1, 0.58 * low + 0.22 * mid + 0.2 * b),
        back: (e * 7) % 1 < 0.42,
        r1: 34 + c * 26, turn: 4.6 + d * 3.4, rise: 40 + e * 44, spin: (a - 0.5) * 9,
      });
    }
  }
  return out;
}

/** 体を離れて t 秒後の葉（t は 0〜LEAF_FLY）。縦の軸（x=50）のまわりを、広がりながら回って上がる。z は手前＋・奥−（−1〜1）。flip は葉がひらひら返る横幅（0.32〜1）。 */
export function leafAt(p, t) {
  const k = Math.min(1, Math.max(0, t / LEAF_FLY));
  const R0 = 42; // はじめの渦の半径。離れる瞬間の x は、手前でも奥でも、いまの場所のまま
  const c0 = Math.max(-1, Math.min(1, (p.x - 50) / R0));
  const th = (p.back ? -1 : 1) * Math.acos(c0) - p.turn * k * k * (1.6 - 0.6 * k); // はじめはゆっくり、だんだん速く
  const r = R0 + (p.r1 + 8 - R0) * k;
  return {
    x: 50 + Math.cos(th) * r,
    y: p.y - p.rise * Math.pow(k, 1.7) + Math.sin(th) * 6 * k,
    z: Math.sin(th),
    ang: p.ang + p.spin * k,
    flip: 1 - 0.68 * Math.abs(Math.sin(k * 7 + p.spin)) * Math.min(1, k * 5),
    alpha: k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4,
  };
}

/** 葉の形（中心が原点、長さ LEAF_LEN・幅 LEAF_WIDTH）の輪郭を ctx に描く（塗り・切り抜きは呼ぶ側）。grow は大きさの倍率。 */
export function leafPath(ctx, grow = 1) {
  const l = (LEAF_LEN / 2) * grow; const w = LEAF_WIDTH * 0.68 * grow;
  ctx.beginPath();
  ctx.moveTo(-l, 0);
  ctx.quadraticCurveTo(-l * 0.25, -w, l, 0);
  ctx.quadraticCurveTo(-l * 0.25, w, -l, 0);
  ctx.closePath();
}
