// 화면 흐름. 모든 상태는 변수 S 하나에만 있고, localStorage·쿠키·서버 어디에도 쓰지 않는다.
import { readPhotos, analyzePhotos, bitmapFor, clearBitmaps, smallBlob, foundList } from './photos.js';
import { computeSaju } from './saju.js';
import { composeCards, composeEpisode, loadLibrary, newPicker, KINDS } from './compose.js';
import { renderCard } from './cards/render.js';
import { THEMES, COLORS, themeById } from './cards/themes.js';
import { coverFor } from './episodes.js';

// 안드로이드 앱(Capacitor) 안이면 사진첩 전체 읽기·저장·공유를 앱 기능으로 한다
const NATIVE = !!(window.Capacitor?.isNativePlatform?.() || window.androidBridge);
const N = NATIVE ? await import('./native.js') : null;
// 주소 끝에 ?demo 를 붙이면 지어낸 사진첩으로 모든 화면을 돌려 볼 수 있다
const DEMO = new URLSearchParams(location.search).has('demo');
const D = DEMO ? await import('./demo.js') : null;
const DIR_OK = 'webkitdirectory' in HTMLInputElement.prototype;
const YEAR = 2026;

let S = freshState();
function freshState() {
  return {
    photos: [], recap: null, readDone: false, readNote: '', denied: false,
    saju: null, todos: [], lib: null, pick: null,
    models: [], masters: [], thumbs: [], theme: THEMES[0].id, color: null,
    pages: [], page: 0, editing: -1, draft: null, kindPick: null, photoPick: null, sheetCleanup: null,
  };
}

const $ = (sel) => document.querySelector(sel);
const num = (n) => Number(n).toLocaleString('ko-KR');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'data') Object.assign(e.dataset, v);
    else e.setAttribute(k, v);
  }
  e.append(...kids.filter((x) => x != null));
  return e;
}
const icon = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#${id}`); s.append(u); return s; };

// ───────── 화면 옮기기와 뒤로 가기
const screens = [...document.querySelectorAll('.screen')];
let current = 'start';
let armed = false;
function go(name) {
  current = name;
  for (const s of screens) s.hidden = s.dataset.screen !== name;
  const c = document.querySelector(`[data-screen="${name}"] .body`);
  if (c) c.scrollTop = 0;
  if (!NATIVE && name !== 'start' && !armed) arm();
}
// 뒤로 가기. 앱에서는 MainActivity 가 __yearecapBack 을 부른다. 웹에서는 방문 기록에 한 칸을 끼워 두고, 뒤로 가기로 그 칸이 빠지면 화면에 맞는 일을 한 뒤 다시 끼운다.
// onBack 은 할 일을 했으면 true 를 돌려준다. false 를 돌려주면 앱은 뒤로 물러나고(백그라운드), 웹은 페이지를 떠난다.
function arm() { history.pushState({ yearecap: 1 }, ''); armed = true; }
window.addEventListener('popstate', () => {
  armed = false;
  if (!onBack()) return history.back();
  if (current !== 'start') arm();
});
window.__yearecapBack = () => onBack();
function onBack() {
  if (overlay) { closeOverlay(); return true; }
  switch (current) {
    case 'intro': go('start'); return true;
    case 'prep': go('reading'); return true;
    case 'recap': go('gallery'); return true;     // 리캡 보기에서 뒤로 가면 모아 보기
    case 'gallery': openOverlay('endDialog'); return true;
    case 'edit': go('gallery'); return true;
    case 'done': restart(); return true;
    default: return exitGuard();                  // 시작, 사진 읽는 중, 카드 그리는 중: 앱 안에서 돌아갈 곳이 없다
  }
}
// 돌아갈 곳이 없는 화면에서는 첫 번째 뒤로 가기를 막고 알린다. 2초 안에 한 번 더 누르면 앱이 뒤로 물러난다.
let exitAt = 0;
function exitGuard() {
  if (Date.now() - exitAt < 2000) { exitAt = 0; return false; }
  exitAt = Date.now();
  toast(NATIVE ? '뒤로 가기를 한 번 더 누르면 앱에서 나가요' : '뒤로 가기를 한 번 더 누르면 이 페이지에서 나가요', false, 2000);
  return true;
}

let toastTimer = 0;
function toast(msg, check = false, ms = 2600) {
  const t = $('#toast');
  t.querySelector('svg').toggleAttribute('hidden', !check);
  t.querySelector('span').textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

let overlay = null;
function openOverlay(id) {
  overlay = id;
  $('#scrim').hidden = false;
  $(`#${id}`).hidden = false;
}
function closeOverlay() {
  if (!overlay) return;
  $(`#${overlay}`).hidden = true;
  $('#scrim').hidden = true;
  overlay = null;
  S.sheetCleanup?.();
  S.sheetCleanup = null;
}
$('#scrim').addEventListener('click', closeOverlay);

// ───────── YR-0101-02 사진 읽기 안내
function setupIntro(denied = false) {
  S.denied = denied;
  const web = !NATIVE && !DEMO;
  $('#introAsk').hidden = denied;
  $('#introDenied').hidden = !denied;
  $('#readBtn').hidden = denied || web;
  $('#folderBtn').hidden = !web || !DIR_OK;
  $('#filesBtn').hidden = !web;
  $('#filesBtn').className = web && !DIR_OK ? 'btn primary' : 'btn secondary';
  $('#webNote').hidden = !web || !DIR_OK;
  $('#introCta').hidden = denied;
}
for (const id of ['#folderInput', '#filesInput']) {
  $(id).addEventListener('change', (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length) startReading(files);
  });
}
// 설정에서 사진 접근을 허용하고 돌아오면 안내 화면을 처음 모습으로 돌린다
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || current !== 'intro' || !S.denied || !N) return;
  if (await N.photoAllowed().catch(() => false)) setupIntro(false);
});

