// 생일로 사주 간지를 계산한다. 계산은 이 브라우저 안에서만 하고, AI 에는 간지만 보낸다(생일은 보내지 않음).
// 절기 경계는 해마다 하루 안팎 달라지는데 평균 날짜로 잡았다. 재미로 보는 한 문장에는 충분한 정확도다.

const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
const STEMS_KO = '갑을병정무기경신임계';
const BRANCHES_KO = '자축인묘진사오미신유술해';
const STEM_ELEMENT = ['목', '목', '화', '화', '토', '토', '금', '금', '수', '수'];
const STEM_YINYANG = ['양', '음'];
const ELEMENT_IMAGE = {
  '甲': '큰 나무', '乙': '풀과 꽃', '丙': '태양', '丁': '촛불', '戊': '큰 산',
  '己': '논밭의 흙', '庚': '바위와 쇠', '辛': '보석', '壬': '큰 물', '癸': '빗물',
};
// 각 달(寅월부터)이 시작하는 평균 양력 날짜 [월, 일]
const MONTH_START = [[2, 4], [3, 6], [4, 5], [5, 6], [6, 6], [7, 7], [8, 8], [9, 8], [10, 8], [11, 7], [12, 7], [1, 6]];

function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const Y = y + 4800 - a;
  const M = m + 12 * a - 3;
  return d + Math.floor((153 * M + 2) / 5) + 365 * Y + Math.floor(Y / 4) - Math.floor(Y / 100) + Math.floor(Y / 400) - 32045;
}
const mod = (n, m) => ((n % m) + m) % m;
const pillar = (i) => ({ index: i, han: STEMS[i % 10] + BRANCHES[i % 12], ko: STEMS_KO[i % 10] + BRANCHES_KO[i % 12] });

// hourBranch: 0(자시)~11(해시), 모르면 null
export function computeSaju(year, month, day, hourBranch = null) {
  const afterIpchun = month > 2 || (month === 2 && day >= 4);
  const sajuYear = afterIpchun ? year : year - 1;
  const yearIdx = mod(sajuYear - 4, 60);

  // 몇 번째 달인가(寅월=0)
  let monthNo = 11; // 1월 6일 전이면 전년 子월(10)… 아래에서 계산
  const md = month * 100 + day;
  for (let i = 0; i < 12; i++) {
    const [m, d] = MONTH_START[i];
    const [nm, nd] = MONTH_START[(i + 1) % 12];
    const s = m * 100 + d;
    const e = nm * 100 + nd;
    if (s <= e ? md >= s && md < e : md >= s || md < e) { monthNo = i; break; }
  }
  const monthStem = mod((yearIdx % 10 % 5) * 2 + 2 + monthNo, 10);
  const monthBranch = mod(2 + monthNo, 12);
  const monthIdx = sixtyIndex(monthStem, monthBranch);

  const dayIdx = mod(jdn(year, month, day) - 11, 60);

  let hour = null;
  if (hourBranch != null && hourBranch !== '') {
    const h = Number(hourBranch);
    const hourStem = mod((dayIdx % 10 % 5) * 2 + h, 10);
    hour = pillar(sixtyIndex(hourStem, h));
  }

  const dayStem = STEMS[dayIdx % 10];
  return {
    year: pillar(yearIdx),
    month: pillar(monthIdx),
    day: pillar(dayIdx),
    hour,
    dayMaster: {
      han: dayStem,
      ko: STEMS_KO[dayIdx % 10],
      element: STEM_ELEMENT[dayIdx % 10],
      yinyang: STEM_YINYANG[dayIdx % 2],
      image: ELEMENT_IMAGE[dayStem],
    },
  };
}

function sixtyIndex(stem, branch) {
  for (let i = 0; i < 60; i++) if (i % 10 === stem && i % 12 === branch) return i;
  return 0;
}

// 2027년은 丁未년(불·흙). 일간 오행과의 관계를 한 줄로 만든다.
const YEAR_2027 = { han: '丁未', ko: '정미', element: '화', note: '촛불 같은 불과 마른 흙의 해' };
const RELATION = {
  목: '내가 가진 나무가 불을 키우는 해라, 내 것을 꺼내 보여 줄수록 빛나는 흐름',
  화: '같은 불이 겹치는 해라, 함께하는 사람이 늘고 경쟁도 함께 오는 흐름',
  토: '불이 흙을 데워 주는 해라, 도움과 배움이 들어오는 흐름',
  금: '불이 쇠를 다듬는 해라, 압박 속에서 실력이 단단해지는 흐름',
  수: '물이 불을 다스리는 해라, 내가 주도해서 성과를 거두는 흐름',
};

export function sajuSummary(s) {
  if (!s) return null;
  const pillars = [s.year, s.month, s.day, s.hour].filter(Boolean);
  return {
    line: `사주: ${pillars.map((p) => `${p.han}(${p.ko})`).join(' ')}${s.hour ? '' : ', 태어난 시간 모름'}`,
    dayMaster: `일간: ${s.dayMaster.han}(${s.dayMaster.ko}) · ${s.dayMaster.yinyang}${s.dayMaster.element} · ${s.dayMaster.image}`,
    year2027: `2027년: ${YEAR_2027.han}(${YEAR_2027.ko})년, ${YEAR_2027.note}. 일간과의 관계: ${RELATION[s.dayMaster.element]}`,
    label: `${s.dayMaster.han}${s.dayMaster.element === '목' ? '木' : s.dayMaster.element === '화' ? '火' : s.dayMaster.element === '토' ? '土' : s.dayMaster.element === '금' ? '金' : '水'} · 2027 丁未`,
  };
}
