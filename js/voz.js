// Comandos de voz (ou digitados) da lista de compras, em português.
// "adiciona 2 leites e sabão em pó", "risca o arroz", "tira o café", "o arroz custou 25,90".
// Módulo puro, testado em tests/voz.test.js.
import { normalizar, numerosPorExtenso, paraNumero, singular, capitalizar } from './texto.js';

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

/**
 * Lê um item: "2 leites" → { nome: 'Leite', qtd: 2 }, "meia duzia de ovos" → { nome: 'Ovo', qtd: 6 },
 * "1 kg de carne moida" → { nome: 'Carne moída', qtd: 1, unidade: 'kg' }.
 * [original] é o mesmo trecho com acentos, para o nome ficar bonito.
 */
export function lerItem(trecho, original = trecho) {
  let t = trecho.trim();
  for (let i = 0; i < 3; i++) t = t.replace(LIXO_INICIO, '').replace(LIXO_FIM, '');
  if (!t) return null;
  let qtd = null, unidade = null;
  let ws = t.split(' ');
  const tira = (n) => { ws = ws.slice(n); };
  if (ws[0] === 'meia' && ws[1] === 'duzia') { qtd = 6; tira(2); }
  else if (ws[0] === 'meio' && unidadeDe(ws[1] || '')) { qtd = 0.5; unidade = unidadeDe(ws[1]); tira(2); }
  else if (ws[0] === 'duzia' || (ws[0] === '1' && ws[1] === 'duzia')) { qtd = 12; tira(ws[0] === '1' ? 2 : 1); }
  else if (/^\d+(?:,\d+)?$/.test(ws[0])) {
    qtd = paraNumero(ws[0]); tira(1);
    const u = unidadeDe(ws[0] || '');
    if (u === 'dz') { qtd *= 12; tira(1); }
    else if (u) { unidade = u; tira(1); }
    if (ws[0] === 'e' && ws[1] === 'meio') { qtd += 0.5; tira(2); }
  }
  if (ws[0] === 'de' || ws[0] === 'do' || ws[0] === 'da') tira(1);
  if (!ws.length) return null;
  // Nome com acentos: pega as mesmas últimas palavras do trecho original.
  const orig = original.trim().split(/\s+/);
  let nome = ws.join(' ');
  if (orig.length >= ws.length) {
    const cand = orig.slice(orig.length - ws.length).join(' ');
    if (normalizar(cand) === nome) nome = cand;
  }
  nome = capitalizar(singular(nome.toLowerCase()));
  return { nome, qtd: qtd ?? 1, unidade };
}

/** Divide "leite, pão e 2 sabões" em trechos. */
function dividir(t) {
  return t.split(/\s*(?:(?<!\d),|,(?!\d)|;|\be\b|\bmais\b|\btambem\b)\s*/).map(s => s.trim()).filter(Boolean);
}

// Divide o original (com acentos) nos mesmos pontos.
function dividirOriginal(o) {
  return o.split(/\s*(?:(?<!\d),|,(?!\d)|;|\s[eE]\s|\smais\s|\stambém\s|\stambem\s)\s*/).map(s => s.trim()).filter(Boolean);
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
  if (!nome || /^\d/.test(nome)) return null;
  return { nome, preco: Math.round(valor * 100) / 100, porKg: !!m[4] && /kg|quilo|kilo/.test(m[4]) };
}

/**
 * Interpreta um comando. Devolve { acao, itens } com acao em:
 * adicionar | remover | marcar | desmarcar | preco | limpar_marcados | desmarcar_tudo | nada.
 * Sem verbo, a frase vira "adicionar" ("leite e pão").
 */
export function interpretar(frase) {
  const original = String(frase ?? '').trim();
  let t = numerosPorExtenso(normalizar(original.replace(/(?<!\d)[,;]|[,;](?!\d)/g, ' e ')))
    .replace(/\b(\d+) (kg|quilo|quilos|kilo|kilos|litro|litros|l) e meio\b/g, '$1,5 $2')
    .replace(/\b(\d+) e meio (kg|quilo|quilos|kilo|kilos|litro|litros|l)\b/g, '$1,5 $2');
  if (!t) return { acao: 'nada', itens: [] };

  if (/^(?:limpa|limpar|tira|tirar|apaga|apagar|remove|remover)\s+(?:os |as |todos os |tudo que )?(?:marcados|riscados|pegos|que ja peguei|ja pegos|itens marcados|itens riscados)$/.test(t)) {
    return { acao: 'limpar_marcados', itens: [] };
  }
  if (/^(?:desmarca|desmarcar|desmarque) (?:tudo|todos|todos os itens)$/.test(t)) return { acao: 'desmarcar_tudo', itens: [] };

  for (const [acao, re] of VERBOS) {
    const m = t.match(re);
    if (m) {
      const resto = t.slice(m[0].length).trim();
      const origResto = original.split(/\s+/).slice(m[0].split(' ').length).join(' ');
      if (acao === 'marcar') {
        const p = lerPreco(resto);
        if (p) return { acao: 'marcar', itens: [{ nome: p.nome, qtd: 1, unidade: null, preco: p.preco, porKg: p.porKg }] };
      }
      return { acao, itens: itensDe(resto, origResto) };
    }
  }
  const p = lerPreco(t);
  if (p) return { acao: 'preco', itens: [{ nome: p.nome, qtd: 1, unidade: null, preco: p.preco, porKg: p.porKg }] };
  return { acao: 'adicionar', itens: itensDe(t, original) };
}

function itensDe(t, original) {
  const partes = dividir(t);
  const orig = dividirOriginal(original);
  const usarOrig = orig.length === partes.length;
  return partes.map((p, i) => lerItem(p, usarOrig ? orig[i] : p)).filter(Boolean);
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
