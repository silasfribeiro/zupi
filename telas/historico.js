// Histórico de compras e página de uma compra (com a conferência da nota).
import * as D from '../js/dados.js';
import { ic, esc, money, dataHoraBR, qtdTxt, confirmar } from '../js/ui.js';
import { nav, ir } from '../js/comum.js';
import { conferirNota, conferenciaHtml } from './conferencia.js';

export default function telaHistorico(el) {
  function desenhar() {
    const cs = D.compras();
    const mes = new Date().toISOString().slice(0, 7);
    const doMes = cs.filter(c => new Date(c.fim).toISOString().slice(0, 7) === mes);
    const gastoMes = doMes.reduce((s, c) => s + (c.conferencia?.resultado?.aPagar || c.total || 0), 0);
    el.innerHTML = `<div class="tela">
      <div class="topo"><div class="tit"><h1>Compras</h1><small>Histórico e conferência das notas</small></div></div>
      ${cs.length ? `<div class="totais"><div><small>Gasto este mês</small><b>${money(gastoMes)}</b></div><div><small>Compras no mês</small><b>${doMes.length}</b></div></div>` : ''}
      ${cs.map(c => {
        const conf = c.conferencia?.resultado;
        const prob = conf ? conf.problemas : null;
        return `<button class="lista-card" data-c="${c.id}" style="margin-bottom:10px">
          <span class="bolha">${ic(conf ? 'receipt' : 'cart')}</span>
          <span class="info"><b>${esc(D.mercado(c.mercadoId)?.nome || c.listaNome || 'Compra')}</b>
            <small>${dataHoraBR(c.fim)} · ${c.itens.length} itens
            ${conf ? (prob ? ` · <span class="selo" style="background:rgba(255,92,122,.15);color:var(--erro)">${prob} ${prob === 1 ? 'problema' : 'problemas'}</span>` : ' · <span class="selo verde">nota ok</span>') : ''}</small></span>
          <span class="num">${money(conf?.aPagar || c.total)}</span>
        </button>`;
      }).join('') || `<div class="vazio"><img src="icons/logo-marca.png" alt=""><p>Nenhuma compra ainda.</p><p class="small">Quando terminar uma compra numa lista, ela aparece aqui.</p></div>`}
    </div>${nav('historico')}`;
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => ir('#/compra/' + b.dataset.c));
  }
  desenhar();
  return { atualizar: desenhar };
}

export function telaCompra(el, id) {
  function desenhar() {
    const c = D.compra(id);
    if (!c) { el.innerHTML = `<div class="tela"><div class="vazio"><p>Compra não encontrada.</p><a class="btn" href="#/historico">Voltar</a></div></div>`; return; }
    const merc = D.mercado(c.mercadoId);
    const ordem = c.itens.slice().sort((a, b) => (a.pegoEm || 0) - (b.pegoEm || 0));
    el.innerHTML = `<div class="tela">
      <div class="topo"><a class="bt-ic" href="#/historico">${ic('back')}</a>
        <div class="tit"><h2>${esc(merc?.nome || c.listaNome || 'Compra')}</h2><small>${dataHoraBR(c.fim)} · ${esc(c.listaNome || '')}</small></div>
        <button class="bt-ic" id="bApagar" aria-label="Apagar">${ic('trash')}</button></div>
      ${c.conferencia ? conferenciaHtml(c.conferencia) + `<button class="btn sec full" id="bNota" style="margin:8px 0 16px">${ic('camera')}Conferir de novo</button>`
        : `<div class="card grad"><h3>${ic('receipt')} Conferir a nota fiscal</h3><p class="small muted">Tire uma foto do cupom. O Zupi compara com o que você marcou e aponta item cobrado a mais, cobrado duas vezes ou que não veio.</p><button class="btn full" id="bNota">${ic('camera')}Fotografar a nota</button></div>`}
      <h3 style="margin:14px 2px 8px">Itens, na ordem em que foram pegos</h3>
      <div class="itens">${ordem.map((i, n) => `<div class="item"><span class="marcador" style="border:0;background:var(--sup2);font-size:12px;font-weight:800">${n + 1}</span>
        <span class="nome"><b>${qtdTxt(i.qtd, i.unidade) ? `<span class="q">${esc(qtdTxt(i.qtd, i.unidade))}</span> ` : ''}${esc(i.nome)}</b></span>
        ${i.preco ? `<span class="preco">${money(i.porKg ? i.preco : i.preco * (i.qtd || 1))}</span>` : ''}</div>`).join('')}</div>
      <p class="small muted" style="margin-top:10px">Total marcado: <b>${money(c.total)}</b>${c.itens.some(i => !i.preco) ? ' (itens sem preço não entram)' : ''}</p>
    </div>`;
    el.querySelector('#bNota').onclick = () => conferirNota(id);
    el.querySelector('#bApagar').onclick = async () => {
      if (await confirmar('Apagar esta compra?', 'Ela sai do histórico. O que o Zupi aprendeu sobre o mercado continua.', { ok: 'Apagar', perigo: true })) { D.apagarCompra(id); ir('#/historico'); }
    };
  }
  desenhar();
  return { atualizar: desenhar };
}
