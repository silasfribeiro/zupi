// Quanto pesa, em média, uma unidade do que o mercado vende por quilo e a pessoa pega contando ("10 bananas").
// Serve só para estimar o valor antes do caixa. Módulo puro, testado em tests/media.test.js.
import { chave } from './texto.js';

// Gramas por unidade, com casca. Fontes: IBGE (conversão de frutos da PAM), CEAGESP (A medida das frutas / das
// hortaliças), Embrapa (banana), UFG (medidas caseiras), FDA e FSANZ (pesos de hortaliças), Redalyc (berinjela 'Ciça').
const GRAMAS = {
  'banana': 140, 'banana prata': 105, 'banana nanica': 150, 'banana caturra': 150, // Embrapa: prata-anã 93 e 116, nanica 132, grande naine 149; FSANZ: cavendish 151 e 171
  'maca': 150, 'laranja': 160, 'limao': 100, 'pera': 170, 'caqui': 180, 'goiaba': 160, 'pessego': 130, 'maracuja': 150, // IBGE
  'tangerina': 150, 'mexerica': 150, 'bergamota': 150, 'ponkan': 150, // IBGE
  'mamao': 800, 'mamao papaia': 450, 'mamao papaya': 450, 'mamao havai': 450, 'papaia': 450, 'mamao formosa': 1400, // IBGE; CEAGESP: 401 a 500 g e 1,36 a 2,4 kg
  'manga': 450, 'abacate': 500, 'kiwi': 120, 'carambola': 125, 'melao': 1500, 'abacaxi': 1350, // CEAGESP, faixas médias
  'tomate': 120, 'batata': 160, 'batata doce': 250, 'cebola': 130, 'cenoura': 120, 'beterraba': 170, 'pepino': 250, 'pimentao': 150,
  'berinjela': 270, 'abobrinha': 200, 'chuchu': 300, 'mandioquinha': 120, 'batata baroa': 120, 'inhame': 100, 'cara': 450,
  'pao frances': 50, 'pao de sal': 50, 'paozinho': 50,
};
// O que pode vir depois do nome sem mudar o produto. Outra palavra ("batata palha", "tomate cereja") não tem média.
const TIPO = new Set(('da de do agua prata nanica caturra fuji gala argentina verde vermelha vermelho amarela amarelo roxa roxo branca branco madura maduro ' +
  'lima bahia pera natal williams portuguesa tahiti taiti siciliano tommy palmer rosa espada murcott rio cravo carmem debora italiano italiana salada ' +
  'inglesa asterix lavada escovada japones caipira comum brasileira perola havai grande media medio pequena pequeno organica organico fresco fresca').split(' '));
// Pesam muito diferente da média do nome: melhor não estimar.
const FORA = /^banana (?:da terra|ouro|maca)\b|^laranja kinkan\b/;

/** Gramas de uma unidade, ou null quando não há média confiável (uva, melancia, verduras, frios e carnes). */
export function pesoMedio(nome) {
  const ws = chave(nome).split(' ');
  if (FORA.test(ws.join(' '))) return null;
  for (let n = Math.min(3, ws.length); n >= 1; n--) {
    const g = GRAMAS[ws.slice(0, n).join(' ')];
    if (g) return ws.slice(n).every(w => TIPO.has(w)) ? g : null;
  }
  return null;
}
