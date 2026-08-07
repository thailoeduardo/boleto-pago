// Reprodução: criação de conta recorrente (Chrome headless + CDP)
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

// 1) login demo
await goto('/login.html');
await waitFor(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.innerText.includes('demonstração')); if (!b) return false; b.click(); return true; })()`, 10000);
await waitFor(`document.body.innerText.includes('Saldo atual')`, 12000);
const lancamentosAntes = await cdp.eval(`Alpine.store('data').lancamentos.length`);
console.log('lançamentos antes:', lancamentosAntes);

// 2) contas → nova conta
await goto('/contas.html');
await waitFor(`document.body.innerText.includes('Contas e Boletos')`, 8000);
console.log('contas antes:', await cdp.eval(`Alpine.store('data').contas.length`));

// abre o modal e preenche via componente Alpine
const fill = await cdp.eval(`(async () => {
  const page = Alpine.$data(document.querySelector('#view'));
  page.novo();
  page.form.nome = 'Conta Teste';
  page.form.valorStr = '1.234,56';
  page.form.diaVencimento = 10;
  return { categoriaId: page.form.categoriaId, podeSalvar: page.podeSalvar };
})()`);
console.log('form antes de salvar:', JSON.stringify(fill));

// salva
const salvar = await cdp.eval(`(async () => {
  const page = Alpine.$data(document.querySelector('#view'));
  try {
    await page.salvar();
    return { ok: true };
  } catch (e) {
    return { ok: false, err: e.message, stack: (e.stack || '').slice(0, 500) };
  }
})()`);
console.log('salvar:', JSON.stringify(salvar));

await sleep(800);
console.log('contas depois:', await cdp.eval(`Alpine.store('data').contas.length`));
console.log('formOpen depois:', await cdp.eval(`Alpine.$data(document.querySelector('#view')).formOpen`));
const detalhes = await cdp.eval(`(() => {
  const d = Alpine.store('data');
  const c = d.contas.find(x => x.nome === 'Conta Teste');
  if (!c) return { achou: false, contas: d.contas.map(x => x.nome) };
  const gerados = d.lancamentos.filter(l => l.conta_id === c.id);
  return {
    achou: true,
    conta: { id: c.id, dia: c.dia_vencimento, gerado_ate: c.gerado_ate },
    gerados: gerados.length,
    datas: gerados.map(l => l.data).slice(0, 5),
    lancamentosTotal: d.lancamentos.length,
  };
})()`);
console.log('detalhes:', JSON.stringify(detalhes, null, 2));

if (errors.length) {
  console.log('\n⚠️ Erros de console:');
  [...new Set(errors)].slice(0, 8).forEach((e) => console.log('  -', e.slice(0, 300)));
} else {
  console.log('\n✅ Sem erros de console.');
}
chrome.kill();
