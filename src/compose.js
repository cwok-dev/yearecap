// 문장 묶음(copy/ko.json)에서 사건의 사실에 맞는 문장을 골라 카드 문장을 만든다. AI 도, 네트워크도 쓰지 않는다.
import { ACTIVITY_KO } from './episodes.js';

let LIB = null;
export async function loadLibrary() {
  if (!LIB) LIB = await (await fetch(new URL('./copy/ko.json', import.meta.url))).json();
  return LIB;
}

// ───────── 조사
const JOSA = { 을: ['을', '를'], 이: ['이', '가'], 은: ['은', '는'], 과: ['과', '와'], 으로: ['으로', '로'], 이에요: ['이에요', '예요'] };
const DIGIT_FINAL = { 0: 1, 1: 8, 2: 0, 3: 1, 4: 0, 5: 0, 6: 1, 7: 8, 8: 8, 9: 0 }; // 0 받침 없음, 8 ㄹ, 1 그 밖의 받침

function finalOf(text) {
  for (let i = text.length - 1; i >= 0; i--) {
    const ch = text[i];
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const jong = (code - 0xac00) % 28;
      return jong === 0 ? 0 : jong === 8 ? 8 : 1;
    }
    if (/[0-9]/.test(ch)) return DIGIT_FINAL[ch];
    if (/[a-zA-Z]/.test(ch)) return /[lL]/.test(ch) ? 8 : /[mnrMNR]/.test(ch) ? 1 : 0;
  }
  return 0;
}

export function josa(word, kind) {
  const pair = JOSA[kind];
  if (!pair) return word + kind;
  const f = finalOf(word);
  if (kind === '으로') return word + (f === 0 || f === 8 ? '로' : '으로');
  return word + (f === 0 ? pair[1] : pair[0]);
}

// {key}, {key|을}, 그리고 바로 앞 글자에 붙는 {을}{이}… 를 채운다. 값이 없는 자리가 있으면 null.
export function fill(tpl, vars) {
  let out = '';
  let last = 0;
  const re = /\{([^}]+)\}/g;
  let m;
  while ((m = re.exec(tpl))) {
    out += tpl.slice(last, m.index);
    last = re.lastIndex;
    const [key, j] = m[1].split('|');
    if (JOSA[key] && !(key in vars)) { out = josa(out, key); continue; }
    const v = vars[key];
    if (v === undefined || v === null || v === '' || v === 0) return null;
    out += j ? josa(String(v), j) : String(v);
  }
  return out + tpl.slice(last);
}

// ───────── 고르기(같은 문장을 한 해에 두 번 쓰지 않게)
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
}
function picker(seed) {
  const rand = rng(seed);
  const used = new Set();
  return (list, vars) => {
    const ok = (list || []).map((t) => [t, fill(t, vars)]).filter(([, s]) => s);
    if (!ok.length) return null;
    const fresh = ok.filter(([t]) => !used.has(t));
    const pool = fresh.length ? fresh : ok;
    const [t, s] = pool[Math.floor(rand() * pool.length)];
    used.add(t);
    return s;
  };
}

// ───────── 사건 하나의 사실
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const md = (d) => `${d.getMonth() + 1}.${d.getDate()}`;
const top1 = (pairs) => (pairs && pairs[0] ? pairs[0][0] : null);

export function episodeFacts(e) {
  const ct = e.content || { labels: [], foods: [], scenes: [], typed: 0 };
  const foods = ct.foods.map(([k]) => k);
  const scenes = ct.scenes.map(([k]) => k);
  return {
    m: e.start.getMonth() + 1, d: e.start.getDate(), wd: WD[e.start.getDay()],
    m2: e.end.getMonth() + 1, d2: e.end.getDate(),
    days: e.dayCount, nights: e.dayCount > 1 ? e.dayCount - 1 : 0,
    n: e.photos.length, nText: e.photos.length.toLocaleString('ko-KR'),
    place: e.place && !['해외', '국내 여행지'].includes(e.place) ? e.place : null,
    anyPlace: e.place || null,
    food: foods[0] || null, food2: foods[1] || null,
    scene: scenes[0] || null,
    label: top1(ct.labels),
    act: ACTIVITY_KO[e.sub] || null,
    span: e.end.getMonth() - e.start.getMonth() + 1,
    sameMonth: e.start.getMonth() === e.end.getMonth(),
  };
}