// ───────── YR-0201-01 사진 읽는 중
const READ_STEPS = {
  1: { step: '1단계', title: '2026년에 찍은 사진을\n모으고 있어요', lead: '카메라로 찍은 사진만 골라요.\n화면 캡처와 내려받은 그림은 빼요.' },
  2: { step: '2단계', title: '사진을 읽는 도구를\n받고 있어요', lead: '도구를 받아야 인터넷 없이\n이 디바이스 안에서 사진을 읽을 수 있어요.' },
  3: { step: '3단계', title: '사진 내용을\n읽고 있어요', lead: '' },
};
function setText(sel, text) { const e = $(sel); if (e.textContent !== text) e.textContent = text; }
function onProgress(p) {
  const st = READ_STEPS[p.step];
  setText('#rdStep', st.step);
  setText('#rdTitle', st.title);
  setText('#rdLead', st.lead);
  $('#rdLead').hidden = !st.lead;
  $('#rdSummary').hidden = p.step !== 2;
  $('#rdFound').hidden = p.step !== 3 || !p.found?.length;
  $('#rdPrep').hidden = p.step !== 3;
  let ratio = null;
  let count = '';
  let left = '';
  if (p.step === 1) {
    count = '사진첩을 살펴보는 중';
    if (p.total) ratio = p.done / p.total;
  } else if (p.step === 2) {
    const mb = (b) => Math.round(b / 1048576);
    if (p.total) { ratio = p.loaded / p.total; count = `${mb(p.total)}MB 가운데 ${mb(p.loaded)}MB`; } else count = '도구를 준비하는 중';
  } else {
    ratio = p.total ? p.done / p.total : 0;
    count = `${num(p.total)}장 가운데 ${num(p.done)}장`;
    if (p.secondsLeft != null && p.done < p.total) left = p.secondsLeft < 60 ? '1분 안에 끝나요' : `${Math.round(p.secondsLeft / 60)}분쯤 남았어요`;
    showFound(p.found || []);
  }
  $('#rdTrack').classList.toggle('wait', ratio == null);
  $('#rdFill').style.width = ratio == null ? '' : `${Math.round(ratio * 100)}%`;
  setText('#rdCount', count);
  setText('#rdPct', ratio == null ? '' : `${Math.round(ratio * 100)}%`);
  setText('#rdLeft', left);
}

// 「지금까지 찾은 것」: 사진 한 장, 이름, 기간, 장수. 목록이 바뀌었을 때만 다시 그리고, 작은 사진은 한 번 만든 것을 다시 쓴다.
const foundUrls = new Map();
let foundSig = '';
function foundThumb(photo) {
  const box = el('i', { class: 'ph' });
  if (!photo) return box;
  const key = photo.file || photo.id;
  if (!foundUrls.has(key)) foundUrls.set(key, smallBlob(photo, 160).then((b) => URL.createObjectURL(b)).catch(() => null));
  const made = foundUrls.get(key);
  made.then((url) => { if (url && foundUrls.get(key) === made) box.append(el('img', { src: url, alt: '' })); });
  return box;
}
function showFound(found) {
  const sig = found.map((f) => `${f.name}/${f.period}/${f.n}`).join('|');
  if (sig === foundSig) return;
  foundSig = sig;
  $('#rdFoundList').replaceChildren(...found.map((f) => el('li', {}, foundThumb(f.photo),
    el('div', {}, el('b', { text: f.name }), el('span', { text: f.period }), el('em', { text: `${num(f.n)}장` })))));
}
function clearFound() {
  $('#rdFoundList').replaceChildren();
  const made = [...foundUrls.values()];
  foundUrls.clear();
  foundSig = '';
  for (const p of made) p.then((url) => url && URL.revokeObjectURL(url));
}

