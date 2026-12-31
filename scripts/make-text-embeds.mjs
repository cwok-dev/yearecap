// 사진 분류에 쓰는 낱말(LABELS)의 CLIP 글자 임베딩을 PC 에서 한 번 계산해 src/copy/clip-text.json 에 둔다.
// 폰은 글자 모델(64MB 이상)을 내려받지 않고 이 파일(약 50KB)만 쓴다. LABELS 를 바꾸면 다시 실행한다.
import { writeFileSync } from 'node:fs';
import { AutoTokenizer, CLIPTextModelWithProjection } from '@huggingface/transformers';
import { LABELS, MODEL } from '../src/classify.js';

const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const model = await CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: 'fp32' });
const inputs = tokenizer(LABELS.map((l) => l[0]), { padding: true, truncation: true });
const { text_embeds } = await model(inputs);
const rows = text_embeds.tolist().map((r) => {
  const n = Math.hypot(...r);
  return r.map((x) => Math.round((x / n) * 1e4) / 1e4);
});
writeFileSync('src/copy/clip-text.json', JSON.stringify({ model: MODEL, labels: LABELS.map((l) => l[0]), vectors: rows }));
console.log(`wrote ${rows.length} vectors × ${rows[0].length}`);
