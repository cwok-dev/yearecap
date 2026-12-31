// 카드 꾸밈 다섯 가지와 색 다섯 가지. 수치는 「스타일 예시」(328×410)의 값 그대로이고, u() 가 1080×1350 으로 키운다.
// 카드는 모두 같은 뼈대다. 꾸밈은 바탕·사진 테두리·글 상자·글꼴을 바꾸고, 색은 그 꾸밈의 바탕과 강조 면을 바꾼다.
import { W, H, u } from './layout.js';
import { box, rrect, photo } from './draw.js';

const fam = (name) => `"${name}", "Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif`;
const PRETENDARD = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

function placeholder(ctx, rect, rad, fill = '#d9d9d9') { box(ctx, rect, { fill, rad }); }

// 색마다 꾸밈이 쓰는 자리: main 강조 면(네오브루탈리즘 제목 상자, 벤토 머리글), soft 옅은 바탕(네오브루탈리즘), paper 폴라로이드 종이,
// mist 벤토 바탕, shade 사진이 없을 때 자리, deep·blobs 글래스모피즘 바탕, sky·bar Y2K 바탕과 창 제목 줄.
// 꾸밈마다 처음 보이는 색(THEMES 의 color)은 스타일 예시의 색 그대로다: 네오브루탈리즘 노랑, 글래스모피즘 보라, 벤토 연두, Y2K 하늘.
const PALETTES = {
  pink: { name: '분홍', main: '#FF9EBF', soft: '#FFE8EF', paper: '#FCEEF2', mist: '#F1E9EC', shade: '#edc9d4', deep: '#3a1230', blobs: ['255,107,170', '255,150,95', '170,120,255'], sky: ['#ffb3d1', '#ffd9a8'], bar: ['#8a0f4f', '#e0559a'] },
  yellow: { name: '노랑', main: '#FFD23F', soft: '#FFF3DC', paper: '#FBF6E3', mist: '#F1EEE3', shade: '#e9dcc0', deep: '#3a2708', blobs: ['255,190,60', '255,120,80', '255,235,140'], sky: ['#ffe27a', '#ffb48a'], bar: ['#8a5a00', '#e0a21a'] },
  lime: { name: '연두', main: '#D9F15E', soft: '#F3F9D8', paper: '#F5F9E6', mist: '#ECECEF', shade: '#dbe5b4', deep: '#12301c', blobs: ['150,220,80', '60,200,160', '225,245,110'], sky: ['#d6f56b', '#7fe0c0'], bar: ['#2f6b00', '#7fbf1a'] },
  sky: { name: '하늘', main: '#7FD4FF', soft: '#E2F4FF', paper: '#EBF6FC', mist: '#E6ECF1', shade: '#c3dcea', deep: '#0d2a4a', blobs: ['80,170,255', '63,208,245', '150,130,255'], sky: ['#7fd4ff', '#c9b6ff'], bar: ['#000080', '#1084d0'] },
  purple: { name: '보라', main: '#B9A0FF', soft: '#EEE8FF', paper: '#F3EFFC', mist: '#EAE8F1', shade: '#d3c9ee', deep: '#1d1645', blobs: ['154,107,255', '255,95,174', '63,208,245'], sky: ['#c9b6ff', '#ffb3e6'], bar: ['#3b1a8a', '#8f6bff'] },
};

// ───────────────────────── 1. 폴라로이드
const GAMDASAL = fam('Gamdasal');
const polaroid = (c) => ({
  id: 'polaroid', name: '폴라로이드',
  fonts: [['Gamdasal', 400]],
  pad: [16, 16, 16, 16], gap: 10,
  panels: [{ role: 'text', gap: 4 }],
  type: {
    period: { size: 12, weight: 400, family: GAMDASAL, color: '#8a8a8a', lh: 1.3 },
    title: { size: 22, weight: 400, family: GAMDASAL, color: '#2b2b2b', lh: 1.25 },
    body: { size: 13.5, weight: 400, family: GAMDASAL, color: '#2b2b2b', lh: 1.5 },
  },
  background(ctx) { ctx.fillStyle = c.paper; ctx.fillRect(0, 0, W, H); },
  inset() { return [10, 10, 10, 10]; },
  panel() {},
  photo(ctx, rect, bmp) { placeholder(ctx, rect, u(1), c.shade); photo(ctx, bmp, rect, { rad: u(1) }); },
  cell: { pad: 0, rad: 1, month: '#8a8a8a', name: '#2b2b2b', draw() {} },
});

