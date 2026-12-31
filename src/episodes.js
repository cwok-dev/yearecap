// 내가 찍은 사진을 날짜·장소·내용으로 묶어 ‘한 해의 사건’을 찾는다. 폰 안에서만 계산한다.
//
//   여행      집에서 먼 곳(50km 넘게)에서 하루 이상 이어서 찍은 사진
//   나들이    여행이 아닌 날, 한 자리에서 몰아 찍은 사진(공연·페스티벌·전시·꽃구경…)
//   꾸준히    집이 아닌 같은 곳을 여러 주에 걸쳐 다시 간 것(레슨·운동·작업실…). 기간이 길어도 한 사건
//   습관      장소와 상관없이 같은 일을 여러 주에 걸쳐 찍은 것(요리·그림·공부…)
//
// 1) planEpisodes: 날짜·장소만으로 후보를 찾는다.
// 2) classifySample: 후보 사진부터 내용을 본다(사진 종류 나누기).
// 3) finishEpisodes: 내용까지 보고 사건의 이름·순위를 정한다.
import { km, placeName, venueName } from './places.js';

const DAY = 86400000;
const AWAY_KM = 50;      // 이보다 멀면 여행
const CLUSTER_KM = 0.35; // 같은 곳으로 보는 거리
const NEAR_HOME_KM = 0.6;
const SESSION_GAP = 2 * 3600000;
const VAGUE = new Set(['해외', '국내 여행지']);
const MAX_EPISODES = 12; // 사건 카드 장수 한도(카드 전체는 15장까지)
const MAX_STEADY = 4;    // 그 가운데 한 해 내내 이어진 일이 먼저 차지하는 자리

const dayOf = (d) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / DAY);
const fromDay = (n) => { const d = new Date(n * DAY); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };

