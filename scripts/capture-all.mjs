// Capturas de cada apartado de Gambito (vía demo) + referencia Lichess.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'captures';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--window-size=1400,1100'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 1100 });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

const clickText = async (t) => {
  const ok = await page.evaluate((txt) => {
    const el = [...document.querySelectorAll('button, a')].find((b) => b.textContent.trim().includes(txt));
    if (el) { el.click(); return true; } return false;
  }, t);
  if (!ok) throw new Error('No botón: ' + t);
  return true;
};
const shot = async (n) => { await page.screenshot({ path: `${OUT}/${n}.png` }); console.log('shot', n); };

try {
  await page.goto('http://127.0.0.1:8123/index.html', { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(900);
  await shot('01-landing');
  await clickText('Ver con perfil de ejemplo');
  await page.waitForSelector('.profile-head', { timeout: 8000 });
  await sleep(600); await shot('02-dashboard');
  await clickText('Jugar contra mi clon');
  await page.waitForSelector('.board', { timeout: 8000 });
  await sleep(500); await shot('03-clon');
  await page.evaluate(() => { const el=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Táctica'); el?.click(); });
  await sleep(700); await shot('04-tactica');
  await page.evaluate(() => { const el=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Lecciones'); el?.click(); });
  await sleep(500); await shot('05-lecciones');
  await page.evaluate(() => { const el=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Progreso'); el?.click(); });
  await sleep(600); await shot('06-progreso');
} catch (e) { console.log('GAMBITO ERROR', e.message); }

// Referencia: análisis de Lichess (partida pública con evals)
try {
  const p2 = await browser.newPage();
  await p2.setViewport({ width: 1400, height: 1100 });
  await p2.goto('https://lichess.org/analysis', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(2500);
  await p2.screenshot({ path: `${OUT}/07-lichess-analysis.png` });
  console.log('shot lichess');
  const txt = await p2.evaluate(() => document.body.innerText.slice(0, 1500));
  console.log('LICHESS TEXT:\n' + txt);
} catch (e) { console.log('LICHESS ERROR', e.message); }

console.log(errors.length ? 'ERRORES:\n' + errors.join('\n') : 'SIN ERRORES');
await browser.close();
