// 폰 브라우저 안에서 CLIP 모델로 사진 종류를 나눈다. 사진은 밖으로 나가지 않는다.
// 모델 파일만 Hugging Face 에서 한 번 내려받는다(브라우저 캐시에 남을 수 있음).

const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';
export const MODEL = 'Xenova/clip-vit-base-patch32';

// [영어 프롬프트, 갈래, 우리말 이름, 열쇠]. 누구의 사진첩에서든 흔히 나오는 장면을 넓게 적는다.
// 갈래: food·scenery·people·pet·event(행사)·activity(꾸준히 하는 일)·travel·other
export const LABELS = [
  ['a photo of a cup of coffee or a cafe drink', 'food', '커피', 'coffee'],
  ['a photo of cake, dessert or ice cream', 'food', '디저트', 'dessert'],
  ['a photo of bread or pastry', 'food', '빵', 'bread'],
  ['a photo of grilled meat or barbecue', 'food', '고기', 'meat'],
  ['a photo of noodles or ramen', 'food', '면 요리', 'noodles'],
  ['a photo of korean food with rice and side dishes', 'food', '한식', 'korean'],
  ['a photo of a hot pot or stew', 'food', '찌개·전골', 'stew'],
  ['a photo of sushi, sashimi or seafood', 'food', '해산물', 'seafood'],
  ['a photo of pizza, burger or pasta', 'food', '양식', 'western'],
  ['a photo of fried chicken or street food snacks', 'food', '치킨·분식', 'snack'],
  ['a photo of fruit', 'food', '과일', 'fruit'],
  ['a photo of beer, wine or cocktails', 'food', '술', 'drinks'],
  ['a photo of a buffet table with many dishes', 'food', '뷔페', 'buffet'],
  ['a photo of the sea and a beach', 'scenery', '바다', 'sea'],
  ['a photo of a harbor with boats', 'scenery', '항구', 'harbor'],
  ['a photo of mountains or a forest trail', 'scenery', '산', 'mountain'],
  ['a photo of a waterfall or a valley stream', 'scenery', '계곡', 'valley'],
  ['a photo of a lake or a river with a bridge', 'scenery', '강·호수', 'river'],
  ['a photo of a rural field or countryside', 'scenery', '들판', 'countryside'],
  ['a photo of a sunset or a colorful sky', 'scenery', '노을', 'sunset'],
  ['a photo of the sky and clouds', 'scenery', '하늘', 'sky'],
  ['a photo of a city skyline or street at night', 'scenery', '야경', 'night'],
  ['a photo of flowers or cherry blossoms', 'scenery', '꽃', 'flowers'],
  ['a photo of autumn leaves', 'scenery', '단풍', 'autumn'],
  ['a photo of snow and a winter landscape', 'scenery', '눈', 'snow'],
  ['a photo of a city park with trees and paths', 'scenery', '공원', 'park'],
  ['a photo of a city street or a building', 'scenery', '거리', 'street'],
  ['a photo of a traditional palace or temple', 'scenery', '고궁·절', 'heritage'],
  ['a photo of fireworks in the night sky', 'scenery', '불꽃놀이', 'fireworks'],
  ['a photo of a christmas tree or holiday lights', 'scenery', '트리·조명', 'lights'],
  ['a selfie or a portrait of a person', 'people', '사람', 'portrait'],
  ['a mirror selfie showing an outfit', 'people', '거울 셀카', 'outfit'],
  ['a group photo of friends or family', 'people', '함께', 'group'],
  ['a photo of a baby or a small child', 'people', '아이', 'child'],
  ['a photo of a dog or a cat', 'pet', '반려동물', 'pet'],
  ['a photo of a wedding ceremony with a bride and groom', 'event', '결혼식', 'wedding'],
  ['a photo of a wedding hall decorated with flowers and chandeliers', 'event', '결혼식', 'wedding'],
  ['a photo of a birthday party with a cake and candles', 'event', '생일', 'birthday'],
  ["a photo of a baby's first birthday party table", 'event', '돌잔치', 'babyparty'],
  ['a photo of a graduation ceremony', 'event', '졸업식', 'graduation'],
  ['a photo of a concert stage with lights and a crowd', 'event', '공연', 'concert'],
  ['a photo of an outdoor music festival crowd', 'event', '페스티벌', 'festival'],
  ['a photo of a parade or a street festival', 'event', '축제', 'festival'],
  ['a photo of a theater stage play or a musical', 'event', '연극·뮤지컬', 'theater'],
  ['a photo of a movie theater screen or a movie poster', 'event', '영화', 'movie'],
  ['a photo of an art exhibition in a gallery or museum', 'event', '전시', 'exhibition'],
  ['a photo of a sports game in a stadium', 'event', '경기', 'sports'],
  ['a photo of an amusement park ride', 'event', '놀이공원', 'themepark'],
  ['a photo of animals at a zoo or fish in an aquarium', 'event', '동물원·수족관', 'zoo'],
  ['a photo of a presentation at a conference or seminar', 'event', '발표·세미나', 'seminar'],
  ['a photo of a traditional market or street stalls', 'event', '시장', 'market'],
  ['a photo of a church or cathedral interior', 'event', '성당·교회', 'church'],
  ['a photo of a piano, guitar or musical instrument being played', 'activity', '악기', 'music'],
  ['a photo of a music practice room with a microphone', 'activity', '연습실', 'music'],
  ['a photo of gym equipment or a workout', 'activity', '운동', 'workout'],
  ['a photo of yoga or pilates', 'activity', '요가·필라테스', 'workout'],
  ['a photo of running shoes or a running track', 'activity', '달리기', 'workout'],
  ['a photo of an indoor climbing wall', 'activity', '클라이밍', 'workout'],
  ['a photo of people hiking with backpacks', 'activity', '등산', 'hiking'],
  ['a photo of a bicycle ride', 'activity', '자전거', 'cycling'],
  ['a photo of a golf course or golf swing', 'activity', '골프', 'golf'],
  ['a photo of skiing or snowboarding', 'activity', '스키·보드', 'ski'],
  ['a photo of a swimming pool or a water park', 'activity', '수영장', 'pool'],
  ['a photo of fishing with a fishing rod', 'activity', '낚시', 'fishing'],
  ['a photo of books, notes and studying at a desk', 'activity', '공부', 'study'],
  ['a photo of an open book being read', 'activity', '책', 'reading'],
  ['a photo of a laptop and a work desk in an office', 'activity', '일', 'work'],
  ['a photo of a whiteboard or slides in a meeting room', 'activity', '회의', 'work'],
  ['a photo of a drawing, painting or sketchbook', 'activity', '그림', 'art'],
  ['a photo of handmade crafts', 'activity', '만들기', 'craft'],
  ['a photo of knitting or sewing', 'activity', '뜨개·바느질', 'craft'],
  ['a photo of cooking in a home kitchen', 'activity', '요리', 'cooking'],
  ['a photo of baking bread or cookies at home', 'activity', '베이킹', 'cooking'],
  ['a photo of potted plants or gardening', 'activity', '식물', 'plants'],
  ['a photo of a board game or a video game', 'activity', '게임', 'game'],
  ['a photo of an airport or an airplane window view', 'travel', '비행기', 'flight'],
  ['a photo of a hotel room with a bed', 'travel', '숙소', 'stay'],
  ['a photo of a train or a station platform', 'travel', '기차', 'train'],
  ['a photo of a highway seen from inside a car', 'travel', '드라이브', 'drive'],
  ['a photo of a famous tourist landmark', 'travel', '관광지', 'landmark'],
  ['a photo of a camping tent and a campfire', 'travel', '캠핑', 'camping'],
  ['a photo of a hot spring or a spa', 'travel', '온천', 'spa'],
  ['a screenshot of a phone screen or a document', 'other', '캡처', 'screen'],
  ['a photo of a receipt, a sign or printed text', 'other', '글자', 'text'],
  ['a photo of products on shelves in a store', 'other', '쇼핑', 'shopping'],
  ['a photo of furniture and a living room interior', 'other', '집 안', 'home'],
  ['a photo of a hospital or a clinic', 'other', '병원', 'hospital'],
  ['a photo of a parcel box or a product unboxing', 'other', '물건', 'stuff'],
  ['a photo of clothes or shoes', 'other', '옷·신발', 'stuff'],
  ['a photo of a parked car', 'other', '자동차', 'car'],
  ['a photo of an empty apartment room or moving boxes', 'other', '이사', 'moving'],
  ['a photo of makeup or nail art', 'other', '뷰티', 'beauty'],
  ['a blurry or very dark accidental photo', 'other', '흔들린 사진', 'blur'],
];