// 카드 첫 줄(기간)과 올해 전체 카드에 쓰는 달·이름. 문장 묶음이 아니라 사실 그대로 쓴다.
export function periodOf(e, f = episodeFacts(e)) {
  if (e.kind === 'routine' || e.kind === 'habit') return f.m === f.m2 ? `${f.m}월` : `${f.m}월~${f.m2}월`;
  if (f.sameMonth && f.d === f.d2) return `${f.m}월 ${f.d}일`;
  return f.sameMonth ? `${f.m}월 ${f.d}일~${f.d2}일` : `${f.m}월 ${f.d}일~${f.m2}월 ${f.d2}일`;
}
export function monthLabelOf(e, f = episodeFacts(e)) {
  if (e.kind === 'routine' || e.kind === 'habit') return f.m === f.m2 ? `${f.m}월` : `${f.m}월~${f.m2}월`;
  return `${f.m}월`;
}

// 종류 이름. 「종류 바꾸기」에서 고르는 목록이기도 하다. [갈래, 종류, 이름]
export const KINDS = [
  ['trip', 'sea', '바다 여행'], ['trip', 'mountain', '산 여행'], ['trip', 'abroad', '해외여행'], ['trip', 'camping', '캠핑'],
  ['trip', 'ski', '스키 여행'], ['trip', 'plain', '여행'],
  ['outing', 'plain', '나들이'], ['outing', 'wedding', '결혼식'], ['outing', 'babyparty', '돌잔치'], ['outing', 'birthday', '생일'],
  ['outing', 'graduation', '졸업식'], ['outing', 'concert', '공연'], ['outing', 'festival', '페스티벌'], ['outing', 'theater', '연극'],
  ['outing', 'movie', '영화'], ['outing', 'exhibition', '전시'], ['outing', 'sports', '경기 관람'], ['outing', 'themepark', '놀이공원'],
  ['outing', 'zoo', '동물원'], ['outing', 'flowers', '꽃구경'], ['outing', 'heritage', '고궁'], ['outing', 'market', '시장'],
  ['outing', 'food', '맛집'], ['outing', 'people', '모임'], ['outing', 'seminar', '세미나'],
  ['outing', 'sea', '바다 나들이'], ['outing', 'mountain', '산 나들이'], ['outing', 'pool', '물놀이'],
  ['routine', 'music', '음악 레슨'], ['routine', 'workout', '운동'], ['routine', 'study', '공부'], ['routine', 'work', '일'],
  ['routine', 'art', '그림'], ['routine', 'craft', '만들기'], ['routine', 'cooking', '요리'], ['routine', 'cafe', '카페'],
  ['routine', 'food', '맛집'], ['routine', 'event', '공연'], ['routine', 'plain', '자주 간 곳'],
  ['habit', 'music', '음악'], ['habit', 'workout', '운동'], ['habit', 'study', '공부'], ['habit', 'work', '일'],
  ['habit', 'art', '그림'], ['habit', 'craft', '만들기'], ['habit', 'cooking', '요리'], ['habit', 'plain', '꾸준히 한 일'],
];
export function kindName(kind, sub, place) {
  const hit = KINDS.find(([k, s2]) => k === kind && s2 === sub);
  const named = place && !['해외', '국내 여행지'].includes(place);
  if (kind === 'trip' && (!hit || sub === 'plain' || sub === 'abroad') && named) return `${place} 여행`;
  if (hit) return hit[2];
  return kind === 'trip' ? '여행' : kind === 'outing' ? '나들이' : kind === 'routine' ? '자주 간 곳' : ACTIVITY_KO[sub] || '꾸준히 한 일';
}

const ONE_DAY = /이날|하루|당일|\{wd\}|\{d\}| 날|날 /;

