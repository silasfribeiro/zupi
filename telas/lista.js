// Tela de uma lista: itens na ordem do caminho do mercado, comandos de voz, modo compra,
// preço por foto da etiqueta e compartilhar no WhatsApp.
import * as D from '../js/dados.js';
import * as G from '../js/drive.js';
import { ic, esc, money, qtdTxt, toast, folha, confirmar, pedirTexto, escolher, carregando, paraValor, vibrar } from '../js/ui.js';
import { ir } from '../js/comum.js';
import { interpretar, resumo } from '../js/voz.js';
import { completar } from '../js/sugerir.js';
import { maisParecido, chave as chaveDe } from '../js/texto.js';
import { CATEGORIAS, CAT } from '../js/categorias.js';
import { confianca } from '../js/ordem.js';
import { codificarLista } from '../js/sync.js';
import { lerEtiqueta } from '../js/etiqueta.js';
import { vozDisponivel, ouvir, parar, falar } from '../js/microfone.js';
import { tirarFoto, prepararImagem, lerTexto, miniatura } from '../js/camera.js';
import { ehPeso, emKg, vendidoAPeso, faltaPeso, pesosComuns, lerPeso, valorDe, precoDoPacote, precoPorKg, somarPacotes, pacotesDe, mudarQtd, estimado, kgEstimado } from '../js/peso.js';
import { pesoMedio } from '../js/media.js';
import { descobrirMercado } from '../js/localizacao.js';
import { perguntarLugar } from './lugar.js';
import { conferirNota } from './conferencia.js';

