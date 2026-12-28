// Início: a lista para comprar agora e o resumo dos gastos (mês, categorias, mercados, preços).
import * as D from '../js/dados.js';
import * as G from '../js/drive.js';
import { ic, esc, money } from '../js/ui.js';
import { nav, seloSync, ligarSeloSync, ir } from '../js/comum.js';
import { nomeCategoria } from '../js/categorias.js';
import { valorDe } from '../js/peso.js';
import { valores } from '../js/compras.js';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const chaveMes = (d) => { const x = new Date(d); return x.getFullYear() * 12 + x.getMonth(); };
const pct = (v) => (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: v < 0.1 ? 1 : 0 }) + '%';

/** Gastos das compras por mês, categoria e mercado. Exportado para testes. */
export function resumir(compras, mesSel, hoje = new Date()) {
  const quanto = valores(compras), valorCompra = (c) => quanto.get(c); // a mesma nota conta uma vez só
  const porMes = new Map();
  for (const c of compras) porMes.set(chaveMes(c.fim), [...(porMes.get(chaveMes(c.fim)) || []), c]);
  const doMes = porMes.get(mesSel) || [];
  const gasto = doMes.reduce((s, c) => s + valorCompra(c), 0);

  // Comparação justa: no mês atual, compara com o mesmo pedaço do mês passado (até o mesmo dia).
  const atual = mesSel === chaveMes(hoje);
  const dia = hoje.getDate();
  const anteriores = (porMes.get(mesSel - 1) || []).filter(c => !atual || new Date(c.fim).getDate() <= dia);
  const gastoAnt = anteriores.reduce((s, c) => s + valorCompra(c), 0);

  const cats = {}, mercs = {};
  let somaItens = 0;
  for (const c of doMes) {
    for (const i of c.itens) { const v = valorDe(i); if (!v) continue; somaItens += v; (cats[i.categoria || 'outros'] ||= { v: 0, n: 0 }); cats[i.categoria || 'outros'].v += v; cats[i.categoria || 'outros'].n++; }
    const m = c.mercadoId || '_';
    (mercs[m] ||= { v: 0, n: 0, id: c.mercadoId }); mercs[m].v += valorCompra(c); mercs[m].n++;
  }
  const categorias = Object.entries(cats).map(([id, x]) => ({ id, ...x, p: somaItens ? x.v / somaItens : 0 })).sort((a, b) => b.v - a.v);
  const mercados = Object.values(mercs).sort((a, b) => b.v - a.v);
  const meses = [];
  const fimGraf = Math.max(mesSel, chaveMes(hoje));
  for (let k = fimGraf - 5; k <= fimGraf; k++) meses.push({ k, v: (porMes.get(k) || []).reduce((s, c) => s + valorCompra(c), 0) });
  return { gasto, gastoAnt, compras: doMes.length, categorias, mercados, meses, atual };
}

