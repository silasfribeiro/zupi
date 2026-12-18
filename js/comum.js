// Partes usadas por várias telas: navegação de baixo e selo de sincronização.
import * as G from './drive.js';
import { ic, esc, toast } from './ui.js';

export const ir = (hash) => { if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };

/** Barra de navegação de baixo (telas principais). */
export function nav(ativa) {
  const itens = [['inicio', '#/', 'home', 'Início'], ['listas', '#/listas', 'list', 'Listas'], ['historico', '#/historico', 'clock', 'Compras'], ['precos', '#/precos', 'tag', 'Preços'], ['ajustes', '#/ajustes', 'gear', 'Ajustes']];
  return `<nav class="nav"><div class="dentro">${itens.map(([id, href, icone, txt]) =>
    `<a href="${href}" class="${ativa === id ? 'on' : ''}">${ic(icone)}${txt}</a>`).join('')}</div></nav>`;
}

/** Selo de sincronização (Drive). Toque: sincroniza ou entra de novo. */
export function seloSync() {
  if (!G.googleConfigurado()) return '';
  const s = G.statusSync();
  if (!G.conectado()) return `<a class="sync" href="#/ajustes">${ic('cloudOff')}Só no celular</a>`;
  const txt = { ok: 'Sincronizado', sincronizando: 'Sincronizando', entrar: 'Toque para sincronizar', erro: 'Erro ao sincronizar', offline: 'Sem internet', local: 'Só no celular' }[s.fase] || '';
  const icone = s.fase === 'ok' ? 'cloud' : s.fase === 'sincronizando' ? 'sync' : 'cloudOff';
  return `<button class="sync ${s.fase}" id="bSync" title="${esc(s.msg || '')}">${ic(icone)}${txt}</button>`;
}
export function ligarSeloSync(raiz) {
  const b = raiz.querySelector('#bSync');
  if (!b) return;
  b.onclick = () => {
    const s = G.statusSync();
    if (s.fase === 'entrar') G.entrarComGoogle();
    else if (s.fase === 'erro') toast(s.msg || 'Erro ao sincronizar');
    else G.sincronizar();
  };
}

