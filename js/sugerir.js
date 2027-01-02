// Completar o que a pessoa digita na lista: "fei" → Feijão, "arroz, 2 lei" → "arroz, 2 Leite".
// Módulo puro, testado em tests/sugerir.test.js.
import { normalizar, chave, capitalizar } from './texto.js';
import { produtosDoDicionario } from './categorias.js';

// O dicionário é escrito sem acento; aqui está como cada palavra aparece na tela.
const ACENTOS = Object.fromEntries(('abóbora açafrão açaí acém aço açúcar agrião água álcool algodão almôndega alumínio amêndoa antisséptico avelã bebê ' +
  'brócolis cachaça café camarão cápsula cará carvão chá chão contrafilé coração coxão energético extensão feijão fígado filé fósforo francês fubá ' +
  'gás grão guaraná hambúrguer higiênico hortelã isotônico jiló lâmina lâmpada láctea lenço limão linguiça linhaça líquido louças maçã macarrão ' +
  'mamão manjericão maracujá melão móvel muçarela músculo orégano óleo paçoca pão parmesão pêssego picolé pimentão plástico pó poró ' +
  'ração requeijão rúcula sabão sachê salmão sanitária sírio solúvel tilápia tônica').split(' ').map(p => [normalizar(p), p]));
const comAcento = (nome) => capitalizar(nome.split(' ').map(p => ACENTOS[p] || p).join(' '));

let dicionario;
const doDicionario = () => (dicionario ||= [...new Map(produtosDoDicionario().map(p => [chave(p), comAcento(p)]))]
  .map(([k, nome]) => ({ k, nome, n: normalizar(nome) })));

const NUMERO = '(?:\\d+(?:[.,]\\d+)?|mei[ao]|uma?|dois|duas|tr[eê]s|quatro|cinco|seis|dez)';
const MEDIDA = '(?:kg|g|gramas?|quilos?|l|litros?|ml|pct|pacotes?|caixas?|latas?|garrafas?|bandejas?|d[uú]zias?)';
const QUANTIDADE = new RegExp(`^${NUMERO}\\s+(?:${MEDIDA}\\s+)?(?:de\\s+)?`, 'i');

/**
 * Produtos que completam o último item de [texto]: [{ nome, frase }], onde frase é o texto inteiro
 * já completo. Primeiro os que a pessoa costuma comprar ([conhecidos]), depois os do dicionário.
 * O que já está na lista ([naLista]) não aparece.
 */
export function completar(texto, { conhecidos = [], naLista = [], limite = 6 } = {}) {
  const [, antes = '', resto] = String(texto ?? '').match(/^([\s\S]*(?:,|\se)\s+|[\s\S]*,)?([\s\S]*)$/i);
  const qtd = resto.trimStart().match(QUANTIDADE)?.[0] || '';
  const termo = normalizar(resto.trimStart().slice(qtd.length));
  if (termo.length < 2) return [];
  const fora = new Set(naLista.map(chave)), vistos = new Set();
  const achar = (lista) => lista
    .filter(p => p.k && !fora.has(p.k) && (p.n.startsWith(termo) || p.n.includes(' ' + termo)))
    .sort((a, b) => b.n.startsWith(termo) - a.n.startsWith(termo) || a.n.length - b.n.length || a.n.localeCompare(b.n, 'pt-BR'));
  const meus = [...conhecidos].map(nome => ({ k: chave(nome), nome, n: normalizar(nome) }));
  return [...achar(meus), ...achar(doDicionario())]
    .filter(p => !vistos.has(p.k) && vistos.add(p.k))
    .slice(0, limite)
    .map(p => ({ nome: p.nome, frase: `${antes}${antes && !/\s$/.test(antes) ? ' ' : ''}${qtd}${p.nome}` }));
}
