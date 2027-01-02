// Categorias (corredores) do supermercado, ordem padrão e dicionário de produtos comuns.
// Módulo puro, testado em tests/categorias.test.js.
import { chave } from './texto.js';

/** Ordem típica de um supermercado brasileiro: usada até o Zupi aprender a ordem do seu mercado. */
export const CATEGORIAS = [
  { id: 'hortifruti', nome: 'Hortifrúti', emoji: '🥬' },
  { id: 'padaria', nome: 'Padaria', emoji: '🥖' },
  { id: 'acougue', nome: 'Carnes', emoji: '🥩' },
  { id: 'frios', nome: 'Frios e laticínios', emoji: '🧀' },
  { id: 'mercearia', nome: 'Mercearia', emoji: '🍚' },
  { id: 'matinais', nome: 'Café da manhã', emoji: '☕' },
  { id: 'doces', nome: 'Doces e biscoitos', emoji: '🍫' },
  { id: 'bebidas', nome: 'Bebidas', emoji: '🥤' },
  { id: 'limpeza', nome: 'Limpeza', emoji: '🧽' },
  { id: 'higiene', nome: 'Higiene', emoji: '🧴' },
  { id: 'bebe', nome: 'Bebê', emoji: '🍼' },
  { id: 'pet', nome: 'Pet', emoji: '🐾' },
  { id: 'utilidades', nome: 'Utilidades', emoji: '🔌' },
  { id: 'congelados', nome: 'Congelados', emoji: '🧊' },
  { id: 'outros', nome: 'Outros', emoji: '🛒' },
];
export const CAT = Object.fromEntries(CATEGORIAS.map((c, i) => [c.id, { ...c, ordem: i }]));
export const nomeCategoria = (id) => CAT[id]?.nome || 'Outros';

// Palavras (no singular, sem acento) → categoria. Frases de 2+ palavras vencem palavras soltas.
const DIC = {
  hortifruti: 'alface|tomate|cebola|alho|batata|batata doce|cenoura|beterraba|abobrinha|abobora|berinjela|pepino|pimentao|chuchu|mandioca|aipim|macaxeira|inhame|repolho|couve|brocolis|couve flor|espinafre|rucula|agriao|cheiro verde|salsinha|cebolinha|coentro|hortela|manjericao|banana|maca|laranja|limao|mamao|melancia|melao|abacaxi|uva|morango|manga|pera|kiwi|abacate|goiaba|maracuja|tangerina|mexerica|ponkan|caqui|ameixa|pessego|coco|gengibre|milho verde|quiabo|jilo|vagem|cogumelo|champignon|fruta|verdura|legume|salada|ovo|rabanete|nabo|figo|roma|lichia|cereja|cara|alho poro|salsa|acelga|palmito fresco',
  padaria: 'pao|pao frances|pao de forma|pao de queijo|bisnaguinha|bolo|torrada|rosca|sonho|broa|croissant|baguete|pao integral|pao sirio|wrap|tortilha|salgado|esfiha|coxinha|panetone|pudim|pastel',
  acougue: 'carne|carne moida|patinho|alcatra|picanha|contrafile|maminha|fraldinha|acem|musculo|costela|cupim|frango|peito de frango|coxa|sobrecoxa|asa|file de frango|linguica|calabresa|bacon|porco|lombo|pernil|bisteca|peixe|tilapia|salmao|sardinha fresca|camarao|carne seca|charque|figado|hamburguer|almondega|coracao|bife|file|file mignon|costelinha|lagarto|coxao mole|coxao duro|merluza|bacalhau',
  frios: 'leite|queijo|mussarela|muçarela|presunto|mortadela|salame|peito de peru|iogurte|requeijao|manteiga|margarina|creme de leite|leite condensado|nata|ricota|cream cheese|queijo ralado|parmesao|coalhada|bebida lactea|danone|petit suisse|leite fermentado|yakult|salsicha|apresuntado|provolone|cottage|kefir|creme de ricota|creme azedo|creme vegetal|cheddar|gorgonzola|blanquet|chantilly',
  mercearia: 'arroz|feijao|macarrao|massa|espaguete|lasanha|farinha|farinha de trigo|farofa|fuba|polvilho|acucar|sal|oleo|azeite|vinagre|molho|molho de tomate|extrato de tomate|ketchup|maionese|mostarda|tempero|caldo|pimenta|oregano|cominho|colorau|louro|atum|sardinha|milho|ervilha|seleta|azeitona|palmito|lentilha|grao de bico|amendoim|castanha|aveia|granola|chia|linhaca|quinoa|fermento|gelatina|pipoca|miojo|lamen|sopa|creme de cebola|creme de milho|maizena|amido|tapioca|goma|leite de coco|shoyu|catchup|cuscuz|canjica|ervilha seca|batata palha|barbecue|canela|acafrao|gergelim|soja|bicarbonato|noz|amendoa|uva passa',
  matinais: 'cafe|cafe soluvel|capsula|achocolatado|nescau|toddy|cha|cereal|sucrilho|mel|geleia|leite em po|cappuccino|adocante|filtro de papel',
  doces: 'biscoito|bolacha|chocolate|bombom|bala|chiclete|doce|doce de leite|goiabada|pacoca|wafer|cookie|sorvete de massa|brigadeiro|salgadinho|chips|batata frita|rosquinha|barra de cereal|cobertura|confeito|granulado|creme de avela|pirulito|marshmallow|jujuba',
  bebidas: 'agua|agua com gas|agua mineral|refrigerante|coca|coca cola|guarana|suco|suco de caixa|refresco|cerveja|vinho|vodka|cachaca|whisky|energetico|isotonico|gatorade|cha gelado|agua de coco|chopp|gin|espumante|tonica|groselha|xarope|pepsi|fanta|sprite|soda|red bull|heineken|skol|brahma',
  limpeza: 'sabao|sabao em po|sabao liquido|detergente|amaciante|agua sanitaria|cloro|desinfetante|alvejante|limpador|multiuso|veja|esponja|bucha|palha de aco|bombril|vassoura|rodo|pano|pano de chao|flanela|saco de lixo|lixo|luva|limpa vidro|lustra movel|cera|tira manchas|vanish|inseticida|repelente|naftalina|odorizador|bom ar|pastilha sanitaria|pedra sanitaria|desentupidor|alcool|alcool gel|lava loucas|sabao de coco|sabao em barra|omo|balde',
  higiene: 'papel higienico|sabonete|shampoo|xampu|condicionador|creme dental|pasta de dente|escova de dente|fio dental|enxaguante|desodorante|absorvente|aparelho de barbear|lamina|gilete|espuma de barbear|hidratante|creme|protetor solar|algodao|cotonete|haste|lenco umedecido|lenco|curativo|band aid|esmalte|acetona|papel toalha|guardanapo|antisseptico|gel de cabelo|pente|escova de cabelo|tintura|barbeador|soro',
  bebe: 'fralda|fralda descartavel|lenco umedecido bebe|pomada|mamadeira|chupeta|papinha|leite infantil|formula|nan|aptamil|mucilon|farinha lactea|talco',
  pet: 'racao|racao de gato|racao de cachorro|areia de gato|areia sanitaria|petisco|sache|osso|coleira|tapete higienico',
  utilidades: 'pilha|lampada|vela|fosforo|isqueiro|papel aluminio|filme plastico|papel manteiga|saco plastico|saco zip|copo descartavel|prato descartavel|talher descartavel|canudo|guardanapo de papel|carvao|fita|cola|caneta|extensao|carregador|pote|forma|assadeira|panela|palito|palito de dente|coador|filtro de cafe|barbante|copo|prato',
  congelados: 'sorvete|picole|pizza|pizza congelada|lasanha congelada|nugget|empanado|batata congelada|polpa|polpa de fruta|gelo|pao de queijo congelado|hamburguer congelado|legume congelado|acai|esfiha congelada',
};

