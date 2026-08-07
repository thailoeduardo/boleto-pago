// Teste 2: lançamentos gerados aparecem em outros meses? Persistência após reload?
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DPORT = 9223;
const BASE = 'http://localhost:5173';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync('/tmp/bp-cdp-profile', { recursive: true });
const chrome = spawn(CHROME, [
  '--headless', '--disable-gpu', '--no-sandbox',
  `--remote-debugging-port=${DPORT}`,
  '--user-data-dir=/tmp/bp-cdp-profile',
  '--window-size=1280,900',
  'about:blank',
], { stdio: 'ignore' });

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = [];
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners) fn(msg);
      }
    };
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    return new CDP(ws);
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result?.value;
  }
}

async function waitForDebugger(retries = 25) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DPORT}/json/list`);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(400);
  }
  throw new Error('Chrome não subiu');
}

const errors = [];
const targets = await waitForDebugger();
const page = targets.find((t) => t.type === 'page');
const cdp = await CDP.connect(page.webSocketDebuggerUrl);
await cdp.send('Runtime.enable');
await cdp.send('Page.enable');
await cdp.send('Log.enable');
cdp.listeners.push((msg) => {
  if (msg.method === 'Runtime.exceptionThrown') {
    errors.push('exception: ' + (msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text));
  } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
    errors.push('log: ' + msg.params.entry.text);
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    errors.push('console.error: ' + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
});

const waitFor = async (fn, timeout = 12000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await cdp.eval(fn)) return true; } catch {}
    await sleep(400);
  }
  return false;
};
const goto = async (path) => {
  await cdp.send('Page.navigate', { url: BASE + path });
  await waitFor(`document.readyState === 'complete' && (window.Alpine !== undefined)`, 15000);
  await sleep(1200);
};

// login demo + cria conta (dia 20 — mês atual já passou → gera a partir de SETEMBRO)
await goto('/login.html');
await waitFor(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.innerText.includes('demonstração')); if (!b) return false; b.click(); return true; })()`, 10000);
await waitFor(`document.body.innerText.includes('Saldo atual')`, 12000);

await goto('/contas.html');
await waitFor(`document.body.innerText.includes('Contas e Boletos')`, 8000);
await cdp.eval(`(async () => {
  const page = Alpine.$data(document.querySelector('#view'));
  page.novo();
  page.form.nome = 'Energia Teste';
  page.form.valorStr = '200,00';
  page.form.diaVencimento = 20;
  await page.salvar();
})()`);
await sleep(600);
console.log('conta criada:', await cdp.eval(`Alpine.store('data').contas.some(c => c.nome === 'Energia Teste')`));
console.log('datas geradas:', await cdp.eval(`(() => {
  const d = Alpine.store('data');
  const c = d.contas.find(x => x.nome === 'Energia Teste');
  return d.lancamentos.filter(l => l.conta_id === c.id).map(l => l.data).join(',');
})()`));

// lançamentos: mês atual (Agosto) — a conta dia 20 gerou a partir de setembro?
await goto('/lancamentos.html');
await waitFor(`document.body.innerText.includes('Lançamentos')`, 8000);
const mesAtual = await cdp.eval(`Alpine.$data(document.querySelector('#view')).filtroMes`);
console.log('filtroMes atual:', mesAtual);
console.log('itens no mês atual:', await cdp.eval(`document.querySelectorAll('ul.divide-y li').length`));

// navega para setembro
await cdp.eval(`(() => {
  const page = Alpine.$data(document.querySelector('#view'));
  page.filtroMes = '2026-09';
})()`);
await sleep(800);
console.log('itens em 2026-09:', await cdp.eval(`document.querySelectorAll('ul.divide-y li').length`));
console.log('texto setembro:', await cdp.eval(`document.body.innerText.includes('Energia Teste')`));

// persistência: reload
await goto('/contas.html');
await waitFor(`document.body.innerText.includes('Contas e Boletos')`, 8000);
console.log('conta persiste após reload:', await cdp.eval(`Alpine.store('data').contas.some(c => c.nome === 'Energia Teste')`));
console.log('lançamentos após reload:', await cdp.eval(`Alpine.store('data').lancamentos.length`));

if (errors.length) {
  console.log('\n⚠️ Erros:');
  [...new Set(errors)].slice(0, 8).forEach((e) => console.log('  -', e.slice(0, 300)));
} else {
  console.log('\n✅ Sem erros de console.');
}
chrome.kill();
