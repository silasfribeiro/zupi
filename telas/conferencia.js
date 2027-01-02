// Conferência da nota fiscal: foto do cupom → itens lidos → comparação com o que foi marcado.
import * as D from '../js/dados.js';
import { ic, esc, money, qtdTxt, toast, folha, carregando, escolher } from '../js/ui.js';
import { ir } from '../js/comum.js';
import { tirarFoto, prepararImagem, lerCupom, lerQr } from '../js/camera.js';
import { lerNota, lerQrNfce } from '../js/nota.js';
import { estimado, valorDe } from '../js/peso.js';

/** Tira a foto da nota, confere e abre a página da compra com o resultado. */
export async function conferirNota(compraId) {
  const c0 = D.compra(compraId);
  if (!c0) return;
  const { el: f, fechar } = folha(`<h2>Foto da nota fiscal</h2>
    <p class="muted small">Estique o cupom numa superfície plana, com boa luz, e enquadre <b>da lista de itens até o total</b>. Nota comprida? Pode tirar mais de uma foto.</p>
    <div class="botoes"><button class="btn sec" id="fGal">${ic('upload')}Da galeria</button><button class="btn" id="fCam">${ic('camera')}Tirar foto</button></div>`);
  const escolhido = await new Promise((res) => {
    f.querySelector('#fCam').onclick = () => { fechar(); res('cam'); };
    f.querySelector('#fGal').onclick = () => { fechar(); res('gal'); };
    f.closest('.modal-bg').addEventListener('click', (e) => { if (e.target.classList.contains('modal-bg')) res(null); });
  });
  if (!escolhido) { ir('#/compra/' + compraId); return; }
  const textos = [];
  let qr = null;
  for (let parte = 1; ; parte++) {
    const arq = await tirarFoto({ galeria: escolhido === 'gal' });
    if (!arq) break;
    const c = carregando(`Lendo a nota${parte > 1 ? ` (parte ${parte})` : ''}…`);
    try {
      const img = await prepararImagem(arq, 2200, { contraste: 1.5 });
      if (!qr) { try { qr = lerQrNfce(await lerQr(img)); } catch (_) {} }
      textos.push(await lerCupom(img, { progresso: (t, p) => c.texto(t, p) }));
      c.fechar();
    } catch (e) { c.fechar(); toast(e.message); break; }
    const nota = lerNota(textos.join('\n'));
    const mais = await new Promise((res) => {
      const { el: g, fechar: fg } = folha(`<h2>${nota.itens.length} ${nota.itens.length === 1 ? 'item lido' : 'itens lidos'}</h2>
        <p class="muted small">${nota.itens.length ? `Total da nota: <b>${money(nota.total)}</b>${nota.descontoTotal ? ` · descontos ${money(nota.descontoTotal)}` : ''}` : 'Não consegui ler os itens. Tente de novo mais de perto, com mais luz e o cupom esticado.'}</p>
        <div class="botoes"><button class="btn sec" id="gMais">${ic('camera')}${nota.itens.length ? 'Foto do resto' : 'Tentar de novo'}</button><button class="btn" id="gOk" ${nota.itens.length ? '' : 'disabled'}>Conferir</button></div>`,
        { aoFechar: (v) => res(v ?? 'ok') });
      g.querySelector('#gMais').onclick = () => fg('mais');
      g.querySelector('#gOk').onclick = () => fg('ok');
    });
    if (mais !== 'mais') break;
    if (!nota.itens.length) textos.length = 0;
  }
  const nota = lerNota(textos.join('\n'));
  if (!nota.itens.length) { ir('#/compra/' + compraId); return; }
  const compra = D.compra(compraId);
  D.salvarConferencia(compraId, { em: Date.now(), nota, qr, texto: textos.join('\n').slice(0, 20000) });
  // O que era estimado ganhou o peso e o valor da nota.
  const agora = D.compra(compraId).itens, certos = compra.itens.filter(estimado).map(i => agora.find(x => x.id === i.id)).filter(i => i && !estimado(i));
  if (certos.length) toast(`Peso da nota: ${certos.map(i => `${i.nome} ${qtdTxt(i.qtd, i.unidade)}, ${money(valorDe(i))}`).join(' · ')}`, { ms: 6000 });
  ir('#/compra/' + compraId);
}