// 읽는 도중에 끝내면 readRun 이 바뀌고, 앞서 돌던 읽기는 다음 묶음에서 멈춘 뒤 아무것도 남기지 않는다.
let readRun = 0;
async function startReading(files) {
  const run = ++readRun;
  const stopped = () => run !== readRun;
  const report = (p) => { if (!stopped()) onProgress(p); };
  S.readDone = false;
  S.readNote = '';
  S.recap = null;
  clearBitmaps();
  clearFound();
  $('#rdWork').hidden = false;
  $('#rdDone').hidden = true;
  $('#dnCta').hidden = true;
  onProgress({ step: 1 });
  go('reading');
  refreshPrepBtn();
  let photos;
  try {
    if (DEMO) { photos = D.demoPhotos(); await sleep(500); }
    else if (NATIVE) photos = (await N.readAllPhotos(YEAR, report)).photos;
    else photos = await readPhotos(files, report);
  } catch (e) {
    if (stopped()) return;
    if (e.code === 'denied') { setupIntro(true); go('intro'); return; }
    console.error(e);
    toast('사진첩을 읽지 못했어요. 다시 해 주세요.');
    go('intro');
    return;
  }
  if (stopped()) return;
  S.photos = photos;
  if (!photos.length) return showDone();
  setText('#rdPhotos', `${num(photos.length)}장`);
  setText('#rdDays', `${num(new Set(photos.map((p) => p.date.toDateString())).size)}일`);
  onProgress({ step: 2, loaded: 0, total: 0 });
  let recap;
  let note = '';
  try {
    recap = DEMO ? await demoReading(photos, stopped) : await analyzePhotos(photos, { classify: true, stopped }, report);
  } catch (e) {
    if (stopped()) return;
    // 도구를 받지 못했거나 사진을 열지 못하면 날짜와 장소만으로 찾는다
    console.error(e);
    note = ' 사진 내용은 읽지 못해서 날짜와 장소만으로 찾았어요.';
    for (const p of photos) Object.assign(p, { group: null, label: null, key: null, score: 0 });
    recap = await analyzePhotos(photos, { classify: false });
  }
  if (stopped() || !recap) return;
  S.recap = recap;
  S.readNote = note;
  showDone();
}

// 시험 모드: 실제 사건 찾기는 그대로 돌리고, 기다리는 화면만 빠르게 흉내 낸다
async function demoReading(photos, stopped) {
  for (let k = 1; k <= 5; k++) { onProgress({ step: 2, loaded: k * 10.6 * 1048576, total: 53 * 1048576 }); await sleep(160); if (stopped()) return null; }
  const recap = await analyzePhotos(photos, { classify: false });
  const found = foundList(recap.episodes);
  for (let k = 1; k <= 9; k++) {
    if (stopped()) return null;
    onProgress({ step: 3, done: k * 50, total: 450, found: found.slice(0, Math.ceil((found.length * k) / 9)), secondsLeft: (9 - k) * 20 });
    await sleep(260);
  }
  return recap;
}

function showDone() {
  S.readDone = true;
  const eps = S.recap?.episodes || [];
  const n = S.photos.length;
  $('#rdWork').hidden = true;
  $('#rdDone').hidden = false;
  $('#dnCta').hidden = false;
  $('#dnFound').hidden = !eps.length;
  setText('#dnBtn', n ? '다음' : '처음으로');
  if (!n) {
    setText('#dnStep', '');
    setText('#dnTitle', '2026년에 찍은 사진이\n없어요');
    setText('#dnLead', '카메라로 직접 찍은 사진만 읽어요. 화면 캡처와 내려받은 그림은 읽지 않아요.');
  } else if (!eps.length) {
    setText('#dnStep', '다 읽었어요');
    setText('#dnTitle', '이벤트를 찾기에는\n사진이 적어요');
    setText('#dnLead', `2026년에 직접 찍은 사진은 ${num(n)}장이에요. 올해 전체 카드와 2027년 카드 두 장만 만들어요.`);
  } else {
    // 찾은 수는 모두 세고, 카드로 만드는 수가 그보다 적으면 따로 알린다
    const all = S.recap.all || eps;
    const k = (...kinds) => all.filter((e) => kinds.includes(e.kind)).length;
    const cut = all.length > eps.length ? ` 이 가운데 ${num(eps.length)}가지를 카드로 만들어요.` : '';
    setText('#dnStep', '다 읽었어요');
    setText('#dnTitle', `2026년에서\n${num(all.length)}가지 이벤트를 찾았어요`);
    setText('#dnLead', `사진 ${num(n)}장을 읽었어요.${cut}${S.readNote}`);
    const rows = [['여행', k('trip'), '번'], ['나들이', k('outing'), '번'], ['꾸준히 한 일', k('routine', 'habit'), '가지']].filter((r) => r[1]);
    $('#dnFoundList').replaceChildren(...rows.map(([name, c, unit]) => el('div', {}, el('dt', { text: name }), el('dd', { text: `${num(c)}${unit}` }))));
  }
  refreshPrepBtn();
}

// ───────── YR-0301-01 2027년 카드 준비
function prepFilled() { return !!($('#bY').value || $('#bM').value || $('#bD').value || $('#todoInput').value.trim()); }
function refreshPrepBtn() {
  setText('#prepBtn', !S.readDone ? '사진 읽기로 돌아가기' : prepFilled() ? '리캡 보기' : '건너뛰고 리캡 보기');
}
for (const id of ['#bY', '#bM', '#bD', '#todoInput']) $(id).addEventListener('input', refreshPrepBtn);
for (const id of ['#bY', '#bM', '#bD']) $(id).addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, ''); birthHelp(false); });
$('#todoInput').addEventListener('input', (e) => setText('#todoCount', `${e.target.value.length}/200`));
function birthHelp(error) {
  const h = $('#birthHelp');
  h.classList.toggle('error', error);
  h.textContent = error ? '생일을 다시 확인해 주세요. 태어난 해, 달, 날을 숫자로 써요.' : '생일은 사주 분석을 위해 사용해요. 개인정보는 저장하지 않아요.';
}
function onPrepDone() {
  if (!S.readDone) return go('reading');
  const [ys, ms, ds] = ['#bY', '#bM', '#bD'].map((id) => $(id).value);
  S.saju = null;
  if (ys || ms || ds) {
    const [y, m, d] = [+ys, +ms, +ds];
    const ok = y >= 1900 && y <= YEAR && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate();
    if (!ok) return birthHelp(true);
    S.saju = computeSaju(y, m, d, null);
  }
  S.todos = $('#todoInput').value.split(/[\n,]/).map((s) => s.trim()).filter(Boolean).slice(0, 3);
  buildCards();
}

