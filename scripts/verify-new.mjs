import puppeteer from 'puppeteer-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--window-size=1400,1150'] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 1150 });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
const click = async (sel, txt) => {
  const ok = await page.evaluate((s, t) => {
    const el = [...document.querySelectorAll(s)].find((b) => b.textContent.trim().includes(t));
    if (el) { el.click(); return true; } return false;
  }, sel, txt);
  if (!ok) throw new Error('no botón ' + sel + ' ' + txt);
};
const results = [];
const check = (n, c, x='') => { results.push([n, !!c]); console.log((c?'OK   ':'FAIL ') + n + (x?' — '+x:'')); };

await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2', timeout: 30000 });
await sleep(900);
await click('button', 'Mi cuenta');
await sleep(600);
await page.screenshot({ path: 'captures/08-cuenta-modal.png' });
check('modal cuenta', await page.$('[data-role="account-modal"]') !== null);
check('campo Client ID Google', await page.evaluate(() => !!document.querySelector('[data-role="gcid"]')));

// crear cuenta
await page.evaluate(() => document.querySelector('[data-mode="register"]').click());
await page.type('[data-role="name"]', 'Ana Test');
await page.type('[data-role="email"]', 'ana@test.com');
await page.type('[data-role="password"]', 'secreto1');
await page.keyboard.press('Enter');
await sleep(1200);
check('registro cierra modal', await page.evaluate(() => !document.querySelector('[data-role="account-modal"]')));
const userName = await page.evaluate(() => document.querySelector('.side-account-line')?.textContent || '');
check('sesión Ana Test', userName.includes('Ana'), userName.trim());

// perfil demo
await page.evaluate(() => { const el=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('perfil de ejemplo')); el?.click(); });
await page.waitForSelector('.profile-head', { timeout: 8000 });
await sleep(500);

// ir a Análisis
await page.evaluate(() => document.querySelector('[data-nav="analysis"]')?.click());
await sleep(800);
await page.screenshot({ path: 'captures/09-analisis-importador.png' });
check('vista análisis', await page.evaluate(() => !!document.querySelector('[data-src="pgn"]')));

// analizar ejemplo (PGN con evals Lichess simuladas via textarea? usamos demo local)
await page.evaluate(() => document.querySelector('[data-src="pgn"]').click());
await page.type('[data-role="pgn"]', '[Event "Ejemplo rapido"]\n[White "Tú"]\n[Black "Rival"]\n[Result "1-0"]\n\n1. e4 { [%eval 0.20] } e5 { [%eval 0.15] } 2. Nf3 { [%eval 0.25] } Nc6 { [%eval 0.20] } 3. Bc4 { [%eval 0.30] } Bc5 { [%eval 0.25] } 4. c3 { [%eval -0.90] } Nf6 { [%eval -0.85] } 5. d4 { [%eval -0.80] } exd4 { [%eval -0.75] } 6. cxd4 { [%eval -0.70] } Bb4+ { [%eval -0.65] } 7. Nc3 { [%eval -0.60] } Nxe4 { [%eval 3.50] } 8. O-O { [%eval 3.40] } Nxc3 { [%eval 3.30] } 9. bxc3 { [%eval 3.20] } Bxc3 { [%eval 3.10] } 1-0');
await page.evaluate(() => document.querySelector('[data-act="run-pgn"]').click());
await sleep(2500);
const hasBoard = await page.evaluate(() => !!document.querySelector('.analysis-view .board'));
const evalTxt = await page.evaluate(() => document.querySelector('[data-role="eval-val"]')?.textContent || '');
const plyTxt = await page.evaluate(() => document.querySelector('[data-role="ply-label"]')?.textContent || '');
check('board análisis', hasBoard, plyTxt);
await page.screenshot({ path: 'captures/10-analisis-tablero.png' });

// avanzar al final
await page.evaluate(() => document.querySelector('[data-act="end"]')?.click());
await sleep(700);
const finalTxt = await page.evaluate(() => document.querySelector('[data-role="ply-label"]')?.textContent || '');
const evalFinal = await page.evaluate(() => document.querySelector('[data-role="eval-val"]')?.textContent || '');
check('ir al final ply 18', finalTxt.includes('18 de 18'), finalTxt + ' eval=' + evalFinal);
await page.screenshot({ path: 'captures/11-analisis-final.png' });

// detalle de jugada grave
const detail = await page.evaluate(() => document.querySelector('[data-role="move-detail"]')?.textContent || '');
const resCard = await page.evaluate(() => document.querySelector('[data-role="result-card"]')?.textContent || '');
check('detalle jugada', detail.length > 20, detail.slice(0,90));
check('resumen precisión', resCard.includes('Precisión'), resCard.slice(0,120));

// flecha teclado atrás
await page.keyboard.press('ArrowLeft');
await sleep(400);
const backTxt = await page.evaluate(() => document.querySelector('[data-role="ply-label"]')?.textContent || '');
check('flecha atrás', backTxt.includes('17 de 18'), backTxt);

// salir y volver a entrar con login
await page.evaluate(() => document.querySelector('[data-act="logout"]')?.click());
await sleep(800);
await page.evaluate(() => document.querySelector('[data-act="account"]')?.click());
await sleep(500);
await page.type('[data-role="email"]', 'ana@test.com');
await page.type('[data-role="password"]', 'secreto1');
await page.keyboard.press('Enter');
await sleep(1200);
check('login ok', await page.evaluate(() => !!document.querySelector('.side-account-line')));
await page.screenshot({ path: 'captures/12-sesion.png' });

console.log(errors.length ? 'ERRORES:\n' + errors.join('\n') : 'SIN ERRORES');
const fails = results.filter(r=>!r[1]).length;
console.log(fails ? fails + ' FALLO(S)' : 'TODO OK (' + results.length + ')');
await browser.close();
process.exit(fails ? 1 : 0);
