// 안드로이드 앱 안에서만 불러온다. 웹에서는 이 파일을 읽지 않는다.
// vendor/capacitor-core.js 는 scripts/build-www.mjs 가 앱을 만들 때 www/ 에 넣는다.
import { registerPlugin } from '../vendor/capacitor-core.js';
import { placeName } from './places.js';

const Native = registerPlugin('YearecapNative');

function b64ToBlob(b64, type = 'image/jpeg') {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

async function blobToB64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}

// 사진첩에서 이 폰 카메라로 찍은 한 해 사진을 전부 읽는다(화면 캡처·받은 사진 제외). 사진 원본은 앱 밖으로 나가지 않는다.
// 사진 접근을 거부하면 code 가 'denied' 인 오류를 던진다.
export async function readAllPhotos(year, onProgress) {
  const access = await Native.requestPhotoAccess();
  if (access.photos === 'denied') throw Object.assign(new Error('사진 접근을 허용하지 않았어요.'), { code: 'denied' });
  const handle = await Native.addListener('listProgress', (e) => onProgress?.({ step: 1, done: e.done, total: e.total }));
  let res;
  try {
    res = await Native.listPhotos({ year, gps: true, cameraOnly: true });
  } finally {
    handle.remove?.();
  }
  const photos = res.photos.map((r) => {
    const date = new Date(r.t);
    return {
      id: r.id,
      date,
      month: date.getMonth() + 1,
      lat: r.lat ?? null,
      lon: r.lon ?? null,
      place: placeName(r.lat ?? null, r.lon ?? null),
      hasGps: r.lat != null,
      group: null, label: null, key: null, score: 0,
      load: async (size) => b64ToBlob((await Native.thumbnail({ id: r.id, size })).data),
    };
  }).filter((p) => p.date.getFullYear() === year);
  return { photos, partial: access.photos === 'partial', location: access.location };
}

// 권한을 묻지 않고 지금 허용돼 있는지만 본다
export async function photoAllowed() {
  const a = await Native.photoAccess();
  return a.photos !== 'denied';
}
export function openSettings() { return Native.openSettings(); }

export async function saveImages(files) {
  const images = await Promise.all(files.map(async (f) => ({ name: f.name, data: await blobToB64(f) })));
  return Native.saveImages({ images });
}

export async function shareImages(files) {
  const images = await Promise.all(files.map(async (f) => ({ name: f.name, data: await blobToB64(f) })));
  return Native.shareImages({ images });
}

export function cleanup() {
  return Native.cleanup().catch(() => {});
}