// ───────── YR-0401-01 카드 그리는 중
function drawProgress(done, total) {
  $('#drFill').style.width = `${Math.round((done / total) * 100)}%`;
  setText('#drCount', `${num(total)}장 가운데 ${num(done)}장`);
  setText('#drPct', `${Math.round((done / total) * 100)}%`);
}
async function safeBitmap(photo) {
  if (!photo) return null;
  try { return await bitmapFor(photo); } catch (e) { console.warn('사진을 열지 못함', e); return null; }
}
// 지금 고른 꾸밈과 색. 색을 직접 고르기 전에는 그 꾸밈의 처음 색을 쓴다.
const nowColor = () => S.color || THEMES.find((t) => t.id === S.theme).color;
const nowTheme = () => themeById(S.theme, nowColor());
async function renderModel(i) {
  const m = S.models[i];
  if (m.type === 'overview') m.cells = S.models.filter((x) => x.type === 'episode').map((x) => ({ bmp: x.bmp, month: x.month, name: x.name }));
  await renderCard(S.masters[i], m, nowTheme());
}

async function buildCards() {
  go('drawing');
  try {
    const R = S.recap;
    const seed = Date.now();
    S.lib = await loadLibrary();
    S.pick = newPicker(seed + 1);
    const cards = await composeCards({ recap: R, todos: S.todos, saju: S.saju, seed });
    const models = [{ type: 'overview', label: '2026년 전체', caption: cards.overview.caption, title: cards.overview.headline, body: cards.overview.body, photoRef: R.overviewReps[0] }];
    R.episodes.forEach((e, i) => models.push({ type: 'episode', editable: true, ep: e, ...cards.episodes[i], photoRef: e.reps[0] || e.photos[0] }));
    if (R.episodes.length) models.push({ type: 'timeuse', label: '2026년에 자주 찍은 것', ...cards.timeuse, photoRef: R.timeuseReps[0] });
    models.push({ type: 'future', label: '2027년 포춘 쿠키', ...cards.future, photoRef: R.futureRep });
    S.models = models;
    S.masters = models.map(() => document.createElement('canvas'));
    const total = models.length;
    drawProgress(0, total);
    for (const m of models) m.bmp = await safeBitmap(m.photoRef);
    // 올해 전체 카드는 사건 카드의 사진을 쓰므로 맨 뒤에 그린다
    let done = 0;
    for (let i = 1; i < total; i++) { await renderModel(i); drawProgress(++done, total); await sleep(0); }
    await renderModel(0);
    drawProgress(total, total);
    buildGallery();
    buildPages();
    await sleep(250);
    go('recap');
    showPage(0);
  } catch (e) {
    console.error(e);
    toast('카드를 그리지 못했어요. 다시 해 주세요.');
    go('prep');
  }
}