/** Número que sobe de 0 até o valor (ao abrir o Início). */
function contar(alvo) {
  if (!alvo || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const fim = +alvo.dataset.valor, t0 = performance.now(), dur = 700;
  if (!fim) return;
  const passo = (t) => {
    const x = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - x, 3);
    alvo.textContent = money(fim * e);
    if (x < 1 && alvo.isConnected) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

export default function telaInicio(el) {
  let mesSel = chaveMes(new Date());
  let todasCats = false;
  let primeira = true;  // anima só ao abrir a tela, não a cada mudança nos dados

  function listaPrincipal() {
    const ls = D.listas();
    const ativa = ls.find(l => l.compra);
    if (ativa) return ativa;
    return ls.map(l => ({ l, falta: D.itensDa(l.id).filter(i => !i.pego).length })).sort((a, b) => b.falta - a.falta)[0]?.l || null;
  }

  function cartaoLista() {
    const l = listaPrincipal();
    if (!l) return `<div class="hero"><div class="hero-tx"><small>Sua lista</small><b>Comece uma lista</b><span>Fale os itens: "2 leites, pão e café"</span></div>
      <button class="mic" id="bVoz" aria-label="Criar lista por voz">${ic('mic')}</button></div>`;
    const itens = D.itensDa(l.id), falta = itens.filter(i => !i.pego).length;
    const t = D.totais(l.id, l.compra?.mercadoId || l.mercadoId);
    const merc = D.mercado(l.compra?.mercadoId)?.nome;
    const sub = l.compra ? `${merc ? esc(merc) + ' · ' : ''}${falta === 1 ? 'falta 1' : `faltam ${falta}`}`
      : falta ? `${falta} ${falta === 1 ? 'item' : 'itens'}${t.previsto ? ' · previsto ' + money(t.previsto) : ''}` : 'Toque no microfone e fale o que falta';
    return `<div class="hero ${l.compra ? 'ativa' : ''}">
      <button class="hero-tx" id="bAbrir" data-lista="${l.id}"><small>${l.compra ? 'Comprando agora' : 'Sua lista'}</small><b>${esc(l.nome)}</b><span>${sub}</span>${falta ? `<span class="hero-itens">${esc(D.itensOrdenados(l.id, l.compra?.mercadoId || l.mercadoId).filter(i => !i.pego).map(i => i.nome).join(', '))}</span>` : ''}</button>
      <button class="mic" id="bVoz" data-lista="${l.id}" aria-label="Adicionar itens por voz">${ic('mic')}</button></div>`;
  }

  function grafico(meses) {
    const max = Math.max(...meses.map(m => m.v), 1);
    return `<div class="barras">${meses.map(m => `<button class="col ${m.k === mesSel ? 'on' : ''}" data-mes="${m.k}" aria-label="${MESES[m.k % 12]}: ${money(m.v)}">
      <span class="trilho"><i style="height:${m.v ? Math.max(4, Math.round(m.v / max * 100)) : 0}%"></i></span><small>${MESES[m.k % 12].slice(0, 3)}</small></button>`).join('')}</div>`;
  }

  function desenhar() {
    const cs = D.compras();
    const nome = G.conectado() ? G.primeiroNome() : '';
    const r = resumir(cs, mesSel);
    const nomeMes = MESES[mesSel % 12] + (Math.floor(mesSel / 12) !== new Date().getFullYear() ? ' ' + Math.floor(mesSel / 12) : '');
    const dif = r.gastoAnt ? (r.gasto - r.gastoAnt) / r.gastoAnt : null;
    const nMerc = new Set(cs.filter(c => chaveMes(c.fim) === mesSel).map(c => c.mercadoId || '_')).size;
    const altas = D.produtosComPreco().filter(p => p.anterior && p.ultimo.preco > p.anterior.preco * 1.02)
      .map(p => ({ ...p, var: p.ultimo.preco / p.anterior.preco - 1 })).sort((a, b) => b.var - a.var).slice(0, 3);
    const cats = todasCats ? r.categorias : r.categorias.slice(0, 4);
    const maxCat = r.categorias[0]?.v || 1;

    el.innerHTML = `<div class="tela inicio ${primeira ? 'anima' : ''}">
      <div class="topo">
        <div class="logo-topo tit"><img src="icons/logo-marca.png" alt=""><span class="marca">${nome ? 'Olá, ' + esc(nome) : 'Zupi'}</span></div>
        ${seloSync()}
      </div>
      ${cartaoLista()}

      ${cs.length ? `
      <section class="painel">
        <div class="painel-cab"><small>${nomeMes}</small>${dif != null ? `<span class="selo ${dif > 0 ? 'vermelho' : 'verde'}">${ic(dif > 0 ? 'up' : 'down')}${pct(Math.abs(dif))} ${r.atual ? 'vs. mesmo período' : 'vs. mês anterior'}</span>` : ''}</div>
        <div class="grande" data-valor="${r.gasto}">${money(r.gasto)}</div>
        <p class="small muted">${r.compras ? `${r.compras} ${r.compras === 1 ? 'compra' : 'compras'} · ${nMerc} ${nMerc === 1 ? 'mercado' : 'mercados'}` : 'Nenhuma compra neste mês'}</p>
        ${grafico(r.meses)}
      </section>

      ${r.categorias.length ? `<section class="painel">
        <div class="painel-cab"><h3>Por categoria</h3>${r.categorias.length > 4 ? `<button class="link" id="bCats">${todasCats ? 'Ver menos' : 'Ver todas'}</button>` : ''}</div>
        ${cats.map(c => `<div class="barra-linha"><div class="bl-tx"><b>${esc(nomeCategoria(c.id))}</b><span>${money(c.v)}</span></div>
          <div class="bl-trilho"><i style="width:${Math.max(2, c.v / maxCat * 100)}%"></i></div><small>${c.n} ${c.n === 1 ? 'item' : 'itens'} · ${pct(c.p)}</small></div>`).join('')}
      </section>` : ''}

      ${r.mercados.length ? `<section class="painel">
        <div class="painel-cab"><h3>Por mercado</h3><a class="link" href="#/historico">Compras</a></div>
        ${r.mercados.slice(0, 5).map(m => `<div class="linha-val"><span class="tx"><b>${esc(D.mercado(m.id)?.nome || 'Sem mercado')}</b><small>${m.n} ${m.n === 1 ? 'compra' : 'compras'}</small></span><span class="val">${money(m.v)}</span></div>`).join('')}
      </section>` : ''}

      ${altas.length ? `<section class="painel">
        <div class="painel-cab"><h3>Preços que subiram</h3><a class="link" href="#/precos">Preços</a></div>
        ${altas.map(p => `<div class="linha-val"><span class="tx"><b>${esc(p.nome)}</b><small>${money(p.anterior.preco)} → ${money(p.ultimo.preco)}</small></span><span class="val subiu">+${pct(p.var)}</span></div>`).join('')}
      </section>` : ''}
      ` : vazio()}
    </div>${nav('inicio')}`;

    ligarSeloSync(el);
    if (primeira) { primeira = false; contar(el.querySelector('.grande[data-valor]')); }
    el.querySelector('#bAbrir')?.addEventListener('click', (e) => ir('#/lista/' + e.currentTarget.dataset.lista));
    el.querySelector('#bVoz').onclick = (e) => {
      const id = e.currentTarget.dataset.lista || D.criarLista('Mercado');
      sessionStorage.setItem('zupi-voz', '1');
      ir('#/lista/' + id);
    };
    el.querySelectorAll('[data-mes]').forEach(b => b.onclick = () => { mesSel = +b.dataset.mes; desenhar(); });
    const bc = el.querySelector('#bCats'); if (bc) bc.onclick = () => { todasCats = !todasCats; desenhar(); };
  }

  function vazio() {
    const passos = [
      ['mic', 'Fale o que precisa', 'O Zupi separa os itens e organiza por corredor.'],
      ['check', 'Marque no mercado', 'A cada item, diga o preço ou fotografe a etiqueta. O Zupi aprende o caminho do mercado.'],
      ['receipt', 'Finalize a compra', 'Aqui aparecem seus gastos por mês, categoria e mercado.'],
    ];
    const fantasma = [38, 62, 45, 80, 55, 30];
    return `<section class="painel">
        <div class="painel-cab"><small>${MESES[new Date().getMonth()]}</small></div>
        <div class="grande fraco">${money(0)}</div>
        <p class="small muted">Seus gastos aparecem aqui depois da primeira compra.</p>
        <div class="barras fantasma">${fantasma.map(h => `<span class="col"><span class="trilho"><i style="height:${h}%"></i></span><small>&nbsp;</small></span>`).join('')}</div>
      </section>
      <section class="painel">
        <div class="painel-cab"><h3>Como funciona</h3></div>
        ${passos.map(([i, t, s], n) => `<div class="linha-val"><span class="bolha-p num">${n + 1}</span><span class="tx"><b>${t}</b><small>${s}</small></span></div>`).join('')}
      </section>`;
  }

  desenhar();
  return { atualizar: desenhar };
}

