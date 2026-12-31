// JPEG 의 EXIF 에서 찍은 날짜와 GPS 만 읽는다. 파일 앞부분만 읽고, 밖으로 보내지 않는다.
// HEIC 등 다른 형식이면 null 을 돌려주고, 부르는 쪽이 파일 수정 시각으로 대신한다.

const HEAD_BYTES = 256 * 1024;

export async function readExif(file) {
  try {
    const buf = await file.slice(0, HEAD_BYTES).arrayBuffer();
    return parseJpegExif(new DataView(buf));
  } catch {
    return null;
  }
}

export function parseJpegExif(view) {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;
  let off = 2;
  while (off + 4 <= view.byteLength) {
    const marker = view.getUint16(off);
    if ((marker & 0xff00) !== 0xff00) return null;
    const size = view.getUint16(off + 2);
    if (marker === 0xffe1 && off + 10 <= view.byteLength && view.getUint32(off + 4) === 0x45786966) {
      return parseTiff(view, off + 10);
    }
    if (marker === 0xffda) return null; // 이미지 데이터 시작: EXIF 없음
    off += 2 + size;
  }
  return null;
}

function parseTiff(view, start) {
  const little = view.getUint16(start) === 0x4949;
  const u16 = (o) => view.getUint16(start + o, little);
  const u32 = (o) => view.getUint32(start + o, little);
  const inRange = (o, n = 0) => start + o + n <= view.byteLength;

  const readIfd = (ifdOff) => {
    const tags = {};
    if (!inRange(ifdOff, 2)) return tags;
    const count = u16(ifdOff);
    for (let i = 0; i < count; i++) {
      const e = ifdOff + 2 + i * 12;
      if (!inRange(e, 12)) break;
      tags[u16(e)] = { type: u16(e + 2), count: u32(e + 4), valueOff: e + 8 };
    }
    return tags;
  };
  const ascii = (t) => {
    const ptr = t.count > 4 ? u32(t.valueOff) : t.valueOff;
    let s = '';
    for (let i = 0; i < t.count - 1 && inRange(ptr + i, 1); i++) s += String.fromCharCode(view.getUint8(start + ptr + i));
    return s;
  };
  const rationals = (t) => {
    const ptr = u32(t.valueOff);
    const out = [];
    for (let i = 0; i < t.count; i++) {
      if (!inRange(ptr + i * 8, 8)) break;
      const d = u32(ptr + i * 8 + 4);
      out.push(d ? u32(ptr + i * 8) / d : 0);
    }
    return out;
  };

  const ifd0 = readIfd(u32(4));
  const result = { date: null, lat: null, lon: null };

  const exifPtr = ifd0[0x8769];
  if (exifPtr) {
    const exif = readIfd(u32(exifPtr.valueOff));
    const dt = exif[0x9003] || exif[0x9004];
    if (dt) result.date = parseExifDate(ascii(dt));
  }
  if (!result.date && ifd0[0x0132]) result.date = parseExifDate(ascii(ifd0[0x0132]));

  const gpsPtr = ifd0[0x8825];
  if (gpsPtr) {
    const gps = readIfd(u32(gpsPtr.valueOff));
    if (gps[2] && gps[4]) {
      const [a, b, c] = rationals(gps[2]);
      const [d, e, f] = rationals(gps[4]);
      let lat = a + b / 60 + c / 3600;
      let lon = d + e / 60 + f / 3600;
      if (gps[1] && ascii({ ...gps[1], count: 2 }) === 'S') lat = -lat;
      if (gps[3] && ascii({ ...gps[3], count: 2 }) === 'W') lon = -lon;
      if (lat || lon) { result.lat = lat; result.lon = lon; }
    }
  }
  return result;
}

function parseExifDate(s) {
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})/.exec(s || '');
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return isNaN(d) ? null : d;
}