// ───────── YR-0401-02 리캡 보기
const DAYS_KO = ['', '하루', '이틀', '사흘', '나흘', '닷새', '엿새', '이레', '여드레', '아흐레', '열흘'];
function buildPages() {
  const P = [{ t: 'open' }];
  S.models.forEach((m, i) => {
    if (m.type === 'episode' && (m.kind === 'trip' || m.kind === 'outing')) P.push({ t: 'teaser', i });
    if (m.type === 'future') P.push({ t: 'cookie' });
    P.push({ t: 'card', i });
  });
  P.push({ t: 'last' });
  S.pages = P;
  S.page = 0;
  $('#segs').replaceChildren(...P.map(() => el('i')));
}
function mirror(i, size = 1080, cls = 'card-canvas') {
  const c = el('canvas', { class: cls, width: size, height: size * 1.25 });
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(S.masters[i], 0, 0, c.width, c.height);
  return c;
}
function buildPage(n) {
  const p = S.pages[n];
  const page = el('div', { class: 'page' });
  if (p.t === 'open') {
    const st = S.recap.stats;
    page.append(
      el('div', { class: 'middle' },
        el('p', { class: 'caption', text: String(YEAR) }),
        el('h1', { class: 'display', text: '나의 2026년' }),
        el('p', { class: 'body1', text: `사진 ${num(st.photos)}장, 사진을 찍은 날 ${num(st.daysWith)}일` })),
      el('p', { class: 'caption hint', text: '옆으로 밀거나 화면 양쪽을 눌러 장을 넘겨요' }),
    );
  } else if (p.t === 'teaser') {
    const t = S.models[p.i].teaser;
    page.append(
      el('div', { class: 'middle' },
        el('p', { class: 'caption', text: `${t.m}월` }),
        el('h1', { text: `${DAYS_KO[t.days] || `${t.days}일`} 동안\n사진을 ${t.n}장 찍었어요` }),
        el('p', { class: 'body1', text: '어디에 다녀왔을까요?' })),
      el('button', { class: 'btn primary', data: { action: 'nextPage' }, text: '확인하기' }),
    );
  } else if (p.t === 'cookie') {
    page.classList.add('cookie');
    page.append(
      el('button', { class: 'cookie-btn', data: { action: 'nextPage' }, 'aria-label': '포춘 쿠키 열기' }, el('img', { src: 'assets/cookie.svg', alt: '', draggable: 'false' })),
      el('h1', { text: '2027년 포춘 쿠키가\n도착했어요' }),
      el('p', { class: 'body1', text: '쿠키를 눌러 열어 보세요' }),
    );
  } else if (p.t === 'card') {
    page.classList.add('card-page');
    page.append(
      mirror(p.i),
      el('div', { class: 'pair' },
        el('button', { class: 'btn secondary mid', data: { action: 'saveCard' }, text: '저장' }),
        el('button', { class: 'btn secondary mid', data: { action: 'shareCard' }, text: '공유' })),
    );
  } else {
    page.append(
      el('h1', { text: `카드 ${num(S.models.length)}장이\n준비됐어요` }),
      el('p', { class: 'body2', text: '모아 보기에서 사진과 글을 고치고 꾸밈을 바꿀 수 있어요.' }),
      el('div', { class: 'mini' }, ...S.models.slice(0, 8).map((_, i) => mirror(i, 216, ''))),
      el('div', { class: 'stack' },
        el('button', { class: 'btn primary', data: { action: 'toGallery' }, text: '카드 모아 보기' }),
        el('button', { class: 'btn text', data: { action: 'replay' }, text: '처음부터 다시 보기' })),
    );
  }
  return page;
}

// 장 넘기기. dir 이 1 이면 다음 장이 오른쪽에서, -1 이면 앞 장이 왼쪽에서 밀려 들어온다. 0 이면 바로 바꾼다.
// 손가락으로 밀던 중이면 fromX(지금까지 민 거리)에서 이어서 움직이고, 미는 동안 만들어 둔 장(ready)을 그대로 쓴다.
const story = $('#story');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const slideOpt = () => ({ duration: still.matches ? 1 : 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
const shift = (x) => `translateX(${x}px)`;
let pageEl = null;
let sliding = null;
function endSlide() {
  if (!sliding) return;
  const { anims, gone } = sliding;
  sliding = null;
  anims.forEach((a) => a.cancel());
  gone.remove();
}
function slide(moves, gone) {
  const anims = moves.map(([node, from, to]) => { node.style.transform = to ? shift(to) : ''; return node.animate([{ transform: shift(from) }, { transform: shift(to) }], slideOpt()); });
  const mine = sliding = { anims, gone };
  anims[0].finished.then(() => { if (sliding === mine) endSlide(); }).catch(() => {});
}
function turnTo(n, dir = 0, fromX = 0, ready = null) {
  n = Math.max(0, Math.min(n, S.pages.length - 1));
  endSlide();
  if (n === S.page && pageEl?.isConnected) { ready?.remove(); return; }
  const old = pageEl?.isConnected ? pageEl : null;
  const next = ready || buildPage(n);
  S.page = n;
  [...$('#segs').children].forEach((s, k) => s.classList.toggle('on', k <= n));
  pageEl = next;
  if (!dir || !old) { next.style.transform = ''; story.replaceChildren(next); return; }
  if (!next.isConnected) story.append(next);
  const w = story.clientWidth;
  slide([[next, fromX + dir * w, 0], [old, fromX, -dir * w]], old);
}
const showPage = (n) => { pageEl = null; turnTo(n); };

// 누르기: 오른쪽 절반은 다음 장, 왼쪽 절반은 앞 장
let dragEndedAt = 0;
story.addEventListener('click', (e) => {
  if (e.target.closest('button') || performance.now() - dragEndedAt < 350) return;
  const r = story.getBoundingClientRect();
  const dir = e.clientX - r.left > r.width / 2 ? 1 : -1;
  turnTo(S.page + dir, dir);
});
// 밀기: 손가락을 따라 지금 장과 옆 장이 함께 움직인다. 화면 너비의 5분의 1을 넘기거나 빠르게 밀면 넘어가고, 아니면 제자리로 돌아온다.
let drag = null;
story.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button') || !pageEl || !e.isPrimary) return;
  endSlide();
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, on: false, dir: 0, dx: 0, peer: null };
});
story.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (!drag.on) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
    drag.on = true;
    story.setPointerCapture(e.pointerId);
  }
  const dir = dx < 0 ? 1 : -1;
  const w = story.clientWidth;
  if (dir !== drag.dir) {
    drag.peer?.remove();
    const n = S.page + dir;
    drag.peer = n >= 0 && n < S.pages.length ? buildPage(n) : null;
    drag.dir = dir;
    if (drag.peer) story.append(drag.peer);
  }
  drag.dx = drag.peer ? dx : dx * 0.25;   // 더 넘길 장이 없으면 조금만 따라온다
  pageEl.style.transform = shift(drag.dx);
  if (drag.peer) drag.peer.style.transform = shift(drag.dx + dir * w);
});
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (!d.on) return;
  dragEndedAt = performance.now();
  const w = story.clientWidth;
  const fast = Math.abs(d.dx) / Math.max(1, e.timeStamp - d.t) > 0.45;
  const go = e.type === 'pointerup' && d.peer && (Math.abs(d.dx) > w / 5 || (fast && Math.abs(d.dx) > 24));
  if (go) return turnTo(S.page + d.dir, d.dir, d.dx, d.peer);
  // 제자리로
  const moves = [[pageEl, d.dx, 0]];
  if (d.peer) moves.push([d.peer, d.dx + d.dir * w, d.dir * w]);
  slide(moves, d.peer || document.createComment(''));
}
story.addEventListener('pointerup', endDrag);
story.addEventListener('pointercancel', endDrag);

