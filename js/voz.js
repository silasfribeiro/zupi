// Comandos de voz (ou digitados) da lista de compras, em português.
// "adiciona 2 leites e sabão em pó", "risca o arroz", "tira o café", "o arroz custou 25,90".
// Módulo puro, testado em tests/voz.test.js.
import { normalizar, numerosPorExtenso, paraNumero, singular, capitalizar, chave } from './texto.js';
import { ehProduto } from './categorias.js';
import { vendidoAPeso } from './peso.js';

const VERBOS = [
  ['adicionar', /^(?:adiciona|adicionar|adicione|acrescenta|acrescentar|acrescente|coloca|colocar|coloque|poe|por|ponha|bota|botar|bote|inclui|incluir|inclua|anota|anotar|anote|add|compra|comprar|compre|quero|preciso de|preciso|precisa de|precisa|falta|faltou|faltando|tem que comprar|lembra de comprar|nao esquece de comprar|nao esquecer de comprar)\b/],
  ['remover', /^(?:tira|tirar|tire|remove|remover|remova|apaga|apagar|apague|exclui|excluir|exclua|deleta|deletar|nao precisa mais de|nao precisa de|nao precisa|esquece|esquecer)\b/],
  ['desmarcar', /^(?:desmarca|desmarcar|desmarque|desrisca|desriscar|nao peguei|volta|voltar|devolvi|devolve)\b/],
  ['marcar', /^(?:risca|riscar|risque|marca|marcar|marque|peguei|pegou|pega|pegar|ja peguei|ja pegou|ja tenho|ja tem|coloquei|ok|check|confere|conferi|achei)\b/],
];

const LIXO_INICIO = /^(?:o|a|os|as|um pouco de|uns|umas|do|da|dos|das|de|mais|tambem|e|no|na)\s+/;
const LIXO_FIM = /\s+(?:por favor|pfv|pf|na lista|da lista|pra mim|para mim|tambem|ai|no carrinho|ja)$/;

const UNIDADES = [
  ['kg', /^(?:kg|kgs|quilo|quilos|kilo|kilos|quilograma|quilogramas)$/],
  ['g', /^(?:g|gr|grama|gramas)$/],
  ['L', /^(?:l|lt|litro|litros)$/],
  ['ml', /^(?:ml|mililitro|mililitros)$/],
  ['pct', /^(?:pacote|pacotes|pct|pcts|saco|sacos|saquinho|saquinhos)$/],
  ['cx', /^(?:caixa|caixas|cx|caixinha|caixinhas)$/],
  ['dz', /^(?:duzia|duzias)$/],
  ['lata', /^(?:lata|latas|latinha|latinhas)$/],
  ['garrafa', /^(?:garrafa|garrafas|garrafinha)$/],
  ['un', /^(?:unidade|unidades|un|und)$/],
  ['fardo', /^(?:fardo|fardos)$/],
  ['bandeja', /^(?:bandeja|bandejas)$/],
  ['vidro', /^(?:vidro|vidros|pote|potes)$/],
];
const unidadeDe = (w) => UNIDADES.find(([, re]) => re.test(w))?.[0] || null;

const NUMERO = /^\d+(?:,\d+)?$/;

/**
 * Lê um item: "2 leites" → { nome: 'Leite', qtd: 2 }, "meia duzia de ovos" → { nome: 'Ovo', qtd: 6 },
 * "1 kg de carne moida" → { nome: 'Carne moída', qtd: 1, unidade: 'kg' }, e também com a quantidade
 * depois: "queijo 400 gramas" → { nome: 'Queijo', qtd: 400, unidade: 'g' }.
 * [original] é a frase com acentos, para o nome ficar bonito.
 */