const ICONE = { a_mais: 'alert', duplicado: 'alert', quantidade: 'alert', leitura: 'info', nao_veio: 'info', nao_marcado: 'receipt', ok: 'check' };
const TITULO = { a_mais: 'Cobrado a mais', duplicado: 'Cobrado duas vezes?', quantidade: 'Quantidade diferente', leitura: 'Preço em dúvida', nao_veio: 'Não veio na nota', nao_marcado: 'Na nota, mas não marcado', ok: 'Conferido' };

export function conferenciaHtml(conf) {
  const r = conf.resultado;
  const problemas = r.linhas.filter(x => ['a_mais', 'duplicado', 'quantidade', 'leitura', 'nao_veio'].includes(x.tipo));
  const pontos = r.problemas;
  const extras = r.linhas.filter(x => x.tipo === 'nao_marcado');
  const oks = r.linhas.filter(x => x.tipo === 'ok' && !x.peloValor), pelo = r.linhas.filter(x => x.peloValor);
  const n = (x) => r.linhas.indexOf(x);
  const bt = (x, o, t) => `<button class="btn sec peq" data-${o}="${n(x)}">${t}</button>`;
  // Nas listas de "não marcados" e "conferidos", o título da seção já diz o que é: a linha traz só o item e o valor.
  const curta = (x) => { const nome = x.item?.nome || x.nota?.[0]?.descricao; return nome && x.totalNota != null ? `<div class="achado ${x.tipo}">${ic(ICONE[x.tipo])}<div class="tx">${esc(nome)}</div><span class="val">${money(x.totalNota)}</span></div>` : linha(x); };
  // O que a pessoa pode resolver com um toque, olhando o cupom.
  const acoes = (x) => {
    const bs = x.duvida ? [bt(x, 'marcado', `É ${money(x.item.preco)}`), bt(x, 'lido', `É ${money(x.nota[0].unit)}`)]
      : x.sugestao ? [bt(x, 'este', 'É este'), bt(x, 'outro', 'Não é')]
      : x.tipo === 'nao_veio' && extras.length ? [bt(x, 'achar', 'Achar na nota')] : [];
    return bs.length ? `<div class="acoes">${bs.join('')}</div>` : '';
  };
  const linha = (x) => `<div class="achado ${x.tipo}">${ic(ICONE[x.tipo])}<div class="tx"><b>${TITULO[x.tipo]}</b><div class="small">${esc(x.texto)}</div>${acoes(x)}</div>${x.diferenca > 0 ? `<span class="val" style="color:var(--erro)">+${money(x.diferenca)}</span>` : ''}</div>`;
  return `
    <div class="resumo-conf">
      <div><small>Total da nota</small><b>${money(r.totalNota)}</b></div>
      <div><small>A pagar</small><b>${money(r.aPagar)}</b></div>
      <div class="${r.economia > 0 ? 'bom' : ''}"><small>Descontos</small><b>${money(r.economia)}</b></div>
      <div class="${r.cobradoAMais > 0 ? 'ruim' : 'bom'}"><small>Cobrado a mais</small><b>${money(r.cobradoAMais)}</b></div>
    </div>
    ${pontos ? `<div class="secao">${pontos} ${pontos === 1 ? 'ponto para olhar' : 'pontos para olhar'}</div>${r.soma ? `<div class="achado soma">${ic('alert')}<div class="tx"><b>A soma não bate</b><div class="small">Os itens lidos dão ${money(r.soma.lidos)} e o total impresso é ${money(r.soma.impresso)}. Algum item foi lido errado ou ficou fora da foto.</div></div></div>` : ''}${problemas.map(linha).join('')}`
      : `<div class="ok-tudo">${ic('check')}<div><b>Tudo certo com a nota</b><div class="small muted">Os preços batem com as etiquetas e nada foi cobrado duas vezes.</div></div></div>`}
    ${r.descontos?.length ? `<details><summary>Descontos na nota (${r.descontos.length})</summary>${r.descontos.map(d => `<div class="achado ok">${ic('tag')}<div class="tx small">${esc(d.descricao)}</div><span class="val" style="color:var(--ok)">-${money(d.valor)}</span></div>`).join('')}</details>` : ''}
    ${pelo.length ? `<div class="secao">Ligados pelo valor</div>${pelo.map(x => `<div class="achado valor">${ic('receipt')}<div class="tx">${esc(x.item.nome)}<div class="small">Na nota: ${esc(x.nota[0].descricao)}</div>${`<div class="acoes">${bt(x, 'outro', 'Não é este')}</div>`}</div><span class="val">${money(x.totalNota)}</span></div>`).join('')}
      <p class="small muted">O nome não bateu, mas a quantidade e o preço são os que você marcou.</p>` : ''}
    ${extras.length ? `<details><summary>Na nota, mas não marcados (${extras.length})</summary>${extras.map(curta).join('')}</details>` : ''}
    ${oks.length ? `<details><summary>Conferidos (${oks.length})</summary>${oks.map(curta).join('')}</details>` : ''}
    ${conf.qr ? `<p class="small muted" style="margin-top:12px">${ic('receipt')} Chave da NFC-e: ${esc(conf.qr.chave.replace(/(\d{4})/g, '$1 ').trim())}${conf.qr.url ? ` · <a href="${esc(conf.qr.url)}" target="_blank" rel="noopener">ver a nota no site da Sefaz</a>` : ''}</p>` : ''}
    <p class="small muted">A leitura da foto pode errar. Na dúvida, confira o item no cupom antes de reclamar no caixa.</p>`;
}