// ───────────────────────── 2. 네오브루탈리즘
const ESAMANRU = fam('Esamanru');
const HARD = { hard: true, x: u(4), y: u(4), color: '#111' };
const brutal = (c) => ({
  id: 'brutal', name: '네오브루탈리즘',
  fonts: [['Esamanru', 300], ['Esamanru', 500], ['Esamanru', 700]],
  pad: [16, 20, 20, 16], gap: 12,
  panels: [{ role: 'title', gap: 2 }, { role: 'body', gap: 6 }],
  type: {
    period: { size: 11, weight: 500, family: ESAMANRU, color: '#111', lh: 1.35 },
    title: { size: 19, weight: 700, family: ESAMANRU, color: '#111', lh: 1.3 },
    body: { size: 12.5, weight: 300, family: ESAMANRU, color: '#111', lh: 1.5 },
  },
  background(ctx) { ctx.fillStyle = c.soft; ctx.fillRect(0, 0, W, H); },
  inset() { return [12, 16, 12, 16]; },
  panel(ctx, rect, role) { box(ctx, rect, { fill: role === 'title' ? c.main : '#fff', stroke: '#111', lw: u(2), shadow: HARD }); },
  photo(ctx, rect, bmp) {
    box(ctx, rect, { fill: c.shade, shadow: HARD });
    photo(ctx, bmp, rect);
    box(ctx, rect, { stroke: '#111', lw: u(2) });
  },
  cell: {
    pad: 6, rad: 0, month: '#111', name: '#111',
    draw(ctx, rect) { box(ctx, rect, { fill: '#fff', stroke: '#111', lw: u(1.5), shadow: { hard: true, x: u(2.5), y: u(2.5), color: '#111' } }); },
  },
});

// ───────────────────────── 3. 글래스모피즘
function glassPanel(ctx, rect, rad) {
  box(ctx, rect, { fill: 'rgba(255,255,255,.16)', rad, shadow: { color: 'rgba(0,0,0,.22)', blur: u(12), y: u(4) } });
  ctx.save();
  rrect(ctx, rect.x, rect.y, rect.w, rect.h, rad); ctx.clip();
  const g = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
  g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
  box(ctx, rect, { stroke: 'rgba(255,255,255,.5)', lw: u(0.7), rad });
}
const glass = (c) => ({
  id: 'glass', name: '글래스모피즘',
  fonts: [['Pretendard Variable', 400], ['Pretendard Variable', 600]],
  pad: [16, 16, 16, 16], gap: 16,
  panels: [{ role: 'text', gap: 3 }],
  type: {
    period: { size: 11, weight: 400, family: PRETENDARD, color: 'rgba(255,255,255,.78)', lh: 1.35 },
    title: { size: 19, weight: 600, family: PRETENDARD, color: '#fff', lh: 1.3 },
    body: { size: 12.5, weight: 400, family: PRETENDARD, color: '#fff', lh: 1.5 },
  },
  background(ctx) {
    ctx.fillStyle = c.deep; ctx.fillRect(0, 0, W, H);
    const blob = (x, y, r, col) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    };
    blob(200, 260, 620, `rgba(${c.blobs[0]},.85)`);
    blob(940, 600, 560, `rgba(${c.blobs[1]},.75)`);
    blob(420, 1180, 620, `rgba(${c.blobs[2]},.7)`);
  },
  inset() { return [20, 20, 20, 20]; },
  panel(ctx, rect) { glassPanel(ctx, rect, u(20)); },
  photo(ctx, rect, bmp) {
    box(ctx, rect, { fill: 'rgba(255,255,255,.12)', rad: u(11), shadow: { color: 'rgba(0,0,0,.28)', blur: u(11), y: u(4) } });
    photo(ctx, bmp, rect, { rad: u(11) });
    box(ctx, rect, { stroke: 'rgba(255,255,255,.55)', lw: u(0.7), rad: u(11) });
  },
  cell: { pad: 6, rad: 8, month: 'rgba(255,255,255,.78)', name: '#fff', draw(ctx, rect) { glassPanel(ctx, rect, u(12)); } },
});