export function lerItem(trecho, original = trecho) {
  let t = trecho.trim();
  for (let i = 0; i < 3; i++) t = t.replace(LIXO_INICIO, '').replace(LIXO_FIM, '');
  if (!t) return null;
  let ws = t.split(' ');
  let { qtd, unidade, n } = lerQuantidade(ws, 0);
  ws = ws.slice(n);
  if (ws[0] === 'e' && ws[1] === 'meio' && qtd != null) { qtd += 0.5; ws = ws.slice(2); }
  if (ws[0] === 'de' || ws[0] === 'do' || ws[0] === 'da') ws = ws.slice(1);
  if (qtd == null || (qtd === 1 && !unidade)) {
    // Quantidade depois do nome. Litros e ml ficam no nome: "coca 2 litros" é o tamanho da garrafa.
    for (let i = 1; i < ws.length; i++) {
      const q = lerQuantidade(ws, i);
      if (q.qtd == null) continue;
      const soNumero = !q.unidade && !q.duzia;
      if (soNumero ? !(i === ws.length - 1 && q.qtd >= 50 && vendidoAPeso(ws.slice(0, i).join(' '))) : q.unidade === 'L' || q.unidade === 'ml') continue;
      qtd = q.qtd; unidade = soNumero ? 'g' : q.unidade; // "queijo 400" são gramas
      ws.splice(i, q.n);
      break;
    }
  }
  if (!ws.length) return null;
  const acentos = new Map(original.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(w => [normalizar(w), w]));
  const nome = ws.join(' ').replace(/_/g, ' ').split(' ').map(w => acentos.get(w) ?? w).join(' ');
  // Singular só até o primeiro número: "guaranás" → "guaraná", mas "pizza 4 queijos", "coca 2 litros".
  const [, produto, resto] = nome.toLowerCase().match(/^(.*?)(\s\d.*)?$/);
  return { nome: capitalizar(singular(produto) + (resto || '')), qtd: qtd ?? 1, unidade };
}

/** Quantidade que começa na palavra [i]: { qtd, unidade, duzia, n } (n = palavras usadas; 0 se não tem). */
function lerQuantidade(ws, i) {
  const nada = { qtd: null, unidade: null, duzia: false, n: 0 };
  const w = ws[i], u = unidadeDe(ws[i + 1] || '');
  if (w === 'meia' && ws[i + 1] === 'duzia') return { qtd: 6, unidade: null, duzia: true, n: 2 };
  if (w === 'meio' && u) return { qtd: 0.5, unidade: u, duzia: false, n: 2 };
  if (i === 0 && w === 'duzia') return { qtd: 12, unidade: null, duzia: true, n: 1 };
  if (i === 0 && unidadeDe(w || '') === 'kg' && ws[1] === 'de') return { qtd: 1, unidade: 'kg', duzia: false, n: 1 };
  if (!NUMERO.test(w || '')) return nada;
  const qtd = paraNumero(w);
  if (u === 'dz') return { qtd: qtd * 12, unidade: null, duzia: true, n: 2 };
  return u ? { qtd, unidade: u, duzia: false, n: 2 } : { qtd, unidade: null, duzia: false, n: 1 };
}

/** Divide "leite, pão e 2 sabões" em trechos (as vírgulas já viraram "e"). */
function dividir(t) {
  return t.split(/\s*(?:(?<!\d),|,(?!\d)|;|\be\b|\bmais\b|\btambem\b)\s*/).map(s => s.trim()).filter(Boolean);
}

// ---------------------------------------------------------------- Vários itens falados sem pausa
// O reconhecimento de voz quase nunca escreve vírgulas: "arroz feijão 2 leites queijo 400 gramas"
// chega como uma frase só. Um item novo começa numa quantidade ou num produto conhecido.
// Palavra desconhecida fica no item anterior (é marca ou tipo: "arroz camil", "leite integral").

const ARTIGOS = new Set(['o', 'a', 'os', 'as']);
// Depois destas palavras o nome continua: "pão de queijo", "leite sem lactose".
const LIGA = new Set(['de', 'do', 'da', 'dos', 'das', 'em', 'com', 'sem', 'para', 'pra', 'pro', 'tipo', 'sabor', 'ao', 'no', 'na']);
// Dizem como o produto é; sozinhas não começam um item.
const JEITO = new Set(('doce|salgado|integral|light|diet|zero|desnatado|semidesnatado|natural|congelado|congelada|fresco|fresca|ralado|ralada|fatiado|fatiada|' +
  'moido|moida|picado|picada|grande|pequeno|pequena|medio|media|branco|branca|preto|preta|vermelho|vermelha|verde|amarelo|amarela|roxo|roxa|maduro|madura|' +
  'inteiro|inteira|gelado|gelada|liquido|infantil|organico|organica|caipira|tradicional|extra|virgem|fino|fina|grosso|grossa|temperado|temperada').split('|'));
