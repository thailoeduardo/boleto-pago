// Teste 3: fluxo real pela UI (cliques)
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

// login demo
await goto('/login.html');
await waitFor(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.innerText.includes('demonstração')); if (!b) return false; b.click(); return true; })()`, 10000);
await waitFor(`document.body.innerText.includes('Saldo atual')`, 12000);

await goto('/contas.html');
await waitFor(`document.body.innerText.includes('Contas e Boletos')`, 8000);

// 1) clica em "Nova conta"
console.log('modal abre:', await cdp.eval(`(() => {
  const btn = [...document.querySelectorAll('button')].find(b => b.innerText.includes('Nova conta'));
  btn.click();
  return true;
})()`));
await sleep(400);
console.log('dialog open:', await cdp.eval(`document.querySelector('#modal-conta').open`));

// 2) preenche campos pela UI (dispara eventos reais)
const preencher = await cdp.eval(`(() => {
  const d = document.querySelector('#modal-conta');
  const set = (sel, val, elType) => {
    const el = d.querySelector(sel);
    if (elType === 'select') {
      const opt = [...el.options].find(o => o.textContent.includes(val));
      if (opt) el.value = opt.value;
    } else {
      el.value = val;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  set('.input[placeholder*="Aluguel"]', 'Academia');
  set('.input[placeholder="0,00"]', '89,90');
  set('.input[type="number"]', '15');
  return true;
})()`);
await sleep(300);
console.log('podeSalvar:', await cdp.eval(`Alpine.$data(document.querySelector('#view')).podeSalvar`));
console.log('form:', await cdp.eval(`JSON.stringify({ nome: Alpine.$data(document.querySelector('#view')).form.nome, valorStr: Alpine.$data(document.querySelector('#view')).form.valorStr, dia: Alpine.$data(document.querySelector('#view')).form.diaVencimento, cat: !!Alpine.$data(document.querySelector('#view')).form.categoriaId })`));

// 3) submete o form (Enter no submit)
await cdp.eval(`(() => {
  const d = document.querySelector('#modal-conta');
  d.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
})()`);
await sleep(1200);

console.log('formOpen depois:', await cdp.eval(`Alpine.$data(document.querySelector('#view')).formOpen`));
console.log('conta salva:', await cdp.eval(`Alpine.store('data').contas.some(c => c.nome === 'Academia')`));
console.log('gerados:', await cdp.eval(`(() => {
  const d = Alpine.store('data');
  const c = d.contas.find(x => x.nome === 'Academia');
  if (!c) return 'sem conta';
  return d.lancamentos.filter(l => l.conta_id === c.id).length;
})()`));

if (errors.length) {
  console.log('\n⚠️ Erros:');
  [...new Set(errors)].slice(0, 8).forEach((e) => console.log('  -', e.slice(0, 300)));
} else {
  console.log('\n✅ Sem erros de console.');
}
chrome.kill();