function extraFor(L, pick, e, f) {
  const keys = [];
  if (e.kind !== 'habit') {
    if (f.food && e.sub !== 'food') keys.push('food');
    if (f.scene && !['sea', 'mountain', 'flowers'].includes(e.sub)) keys.push('scene');
    if (e.content?.share && e.content.share((p) => p.group === 'people') >= 0.2 && !['people', 'wedding', 'babyparty', 'birthday', 'graduation'].includes(e.sub)) keys.push('people');
  }
  if (e.kind === 'trip' && f.days >= 4) keys.push('longTrip');
  if (e.kind === 'outing' && f.days === 1 && f.n >= 60) keys.push('manyShots');
  for (const k of keys) { const s = pick(L.extra[k], f); if (s) return s; }
  return null;
}

// 사건 하나의 제목과 설명. 「종류 바꾸기」로 종류가 바뀌면 이 함수로 다시 고른다.
export function composeEpisode(L, pick, e) {
  const f = episodeFacts(e);
  const lib = L.episode[e.kind] || {};
  const pool = [lib[e.sub], lib.plain].filter(Boolean);
  let title = null, body = null;
  // 한 달 안에 끝난 일은 「N월부터 N월까지」 문장을 고르지 않게 끝 달을 비운다
  const v = f.sameMonth && (e.kind === 'routine' || e.kind === 'habit') ? { ...f, m2: null, span: null } : f;
  // 같은 곳에 이틀 넘게 간 나들이에는 「이날」「하루」「요일」「N일」이 든 문장을 고르지 않는다
  const days = (list) => (e.kind === 'outing' && f.days > 1 ? (list || []).filter((t) => !ONE_DAY.test(t)) : list);
  for (const g of pool) { title ||= pick(days(g.title), v); body ||= pick(days(g.body), v); }
  title ||= `${f.m}월 ${f.anyPlace || ''}`.trim();
  body ||= `사진을 ${f.nText}장 찍었어요.`;
  if ((body.match(/[.?!]/g) || []).length < 2) {
    const x = extraFor(L, pick, e, f);
    if (x && `${body} ${x}`.length <= BODY_MAX) body = `${body} ${x}`;
  }
  return {
    kind: e.kind, subtype: e.sub, title, body,
    period: periodOf(e, f), month: monthLabelOf(e, f), name: e.customName || kindName(e.kind, e.sub, f.place), place: f.place,
    teaser: { days: f.days, n: f.nText, m: f.m, d: f.d, oneDay: f.days === 1 },
  };
}
export const TITLE_MAX = 16;
export const BODY_MAX = 75;
export function newPicker(seed) { return picker(seed); }

