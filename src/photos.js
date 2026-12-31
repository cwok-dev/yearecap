// 사진을 이 기기 안에서만 읽고, 사건으로 묶고, 내용을 본다. 진행 상황은 { step, … } 으로 알린다.
//   step 1 사진 모으기 { done, total }   step 2 도구 받기 { loaded, total }   step 3 내용 읽기 { done, total, found, secondsLeft }
import { readExif } from './exif.js';
import { placeName } from './places.js';
import { loadClassifier, classifyBatch, BATCH } from './classify.js';
import { planEpisodes, pickSample, finishEpisodes, representatives } from './episodes.js';
import { kindName, periodOf, episodeFacts } from './compose.js';

const YEAR = 2026;
const IMAGE = /\.(jpe?g|heic|heif|png|webp)$/i;

// 웹: 고른 파일(폴더째 고르면 그 안의 모든 파일)에서 2026년에 카메라로 찍은 사진만 남긴다.
export async function readPhotos(files, onProgress) {
  const pool = [...files].filter((f) => f.type.startsWith('image/') || IMAGE.test(f.name));
  const list = [];
  let i = 0;
  for (const file of pool) {
    i++;
    if (i % 20 === 0) onProgress?.({ step: 1, done: i, total: pool.length });
    const ex = await readExif(file);
    const date = ex?.date; // 찍은 시각이 없는 그림(화면 캡처·내려받은 그림)은 뺀다
    if (!date || date.getFullYear() !== YEAR) continue;
    list.push({
      file,
      date,
      month: date.getMonth() + 1,
      lat: ex?.lat ?? null,
      lon: ex?.lon ?? null,
      place: placeName(ex?.lat, ex?.lon),
      hasGps: ex?.lat != null,
      group: null, label: null, key: null, score: 0,
    });
  }
  list.sort((a, b) => a.date - b.date);
  return list;
}

// photo.load 가 있으면(안드로이드 앱) 사진첩에서 작은 사진을 받고, 없으면 고른 파일을 줄인다.
export async function smallBlob(photo, size = 256) {
  if (photo.load) return photo.load(size);
  const src = photo.file;
  const bmp = await createImageBitmap(src, { resizeWidth: size, resizeQuality: 'medium' })
    .catch(() => createImageBitmap(src));
  const scale = size / Math.max(bmp.width, bmp.height);
  const w = Math.max(1, Math.round(bmp.width * Math.min(1, scale)));
  const h = Math.max(1, Math.round(bmp.height * Math.min(1, scale)));
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
}

// 「지금까지 찾은 것」에 보일 줄: 사진 한 장, 이름, 기간, 장수
export function foundList(episodes) {
  return episodes.map((e) => {
    const f = episodeFacts(e);
    return { name: kindName(e.kind, e.sub, f.place), period: periodOf(e, f), n: e.photos.length, photo: e.reps?.[0] || e.photos[0] };
  });
}