// ───────────────────────── 4. 벤토 그리드
const PAPERLOGY = fam('Paperlogy');
const bento = (c) => ({
  id: 'bento', name: '벤토 그리드',
  fonts: [['Paperlogy', 500], ['Paperlogy', 600], ['Paperlogy', 800]],
  pad: [12, 12, 12, 12], gap: 8,
  panels: [{ role: 'title', gap: 2 }, { role: 'body', gap: 6 }],
  type: {
    period: { size: 11, weight: 600, family: PAPERLOGY, color: c.main, lh: 1.35 },
    title: { size: 19, weight: 800, family: PAPERLOGY, color: '#fff', lh: 1.3 },
    body: { size: 12.5, weight: 500, family: PAPERLOGY, color: '#111', lh: 1.5 },
  },
  background(ctx) { ctx.fillStyle = c.mist; ctx.fillRect(0, 0, W, H); },
  inset() { return [12, 16, 12, 16]; },
  panel(ctx, rect, role) { box(ctx, rect, { fill: role === 'title' ? '#111' : '#fff', rad: u(13) }); },
  photo(ctx, rect, bmp) { placeholder(ctx, rect, u(13), '#d9d9de'); photo(ctx, bmp, rect, { rad: u(13) }); },
  cell: { pad: 6, rad: 9, month: '#6b6b72', name: '#111', draw(ctx, rect) { box(ctx, rect, { fill: '#fff', rad: u(13) }); } },
});