// ───────── YR-0501-01 모아 보기
// 카드 아래 이름표: 사건 카드는 달과 이름, 나머지는 카드 이름
const labelOf = (m) => (m.type === 'episode' ? `${m.month} ${m.name}` : m.label);
function buildGallery() {
  const bar = $('#themeBar');
  bar.replaceChildren(...THEMES.map((t) => el('button', { class: 'chip', data: { action: 'theme', theme: t.id } }, icon('i-check'), t.name)));
  $('#colorBar').replaceChildren(...COLORS.map((c) => {
    const dot = el('i', { class: 'dot' });
    dot.style.background = c.dot;
    return el('button', { class: 'chip', data: { action: 'color', color: c.id } }, icon('i-check'), dot, c.name);
  }));
  markStyle();
  S.thumbs = S.models.map(() => el('canvas', { width: 432, height: 540 }));
  $('#thumbs').replaceChildren(...S.models.map((m, i) => el('button', { class: 'thumb', data: { action: 'openCard', i } },
    S.thumbs[i],
    m.editable ? el('i', { class: 'badge', 'aria-label': '고칠 수 있는 카드' }, icon('i-edit')) : null,
    el('span', { text: labelOf(m) }))));
  S.models.forEach((_, i) => paintThumb(i));
  setText('#saveAllBtn', `${num(S.models.length)}장 모두 저장`);
}
function paintThumb(i) {
  const c = S.thumbs[i];
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(S.masters[i], 0, 0, c.width, c.height);
  c.parentElement?.querySelector('span')?.replaceChildren(labelOf(S.models[i]));
}
function markStyle() {
  for (const b of $('#themeBar').children) b.setAttribute('aria-pressed', String(b.dataset.theme === S.theme));
  for (const b of $('#colorBar').children) b.setAttribute('aria-pressed', String(b.dataset.color === nowColor()));
}
// 꾸밈이나 색을 바꾸면 모든 카드를 다시 그린다. 색을 직접 고른 뒤에는 꾸밈을 바꿔도 그 색이 남는다.
let renderToken = 0;
async function restyle({ theme = S.theme, color = S.color }) {
  if (theme === S.theme && color === S.color) return;
  S.theme = theme;
  S.color = color;
  markStyle();
  const token = ++renderToken;
  $('#saveAllBtn').disabled = true;
  // 사건 카드부터 다시 그리고, 그 사진을 쓰는 올해 전체 카드는 맨 뒤에 그린다
  for (const i of [...S.models.keys()].slice(1).concat(0)) {
    if (token !== renderToken) return;
    await renderModel(i);
    paintThumb(i);
    await sleep(0);
  }
  $('#saveAllBtn').disabled = false;
}

