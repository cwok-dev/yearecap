// 웹앱 파일을 www/ 로 모은다. 안드로이드 앱(Capacitor)은 www/ 를 앱 안에 넣는다.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
const out = 'www';
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/vendor`, { recursive: true });
for (const f of ['index.html', 'styles.css', 'src', 'fonts', 'assets']) cpSync(f, `${out}/${f}`, { recursive: true });
// 앱 안에서만 쓰는 Capacitor 브리지(ESM 한 파일)
cpSync('node_modules/@capacitor/core/dist/index.js', `${out}/vendor/capacitor-core.js`);
console.log('www/ ready');
