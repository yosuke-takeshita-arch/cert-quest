// 第1→2の進化の『葉が舞う（leaves）』型の絵（ブラウザ専用。ワスレハテ。要件定義書 §3-9）。新しい絵は使わず、第1形態の絵から葉を切り出す。
//   1. 葉のすきまから光がもれる（buildLeakLayer）: 絵の中の暗い所（葉と葉のさかい目）だけを金色にした絵を作り、場所ごとに灯す
//   2. 葉が渦を巻いて舞い上がる（startLeafStorm）: 体を葉の形に切って1枚ずつ飛ばし、下から第2形態が見えてくる。目は飛ばさず、第2形態の目の場所へ動く
import { leafPieces, leafAt, leafPath, LEAF_LEN, LEAF_FLY, LEAF_TOTAL } from '../lib/leafstorm.js';

const N = 512; // 作業用の絵の大きさ
const U = N / 100; // 割合（0〜100）→ 作業用の画素

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function drawn(img) {
  const c = canvas(N, N);
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, N, N);
  return c;
}

/** 顔のうろの中か（うろは暗いので、葉のさかい目と取り違えないように外す）。 */
const inHood = (hood, x, y, grow = 1) => ((x - hood.cx) / (hood.rx * grow)) ** 2 + ((y - hood.cy) / (hood.ry * grow)) ** 2 <= 1;

/** もれる光の層。fig … 絵の箱、img … 第1形態の絵（読み込み済み）。戻り値の lines[k] に on を付けると、k か所目が灯る。絵が使えなければ空の層（場所の数はそろえる）。 */
export function buildLeakLayer(fig, img, geom) {
  const { leaks, hood } = geom.leaves;
  const box = document.createElement('div');
  box.className = 'tb-leak-layer';
  box.setAttribute('aria-hidden', 'true');
  let glow = null;
  try {
    if (img && img.naturalWidth) {
      glow = drawn(img);
      const g = glow.getContext('2d');
      const d = g.getImageData(0, 0, N, N);
      const a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        const p = i / 4; const x = (p % N) / U; const y = Math.floor(p / N) / U;
        const lum = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255;
        const v = inHood(hood, x, y, 1.12) ? 0 : Math.max(0, Math.min(1, (0.17 - lum) * 9)) * 0.88 * (a[i + 3] / 255); // 暗いほど強く光る
        a[i] = 255; a[i + 1] = 196 + 50 * v; a[i + 2] = 90 + 110 * v; a[i + 3] = 255 * v;
      }
      g.putImageData(d, 0, 0);
    }
  } catch { glow = null; }
  const all = glow ? canvas(N, N) : null; // 全部灯ったときの光。舞い上がる葉のふちにも残す（startLeafStorm の glow）
  const lines = leaks.map((p) => {
    const g = document.createElement('span');
    g.className = 'tb-leak';
    if (glow) {
      const c = canvas(N, N);
      const x = c.getContext('2d');
      const rad = x.createRadialGradient(p.x * U, p.y * U, 0, p.x * U, p.y * U, p.r * U);
      rad.addColorStop(0, '#fff'); rad.addColorStop(0.55, 'rgba(255,255,255,0.85)'); rad.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = rad;
      x.fillRect(0, 0, N, N);
      x.globalCompositeOperation = 'source-in';
      x.drawImage(glow, 0, 0);
      g.appendChild(c);
      all.getContext('2d').drawImage(c, 0, 0);
    }
    box.appendChild(g);
    return g;
  });
  fig.appendChild(box);
  return { box, lines, glow: all };
}

/**
 * 葉の渦。host … 置く要素、boxPx … host の中での絵の場所と大きさ（px）、img・nextImg … 第1・第2形態の絵、glow … もれていた光（buildLeakLayer の glow）。
 * 戻り値 { reveal(): 中の姿を本物の絵に任せて、残りの葉だけを飛ばし続ける, stop() }。使えないとき null。
 */