// "Creme" sozinho é o de pele. De comida ("creme de ricota"), vale a comida; os destas palavras são sempre de higiene.
const CREME_HIGIENE = /\b(pele|rosto|facial|corpo|corporal|maos?|pes?|cabelos?|capilar|cachos?|pentear|barbear|barba|depilatorio|dental|hidratante|hidratacao|tratamento|massagem|clareador|antissinais|antirrugas?|assaduras?|protetor|solar|ureia|karite|argan|queratina|babosa|nivea|dove|seda|skala|monange|pantene|elseve)\b/;
const PACOTE = { hortifruti: 'mercearia', acougue: 'mercearia' }; // creme de legume ou de carne é pacote ou lata

const PALAVRA = new Map();
for (const [cat, lista] of Object.entries(DIC)) for (const p of lista.split('|')) PALAVRA.set(chave(p), cat);

/**
 * Categoria de um produto pelo nome: primeiro o que o usuário já corrigiu ([doUsuario],
 * chave → categoria), depois a frase inteira, depois frases menores começando do início.
 */
export function categorizar(nome, doUsuario = {}) {
  const k = chave(nome);
  if (!k) return 'outros';
  if (doUsuario[k]) return doUsuario[k];
  if (PALAVRA.has(k)) return PALAVRA.get(k);
  const ws = k.split(' ');
  const creme = ws.includes('creme');
  if (creme && CREME_HIGIENE.test(k)) return 'higiene';
  // Ex.: "leite condensado moça" → "leite condensado"; "sabão em pó omo" → "sabao em po".
  for (let n = ws.length - 1; n >= 1; n--) {
    for (let i = 0; i + n <= ws.length; i++) {
      const frase = ws.slice(i, i + n).join(' ');
      if (frase === 'creme' || !PALAVRA.has(frase)) continue;
      const cat = PALAVRA.get(frase);
      return n === 1 && ws[0] === 'creme' ? PACOTE[cat] || cat : cat;
    }
  }
  return creme ? 'higiene' : 'outros';
}

/** É um produto do dicionário? [k]: chave (ver texto.js). */
export const ehProduto = (k) => PALAVRA.has(k);

/** Quantos produtos o dicionário conhece (para a tela "sobre"). */
export const tamanhoDicionario = () => PALAVRA.size;

/** Os produtos do dicionário, como estão escritos nele (sem acento). */
export const produtosDoDicionario = () => Object.values(DIC).flatMap(l => l.split('|'));
