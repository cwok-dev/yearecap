// 카드 크기. 꾸밈(themes.js)의 수치는 스타일 예시(328×410)의 단위로 적고, u() 로 1080×1350 에 맞춘다.
export const W = 1080;
export const H = 1350;
export const U = W / 328;
export const u = (n) => n * U;
