// 캔버스에 그리는 공통 도구: 글자 줄바꿈·자동 축소, 사진 채우기, 둥근 상자, 흐림.
export const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
export const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

export const font = (size, weight = 700, family = FONT) => `${weight} ${size}px ${family}`;

// 띄어쓰기 단위로 줄을 나누고, 한 낱말이 너무 길면 글자 단위로 자른다.
export function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text || '').split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width <= maxW) { line = test; continue; }
      if (line) out.push(line);
      if (ctx.measureText(w).width <= maxW) { line = w; continue; }
      let piece = '';
      for (const ch of w) {
        if (ctx.measureText(piece + ch).width > maxW && piece) { out.push(piece); piece = ch; } else piece += ch;
      }
      line = piece;
    }
    out.push(line);
  }
  return out.filter((l, i, a) => l || (i > 0 && i < a.length - 1));
}

// 자리 안에 들어갈 때까지 글자를 줄인다.
export function text(ctx, str, rect, o = {}) {
  const {
    size = 40, min = Math.round(size * 0.6), weight = 700, family = FONT, color = '#111',
    lh = 1.32, maxLines = 99, align = 'left', valign = 'top', letter = 0,
  } = o;
  let s = size;
  let lines;
  for (;;) {
    ctx.font = font(s, weight, family);
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${letter}px`;
    lines = wrap(ctx, str, rect.w);
    const fits = lines.length <= maxLines && lines.length * s * lh <= rect.h + s * (lh - 1);
    if (fits || s <= min) break;
    s -= 2;
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > rect.w) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  const total = lines.length * s * lh - s * (lh - 1);
  let y = rect.y;
  if (valign === 'middle') y = rect.y + (rect.h - total) / 2;
  if (valign === 'bottom') y = rect.y + rect.h - total;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  const x = align === 'center' ? rect.x + rect.w / 2 : align === 'right' ? rect.x + rect.w : rect.x;
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * s * lh));
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  return { size: s, lines: lines.length, height: total };
}

export function rrect(ctx, x, y, w, h, rad = 0) {
  ctx.beginPath();
  if (rad > 0 && ctx.roundRect) ctx.roundRect(x, y, w, h, rad);
  else ctx.rect(x, y, w, h);
}

export function box(ctx, rect, { fill, stroke, lw = 0, rad = 0, shadow } = {}) {
  ctx.save();
  if (shadow) {
    if (shadow.hard) {
      rrect(ctx, rect.x + shadow.x, rect.y + shadow.y, rect.w, rect.h, rad);
      ctx.fillStyle = shadow.color;
      ctx.fill();
    } else {
      ctx.shadowColor = shadow.color; ctx.shadowBlur = shadow.blur; ctx.shadowOffsetY = shadow.y || 0;
    }
  }
  rrect(ctx, rect.x, rect.y, rect.w, rect.h, rad);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.shadowColor = 'transparent';
  if (stroke && lw) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
  ctx.restore();
}

// 사진을 자리에 꽉 차게(cover) 그린다.
export function photo(ctx, bmp, rect, { rad = 0, filter } = {}) {
  ctx.save();
  rrect(ctx, rect.x, rect.y, rect.w, rect.h, rad);
  ctx.clip();
  if (!bmp) { ctx.restore(); return; }
  const s = Math.max(rect.w / bmp.width, rect.h / bmp.height);
  const sw = rect.w / s, sh = rect.h / s;
  const sx = (bmp.width - sw) / 2, sy = (bmp.height - sh) * 0.4;
  let native = true;
  if (filter === 'gray') { ctx.filter = 'grayscale(1)'; native = ctx.filter === 'grayscale(1)'; }
  ctx.drawImage(bmp, sx, sy, sw, sh, rect.x, rect.y, rect.w, rect.h);
  ctx.filter = 'none';
  if (filter === 'gray' && !native) grayscaleRegion(ctx, rect);
  ctx.restore();
}

// ctx.filter 를 지원하지 않는 브라우저(일부 사파리)용 흑백 처리
function grayscaleRegion(ctx, rect) {
  try {
    const x = Math.round(rect.x), y = Math.round(rect.y), w = Math.round(rect.w), h = Math.round(rect.h);
    const img = ctx.getImageData(x, y, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      d[i] = d[i + 1] = d[i + 2] = g;
    }
    ctx.putImageData(img, x, y);
  } catch { /* 무시 */ }
}

// 크게 흐린 배경: 작게 줄였다 키우는 방식이라 모든 브라우저에서 같다.
export function blurred(bmp, w, h, factor = 28) {
  const small = document.createElement('canvas');
  small.width = Math.max(2, Math.round(w / factor));
  small.height = Math.max(2, Math.round(h / factor));
  const sctx = small.getContext('2d');
  const s = Math.max(small.width / bmp.width, small.height / bmp.height);
  sctx.drawImage(bmp, (small.width - bmp.width * s) / 2, (small.height - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
  const mid = document.createElement('canvas');
  mid.width = small.width * 4; mid.height = small.height * 4;
  const mctx = mid.getContext('2d');
  mctx.imageSmoothingQuality = 'high';
  mctx.drawImage(small, 0, 0, mid.width, mid.height);
  return mid;
}

export function inset(rect, p) {
  const [t, rgt, b, l] = Array.isArray(p) ? p : [p, p, p, p];
  return { x: rect.x + l, y: rect.y + t, w: rect.w - l - rgt, h: rect.h - t - b };
}

export function splitV(rect, topH, gap = 0) {
  return [
    { x: rect.x, y: rect.y, w: rect.w, h: topH },
    { x: rect.x, y: rect.y + topH + gap, w: rect.w, h: rect.h - topH - gap },
  ];
}

// 자리 너비에 맞춰 줄을 나누고 높이를 잰다(그리지 않는다). 한 줄짜리는 넘치면 글자를 줄이고, 그래도 넘치면 말줄임.
export function fit(ctx, str, w, o = {}) {
  const { size = 40, min = Math.round(size * 0.72), weight = 400, family = FONT, lh = 1.2, maxLines = 1 } = o;
  let s = size;
  let lines;
  for (;;) {
    ctx.font = font(s, weight, family);
    lines = wrap(ctx, str, w);
    if (lines.length <= maxLines || s <= min) break;
    s -= 1;
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > w) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return { lines, size: s, weight, family, lh, height: Math.max(1, lines.length) * s * lh };
}

// fit() 이 잰 줄을 그린다. 줄 상자 가운데에 글자를 놓는다.
export function drawLines(ctx, laid, x, y, color, align = 'left', w = 0) {
  ctx.font = font(laid.size, laid.weight, laid.family);
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  const step = laid.size * laid.lh;
  const tx = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
  laid.lines.forEach((l, i) => ctx.fillText(l, tx, y + i * step + step / 2));
}

// 꾸밈이 쓰는 폰트를 그리기 전에 불러온다. fonts: [[이름, 굵기], …]
export async function ensureFonts(fonts, sampleText) {
  if (!document.fonts?.load) return;
  await Promise.all(fonts.map(([family, weight]) => document.fonts.load(`${weight} 40px "${family}"`, sampleText || '가').catch(() => {})));
}