// Começo de nome que pede a palavra seguinte: "mini pizza", "peito frango", "saco lixo".
const COMECO = new Set('mini|super|kit|refil|file|peito|extrato|mistura|cartela|peca|pedaco|barra|sacola|bandeja|escova|pasta|creme|papel|saco'.split('|'));
// Destas, as que abrem um item mesmo no meio da frase: "pasta de dente pasta de amendoim".
const ABRE = new Set('mini|kit|file|peito|extrato|escova|pasta|papel'.split('|'));
// Produto que forma nome com outro produto, sem "de" no meio: "queijo mussarela", "refrigerante guaraná".
const CORTES = 'patinho|alcatra|picanha|contrafile|maminha|fraldinha|acem|musculo|costela|cupim|lagarto|coxao';
const JUNTA = Object.fromEntries(Object.entries({
  queijo: 'mussarela|mucarela|parmesao|provolone|ricota|cottage|cheddar|gorgonzola|brie|prato|coalho',
  carne: CORTES, bife: CORTES, coxa: 'frango', sobrecoxa: 'frango', asa: 'frango', file: 'frango|tilapia|peixe|salmao|merluza',
  linguica: 'calabresa', pizza: 'calabresa|mussarela|frango', peixe: 'tilapia|salmao|sardinha|bacalhau|merluza',
  fanta: 'laranja|uva|limao|guarana', soda: 'limao', refrigerante: 'guarana|coca|coca cola|pepsi|fanta|sprite', cerveja: 'heineken|skol|brahma', agua: 'tonica',
  macarrao: 'espaguete|lasanha|lamen|parafuso', massa: 'lasanha|espaguete', molho: 'tomate|pimenta|shoyu', caldo: 'carne|legume',
  salada: 'fruta', batata: 'chips', milho: 'pipoca', biscoito: 'maizena|wafer|cookie', bolacha: 'maizena|wafer',
  laranja: 'pera', couve: 'manteiga', tomate: 'cereja', pao: 'forma|hamburguer', sorvete: 'massa', cafe: 'capsula', capsula: 'cafe',
  achocolatado: 'nescau|toddy', cereal: 'sucrilho', racao: 'sache', sabao: 'coco|omo', omo: 'sabao', creme: 'hidratante',
  limpador: 'multiuso|veja', veja: 'multiuso', desinfetante: 'veja', palha: 'bombril', esponja: 'bombril',
}).map(([k, v]) => [k, new Set(v.split('|'))]));

/** Número que faz parte do nome: "café 3 corações", "pizza 4 queijos", "papel 12 rolos", "2 em 1". */
function numeroNoNome(ws, i, cabeca) {
  const seg = ws[i + 1] || '';
  if (ws[i] === '0' || /^(?:tipo|tamanho|numero|n|fps|fator|fase|nivel|omega|vitamina)$/.test(ws[i - 1] || '')) return 1;
  if (/^(?:rolos?|folhas?|fatias?|metros?|camadas?|sabores|graos|belo|watts?|reais|real|centavos|por)$/.test(seg)) return 2;
  if (/^coracoes$/.test(seg) && /^(?:cafe|capsula|cappuccino)$/.test(cabeca)) return 2;
  if (/^queijos$/.test(seg) && /^(?:pizza|molho|lasanha|massa|macarrao|miojo|lamen)$/.test(cabeca)) return 2;
  if (seg === 'em' && NUMERO.test(ws[i + 2] || '')) return 3;
  return 0;
}

