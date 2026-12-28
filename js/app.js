// Zupi: início do app, rotas e barra de navegação.
import * as D from './dados.js';
import * as G from './drive.js';
import { esc, toast } from './ui.js';
import { seloSync, ligarSeloSync } from './comum.js';
import telaInicio from '../telas/inicio.js';
import telaListas from '../telas/listas.js';
import telaLista from '../telas/lista.js';
import telaHistorico, { telaCompra } from '../telas/historico.js';
import telaPrecos from '../telas/precos.js';
import telaAjustes, { telaMercados } from '../telas/ajustes.js';
import telaRecebida from '../telas/recebida.js';

const app = document.getElementById('app');
let atual = null;  // { atualizar?, sair? }


const ROTAS = [
  [/^#?\/?$/, () => telaInicio],
  [/^#\/listas$/, () => telaListas],
  [/^#\/lista\/([\w-]+)$/, () => telaLista],
  [/^#\/historico$/, () => telaHistorico],
  [/^#\/compra\/([\w-]+)$/, () => telaCompra],
  [/^#\/precos$/, () => telaPrecos],
  [/^#\/ajustes$/, () => telaAjustes],
  [/^#\/mercados$/, () => telaMercados],
  [/^#\/l\/([\w-]+)\/([\w-]+)$/, () => telaRecebida],
];

// Nível da tela: abas (0) e telas de dentro (1). Define o sentido da transição.
const nivel = (h) => (/^#\/(lista|compra|l)\//.test(h) || h === '#/mercados' ? 1 : 0);
const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
let hashAnterior = null;

function rota() {
  const h = location.hash || '#/';
  const antes = hashAnterior;
  hashAnterior = h;
  if (antes === null || semMovimento.matches) { trocarTela(h); return; }
  const dir = nivel(h) > nivel(antes) ? 'frente' : nivel(h) < nivel(antes) ? 'volta' : 'aba';
  document.documentElement.dataset.dir = dir;
  if (document.startViewTransition) document.startViewTransition(() => trocarTela(h));
  else { trocarTela(h); app.querySelector('.tela')?.classList.add('entra-' + dir); }
}

function trocarTela(h) {
  atual?.sair?.();
  atual = null;
  G.listaAberta(null);
  for (const [re, tela] of ROTAS) {
    const m = h.match(re);
    if (m) { atual = tela()(app, ...m.slice(1)) || {}; window.scrollTo(0, 0); return; }
  }
  location.hash = '#/';
}

// Mudanças nos dados (deste celular ou de quem compartilha a lista): atualiza a tela aberta.
let rafAtualizar = 0;
D.aoMudar(() => {
  cancelAnimationFrame(rafAtualizar);
  rafAtualizar = requestAnimationFrame(() => atual?.atualizar?.());
});
G.aoMudarStatus(() => {
  document.querySelectorAll('.sync').forEach(el => { const t = document.createElement('div'); t.innerHTML = seloSync(); el.replaceWith(t.firstElementChild || ''); });
  ligarSeloSync(document);
});

async function iniciar() {
  await D.carregar();
  await D.carregarAjustes();
  const retorno = await G.tratarRetornoDoGoogle();
  await G.iniciar();
  if (retorno?.ok && retorno.acao === 'conectar') {
    try { await G.conectar(); toast('Pronto! Suas listas estão salvas no seu Google Drive.'); }
    catch (e) { toast(e.message); }
  }
  if (retorno?.erro) toast('O Google não autorizou. Tente de novo.');
  // Primeira vez: já começa com uma lista
  if (!D.listas().length && !/^#\/l\//.test(location.hash)) D.criarLista('Mercado');
  abrirNaCompra();
  window.addEventListener('hashchange', rota);
  rota();
  fecharAbertura();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

/** Com uma compra sua aberta, o app já abre na lista: no mercado, cada toque a menos conta. */
function abrirNaCompra() {
  if (!/^#?\/?$/.test(location.hash)) return;
  const eu = G.primeiroNome();
  const l = D.listas().find(x => x.compra && (!x.compra.por || !eu || x.compra.por === eu) && Date.now() - x.compra.inicio < 6 * 3600e3);
  if (l) history.replaceState(null, '', '#/lista/' + l.id);
}

/** Some com a abertura quando o logo terminar de ser desenhado (e o app estiver pronto). */
function fecharAbertura() {
  const ab = document.getElementById('abertura');
  if (!ab) return;
  const fechar = () => { if (!ab.isConnected || ab.classList.contains('saindo')) return; ab.classList.add('saindo'); setTimeout(() => ab.remove(), 550); };
  ab.addEventListener('click', fechar);  // tocar pula a abertura
  if (semMovimento.matches) { setTimeout(fechar, 400); return; }
  // Desenho termina em ~2,8 s depois que começou; deixa o logo pronto um instante e sai.
  const esperar = () => {
    if (window.__abInicio == null) { requestAnimationFrame(esperar); return; }
    setTimeout(fechar, Math.max(0, window.__abInicio + 3100 - performance.now()));
  };
  esperar();
}

iniciar().catch((e) => {
  fecharAbertura();
  console.error(e);
  app.innerHTML = `<div class="tela"><div class="card"><h2>Não consegui abrir o Zupi</h2><p class="muted">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Tentar de novo</button></div></div>`;
});