// 저장과 공유
function fileOf(canvas, i) {
  const name = `yearecap-${YEAR}-${String(i + 1).padStart(2, '0')}-${S.theme}-${nowColor()}.png`;
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(new File([b], name, { type: 'image/png' })) : rej(new Error('그림을 만들지 못했어요'))), 'image/png'));
}
function download(file) {
  const url = URL.createObjectURL(file);
  const a = el('a', { href: url, download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function shownCard() {
  if (current === 'edit') return [$('#edCanvas'), S.editing];
  const i = S.pages[S.page].i;
  return [S.masters[i], i];
}
async function onSaveCard(btn) {
  btn.disabled = true;
  try {
    const file = await fileOf(...shownCard());
    if (NATIVE) { await N.saveImages([file]); toast('갤러리에 저장했어요', true); } else { download(file); toast('카드를 내려받았어요', true); }
  } catch (e) { console.error(e); toast('저장하지 못했어요. 다시 해 주세요.'); }
  btn.disabled = false;
}
async function onShareCard(btn) {
  btn.disabled = true;
  try {
    const file = await fileOf(...shownCard());
    if (NATIVE) await N.shareImages([file]);
    else if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else { download(file); toast('이 브라우저에서는 공유할 수 없어서 내려받았어요'); }
  } catch (e) { if (e.name !== 'AbortError') { console.error(e); toast('공유하지 못했어요. 다시 해 주세요.'); } }
  btn.disabled = false;
}
// 저장하는 동안에는 단추가 꺼지고 그 안에 몇 장째인지 쓴다
async function onSaveAll(btn) {
  const total = S.models.length;
  const label = btn.textContent;
  btn.disabled = true;
  try {
    for (let i = 0; i < total; i++) {
      btn.textContent = `${num(total)}장 가운데 ${num(i + 1)}장 저장하는 중`;
      const file = await fileOf(S.masters[i], i);
      if (NATIVE) await N.saveImages([file]); else { download(file); await sleep(350); }
    }
    toast(NATIVE ? `갤러리에 ${num(total)}장을 저장했어요` : `카드 ${num(total)}장을 내려받았어요`, true);
  } catch (e) { console.error(e); toast('저장하지 못했어요. 다시 해 주세요.'); }
  btn.textContent = label;
  btn.disabled = false;
}

// ───────── YR-0501-02 카드 고치기(사건 카드만 고칠 수 있다. 다른 카드는 보고 저장만 한다)
function openCard(i) {
  const m = S.models[i];
  S.editing = i;
  S.draft = m.editable ? { kind: m.kind, subtype: m.subtype, customName: m.customName || null, name: m.name, title: m.title, body: m.body, period: m.period, month: m.month, photoRef: m.photoRef, bmp: m.bmp, photoPicked: !!m.photoPicked } : null;
  setText('#edHead', m.editable ? '카드 고치기' : m.label);
  $('#edForm').hidden = !m.editable;
  $('#edFoot').hidden = !m.editable;
  if (m.editable) fillForm();
  go('edit');
  paintPreview();
}
function fillForm() {
  const d = S.draft;
  setText('#edKind', d.name);
  $('#edTitle').value = d.title;
  $('#edBody').value = d.body;
  setText('#edBodyCount', `${d.body.length}/75`);
}
$('#edBody').addEventListener('input', (e) => setText('#edBodyCount', `${e.target.value.length}/75`));
async function paintPreview() {
  const m = S.models[S.editing];
  await renderCard($('#edCanvas'), S.draft ? { ...m, ...S.draft } : m, nowTheme());
}
async function onApplyEdit(btn) {
  const i = S.editing;
  const m = S.models[i];
  const d = S.draft;
  d.title = $('#edTitle').value.trim() || d.title;
  d.body = $('#edBody').value.trim() || d.body;
  btn.disabled = true;
  Object.assign(m, d);
  await renderModel(i);
  await renderModel(0);
  paintThumb(i);
  paintThumb(0);
  fillForm();
  await paintPreview();
  btn.disabled = false;
  toast('고친 내용을 반영했어요', true);
}

// P01 종류 바꾸기: 고르면 그 종류의 문장으로 제목과 설명을 다시 쓴다. 「기타」는 시트 안에서 바로 이름을 쓴다.
function kindOptions(kind) {
  const family = kind === 'trip' || kind === 'outing' ? ['trip', 'outing'] : [kind];
  return KINDS.filter(([k]) => family.includes(k));
}
const radio = (pick, name) => el('button', { class: 'radio', role: 'radio', 'aria-checked': 'false', data: { action: 'pickKind', pick } }, el('i'), name);
function openKindSheet() {
  const d = S.draft;
  S.kindPick = d.customName ? 'custom' : `${d.kind}/${d.subtype}`;
  $('#kindInput').value = d.customName || '';
  const list = kindOptions(S.models[S.editing].ep.kind).map(([k, s, name]) => radio(`${k}/${s}`, name));
  list.push(radio('custom', '기타'));
  $('#kindOptions').replaceChildren(...list);
  openOverlay('kindSheet');
  markKind();
}
function markKind() {
  for (const b of $('#kindOptions').children) b.setAttribute('aria-checked', String(b.dataset.pick === S.kindPick));
  $('#kindCustom').hidden = S.kindPick !== 'custom';
  (S.kindPick === 'custom' ? $('#kindCustom') : $('#kindOptions').querySelector('[aria-checked="true"]'))?.scrollIntoView({ block: 'nearest' });
}
function onApplyKind() {
  const d = S.draft;
  const m = S.models[S.editing];
  let kind = d.kind, sub = 'plain', customName = null;
  if (S.kindPick === 'custom') {
    customName = $('#kindInput').value.trim().slice(0, 8);
    if (!customName) return $('#kindInput').focus();
  } else [kind, sub] = S.kindPick.split('/');
  const changed = kind !== d.kind || sub !== d.subtype || customName !== d.customName;
  if (changed) {
    const c = composeEpisode(S.lib, S.pick, { ...m.ep, kind, sub, customName });
    Object.assign(d, { kind, subtype: sub, customName, name: c.name, title: c.title, body: c.body, period: c.period, month: c.month });
    fillForm();
    // 사진을 직접 고르지 않았으면 새 종류에 맞는 사진으로 바꾼다(결혼식으로 바꾸면 결혼식 사진)
    const cover = !d.photoPicked && !customName ? coverFor(m.ep.photos, kind, sub) : null;
    if (cover && cover !== d.photoRef) safeBitmap(cover).then((bmp) => { if (bmp && S.draft === d) { d.photoRef = cover; d.bmp = bmp; paintPreview(); } });
    paintPreview();
  }
  closeOverlay();
}

// P02 사진 바꾸기: 그 사건에서 찍은 사진을 모두 보여 주고 한 장을 고른다. 작은 사진은 화면에 보일 때 불러온다.
function openPhotoSheet() {
  const d = S.draft;
  const m = S.models[S.editing];
  const list = m.ep.photos;
  const point = d.kind === 'trip' || d.kind === 'outing';
  setText('#photoSheetLead', point ? `${d.name}에서 찍은 사진 ${num(list.length)}장 가운데 한 장을 골라요` : `「${d.name}」 사진 ${num(list.length)}장 가운데 한 장을 골라요`);
  S.photoPick = null;
  $('#photoApply').disabled = true;
  const urls = [];
  const grid = $('#photoGrid');
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      io.unobserve(en.target);
      smallBlob(list[+en.target.dataset.k], 240).then((blob) => {
        const url = URL.createObjectURL(blob);
        urls.push(url);
        en.target.append(el('img', { src: url, alt: '' }));
      }).catch(() => {});
    }
  }, { root: grid, rootMargin: '240px' });
  grid.replaceChildren(...list.map((p, k) => el('button', { data: { action: 'pickPhoto', k }, 'aria-pressed': String(p === d.photoRef), 'aria-label': `사진 ${k + 1}` })));
  for (const b of grid.children) io.observe(b);
  S.sheetCleanup = () => { io.disconnect(); grid.replaceChildren(); urls.forEach((u) => URL.revokeObjectURL(u)); };
  openOverlay('photoSheet');
  grid.scrollTop = 0;
  grid.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center' });
}
function onPickPhoto(btn) {
  S.photoPick = +btn.dataset.k;
  for (const b of $('#photoGrid').children) b.setAttribute('aria-pressed', String(b === btn));
  $('#photoApply').disabled = false;
}
async function onApplyPhoto(btn) {
  const d = S.draft;
  const photo = S.models[S.editing].ep.photos[S.photoPick];
  btn.disabled = true;
  const bmp = await safeBitmap(photo);
  if (!bmp) { btn.disabled = false; return toast('사진을 열지 못했어요. 다른 사진을 골라 주세요.'); }
  d.photoRef = photo;
  d.bmp = bmp;
  d.photoPicked = true;
  closeOverlay();
  paintPreview();
}