let state = null;

// 그래픽 칩(WebGPU)을 쓸 수 있으면 53MB 짜리 q4f16, 아니면 89MB 짜리 q8 을 CPU 로 돌린다.
async function pickDevice() {
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    if (adapter) return { device: 'webgpu', dtype: 'q4f16' };
  } catch { /* 그래픽 칩을 못 쓰면 CPU 로 */ }
  return { device: 'wasm', dtype: 'q8' };
}

export async function loadClassifier(onProgress) {
  if (state) return state;
  const tf = await import(/* @vite-ignore */ LIB);
  tf.env.allowLocalModels = false;
  // 낱말 쪽 임베딩은 PC 에서 미리 계산해 둔 파일을 쓴다(scripts/make-text-embeds.mjs).
  const text = await (await fetch(new URL('./copy/clip-text.json', import.meta.url))).json();
  if (text.labels.join('|') !== LABELS.map((l) => l[0]).join('|')) {
    throw new Error('clip-text.json 이 LABELS 와 다릅니다. scripts/make-text-embeds.mjs 를 다시 돌리세요.');
  }
  const progress_callback = (p) => {
    if (p.status === 'progress' && p.total) onProgress?.(p.file, p.loaded, p.total);
  };
  const processor = await tf.AutoProcessor.from_pretrained(MODEL);
  let pick = await pickDevice();
  let visionModel;
  try {
    visionModel = await tf.CLIPVisionModelWithProjection.from_pretrained(MODEL, { ...pick, progress_callback });
  } catch (e) {
    if (pick.device === 'wasm') throw e;
    pick = { device: 'wasm', dtype: 'q8' };
    visionModel = await tf.CLIPVisionModelWithProjection.from_pretrained(MODEL, { ...pick, progress_callback });
  }
  state = { tf, processor, visionModel, textVecs: text.vectors, device: pick.device };
  return state;
}