export function startLeafStorm(host, boxPx, img, nextImg, geom, glow = null) {
  const { hood, eyeTo } = geom.leaves;
  const ML = 0.35; const MT = 0.25; const MB = 0.12; // 絵の外へ飛ぶぶんの余白（絵の大きさに対する割合）
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = canvas(Math.round(boxPx.w * (1 + ML * 2) * dpr), Math.round(boxPx.h * (1 + MT + MB) * dpr));
  const ctx = cv.getContext('2d');
  if (!ctx || !img || !img.naturalWidth) return null;
  let body; let alphaAt;
  try {
    body = drawn(img);
    const d = body.getContext('2d').getImageData(0, 0, N, N).data;
    alphaAt = (x, y) => (x < 0 || y < 0 || x >= 100 || y >= 100 ? 0 : d[(Math.floor(y * U) * N + Math.floor(x * U)) * 4 + 3]);
  } catch { return null; }
  cv.className = 'tb-leafstorm';
  cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { left: boxPx.x - boxPx.w * ML + 'px', top: boxPx.y - boxPx.h * MT + 'px', width: boxPx.w * (1 + ML * 2) + 'px', height: boxPx.h * (1 + MT + MB) + 'px' });

  const b = body.getContext('2d');
  // 中の姿（第2形態）: 暗く沈めておく。目は塗りつぶす（動く目を別に描くため）。体の形の中だけの版と、全体の版
  let inner = null; let innerIn = null;
  if (nextImg && nextImg.naturalWidth) {
    inner = drawn(nextImg);
    const c = inner.getContext('2d');
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(10,5,3,0.62)';
    c.fillRect(0, 0, N, N);
    c.fillStyle = '#0d0605';
    for (const e of eyeTo) { c.beginPath(); c.ellipse(e.x * U, e.y * U, e.rx * 2 * U, e.ry * 2 * U, 0, 0, 7); c.fill(); }
    innerIn = canvas(N, N);
    const m = innerIn.getContext('2d');
    m.drawImage(inner, 0, 0);
    m.globalCompositeOperation = 'destination-in';
    m.drawImage(body, 0, 0);
  }
  // もれていた光を体に描き込み（葉のふちが光ったまま舞う）、体の目を塗りつぶしてから、葉を切り出す
  if (glow) b.drawImage(glow, 0, 0);
  b.fillStyle = '#140a07';
  for (const e of geom.eye) { b.beginPath(); b.ellipse(e.x * U, e.y * U, e.rx * 1.7 * U, e.ry * 1.7 * U, 0, 0, 7); b.fill(); }
  const S = Math.ceil(LEAF_LEN * 1.1 * U);
  const leaves = leafPieces((x, y) => alphaAt(x, y) > 40 && !inHood(hood, x, y, 1.05)).map((p) => {
    const c = canvas(S, S);
    const x = c.getContext('2d');
    x.translate(S / 2, S / 2);
    x.scale(U, U);
    leafPath(x);
    x.clip();
    x.rotate(-p.ang);
    x.translate(-p.x, -p.y);
    x.drawImage(body, 0, 0, 100, 100);
    return { ...p, img: c, gone: false };
  });

  const k = (boxPx.w * dpr) / 100;
  const ky = (boxPx.h * dpr) / 100;
  const t0 = performance.now();
  let raf = 0; let revealed = false;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const ease = (v) => v * v * (3 - 2 * v);
  function frame(now) {
    const t = (now - t0) / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(k, 0, 0, ky, boxPx.w * ML * dpr, boxPx.h * MT * dpr);
    const fly = [];
    for (const p of leaves) {
      if (t < p.delay) continue;
      if (!p.gone) { // 体から、その葉の形を消す（少し大きめ。切り残しを出さない）
        p.gone = true;
        b.save();
        b.globalCompositeOperation = 'destination-out';
        b.setTransform(U, 0, 0, U, p.x * U, p.y * U);
        b.rotate(p.ang);
        leafPath(b, 1.12);
        b.fill();
        b.restore();
      }
      if (t - p.delay < LEAF_FLY) fly.push([p, leafAt(p, t - p.delay)]);
    }
    const draw = ([p, q]) => {
      ctx.save();
      const scale = 1 + 0.22 * q.z * clamp((t - p.delay) * 4);
      ctx.globalAlpha = q.alpha * (q.z < 0 ? 0.6 : 1) * clamp((q.y + MT * 100) / 14); // 奥の葉は暗く。箱の上の端では、切れて見えないよう薄れる
      ctx.translate(q.x, q.y);
      ctx.rotate(q.ang);
      ctx.scale(scale, scale * q.flip);
      const s = S / U;
      ctx.drawImage(p.img, -s / 2, -s / 2, s, s);
      ctx.restore();
    };
    if (!revealed) { // 中からもれる金色の光
      const g = ctx.createRadialGradient(50, 50, 0, 50, 50, 52);
      const a = 0.62 * ease(clamp(t / 0.5)) * (1 - 0.45 * clamp((t - 1) / 0.7));
      g.addColorStop(0, 'rgba(255,205,110,' + a + ')'); g.addColorStop(0.5, 'rgba(240,140,40,' + a * 0.4 + ')'); g.addColorStop(1, 'rgba(240,140,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-10, -10, 120, 120);
    }
    fly.filter((f) => f[1].z < 0).forEach(draw);
    if (!revealed) {
      if (inner) {
        ctx.globalAlpha = 1;
        ctx.drawImage(innerIn, 0, 0, 100, 100);
        ctx.globalAlpha = ease(clamp((t - 0.55) / 0.75)); // 体の形からはみ出す腕や光の輪は、あとから見えてくる
        ctx.drawImage(inner, 0, 0, 100, 100);
      }
      ctx.globalAlpha = 1 - clamp((t - 0.95) / 0.3);
      ctx.drawImage(body, 0, 0, 100, 100);
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = 1;
    fly.filter((f) => f[1].z >= 0).forEach(draw);
    if (!revealed) { // 目は、手前の葉にも隠さない
      const m = ease(clamp((t - 0.6) / 0.7)); // 目だけは飛ばさず、暗がりの中で光ったまま、第2形態の目の場所へ
      geom.eye.forEach((e, i) => {
        const to = eyeTo[i] || e;
        const x = e.x + (to.x - e.x) * m; const y = e.y + (to.y - e.y) * m; const r = e.rx + (to.rx - e.rx) * m;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
        g.addColorStop(0, '#fff'); g.addColorStop(0.36, '#fffaf0'); g.addColorStop(0.44, 'rgba(255,225,150,0.55)'); g.addColorStop(1, 'rgba(255,200,100,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
      });
    }
    if (t < LEAF_TOTAL + 0.1 && cv.isConnected) raf = requestAnimationFrame(frame);
    else cv.remove();
  }
  host.appendChild(cv);
  frame(t0);
  return { reveal() { revealed = true; }, stop() { cancelAnimationFrame(raf); cv.remove(); } };
}