// 사건 찾기. classify 가 켜져 있으면 사건 후보 사진부터 내용을 본다.
// stopped 가 true 를 돌려주면(사용자가 읽는 도중에 끝냄) 다음 묶음을 읽지 않고 멈춘다.
export async function analyzePhotos(photos, { classify = true, stopped } = {}, onProgress) {
  const plan = planEpisodes(photos);
  let failed = 0;
  let classified = 0;
  if (classify && photos.length) {
    const sizes = new Map();
    const st = await loadClassifier((file, loaded, total) => {
      sizes.set(file, [loaded, total]);
      let a = 0, b = 0;
      for (const [l, t] of sizes.values()) { a += l; b += t; }
      onProgress?.({ step: 2, loaded: a, total: b });
    });
    const budget = st.device === 'webgpu' ? 1500 : 450; // 그래픽 칩이 없으면 오래 걸려 덜 본다
    const sample = pickSample(plan, budget);
    const t0 = performance.now();
    let found = [];
    onProgress?.({ step: 3, done: 0, total: sample.length, found, secondsLeft: null });
    for (let i = 0; i < sample.length; i += BATCH) {
      if (stopped?.()) throw Object.assign(new Error('읽기를 멈췄어요.'), { code: 'stopped' });
      const group = sample.slice(i, i + BATCH);
      // 앱에서는 폰이 준 작은 사진을 그대로 쓴다(브라우저에서 다시 줄이면 장당 0.5초 걸린다)
      const blobs = await Promise.all(group.map((p) => (p.load ? p.load(224) : smallBlob(p, 224)).catch((e) => (console.warn('사진 열기 실패', e), null))));
      const ok = group.filter((_, k) => blobs[k]);
      failed += group.length - ok.length;
      if (ok.length) {
        try {
          const rs = await classifyBatch(blobs.filter(Boolean));
          ok.forEach((p, k) => Object.assign(p, rs[k]));
          classified += ok.length;
        } catch (e) {
          failed += ok.length;
          console.warn('분류 실패', e);
        }
      }
      const done = Math.min(i + BATCH, sample.length);
      const batchNo = i / BATCH + 1;
      if (batchNo % 5 === 0) { try { found = foundList(finishEpisodes(plan).episodes); } catch { /* 중간 결과는 없어도 된다 */ } }
      const secondsLeft = batchNo >= 3 ? ((performance.now() - t0) / done) * (sample.length - done) / 1000 : null;
      onProgress?.({ step: 3, done, total: sample.length, found, secondsLeft });
    }
    if (sample.length && !classified) throw new Error('사진을 하나도 열지 못했어요.');
  }
  const result = finishEpisodes(plan);
  const top = [...result.episodes].sort((a, b) => b.score - a.score).slice(0, 4).map((e) => e.reps[0]).filter(Boolean);
  result.overviewReps = (top.length ? top : representatives(plan.photos, 4)).sort((a, b) => a.date - b.date);
  const acts = plan.photos.filter((p) => p.group === 'activity' || p.group === 'event' || p.group === 'food');
  result.timeuseReps = representatives(acts.length >= 4 ? acts : plan.photos, 4);
  result.futureRep = pickFuturePhoto(plan.photos, result.overviewReps);
  return { ...result, plan, classified, failed };
}

// 2027년 카드에 넣을 사진 한 장: 하늘·노을·바다 같은 풍경 가운데 가장 또렷하게 읽힌 것. 없으면 올해 대표 사진의 마지막 장.
const FUTURE_KEYS = ['sunset', 'sky', 'sea', 'mountain', 'snow', 'lights', 'fireworks', 'flowers', 'river', 'night'];
function pickFuturePhoto(photos, fallback) {
  let best = null;
  let bestScore = -1;
  for (const p of photos) {
    const rank = FUTURE_KEYS.indexOf(p.key);
    if (rank < 0) continue;
    const s = (p.score || 0) + (FUTURE_KEYS.length - rank) * 0.03;
    if (s > bestScore) { best = p; bestScore = s; }
  }
  return best || fallback[fallback.length - 1] || photos[photos.length - 1] || null;
}

// 카드에 그릴 크기로 디코드(캐시)
const bitmapCache = new Map();
export async function bitmapFor(photo, size = 1080) {
  const key = photo.file || photo.id;
  if (bitmapCache.has(key)) return bitmapCache.get(key);
  const p = (async () => {
    const src = photo.load ? await photo.load(size) : photo.file;
    return createImageBitmap(src, { resizeWidth: size, resizeQuality: 'high' }).catch(() => createImageBitmap(src));
  })();
  bitmapCache.set(key, p);
  p.catch(() => bitmapCache.delete(key));
  return p;
}
export function clearBitmaps() {
  for (const p of bitmapCache.values()) p.then((b) => b.close?.()).catch(() => {});
  bitmapCache.clear();
}