export const BATCH = 8;

// blobs: 작게 줄인 JPEG 여러 장. 돌려주는 값: 같은 순서의 { group, label, score } 배열
export async function classifyBatch(blobs) {
  const { tf, processor, visionModel, textVecs } = state;
  const images = await Promise.all(blobs.map((b) => tf.RawImage.fromBlob(b)));
  const inputs = await processor(images);
  const { image_embeds } = await visionModel(inputs);
  return normalizeRows(image_embeds.tolist()).map((vec) => {
    const logits = textVecs.map((t) => 100 * dot(t, vec));
    const max = Math.max(...logits);
    const exps = logits.map((x) => Math.exp(x - max));
    const sum = exps.reduce((a, b) => a + b, 0);
    const order = exps.map((e, i) => [i, e / sum]).sort((a, b) => b[1] - a[1]);
    const best = order[0][0];
    // top: 위에서 다섯 개의 [열쇠, 확률]. 사건 종류는 사진 여러 장의 확률을 합쳐 정한다.
    const top = order.slice(0, 5).map(([i, p]) => [LABELS[i][3], Math.round(p * 1000) / 1000, LABELS[i][1]]);
    return { group: LABELS[best][1], label: LABELS[best][2], key: LABELS[best][3], score: order[0][1], top };
  });
}

export async function classify(blob) {
  return (await classifyBatch([blob]))[0];
}

function dot(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }
function normalizeRows(rows) {
  return rows.map((r) => { const n = Math.hypot(...r) || 1; return r.map((x) => x / n); });
}
