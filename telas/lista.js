// Tela de uma lista: itens na ordem do caminho do mercado, comandos de voz, modo compra,
// preço por foto da etiqueta e compartilhar no WhatsApp.
import * as D from '../js/dados.js';
import * as G from '../js/drive.js';
import { ic, esc, money, qtdTxt, toast, folha, confirmar, pedirTexto, escolher, carregando, paraValor, vibrar } from '../js/ui.js';
import { ir } from '../js/comum.js';
import { interpretar, resumo } from '../js/voz.js';
import { maisParecido, chave as chaveDe } from '../js/texto.js';
import { CATEGORIAS, CAT } from '../js/categorias.js';
import { confianca } from '../js/ordem.js';
import { codificarLista } from '../js/sync.js';
import { lerEtiqueta } from '../js/etiqueta.js';
import { vozDisponivel, ouvir, parar, falar } from '../js/microfone.js';
import { tirarFoto, prepararImagem, lerTexto, miniatura } from '../js/camera.js';
import { ehPeso, emKg, vendidoAPeso, faltaPeso, pesosComuns, lerPeso, valorDe, precoDoPacote, precoPorKg, somarPacotes, pacotesDe } from '../js/peso.js';
import { descobrirMercado } from '../js/localizacao.js';
import { perguntarLugar } from './lugar.js';
import { conferirNota } from './conferencia.js';

