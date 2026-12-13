import puppeteer from 'puppeteer-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--window-size=1400,1150'] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 1150 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2', timeout: 30000 });
await sleep(1000);
// entrar como invitado sin perfil -> demo para ver sidebar
await page.evaluate(() => { const el=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('perfil de ejemplo')); el?.click(); });
await page.waitForSelector('.profile-head', { timeout: 8000 });
await sleep(500);
const hasAnalysisNav = await page.evaluate(() => !!document.querySelector('[data-nav="analysis"]'));
const ses0 = await page.evaluate(() => document.querySelector('.side-account-line')?.textContent.trim() || '(sin bloque sesión)');
console.log('nav Análisis:', hasAnalysisNav, '| sesión inicial:', ses0);
// registrarse desde la sidebar
await page.evaluate(() => document.querySelector('[data-act="account"]')?.click());
await sleep(600);
await page.evaluate(() => document.querySelector('[data-mode="register"]').click());
await page.focus('[data-role="name"]'); await page.keyboard.type('Ana Test');
await page.focus('[data-role="email"]'); await page.keyboard.type('ana@test.com');
await page.focus('[data-role="password"]'); await page.keyboard.type('secreto1');
await page.keyboard.press('Enter');
await sleep(1500);
const ses1 = await page.evaluate(() => document.querySelector('.side-account-line')?.textContent.trim() || '(sin bloque)');
const modal = await page.evaluate(() => !!document.querySelector('[data-role="account-modal"]'));
console.log('tras registro modal:', modal, '| sesión:', ses1);
// salir y volver a entrar
await page.evaluate(() => document.querySelector('[data-act="logout"]')?.click());
await sleep(900);
const ses2 = await page.evaluate(() => document.querySelector('.side-account-line')?.textContent.trim() || '(sin bloque)');
await page.evaluate(() => document.querySelector('[data-act="account"]')?.click());
await sleep(600);
await page.focus('[data-role="email"]'); await page.keyboard.type('ana@test.com');
await page.focus('[data-role="password"]'); await page.keyboard.type('secreto1');
await page.keyboard.press('Enter');
await sleep(1500);
const ses3 = await page.evaluate(() => document.querySelector('.side-account-line')?.textContent.trim() || '(sin bloque)');
console.log('tras salir sesión:', ses2, '| tras login:', ses3);
// análisis demo con Stockfish 19 lite a la profundidad por defecto (18)
await page.evaluate(() => document.querySelector('[data-nav="analysis"]')?.click());
await sleep(700);
await page.evaluate(() => document.querySelector('[data-act="run-demo"]')?.click());
await page.waitForFunction(() => document.querySelector('[data-role="result-card"]')?.textContent.includes('Stockfish 19 lite'), { timeout: 180000, polling: 500 }); // 26 jugadas a profundidad 18: ~10-30s según la máquina
const st = await page.evaluate(() => ({
  board: !!document.querySelector('.analysis-view .board'),
  ply: document.querySelector('[data-role="ply-label"]')?.textContent || '',
  acc: document.querySelector('[data-role="result-card"]')?.textContent.slice(0,140) || ''
}));
console.log('análisis demo:', st.board, st.ply, '|', st.acc.replace(/\s+/g,' ').slice(0,140));
await page.screenshot({ path: 'captures/13-analisis-final.png' });
console.log(errors.length ? 'ERRORES ' + errors.join(' | ') : 'SIN ERRORES');
await browser.close();
