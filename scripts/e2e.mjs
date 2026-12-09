// Recorrido real con Chrome headless: landing -> demo -> perfil -> clon -> táctica -> lección.
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SHOT = (n) => `C:/Users/tonyq/AppData/Local/Temp/shots/e2e-${n}.png`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--window-size=1400,1000'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 1000 });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

const click = async (text) => {
  const ok = await page.evaluate((t) => {
    const els = [...document.querySelectorAll('button, a')];
    const el = els.find((b) => b.textContent.trim().includes(t));
    if (el) { el.click(); return true; }
    return false;
  }, text);
  if (!ok) throw new Error('No encontré el botón: ' + text);
};

const squareCenter = async (sq) => {
  await page.waitForSelector(`.square[aria-label^="${sq}"]`, { timeout: 8000 });
  const box = await page.$eval(`.square[aria-label^="${sq}"]`, (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.click(box.x, box.y);
};

await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2', timeout: 30000 });
await sleep(900);
await page.screenshot({ path: SHOT('01-landing') });

// 1) Perfil de ejemplo
await click('Ver con perfil de ejemplo');
await page.waitForSelector('.profile-head', { timeout: 8000 });
await sleep(700);
await page.screenshot({ path: SHOT('02-dashboard') });

// 2) Clon: jugar e4 -> el clon responde con su repertorio
await click('Jugar contra mi clon');
await page.waitForSelector('.board', { timeout: 8000 });
await sleep(500);
await page.screenshot({ path: SHOT('03-clone-start') });
await squareCenter('e2');
await sleep(300);
await squareCenter('e4');
await sleep(4500);
await page.screenshot({ path: SHOT('04-clone-moved') });
const note = await page.evaluate(() => document.querySelector('.bot-note')?.textContent ?? '');
console.log('Nota clon tras e4:', note.slice(0, 140));

// 3) Táctica: vuelve al inicio y entra
await click('Táctica');
await page.waitForSelector('.board', { timeout: 8000 });
await sleep(600);
await page.screenshot({ path: SHOT('05-tactics') });

// 4) Lecciones
await click('Lecciones');
await page.waitForSelector('.board', { timeout: 8000 });
await sleep(500);
await click('Empezar');
await sleep(400);
await page.screenshot({ path: SHOT('06-lessons') });

// 5) Progreso
await click('Progreso');
await sleep(600);
await page.screenshot({ path: SHOT('07-progress') });

console.log(errors.length ? 'ERRORES:\n' + errors.join('\n') : 'SIN ERRORES EN CONSOLA');
await browser.close();
