// Histórico de preço por produto (e por mercado).
import * as D from '../js/dados.js';
import { ic, esc, money, folha } from '../js/ui.js';
import { nav } from '../js/comum.js';
import { normalizar } from '../js/texto.js';

export default function telaPrecos(el) {
  let busca = '';
  el.innerHTML = `<div class="tela">
    <div class="topo"><div class="tit"><h1>Preços</h1><small>Quanto você pagou em cada produto</small></div></div>
    <div class="busca">${ic('search')}<input id="q" placeholder="Buscar produto" autocomplete="off"></div>
    <div id="res"></div>
  </div>${nav('precos')}`;
  const res = el.querySelector('#res');

  function desenhar() {
    const q = normalizar(busca);
    const ps = D.produtosComPreco().filter(p => !q || normalizar(p.nome).includes(q));
    res.innerHTML = ps.map(p => {
      const v = p.anterior ? Math.round((p.ultimo.preco / p.anterior.preco - 1) * 100) : 0;
      return `<button class="preco-linha" data-k="${esc(p.chave)}"><span class="tx"><b>${esc(p.nome)}</b>
        <small>${p.n} ${p.n === 1 ? 'registro' : 'registros'} · menor ${money(p.min)} · maior ${money(p.max)}</small></span>
        <span style="text-align:right"><b>${money(p.ultimo.preco)}${p.ultimo.porKg ? '/kg' : ''}</b>${v ? `<small class="${v > 0 ? 'subiu' : 'desceu'}" style="display:block">${v > 0 ? '▲' : '▼'} ${Math.abs(v)}%</small>` : ''}</span></button>`;
    }).join('') || `<div class="vazio"><p>${busca ? 'Nada encontrado.' : 'Nenhum preço ainda.'}</p><p class="small">Os preços entram quando você digita, fala ("o arroz custou 25,90") ou fotografa a etiqueta durante a compra.</p></div>`;
    res.querySelectorAll('[data-k]').forEach(b => b.onclick = () => detalhe(b.dataset.k));
  }

  function detalhe(chave) {
    const h = D.historicoPrecos(chave);
    if (!h.length) return;
    const porMercado = {};
    for (const p of h) (porMercado[p.mercadoId || '-'] ||= []).push(p);
    folha(`<h2>${esc(h.at(-1).nome)}</h2>${grafico(h)}
      ${Object.entries(porMercado).map(([m, ps]) => `<h3 style="margin-top:12px">${ic('store')} ${esc(D.mercado(m)?.nome || 'Sem mercado')}</h3>
        ${ps.slice().reverse().map(p => `<div class="preco-linha"><span class="tx">${new Date(p.data).toLocaleDateString('pt-BR')}</span><b>${money(p.preco)}${p.porKg ? '/kg' : ''}</b></div>`).join('')}`).join('')}
      <div class="botoes"><button class="btn sec" data-fechar>Fechar</button></div>`);
  }

  function grafico(h) {
    if (h.length < 2) return '';
    const W = 320, H = 120, pad = 10;
    const vs = h.map(p => p.preco), min = Math.min(...vs), max = Math.max(...vs);
    const x = (i) => pad + (i * (W - 2 * pad)) / (h.length - 1);
    const y = (v) => H - pad - ((v - min) / (max - min || 1)) * (H - 2 * pad);
    const pts = h.map((p, i) => `${x(i).toFixed(1)},${y(p.preco).toFixed(1)}`).join(' ');
    return `<svg class="grafico" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs><linearGradient id="gz" x1="0" x2="1"><stop offset="0" stop-color="#672BFA"/><stop offset=".55" stop-color="#315BFA"/><stop offset="1" stop-color="#35C8F2"/></linearGradient></defs>
      <polyline points="${pts}" fill="none" stroke="url(#gz)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      ${h.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.preco)}" r="3.5" fill="#35C8F2"/>`).join('')}
    </svg><p class="small muted" style="display:flex;justify-content:space-between;margin-top:-4px"><span>menor ${money(min)}</span><span>maior ${money(max)}</span></p>`;
  }

  el.querySelector('#q').addEventListener('input', (e) => { busca = e.target.value; desenhar(); });
  desenhar();
  return { atualizar: desenhar };
}