/** Liga os botões da conferência. */
export function ligarConferencia(el, compraId) {
  const conf = D.compra(compraId)?.conferencia, linhas = conf?.resultado?.linhas || [];
  const ao = (o, f) => el.querySelectorAll(`[data-${o}]`).forEach(b => b.onclick = () => f(linhas[Number(b.dataset[o])]));
  ao('marcado', (x) => D.corrigirNota(compraId, x.nota[0].idx, x.item.preco));
  ao('lido', (x) => D.corrigirNota(compraId, x.nota[0].idx, x.nota[0].unit));
  ao('este', (x) => D.ligarNaNota(compraId, x.item.id, x.sugestao.descricao));
  ao('outro', (x) => D.desligarDaNota(compraId, x.item.id, x.sugestao?.descricao || x.nota[0].descricao));
  ao('achar', (x) => acharNaNota(compraId, x.item));
}

/** A pessoa aponta qual linha da nota é o item. */
export async function acharNaNota(compraId, it) {
  const soltas = (D.compra(compraId)?.conferencia?.resultado?.linhas || []).filter(x => x.tipo === 'nao_marcado').map(x => x.nota[0]);
  const n = await escolher(`Qual linha é ${it.nome}?`, soltas.map((x, i) => ({ valor: i, texto: x.descricao, sub: `${String(x.qtd).replace('.', ',')} ${x.unidade} × ${money(x.unit)} = ${money(x.total)}` })));
  if (n == null) return;
  const era = estimado(D.compra(compraId).itens.find(i => i.id === it.id));
  D.ligarNaNota(compraId, it.id, soltas[n].descricao);
  const novo = D.compra(compraId).itens.find(i => i.id === it.id);
  if (era) toast(estimado(novo) ? 'A conta desta linha não fecha. Ponha o peso à mão.' : `${it.nome}: ${qtdTxt(novo.qtd, novo.unidade)}, ${money(valorDe(novo))}`);
}
