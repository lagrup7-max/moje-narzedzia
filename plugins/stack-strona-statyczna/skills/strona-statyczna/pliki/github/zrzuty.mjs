// Zrzuty kluczowych ekranów w szerokości telefonu (paczka stack-strona-statyczna, wywołuje .github/workflows/zrzuty.yml).
// Użycie: node .github/zrzuty.mjs <folder strony> <folder na zrzuty>
// Ekrany: .github/ekrany.txt, linia "nazwa ścieżka" (np. "start /"); bez pliku: jeden ekran "start /".
// Sprawdza też: błędy w konsoli, przewijanie w bok, odpowiedź serwera. Wynik: <folder na zrzuty>/raport.md.
// Nie blokuje PR (kod 0) - chyba że strona nie wstaje wcale (kod 1). Blokujące testy są w tests/.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(path.resolve('package.json'))('playwright');

const root = path.resolve(process.argv[2] || '.');
const out = path.resolve(process.argv[3] || 'zrzuty-out');
fs.mkdirSync(out, { recursive: true });
const plik = path.join(root, '.github', 'ekrany.txt');
const ekrany = fs.existsSync(plik)
  ? fs.readFileSync(plik, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/))
  : [['start', '/']];

const typy = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!p.startsWith(root)) { r.writeHead(403); r.end(); return; }
  if (p.endsWith(path.sep) || p === root) p = path.join(p, 'index.html');
  fs.readFile(p, (e, d) => {
    if (e) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': typy[path.extname(p)] || 'application/octet-stream' }); r.end(d);
  });
}).listen(0);
const baza = `http://localhost:${srv.address().port}`;

const b = await chromium.launch();
const kontekst = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const wiersze = ['| Ekran | Wynik |', '|---|---|'];
let wstalo = 0;
for (const [nazwa, sciezka = '/'] of ekrany) {
  const pg = await kontekst.newPage();
  const bledy = [];
  pg.on('console', m => { if (m.type() === 'error') bledy.push(m.text()); });
  pg.on('pageerror', e => bledy.push(e.message));
  const uwagi = [];
  try {
    const odp = await pg.goto(baza + sciezka, { waitUntil: 'networkidle', timeout: 20000 });
    if (!odp || odp.status() >= 400) uwagi.push(`serwer: ${odp ? odp.status() : 'brak odpowiedzi'}`);
    else wstalo++;
    const wBok = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wBok > 1) uwagi.push(`przewija się w bok o ${wBok} px`);
    await pg.screenshot({ path: path.join(out, `${nazwa}.png`), fullPage: true });
  } catch (e) {
    uwagi.push('nie otworzył się: ' + e.message.split('\n')[0]);
  }
  if (bledy.length) uwagi.push(`błędy w konsoli: ${bledy.length} (${bledy[0].slice(0, 120)})`);
  wiersze.push(`| ${nazwa} (\`${sciezka}\`) | ${uwagi.length ? '⚠ ' + uwagi.join('; ') : 'OK'} |`);
  console.log(nazwa, uwagi.length ? uwagi.join('; ') : 'OK');
  await pg.close();
}
await b.close(); srv.close();
fs.writeFileSync(path.join(out, 'raport.md'), wiersze.join('\n') + '\n');
process.exit(wstalo ? 0 : 1);