/** Separa um trecho sem vírgulas em itens. [conhecidos]: chaves de produtos que a pessoa já usou. */
function separar(t, conhecidos) {
  const ws = t.split(' ');
  const itens = [];
  // nome: já tem nome? · cabeca: primeira palavra · ultimo: último produto · lido: já tem unidade ·
  // fechado: a quantidade veio depois do nome, então o item provavelmente acabou.
  let it = null;
  const novo = () => { it = { ws: [], nome: false, cabeca: '', ultimo: '', lido: false, fechado: false }; itens.push(it); };
  const por = (n) => { it.ws.push(...ws.slice(i, i + n)); i += n; };
  const produtoEm = (j) => {
    for (let n = Math.min(4, ws.length - j); n >= 1; n--) {
      const p = ws.slice(j, j + n);
      if (p.some(w => ARTIGOS.has(w)) || LIGA.has(p[0]) || LIGA.has(p[n - 1])) continue;
      const k = chave(p.join(' '));
      if (n === 1 && (JEITO.has(p[0]) || JEITO.has(k))) continue;
      if (k && (ehProduto(k) || conhecidos.has(k))) return { n, chave: k };
    }
    return null;
  };
  let i = 0;
  while (i < ws.length) {
    const w = ws[i];
    if (!it) novo();
    const ligado = it.nome && LIGA.has(ws[i - 1]);
    if (LIGA.has(w)) { por(1); continue; }

    const q = lerQuantidade(ws, i);
    const depacote = !q.n && unidadeDe(w) && ws[i + 1] === 'de'; // "arroz lata de milho"
    if (q.n || depacote) {
      const noNome = NUMERO.test(w) ? numeroNoNome(ws, i, it.cabeca) : 0;
      const fim = i + q.n >= ws.length;
      if (it.nome && noNome) { por(noNome); continue; }
      if (!it.nome) { it.lido ||= !!q.unidade || q.duzia; por(q.n || 1); continue; }
      if (ligado) { por(q.n || 1); continue; }
      const comUnidade = !!q.unidade || q.duzia;
      const gramas = !comUnidade && q.qtd >= 50 && vendidoAPeso(it.ws.join(' '));
      // "arroz 5 kg feijão": o peso é do arroz. "5 kg de feijão" ou "1 kg carne 2 kg batata": item novo.
      const doAnterior = !depacote && !it.lido && !/^d[eoa]s?$/.test(ws[i + q.n] || '') && (comUnidade || gramas || fim);
      if (!doAnterior) novo();
      it.lido = comUnidade || gramas;
      it.fechado = doAnterior;
      por(q.n || 1);
      continue;
    }

    const p = produtoEm(ARTIGOS.has(w) ? i + 1 : i);
    if (ARTIGOS.has(w)) { // "o arroz o feijão a carne"
      if (it.nome && !ligado && (p || w !== 'a')) novo();
      por(1);
      continue;
    }
    if (p) {
      const junta = [it.ultimo.split(' ')[0], it.cabeca].some(c => JUNTA[c]?.has(p.chave));
      const comeco = it.nome && !it.ultimo && it.ws.every(x => COMECO.has(x) || !!unidadeDe(x) || LIGA.has(x) || NUMERO.test(x));
      if (it.nome && !ligado && !comeco && !(junta && !it.fechado)) novo();
      it.nome = true; it.ultimo = p.chave; it.cabeca ||= p.chave.split(' ')[0];
      por(p.n);
      continue;
    }
    // Depois do peso, uma palavra nova é outro item ("queijo 400 gramas chambinho"), menos o jeito ("fatiado").
    if (it.nome && !ligado && (ABRE.has(w) || (it.fechado && !JEITO.has(w)) || (COMECO.has(w) && ws[i + 1] === 'de'))) novo();
    it.nome = true; it.cabeca ||= w;
    por(1);
  }
  return itens.map(x => x.ws.join(' '));
}

/** Preço falado: "o arroz custou 25,90", "arroz 25 e 90", "preço do café 18 reais", "banana 6,99 o quilo". */
function lerPreco(t) {
  const m = t.match(/^(?:o |a )?(?:preco d[oae]s? )?(.+?)\s+(?:custou|custa|custando|ta|esta|saiu|sai|ficou|foi|por|a|e|eh|de)?\s*(?:r\$\s*)?(\d+(?:,\d{1,2})?)(?:\s*(?:reais|real|conto|pila))?(?:\s*(?:e|com)\s*(\d{1,2})(?:\s*(?:centavos?|reais|real))?)?(?:\s*(?:o|a|por|cada)?\s*(kg|quilo|kilo|unidade|un))?$/);
  if (!m) return null;
  const temSinal = /\b(custou|custa|custando|reais|real|r\$|preco|centavos?|pila|conto)\b/.test(t) || /,\d{2}\b/.test(m[2]) || m[3] != null;
  if (!temSinal) return null;
  let valor = paraNumero(m[2]);
  if (m[3] != null && !String(m[2]).includes(',')) valor += Number(m[3].padEnd(2, '0')) / 100;
  if (!(valor > 0)) return null;
  const nome = m[1].replace(/^(?:o|a|os|as)\s+/, '').trim();
  if (!nome || (/^\d/.test(nome) && !lerItem(nome))) return null;
  return { nome, preco: Math.round(valor * 100) / 100, porKg: !!m[4] && /kg|quilo|kilo/.test(m[4]) };
}

/** Item com preço falado. Com número no nome, separa o peso: "queijo 400 gramas 24 reais". */
function itemDePreco(p) {
  const it = /\d/.test(p.nome) ? lerItem(p.nome) : null;
  return { nome: it?.nome ?? p.nome, qtd: it?.qtd ?? 1, unidade: it?.unidade ?? null, preco: p.preco, porKg: p.porKg };
}

/**
 * Interpreta um comando. Devolve { acao, itens } com acao em:
 * adicionar | remover | marcar | desmarcar | preco | limpar_marcados | desmarcar_tudo | nada.
 * Sem verbo, a frase vira "adicionar" ("leite e pão").
 * [conhecidos]: nomes de produtos já usados, ajudam a separar itens falados sem pausa.
 * [naLista]: nomes que estão na lista agora, para riscar ou tirar um nome comprido inteiro.
 */
