// 카드 한 장을 1080×1350 캔버스에 그린다. 뼈대는 꾸밈과 상관없이 같고 와이어프레임을 따른다.
//   사건·자주 찍은 것 카드: 위에 사진 한 장, 아래에 기간 한 줄 + 제목 한 줄 + 설명 세 줄까지
//   올해 전체 카드: 위에 머리글 + 제목 + 설명, 아래에 사건 목록(사진·달·이름)
//   2027년 카드: 위에 사진 한 장, 아래에 머리글 + 제목 + 이어 갈 일(한 줄씩) + 포춘 쿠키 문장
import { W, H, u } from './layout.js';
import { fit, drawLines, photo, ensureFonts } from './draw.js';

const MAX_ROWS = 8;

// 카드 내용 → 글 상자에 들어갈 줄들
function blocksOf(m) {
  if (m.type === 'future') {
    const body = m.todos.map((t, i) => ({ kind: 'text', style: 'body', text: t, maxLines: 1, gap: i ? 3 : undefined }));
    body.push({ kind: 'text', style: 'body', text: m.fortune, maxLines: 3, gap: m.todos.length ? 6 : undefined });
    return { head: [line('period', m.caption), line('title', m.title)], body };
  }
  if (m.type === 'overview') return { head: [line('period', m.caption), line('title', m.title)], body: [line('body', m.body, 2)] };
  return { head: [line('period', m.period), line('title', m.title)], body: [line('body', m.body, 3)] };
}
const line = (style, text, maxLines = 1) => ({ kind: 'text', style, text: text || '', maxLines });

function layoutPanel(ctx, T, spec, items, width, model) {
  const ins = T.inset(spec.role, model).map(u);
  const innerW = width - ins[1] - ins[3];
  let h = 0;
  const laid = items.map((it, i) => {
    const gap = i ? u(it.gap ?? spec.gap) : 0;
    const st = T.type[it.style];
    const f = fit(ctx, it.text, innerW, {
      size: u(st.size), min: u(st.size * 0.76), weight: st.weight, family: st.family, lh: st.lh, maxLines: it.maxLines || 1,
    });
    const y = h + gap;
    h = y + f.height;
    return { y, f, color: st.color };
  });
  return { spec, ins, innerW, laid, h: ins[0] + h + ins[2] };
}

function drawPanel(ctx, T, p, rect, model) {
  T.panel(ctx, rect, p.spec.role, model);
  const x = rect.x + p.ins[3];
  const y0 = rect.y + p.ins[0];
  for (const l of p.laid) drawLines(ctx, l.f, x, y0 + l.y, l.color);
}

// 올해 전체 카드의 사건 목록. 칸마다 사진·달·이름. 찾은 사건이 많으면 칸을 작게, 아주 많으면 끝 칸에 남은 수를 쓴다.
function drawGrid(ctx, T, area, cells) {
  const rect = T.gridFrame ? T.gridFrame(ctx, area) : area;
  const n = cells.length;
  const cols = n <= 3 ? 1 : n <= 12 ? 2 : 3;
  const room = cols * MAX_ROWS;
  const shown = n > room ? cells.slice(0, room - 1) : cells;
  const rest = n - shown.length;
  const count = shown.length + (rest ? 1 : 0);
  const rows = Math.ceil(count / cols);
  const gap = u(T.gridFrame ? 5 : Math.min(T.gap, 10));
  const cw = (rect.w - gap * (cols - 1)) / cols;
  const ch = (rect.h - gap * (rows - 1)) / rows;
  const C = T.cell;
  const pad = u(C.pad);
  const small = rows > 6;
  const mSize = u(small ? 8.5 : 9.5);
  const nSize = u(small ? 10.5 : rows <= 2 ? 15 : 12);
  const mFont = { size: mSize, min: mSize * 0.8, weight: T.type.period.weight, family: T.type.period.family, lh: 1.3 };
  const nFont = { size: nSize, min: nSize * 0.7, weight: T.type.title.weight, family: T.type.title.family, lh: 1.3 };
  for (let i = 0; i < count; i++) {
    const cell = { x: rect.x + (i % cols) * (cw + gap), y: rect.y + Math.floor(i / cols) * (ch + gap), w: cw, h: ch };
    C.draw(ctx, cell);
    const inner = { x: cell.x + pad, y: cell.y + pad, w: cell.w - pad * 2, h: cell.h - pad * 2 };
    if (i >= shown.length) {
      const f = fit(ctx, `그 밖에 ${rest}가지`, inner.w, nFont);
      drawLines(ctx, f, inner.x, inner.y + (inner.h - f.height) / 2, C.name, 'center', inner.w);
      continue;
    }
    const c = shown[i];
    const textH = mSize * 1.3 + nSize * 1.3;
    const tall = ch >= cw * 0.75;
    let thumb, tx, ty, tw;
    if (tall) {
      const g = u(5);
      thumb = { x: inner.x, y: inner.y, w: inner.w, h: inner.h - textH - g - (C.pad ? 0 : u(2)) };
      tx = inner.x + (C.pad ? u(2) : 0); ty = thumb.y + thumb.h + g; tw = inner.w - (C.pad ? u(4) : 0);
    } else {
      const g = u(8);
      thumb = { x: inner.x, y: inner.y, w: Math.min(inner.h * 1.15, inner.w * 0.42), h: inner.h };
      tx = thumb.x + thumb.w + g; ty = inner.y + (inner.h - textH) / 2; tw = inner.w - thumb.w - g - u(2);
    }
    ctx.fillStyle = 'rgba(128,128,128,.25)'; ctx.fillRect(thumb.x, thumb.y, thumb.w, thumb.h);
    photo(ctx, c.bmp, thumb, { rad: u(C.rad) });
    drawLines(ctx, fit(ctx, c.month, tw, mFont), tx, ty, C.month);
    drawLines(ctx, fit(ctx, c.name, tw, nFont), tx, ty + mSize * 1.3, C.name);
  }
}

export async function renderCard(canvas, model, T) {
  await ensureFonts(T.fonts);
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingQuality = 'high';
  T.background(ctx, model);

  const [pt, pr, pb, pl] = T.pad.map(u);
  const gap = u(T.gap);
  const cw = W - pl - pr;
  const { head, body } = blocksOf(model);
  const groups = T.panels.length === 2 ? [head, body] : [[...head, ...body]];
  const panels = T.panels.map((spec, i) => layoutPanel(ctx, T, spec, groups[i], cw, model));

  const rects = [];
  let media;
  if (model.type === 'overview') {
    // 올해 전체 카드만 글이 위, 사건 목록이 아래
    let y = pt;
    panels.forEach((p, i) => { rects[i] = { x: pl, y, w: cw, h: p.h }; y += p.h + gap; });
    media = { x: pl, y, w: cw, h: H - pb - y };
  } else {
    let y = H - pb;
    for (let i = panels.length - 1; i >= 0; i--) {
      y -= panels[i].h;
      rects[i] = { x: pl, y, w: cw, h: panels[i].h };
      y -= gap;
    }
    media = { x: pl, y: pt, w: cw, h: y - pt };
  }
  if (model.cells?.length) drawGrid(ctx, T, media, model.cells);
  else T.photo(ctx, media, model.bmp, model);
  panels.forEach((p, i) => drawPanel(ctx, T, p, rects[i], model));
}
