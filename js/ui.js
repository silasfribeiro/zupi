// Utilitários de interface: ícones, formatação, folhas (bottom sheet), avisos.
const P = {
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2l2.7 12.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 1.9-1.6L22 7H5.1"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  whats: '<path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.4z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.4-2-1-.9.8c-1-.4-1.8-1.2-2.2-2.2l.8-.9-1-2L9 9.5z"/>',
  store: '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9h18v1.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/><path d="M5 13v8h14v-8"/>',
  receipt: '<path d="M5 2h14v20l-2.5-1.5L14 22l-2-1.5-2 1.5-2.5-1.5L5 22z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  edit: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  cloud: '<path d="M17.5 19H7a5 5 0 1 1 1.6-9.7A6 6 0 0 1 20 11a4 4 0 0 1-2.5 8z"/>',
  cloudOff: '<path d="M17.5 19H7a5 5 0 1 1 1.6-9.7A6 6 0 0 1 20 11a4 4 0 0 1-2.5 8z"/><path d="M3 3l18 18"/>',
  sync: '<path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-3.9 3.1-7 7-7s7 3.1 7 7"/><path d="M16 4a4 4 0 0 1 0 8"/><path d="M22 21c0-3-1.8-5.6-4.5-6.6"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  trend: '<path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
};
export const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const money = (v) => brl.format(Number(v) || 0);
export const qtdTxt = (q, un) => {
  const n = Number(q) || 1;
  const t = String(Math.round(n * 1000) / 1000).replace('.', ',');
  if (!un || un === 'un') return n === 1 ? '' : t + '×';
  return `${t} ${un}`;
};
export const dataBR = (d) => d ? new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '';
export const dataHoraBR = (d) => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
export const paraValor = (s) => { const t = String(s ?? '').trim().replace(/\s|R\$/g, ''); if (!t) return null; const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return n > 0 ? Math.round(n * 100) / 100 : null; };
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

let toastTimer;
export function toast(msg, { acao, aoAgir, ms = 2600 } = {}) {
  const t = document.getElementById('toast');
  t.innerHTML = `<span>${esc(msg)}</span>${acao ? `<button>${esc(acao)}</button>` : ''}`;
  t.classList.add('on');
  if (acao) t.querySelector('button').onclick = () => { t.classList.remove('on'); aoAgir?.(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), acao ? Math.max(ms, 4500) : ms);
}

/** Folha que sobe de baixo. Devolve { el, fechar }. [aoFechar] roda ao fechar de qualquer jeito. */
export function folha(html, { aoFechar, classe = '' } = {}) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="folha ${classe}" role="dialog"><div class="pega"></div>${html}</div>`;
  document.body.appendChild(bg);
  requestAnimationFrame(() => bg.classList.add('on'));
  let fechada = false;
  const fechar = (v) => {
    if (fechada) return; fechada = true;
    bg.classList.remove('on');
    setTimeout(() => bg.remove(), 220);
    aoFechar?.(v);
  };
  if (!classe.includes('fixa')) bg.addEventListener('click', (e) => { if (e.target === bg) fechar(); });
  bg.querySelectorAll('[data-fechar]').forEach(b => b.addEventListener('click', () => fechar()));
  const el = bg.querySelector('.folha');
  if (el.lastElementChild.matches('.botoes')) el.classList.add('com-botoes');
  return { el, fechar };
}

export function confirmar(titulo, texto = '', { ok = 'Confirmar', perigo = false } = {}) {
  return new Promise((res) => {
    const { el, fechar } = folha(`<h2>${esc(titulo)}</h2>${texto ? `<p class="muted">${texto}</p>` : ''}
      <div class="botoes"><button class="btn sec" data-fechar>Cancelar</button><button class="btn ${perigo ? 'perigo' : ''}" id="ok">${esc(ok)}</button></div>`,
      { aoFechar: (v) => res(!!v) });
    el.querySelector('#ok').onclick = () => fechar(true);
  });
}

export function pedirTexto(titulo, { valor = '', placeholder = '', ok = 'Salvar', tipo = 'text', dica = '' } = {}) {
  return new Promise((res) => {
    const { el, fechar } = folha(`<h2>${esc(titulo)}</h2>${dica ? `<p class="muted small">${dica}</p>` : ''}
      <input class="campo" id="t" type="${tipo}" ${tipo === 'text' ? 'autocapitalize="sentences"' : 'inputmode="decimal"'} value="${esc(valor)}" placeholder="${esc(placeholder)}">
      <div class="botoes"><button class="btn sec" data-fechar>Cancelar</button><button class="btn" id="ok">${esc(ok)}</button></div>`,
      { aoFechar: (v) => res(v ?? null) });
    const inp = el.querySelector('#t');
    setTimeout(() => { inp.focus(); inp.select(); }, 250);
    const enviar = () => { const v = inp.value.trim(); if (v) fechar(v); };
    el.querySelector('#ok').onclick = enviar;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviar(); });
  });
}

/** Lista de opções numa folha. [opcoes]: [{ valor, texto, sub?, icone? }]. Devolve o valor ou null. */
export function escolher(titulo, opcoes, { extra = '' } = {}) {
  return new Promise((res) => {
    const { el, fechar } = folha(`<h2>${esc(titulo)}</h2><div class="opcoes">${opcoes.map((o, i) =>
      `<button class="opcao${o.atual ? ' atual' : ''}" data-i="${i}">${o.icone ? `<span class="op-ic">${o.icone}</span>` : ''}<span class="op-tx"><b>${esc(o.texto)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>${o.atual ? ic('check') : ''}</button>`).join('')}</div>${extra}`,
      { aoFechar: (v) => res(v === undefined ? null : v) });
    el.querySelectorAll('.opcao').forEach(b => b.onclick = () => fechar(opcoes[Number(b.dataset.i)].valor));
    el.querySelectorAll('[data-valor]').forEach(b => b.onclick = () => fechar(b.dataset.valor));
  });
}

/** Folha de "aguarde" com texto que pode mudar. */
export function carregando(texto) {
  const { el, fechar } = folha(`<div class="aguarde"><div class="spin"></div><p id="tx">${esc(texto)}</p><div class="barra"><i id="br"></i></div></div>`, { classe: 'fixa' });
  return {
    texto(t, p) { el.querySelector('#tx').textContent = t; const b = el.querySelector('.barra'); b.style.display = p == null ? 'none' : 'block'; if (p != null) el.querySelector('#br').style.width = Math.round(p * 100) + '%'; },
    fechar,
  };
}

export const vibrar = (ms = 12) => { try { navigator.vibrate?.(ms); } catch (_) {} };

// Teclado aberto onde a tela não encolhe sozinha (iPhone): a barra e as folhas sobem junto.
// Mede de novo logo depois: em alguns celulares a tela encolhe um instante após o aviso, e a barra ficava alta demais.
const vv = globalThis.visualViewport;
function medirTeclado() {
  const coberto = vv.scale > 1.01 ? 0 : Math.round(innerHeight - vv.height);
  document.documentElement.style.setProperty('--teclado', (coberto > 80 ? coberto : 0) + 'px');
}
if (vv) {
  let depois;
  const medir = () => { medirTeclado(); clearTimeout(depois); depois = setTimeout(medirTeclado, 250); };
  vv.addEventListener('resize', medir);
  addEventListener('resize', medir);
}