// ───────────────────────── 5. Y2K 레트로
const NEXON = fam('Nexon Lv2 Gothic');
const PIXEL = '"Pixelify Sans", ui-monospace, Consolas, monospace';
const B = 2.5;    // 창 테두리
const BAR = 15;   // 제목 줄 높이
function bevel(ctx, r, inward = false, t = u(0.9)) {
  const [lt, rb] = inward ? ['#808080', '#ffffff'] : ['#ffffff', '#404040'];
  ctx.fillStyle = lt; ctx.fillRect(r.x, r.y, r.w, t); ctx.fillRect(r.x, r.y, t, r.h);
  ctx.fillStyle = rb; ctx.fillRect(r.x, r.y + r.h - t, r.w, t); ctx.fillRect(r.x + r.w - t, r.y, t, r.h);
}
function windowFrame(ctx, rect, title, bar, content = '#fff') {
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(rect.x + u(2.5), rect.y + u(2.5), rect.w, rect.h);
  ctx.fillStyle = '#c0c0c0'; ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  bevel(ctx, rect);
  const tb = { x: rect.x + u(B), y: rect.y + u(B), w: rect.w - u(B) * 2, h: u(BAR) };
  const g = ctx.createLinearGradient(tb.x, 0, tb.x + tb.w, 0);
  g.addColorStop(0, bar[0]); g.addColorStop(1, bar[1]);
  ctx.fillStyle = g; ctx.fillRect(tb.x, tb.y, tb.w, tb.h);
  ctx.font = `400 ${u(10)}px ${PIXEL}`; ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillText(title, tb.x + u(4), tb.y + tb.h / 2 + u(0.4));
  // 창 단추 셋(_, □, ×)은 글자 대신 선으로 그린다
  for (let k = 0; k < 3; k++) {
    const b = { x: tb.x + tb.w - u(12) - k * u(11.5), y: tb.y + u(2.5), w: u(10), h: u(10) };
    ctx.fillStyle = '#c0c0c0'; ctx.fillRect(b.x, b.y, b.w, b.h); bevel(ctx, b, false, u(0.7));
    ctx.strokeStyle = '#000'; ctx.lineWidth = u(1); ctx.lineCap = 'butt';
    const m = u(2.8);
    ctx.beginPath();
    if (k === 0) { ctx.moveTo(b.x + m, b.y + m); ctx.lineTo(b.x + b.w - m, b.y + b.h - m); ctx.moveTo(b.x + b.w - m, b.y + m); ctx.lineTo(b.x + m, b.y + b.h - m); }
    else if (k === 1) ctx.rect(b.x + m, b.y + m, b.w - m * 2, b.h - m * 2);
    else { ctx.moveTo(b.x + m, b.y + b.h - m); ctx.lineTo(b.x + b.w - m, b.y + b.h - m); }
    ctx.stroke();
  }
  const top = tb.y + tb.h + u(2);
  const inner = { x: rect.x + u(B + 1), y: top, w: rect.w - u(B + 1) * 2, h: rect.y + rect.h - u(B + 1) - top };
  ctx.fillStyle = content; ctx.fillRect(inner.x, inner.y, inner.w, inner.h);
  bevel(ctx, inner, true);
  return inner;
}
const WIN_TITLE = { overview: 'my_2026.txt', episode: 'memory.txt', timeuse: 'memory.txt', future: 'fortune_2027.txt' };
const y2k = (c) => ({
  id: 'y2k', name: 'Y2K 레트로',
  fonts: [['Nexon Lv2 Gothic', 400], ['Nexon Lv2 Gothic', 700], ['Pixelify Sans', 400]],
  pad: [14, 14, 14, 14], gap: 10,
  panels: [{ role: 'text', gap: 3 }],
  type: {
    period: { size: 11, weight: 400, family: NEXON, color: '#404040', lh: 1.35 },
    title: { size: 18, weight: 700, family: NEXON, color: '#000', lh: 1.3 },
    body: { size: 12.5, weight: 400, family: NEXON, color: '#000', lh: 1.5 },
  },
  background(ctx) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, c.sky[0]); g.addColorStop(1, c.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },
  inset() { return [B + BAR + 2 + 9, B + 1 + 9, B + 1 + 9, B + 1 + 9]; },
  panel(ctx, rect, role, model) { windowFrame(ctx, rect, WIN_TITLE[model.type] || 'memory.txt', c.bar); },
  photo(ctx, rect, bmp) {
    const inner = windowFrame(ctx, rect, 'IMG_2026.JPG', c.bar, '#808080');
    const r = { x: inner.x + u(0.9), y: inner.y + u(0.9), w: inner.w - u(1.8), h: inner.h - u(1.8) };
    photo(ctx, bmp, r);
  },
  // 사건 목록은 창 하나 안에 넣는다
  gridFrame(ctx, rect) {
    const inner = windowFrame(ctx, rect, 'album_2026', c.bar, '#c0c0c0');
    return { x: inner.x + u(5), y: inner.y + u(5), w: inner.w - u(10), h: inner.h - u(10) };
  },
  cell: {
    pad: 4, rad: 0, month: '#404040', name: '#000',
    draw(ctx, rect) { ctx.fillStyle = '#fff'; ctx.fillRect(rect.x, rect.y, rect.w, rect.h); bevel(ctx, rect, true); },
  },
});

const MAKERS = { polaroid, brutal, glass, bento, y2k };
// 고르는 목록. color 는 그 꾸밈을 골랐을 때 처음 보이는 색이다.
export const THEMES = [
  { id: 'polaroid', name: '폴라로이드', color: 'yellow' },
  { id: 'brutal', name: '네오브루탈리즘', color: 'yellow' },
  { id: 'glass', name: '글래스모피즘', color: 'purple' },
  { id: 'bento', name: '벤토 그리드', color: 'lime' },
  { id: 'y2k', name: 'Y2K 레트로', color: 'sky' },
];
export const COLORS = Object.entries(PALETTES).map(([id, p]) => ({ id, name: p.name, dot: p.main }));
const built = new Map();
export function themeById(id, color) {
  const def = THEMES.find((t) => t.id === id) || THEMES[0];
  const col = PALETTES[color] ? color : def.color;
  const key = `${def.id}/${col}`;
  if (!built.has(key)) built.set(key, MAKERS[def.id](PALETTES[col]));
  return built.get(key);
}