// ───────── 끝내기: 읽은 사진 정보와 카드를 모두 지운다. 갤러리에 저장한 카드는 건드리지 않는다.
async function onEndAll() {
  closeOverlay();
  renderToken++;
  readRun++;
  endSlide();
  pageEl = null;
  drag = null;
  clearBitmaps();
  clearFound();
  for (const c of [...S.masters, ...S.thumbs, $('#edCanvas')]) { c.width = 0; c.height = 0; }
  for (const id of ['#thumbs', '#story', '#segs', '#themeBar', '#colorBar', '#dnFoundList', '#photoGrid', '#kindOptions']) $(id).replaceChildren();
  for (const id of ['#bY', '#bM', '#bD', '#todoInput', '#edTitle', '#edBody', '#kindInput']) $(id).value = '';
  setText('#todoCount', '0/200');
  clearTimeout(toastTimer);
  $('#toast').hidden = true;
  await N?.cleanup();
  S = freshState();
  go('done');
}
function restart() { location.replace(location.pathname + location.search); }
window.addEventListener('pagehide', () => { N?.cleanup(); });

// ───────── 단추 연결
const ACTIONS = {
  begin: () => { setupIntro(false); go('intro'); },
  back: () => { onBack(); },
  readPhotos: () => startReading(),
  pickFolder: () => $('#folderInput').click(),
  pickFiles: () => $('#filesInput').click(),
  openSettings: () => N?.openSettings(),
  openPrep: () => go('prep'),
  afterRead: () => (S.photos.length ? (refreshPrepBtn(), go('prep')) : restart()),
  prepDone: onPrepDone,
  nextPage: () => turnTo(S.page + 1, 1),
  toGallery: () => go('gallery'),
  replay: () => showPage(0),
  theme: (b) => restyle({ theme: b.dataset.theme }),
  color: (b) => restyle({ color: b.dataset.color }),
  openCard: (b) => openCard(+b.dataset.i),
  saveCard: onSaveCard,
  shareCard: onShareCard,
  saveAll: onSaveAll,
  applyEdit: onApplyEdit,
  openKindSheet,
  pickKind: (b) => { S.kindPick = b.dataset.pick; markKind(); if (S.kindPick === 'custom') $('#kindInput').focus(); },
  applyKind: onApplyKind,
  openPhotoSheet,
  pickPhoto: onPickPhoto,
  applyPhoto: onApplyPhoto,
  askEnd: () => openOverlay('endDialog'),
  closeOverlay,
  clear: (b) => { const i = $(b.dataset.target); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); },
  endAll: onEndAll,
  restart,
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (b && !b.disabled && ACTIONS[b.dataset.action]) ACTIONS[b.dataset.action](b);
});