function countBy(arr, f) {
  const m = new Map();
  for (const x of arr) { const k = f(x); if (k != null) m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

// ───────── 장소 묶기: 가까운 사진끼리 한 곳으로(격자로 찾아 빠르게)
function clusterPlaces(photos) {
  const cells = new Map();
  const clusters = [];
  const cellOf = (lat, lon) => `${Math.floor(lat / 0.005)},${Math.floor(lon / 0.006)}`;
  for (const p of photos) {
    if (p.lat == null) continue;
    const [ci, cj] = cellOf(p.lat, p.lon).split(',').map(Number);
    let best = null, bestD = CLUSTER_KM;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      for (const c of cells.get(`${ci + di},${cj + dj}`) || []) {
        const d = km(p.lat, p.lon, c.lat, c.lon);
        if (d < bestD) { bestD = d; best = c; }
      }
    }
    if (!best) {
      best = { id: clusters.length, lat: p.lat, lon: p.lon, photos: [], days: new Set() };
      clusters.push(best);
      const key = `${ci},${cj}`;
      (cells.get(key) || cells.set(key, []).get(key)).push(best);
    }
    best.photos.push(p);
    best.days.add(p.day);
    p.cluster = best;
  }
  for (const c of clusters) {
    c.lat = c.photos.reduce((a, p) => a + p.lat, 0) / c.photos.length;
    c.lon = c.photos.reduce((a, p) => a + p.lon, 0) / c.photos.length;
  }
  return clusters;
}

// 집: 저녁·밤·주말에 가장 여러 날 나오는 곳(회사보다 집이 앞서게)
function findHome(clusters) {
  let best = null, bestScore = 0;
  for (const c of clusters) {
    const relaxed = new Set(), other = new Set();
    for (const p of c.photos) {
      const h = p.date.getHours(), wd = p.date.getDay();
      (h >= 19 || h < 8 || wd === 0 || wd === 6 ? relaxed : other).add(p.day);
    }
    const score = relaxed.size + 0.3 * other.size;
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best && best.days.size >= 3 ? best : null;
}

function nameOf(lat, lon) {
  return venueName(lat, lon) || placeName(lat, lon);
}
function mainPlace(photos) {
  const [name] = countBy(photos.filter((p) => p.place && !VAGUE.has(p.place)), (p) => p.place)[0] || [];
  if (name) return name;
  const [vague] = countBy(photos.filter((p) => p.place), (p) => p.place)[0] || [];
  return vague || null;
}

// ───────── 1) 날짜·장소로 후보 찾기
export function planEpisodes(photos) {
  const list = [...photos].sort((a, b) => a.date - b.date);
  for (const p of list) p.day = dayOf(p.date);
  const clusters = clusterPlaces(list);
  const home = findHome(clusters);
  const distHome = (p) => (home && p.lat != null ? km(p.lat, p.lon, home.lat, home.lon) : null);

  // 위치 없는 사진: 같은 날 3시간 안에 찍은 위치 있는 사진의 자리를 빌린다
  let lastGps = null;
  for (const p of list) {
    if (p.cluster) { lastGps = p; continue; }
    if (lastGps && p.day === lastGps.day && p.date - lastGps.date < 3 * 3600000) { p.cluster = lastGps.cluster; p.place ??= lastGps.place; }
  }

  const byDay = new Map();
  for (const p of list) (byDay.get(p.day) || byDay.set(p.day, []).get(p.day)).push(p);
  const days = [...byDay.keys()].sort((a, b) => a - b);

  // 여행: 집에서 먼 날이 이어지면(사이에 이틀까지 비어도) 한 여행
  const awayDay = new Map();
  for (const d of days) {
    const dist = byDay.get(d).map(distHome).filter((x) => x != null).sort((a, b) => a - b);
    awayDay.set(d, dist.length ? dist[Math.floor(dist.length / 2)] > AWAY_KM : false);
  }
  const trips = [];
  let cur = null;
  for (const d of days) {
    if (!awayDay.get(d)) continue;
    if (cur && d - cur.lastDay <= 3) { cur.dayList.push(d); cur.lastDay = d; }
    else { cur = { dayList: [d], lastDay: d }; trips.push(cur); }
  }
  const tripDays = new Set();
  const tripCands = trips.map((t) => {
    const ph = t.dayList.flatMap((d) => byDay.get(d));
    t.dayList.forEach((d) => tripDays.add(d));
    const span = t.lastDay - t.dayList[0] + 1;
    return { kind: 'trip', photos: ph, startDay: t.dayList[0], endDay: t.lastDay, dayCount: span, place: mainPlace(ph) };
  }).filter((t) => t.photos.length >= 5);

  // 꾸준히 간 곳: 집 근처가 아닌 같은 곳을 4일 이상, 3주 넘는 기간에 걸쳐
  const routineCands = [];
  for (const c of clusters) {
    if (c === home) continue;
    if (home && km(c.lat, c.lon, home.lat, home.lon) < NEAR_HOME_KM) continue;
    const ds = [...c.days].filter((d) => !tripDays.has(d)).sort((a, b) => a - b);
    if (ds.length < 4 || ds[ds.length - 1] - ds[0] < 21) continue;
    const dset = new Set(ds);
    const ph = list.filter((p) => p.cluster === c && dset.has(p.day));
    routineCands.push({ kind: 'routine', cluster: c, photos: ph, startDay: ds[0], endDay: ds[ds.length - 1], dayCount: ds.length, place: nameOf(c.lat, c.lon) });
  }
  const routineClusters = new Set(routineCands.map((r) => r.cluster));

  // 나들이: 여행이 아닌 날, 2시간 넘게 끊기지 않고 몰아 찍은 묶음
  const sessions = [];
  for (const d of days) {
    if (tripDays.has(d)) continue;
    let s = null;
    for (const p of byDay.get(d)) {
      if (s && p.date - s.photos[s.photos.length - 1].date <= SESSION_GAP) s.photos.push(p);
      else { s = { photos: [p] }; sessions.push(s); }
    }
  }
  const sizes = sessions.map((s) => s.photos.length).sort((a, b) => a - b);
  const p90 = sizes[Math.floor(sizes.length * 0.9)] || 0;
  const minOuting = Math.max(10, Math.min(25, p90));
  const outingCands = [];
  for (const s of sessions) {
    if (s.photos.length < minOuting) continue;
    const [cl] = countBy(s.photos.filter((p) => p.cluster), (p) => p.cluster)[0] || [];
    if (cl && routineClusters.has(cl)) continue;
    const away = cl && home ? km(cl.lat, cl.lon, home.lat, home.lon) : null;
    if (cl && cl === home && s.photos.length < 50) continue;
    if (away != null && away < NEAR_HOME_KM && s.photos.length < 40) continue;
    const day = s.photos[0].day;
    outingCands.push({
      kind: 'outing', cluster: cl || null, photos: s.photos, startDay: day, endDay: day, dayCount: 1,
      place: cl ? nameOf(cl.lat, cl.lon) : mainPlace(s.photos),
    });
  }
  // 같은 곳 이틀 연속(축제 등)은 한 나들이로
  outingCands.sort((a, b) => a.startDay - b.startDay);
  const outings = [];
  for (const o of outingCands) {
    const prev = outings[outings.length - 1];
    if (prev && prev.cluster && o.cluster && o.startDay - prev.endDay <= 1 &&
        km(prev.cluster.lat, prev.cluster.lon, o.cluster.lat, o.cluster.lon) < 2) {
      prev.photos.push(...o.photos); prev.endDay = o.startDay; prev.dayCount = prev.endDay - prev.startDay + 1;
    } else outings.push(o);
  }

  // 위치가 없는 날: 평소보다 훨씬 많이 찍은 날을 찾는다. 이틀 넘게 이어지면 여행 후보(내용을 보고 정한다)
  const counts = days.map((d) => byDay.get(d).length).sort((a, b) => a - b);
  const median = counts[Math.floor(counts.length / 2)] || 0;
  const heavy = Math.max(15, median * 2.5);
  const noGpsHeavy = days.filter((d) => !tripDays.has(d) && byDay.get(d).length >= heavy && !byDay.get(d).some((p) => p.lat != null));
  const runs = [];
  for (const d of noGpsHeavy) {
    const r = runs[runs.length - 1];
    if (r && d - r[r.length - 1] <= 2) r.push(d); else runs.push([d]);
  }
  const guessed = [];
  for (const r of runs) {
    const ph = r.flatMap((d) => byDay.get(d));
    guessed.push({ kind: 'trip', guessed: true, runDays: r, photos: ph, startDay: r[0], endDay: r[r.length - 1], dayCount: r[r.length - 1] - r[0] + 1, place: null });
  }
  // 여행 후보에 든 날의 나들이는 여행 후보가 대신한다(내용이 여행 같지 않으면 되돌린다)
  const guessedDays = new Set(guessed.flatMap((g) => g.runDays));
  const keptOutings = outings.filter((o) => !guessedDays.has(o.startDay));
  for (const g of guessed) g.fallback = outings.filter((o) => g.runDays.includes(o.startDay));

  return {
    photos: list, byDay, days, home, heavy,
    homeName: home ? nameOf(home.lat, home.lon) : null,
    candidates: [...tripCands, ...routineCands, ...keptOutings, ...guessed],
  };
}

// ───────── 2) 내용 보기: 후보 사진 먼저, 남는 몫은 날마다 고르게
export function pickSample(plan, budget) {
  const chosen = new Set();
  const take = (arr, n) => {
    const fresh = arr.filter((p) => !chosen.has(p));
    if (fresh.length <= n) { fresh.forEach((p) => chosen.add(p)); return; }
    const step = fresh.length / n;
    for (let k = 0; k < n; k++) chosen.add(fresh[Math.floor(k * step)]);
  };
  const per = Math.max(8, Math.min(40, Math.floor((budget * 0.6) / Math.max(1, plan.candidates.length))));
  for (const c of plan.candidates) take(c.photos, c.kind === 'trip' ? per * 1.5 | 0 : per);
  // 남는 몫: 날마다 돌아가며 한 장씩(습관·시간 쓰임 찾기용)
  const queues = plan.days.map((d) => plan.byDay.get(d).filter((p) => !chosen.has(p)));
  let round = 0;
  while (chosen.size < budget) {
    let added = 0;
    for (const q of queues) {
      if (chosen.size >= budget) break;
      if (!q.length) continue;
      const idx = Math.floor((round * 0.618 % 1) * q.length);
      chosen.add(q.splice(idx, 1)[0]);
      added++;
    }
    if (!added) break;
    round++;
  }
  return [...chosen].sort((a, b) => a.date - b.date);
}

// ───────── 3) 내용까지 보고 이름·순위 정하기
// 꾸준히 하는 일(열쇠 → 우리말). 꾸준히 간 곳·습관의 종류가 된다.
export const ACTIVITY_KO = {
  music: '음악', workout: '운동', study: '공부', work: '일', art: '그림', craft: '만들기', cooking: '요리',
  plants: '식물 가꾸기', reading: '책', hiking: '등산', cycling: '자전거', golf: '골프', game: '게임', fishing: '낚시', pool: '수영',
};

// 나들이 종류: [종류, 그 종류로 보는 열쇠들, 이 비율을 넘으면 인정]. 비율이 문턱을 가장 크게 넘는 종류를 고른다.
const OUTING_SUBS = [
  ['wedding', ['wedding'], 0.18], ['babyparty', ['babyparty'], 0.2], ['birthday', ['birthday'], 0.22], ['graduation', ['graduation'], 0.2],
  ['concert', ['concert'], 0.2], ['festival', ['festival', 'fireworks'], 0.22], ['theater', ['theater'], 0.25], ['movie', ['movie'], 0.3],
  ['exhibition', ['exhibition'], 0.22], ['sports', ['sports'], 0.22], ['themepark', ['themepark'], 0.2], ['zoo', ['zoo'], 0.2],
  ['seminar', ['seminar'], 0.3], ['camping', ['camping'], 0.2], ['ski', ['ski'], 0.2], ['pool', ['pool'], 0.25],
  ['flowers', ['flowers', 'autumn'], 0.2], ['sea', ['sea', 'harbor'], 0.25], ['mountain', ['mountain', 'hiking', 'valley'], 0.25],
  ['heritage', ['heritage'], 0.22], ['market', ['market'], 0.3],
];
// 여행처럼 보이는 장면(무게). 위치가 없을 때 이 비율로 여행인지 본다.
const TRAVEL_W = {
  sea: 1, harbor: 1, mountain: 1, valley: 1, stay: 1, flight: 1, landmark: 1, camping: 1, spa: 1, ski: 1, heritage: 0.8, hiking: 0.8,
  train: 0.6, drive: 0.6, countryside: 0.6, seafood: 0.4, sunset: 0.4, river: 0.4, street: 0.3, night: 0.3, snow: 0.5,
};

// 사진 한 장의 확률 표(top)를 합쳐 사건 전체의 내용을 본다. 한두 장이 틀려도 덜 흔들린다.
function contentOf(photos) {
  const typed = photos.filter((p) => p.key);
  const mass = new Map();      // 열쇠 → 확률 합
  const groupMass = new Map(); // 갈래 → 확률 합
  for (const p of typed) {
    const top = p.top || [[p.key, 1, p.group]];
    const total = top.reduce((a, t) => a + t[1], 0) || 1;
    for (const [k, pr, g] of top) {
      mass.set(k, (mass.get(k) || 0) + pr / total);
      groupMass.set(g, (groupMass.get(g) || 0) + pr / total);
    }
  }
  const n = typed.length;
  const keyShare = (keys) => (n ? keys.reduce((a, k) => a + (mass.get(k) || 0), 0) / n : 0);
  const groupShare = (g) => (n ? (groupMass.get(g) || 0) / n : 0);
  const travel = n ? [...mass.entries()].reduce((a, [k, v]) => a + v * (TRAVEL_W[k] || 0), 0) / n : 0;
  const labels = countBy(typed.filter((p) => p.group !== 'other'), (p) => p.label);
  const foods = countBy(typed.filter((p) => p.group === 'food'), (p) => p.label);
  const scenes = countBy(typed.filter((p) => p.group === 'scenery'), (p) => p.label);
  // 옛 코드와 맞추는 share(pred): 맨 위 낱말만 센다
  const share = (pred) => (n ? typed.filter(pred).length / n : 0);
  return { typed: n, keyShare, groupShare, travel, share, labels, foods, scenes };
}

function bestSub(ct, table) {
  let best = null, bestRatio = 1;
  for (const [sub, keys, min] of table) {
    const r = ct.keyShare(keys) / min;
    if (r >= bestRatio) { bestRatio = r; best = sub; }
  }
  return best;
}

function subtypeOf(cand, ct) {
  if (!ct.typed) return 'plain';
  if (cand.kind === 'outing') {
    return bestSub(ct, OUTING_SUBS)
      || (ct.groupShare('food') >= 0.45 ? 'food' : ct.groupShare('people') >= 0.45 ? 'people' : 'plain');
  }
  if (cand.kind === 'routine') {
    const acts = Object.keys(ACTIVITY_KO).map((k) => [k, [k], 0.18]);
    return bestSub(ct, acts)
      || (ct.keyShare(['coffee', 'dessert', 'bread']) >= 0.35 ? 'cafe' : ct.groupShare('food') >= 0.45 ? 'food' : ct.groupShare('event') >= 0.3 ? 'event' : 'plain');
  }
  if (cand.kind === 'trip') {
    const f = cand.photos.find((p) => p.lat != null);
    const abroad = cand.place === '해외' || (f && !(f.lat > 33 && f.lat < 38.7 && f.lon > 124.5 && f.lon < 131)) || (!f && ct.keyShare(['flight']) >= 0.05);
    if (abroad) return 'abroad';
    return bestSub(ct, [['sea', ['sea', 'harbor'], 0.15], ['mountain', ['mountain', 'hiking', 'valley'], 0.15], ['camping', ['camping'], 0.15], ['ski', ['ski'], 0.15]]) || 'plain';
  }
  return 'plain';
}

// 카드에 넣을 사진 한 장: 그날 무엇을 많이 찍었든 사건의 종류를 보여 주는 사진을 고른다.
//   결혼식이면 결혼식 사진, 바다 여행이면 바다 사진, 전시면 전시 사진.
//   종류가 따로 없는 나들이는 그날 가장 많이 찍은 것, 종류 없는 여행·해외여행은 여행 장면(바다·산·명소…).
// 내용을 읽은 사진 가운데에서만 고를 수 있다. 맞는 사진이 없으면 내용이 또렷한 사진, 그것도 없으면 가운데 사진.
const SUB_KEYS = Object.fromEntries(OUTING_SUBS.map(([sub, keys]) => [sub, keys]));
const SUB_GROUPS = { food: 'food', people: 'people', event: 'event' };
const COVER_MIN = 0.2;
function fitOf(p, want) {
  if (!p.key) return 0;
  let s = 0;
  for (const [k, pr, g] of p.top || [[p.key, p.score || 1, p.group]]) {
    if (want.keys) s += want.keys.includes(k) ? pr : 0;
    else if (want.group) s += g === want.group ? pr : 0;
    else s += pr * (want.weights[k] || 0);
  }
  return s;
}
function bestBy(photos, f, min = 0) {
  let best = null, bestS = min;
  for (const p of photos) { const v = f(p); if (v > bestS) { bestS = v; best = p; } }
  return best;
}
export function coverFor(photos, kind, sub) {
  if (!photos.length) return null;
  const typed = photos.filter((p) => p.key);
  const want = sub === 'cafe' ? { keys: ['coffee', 'dessert', 'bread'] }
    : SUB_GROUPS[sub] ? { group: SUB_GROUPS[sub] }
    : SUB_KEYS[sub] ? { keys: SUB_KEYS[sub] }
    : ACTIVITY_KO[sub] ? { keys: [sub] }
    : kind === 'trip' ? { weights: TRAVEL_W }
    : null;
  let pick = want && bestBy(typed, (p) => fitOf(p, want), COVER_MIN);
  if (!pick && kind === 'trip') pick = bestBy(typed, (p) => fitOf(p, { weights: TRAVEL_W }), COVER_MIN);
  if (!pick) {
    const seen = typed.filter((p) => p.group !== 'other');
    const [label] = countBy(seen, (p) => p.label)[0] || [];
    pick = bestBy(seen.filter((p) => p.label === label), (p) => p.score || 0.01) || bestBy(typed, (p) => p.score || 0.01);
  }
  return pick || photos[Math.floor(photos.length / 2)];
}

// 대표 사진 여럿: 날짜가 흩어지고 종류가 겹치지 않게, 연사는 하나만
export function representatives(photos, n = 4) {
  const pool = photos.filter((p) => p.group !== 'other');
  const src = pool.length >= n ? pool : photos;
  if (src.length <= n) return src;
  const typedFirst = [...src].sort((a, b) => (b.key ? 1 : 0) - (a.key ? 1 : 0) || (b.score || 0) - (a.score || 0));
  const out = [];
  const usedLabel = new Set();
  const far = (p) => out.every((q) => Math.abs(q.date - p.date) > 20 * 60000);
  for (const p of typedFirst) {
    if (out.length >= n) break;
    if (p.label && usedLabel.has(p.label)) continue;
    if (!far(p)) continue;
    out.push(p); if (p.label) usedLabel.add(p.label);
  }
  const step = src.length / n;
  for (let k = 0; out.length < n && k < src.length; k++) {
    const p = src[Math.floor(((k * step) + (k / n | 0)) % src.length)];
    if (!out.includes(p)) out.push(p);
  }
  return out.slice(0, n).sort((a, b) => a.date - b.date);
}

export function finishEpisodes(plan) {
  // 위치 없이 찾은 여행 후보(사진이 평소보다 훨씬 많은 날이 이어진 것)를 내용으로 가린다.
  //   바다·산·숙소 같은 장면이 30% 넘는 날 = 여행의 중심. 붙어 있는 날은 10%만 넘어도 같은 여행.
  //   중심이 하루뿐이어도 그런 장면이 절반을 넘으면 당일 여행. 나머지 날은 하루짜리 나들이 후보.
  const cands = [];
  for (const c of plan.candidates) {
    if (!c.guessed) { cands.push(c); continue; }
    const info = c.runDays.map((d) => { const ct = contentOf(plan.byDay.get(d)); return { d, typed: ct.typed, travel: ct.travel }; });
    const unknown = info.every((x) => !x.typed);
    const inTrip = info.map((x) => unknown || x.travel >= 0.3);
    for (let pass = 0; pass < info.length; pass++) {
      for (let i = 0; i < info.length; i++) {
        if (inTrip[i] || info[i].travel < 0.1) continue;
        const near = (j) => j >= 0 && j < info.length && inTrip[j] && Math.abs(info[j].d - info[i].d) <= 1;
        if (near(i - 1) || near(i + 1)) inTrip[i] = true;
      }
    }
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const strong = run.length >= 2 || unknown || info.find((x) => x.d === run[0]).travel >= 0.5;
      if (strong && (run.length >= 2 || !unknown)) {
        const ph = run.flatMap((d) => plan.byDay.get(d));
        cands.push({ kind: 'trip', guessed: true, photos: ph, startDay: run[0], endDay: run[run.length - 1], dayCount: run[run.length - 1] - run[0] + 1, place: null });
      } else for (const d of run) cands.push(outingOf(plan, d, c.fallback));
      run = [];
    };
    info.forEach((x, i) => {
      if (!inTrip[i]) { flush(); cands.push(outingOf(plan, x.d, c.fallback)); return; }
      if (run.length && x.d - run[run.length - 1] > 1) flush();
      run.push(x.d);
    });
    flush();
  }
  const eps = cands.map((c) => {
    const ct = contentOf(c.photos);
    const sub = subtypeOf(c, ct);
    const weight = { trip: 40, outing: 0, routine: 14, habit: 10 }[c.kind];
    const eventBoost = c.kind === 'outing' && !['plain', 'food', 'people'].includes(sub) ? 1.6 : 1;
    const score = (c.photos.length + weight * c.dayCount) * eventBoost;
    return { ...c, sub, content: ct, score, start: fromDay(c.startDay), end: fromDay(c.endDay) };
  });

  // 습관: 장소와 상관없이 같은 일을 5일 넘게, 4주 넘는 기간에 걸쳐(꾸준히 간 곳과 겹치면 뺀다)
  const typed = plan.photos.filter((p) => p.key && ACTIVITY_KO[p.key]);
  const routineSubs = new Set(eps.filter((e) => e.kind === 'routine').map((e) => e.sub));
  for (const [key, list] of Object.entries(Object.groupBy ? Object.groupBy(typed, (p) => p.key) : groupBy(typed, (p) => p.key))) {
    const ds = [...new Set(list.map((p) => p.day))].sort((a, b) => a - b);
    if (ds.length < 5 || ds[ds.length - 1] - ds[0] < 28 || routineSubs.has(key)) continue;
    eps.push({
      kind: 'habit', sub: key, photos: list, startDay: ds[0], endDay: ds[ds.length - 1], dayCount: ds.length,
      place: null, content: contentOf(list), score: 10 * ds.length + list.length,
      start: fromDay(ds[0]), end: fromDay(ds[ds.length - 1]),
    });
  }

  // 카드는 모두 합쳐 15장까지다(2026-12-31 결정). 올해 전체·자주 찍은 것·2027년 카드 석 장을 빼면 사건 카드는 12장까지.
  // 점수가 높은 것부터 고르되, 한 해 내내 이어진 일(꾸준히 간 곳·습관)은 4장까지만 먼저 넣어 여행·나들이 자리를 남긴다.
  const byScore = [...eps].sort((a, b) => b.score - a.score || a.startDay - b.startDay);
  const point = (e) => e.kind === 'trip' || e.kind === 'outing';
  const picked = [...byScore.filter((e) => !point(e)).slice(0, MAX_STEADY), ...byScore.filter(point)].slice(0, MAX_EPISODES);
  for (const e of byScore) { if (picked.length >= MAX_EPISODES) break; if (!picked.includes(e)) picked.push(e); }
  // 카드 순서: 여행·나들이는 날짜순, 그 뒤에 한 해 내내 이어진 일(오래 이어진 것부터)
  picked.sort((a, b) => (point(b) - point(a)) || (point(a) ? a.startDay - b.startDay : b.dayCount - a.dayCount));
  // reps[0] 이 카드에 넣는 사진이다
  for (const e of picked) {
    const cover = coverFor(e.photos, e.kind, e.sub);
    e.reps = [cover, ...representatives(e.photos, 4).filter((p) => p !== cover)].filter(Boolean);
  }
  return { episodes: picked, all: eps, stats: yearStats(plan, picked) };
}

function outingOf(plan, d, fallback) {
  return fallback.find((o) => o.startDay === d) || { kind: 'outing', cluster: null, photos: plan.byDay.get(d), startDay: d, endDay: d, dayCount: 1, place: null };
}

function groupBy(arr, f) {
  const o = {};
  for (const x of arr) (o[f(x)] ||= []).push(x);
  return o;
}

// ───────── 한 해 숫자(시간을 어디에 썼나)
export function yearStats(plan, episodes) {
  const ph = plan.photos;
  const typed = ph.filter((p) => p.key);
  const daysWith = plan.days.length;
  const busiest = plan.days.map((d) => [d, plan.byDay.get(d).length]).sort((a, b) => b[1] - a[1])[0];
  const tripDays = new Set();
  for (const e of episodes.filter((x) => x.kind === 'trip')) for (let d = e.startDay; d <= e.endDay; d++) tripDays.add(d);
  const daysOf = (pred) => new Set(typed.filter(pred).map((p) => p.day)).size;
  const activities = Object.keys(ACTIVITY_KO)
    .map((k) => ({ key: k, name: ACTIVITY_KO[k], days: daysOf((p) => p.key === k) }))
    .filter((a) => a.days >= 2)
    .sort((a, b) => b.days - a.days);
  const share = (pred) => (typed.length ? Math.round((typed.filter(pred).length / typed.length) * 100) : 0);
  const places = new Set(ph.map((p) => p.place).filter((p) => p && !VAGUE.has(p)));
  return {
    photos: ph.length,
    daysWith,
    busiestDay: busiest ? { date: fromDay(busiest[0]), n: busiest[1] } : null,
    tripDays: tripDays.size,
    trips: episodes.filter((e) => e.kind === 'trip').length,
    outings: episodes.filter((e) => e.kind === 'outing').length,
    places: places.size,
    home: plan.homeName,
    classified: typed.length,
    foodShare: share((p) => p.group === 'food'),
    sceneryShare: share((p) => p.group === 'scenery'),
    peopleShare: share((p) => p.group === 'people'),
    topFood: countBy(typed.filter((p) => p.group === 'food'), (p) => p.label)[0] || null,
    topScene: countBy(typed.filter((p) => p.group === 'scenery'), (p) => p.label)[0] || null,
    foodDays: daysOf((p) => p.group === 'food'),
    peopleDays: daysOf((p) => p.group === 'people'),
    petDays: daysOf((p) => p.group === 'pet'),
    eventDays: daysOf((p) => p.group === 'event'),
    activities,
  };
}
