// 시험용 가짜 사진첩(주소 끝에 ?demo 를 붙였을 때만 쓴다). 실제 정보는 하나도 쓰지 않는다.
// 사진 목록을 지어내 실제 사건 찾기와 문장 고르기를 그대로 거치게 한다. 사진 내용은 미리 붙여 두고, 그림은 색 면으로 그린다.
import { placeName } from './places.js';
import { LABELS } from './classify.js';

const labelOf = (key) => LABELS.find((l) => l[3] === key);

export function demoPhotos() {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const photos = [];
  let id = 0;
  const add = (m, d, h, min, lat, lon, key) => {
    const date = new Date(2026, m - 1, d, h, min, Math.floor(rnd() * 60));
    const jl = lat == null ? null : lat + (rnd() - 0.5) * 0.0008;
    const jo = lon == null ? null : lon + (rnd() - 0.5) * 0.0008;
    const l = labelOf(key);
    const n = id++;
    photos.push({
      id: `demo-${n}`, date, month: m, lat: jl, lon: jo, place: placeName(jl, jo), hasGps: jl != null,
      group: l[1], label: l[2], key: l[3], score: 0.5 + rnd() * 0.4,
      load: (size) => demoBlob(key, n, size),
    });
  };
  const HOME = [37.2636, 127.0286];
  // 집: 1년 내내 드문드문
  for (let doy = 0; doy < 365; doy++) {
    if (rnd() >= 0.45) continue;
    const d = new Date(2026, 0, 1 + doy);
    const k = ['cooking', 'pet', 'korean', 'portrait', 'coffee', 'sky'][Math.floor(rnd() * 6)];
    for (let i = 0; i < 1 + rnd() * 4; i++) add(d.getMonth() + 1, d.getDate(), 20, Math.floor(rnd() * 50), ...HOME, k);
  }
  // 일터: 평일 낮
  for (let doy = 0; doy < 365; doy += 3) {
    const d = new Date(2026, 0, 1 + doy);
    if (d.getDay() % 6 && rnd() < 0.5) add(d.getMonth() + 1, d.getDate(), 12, 10, 37.5704, 126.992, rnd() < 0.5 ? 'work' : 'korean');
  }
  // 음악 레슨: 3~11월 매주
  for (let doy = 60; doy < 330; doy += 7) {
    const d = new Date(2026, 0, 1 + doy);
    for (let i = 0; i < 2 + rnd() * 3; i++) add(d.getMonth() + 1, d.getDate(), 15, 10 + i * 5, 37.2472, 126.9866, rnd() < 0.7 ? 'music' : 'portrait');
  }
  // 꽃구경 5월 2일
  for (let i = 0; i < 70; i++) add(5, 2, 13 + Math.floor(i / 25), (i * 2) % 60, 37.2612, 126.9616, rnd() < 0.6 ? 'flowers' : rnd() < 0.5 ? 'group' : 'coffee');
  // 결혼식 6월 13일
  for (let i = 0; i < 48; i++) add(6, 13, 12 + Math.floor(i / 30), (i * 2) % 60, 37.5126, 127.0596, rnd() < 0.7 ? 'wedding' : rnd() < 0.5 ? 'group' : 'buffet');
  // 바다 여행 5월 23~25일
  for (const d of [23, 24, 25]) for (let i = 0; i < 40; i++) add(5, d, 9 + Math.floor(i / 5), (i * 7) % 60, 37.5247 + (d - 24) * 0.01, 129.1143, rnd() < 0.5 ? 'sea' : rnd() < 0.5 ? 'seafood' : 'group');
  // 공연 10월 18일
  for (let i = 0; i < 45; i++) add(10, 18, 19 + Math.floor(i / 30), (i * 2) % 60, 37.5207, 127.1214, rnd() < 0.7 ? 'concert' : 'portrait');
  // 해외여행 11월 6~9일
  for (const d of [6, 7, 8, 9]) for (let i = 0; i < 50; i++) add(11, d, 10 + Math.floor(i / 6), (i * 5) % 60, 34.6937, 135.5023, rnd() < 0.4 ? 'street' : rnd() < 0.5 ? 'noodles' : 'night');
  photos.sort((a, b) => a.date - b.date);
  return photos;
}

// 색 면으로 그린 가짜 사진. 종류마다 그림이 다르고, 같은 종류 안에서는 색이 조금씩 다르다.
const SCENES = {
  sea: ['#9bd4ff', '#2a6f97'], seafood: ['#fff1e6', '#c9184a'], flowers: ['#ffe5ec', '#fb6f92'], wedding: ['#f6f0e8', '#c9a86a'],
  concert: ['#1b1035', '#ff4fa3'], street: ['#e0e1dd', '#415a77'], night: ['#0d1b2a', '#ffd166'], noodles: ['#fff1e6', '#e07a1f'],
  music: ['#efe6da', '#3d2c1e'], sky: ['#bde0fe', '#ffffff'], cooking: ['#fdf0d5', '#d1603d'], korean: ['#fdf0d5', '#7a9e3a'],
};
async function demoBlob(key, n, size) {
  const s = Math.max(64, Math.min(size, 1080));
  const c = new OffscreenCanvas(s, s);
  const g = c.getContext('2d');
  g.scale(s / 900, s / 900);
  const [sky, ink] = SCENES[key] || ['#e9ecef', '#6c757d'];
  const grad = g.createLinearGradient(0, 0, 0, 900);
  grad.addColorStop(0, sky); grad.addColorStop(1, '#ffffff');
  g.fillStyle = grad; g.fillRect(0, 0, 900, 900);
  const shift = (n * 53) % 240;
  g.fillStyle = ink;
  if (key === 'sea' || key === 'sky') {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(260 + shift, 300, 100, 0, 7); g.fill();
    if (key === 'sea') { g.fillStyle = ink; g.fillRect(0, 520 + (shift % 90), 900, 400); }
  } else if (['seafood', 'noodles', 'cooking', 'korean'].includes(key)) {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(450, 470, 300, 0, 7); g.fill();
    g.fillStyle = ink; g.beginPath(); g.arc(450, 470, 150 + (shift % 80), 0, 7); g.fill();
  } else if (key === 'street' || key === 'night') {
    for (let x = 40; x < 900; x += 130) g.fillRect(x, 300 + ((x * 7 + shift * 3) % 300), 100, 900);
  } else if (key === 'concert') {
    for (let k = 0; k < 6; k++) { g.globalAlpha = 0.5; g.beginPath(); g.moveTo(150 * k + shift / 2, 0); g.lineTo(150 * k - 80, 900); g.lineTo(150 * k + 160, 900); g.fill(); }
    g.globalAlpha = 1;
  } else if (key === 'music') {
    for (let k = 0; k < 9; k++) g.fillRect(60 + k * 90, 500, 56, 320 - ((k * 37 + shift) % 120));
  } else if (key === 'wedding') {
    g.beginPath(); g.moveTo(450, 180 + (shift % 60)); g.lineTo(700, 820); g.lineTo(200, 820); g.fill();
  } else {
    for (let k = 0; k < 40; k++) { g.beginPath(); g.arc((k * 197 + shift) % 900, (k * 131) % 900, 34, 0, 7); g.fill(); }
  }
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
}
