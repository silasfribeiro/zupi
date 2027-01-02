// Histórico de compras e página de uma compra (com a conferência da nota).
import * as D from '../js/dados.js';
import { ic, esc, money, dataHoraBR, qtdTxt, confirmar, folha, paraValor, toast } from '../js/ui.js';
import { nav, ir } from '../js/comum.js';
import { valorDe, precoDoPacote, lerPeso, ehPeso, estimado } from '../js/peso.js';
import { pesoMedio } from '../js/media.js';
import { capitalizar } from '../js/texto.js';
import { valores } from '../js/compras.js';
import { avisoJuntar, ligarAvisoJuntar } from './juntar.js';
import { conferirNota, conferenciaHtml, ligarConferencia, acharNaNota } from './conferencia.js';

const mesDe = (d) => new Date(d).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(` de ${new Date().getFullYear()}`, '');

export default function telaHistorico(el) {
  function desenhar() {
    const cs = D.compras();
    const quanto = valores(cs);
    const meses = new Map(); // "dezembro de 2026" → compras, do mais novo para o mais antigo
    for (const c of cs) { const m = mesDe(c.fim); meses.set(m, [...(meses.get(m) || []), c]); }
    const aviso = cs.map(avisoJuntar).find(Boolean) || ''; // um de cada vez
    el.innerHTML = `<div class="tela">
      <div class="topo"><div class="tit"><h1>Compras</h1></div></div>
      ${aviso}
      ${[...meses].map(([mes, doMes]) => `<div class="secao"><span>${capitalizar(mes)}</span><span>${money(doMes.reduce((s, c) => s + quanto.get(c), 0))}</span></div>` + doMes.map(c => {
        const conf = c.conferencia?.resultado;
        const prob = conf ? conf.problemas : null;
        return `<button class="lista-card" data-c="${c.id}">
          <span class="info"><b>${esc(D.mercado(c.mercadoId)?.nome || c.listaNome || 'Compra')}</b>
            <small>${dataHoraBR(c.fim)} · ${c.itens.length} ${c.itens.length === 1 ? 'item' : 'itens'}
            ${conf ? (prob ? ` · <span class="selo vermelho">${prob} ${prob === 1 ? 'problema' : 'problemas'}</span>` : ' · <span class="selo verde">nota ok</span>') : ''}</small></span>
          <span class="num">${money(conf?.aPagar || c.total)}</span>
        </button>`;
      }).join('')).join('') || `<div class="vazio"><img src="icons/logo-marca.png" alt=""><p>Nenhuma compra ainda.</p><p class="small">Quando terminar uma compra numa lista, ela aparece aqui.</p></div>`}
    </div>${nav('historico')}`;
    ligarAvisoJuntar(el);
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
      <div class="topo"><a class="bt-ic" href="#/historico" aria-label="Voltar">${ic('back')}</a>
        <div class="tit"><h2>${esc(merc?.nome || c.listaNome || 'Compra')}</h2><small>${dataHoraBR(c.fim)} · ${esc(c.listaNome || '')}</small></div>
        <button class="bt-ic" id="bApagar" aria-label="Apagar">${ic('trash')}</button></div>
      ${avisoJuntar(c)}
      ${c.conferencia ? conferenciaHtml(c.conferencia) + `<button class="btn sec full" id="bNota" style="margin:8px 0 16px">${ic('camera')}Conferir de novo</button>`
        : `<button class="btn full" id="bNota">${ic('camera')}Conferir com a nota</button><p class="small muted">A foto do cupom mostra o que foi cobrado a mais, cobrado duas vezes ou não veio.</p>`}
      <div class="secao"><span>Itens, na ordem em que foram pegos</span><span>${money(c.total)}</span></div>
      <div class="itens">${ordem.map((i, n) => `<div class="item" role="button" tabindex="0" data-i="${i.id}"><span class="marcador num">${n + 1}</span>
        <span class="nome"><b>${qtdTxt(i.qtd, i.unidade) ? `<span class="q">${esc(qtdTxt(i.qtd, i.unidade))}</span> ` : ''}${esc(i.nome)}</b></span>
        <span class="preco${estimado(i) ? ' est' : ''}">${estimado(i) ? `~${money(valorDe(i))}<small>estimado</small>` : i.preco ? money(valorDe(i)) : '<span class="muted">sem preço</span>'}</span></div>`).join('')}</div>
      <p class="small muted" style="margin-top:10px">Toque num item para corrigir.${c.itens.some(i => !i.preco) ? ' O que está sem preço não entra no total.' : ''}${c.itens.some(estimado) ? ` O estimado é preço por kg sem o peso: ${c.conferencia?.nota ? 'não achei na nota, toque nele para apontar a linha.' : 'a nota põe o valor certo.'}` : ''}</p>
    </div>`;
    ligarAvisoJuntar(el);
    el.querySelectorAll('[data-i]').forEach(b => {
      b.onclick = () => corrigirItem(id, b.dataset.i);
      b.onkeydown = (e) => { if (e.key === 'Enter') b.onclick(); };
    });
    ligarConferencia(el, id);
    el.querySelector('#bNota').onclick = () => conferirNota(id);
    el.querySelector('#bApagar').onclick = async () => {
      if (await confirmar('Apagar esta compra?', 'Ela sai do histórico. O que o Zupi aprendeu sobre o mercado continua.', { ok: 'Apagar', perigo: true })) { D.apagarCompra(id); ir('#/historico'); }
    };
  }
  desenhar();
  return { atualizar: desenhar };
}

/** Corrige preço e quantidade (ou peso) de um item de uma compra já terminada. */
function corrigirItem(compraId, itemId) {
  const it = D.compra(compraId)?.itens.find(i => i.id === itemId);
  if (!it) return;
  const contavel = it.porKg && ehPeso(it.unidade) && !!pesoMedio(it.nome); // banana, tomate...
  // Estimado que a nota chama de outro jeito: a pessoa aponta a linha.
  const soltas = estimado(it) ? (D.compra(compraId).conferencia?.resultado?.linhas || []).filter(x => x.tipo === 'nao_marcado').map(x => x.nota[0]) : [];
  const { el: f, fechar } = folha(`<h2>${esc(it.nome)}</h2>
    <div class="linha2">
      <div><label class="rot" for="cQ">Quantidade ou peso</label><input class="campo" id="cQ" autocomplete="off" value="${esc(ehPeso(it.unidade) ? qtdTxt(it.qtd, it.unidade) : String(it.qtd || 1).replace('.', ','))}"></div>
      <div><label class="rot" for="cV">Preço ${it.porKg ? 'por kg' : precoDoPacote(it) ? 'total' : 'de cada um'}</label><input class="campo" id="cV" inputmode="decimal" autocomplete="off" placeholder="R$ 0,00" value="${it.preco ? it.preco.toFixed(2).replace('.', ',') : ''}"></div>
    </div>
    <div class="cats"><label class="ficha"><input type="checkbox" id="cKg" ${it.porKg ? 'checked' : ''}>Preço por kg</label></div>
    ${estimado(it) ? `<p class="small est">~${money(valorDe(it))}, estimado. Se souber o peso, escreva aqui. Ex.: 1,2 kg.</p>` : it.valorNota ? `<p class="small muted">Da nota: ${money(it.valorNota)}.</p>` : ''}
    ${contavel ? `<label class="rot" for="cU">Quantas unidades eram? (opcional)</label><input class="campo" id="cU" inputmode="numeric" autocomplete="off" placeholder="Ex.: 10" value="${it.unidades || ''}"><p class="small muted">Com isso, a próxima estimativa usa o peso que você costuma pegar.</p>` : ''}
    ${soltas.length ? `<button class="btn sec full" id="cNota">${ic('receipt')}Achar na nota</button>` : ''}
    <div class="botoes"><button class="btn sec" id="cTirar">${ic('trash')}Tirar</button><button class="btn" id="cOk">Salvar</button></div>`);
  const q = f.querySelector('#cQ'), v = f.querySelector('#cV'), kg = f.querySelector('#cKg');
  const salvar = () => {
    const t = q.value.trim(), n = Number(t.replace(',', '.'));
    const peso = n > 0 ? null : lerPeso(t);
    if (t && !(n > 0) && !peso) { q.focus(); toast('Não entendi. Ex.: 2 ou 400 g.'); return; }
    // Número sozinho num item com peso continua na mesma unidade.
    // Num item estimado, "1,2" quebrado é peso; "10" são unidades.
    const quanto = peso || (estimado(it) && n % 1 ? { qtd: n, unidade: 'kg' } : { qtd: n > 0 ? n : 1, unidade: it.unidade || null });
    if (kg.checked && !ehPeso(quanto.unidade) && !estimado(it) && !D.pesoDaUnidade(it.nome)) { q.focus(); toast('Com preço por kg, falta o peso. Ex.: 400 g.'); return; }
    fechar();
    const un = Math.round(Number(f.querySelector('#cU')?.value)) || 0;
    D.atualizarItemDaCompra(compraId, itemId, { ...quanto, preco: paraValor(v.value), porKg: kg.checked, ...(contavel ? { unidades: un || null } : {}) });
  };
  f.querySelector('#cNota')?.addEventListener('click', () => {
    fechar();
    acharNaNota(compraId, it);
  });
  f.querySelector('#cOk').onclick = salvar;
  for (const c of [q, v]) c.addEventListener('keydown', (e) => { if (e.key === 'Enter') salvar(); });
  f.querySelector('#cTirar').onclick = async () => {
    fechar();
    if (await confirmar(`Tirar ${it.nome} desta compra?`, 'Na lista nada muda.', { ok: 'Tirar', perigo: true })) D.tirarDaCompra(compraId, itemId);
  };
}
