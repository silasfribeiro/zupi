# Zupi · Design

Usual e muito fácil de usar, mas moderno, sofisticado e minimalista. Quem abre o app pela
primeira vez, com uma mão ocupada no carrinho, entende tudo sem ler instrução.

## Princípios

1. **Padrões que a pessoa já conhece.** Barra de navegação embaixo, cabeçalho com voltar à
   esquerda e menu de três pontos à direita, folhas que sobem de baixo, caixa de seleção para
   marcar item. Nada de gesto escondido como única forma de fazer algo.
2. **Poucos elementos por tela.** Cada tela tem uma ação principal. O resto fica no menu ⋮ ou
   na folha de edição do item.
3. **Tipografia forte e espaço.** O texto organiza a tela: título grande, números em destaque,
   rótulos pequenos e discretos. Use espaço em branco no lugar de bordas e caixas.
4. **Uma cor de destaque só.** Violeta Zupi `#672BFA`: botão principal, item marcado, microfone,
   aba ativa, links. O degradê violeta → ciano é exclusivo do logo.
5. **Alvos grandes no mercado, sem gastar tela.** Linha de item com 56 px, inteira tocável para
   marcar. Nada tocável com menos de 44 px. Ações perigosas nunca ficam ao lado do toque principal.
6. **No mercado, os itens vêm primeiro.** Acima da lista cabem só duas linhas (lista e mercado; total e
   próximo passo). Detalhe que não muda o que a pessoa faz agora fica a um toque.
7. **O que se usa toda hora fica perto do polegar:** falar, digitar, sugestões e Finalizar, embaixo.
8. **Nada de enfeite.** Sem sombras coloridas, brilhos, fundos com degradê ou animações que não
   expliquem algo. Ícones de traço fino, sempre com texto quando a ação não for óbvia.

## Cores

| Papel | Cor |
| --- | --- |
| Fundo | Midnight `#090914` |
| Superfície (folhas, campos) | `#12121F` |
| Linha divisória | branco a 7% |
| Texto | Pure White `#FFFFFF` |
| Texto secundário | `#9A9CB5` |
| Texto apagado (riscado, quantidade 1) | `#7F819B` (contraste mínimo de 4,5) |
| Violeta em texto e ícone | `#A98BFF` (o `#672BFA` não tem contraste no fundo) |
| Destaque (única) | Electric Violet `#672BFA` (pressionado: `#7C47FB`) |
| Estados | verde `#3DDC97` só para "economizou/ok"; vermelho `#FF5C7A` só para "cobrado a mais/erro"; âmbar `#FFB547` só para "atenção" |

Royal Blue `#315BFA` e Cyan `#35C8F2` aparecem só no logo e no gráfico de preços.

## Tipografia

- Títulos e números: **Sora** 600/700. Título de tela: 28 px. Totais: 22 px.
- Texto: **Plus Jakarta Sans** 400/500/600. Corpo: 16 px. Rótulos: 13 px, cor secundária.
- Rótulos de seção: 13 px, 600, cor secundária, sem maiúsculas.

## Medidas

- Margem lateral 20 px. Espaço entre blocos 24 px.
- Raio: 14 px em botões e campos, 22 px no topo das folhas. Itens da lista não têm caixa, só divisória.
- Alvos de toque: mínimo 44 px, 48 px no que se usa durante a compra; item da lista 56 px; microfone 64 × 56 px.
- Só ganha caixa o que é para tocar: a lista no Início, as folhas, os botões. Seções se separam por espaço.

## Componentes

- **Cabeçalho da lista:** nome da lista e, embaixo, o mercado (tocar troca). Fica à vista ao rolar.
- **Faixa da compra:** montando a lista, "10 itens · previsto" e Começar compra. Comprando, o total no
  carrinho, "3 de 13", Finalizar e uma linha fina de andamento. Tocar no total abre os detalhes.
- **Item da lista:** caixa de seleção redonda, nome em 17 px, previsto embaixo em 13 px, quantidade à direita
  (apagada quando é 1, em destaque quando é mais). Tocar na quantidade abre − e + na própria linha; em 1, o −
  vira a lixeira, com Desfazer. Marcado: texto riscado, preço à direita (tocar corrige) ou "Pôr preço", e o
  item vai para "No carrinho".
- **Comprados antes:** o que foi pego em outras compras fica no fim, com um +. Um toque põe na lista de novo.
  Durante a compra a seção começa fechada.
- **Item novo:** a lista rola até ele e o fundo acende em violeta por um instante, também com o teclado aberto.
- **Variação do preço:** no item pego e nos comprados antes, embaixo do nome: ▲ vermelho subiu, ▼ verde caiu, em %,
  contra a compra anterior, por unidade ou por kg. Sem compra anterior, nada aparece.
- **Valor estimado:** item por kg que só vai ser pesado no caixa. Leva ~ na frente, cor secundária e a palavra "estimado"
  embaixo; no item, "uns 1,4 kg a R$ 6,79/kg". Na faixa da compra aparece quanto do total é estimativa. Some quando a nota põe o peso.
- **Conferência da nota:** primeiro o que pede atenção, cada ponto com o botão que resolve ("É R$ 12,83", "É este",
  "Achar na nota"). O que foi ligado só pelo valor fica à vista, com o nome que está na nota e "Não é este".
- **Acima do campo:** sugestões ao montar a lista, produtos que completam o que está sendo digitado e, com
  tudo pego, o botão Finalizar compra.
- **Fichas:** opções curtas em pílula (igual à última, por kg, outro preço). Ligada fica violeta.
- **Botão principal:** violeta sólido, texto branco 600, um por tela, no próximo passo. **Secundário:** superfície com texto branco.
- **Barra de comando:** campo "Fale ou digite" com câmera dentro, microfone violeta ao lado. Com texto
  escrito, o microfone vira + (adicionar).
- **Folha:** sobe de baixo, título, conteúdo, botões no fim (Cancelar à esquerda, ação à direita), sempre à vista
  mesmo com o teclado aberto. No painel de preço, a soma fica junto dos botões e nunca sai da tela.
- **Aviso (toast):** uma linha, com "Desfazer" em violeta quando der para desfazer.

## Voz do texto

Português do Brasil, frases curtas, verbo no começo: "Começar compra", "Tirar da lista".
Nada de jargão técnico na tela (Drive é "Google Drive"; sincronizar é "Sincronizado").