export async function composeCards({ recap, todos: wanted = [], saju, seed = Date.now() }) {
  const L = await loadLibrary();
  const pick = picker(seed);
  const { episodes, stats } = recap;

  const cards = episodes.map((e) => composeEpisode(L, pick, e));
  // 같은 이름이 둘이면 곳 이름으로 가른다(바다 여행 둘 → 강릉 여행, 제주 여행)
  for (const c of cards) {
    if (cards.filter((x) => x.name === c.name).length < 2 || !c.place) continue;
    c.altName = c.kind === 'trip' ? `${c.place} 여행` : `${c.place} ${c.name}`;
  }
  for (const c of cards) if (c.altName) { c.name = c.altName; delete c.altName; }

  // 시간을 어디에 썼나
  const st = stats;
  const busiest = st.busiestDay;
  const tv = {
    daysWith: st.daysWith, photos: st.photos.toLocaleString('ko-KR'),
    tripDays: st.tripDays, trips: st.trips, outings: st.outings,
    act: st.activities[0]?.name, actDays: st.activities[0]?.days,
    act2: st.activities[1]?.name, act2Days: st.activities[1]?.days,
    food: st.topFood?.[0], foodDays: st.foodDays, peopleDays: st.peopleDays, petDays: st.petDays,
    bm: busiest ? busiest.date.getMonth() + 1 : null, bd: busiest ? busiest.date.getDate() : null, bn: busiest?.n,
    home: st.home,
  };
  const tParts = [];
  for (const k of ['trips', 'activity', 'busiest', 'food', 'people', 'pet']) {
    if (tParts.length >= 2) break;
    const s = pick(L.timeuse.body[k], tv);
    if (s) tParts.push(s);
  }
  const timeuse = {
    period: '2026년',
    title: pick(L.timeuse.title[st.activities.length ? 'activity' : 'plain'], tv) || pick(L.timeuse.title.plain, tv),
    body: tParts.join(' ') || pick(L.timeuse.body.plain, tv),
  };

  // 1년 전체
  const trips = episodes.filter((e) => e.kind === 'trip');
  const outs = episodes.filter((e) => e.kind === 'outing');
  const regular = episodes.filter((e) => e.kind === 'routine' || e.kind === 'habit');
  const tripNames = [...new Set(trips.map((e) => e.place).filter((p) => p && !['해외', '국내 여행지'].includes(p)))];
  const outNames = outs.map((e) => episodeFacts(e)).map((f, i) => ({ f, e: outs[i] }));
  const ov = {
    photos: tv.photos, daysWith: st.daysWith, tripN: trips.length, outN: outs.length,
    trip1: tripNames[0], trip2: tripNames[1], tripDays: st.tripDays,
    out1: outNames[0] ? KO_SUB[outNames[0].e.sub] : null,
    reg1: regular[0] ? (regular[0].kind === 'routine' ? `${regular[0].place || '같은 곳'} ${KO_SUB[regular[0].sub] || ''}`.trim() : ACTIVITY_KO[regular[0].sub]) : null,
    regDays: regular[0]?.dayCount,
  };
  let headline = null;
  for (const k of [trips.length >= 2 && 'trips', trips.length === 1 && 'trip', outs.length >= 2 && 'outings', regular.length && 'regular', 'photos']) {
    if (!k) continue;
    headline = pick(L.overview.headline[k], ov);
    if (headline) break;
  }
  const obody = pick(L.overview.body.days, ov) || pick(L.overview.body.none, ov);

  // 2027
  const todos = wanted.slice(0, 3);
  const fv = { todo: todos[0], todo1: todos[0], todoN: todos.length >= 2 ? todos.length : 0 };
  const ftitle = pick(L.future.title[todos.length ? 'todos' : 'none'], fv) || pick(L.future.title.none, fv);
  const el = saju?.dayMaster?.element || 'none';
  // 할 일 이름이 길면 문장이 카드 칸을 넘으므로 할 일을 넣지 않는 문장을 고른다
  const named = todos.length && todos[0].length <= 14;
  const fortune = pick(L.future.fortune[el]?.[named ? 'todo' : 'none'], fv) || pick(L.future.fortune.none.none, fv);

  return {
    overview: { caption: '2026년 전체', headline, body: obody, photos: tv.photos, daysWith: st.daysWith },
    episodes: cards,
    timeuse,
    future: { caption: '2027년 포춘 쿠키', title: ftitle, todos: todos.length ? todos : L.future.defaultTodos, fortune },
  };
}

export const KO_SUB = {
  wedding: '결혼식', babyparty: '돌잔치', birthday: '생일', graduation: '졸업식',
  concert: '공연', festival: '페스티벌', theater: '연극·뮤지컬', movie: '영화', exhibition: '전시', sports: '경기 관람', themepark: '놀이공원',
  zoo: '동물원·수족관', seminar: '세미나', camping: '캠핑', ski: '스키', pool: '물놀이', heritage: '고궁·절', market: '시장',
  flowers: '꽃구경', sea: '바다', mountain: '산', food: '맛집', people: '모임', cafe: '카페', event: '공연',
  music: '레슨', workout: '운동', study: '공부', work: '일', art: '그림', craft: '만들기', cooking: '요리',
  plants: '식물 가꾸기', reading: '책', hiking: '등산', cycling: '자전거', golf: '골프', game: '게임', fishing: '낚시',
  abroad: '해외여행', plain: '',
};