export default function telaLista(el, listaId) {
  let l = D.lista(listaId);
  if (!l) { el.innerHTML = `<div class="tela"><div class="vazio"><p>Lista não encontrada.</p><a class="btn" href="#/listas">Voltar</a></div></div>`; return {}; }
  const novos = new Set();
  let recemPego = null;
  let ultimoTocado = null;
  let aqui = null;  // mercado reconhecido pela localização (só nesta tela, até começar a compra)

  el.innerHTML = `<div class="tela com-barra">
    <div class="topo">
      <a class="bt-ic" href="#/listas" aria-label="Voltar">${ic('back')}</a>
      <div class="tit" id="tit"></div>
      <button class="bt-ic" id="bMenu" aria-label="Mais opções">${ic('more')}</button>
    </div>
    <div id="conteudo"></div>
  </div>
  <div class="barra-cmd">
    <div class="ouvido" id="ouvido"></div>
    <div class="dentro">
      <div class="campo-cmd">
        <input id="cmd" placeholder="${vozDisponivel() ? 'Fale ou digite: 2 leites e pão' : 'Digite ou use o microfone do teclado'}" enterkeyhint="send" autocomplete="off" autocapitalize="sentences">
        <button class="cam" id="bCam" aria-label="Foto da etiqueta">${ic('camera')}</button>
      </div>
      <button class="mic" id="bMic" aria-label="Falar">${ic('mic')}</button>
    </div>
  </div>`;

  const conteudo = el.querySelector('#conteudo');
  const inp = el.querySelector('#cmd');
  const mercadoAtual = () => l.compra?.mercadoId || (aqui && D.mercado(aqui) ? aqui : null) || l.mercadoId || D.ajuste('ultimoMercado');

  // ---------------------------------------------------------------- Desenho
  function desenhar() {
    l = D.lista(listaId);
    if (!l) { ir('#/listas'); return; }
    if (l.compartilhada) G.listaAberta(l.doc.slice(2));
    const mId = mercadoAtual();
    const merc = D.mercado(mId);
    const itens = D.itensOrdenados(listaId, mId);
    const pend = itens.filter(i => !i.pego);
    const pegos = itens.filter(i => i.pego).sort((a, b) => (b.pegoEm || 0) - (a.pegoEm || 0));
    const t = D.totais(listaId, mId);
    const conf = confianca(D.perfilProprio(mId));

    el.querySelector('#tit').innerHTML = `<h2>${esc(l.nome)}</h2><small>${l.compartilhada ? `${ic('users')} compartilhada · ` : ''}${pend.length} para pegar</small>`;

    const eu = G.primeiroNome();
    const compraOutra = l.compra && l.compra.por && eu && l.compra.por !== eu;
    conteudo.innerHTML = `
      <div class="faixa">
        <button class="chip" id="bMercado">${ic(merc && !l.compra && mId === aqui ? 'pin' : 'store')}${merc ? esc(merc.nome) : 'Escolher mercado'} ${ic('down')}</button>
        <span class="dica">${ic('route')}${esc(merc ? conf.texto : 'Ordem padrão de supermercado')}</span>
      </div>
      ${l.compra ? `<div class="compra-ativa"><span class="tx"><b>${compraOutra ? `${esc(l.compra.por)} está no mercado` : 'Comprando agora'}</b><small>${merc ? esc(merc.nome) + ' · ' : ''}desde ${new Date(l.compra.inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></span>
        <button class="btn peq" id="bFim">Finalizar</button></div>`
        : itens.length ? `<button class="btn full" id="bComecar" style="margin-bottom:12px">${ic('cart')}Começar compra</button>` : ''}
      ${itens.length ? `<div class="totais"><div><small>Previsto${t.semPreco ? ` (${t.semPreco} sem preço)` : ''}</small><b>${money(t.previsto)}</b></div><div><small>No carrinho</small><b>${money(t.carrinho)}</b></div></div>` : ''}
      ${sugestoesHtml()}
      <div id="pend">${pend.length ? gruposHtml(pend, mId) : itens.length ? `<div class="vazio"><p><b>Tudo pego</b></p><p class="small">${l.compra ? 'Toque em Finalizar quando passar no caixa.' : 'Desmarque um item para comprar de novo.'}</p></div>` : vazioHtml()}</div>
      ${pegos.length ? `<div class="secao"><span>Itens pegos · ${pegos.length}</span></div>
        <div class="itens">${pegos.map(i => itemHtml(i, mId)).join('')}</div>` : ''}`;
    novos.clear();
    recemPego = null;
  }

  function vazioHtml() {
    return `<div class="vazio"><img src="icons/logo-marca.png" alt=""><p><b>Lista vazia</b></p>
      <p class="small">Toque no microfone e fale, por exemplo:<br><i>"adiciona 2 leites, pão e sabão em pó"</i></p></div>`;
  }

  function sugestoesHtml() {
    const s = D.sugestoes(listaId, 10);
    if (!s.length) return '';
    return `<div class="sugestoes">${s.map(x => `<button class="chip" data-sug="${esc(x.nome)}">${ic('plus')}${esc(x.nome)}</button>`).join('')}</div>`;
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
    const prev = D.valorPrevisto(it, mId);
    const ult = D.ultimoPreco(it.chave, mId);
    let tendencia = '';
    const comparar = ult?.porKg ? precoPorKg(it) : it.porKg || precoDoPacote(it) ? null : it.preco;
    if (comparar > 0 && ult?.preco > 0 && Math.abs(comparar - ult.preco) >= 0.01) {
      const p = Math.round((comparar / ult.preco - 1) * 100);
      if (p) tendencia = `<span class="${p > 0 ? 'subiu' : 'desceu'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%</span>`;
    }
    const q = qtdTxt(it.qtd, it.unidade);
    const sub = [
      it.por && l.compartilhada && it.por !== G.primeiroNome() ? `por ${esc(it.por)}` : '',
      it.pego && it.pegoPor && l.compartilhada && it.pegoPor !== G.primeiroNome() ? `pego por ${esc(it.pegoPor)}` : '',
      it.pacotes?.length > 1 ? esc(it.pacotes.map(p => qtdTxt(p.qtd, p.unidade) || '1×').join(' + ')) : '',
      it.nota ? esc(it.nota) : '',
      tendencia,
    ].filter(Boolean).join(' · ');
    const preco = it.preco > 0
      ? `<span class="preco">${money(valorDe(it))}${(it.qtd > 1 && !precoDoPacote(it)) || it.porKg ? `<small>${money(it.preco)}${it.porKg ? '/kg' : ' un'}</small>` : it.pacotes && precoPorKg(it) ? `<small>${money(precoPorKg(it))}/kg</small>` : ''}</span>`
      : prev ? `<span class="preco previsto">~${money(prev)}</span>` : '';
    return `<div class="item ${it.pego ? 'pego' : ''} ${novos.has(it.id) ? 'novo' : ''} ${recemPego === it.id ? 'recem' : ''}" data-id="${it.id}">
      <span class="marcador">${ic('check')}</span>
      <span class="nome"><b>${q ? `<span class="q">${esc(q)}</span> ` : ''}${esc(it.nome)}</b>${sub ? `<small>${sub}</small>` : ''}</span>
      ${preco}
      <button class="mais" data-editar="${it.id}" aria-label="Editar">${ic('edit')}</button>
    </div>`;
  }

  // ---------------------------------------------------------------- Toques
  conteudo.addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-editar]');
    if (ed) { editarItem(ed.dataset.editar); return; }
    const row = e.target.closest('.item');
    if (row) { alternar(row.dataset.id); return; }
    const sug = e.target.closest('[data-sug]');
    if (sug) { const f = D.adicionarItens(listaId, [{ nome: sug.dataset.sug, qtd: 1 }]); f.forEach(x => novos.add(x.id)); vibrar(); perguntarPesos(f); return; }
    const id = e.target.closest('button,a')?.id;
    if (id === 'bMercado') escolherMercado();
    if (id === 'bComecar') comecar();
    if (id === 'bFim') finalizar();
  });

  function alternar(id) {
    const it = D.item(id);
    if (!it) return;
    vibrar(it.pego ? 8 : 18);
    ultimoTocado = id;
    recemPego = it.pego ? null : id;
    if (it.pego) { D.marcar(id, false); return; }
    pegar(id);
    perguntarPreco(id);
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
    const porKg = !continuar && (it.porKg || (ult ? ult.porKg : aPeso && vendidoAPeso(it.nome)));
    const { el: f, fechar } = folha(`<h2>${esc(it.nome)}</h2>
      <div id="qPacotes"></div>
      <p class="muted" id="qPergunta" style="margin-top:0"></p>
      <div class="linha2"><input class="campo" id="qV" inputmode="decimal" placeholder="R$ 0,00" autocomplete="off">
        <button class="btn sec" id="qFoto" style="flex:0 0 auto">${ic('camera')}Foto</button></div>
      ${ult ? `<div class="cats"><button id="qUlt">Mesmo da última vez: ${money(ult.preco)}${ult.porKg ? '/kg' : ''}</button></div>` : ''}
      <label class="check-linha"><input type="checkbox" id="qKg" ${porKg ? 'checked' : ''}> Preço por kg (vendido a peso)</label>
      <div id="qPesoBox"><label class="rot" for="qP">Peso</label><input class="campo" id="qP" placeholder="Ex.: 400 g" autocomplete="off" value="${ehPeso(it.unidade) && !continuar ? esc(qtdTxt(it.qtd, it.unidade)) : ''}"></div>
      <div class="qtd" id="qQtdBox"><span>Quantidade</span>
        <button id="qMenos" aria-label="Diminuir">−</button><output id="qN"></output><button id="qMais" aria-label="Aumentar">${ic('plus')}</button></div>
      <p class="small muted" id="qTotal" style="margin-top:10px"></p>
      <button class="btn sec full" id="qOutro" style="margin-top:12px">${ic('plus')}<span></span></button>
      <div class="botoes"><button class="btn sec" data-fechar>${continuar ? 'Cancelar' : 'Pular'}</button><button class="btn" id="qOk">Salvar</button></div>`, { aoFechar: guardar });
    const campo = f.querySelector('#qV'), kg = f.querySelector('#qKg'), peso = f.querySelector('#qP');
    setTimeout(() => campo.focus(), 250);

    const comPeso = () => aPeso || kg.checked;
    /** Peso ou quantidade como está na folha. */
    const quanto = () => (comPeso() ? lerPeso(peso.value) || {} : { qtd });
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
      const preco = paraValor(campo.value), q = quanto(), a = atual();
      const todos = a ? [...pacotes, a] : pacotes;
      f.querySelector('#qPacotes').innerHTML = pacotes.length ? `<div class="cats" style="margin:0 0 14px">${pacotes.map((p, i) => `<button data-tirar="${i}" aria-label="Tirar ${esc(pacoteTxt(p))}">${esc(pacoteTxt(p))} ✕</button>`).join('')}</div>` : '';
      f.querySelectorAll('[data-tirar]').forEach(b => b.onclick = () => { pacotes = pacotes.filter((_, i) => i !== +b.dataset.tirar); desenharFolha(); });
      f.querySelector('#qPergunta').textContent = pacotes.length ? 'E o outro, quanto custou?' : `Quanto custou${!comPeso() && qtd > 1 ? ' cada um' : ''}?`;
      f.querySelector('#qPesoBox').style.display = comPeso() ? '' : 'none';
      f.querySelector('#qQtdBox').style.display = comPeso() ? 'none' : '';
      f.querySelector('#qN').textContent = qtdTxt(qtd, it.unidade).replace('×', '') || '1';
      f.querySelector('#qOutro span').textContent = comPeso() ? 'Outro pacote' : 'Outro com preço diferente';
      f.querySelector('#qTotal').textContent = todos.length > 1 ? `Tudo junto: ${pacoteTxt({ ...somarPacotes(todos), total: somarPacotes(todos).preco })}`
        : kg.checked && preco ? (a ? `${qtdTxt(q.qtd, q.unidade)} a ${money(preco)}/kg = ${money(a.total)}` : 'Com o peso, o Zupi calcula o total.')
        : a && !comPeso() && qtd > 1 ? `${qtdTxt(qtd)} ${money(preco)} = ${money(a.total)}` : '';
    }
    const mudar = (n) => { qtd = Math.max(1, Math.round((qtd + n) * 1000) / 1000); vibrar(8); desenharFolha(); };
    f.querySelector('#qMenos').onclick = () => mudar(-1);
    f.querySelector('#qMais').onclick = () => mudar(1);
    for (const c of [campo, peso]) c.addEventListener('input', desenharFolha);
    kg.addEventListener('change', desenharFolha);

    const usar = (preco, k) => { campo.value = preco.toFixed(2).replace('.', ','); kg.checked = !!k; desenharFolha(); };
    f.querySelector('#qUlt')?.addEventListener('click', () => usar(ult.preco, ult.porKg));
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
    const pegos = itens.filter(i => i.pego);
    const faltam = itens.length - pegos.length;
    const t = D.totais(listaId, mercadoAtual());
    const { el: f, fechar } = folha(`<h2>Terminar a compra</h2>
      <p class="muted">${pegos.length} ${pegos.length === 1 ? 'item pego' : 'itens pegos'} · ${money(t.carrinho)} no carrinho${faltam ? ` · ${faltam} não ${faltam === 1 ? 'pego fica' : 'pegos ficam'} na lista` : ''}</p>
      <p class="small muted" style="margin-top:8px">Os itens pegos continuam na lista, na parte de baixo. Para comprar de novo, é só desmarcar.</p>
      <div class="opcoes" style="margin-top:14px">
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
    const { el: f, fechar } = folha(`<h2>Editar item</h2>
      <label class="rot">Nome</label><input class="campo" id="eNome" value="${esc(it.nome)}" autocapitalize="sentences">
      <div class="linha2">
        <div><label class="rot">Quantidade</label><input class="campo" id="eQtd" inputmode="decimal" value="${String(it.qtd || 1).replace('.', ',')}"></div>
        <div><label class="rot">Unidade</label><select class="campo" id="eUn">${['', 'un', 'kg', 'g', 'L', 'ml', 'pct', 'cx', 'dz', 'lata', 'garrafa', 'fardo', 'bandeja'].map(u => `<option value="${u}" ${(it.unidade || '') === u ? 'selected' : ''}>${u || '—'}</option>`).join('')}</select></div>
      </div>
      <label class="rot">Preço ${it.porKg ? 'por kg' : precoDoPacote(it) ? 'total' : 'unitário'}</label>
      <div class="linha2"><input class="campo" id="ePreco" inputmode="decimal" placeholder="R$ 0,00" value="${it.preco ? String(it.preco.toFixed(2)).replace('.', ',') : ''}">
        <button class="btn sec" id="eFoto" style="flex:0 0 auto">${ic('camera')}Etiqueta</button></div>
      <label class="check-linha"><input type="checkbox" id="eKg" ${it.porKg ? 'checked' : ''}> Preço por kg (vendido a peso)</label>
      ${it.preco > 0 ? `<button class="btn sec full" id="eOutro" style="margin-top:12px">${ic('plus')}${ehPeso(it.unidade) || vendidoAPeso(it.nome) ? 'Outro pacote' : 'Outro com preço diferente'}</button>` : ''}
      ${it.pacotes?.length > 1 ? `<p class="small muted" style="margin-top:8px">${esc(it.pacotes.map(pacoteTxt).join('  +  '))}</p>` : ''}
      ${hist.length ? `<p class="small muted" style="margin-top:8px">${ic('trend')} Últimos preços: ${hist.map(h => `${money(h.preco)} <span style="opacity:.7">(${new Date(h.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}${h.mercadoId && D.mercado(h.mercadoId) ? ' · ' + esc(D.mercado(h.mercadoId).nome) : ''})</span>`).join(', ')}</p>` : ''}
      <label class="rot">Observação</label><input class="campo" id="eNota" value="${esc(it.nota || '')}" placeholder="Ex.: marca Ypê, o maior">
      <label class="rot">Corredor (o Zupi lembra para as próximas vezes)</label>
      <div class="cats">${CATEGORIAS.map(c => `<button data-cat="${c.id}" class="${c.id === it.categoria ? 'on' : ''}">${esc(c.nome)}</button>`).join('')}</div>
      <div class="botoes"><button class="btn sec" id="eApagar">${ic('trash')}Apagar</button><button class="btn" id="eSalvar">Salvar</button></div>`);
    let cat = it.categoria;
    f.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { cat = b.dataset.cat; f.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x === b)); });
    f.querySelector('#eApagar').onclick = () => { fechar(); D.removerItem(id); toast(`${it.nome} apagado`, { acao: 'Desfazer', aoAgir: () => D.adicionarItens(listaId, [it]) }); };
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
        <label class="rot">Preço ${etq?.porKg ? 'por kg' : bal.length > 1 ? 'dos ' + bal.length + ' pacotes' : ''}</label>
        <input class="campo" id="pV" ${bal.length > 1 ? 'readonly' : ''} inputmode="decimal" value="${etq ? valor.toFixed(2).replace('.', ',') : ''}" placeholder="R$ 0,00">
        ${alt.length ? `<div class="cats">${alt.map(v => `<button data-v="${v}">${money(v)}</button>`).join('')}</div>` : ''}
        <label class="check-linha" ${bal.length ? 'style="display:none"' : ''}><input type="checkbox" id="pKg" ${etq?.porKg ? 'checked' : ''}> Preço por kg</label>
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
    toast(`${it?.nome}: ${money(r.preco)}${r.porKg ? '/kg' : ''}`);
  };

  // ---------------------------------------------------------------- Voz e texto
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
        feitos.forEach(x => novos.add(x.id));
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
        msg = `${pego ? 'Pego' : 'Desmarcado'}: ${feitos.map(i => i.nome).join(', ')}`;
        desfazer = () => (pego ? voltas.reverse().forEach(v => v()) : feitos.forEach(i => D.marcar(i.id, true)));
        break;
      }
      case 'preco': {
        const n = cmd.itens[0];
        const it = maisParecido(n.nome, itens);
        if (!it) {
          const [novo] = D.adicionarItens(listaId, [{ nome: n.nome, qtd: n.qtd, unidade: n.unidade, preco: n.preco, porKg: n.porKg }]);
          msg = `${novo.nome} adicionado com ${money(n.preco)}`;
          desfazer = () => D.removerItem(novo.id);
        } else {
          const antes = { preco: it.preco, porKg: it.porKg, qtd: it.qtd, unidade: it.unidade };
          D.atualizarItem(it.id, { ...qtdFalada(n), preco: n.preco, porKg: n.porKg });
          msg = `${it.nome}: ${money(n.preco)}${n.porKg ? '/kg' : ''}`;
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

  inp.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const v = inp.value.trim();
    if (!v) return;
    executar(v);
    inp.value = '';
  });

  const bMic = el.querySelector('#bMic');
  const ouvido = el.querySelector('#ouvido');
  let ouvindo = false;
  bMic.onclick = async () => {
    if (ouvindo) { parar(); return; }
    if (!vozDisponivel()) { inp.focus(); toast('Toque no microfone do teclado para falar.'); return; }
    ouvindo = true; bMic.classList.add('ouvindo'); vibrar();
    ouvido.textContent = 'Ouvindo…'; ouvido.classList.add('on');
    try {
      const frase = await ouvir((t) => { ouvido.textContent = t; });
      if (frase) executar(frase);
    } catch (e) { toast(e.message); }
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
  return { atualizar: desenhar, sair: () => { document.removeEventListener('visibilitychange', aoVoltar); parar(); G.listaAberta(null); } };
}