export function interpretar(frase, { conhecidos = [], naLista = [] } = {}) {
  const original = String(frase ?? '').trim();
  let t = numerosPorExtenso(normalizar(original.replace(/(?<!\d)[,;\n]|[,;\n](?!\d)/g, ' e ')))
    .replace(/(?<![\d,])0(?![\d,])/g, 'zero') // "coca zero" não é quantidade
    .replace(/\b(\d+(?:,\d+)?)(kgs?|gr?|lt?|ml)\b/g, '$1 $2') // "400g"
    .replace(/\b(\d+) (kg|quilo|quilos|kilo|kilos|litro|litros|l) e meio\b/g, '$1,5 $2')
    .replace(/\b(\d+) e meio (kg|quilo|quilos|kilo|kilos|litro|litros|l)\b/g, '$1,5 $2');
  if (!t) return { acao: 'nada', itens: [] };

  if (/^(?:limpa|limpar|tira|tirar|apaga|apagar|remove|remover)\s+(?:os |as |todos os |tudo que )?(?:marcados|riscados|pegos|que ja peguei|ja pegos|itens marcados|itens riscados)$/.test(t)) {
    return { acao: 'limpar_marcados', itens: [] };
  }
  if (/^(?:desmarca|desmarcar|desmarque) (?:tudo|todos|todos os itens)$/.test(t)) return { acao: 'desmarcar_tudo', itens: [] };

  if (ehProduto(chave(t))) return { acao: 'adicionar', itens: itensDe(t, original, separaveis(conhecidos), 'adicionar') }; // "tira manchas" é produto

  for (const [acao, re] of VERBOS) {
    const m = t.match(re);
    if (m) {
      const resto = t.slice(m[0].length).trim();
      if (acao === 'marcar') {
        const p = lerPreco(resto);
        if (p) return { acao: 'marcar', itens: [itemDePreco(p)] };
      }
      return { acao, itens: itensDe(resto, original, acao === 'adicionar' ? separaveis(conhecidos) : new Set(naLista.map(chave)), acao) };
    }
  }
  const p = lerPreco(t);
  if (p) return { acao: 'preco', itens: [itemDePreco(p)] };
  return { acao: 'adicionar', itens: itensDe(t, original, separaveis(conhecidos), 'adicionar') };
}

const nenhum = new Set();
/** Só vale como produto conhecido o que é um item só: "arroz feijão leite" salvo junto por engano não ensina nada. */
const separaveis = (nomes) => new Set([...nomes].map(chave).filter(k => k && !/^\d/.test(k) && separar(k, nenhum).length === 1));

const PAUSA = /\b(?:virgula|depois|entao|ne|hum|eh|ah)\b/g;
const DE_NOVO = /\b(?:adiciona|adicione|acrescenta|coloca|coloque|bota|anota|inclui|compra|poe|quero|preciso de|preciso|comprar)\b/g;

function itensDe(t, original, conhecidos, acao) {
  let limpo = t.replace(PAUSA, ' e ').replace(/\b(biscoitos?|bolachas?)( de)? agua e sal\b/g, '$1$2 agua_e_sal');
  if (acao === 'adicionar') limpo = limpo.replace(DE_NOVO, ' e '); // "coloca arroz coloca feijão"
  return dividir(limpo).flatMap(p => separar(p.replace(/\s+/g, ' '), conhecidos)).map(p => lerItem(p, original)).filter(Boolean);
}

/** Frase curta de confirmação do que foi entendido (mostrada e, se quiser, falada). */
export function resumo(cmd) {
  const nomes = (cmd.itens || []).map(i => (i.qtd && i.qtd !== 1 ? `${String(i.qtd).replace('.', ',')}${i.unidade && i.unidade !== 'un' ? ' ' + i.unidade : ''} ` : '') + i.nome);
  const lista = nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes.at(-1) : nomes[0] || '';
  switch (cmd.acao) {
    case 'adicionar': return `Adicionado: ${lista}`;
    case 'remover': return `Removido: ${lista}`;
    case 'marcar': return `Pego: ${lista}`;
    case 'desmarcar': return `Desmarcado: ${lista}`;
    case 'preco': return `Preço de ${cmd.itens[0].nome}: R$ ${cmd.itens[0].preco.toFixed(2).replace('.', ',')}`;
    case 'limpar_marcados': return 'Itens pegos removidos da lista';
    case 'desmarcar_tudo': return 'Todos os itens desmarcados';
    default: return 'Não entendi. Tente "adiciona leite e pão".';
  }
}
