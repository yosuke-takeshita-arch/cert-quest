// 冒険の地図の「道の形」と「章の印の位置」の計算。純粋な関数だけ（画面の部品は views/home.js の renderMap）。
// 下が最初の章、上へ進むほど後の章。座標は次の約束:
//   x … 地図の幅に対する割合（0〜1）。道と印は、幅に合わせて横に広がる
//   y … 地図の上端からの距離を rem で表したもの。文字の大きさの設定（html の font-size）に合わせて一緒に伸び縮みする
// 印どうしの縦の間隔は、印の大きさより必ず広い（tests/maplayout.test.js が確かめる）。
// 背景の絵の物の位置には合わせない。絵の縦の長さに合わせて均等に配るだけ（絵に道や印は描かない）。

/** 地図の表示。map＝冒険の地図、list＝これまでの一覧。初期は地図。 */
export const MAP_VIEWS = ['map', 'list'];
export const DEFAULT_MAP_VIEW = 'map';

/** 保存されていた値を、選べる表示に直す。古い記録（無い）・ありえない値は地図。 */
export function normalizeMapView(v) {
  return typeof v === 'string' && MAP_VIEWS.includes(v) ? v : DEFAULT_MAP_VIEW;
}

/** 章の印（丸）の直径（rem）。CSS の .map-dot と同じ値。 */
export const MAP_DOT = 4.5;
/** 章と章の縦の間隔（rem）。印の横に出す名札（名前・問題数・星・習熟）が2〜3行になっても重ならない広さ。 */
export const MAP_STEP = 9.5;
/** 道の左右の幅。印は、左の道筋（MAP_LANES[0]）と右の道筋（MAP_LANES[1]）を交互に通る。名札が印の内側（中央側）に出るので、中央を空けておく。 */
export const MAP_LANES = [0.28, 0.72];
/** 道筋からのゆらぎ（割合）。道を一直線に見せないための小さなずれ。 */
export const MAP_WOBBLE = 0.04;
/** 一番下の余白（最初の見出しの下）。 */
export const MAP_BOTTOM = 3;
/** 分野の見出しの札が、直前の印からどれだけ上に出るか（rem）。 */
export const MAP_LABEL_GAP = 7;
/** 分野の見出しの札から、その分野の最初の印まで（rem）。札の高さと、印の半径を足した広さ。 */
export const MAP_LABEL_TO_NODE = 7.5;
/** 一番上の余白（最後の印の上）。 */
export const MAP_TOP = 5;

const round = (n) => Math.round(n * 100) / 100;

/**
 * 印の位置を決める。
 * groups: 分野（大項目）ごとの章の数 [{ count }, ...]（下の分野から順）。章が0の分野は見出しも出さない。
 * 返すもの:
 *   height … 地図全体の高さ（rem）
 *   nodes  … [{ index, group, x, y, side }]（index は 0 始まりの通し番号。最初の章が一番下。side は名札を出す側 'right'|'left'）
 *   labels … [{ group, y }]（分野の見出しの札。中央に置く）
 *   path   … 道の SVG パス。x は 0〜100（幅の割合×100）、y は rem
 *   viewBox … SVG の viewBox（'0 0 100 height'）
 */
export function mapLayout(groups, chapterHeight) {
  const list = Array.isArray(groups) ? groups : [];
  if (validChapterHeight(chapterHeight)) return tallLayout(list, chapterHeight);
  // 下から積む（d＝地図の下端からの距離）
  let d = MAP_BOTTOM;
  let index = 0;
  const rawNodes = [];
  const rawLabels = [];
  list.forEach((g, gi) => {
    const count = g && Number.isInteger(g.count) && g.count > 0 ? g.count : 0;
    if (!count) return;
    d += index === 0 ? 1 : MAP_LABEL_GAP; // 最初の見出しは地図の底の近く
    rawLabels.push({ group: gi, d });
    d += MAP_LABEL_TO_NODE;
    for (let k = 0; k < count; k++) {
      if (k > 0) d += MAP_STEP;
      const lane = MAP_LANES[index % 2];
      const x = round(lane + (index % 2 === 0 ? 1 : -1) * MAP_WOBBLE * Math.sin(index * 1.7));
      rawNodes.push({ index, group: gi, x, d, side: index % 2 === 0 ? 'right' : 'left' });
      index++;
    }
  });
  const top = rawNodes.length ? d + MAP_TOP : MAP_BOTTOM + MAP_TOP;
  const height = round(Math.max(top, MAP_BOTTOM + MAP_TOP));
  const nodes = rawNodes.map((n) => ({ index: n.index, group: n.group, x: n.x, y: round(height - n.d), side: n.side }));
  const labels = rawLabels.map((l) => ({ group: l.group, y: round(height - l.d) }));
  return { height, nodes, labels, path: roadPath(nodes, height), viewBox: '0 0 100 ' + height };
}

/** config.mapChapterHeight（rem）が使える値か。20rem より低いと、見出しの札・印・名札が重なる。 */
export function validChapterHeight(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 20 && v <= 60;
}