export default function telaLista(el, listaId) {
  let l = D.lista(listaId);
  if (!l) { el.innerHTML = `<div class="tela"><div class="vazio"><p>Lista não encontrada.</p><a class="btn" href="#/listas">Voltar</a></div></div>`; return {}; }
  const novos = new Set();
  let mostrarNovo = false; // rola até o item que acabou de entrar pelo campo ou pela voz
  let recemPego = null;
  let ultimoTocado = null;
  let aberto = null;      // item com os botões de quantidade à mostra
  let verAntes = null;    // comprados antes: aberto ou fechado pela pessoa (null: aberto fora da compra)
  let todosAntes = false;
  let antesNaTela = [];
  let aqui = null;  // mercado reconhecido pela localização (só nesta tela, até começar a compra)

  el.innerHTML = `<div class="tela com-barra">
    <div class="fixo">
      <div class="topo">
        <a class="bt-ic" href="#/listas" aria-label="Voltar">${ic('back')}</a>
        <button class="tit" id="bMercado"></button>
        <button class="bt-ic" id="bMenu" aria-label="Mais opções">${ic('more')}</button>
      </div>
      <div id="faixa"></div>
    </div>
    <div id="conteudo"></div>
  </div>
  <div class="barra-cmd">
    <div class="ouvido" id="ouvido"></div>
    <div class="acima" id="acima"></div>
    <div class="dentro">
      <form class="campo-cmd" id="fCmd">
        <input id="cmd" placeholder="${vozDisponivel() ? 'Fale ou digite um item' : 'Digite um item'}" enterkeyhint="send" autocomplete="off" autocapitalize="sentences">
        <button type="button" class="cam" id="bCam" aria-label="Foto da etiqueta">${ic('camera')}</button>
      </form>
      <button class="mic" id="bMic" aria-label="Falar">${ic('mic')}</button>
    </div>
  </div>`;

  const tela = el.querySelector('.tela');
  const conteudo = el.querySelector('#conteudo');
  const barra = el.querySelector('.barra-cmd');
  const inp = el.querySelector('#cmd');
  const bMic = el.querySelector('#bMic');
  const mercadoAtual = () => l.compra?.mercadoId || (aqui && D.mercado(aqui) ? aqui : null) || l.mercadoId || D.ajuste('ultimoMercado');

  // ---------------------------------------------------------------- Desenho
  const itensTxt = (n) => `${n} ${n === 1 ? 'item' : 'itens'}`;
  /** Nome de quem está fazendo a compra, se for outra pessoa. */
  const compraDeOutro = () => { const eu = G.primeiroNome(); return l.compra?.por && eu && l.compra.por !== eu ? l.compra.por : null; };

  function desenhar() {
    l = D.lista(listaId);
    if (!l) { ir('#/listas'); return; }
    if (l.compartilhada) G.listaAberta(l.doc.slice(2));
    const mId = mercadoAtual();
    const merc = D.mercado(mId);
    const itens = D.itensOrdenados(listaId, mId);
    const pend = itens.filter(i => !i.pego);
    const pegos = itens.filter(i => i.pego).sort((a, b) => (b.pegoEm || 0) - (a.pegoEm || 0));
    const carrinho = pegos.filter(D.noCarrinho), antes = pegos.filter(i => !D.noCarrinho(i));
    const t = D.totais(listaId, mId);
    if (!pend.some(i => i.id === aberto)) aberto = null;

    const bMerc = el.querySelector('#bMercado');
    bMerc.innerHTML = `<h2>${esc(l.nome)}${l.compartilhada ? ic('users') : ''}</h2><small>${ic(merc && !l.compra && mId === aqui ? 'pin' : 'store')}<span>${merc ? esc(merc.nome) : 'Escolher mercado'}</span>${ic('down')}</small>`;
    bMerc.setAttribute('aria-label', `${l.nome}${l.compartilhada ? ', lista compartilhada' : ''}. ${merc ? `Mercado: ${merc.nome}. Trocar` : 'Escolher mercado'}`);
    el.querySelector('#faixa').innerHTML = faixaHtml(pend, carrinho, t);

    conteudo.innerHTML = `
      <div id="pend">${pend.length ? gruposHtml(pend, mId)
        : l.compra ? `<p class="pronto"><b>Tudo pego</b> Finalize quando passar no caixa.</p>`
        : antes.length ? '' : vazioHtml()}</div>
      ${carrinho.length ? `<div class="grupo">No carrinho</div><div class="itens">${carrinho.map(i => itemHtml(i, mId)).join('')}</div>` : ''}
      ${antesHtml(antes, mId, pend.length)}`;
    desenharAcima();
    // Com o teclado aberto cabem uns 4 itens: sem rolar, o novo entra no corredor dele, fora da vista.
    if (mostrarNovo && novos.size) { mostrarNovo = false; conteudo.querySelector('.item.novo')?.scrollIntoView({ block: 'center' }); }
    novos.clear();
    recemPego = null;
  }

  /** Uma linha só: quanto vai dar e o próximo passo. Durante a compra, fica à vista enquanto a lista rola. */
  function faixaHtml(pend, carrinho, t) {
    const n = pend.length + carrinho.length;
    if (l.compra) {
      const outro = compraDeOutro();
      return `<div class="faixa"><button class="resumo" id="bResumo"><b>${money(t.carrinho)}</b>
          <small>${outro ? `${esc(outro)} no mercado · ` : ''}${carrinho.length} de ${n}${t.estimado ? ` · <span class="est">~${money(t.estimado)} estimado</span>` : pend.length && t.previsto ? ` · previsto ${money(t.previsto)}` : ''}</small></button>
        ${pend.length || !n ? `<button class="btn sec peq" id="bFim">Finalizar</button>` : ''}</div>
        <div class="andamento"><i style="transform:scaleX(${n ? carrinho.length / n : 0})"></i></div>`;
    }
    if (!pend.length) return '';
    return `<div class="faixa"><div class="resumo"><b>${itensTxt(pend.length)}</b>${t.previsto ? `<small>previsto ${money(t.previsto)}</small>` : ''}</div>
      <button class="btn sec peq" id="bComecar">Começar compra</button></div>`;
  }

  /** Em cima do campo, perto do polegar: sugestões ao montar a lista, Finalizar quando está tudo pego. */
  function desenharAcima() {
    const alvo = el.querySelector('#acima');
    const texto = inp.value.trim();
    const itens = D.itensDa(listaId), faltam = itens.filter(i => !i.pego);
    let html = '';
    if (texto) {
      html = completar(texto, { conhecidos: D.produtosConhecidos(), naLista: faltam.map(i => i.nome) })
        .map(x => `<button class="chip" data-frase="${esc(x.frase)}">${ic('plus')}${esc(x.nome)}</button>`).join('');
    } else if (l.compra && itens.some(D.noCarrinho) && !faltam.length) {
      html = `<button class="btn full" id="bFim">Finalizar compra</button>`;
    } else if (!l.compra || document.activeElement === inp) {
      // O que já aparece em "Comprados antes", logo acima, não se repete aqui.
      const jaVistos = new Set(antesNaTela.map(i => i.chave));
      html = D.sugestoes(listaId, 20).filter(x => !jaVistos.has(x.chave)).slice(0, 10).map(x => `<button class="chip" data-sug="${esc(x.nome)}">${ic('plus')}${esc(x.nome)}</button>`).join('');
    }
    if (alvo.innerHTML !== html) { alvo.innerHTML = html; alvo.scrollLeft = 0; }
    bMic.innerHTML = ic(texto ? 'plus' : 'mic');
    bMic.setAttribute('aria-label', texto ? 'Adicionar' : 'Falar');
    document.documentElement.style.setProperty('--barra', barra.offsetHeight + 'px'); // o aviso aparece logo acima
  }

  /** O que já foi comprado em outras vezes: um toque põe na lista de novo. */
  function antesHtml(antes, mId, faltam) {
    const ver = verAntes ?? !l.compra;
    const lista = !ver ? [] : todosAntes ? antes : antes.slice(0, 15);
    antesNaTela = lista;
    if (!antes.length) return '';
    return `<button class="grupo abre ${ver ? 'on' : ''}" id="bAntes" aria-expanded="${ver}"><span>${l.compra || faltam ? 'Comprados antes' : 'Toque no que vai comprar de novo'}</span>${ic('down')}</button>
      ${ver ? `<div class="itens">${lista.map(i => itemHtml(i, mId)).join('')}</div>${antes.length > lista.length ? `<button class="link" id="bTodosAntes">Ver todos (${antes.length})</button>` : ''}` : ''}`;
  }

  function vazioHtml() {
    return `<div class="vazio"><b>O que está faltando em casa?</b>
      <p>Toque no microfone e fale tudo de uma vez: "2 leites, pão e sabão em pó".</p></div>`;
  }

  function gruposHtml(pend, mId) {
    let html = '', catAtual = null, aberto = false;
    for (const it of pend) {
      if (it.categoria !== catAtual) {
        if (aberto) html += '</div>';
        catAtual = it.categoria;
        const c = CAT[catAtual] || CAT.outros;
        html += `<div class="grupo">${esc(c.nome)}</div><div class="itens">`;
        aberto = true;
      }
      html += itemHtml(it, mId);
    }
    return html + (aberto ? '</div>' : '');
  }

  function itemHtml(it, mId) {
    const outraVez = it.pego && !D.noCarrinho(it);
    const prev = D.valorPrevisto(it, mId);
    const p = D.variacaoPreco(it, mId);
    const tendencia = p ? `<span class="${p > 0 ? 'subiu' : 'desceu'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>` : '';
    const q = qtdTxt(it.qtd, it.unidade);
    const sub = [
      it.por && l.compartilhada && it.por !== G.primeiroNome() ? `por ${esc(it.por)}` : '',
      it.pego && it.pegoPor && l.compartilhada && it.pegoPor !== G.primeiroNome() ? `pego por ${esc(it.pegoPor)}` : '',
      it.pacotes?.length > 1 ? esc(it.pacotes.map(p => qtdTxt(p.qtd, p.unidade) || '1×').join(' + ')) : '',
      it.nota ? esc(it.nota) : '',
      it.pego && estimado(it) ? `uns ${kgTxt(kgEstimado(it))} a ${money(it.preco)}/kg` : '',
      !it.pego && prev ? `${it.preco > 0 ? '' : '~'}${money(prev)}` : '',
      tendencia,
    ].filter(Boolean).join(' · ');
    const estado = outraVez ? 'antes' : it.pego ? 'pego' : '';
    return `<div class="item ${estado} ${novos.has(it.id) ? 'novo' : ''} ${recemPego === it.id ? 'recem' : ''}" data-id="${it.id}">
      <button class="it" ${outraVez ? `aria-label="Pôr ${esc(it.nome)} na lista"` : `aria-pressed="${!!it.pego}"`}><span class="marcador">${ic(outraVez ? 'plus' : 'check')}</span>
        <span class="nome"><b>${it.pego && !outraVez && q ? `<span class="q">${esc(q)}</span> ` : ''}${esc(it.nome)}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>
      ${it.pego ? precoHtml(it, outraVez) : `<button class="pilula ${q ? 'on' : ''}" data-qtd="${it.id}" aria-expanded="${aberto === it.id}" aria-label="${esc(it.nome)}: ${esc(q || '1')}. Mudar">${esc(q || '1×')}</button>`}
    </div>${aberto === it.id ? ajusteHtml(it, q) : ''}`;
  }

  /** À direita do item pego: o preço (toque corrige) ou o convite para pôr o preço que faltou. */
  function precoHtml(it, outraVez) {
    if (!(it.preco > 0)) return outraVez ? `<button class="preco" data-editar="${it.id}" aria-label="Editar ${esc(it.nome)}">${ic('more')}</button>`
      : `<button class="preco falta" data-preco="${it.id}">Pôr preço</button>`;
    if (estimado(it)) return `<button class="preco est" data-editar="${it.id}" aria-label="${esc(it.nome)}: cerca de ${money(valorDe(it))}, estimado. Pôr o peso">~${money(valorDe(it))}<small>estimado</small></button>`;
    const cada = (it.qtd > 1 && !precoDoPacote(it)) || it.porKg ? money(it.preco) + (it.porKg ? '/kg' : ' un') : it.pacotes && precoPorKg(it) ? money(precoPorKg(it)) + '/kg' : '';
    return `<button class="preco" data-editar="${it.id}" aria-label="${esc(it.nome)}: ${money(valorDe(it))}. Corrigir">${money(valorDe(it))}${cada ? `<small>${cada}</small>` : ''}</button>`;
  }

  function ajusteHtml(it, q) {
    const menos = mudarQtd(it, -1);
    return `<div class="ajuste"><div class="qtd"><button data-soma="-1" aria-label="${menos ? 'Diminuir' : `Tirar ${esc(it.nome)} da lista`}">${ic(menos ? 'minus' : 'trash')}</button>
        <output>${esc(q.replace('×', '') || '1')}</output><button data-soma="1" aria-label="Aumentar">${ic('plus')}</button></div>
      <button class="link" data-editar="${it.id}">Editar</button></div>`;
  }

  // ---------------------------------------------------------------- Toques
  tela.addEventListener('click', (e) => {
    const b = e.target.closest('button,a'), d = b?.dataset || {};
    if (d.editar) { editarItem(d.editar); return; }
    if (d.preco) { perguntarPreco(d.preco); return; }
    if (d.qtd) { aberto = aberto === d.qtd ? null : d.qtd; vibrar(8); desenhar(); return; }
    if (d.soma) { somar(aberto, Number(d.soma)); return; }
    const row = e.target.closest('.item');
    if (row) { alternar(row.dataset.id); return; }
    if (b?.id === 'bMercado') escolherMercado();
    if (b?.id === 'bComecar') comecar();
    if (b?.id === 'bFim') finalizar();
    if (b?.id === 'bResumo') verResumo();
    if (b?.id === 'bAntes') { verAntes = !(verAntes ?? !l.compra); desenhar(); }
    if (b?.id === 'bTodosAntes') { todosAntes = true; desenhar(); }
  });
  const acima = el.querySelector('#acima');
  acima.addEventListener('mousedown', (e) => e.preventDefault()); // o teclado continua aberto
  acima.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'bFim') { finalizar(); return; }
    if (b.dataset.frase) { inp.value = ''; executar(b.dataset.frase); desenharAcima(); return; }
    const f = D.adicionarItens(listaId, [{ nome: b.dataset.sug, qtd: 1 }]);
    f.forEach(x => novos.add(x.id)); mostrarNovo = true; vibrar(); perguntarPesos(f);
  });

  function somar(id, sinal) {
    const it = D.item(id);
    if (!it) return;
    const qtd = mudarQtd(it, sinal);
    vibrar(8);
    if (qtd) D.atualizarItem(id, { qtd }); else tirar(it);
  }
  function tirar(it) {
    const antes = { ...it };
    D.removerItem(it.id);
    toast(`${it.nome} saiu da lista`, { acao: 'Desfazer', aoAgir: () => D.restaurarItem(antes) });
  }

  function alternar(id) {
    const it = D.item(id);
    if (!it) return;
    vibrar(it.pego ? 8 : 18);
    ultimoTocado = id;
    recemPego = it.pego ? null : id;
    if (it.pego) {
      const antes = { ...it }, deNovo = !D.noCarrinho(it);
      if (deNovo) novos.add(id);
      D.marcar(id, false);
      if (deNovo) toast(`${it.nome} voltou para a lista`, { acao: 'Desfazer', aoAgir: () => D.restaurarItem(antes) });
      return;
    }
    pegar(id);
    perguntarPreco(id);
  }

  /** Detalhes da compra aberta, que não precisam ficar na tela o tempo todo. */
  function verResumo() {
    const t = D.totais(listaId, mercadoAtual()), outro = compraDeOutro();
    const linha = (nome, valor) => `<div class="linha-val"><span class="tx">${nome}</span><span class="val">${valor}</span></div>`;
    folha(`<h2>${outro ? `${esc(outro)} está no mercado` : 'Sua compra'}</h2>
      ${linha('No carrinho', money(t.carrinho))}${t.estimado ? linha(`<span class="est">Estimado, sem peso (${itensTxt(t.estimados)})</span>`, `<span class="est">~${money(t.estimado)}</span>`) : ''}${linha('Previsto para tudo', money(t.previsto))}
      ${t.semPreco ? linha('Sem preço ainda', itensTxt(t.semPreco)) : ''}
      ${linha('Começou às', new Date(l.compra.inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))}
      <div class="botoes"><button class="btn sec" data-fechar>Fechar</button></div>`);
  }

  /**
   * Marca como pego. Sem compra aberta, corrige a que terminou agora há pouco (se for o caso) ou
   * começa outra: é a compra que ensina o caminho do mercado. Devolve como desfazer.
   */
  function pegar(id, { avisar = true } = {}) {
    const m = mercadoAtual() || null;
    const terminada = D.compraParaCorrigir(listaId, id, m);
    if (terminada) {
      const voltar = D.marcarNaCompra(terminada.id, id);
      const hora = new Date(terminada.fim).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      if (avisar) toast(`Entrou na compra das ${hora}`, { acao: 'É outra compra', ms: 8000, aoAgir: () => { voltar(); D.comecarCompraCom(listaId, id, m); } });
      return () => { voltar(); D.marcar(id, false); };
    }
    if (!D.lista(listaId).compra) {
      D.comecarCompra(listaId, m);
      if (!m && avisar) toast('Em qual mercado você está? Assim o Zupi aprende o caminho.', { acao: 'Escolher', aoAgir: escolherMercado });
    }
    D.marcar(id, true);
    return () => D.marcar(id, false);
  }

  const kgTxt = (kg) => (kg < 1 ? `${Math.round(kg * 1000)} g` : `${String(Math.round(kg * 10) / 10).replace('.', ',')} kg`);
  /** "10 un, uns 1,2 kg: ~R$ 8,15", para quem só pesa no caixa. */
  const estimativaTxt = (it) => `${it.pesoUn ? `${it.qtd || 1} un, uns ` : 'Sem o peso, conto '}${kgTxt(kgEstimado(it))}: ~${money(valorDe(it))}`;
  const pacoteTxt = (p) => [qtdTxt(p.qtd, p.unidade), money(p.total)].filter(Boolean).join(' · ');

  /**
   * Ao marcar um item: pergunta quanto custou (digitar ou foto da etiqueta) e confere a quantidade ou o peso.
   * "Outro pacote" soma mais um no mesmo item. [continuar]: abre com os pacotes que o item já tem.
   */
  function perguntarPreco(id, { continuar = false } = {}) {
    const it = D.item(id);
    if (!it) return;
    const ult = D.ultimoPreco(it.chave, mercadoAtual());
    let pacotes = continuar ? pacotesDe(it) : [];
    let qtd = continuar ? 1 : it.qtd || 1;
    let daBalanca = null; // pacote lido da etiqueta da balança que está nos campos
    let aPeso = ehPeso(it.unidade) || vendidoAPeso(it.nome) && !it.unidade && (it.qtd || 1) === 1;
    // Fruta e legume: o preço da placa é por kg e quem pesa é o caixa. Conta as unidades e estima.
    const porUnidade = !aPeso, contado = porUnidade && (!it.unidade || it.unidade === 'un');
    const media = contado ? D.pesoDaUnidade(it.nome) : null, deKg = contado && !!pesoMedio(it.nome);
    const porKg = !continuar && (it.porKg || ult?.porKg || (deKg ? !ult?.un : !ult && aPeso && vendidoAPeso(it.nome)));
    // Até a 1.2 a banana de 6,79 o quilo era guardada como se cada uma custasse 6,79: não oferece esse preço.
    const igual = ult && !(deKg && !ult.porKg && !ult.un && !ult.kg);
    const { el: f, fechar } = folha(`<div class="cab-item"><h2>${esc(it.nome)}</h2>
        <div class="qtd" id="qQtdBox"><button id="qMenos" aria-label="Diminuir">${ic('minus')}</button><output id="qN"></output><button id="qMais" aria-label="Aumentar">${ic('plus')}</button></div></div>
      <div id="qPacotes"></div>
      <label class="rot" id="qPergunta" for="qV"></label>
      <div class="linha2"><input class="campo valor" id="qV" inputmode="decimal" placeholder="0,00" autocomplete="off">
        <button class="btn sec" id="qFoto">${ic('camera')}Foto</button></div>
      <div id="qPesoBox"><label class="rot" for="qP">Peso${porUnidade ? ', se já pesou' : ''}</label><input class="campo" id="qP" placeholder="${porUnidade ? 'Sem peso, o Zupi estima' : 'Ex.: 400 g'}" autocomplete="off" value="${ehPeso(it.unidade) && !continuar ? esc(qtdTxt(it.qtd, it.unidade)) : ''}"></div>
      <div class="cats">${igual ? `<button id="qUlt">Igual à última: ${money(ult.preco)}${ult.porKg ? '/kg' : ''}</button>` : ''}
        <label class="ficha"><input type="checkbox" id="qKg" ${porKg ? 'checked' : ''}>Por kg</label>
        <button id="qOutro">${ic('plus')}<span></span></button></div>
      <div class="botoes com-total"><p class="small muted" id="qTotal"></p><button class="btn sec" data-fechar>${continuar ? 'Cancelar' : 'Pular'}</button><button class="btn" id="qOk">Salvar</button></div>`, { aoFechar: guardar });
    const campo = f.querySelector('#qV'), kg = f.querySelector('#qKg'), peso = f.querySelector('#qP');
    setTimeout(() => campo.focus(), 250);

    const comPeso = () => aPeso || kg.checked;
    /** Peso ou quantidade como está na folha. */
    const quanto = () => {
      if (!comPeso()) return { qtd };
      const p = lerPeso(peso.value);
      return p ? { ...p, ...(porUnidade && qtd > 1 ? { unidades: qtd } : {}) } : porUnidade && !pacotes.length ? { qtd } : {};
    };
    /** Por kg e sem peso: o item como vai ficar, com o valor estimado. */
    const estimativa = () => { const preco = paraValor(campo.value), q = quanto(); return kg.checked && preco && !q.unidade && !pacotes.length ? { qtd, unidade: it.unidade, preco, porKg: true, pesoUn: media } : null; };
    /** O pacote que está nos campos, ou null se falta o preço (ou o peso, quando o preço é por kg). */
    function atual() {
      const preco = paraValor(campo.value), q = quanto();
      if (!preco || (kg.checked && !q.unidade)) return null;
      if (!comPeso()) return { qtd, unidade: it.unidade || null, total: preco * qtd, porKg: null };
      const p = { qtd: q.qtd || 1, unidade: q.unidade || null };
      if (kg.checked) return { ...p, total: Math.round(preco * emKg(p.qtd, p.unidade) * 100) / 100, porKg: preco };
      const igual = daBalanca && daBalanca.total === preco && daBalanca.qtd === p.qtd && daBalanca.unidade === p.unidade;
      return { ...p, total: preco, porKg: igual ? daBalanca.porKg : null };
    }
    function desenharFolha() {
      const preco = paraValor(campo.value), q = quanto(), a = atual(), e = estimativa();
      const todos = a ? [...pacotes, a] : pacotes;
      f.querySelector('#qPacotes').innerHTML = pacotes.length ? `<div class="cats">${pacotes.map((p, i) => `<button data-tirar="${i}" aria-label="Tirar ${esc(pacoteTxt(p))}">${esc(pacoteTxt(p))} ✕</button>`).join('')}</div>` : '';
      f.querySelectorAll('[data-tirar]').forEach(b => b.onclick = () => { pacotes = pacotes.filter((_, i) => i !== +b.dataset.tirar); desenharFolha(); });
      f.querySelector('#qPergunta').textContent = pacotes.length ? 'E o outro, quanto custou?' : kg.checked ? 'Quanto custa o quilo?' : `Quanto custou${!comPeso() && qtd > 1 ? ' cada um' : ''}?`;
      f.querySelector('#qPesoBox').style.display = comPeso() ? '' : 'none';
      f.querySelector('#qQtdBox').style.display = aPeso || (comPeso() && pacotes.length) ? 'none' : '';
      f.querySelector('#qN').textContent = qtdTxt(qtd, it.unidade).replace('×', '') || '1';
      f.querySelector('#qOutro span').textContent = comPeso() ? 'Outro pacote' : 'Outro preço';
      f.querySelector('#qTotal').textContent = e ? `${estimativaTxt(e)} estimado.` : todos.length > 1 ? `Tudo junto: ${pacoteTxt({ ...somarPacotes(todos), total: somarPacotes(todos).preco })}`
        : kg.checked && preco ? (a ? `${qtdTxt(q.qtd, q.unidade)} a ${money(preco)}/kg = ${money(a.total)}` : 'Com o peso, o Zupi calcula o total.')
        : a && !comPeso() && qtd > 1 ? `${qtdTxt(qtd)} ${money(preco)} = ${money(a.total)}` : '';
    }
    const mudar = (n) => { qtd = Math.max(1, Math.round((qtd + n) * 1000) / 1000); vibrar(8); desenharFolha(); };
    f.querySelector('#qMenos').onclick = () => mudar(-1);
    f.querySelector('#qMais').onclick = () => mudar(1);
    for (const c of [campo, peso]) c.addEventListener('input', desenharFolha);
    kg.addEventListener('change', desenharFolha);

    const usar = (preco, k) => { campo.value = preco.toFixed(2).replace('.', ','); kg.checked = !!k; desenharFolha(); };
    f.querySelector('#qUlt')?.addEventListener('click', () => {
      usar(ult.preco, ult.porKg);
      if (atual() || (porUnidade && estimativa())) salvar(); else peso.focus(); // por kg, ainda falta o peso
    });
    f.querySelector('#qFoto').onclick = async () => {
      const r = await fotografarEtiqueta();
      if (!r?.preco) return;
      if (r.pacotes?.length) { // etiqueta da balança: já vem com o peso
        pacotes.push(...r.pacotes.slice(0, -1));
        daBalanca = r.pacotes.at(-1);
        aPeso = true;
        peso.value = qtdTxt(daBalanca.qtd, daBalanca.unidade);
        usar(daBalanca.total, false);
      } else usar(r.preco, r.porKg);
    };
    /** Falta algo para fechar este pacote? Leva a pessoa para o campo. */
    const faltaAlgo = () => {
      if (!paraValor(campo.value)) { campo.focus(); return true; }
      if (!atual()) { peso.focus(); toast('Qual o peso deste pacote?'); return true; }
      return false;
    };
    f.querySelector('#qOutro').onclick = () => {
      if (faltaAlgo()) return;
      pacotes.push(atual());
      campo.value = ''; peso.value = ''; qtd = 1; daBalanca = null;
      desenharFolha();
      campo.focus();
    };
    /** Roda ao fechar de qualquer jeito: pacotes e quantidade ficam guardados mesmo se a pessoa pular o preço. */
    function guardar(patch) {
      const agora = D.item(id);
      if (!agora || (continuar && !patch)) return;
      const p = patch || (pacotes.length ? somarPacotes(pacotes) : quanto());
      if (Object.keys(p).some(k => p[k] !== agora[k])) D.atualizarItem(id, p);
    }
    const salvar = () => {
      const preco = paraValor(campo.value), q = quanto();
      if (preco && !atual() && pacotes.length) { faltaAlgo(); return; }
      const todos = atual() ? [...pacotes, atual()] : pacotes;
      if (todos.length > 1 || pacotes.length || todos[0]?.porKg && !kg.checked) { fechar(somarPacotes(todos)); return; }
      if (preco) { fechar({ ...q, preco, porKg: kg.checked }); return; }
      if (!Object.keys(q).some(k => q[k] !== it[k])) { campo.focus(); return; }
      fechar();
    };
    f.querySelector('#qOk').onclick = salvar;
    for (const c of [campo, peso]) c.addEventListener('keydown', (e) => { if (e.key === 'Enter') salvar(); });
    desenharFolha();
  }

  /** Queijo, frios e carnes falados sem peso: pergunta quanto (tocar, digitar ou falar). */
  function perguntarPesos(itens) {
    const faltam = [...new Map(itens.map(i => [i.id, D.item(i.id)])).values()].filter(i => i && faltaPeso(i));
    if (!faltam.length) return;
    const um = faltam.length === 1;
    const { el: f, fechar } = folha(`<h2>${um ? `Quanto de ${esc(faltam[0].nome.toLowerCase())}?` : 'Qual o peso?'}</h2>
      ${faltam.map(i => {
        const ult = D.ultimoPeso(i.chave);
        const pesos = [...(ult ? [ult] : []), ...pesosComuns(i.nome)].map(p => qtdTxt(p.qtd, p.unidade)).filter((t, n, todos) => todos.indexOf(t) === n);
        return `<div data-peso="${i.id}">${um ? '' : `<label class="rot">${esc(i.nome)}</label>`}
          <div class="cats">${pesos.map(t => `<button data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
          <div class="linha2"><input class="campo" placeholder="Outro peso. Ex.: 400 g" aria-label="Peso de ${esc(i.nome)}" autocomplete="off">
            ${vozDisponivel() ? `<button class="btn sec" data-falar aria-label="Falar o peso" style="flex:0 0 auto">${ic('mic')}</button>` : ''}</div></div>`;
      }).join('')}
      <div class="botoes"><button class="btn sec" data-fechar>Sem peso</button><button class="btn" id="pesoOk">Salvar</button></div>`, { aoFechar: parar });
    const salvar = () => {
      let errado = null;
      const pesos = [...f.querySelectorAll('[data-peso]')].map(d => {
        const c = d.querySelector('.campo'), p = lerPeso(c.value);
        if (c.value.trim() && !p) errado ||= c;
        return [d.dataset.peso, p];
      });
      if (errado) { errado.focus(); toast('Não entendi o peso. Ex.: 400 g ou 1,5 kg.'); return; }
      for (const [id, p] of pesos) if (p) D.atualizarItem(id, p);
      fechar();
    };
    f.querySelectorAll('[data-peso]').forEach(d => {
      const c = d.querySelector('.campo');
      const marcarBotao = () => d.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === c.value));
      d.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { c.value = b.dataset.t; marcarBotao(); vibrar(8); if (um) salvar(); });
      c.addEventListener('input', marcarBotao);
      c.addEventListener('keydown', (e) => { if (e.key === 'Enter') salvar(); });
      const mic = d.querySelector('[data-falar]');
      if (mic) mic.onclick = async () => {
        try {
          const dito = await ouvir((t) => { c.value = t; });
          const p = lerPeso(dito);
          if (p) { c.value = qtdTxt(p.qtd, p.unidade); marcarBotao(); if (um) salvar(); }
          else if (dito) toast('Não entendi o peso. Ex.: "400 gramas".');
        } catch (e) { toast(e.message); }
      };
    });
    f.querySelector('#pesoOk').onclick = salvar;
  }

  async function escolherMercado() {
    const ms = D.mercados();
    const atual = mercadoAtual();
    const v = await escolher('Em qual mercado?', [
      ...ms.map(m => ({ valor: m.id, texto: m.nome, sub: confianca(D.perfilProprio(m.id)).texto, icone: ic('store'), atual: m.id === atual })),
      { valor: '__novo', texto: 'Novo mercado', sub: 'O Zupi aprende o caminho de cada mercado separado', icone: ic('plus') },
    ]);
    if (!v) return;
    let id = v;
    if (v === '__novo') {
      const nome = await pedirTexto('Nome do mercado', { placeholder: 'Ex.: Assaí da Av. Brasil', ok: 'Salvar' });
      if (!nome) return;
      id = D.criarMercado(nome);
    }
    aqui = null; // a escolha da pessoa vale mais que a localização
    D.definirAjuste('ultimoMercado', id);
    D.trocarMercadoDaCompra(listaId, id);
    if (v === '__novo') perguntarLugar(id);
  }

  async function comecar() {
    let m = mercadoAtual();
    if (!D.mercado(m)) { await escolherMercado(); m = mercadoAtual(); if (!D.mercado(m)) return; }
    D.comecarCompra(listaId, m);
    toast('Boa compra! Marque os itens conforme pegar.');
    perguntarLugar(m);
  }

  /** Se a pessoa está num mercado cadastrado, já deixa ele escolhido. */
  let procurando = false, procurouEm = 0;
  async function reconhecerMercado() {
    if (procurando || Date.now() - procurouEm < 60e3) return;
    procurando = true;
    const id = await descobrirMercado(mercadoAtual());
    procurando = false; procurouEm = Date.now();
    if (!id || !el.isConnected || !conteudo.isConnected || !D.mercado(id)) return;
    const nome = D.mercado(id).nome;
    if (l.compra) {
      const minha = !l.compra.por || !G.primeiroNome() || l.compra.por === G.primeiroNome();
      if (!minha || l.compra.mercadoId === id) return;
      if (!l.compra.mercadoId) { D.trocarMercadoDaCompra(listaId, id); toast(`Você está no ${nome}`); }
      else toast(`Parece que você está no ${nome}.`, { acao: 'Trocar', aoAgir: () => D.trocarMercadoDaCompra(listaId, id), ms: 8000 });
      return;
    }
    const mudou = mercadoAtual() !== id;
    aqui = id;
    desenhar();
    if (mudou) toast(`Você está no ${nome}`, { acao: 'Trocar', aoAgir: escolherMercado });
  }
  const aoVoltar = () => { if (document.visibilityState === 'visible') reconhecerMercado(); };
  document.addEventListener('visibilitychange', aoVoltar);

  async function finalizar() {
    const itens = D.itensDa(listaId);
    const pegos = itens.filter(D.noCarrinho);
    const faltam = itens.filter(i => !i.pego).length;
    const t = D.totais(listaId, mercadoAtual());
    const { el: f, fechar } = folha(`<h2>Terminar a compra</h2>
      <p class="muted">${itensTxt(pegos.length)} · ${money(t.carrinho)}${faltam ? `. ${faltam === 1 ? 'Falta 1, que fica' : `Faltam ${faltam}, que ficam`} na lista.` : ''}</p>
      ${t.estimados ? `<p class="small est">~${money(t.estimado)} ${t.estimados === 1 ? 'é de 1 item estimado, sem peso' : `são de ${t.estimados} itens estimados, sem peso`}. Com a nota, entram o peso e o valor cobrados.</p>` : ''}
      <div class="opcoes">
        <button class="opcao" id="bNota"><span class="op-ic">${ic('receipt')}</span><span class="op-tx"><b>Conferir com a nota fiscal</b><small>Tire uma foto do cupom: o Zupi aponta cobranças erradas</small></span></button>
        <button class="opcao" id="bSem"><span class="op-ic">${ic('check')}</span><span class="op-tx"><b>Terminar sem conferir</b></span></button>
        <button class="opcao" id="bCancelar"><span class="op-ic">${ic('undo')}</span><span class="op-tx"><b>Cancelar a compra</b><small>Não guarda nada no histórico</small></span></button>
      </div>`);
    const terminar = (nota) => {
      const id = D.finalizarCompra(listaId);
      fechar();
      if (nota) conferirNota(id); else { toast('Compra guardada no histórico.'); perguntarLugar(D.compra(id)?.mercadoId); }
    };
    f.querySelector('#bNota').onclick = () => terminar(true);
    f.querySelector('#bSem').onclick = () => terminar(false);
    f.querySelector('#bCancelar').onclick = async () => { fechar(); if (await confirmar('Cancelar a compra?', 'Os itens continuam marcados, mas esta compra não ensina o caminho nem vai para o histórico.', { ok: 'Cancelar compra' })) D.cancelarCompra(listaId); };
  }

  // ---------------------------------------------------------------- Editar item
  function editarItem(id) {
    const it = D.item(id);
    if (!it) return;
    const hist = D.historicoPrecos(it.chave).slice(-5).reverse();
    const { el: f, fechar } = folha(`<label class="rot" for="eNome">Nome</label><input class="campo" id="eNome" value="${esc(it.nome)}" autocapitalize="sentences">
      <div class="linha2">
        <div><label class="rot" for="eQtd">Quantidade</label><div class="qtd campo-qtd"><button data-passo="-1" aria-label="Diminuir">${ic('minus')}</button><input id="eQtd" inputmode="decimal" value="${String(it.qtd || 1).replace('.', ',')}"><button data-passo="1" aria-label="Aumentar">${ic('plus')}</button></div></div>
        <div class="un"><label class="rot" for="eUn">Unidade</label><select class="campo" id="eUn">${['', 'un', 'kg', 'g', 'L', 'ml', 'pct', 'cx', 'dz', 'lata', 'garrafa', 'fardo', 'bandeja', ...(it.unidade === 'vidro' ? ['vidro'] : [])].map(u => `<option value="${u}" ${(it.unidade || '') === u ? 'selected' : ''}>${u || '—'}</option>`).join('')}</select></div>
      </div>
      <label class="rot" for="ePreco">Preço ${it.porKg ? 'por kg' : precoDoPacote(it) ? 'total' : 'de cada um'}</label>
      <div class="linha2"><input class="campo" id="ePreco" inputmode="decimal" placeholder="0,00" value="${it.preco ? String(it.preco.toFixed(2)).replace('.', ',') : ''}">
        <button class="btn sec" id="eFoto">${ic('camera')}Foto</button></div>
      <div class="cats"><label class="ficha"><input type="checkbox" id="eKg" ${it.porKg ? 'checked' : ''}>Preço por kg</label>
        ${it.preco > 0 && !estimado(it) ? `<button id="eOutro">${ic('plus')}${ehPeso(it.unidade) || vendidoAPeso(it.nome) ? 'Outro pacote' : 'Outro preço'}</button>` : ''}</div>
      ${estimado(it) ? `<p class="small est">${estimativaTxt(it)}, estimado. Se pesar, troque a unidade para g ou kg. No fim, a nota acerta.</p>` : ''}
      ${it.pacotes?.length > 1 ? `<p class="small muted">${esc(it.pacotes.map(pacoteTxt).join('  +  '))}</p>` : ''}
      ${hist.length ? `<p class="small muted">Já custou ${hist.slice(0, 3).map(h => `${money(h.preco)} (${new Date(h.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}${h.mercadoId && D.mercado(h.mercadoId) ? ', ' + esc(D.mercado(h.mercadoId).nome) : ''})`).join('; ')}</p>` : ''}
      <label class="rot" for="eNota">Observação</label><input class="campo" id="eNota" value="${esc(it.nota || '')}" placeholder="Ex.: marca Ypê, o maior">
      <details class="corredor"><summary>Corredor<b id="eCat">${esc(CAT[it.categoria]?.nome || 'Outros')}</b></summary>
        <div class="cats">${CATEGORIAS.map(c => `<button data-cat="${c.id}" class="${c.id === it.categoria ? 'on' : ''}">${esc(c.nome)}</button>`).join('')}</div>
        <p class="small muted">O Zupi lembra para as próximas vezes.</p></details>
      <div class="botoes"><button class="btn sec" id="eApagar">${ic('trash')}Apagar</button><button class="btn" id="eSalvar">Salvar</button></div>`);
    let cat = it.categoria;
    f.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { cat = b.dataset.cat; f.querySelector('#eCat').textContent = b.textContent; f.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x === b)); });
    f.querySelectorAll('[data-passo]').forEach(b => b.onclick = () => {
      const c = f.querySelector('#eQtd');
      const n = mudarQtd({ qtd: Number(c.value.replace(',', '.')) || 1, unidade: f.querySelector('#eUn').value }, Number(b.dataset.passo));
      if (n) { c.value = String(n).replace('.', ','); vibrar(8); }
    });
    f.querySelector('#eApagar').onclick = () => { fechar(); tirar(it); };
    f.querySelector('#eOutro')?.addEventListener('click', () => { fechar(); perguntarPreco(id, { continuar: true }); });
    f.querySelector('#eFoto').onclick = async () => {
      const r = await fotografarEtiqueta();
      if (r?.pacotes?.length) { fechar(); D.atualizarItem(id, somarPacotes(r.pacotes)); toast(`${it.nome}: ${r.pacotes.map(pacoteTxt).join(' + ')}`); return; }
      if (r?.preco) { f.querySelector('#ePreco').value = r.preco.toFixed(2).replace('.', ','); f.querySelector('#eKg').checked = !!r.porKg; }
    };
    f.querySelector('#eSalvar').onclick = () => {
      const nome = f.querySelector('#eNome').value.trim() || it.nome;
      const qtd = Number(f.querySelector('#eQtd').value.trim().replace(',', '.')) || 1; // três casas: 0,385 kg
      D.atualizarItem(id, {
        ...(chaveDe(nome) !== it.chave || nome !== it.nome ? { nome } : {}),
        qtd, unidade: f.querySelector('#eUn').value || null, preco: paraValor(f.querySelector('#ePreco').value),
        porKg: f.querySelector('#eKg').checked, nota: f.querySelector('#eNota').value.trim() || null, categoria: cat,
      });
      fechar();
    };
  }

  // ---------------------------------------------------------------- Preço por foto
  /** Foto da etiqueta → { preco, porKg, ... } (a pessoa confirma ou corrige). */
  async function fotografarEtiqueta() {
    const arq = await tirarFoto();
    if (!arq) return null;
    const c = carregando('Lendo a etiqueta…');
    try {
      const img = await prepararImagem(arq, 1400);
      const r = await lerTexto(img, { modo: 'etiqueta', progresso: (t, p) => c.texto(t, p) });
      c.fechar();
      const etq = lerEtiqueta(r);
      return await confirmarPreco(etq, miniatura(img));
    } catch (e) { c.fechar(); toast(e.message); return null; }
  }

  function confirmarPreco(etq, foto) {
    return new Promise((res) => {
      const alt = etq?.alternativas?.slice(0, 4) || [];
      const bal = etq?.pacotes || [], valor = bal.length ? somarPacotes(bal).preco : etq?.preco;
      const { el: f, fechar } = folha(`<h2>${etq ? 'Preço encontrado' : 'Não achei o preço'}</h2>
        <img class="foto-mini" src="${foto}" alt="">
        ${etq?.de ? `<p class="small"><span class="selo verde">Promoção</span> de ${money(etq.de)} por ${money(etq.preco)}</p>` : ''}
        ${etq?.leve ? `<p class="small"><span class="selo verde">leve ${etq.leve} pague ${etq.pague}</span></p>` : ''}
        ${etq?.atacado ? `<p class="small"><span class="selo">a partir de ${etq.atacado.min} un: ${money(etq.atacado.preco)}</span></p>` : ''}
        ${etq?.clube ? `<p class="small muted">A etiqueta fala de preço de clube/cartão: confira qual vale para você.</p>` : ''}
        ${bal.length ? `<p class="small"><span class="selo">Balança</span> ${esc(bal.map(p => pacoteTxt(p) + (p.porKg ? ` (${money(p.porKg)}/kg)` : '')).join(' e '))}</p>` : ''}
        <label class="rot" for="pV">Preço ${etq?.porKg ? 'por kg' : bal.length > 1 ? 'dos ' + bal.length + ' pacotes' : ''}</label>
        <input class="campo valor" id="pV" ${bal.length > 1 ? 'readonly' : ''} inputmode="decimal" value="${etq ? valor.toFixed(2).replace('.', ',') : ''}" placeholder="R$ 0,00">
        <div class="cats">${alt.map(v => `<button data-v="${v}">${money(v)}</button>`).join('')}
          <label class="ficha" ${bal.length ? 'style="display:none"' : ''}><input type="checkbox" id="pKg" ${etq?.porKg ? 'checked' : ''}>Preço por kg</label></div>
        <div class="botoes"><button class="btn sec" data-fechar>Cancelar</button><button class="btn" id="pOk">Usar este preço</button></div>`,
        { aoFechar: (v) => res(v || null) });
      f.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { f.querySelector('#pV').value = Number(b.dataset.v).toFixed(2).replace('.', ','); });
      f.querySelector('#pOk').onclick = () => {
        const v = paraValor(f.querySelector('#pV').value);
        if (!v) return;
        // Corrigiu o total da balança: o peso continua valendo, o preço por kg não.
        const pacotes = !bal.length ? null : v === valor ? bal : [{ ...bal[0], total: v, porKg: null }];
        fechar({ ...(etq || {}), preco: v, porKg: f.querySelector('#pKg').checked, pacotes });
      };
    });
  }

  el.querySelector('#bCam').onclick = async () => {
    const r = await fotografarEtiqueta();
    if (!r) return;
    // Para qual item? O último tocado vem primeiro, depois os que faltam pegar.
    const itens = D.itensOrdenados(listaId, mercadoAtual());
    const ordem = [...itens.filter(i => i.id === ultimoTocado), ...itens.filter(i => !i.pego && i.id !== ultimoTocado), ...itens.filter(i => i.pego && i.id !== ultimoTocado)];
    const v = await escolher(`${money(r.preco)}${r.porKg ? '/kg' : ''}: de qual item?`, [
      ...ordem.slice(0, 30).map(i => ({ valor: i.id, texto: i.nome, sub: i.pego ? 'já pego' : (CAT[i.categoria]?.nome || '') })),
      { valor: '__novo', texto: 'Outro produto (não está na lista)', icone: ic('plus') },
    ]);
    if (!v) return;
    let id = v;
    if (v === '__novo') {
      const nome = await pedirTexto('Qual produto?', { placeholder: 'Ex.: Azeite', ok: 'Adicionar' });
      if (!nome) return;
      id = D.adicionarItens(listaId, [{ nome, qtd: 1 }])[0]?.id;
    }
    if (!id) return;
    D.atualizarItem(id, r.pacotes ? somarPacotes(r.pacotes) : { preco: r.preco, porKg: !!r.porKg });
    const it = D.item(id);
    if (it && !it.pego && l.compra) D.marcar(id, true);
    toast(`${it?.nome}: ${money(r.preco)}${r.porKg ? '/kg' : ''}${estimadoTxt(it?.id)}`);
  };

  // ---------------------------------------------------------------- Voz e texto
  /** O que dizer de um item que ficou com valor estimado. */
  const estimadoTxt = (id) => { const it = D.item(id); return it && estimado(it) ? ` · ${estimativaTxt(it)}, estimado` : ''; };
  const qtdFalada = (n) => (n.unidade ? { qtd: n.qtd, unidade: n.unidade } : n.qtd > 1 ? { qtd: n.qtd } : {});

  function executar(frase) {
    const itens = D.itensDa(listaId);
    const cmd = interpretar(frase, { conhecidos: D.produtosConhecidos(), naLista: itens.map(i => i.nome) });
    let msg = resumo(cmd), desfazer = null, semPeso = [];
    switch (cmd.acao) {
      case 'adicionar': {
        if (!cmd.itens.length) { msg = 'Não entendi o item.'; break; }
        const antes = itens.map(i => ({ ...i }));
        const feitos = D.adicionarItens(listaId, cmd.itens);
        feitos.forEach(x => novos.add(x.id)); mostrarNovo = true;
        semPeso = feitos;
        desfazer = () => feitos.forEach(x => { const a = antes.find(y => y.id === x.id); if (a) D.atualizarItem(a.id, a); else D.removerItem(x.id); });
        break;
      }
      case 'remover': {
        const tirados = [];
        for (const n of cmd.itens) { const it = maisParecido(n.nome, itens); if (it) { tirados.push(it); D.removerItem(it.id); } }
        if (!tirados.length) { msg = `Não achei ${cmd.itens.map(i => i.nome).join(', ')} na lista.`; break; }
        msg = `Removido: ${tirados.map(i => i.nome).join(', ')}`;
        desfazer = () => D.adicionarItens(listaId, tirados);
        break;
      }
      case 'marcar': case 'desmarcar': {
        const pego = cmd.acao === 'marcar';
        const feitos = [], faltou = [], voltas = [];
        for (const n of cmd.itens) {
          const it = maisParecido(n.nome, itens.filter(i => i.pego !== pego)) || maisParecido(n.nome, itens);
          if (!it) { faltou.push(n); continue; }
          if (n.preco || n.unidade || n.qtd > 1) D.atualizarItem(it.id, { ...qtdFalada(n), ...(n.preco ? { preco: n.preco, porKg: !!n.porKg } : {}) });
          if (pego) voltas.push(pegar(it.id, { avisar: false })); else D.marcar(it.id, false);
          feitos.push(it); ultimoTocado = it.id;
        }
        if (faltou.length && pego) {
          msg = `${faltou.map(i => i.nome).join(', ')} não ${faltou.length === 1 ? 'está' : 'estão'} na lista.`;
          toast(msg, { acao: 'Adicionar pego', aoAgir: () => D.adicionarItens(listaId, faltou).forEach(x => pegar(x.id)) });
          if (D.ajuste('falar')) falar(msg);
          return;
        }
        msg = `${pego ? 'Pego' : 'Desmarcado'}: ${feitos.map(i => i.nome + (pego ? estimadoTxt(i.id) : '')).join(', ')}`;
        desfazer = () => (pego ? voltas.reverse().forEach(v => v()) : feitos.forEach(i => D.marcar(i.id, true)));
        break;
      }
      case 'preco': {
        const n = cmd.itens[0];
        const it = maisParecido(n.nome, itens);
        if (!it) {
          const [novo] = D.adicionarItens(listaId, [{ nome: n.nome, qtd: n.qtd, unidade: n.unidade, preco: n.preco, porKg: n.porKg }]);
          msg = `${novo.nome} adicionado com ${money(n.preco)}${n.porKg ? '/kg' : ''}${estimadoTxt(novo.id)}`;
          desfazer = () => D.removerItem(novo.id);
        } else {
          const antes = { preco: it.preco, porKg: it.porKg, qtd: it.qtd, unidade: it.unidade };
          D.atualizarItem(it.id, { ...qtdFalada(n), preco: n.preco, porKg: n.porKg });
          msg = `${it.nome}: ${money(n.preco)}${n.porKg ? '/kg' : ''}${estimadoTxt(it.id)}`;
          desfazer = () => D.atualizarItem(it.id, antes);
        }
        break;
      }
      case 'limpar_marcados': D.limparPegos(listaId); break;
      case 'desmarcar_tudo': D.desmarcarTudo(listaId); break;
      default: break;
    }
    toast(msg, desfazer ? { acao: 'Desfazer', aoAgir: desfazer } : {});
    if (D.ajuste('falar')) falar(msg);
    perguntarPesos(semPeso);
  }

  /** Manda o que está escrito no campo. O teclado continua aberto para o próximo item. */
  function enviar() {
    const v = inp.value.trim();
    if (!v) return;
    inp.value = '';
    executar(v);
    desenharAcima();
  }
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); enviar(); } });
  el.querySelector('#fCmd').addEventListener('submit', (e) => { e.preventDefault(); enviar(); }); // teclado que não avisa a tecla Enter
  for (const ev of ['input', 'focus', 'blur']) inp.addEventListener(ev, desenharAcima);

  const ouvido = el.querySelector('#ouvido');
  let ouvindo = false;
  bMic.addEventListener('mousedown', (e) => { if (inp.value.trim()) e.preventDefault(); });
  bMic.onclick = async () => {
    if (inp.value.trim()) { enviar(); return; }
    if (ouvindo) { parar(); return; }
    if (!vozDisponivel()) { inp.focus(); toast('Toque no microfone do teclado para falar.'); return; }
    ouvindo = true; bMic.classList.add('ouvindo'); vibrar();
    ouvido.textContent = 'Ouvindo…'; ouvido.classList.add('on');
    try {
      const frase = await ouvir((t) => { ouvido.textContent = t; });
      if (frase) executar(frase);
    } catch (e) { toast(e.message, { ms: 5000 }); if (e.digitar) inp.focus(); }
    finally { ouvindo = false; bMic.classList.remove('ouvindo'); ouvido.classList.remove('on'); }
  };
  // Veio do microfone do Início: já começa a ouvir.
  if (sessionStorage.getItem('zupi-voz')) { sessionStorage.removeItem('zupi-voz'); setTimeout(() => bMic.click(), 250); }

  // ---------------------------------------------------------------- Menu
  el.querySelector('#bMenu').onclick = async () => {
    const v = await escolher(l.nome, [
      { valor: 'whats', texto: 'Compartilhar no WhatsApp', sub: l.compartilhada ? 'Quem abrir o link edita junto com você' : 'Manda a lista completa num link', icone: ic('whats') },
      { valor: 'renomear', texto: 'Renomear', icone: ic('edit') },
      { valor: 'desmarcar', texto: 'Desmarcar tudo', icone: ic('undo') },
      { valor: 'limpar', texto: 'Tirar os itens pegos', icone: ic('check') },
      { valor: 'apagar', texto: l.compartilhada ? 'Sair desta lista' : 'Apagar lista', icone: ic('trash') },
    ]);
    if (v === 'whats') compartilhar();
    if (v === 'renomear') { const n = await pedirTexto('Nome da lista', { valor: l.nome }); if (n) D.renomearLista(listaId, n); }
    if (v === 'desmarcar') D.desmarcarTudo(listaId);
    if (v === 'limpar') D.limparPegos(listaId);
    if (v === 'apagar') {
      const ok = await confirmar(l.compartilhada ? 'Sair desta lista?' : 'Apagar a lista?',
        l.compartilhada ? 'Ela some deste celular. Quem compartilhou continua com ela.' : 'Os itens serão apagados. O histórico de compras continua.',
        { ok: l.compartilhada ? 'Sair' : 'Apagar', perigo: true });
      if (ok) { await D.apagarLista(listaId); ir('#/listas'); }
    }
  };

  async function compartilhar() {
    const base = location.origin + location.pathname;
    const pronto = (arquivo) => {
      l = D.lista(listaId);
      const link = base + codificarLista({ nome: l.nome, itens: D.itensOrdenados(listaId, mercadoAtual()), arquivo });
      const texto = `${l.nome} — lista no Zupi${arquivo ? ' (dá para editar junto)' : ''}:\n${link}`;
      const { el: f, fechar } = folha(`<h2>Compartilhar lista</h2>
        <p class="muted small">${arquivo ? 'Quem abrir o link e entrar com a conta Google vê e edita a mesma lista, em tempo real.' : 'O link leva a lista completa. Para editar junto em tempo real, entre com o Google em Ajustes.'}</p>
        <div class="opcoes">
          <button class="opcao" id="sW"><span class="op-ic">${ic('whats')}</span><span class="op-tx"><b>Enviar no WhatsApp</b></span></button>
          <button class="opcao" id="sC"><span class="op-ic">${ic('link')}</span><span class="op-tx"><b>Copiar link</b></span></button>
          ${arquivo ? `<button class="opcao" id="sP"><span class="op-ic">${ic('x')}</span><span class="op-tx"><b>Parar de compartilhar</b><small>Quem tem o link perde o acesso</small></span></button>` : ''}
        </div>`);
      f.querySelector('#sW').onclick = () => { fechar(); window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank'); };
      f.querySelector('#sC').onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copiado'); } catch (_) { prompt('Copie o link:', link); } fechar(); };
      f.querySelector('#sP')?.addEventListener('click', async () => {
        fechar();
        if (!await confirmar('Parar de compartilhar?', 'Quem recebeu o link não consegue mais ver nem editar a lista.', { ok: 'Parar', perigo: true })) return;
        try { await G.pararDeCompartilhar(arquivo); toast('Lista não está mais compartilhada.'); } catch (e) { toast(e.message); }
      });
    };
    if (l.compartilhada) return pronto(l.doc.slice(2));
    if (!G.googleConfigurado() || !G.conectado()) {
      const v = await escolher('Compartilhar lista', [
        ...(G.googleConfigurado() ? [{ valor: 'google', texto: 'Editar junto, em tempo real', sub: 'Entre com o Google: a lista fica no seu Drive', icone: ic('users') }] : []),
        { valor: 'copia', texto: 'Mandar uma cópia', sub: 'A pessoa recebe a lista completa, mas cada um edita a sua', icone: ic('copy') },
      ]);
      if (v === 'google') { G.entrarComGoogle({ acao: 'conectar', volta: location.hash }); return; }
      if (v === 'copia') pronto(null);
      return;
    }
    if (!G.tokenValido()) { G.entrarComGoogle({ volta: location.hash }); return; }
    const c = carregando('Preparando a lista para compartilhar…');
    try { const arquivo = await G.compartilharLista(listaId); c.fechar(); pronto(arquivo); }
    catch (e) { c.fechar(); toast(e.message); }
  }

  desenhar();
  reconhecerMercado();
  return { atualizar: desenhar, sair: () => { document.documentElement.style.removeProperty('--barra'); document.removeEventListener('visibilitychange', aoVoltar); parar(); G.listaAberta(null); } };
}
