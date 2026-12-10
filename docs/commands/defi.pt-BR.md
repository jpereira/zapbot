# `/defi` · admin

Acompanha posições em DeFi, de cinco protocolos:

- [Orca](https://www.orca.so/) (Whirlpools, na Solana): você cadastra cada posição.
- [Project X](https://www.prjx.com/portfolio) (na HyperEVM, da Hyperliquid): você cadastra a
  carteira, e o bot lê as posições abertas dela ([Project X](#project-x)).
- [Liquidswap](https://liquidswap.com/) (a DEX da Pontem, na Aptos): você cadastra a carteira, e o
  bot lê as posições de liquidez dela ([Liquidswap](#liquidswap)).
- [Morpho](https://morpho.org/) (empréstimos, na Base e em outras redes): você cadastra a carteira,
  e o bot lê o colateral, a dívida e o risco dela ([Morpho](#morpho)).
- [Aave V3](https://aave.com/) (empréstimos, na Ethereum e na Base): você cadastra a carteira, e o
  bot lê o fornecido, o emprestado e o Health Factor nos contratos do Aave ([Aave V3](#aave-v3)).

A Orca cadastra a **posição** (`-address`); o Project X, a Liquidswap, o Morpho e o Aave, a
**carteira** (`-wallet`). Todos aceitam um nome opcional (`-name`). O `/defi` lê tudo na hora e
mostra o equivalente ao "Position Details" de cada posição; com `orca`, `prjx`, `liquidswap` (ou
`liqswp`), `morpho` ou `aave`, só as daquele protocolo. No seu privado, os endereços e as
carteiras aparecem inteiros; fora dele, abreviados (`0x12…5678`). Com o `-alert`, o bot avisa
quando uma posição sai da faixa, quando volta e, com o `-fees`, quando as taxas a coletar passam
de um valor ([Alerta de saída da faixa](#alerta-de-saída-da-faixa)).

Para todos os protocolos:

```text
/defi                          → o Position Details de todos
/defi -help                    → a ajuda de todos (/defi orca -help: só a da Orca)
/defi -m                    → o mesmo, com os números da carteira escondidos ($**,***.**)
/defi -l                       → a lista dos cadastros
/defi -rm 2                    → remove o nº 2
/defi -rm 1 3                  → remove o 1 e o 3 (ou -rm 1,3; -rm all remove todos)
/defi -fees                   → o resumo das taxas a coletar, com o total
/defi -fees -a           → o mesmo, com o alerta de cada cadastro
/defi -a <nº|all> [-to <destino>]... [-fees <valor>]
```

Para a Orca:

```text
/defi orca                     → só as posições da Orca
/defi orca -address <endereço> -pool <endereço> -nft <mint>
/defi orca -address <endereço> -a 2000   → cadastra e já liga o alerta (no seu privado)
/defi orca -address <endereço> -n "Posição TAL"   → com um nome
```

Para o Project X:

```text
/defi prjx                     → só as do Project X
/defi prjx -w <0x...>     → cadastra a carteira
/defi prjx -w <0x...> -n Carteira Hare   → com um nome (de novo, com outro: troca o nome)
/defi prjx -w <0x...> -a    → cadastra e já liga o alerta (no seu privado)
```

Para a Liquidswap (`liquidswap` ou `liqswp`):

```text
/defi liquidswap               → só as da Liquidswap (o mesmo que /defi liqswp)
/defi liquidswap -w <0x...>   → cadastra a carteira da Aptos
/defi liqswp -w <0x...> -n Carteira Aptos   → com um nome
```

Para o Morpho:

```text
/defi morpho                   → as carteiras cadastradas (e as do /wallet com posição)
/defi morpho -w <0x...>   → cadastra a carteira
/defi morpho -w <0x...> -n Carteira Empre   → com um nome
```

Para o Aave:

```text
/defi aave                     → as carteiras cadastradas (e as do /wallet com posição)
/defi aave -f               → os detalhes (risco, APY, colateral, eMode, isolation mode)
/defi aave -w <0x...> -n CarteiraX   → cadastra a carteira (e já mostra a posição)
```

| Opção | Valor | Descrição |
|---|---|---|
| *(protocolo)* | `orca`, `prjx`, `liquidswap` (ou `liqswp`), `morpho` ou `aave` | Sozinho, mostra o Position Details só dele; com `-address` (`orca`) ou `-wallet` (`prjx`, `liquidswap`, `morpho` e `aave`), cadastra; com `-help`, mostra a ajuda só dele. Sem protocolo, o `/defi` mostra todos os cadastrados |
| `-list`, `-l` | | Lista os cadastros, com 🔔 nos que têm alerta (e o limite das taxas: `🔔 ≥ $2,000.00`). No seu privado, com os endereços inteiros; fora dele, abreviados (`ime1…VPcg`) |
| `-rm` | `<nº...\|all>` | Remove o cadastro nº N, vários (`-rm 1 3` ou `-rm 1,3`) ou todos; se algum nº não existe, nenhum sai. Junto com `-alert`: só desliga o alerta da nº N (ou de todas) |
| `-alert`, `-a` | `[nº\|all\|valor]` | Sem nº: lista os alertas. Com nº (ou `all`): avisa quando a posição sair da faixa e quando voltar. Só da Orca e do Project X (a Liquidswap, o Morpho e o Aave não têm faixa). No cadastro (com `-address` ou `-wallet`), liga o alerta da posição nova, no seu privado (ou no `-to`); o valor é o limite das taxas, como o `-fees` (`-alert 2000`). Veja [Alerta de saída da faixa](#alerta-de-saída-da-faixa) |
| `-fees` | `[valor\|off]` | Sozinho: o resumo das taxas a coletar (veja [Resumo das taxas](#resumo-das-taxas)). Junto com `-alert <nº\|all>`: avisa também quando as taxas a coletar passarem do valor, em dólar (ex.: `-fees 50`). Avisa uma vez e de novo depois de você coletar; `off` tira |
| `-to` | `<destino>` | Junto com `-alert`: para onde vai o aviso. Um contato (`/Jorge Pereira/`), uma menção (`@Fulano Da Silva`), um grupo (`/Grupo L200/`), um número (`+5521999999999`) ou e-mail (`email` é o `QRCODE_EMAIL_SMTP_TO`) ([Destinos](index.md#destinos-contato-grupo-número-ou-e-mail)). Repita para vários: o aviso sai em todos. Sem ele, o seu privado |
| `-address`, `-ad` | `<endereço>` | Com `orca`: cadastra a posição da Orca pelo endereço dela |
| `-pool` | `<endereço>` | Com `orca -address`: a pool. Opcional; se vier, o bot confere se bate |
| `-nft` | `<mint>` | Com `orca -address`: o NFT da posição. Opcional; se vier, o bot confere se bate |
| `-wallet`, `-w` | `<0x...>` | Com `prjx`, `morpho` ou `aave`: cadastra a carteira (`0x` e 40 caracteres hexadecimais); com `liquidswap`, a carteira da Aptos (`0x` e até 64). O bot lê todas as posições abertas dela |
| `-mask`, `-m` | | Esconde os números da carteira com `*`, mantendo o formato (`$**,***.**`): saldos, quantidades, valores e o rendimento. As taxas a coletar ficam visíveis. Os endereços da posição (-address) e da carteira (-wallet) também ficam ocultos, inclusive no privado. Preço, faixa, pool, Health Factor, LTV e APY continuam. Vale com qualquer protocolo (`/defi -m`, `/defi aave -mask`) |
| `-name`, `-n` | `<nome>` | Com `-address` ou `-wallet`: um nome para a posição ou a carteira (opcional, até 40 caracteres), mostrado junto do endereço (`Orca · Posição TAL (ime1…VPcg)`, `Project X · Carteira Hare (0x12…5678)`). Com espaços, com ou sem aspas. Numa já cadastrada, troca o nome |
| `-full`, `-f` | | Com `aave`: os detalhes da posição: LTV, liquidation threshold, available borrows, o APY de cada ativo, o que é colateral, eMode e isolation mode. Veja [Aave V3](#aave-v3) |
| `-hf` | `<#> <valor\|off>` | Com um cadastro do `aave` ou do `morpho`: avisa quando o health factor (o menor das posições com dívida) ficar abaixo do valor, e de novo quando voltar acima dele (com 0,05 de folga). Entre 1 (liquidação) e 10; `off` tira |

```text
/defi orca -address ime16qBVbQBfByHQPME5gdCMhX9e2NqpL8UB5sJVPcg -pool J7HzHnKDshpc5Dvc1zW6SvA8Ltkkwn1tpwtBUrnCbHCh -nft 9UkHH3evduHjCojFxGGabCvRyRLsimbUY8iiNSaCoQqv
/defi prjx -w 0x12b2C3d4E5f60718293A4b5C6d7E8f9012345678
/defi liquidswap -w 0x8f3c4d2a1b9e7f6a5c4b3a29180f7e6d5c4b3a2918f7e6d5c4b3a2918f7e6d5c
/defi morpho -w 0x74459EA7df673CFd90afbe39F635AcE08Ccb97C4
/defi -a 1        → avisa no seu privado quando a nº 1 sair da faixa (e voltar)
/defi -a 1 -fees 50   → e quando as taxas a coletar da nº 1 passarem de $50
```

A lista mostra o 🔔 de quem tem alerta e, com o `-fees` (ou o `-alert <valor>` no cadastro), o
limite das taxas:

```text
/defi -l
🌊 Posições DeFi (2)

1. Orca · ime1…VPcg · pool J7Hz…bHCh (desde 02/10/2026) 🔔 ≥ $2,000.00
2. Project X · carteira 0x12…5678 (desde 02/10/2026) 🔔

💡 /defi mostra os detalhes; /defi -rm <nº> remove; 🔔 = com alerta (/defi -alert), ≥ $ é o limite das taxas.
```

No seu privado, os endereços saem inteiros.

Para receber o Position Details todo dia, num chat ou junto com outros comandos, use o
[`/cron`](cron.md#comandos-no-texto) (aceita os cinco protocolos, `-l`, `-fees`, `-mask` e
`aave -full`; as opções de cadastro e de alerta são recusadas):

```text
/cron 06:00 -r d -to /Grupo da Faculdade/ ⏰ Status da DeFi! {/defi} Preço do BTC! {/crypto BTC}
```

```text
/defi orca
🌊 Orca · SOL/cbBTC · taxa 0.16%
📍 7xKp…3mQa · ✅ dentro da faixa

💰 Saldo: $2,476.30
   • 12.4521 SOL ($1,470.55)
   • 0.012 cbBTC ($1,005.75)

📏 Faixa: 0.00140324 – 0.0014605 cbBTC por SOL
🎯 Preço atual: 0.00140381 cbBTC por SOL
   ▕●──────────▏ 1% da faixa
   (1 cbBTC = 712.349 SOL)

💸 Taxas a coletar: $18.42
   • 0.0812 SOL ($9.59)
   • 0.0001054 cbBTC ($8.83)
📊 Rende ~$6.71/dia (estimativa: 0.0648% da liquidez ativa × as taxas 24h dos LPs)

🏊 Pool: TVL $9.62M · volume 24h $7.44M · taxas 24h $11.9K
```

## Project X

O [Project X](https://www.prjx.com/portfolio) é uma DEX da HyperEVM (a rede EVM da Hyperliquid), um
fork do Uniswap V3: cada posição é um NFT do contrato de posições, na carteira de quem a abriu. Por
isso o cadastro é a **carteira**, e o `/defi prjx` mostra cada posição aberta dela, da mais nova
para a mais velha:

```text
/defi prjx -w 0x12b2C3d4E5f60718293A4b5C6d7E8f9012345678
✅ Carteira do Project X cadastrada: 0x12…5678
📍 2 posições abertas.
💡 Veja com /defi prjx

/defi prjx
🌊 Project X · UBTC/USD₮0 · taxa 0.05%
📍 #558492 · ✅ dentro da faixa

💰 Saldo: $10.09
   • 0.00005428 UBTC ($4.67)
   • 5.4195 USD₮0 ($5.42)

📏 Faixa: 83,686.6 – 88,241.4 USD₮0 por UBTC
🎯 Preço atual: 86,104.4 USD₮0 por UBTC
   ▕─────●─────▏ 53% da faixa

💸 Taxas a coletar: <$0.01
   • 0 UBTC ($0.00)
   • 0.004384 USD₮0 (<$0.01)
```

- Posições fechadas (sem liquidez) ficam de fora: o NFT continua na carteira, mas não há o que
  mostrar. O bot lê os 100 NFTs mais novos e mostra até 20 posições abertas.
- **Taxas a coletar**: o bot simula o `collect` do contrato, como se a carteira chamasse; é o valor
  exato que o botão "Collect" coletaria.
- **Dólar**: vem do lado estável do par (USD₮0, USDC, USDe, USDH...). Num par sem stablecoin,
  aparecem só as quantidades.
- Cadastrar uma carteira sem posição aberta vale (o bot avisa): o `/defi prjx` mostra as posições
  quando houver.

## Liquidswap

A [Liquidswap](https://liquidswap.com/) é a DEX da Pontem na Aptos. As pools são de AMM clássico:
`x·y = k` nas não correlacionadas e `x³y + xy³ = k` nas estáveis, nas versões v0 e v0.5. A posição
é a moeda de LP da pool, na carteira de quem colocou a liquidez. Por isso o cadastro é a
**carteira** da Aptos, e o `/defi liquidswap` (ou `/defi liqswp`) mostra cada pool em que ela tem
LP, da maior para a menor em dólar:

```text
/defi liquidswap -w 0x8f3c4d2a1b9e7f6a5c4b3a29180f7e6d5c4b3a2918f7e6d5c4b3a2918f7e6d5c
✅ Carteira da Liquidswap cadastrada: 0x8f…6d5c
📍 2 posições abertas.
💡 Veja com /defi liquidswap

/defi liqswp
🌊 Liquidswap · USDC/APT · taxa 0.3% · v0 não correlacionada
📍 0.5% da pool

💰 Saldo: $439.83
   • 219.9144 USDC ($219.91)
   • 294.4688 APT ($219.91)

🎯 Preço atual: 1.33902 APT por USDC
   (1 APT = 0.746817 USDC)

🏊 Pool: TVL $87.97K · 43,982.87 USDC + 58,893.75 APT
💸 As taxas dos swaps entram na pool: já estão no saldo.
```

- **Fatia da pool**: o seu LP dividido pelo total emitido. O saldo de cada token é essa fatia das
  reservas da pool.
- **Preço**: nas pools não correlacionadas, a razão entre as reservas; nas estáveis, o preço da
  curva `x³y + xy³` no ponto atual.
- **Dólar**: vem do lado estável do par (USDC, USDT...). Num par sem stablecoin, aparecem só as
  quantidades.
- **Sem faixa e sem taxas a coletar**: num AMM clássico, a liquidez cobre todos os preços e as
  taxas dos swaps entram nas reservas. Elas já estão no saldo, e por isso a Liquidswap não tem
  `-alert`.
- O endereço da carteira aceita a forma curta da Aptos (`0x1` é o `0x000…001`) e é guardado por
  inteiro. O bot mostra até 20 pools por carteira.
- Cadastrar uma carteira sem LP vale (o bot avisa): o `/defi liquidswap` mostra as posições quando
  houver.

## Morpho

O `/defi morpho` mostra as posições da carteira no [Morpho](https://morpho.org/): o colateral, a
dívida, o que foi fornecido (num mercado ou num vault) e o risco de cada mercado. Os dados vêm da
API oficial do Morpho (GraphQL em `https://api.morpho.org/graphql`, setting `defi.morpho.api`), numa
consulta só por todas as redes do setting `defi.morpho.chains` (padrão: `8453`, a Base; para incluir
a Ethereum, `/set defi.morpho.chains 8453 1`). A consulta é só de leitura: o bot não pede nem usa
chave privada.

Cadastre a carteira com `/defi morpho -wallet <0x...>` (o bot confere na API antes de guardar): ela
entra no `/defi`, no `-l` e no `-rm`, junto com as outras. O `-alert` não vale para o Morpho, que
não tem faixa. As carteiras do [`/wallet`](wallet.md) são a agenda do `/defi`: cada uma com posição aberta
vira um cadastro sozinha (🔗), então uma carteira salva lá não precisa de mais nada aqui. A resposta fica 30 segundos em memória: repetir o comando nesse intervalo não
consulta a API de novo.

Cada posição mostra também os **juros**: o que o fornecido rende e o que a dívida custa, com o APY, e o
líquido por ano e por mês. É o custo do empréstimo, não o saldo: o `-mask` (e o 🙈 da web) deixa à mostra.

```text
🦋 MORPHO · cbBTC/USDC · Base

💰 Posição líquida
$11,236.16

❤️ Health Rate
2.73

━━━━━━━━━━━━━━━━━━

📥 SUPPLIED / COLLATERAL

₿ cbBTC
Quantidade: 0.19324183 cbBTC
Valor: $16,407.88

━━━━━━━━━━━━━━━━━━

📤 BORROWED

💵 USDC
Quantidade: 5,171.79 USDC
Valor: $5,171.72

━━━━━━━━━━━━━━━━━━

📊 RISCO

LTV atual: 31.52%
LLTV: 86.00%
Preço cbBTC (oráculo): 84,909.56 USDC
Preço de liquidação: 31,120.13 USDC
Utilização do mercado: 90.04%

━━━━━━━━━━━━━━━━━━

👛 Carteira: 0x74…97C4
🌐 Rede: Base
🕐 Atualizado: 03:15:42
```

Com mais de uma posição (vários mercados, vaults ou redes), vêm primeiro o total líquido, o total
fornecido (colateral + fornecido) e o total emprestado, e depois cada posição, com o seu próprio
Health Rate: o de um mercado não vale para outro.

As contas seguem a [documentação do Morpho](https://docs.morpho.org/learn/concepts/liquidation/),
com os valores brutos do mercado (em BigInt, sem arredondar no caminho):

- **Valor do colateral** (em token de empréstimo) = colateral × preço do oráculo / 10³⁶.
- **Health Rate** = valor do colateral × LLTV / emprestado. Abaixo de 1, a posição pode ser
  liquidada; sem dívida, `∞`.
- **LTV atual** = emprestado / valor do colateral. A liquidação acontece quando ele passa do
  **LLTV** do mercado.
- **Preço de liquidação**: o preço do oráculo em que o Health Rate chega a 1 (emprestado × 10³⁶ /
  (colateral × LLTV)), em token de empréstimo por token de colateral, como o oráculo.

Os valores em dólar são os da API do Morpho. Um token sem preço lá fica sem o valor em dólar e fora
dos totais (a mensagem diz quais); nada é estimado.

## Aave V3

O `/defi aave` mostra a posição da carteira no [Aave V3](https://aave.com/): o que foi fornecido, o
que foi emprestado, o Health Factor e a posição líquida, em cada rede do setting `defi.aave.chains`
(padrão: `1 8453`, a Ethereum e a Base). Tudo é lido on-chain, nos contratos oficiais do Aave
([documentação](https://aave.com/docs/aave-v3/smart-contracts)), pelo RPC de cada rede:
`ETHEREUM_RPC_URL` e `BASE_RPC_URL` no `config/default.env` ou, vazios, os settings `defi.ethereum.rpc` e
`defi.base.rpc` (os padrões são públicos e limitam as consultas). Só leitura: o bot não pede nem usa
chave privada.

A carteira vem do cadastro (`/defi aave -wallet <0x...>`, que já mostra a posição) ou das carteiras
do [`/wallet`](wallet.md) (🔗, sozinha, quando uma tem posição). A resposta de cada rede fica 30
segundos em memória.

```text
🟣 AAVE V3 · Ethereum

💰 Posição líquida
$364,079.92

❤️ Health Factor
1.68
Preço WETH (oráculo): $2,693.80
Preço cbBTC (oráculo): $85,038.33
Preço de liquidação (WETH): $1,603.45
Preço de liquidação (cbBTC): $50,618.05
⚠️ Vários colaterais: cada preço de liquidação vale para todos caindo juntos (40.48%); as stablecoins e o ativo da dívida ficam.

━━━━━━━━━━━━━━━━━━

📥 SUPPLIED

Ξ WETH
233.728594 WETH
$629,619.06

₿ cbBTC
1.00006503 cbBTC
$85,043.86

━━━━━━━━━━━━━━━━━━

📤 BORROWED

💵 USDC
350,593.69 USDC
$350,583.00

━━━━━━━━━━━━━━━━━━

👛 Carteira: 0x12…abcd
🌐 Rede: Ethereum
🕐 Atualizado: 03:15:42
```

Com o `-full`, vêm também o risco (LTV atual e máximo, liquidation threshold, available borrows e o
colateral considerado), o APY e o `Collateral: Yes/No` de cada ativo, o modo da dívida (`Variable`
ou `Stable`), o eMode e o isolation mode. Com posições em mais de uma rede, vem primeiro o total
líquido e depois cada rede, com o seu Health Factor: o de uma rede não vale para a outra. Uma rede
que não responde aparece com o aviso, e as outras vêm normalmente.

De onde vem cada número:

- **Health Factor, colateral, dívida, available borrows, liquidation threshold e LTV máximo**: do
  `Pool.getUserAccountData`, o valor do próprio protocolo (o mesmo do app do Aave). Ele já considera
  o liquidation threshold de cada ativo, o eMode, o isolation mode e o que foi fornecido sem ser
  colateral. Sem dívida, o Health Factor é `∞`.
- **Cada ativo**: o saldo vem do `PoolDataProvider` (o aToken e as dívidas variável e estável), e o
  preço, do `AaveOracle` (o oráculo que o protocolo usa). O valor em dólar é a quantidade × o preço.
- **Posição líquida**: todo o fornecido (colateral ou não) − a dívida.
- **LTV atual**: a dívida / o colateral.
- **APY**: a taxa do `PoolDataProvider`, composta por segundo, como na documentação do Aave.
- **Preço do oráculo e preço de liquidação**: com dívida, também sem `-full` (como no Morpho): o
  preço de cada colateral no `AaveOracle` e o preço de liquidação dele, com o preço da dívida igual.
  A folga antes da liquidação é (HF − 1) × a dívida; só os colaterais que se movem a consomem (uma
  stablecoin, ou o mesmo ativo da dívida, fica), então a queda que liquida é (HF − 1) × dívida /
  Σ(valor × LT dos que se movem). Um colateral só: o preço atual / o Health Factor. Vários que se
  movem: o preço com todos caindo esse mesmo % (mostrado); um só caindo depende do que os outros
  fizerem. Se as stablecoins cobrem a dívida sozinhas, não há preço de liquidação. Com e-mode, o LT
  de cada ativo é ajustado ao da conta.

## Resumo das taxas

O `-fees` sozinho junta, numa mensagem só, as taxas a coletar de todas as posições de liquidez: a
faixa, o preço e as taxas de cada posição da Orca e do Project X, e o total em dólar no fim (com o
de cada protocolo). A Liquidswap entra, mas num AMM as taxas já estão no saldo: não há o que
coletar. O protocolo que não está cadastrado aparece como `➖ não cadastrado`. Com o protocolo, só
ele (`/defi prjx -fees`); o Morpho e o Aave não têm taxas a coletar.

Com `-alert` (sem valor), mostra também o alerta de cada cadastro: para onde avisa, o limite das
taxas e quanto falta para chegar nele. No Project X, o limite vale para a carteira toda (a soma das
posições), como na verificação do alerta.

```text
/defi -fees                   → o resumo de todos
/defi prjx -fees              → só do Project X
/defi -fees -a           → com o alerta de cada cadastro
/cron 8h -r d {/defi -fees}   → o resumo todo dia às 8h
```

```text
💸 Resumo das taxas a coletar · 07/10/2026 às 20:55

🌊 Orca · SOL/cbBTC · 📍 ime1…VPcg
📏 Faixa: 0.00140324 – 0.0014605 cbBTC por SOL
🎯 Preço atual: 0.00140382 cbBTC por SOL
   ▕●──────────▏ 1% da faixa
   (1 cbBTC = 712.344 SOL)
💸 Taxas a coletar: $1,426.35
   • 6.2494 SOL ($738.04)
   • 0.008212 cbBTC ($688.31)
🔕 Sem alerta (ligue com /defi -alert 1)

🌊 Project X · UBTC/USD₮0 · 📍 #7
📏 Faixa: 81,213.4 – 91,567.3 USD₮0 por UBTC
🎯 Preço atual: 86,000 USD₮0 por UBTC
   ▕─────●─────▏ 46% da faixa
   (1 USD₮0 = 0.0000116279 UBTC)
💸 Taxas a coletar: $98.50
   • 0.001 UBTC ($86.00)
   • 12.5 USD₮0 ($12.50)
🔔 Alerta: faixa e taxas ≥ $200.00 → seu privado
   faltam $101.50 (49% do limite)

🌊 Liquidswap · ➖ não cadastrado

━━━━━━━━━━━━━━━━━━
💰 Total a coletar: $1,524.85
   • Orca: $1,426.35
   • Project X: $98.50
```

Uma posição sem preço em dólar (num par sem stablecoin) ou que não deu para ler fica fora do total,
com um aviso no fim.

## Alerta de saída da faixa

Fora da faixa, a posição fica toda num token só e para de render taxas. Com o `-alert`, o bot lê a
posição (no Project X, as posições da carteira) a cada 10 minutos (setting
`defi.alert.intervalMin`, de 1 a 1440 minutos) e avisa:

- **🚨 quando ela sai da faixa**: uma vez por saída. Enquanto continua fora, não repete.
- **✅ quando ela volta para a faixa**: também uma vez.
- **💸 quando as taxas a coletar passam do valor do `-fees`** (em dólar, opcional): uma vez. Depois
  que você coleta e elas caem abaixo do valor, o aviso se arma de novo. Num par sem stablecoin (só
  no Project X), sem preço em dólar, não avisa.

```text
/defi -a 1                  → no seu privado
/defi -a all -to email           → todas, por e-mail (QRCODE_EMAIL_SMTP_TO)
/defi -a 2 -to voce@exemplo.com  → por e-mail, para esse endereço
/defi -a 1 -to /Jorge Pereira/   → no privado do contato
/defi -a 1 -to /Grupo L200/      → no grupo
/defi -a 1 -to +5521999999999    → no privado do número
/defi -a 1 -to @Fulano Da Silva  → num grupo, mencionando a pessoa
/defi -a 1 -to /Grupo L200/ -to email  → no grupo e por e-mail
/defi -a 1 -fees 50             → e quando as taxas a coletar passarem de $50
/defi -a 1 -fees off            → tira o aviso das taxas (o da faixa continua)
/defi orca -address <endereço> -a 2000   → no cadastro: liga já, com o limite de $2000
/defi -a                    → a lista dos alertas
/defi -a -rm 1              → desliga o da nº 1 (a posição continua cadastrada)
```

O `-to` aceita:

- `email` (o `QRCODE_EMAIL_SMTP_TO` do `config/default.env`) ou um ou mais e-mails (separados por vírgula,
  entre aspas). Sai pelo SMTP do bot, sem a formatação do WhatsApp; precisa do
  `QRCODE_EMAIL_SMTP_HOST` e do `QRCODE_EMAIL_SMTP_USER`.
- Um contato, um grupo ou um número, como nos outros comandos: nomes exatos têm prioridade; se o
  nome servir para mais de um, o bot lista e você responde com o nº
  ([Destinos](index.md#destinos-contato-grupo-número-ou-e-mail)).
- Vários `-to`, para avisar em todos (o mesmo repetido conta uma vez). Se o envio falhar num, os
  outros recebem assim mesmo.

Ligar de novo uma posição troca os destinos pelos do novo `-to` (sem `-to`, volta ao seu privado) e
mantém o `-fees`, se você não mandar outro. Ao ligar, o bot já lê a posição: se ela estiver fora da
faixa nesse momento, a resposta mostra, e o próximo aviso é o da volta. Se o RPC não responder, a
posição fica `❔ ainda não lida`, e a primeira leitura fora da faixa já avisa.

```text
/defi -a 1 -to email
🔔 Alerta do /defi ligado (1)

1. Orca · ime1…VPcg · ✅ na faixa

📣 Aviso: 📧 voce@exemplo.com, quando a posição sair da faixa e quando voltar (verificada a cada 10 minutos).
💡 Veja com /defi -alert; desligue com /defi -alert -rm <nº|all>.
```

O aviso traz o "Position Details" da posição. Numa carteira do Project X, ela está "na faixa" quando
todas as posições abertas estão, e o aviso traz só as que saíram:

```text
🚨 DeFi: Orca · ime1…VPcg saiu da faixa

🌊 Orca · SOL/cbBTC · taxa 0.16%
📍 ime1…VPcg · ⚠️ fora da faixa (preço abaixo: a posição não rende taxas)
...

💡 Desligue com /defi -alert -rm 1.
```

E os outros avisos, com o mesmo "Position Details":

```text
✅ DeFi: Orca · ime1…VPcg voltou para a faixa
💸 DeFi: Project X · carteira 0x12…5678 tem $98.50 em taxas a coletar (passou de $50.00)
```

Na lista do `/defi -l`, as posições com alerta aparecem com 🔔 (e o limite das taxas, se tiver:
`🔔 ≥ $2,000.00`). Cada leitura gasta consultas no RPC: com os públicos, prefira um intervalo maior
(ou um RPC próprio: [Solana](#rpc-da-solana), [HyperEVM](#rpc-da-hyperevm)).

## Onde achar os endereços

Na Orca, abra a posição (em **Portfolio** ou na página da pool, `www.orca.com/pools/<pool>`): o
endereço da pool está na URL, e o da posição e o do NFT aparecem nos detalhes da posição (ou no
explorador, como o [Solscan](https://solscan.io/)). Basta o `-address`: a pool vem da própria
posição, e o NFT, se informado, é conferido (a posição é derivada dele).

## O que é mostrado

- **Status**: dentro ou fora da faixa. Fora dela, a posição fica toda num token só e não rende
  taxas.
- **Saldo**: quanto de cada token a sua liquidez vale agora, e em dólar.
- **Faixa** e **preço atual**: em token B por token A (como na pool), com a posição do preço dentro
  da faixa e o preço invertido.
- **Taxas a coletar**: as taxas acumuladas e ainda não coletadas, com a mesma conta do programa da
  Orca (são as que o botão "Collect" coletaria).
- **Recompensas a coletar**: só aparecem quando a pool tem incentivos e há algo a coletar.
- **Rende ~/dia**: estimativa. É a fatia da sua liquidez na liquidez ativa da pool vezes as taxas
  das últimas 24 h que ficam com os provedores de liquidez (o protocolo leva uma parte). Só aparece
  dentro da faixa.
- **Pool**: TVL, volume e taxas das últimas 24 h.

Os valores em dólar usam os preços da API pública da Orca. O lucro ou o prejuízo da posição (PnL)
não aparece: depende dos depósitos e saques feitos, que não estão na conta da posição.

## RPC da Solana

As contas são lidas pelo RPC do setting `defi.solana.rpc` (padrão: o público,
`https://api.mainnet-beta.solana.com`). Ele limita as consultas: se o `/defi` responder que não
conseguiu ler a posição, tente de novo em instantes ou use um RPC próprio (Helius, QuickNode,
Alchemy... têm planos grátis):

```text
/set defi.solana.rpc https://mainnet.helius-rpc.com/?api-key=<sua-chave>
```

O valor é exibido mascarado no `/set`, já que a URL costuma levar a chave. As posições cadastradas
(e o alerta de cada uma) ficam na tabela `defi_positions` (até 20, somando posições da Orca e
carteiras do Project X, da Liquidswap, do Morpho e do Aave).

## RPC da HyperEVM

O Project X é lido pelo RPC do setting `defi.hyperevm.rpc` (padrão: o público da Hyperliquid,
`https://rpc.hyperliquid.xyz/evm`, chain 999). Ele também limita as consultas e recusa lotes
grandes: o bot manda as chamadas em lotes de 10. Se o `/defi prjx` não conseguir ler a carteira,
tente de novo em instantes ou use um RPC próprio:

```text
/set defi.hyperevm.rpc https://<seu-rpc-da-hyperevm>
```

## API da Aptos

A Liquidswap é lida em duas partes da API pública da Aptos Labs:

- o **indexador** (setting `defi.aptos.indexer`), que acha os LPs da carteira, tanto os guardados
  como coin quanto os já migrados para fungible asset;
- a **API REST do fullnode** (setting `defi.aptos.rpc`), que lê as reservas das pools, o total de
  LP emitido e o símbolo e as casas decimais dos tokens.

Sem chave, as duas valem pelo limite anônimo por IP, que basta para o uso do bot. Se o
`/defi liquidswap` responder que atingiu o limite de consultas, tente de novo em alguns minutos ou
crie uma chave grátis na [Geomi](https://geomi.dev/docs/start) e coloque no `config/default.env` (ou no
setting):

```text
APTOS_API_KEY=<sua-chave>
/set defi.aptos.apikey <sua-chave>
```