/** 1章ごとに絵が1枚あるアプリの並べ方（config.mapChapterHeight）。印を置く高さ（章の下端から。1章の高さに対する割合）。絵の主役は真ん中にあるので、その下に置く。 */
export const MAP_TALL_NODE = 0.23;
/** 分野の見出しの札を置く高さ（分野の下端から。rem）。 */
export const MAP_TALL_LABEL = 1.5;

/**
 * 1章を絵1枚ぶんの高さにそろえた並べ方（知恵の大樹。2026-12-23）。章を 9.5rem おきに並べると、2:3 の絵が帯の高さに切られ、主役が名札に隠れるため。
 * 印は絵の下のほう、道は絵の左右のふちを通って、絵の境目で反対側へ渡る。bounds は分野の境目（rem。mapBands が絵を敷く所）。
 */
function tallLayout(list, ch) {
  const nodes = [];
  const labels = [];
  const bounds = [];
  const total = list.reduce((a, g) => a + (g && Number.isInteger(g.count) && g.count > 0 ? g.count : 0), 0);
  const height = round(Math.max(total, 1) * ch);
  const pts = [{ x: 50, y: height - 0.5 }];
  let index = 0;
  list.forEach((g, gi) => {
    const count = g && Number.isInteger(g.count) && g.count > 0 ? g.count : 0;
    if (!count) return;
    const bottom = height - index * ch;
    bounds.push({ bottom: round(bottom), top: round(bottom - count * ch) });
    labels.push({ group: gi, y: round(bottom - MAP_TALL_LABEL) });
    for (let k = 0; k < count; k++) {
      const left = index % 2 === 0;
      const base = height - index * ch;
      const x = left ? 0.2 : 0.8;
      const y = round(base - ch * MAP_TALL_NODE);
      nodes.push({ index, group: gi, x, y, side: left ? 'right' : 'left' });
      pts.push({ x: x * 100, y });
      if (index < total - 1) {
        pts.push({ x: left ? 7 : 93, y: round(base - ch * 0.5) }, { x: left ? 12 : 88, y: round(base - ch * 0.8) });
      }
      index++;
    }
  });
  return { height, nodes, labels, bounds, path: nodes.length ? curve(pts) : '', viewBox: '0 0 100 ' + height };
}

// 印の中心を、なめらかな曲線（Catmull-Rom を3次ベジェに直したもの）でつなぐ。前後に、中央の「道の入口と出口」を足す。
function roadPath(nodes, height) {
  if (!nodes.length) return '';
  return curve([{ x: 50, y: height - 0.5 }, ...nodes.map((n) => ({ x: round(n.x * 100), y: n.y })), { x: 50, y: 0.5 }]);
}

function curve(pts) {
  let p = 'M ' + pts[0].x + ' ' + pts[0].y;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    p += ' C ' + round(c1.x) + ' ' + round(c1.y) + ', ' + round(c2.x) + ' ' + round(c2.y) + ', ' + p2.x + ' ' + p2.y;
  }
  return p;
}

/** 章ごとの背景の絵が、下の絵に重なってなじむ長さ（rem）。重なりの部分で上の絵が透明へ消えていく。 */
export const MAP_BAND_BLEND = 4;

/**
 * 章ごとの背景の絵を、地図のどこに敷くか（config.mapImages）。
 * 1枚の縦長の絵を地図全体に敷くと、章が多い地図では絵が何倍にも引き伸ばされ、左右も大きく切れる
 * （2026-10-14、生成AIパスポートの地図は幅の15%しか見えず、モアレが出た）。章ごとに絵を分ければ、引き伸ばしが小さくなる。
 * @param lay    mapLayout の戻り値
 * @param images 章ごとの絵の並び（下の章から）。1つの章に2枚以上あれば、その章の帯を等分して下から順に敷く
 * @returns [{ src, top, height, blend }] … top・height は rem。blend は下端を何 rem かけて透明にするか（いちばん下の絵は 0）。
 *   章の数と images の数が合わないときは [] （1枚の絵 mapImage に戻す合図）
 */
export function mapBands(lay, images) {
  if (!Array.isArray(images) || images.length !== lay.labels.length || !images.length) return [];
  const out = [];
  const n = lay.labels.length;
  for (let g = 0; g < n; g++) {
    const list = (Array.isArray(images[g]) ? images[g] : [images[g]]).filter((s) => typeof s === 'string' && s);
    if (!list.length) return [];
    const bottom = lay.bounds ? lay.bounds[g].bottom : g === 0 ? lay.height : lay.labels[g].y;
    const top = lay.bounds ? lay.bounds[g].top : g === n - 1 ? 0 : lay.labels[g + 1].y;
    const part = (bottom - top) / list.length;
    list.forEach((src, i) => {
      const b = bottom - part * i;
      const first = g === 0 && i === 0;
      const blend = first ? 0 : MAP_BAND_BLEND;
      const t = i === list.length - 1 ? top : b - part;
      out.push({ src, top: round(t), height: round(b - t + blend), blend });
    });
  }
  return out;
}
