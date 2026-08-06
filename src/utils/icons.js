// Renderização de ícones Lucide (v1.x — icons são arrays de [tag, props]).
// ATENÇÃO: não usamos createIcons() do lucide porque ele substitui os
// elementos <i> por <svg> (replaceWith), o que corrompe as referências
// internas do Alpine.js e pode travar a página. Em vez disso, injetamos o SVG
// via innerHTML no próprio elemento — inofensivo para o Alpine.
import { icons } from 'lucide';

const esc = (s) => String(s).replace(/"/g, '&quot;');

/** Monta o SVG inline de um ícone a partir do formato [ [tag, props], ... ] */
export function iconSvg(name, cls = '') {
  const icon = icons[name] || icons.Circle;
  if (!Array.isArray(icon)) return '';
  const attrs = {
    class: cls,
    'stroke-width': 2,
    'aria-hidden': 'true',
  };
  const attrStr = Object.entries(attrs)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(' ');
  const inner = icon
    .map(([tag, props]) => {
      const p = Object.entries(props || {})
        .map(([k, v]) => `${k}="${esc(v)}"`)
        .join(' ');
      return `<${tag} ${p}></${tag}>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" ${attrStr}>${inner}</svg>`;
}

/**
 * Preenche todos os <i data-lucide="..."> com o SVG do ícone.
 * Idempotente e seguro para usar repetidamente (ex.: após render de x-for).
 */
export function refreshIcons() {
  if (window.__BP_NO_ICONS) return;
  const elements = document.querySelectorAll('[data-lucide]');
  for (const el of elements) {
    const name = el.getAttribute('data-lucide');
    const cls = el.getAttribute('class') || '';
    el.setAttribute('class', '');
    el.innerHTML = iconSvg(name, cls);
  }
}

// Exposto globalmente para uso em expressões x-effect / x-html do Alpine
window.refreshIcons = refreshIcons;
window.iconSvg = iconSvg;
