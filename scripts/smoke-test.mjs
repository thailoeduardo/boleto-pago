// Teste de fumaça end-to-end (puppeteer-core + Chrome instalado)
// Uso: node scripts/smoke-test.mjs [url]
// Se a URL não for informada, serve o dist/ localmente na porta 8080.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const SHOTS = '/tmp/bp-shots';
mkdirSync(SHOTS, { recursive: true });

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
  '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

let failures = 0;
const steps = [];
function step(name, fn) {
  steps.push({ name, fn });
}

async function startStaticServer() {
  const dist = join(root, 'dist');
  const server = createServer(async (req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path === '/') path = '/index.html';
      let file = join(dist, path);
      if (!file.startsWith(dist)) { res.writeHead(403); res.end(); return; }
      if (!existsSync(file) && !path.includes('.')) file = join(dist, 'index.html');
      const data = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, resolve));
  return server;
}

async function startAndServe() {
  const server = await startStaticServer();
  const { port } = server.address();
  return { server, url: `http://localhost:${port}/` };
}

async function main() {
  // Se uma URL for passada (ex.: dev server), usa-a; senão serve o dist/ localmente
  const argvUrl = process.argv[2];
  const { server, url } = argvUrl ? { server: null, url: argvUrl } : await startAndServe();

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-notifications'],
  });

  const page = await browser.newPage();
  if (process.env.NO_ICONS) {
    await page.addInitScript(() => {
      window.__BP_NO_ICONS = true;
    });
  }
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.setUserAgent(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  );

  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));
  page.on('response', (res) => {
    if (res.status() >= 400) console.log(`[http ${res.status()}] ${res.url()}`);
  });

  const $ = async (sel, timeout = 8000) => {
    await page.waitForSelector(sel, { timeout, visible: true });
    return page.$(sel);
  };
  const text = (sel) => page.$eval(sel, (el) => el.textContent.trim()).catch(() => '');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- testes ----------
  step('carrega o app e mostra a tela de login', async () => {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await $('h1');
    const h1 = await text('h1');
    if (!h1.includes('Boleto Pago')) throw new Error(`h1 = "${h1}"`);
  });

  step('entra no modo demo e abre o dashboard', async () => {
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('button')].some(
          (b) => b.textContent.includes('dados de demonstração') && b.offsetParent !== null,
        ),
      { timeout: 15000 },
    );
    await page.evaluate(() => {
      const demo = [...document.querySelectorAll('button')].find((b) =>
        b.textContent.includes('dados de demonstração'),
      );
      if (demo) demo.click();
    });
    await page.waitForFunction(
      () => document.querySelector('#view')?.textContent?.includes('Saldo atual'),
      { timeout: 15000 },
    );
    await page.screenshot({ path: join(SHOTS, '1-dashboard.png') });
  });

  step('dashboard exibe saldo, contas a vencer e gráficos', async () => {
    await $('.chart-wrap');
    await sleep(600); // Chart.js renderiza async
    const pie = await page.$('#chart-pie');
    const bars = await page.$('#chart-bars');
    if (!pie || !bars) throw new Error('gráficos não renderizaram');
    const body = await text('body');
    if (!body.includes('A vencer')) throw new Error('seção "a vencer" ausente');
  });

  step('registra lançamento pela entrada rápida (FAB + teclado)', async () => {
    await page.evaluate(() => {
      const fab = document.querySelector('button[aria-label="Novo lançamento"]');
      if (fab) fab.click();
    });
    await page.waitForFunction(
      () => document.querySelector('dialog.modal')?.open && document.querySelectorAll('.keypad-btn').length >= 11,
      { timeout: 8000 },
    );
    await page.evaluate(() => {
      const press = (label) => {
        const btn = [...document.querySelectorAll('.keypad-btn')].find((b) => b.textContent.trim() === label);
        if (!btn) throw new Error(`keypad ${label} não encontrado`);
        btn.click();
      };
      ['1', '2', '3', '4', '5', '6'].forEach(press); // 123456 → R$ 1.234,56
      const input = document.querySelector('input[placeholder*="Supermercado"]');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'Pizza com amigos');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.screenshot({ path: join(SHOTS, '2-quick-entry.png') });
    await page.evaluate(() => {
      const save = [...document.querySelectorAll('button')].find(
        (b) => b.textContent.trim() === 'Salvar' && !b.hasAttribute('disabled'),
      );
      save.click();
    });
    await page.waitForFunction(
      () => [...document.querySelectorAll('.toast .alert')].some((a) => a.textContent.includes('registrada')),
      { timeout: 8000 },
    );
  });

  step('extrato mostra o novo lançamento e permite marcar como pago', async () => {
    await page.evaluate(() => {
      location.hash = '#/lancamentos';
    });
    await page.waitForFunction(
      () => document.querySelector('#view')?.textContent?.includes('Pizza com amigos'),
      { timeout: 10000 },
    );
    await page.screenshot({ path: join(SHOTS, '3-lancamentos.png') });
    // marca como pago
    await page.evaluate(() => {
      const items = [...document.querySelectorAll('li')];
      const item = items.find((li) => li.textContent.includes('Pizza com amigos'));
      const btn = item?.querySelector('button');
      if (btn && btn.textContent.includes('Pagar')) btn.click();
    });
    await sleep(500);
    const body = await text('body');
    if (!body.includes('Pago')) throw new Error('status pago não aplicado');
  });

  step('filtro de mês do extrato funciona', async () => {
    await page.evaluate(() => {
      const input = document.querySelector('input[type="month"]');
      input.value = '2020-01';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await sleep(400);
    const body = await text('body');
    if (body.includes('Pizza com amigos')) throw new Error('filtro de mês não aplicou');
    // restaura
    await page.evaluate(() => {
      const toggle = document.querySelector('button[title*="Desativar"]');
      if (toggle) toggle.click();
    });
    await sleep(300);
  });

  step('contas e boletos listam recorrências', async () => {
    await page.evaluate(() => {
      location.hash = '#/contas';
    });
    await page.waitForFunction(
      () => document.querySelector('#view')?.textContent?.includes('Todo dia'),
      { timeout: 10000 },
    );
    const body = await text('body');
    if (!body.includes('Aluguel') || !body.includes('Internet fibra')) {
      throw new Error('contas demo não listadas');
    }
    await page.screenshot({ path: join(SHOTS, '4-contas.png') });
  });

  step('relatórios renderizam gráfico de área e opções de exportação', async () => {
    await page.evaluate(() => {
      location.hash = '#/relatorios';
    });
    await page.waitForSelector('#chart-area', { timeout: 10000, visible: true });
    await sleep(600);
    const area = await page.$('#chart-area');
    if (!area) throw new Error('gráfico de área ausente');
    const body = await text('body');
    if (!body.includes('Exportar mês') || !body.includes('Backup')) {
      throw new Error('opções de exportação ausentes');
    }
    await page.screenshot({ path: join(SHOTS, '5-relatorios.png') });
  });

  step('categorias mostram orçamentos e modal de criação', async () => {
    await page.evaluate(() => {
      location.hash = '#/categorias';
    });
    await page.waitForFunction(
      () => document.querySelector('#view')?.textContent?.includes('Nova categoria'),
      { timeout: 10000 },
    );
    const body = await text('body');
    if (!body.includes('Alimentação')) throw new Error('categorias ausentes');
    await page.screenshot({ path: join(SHOTS, '6-categorias.png') });
  });

  step('configurações: troca de tema funciona', async () => {
    await page.evaluate(() => {
      location.hash = '#/configuracoes';
    });
    await page.waitForFunction(
      () => document.querySelector('#view')?.textContent?.includes('Aparência'),
      { timeout: 10000 },
    );
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const dark = btns.find((b) => b.textContent.trim() === 'Escuro');
      dark.click();
    });
    await sleep(300);
    const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    if (theme !== 'night') throw new Error(`tema escuro não aplicado (${theme})`);
    await page.screenshot({ path: join(SHOTS, '7-config-dark.png') });
  });

  step('persistência: recarrega e continua logado com dados', async () => {
    await page.evaluate(() => {
      location.hash = '#/dashboard';
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => document.querySelector('#view')?.textContent?.includes('Saldo atual'),
      { timeout: 15000 },
    );
    // confere se o usuário segue logado e os dados vieram do cache local
    await page.evaluate(() => {
      location.hash = '#/lancamentos';
    });
    await page.waitForFunction(
      () => document.querySelector('#view')?.textContent?.includes('Pizza com amigos'),
      { timeout: 10000 },
    );
    await page.screenshot({ path: join(SHOTS, '8-persistencia.png') });
  });

  step('PWA: manifest e service worker disponíveis', async () => {
    const res = await page.goto(url.replace(/\/$/, '') + '/manifest.webmanifest', {
      waitUntil: 'domcontentloaded',
    });
    if (!res.ok()) throw new Error(`manifest HTTP ${res.status()}`);
    const manifest = await res.json();
    if (manifest.name !== 'Boleto Pago' || !manifest.icons?.length) {
      throw new Error('manifest inválido');
    }
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const swState = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return 'unsupported';
      const reg = await navigator.serviceWorker.getRegistration();
      return reg ? reg.active?.state || 'no-active' : 'none';
    });
    if (swState === 'unsupported' || swState === 'none') {
      throw new Error(`service worker ausente (${swState})`);
    }
  });

  // ---------- execução ----------
  let allPassed = true;
  const stepTimeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error(`estouro de ${ms}ms`)), ms));
  for (const s of steps) {
    process.stderr.write(`▶ ${s.name}\n`);
    try {
      await Promise.race([s.fn(), stepTimeout(30000)]);
      console.log(`✅ ${s.name}`);
    } catch (e) {
      allPassed = false;
      failures++;
      console.log(`❌ ${s.name}: ${e.message}`);
    }
  }

  if (consoleErrors.length) {
    console.log('\n⚠️  Erros de console detectados:');
    for (const err of [...new Set(consoleErrors)].slice(0, 10)) console.log('  -', err);
  }

  await browser.close();
  if (server) server.close();
  console.log(`\n${allPassed ? '🎉 TODOS OS TESTES PASSARAM' : `❌ ${failures} teste(s) falharam`} — screenshots em ${SHOTS}`);
  process.exit(allPassed ? 0 : 1);
}

main().catch((e) => {
  console.error('Falha fatal:', e);
  process.exit(1);
});
