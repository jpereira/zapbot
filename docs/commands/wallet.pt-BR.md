# `/wallet` · owner

🪙 Acompanha carteiras como a lista de acompanhamento de um explorer: Bitcoin, Ethereum, Base, Arbitrum, Optimism,
Polygon e Solana. Cada carteira é lida a cada `wallets.intervalMin` minutos e cada movimento fica no banco por
`wallets.retentionDays`: recebido ou enviado, de onde ou para onde, quanto, de qual moeda ou token, em US$, a taxa,
pendente ou confirmado. Um movimento novo avisa no seu privado (ou onde a web disser), a partir do mínimo em US$ da
carteira; a primeira leitura só registra o passado. A web tem o mesmo, com filtros, em
[Finanças → Carteiras](../web.md#finanças).

| Opção | Descrição |
|---|---|
| *(nenhuma)* | O mesmo que `-list` |
| `-list`, `-l` | As carteiras: o saldo (e em US$), o que entrou e saiu em 30 dias, o último movimento e o alerta |
| `-add`, `-a` | Adiciona uma carteira: a rede (`btc`, `eth`, `base`, `arbitrum`, `optimism`, `polygon`, `sol`, ou `evm` para todas essas EVM; sem ela, deduzida pelo endereço: um `0x` vai para toda rede EVM em que ele é usado), o endereço e um nome (opcional) |
| `-history`, `-hi` | Os movimentos de uma carteira nos últimos dias (padrão 7), com os totais |
| `-defi` | O `/defi` lê toda carteira EVM e Solana; `off` tira uma (ou `all`), `on` coloca de volta |
| `-alert`, `-al` | Liga (`on`) ou desliga (`off`) o aviso de movimentos novos de uma carteira (ou `all`) |
| `-min` | Só avisa movimentos de pelo menos tantos US$ (`0`: todos); com um mínimo, um token sem preço conhecido não avisa |
| `-name`, `-n` | Renomeia uma carteira |
| `-check`, `-c` | Lê agora todas as carteiras (ou uma); todas: também procura as redes EVM em que cada `0x` passou a ser usado |
| `-rm` | Remove uma carteira (ou `all`), com os movimentos dela |

```text
/wallet -add btc bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh Fria
/wallet -add 0x12b2C3d4E5f60718293A4b5C6d7E8f9012345678
/wallet -add sol 7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU Phantom
/wallet
/wallet Fria                         → só essa (o # continua o da lista inteira)
/wallet L1*                          → as que o nome começa com L1
/wallet /quente|phantom/             → por uma regex (sem diferenciar maiúsculas)
/wallet -history 1 30
/wallet -min 1 100
/wallet -alert all off
/wallet -check
/wallet -rm 2
```

Toda opção que recebe uma carteira aceita o mesmo: o `#` (`1`, `#1`), o nome (inteiro primeiro, depois pelo
começo), um nome com `*` e `?`, uma `/regex/`, ou `all`.

```text
🟠 *Fria* recebeu *0.01 BTC* ($1,000.00) de bc1qar…5mdq (⏳ pendente)
🔗 https://mempool.space/tx/…
```

De onde lê, sem chave: [mempool.space](https://mempool.space) (Bitcoin), [Blockscout](https://www.blockscout.com)
(as redes EVM: a moeda e os tokens ERC-20) e o RPC da Solana de `defi.solana.rpc` (SOL e os tokens SPL; o público por
padrão, limitado por IP: um com chave, como o gratuito do Helius, é bem mais rápido). A chamada de um contrato
sem valor (um swap, um approve) aparece pelas transferências de token dela.

**A chave do Blockscout.** Os explorers de Base, Arbitrum e Polygon agora só respondem a um navegador (um desafio do
Cloudflare, HTTP 403). Com `wallets.blockscout.key` (grátis em [dev.blockscout.com](https://dev.blockscout.com), um
`proapi_…`, 100 mil créditos por dia) toda rede EVM é lida pela API do Blockscout com ela. Sem ela, uma rede que recusa
fica só com o saldo, pelo RPC público da rede, e a carteira diz o motivo (⚠️); sem movimentos, tokens nem histórico ali.

Um endereço `0x` sem rede (ou com `evm`) é acompanhado em **toda rede EVM em que ele é usado** (Ethereum, Base,
Arbitrum, Optimism, Polygon), uma linha para cada, como o "todas as redes" de um app de carteira. Usado quer dizer um
saldo, um token ou uma transferência de token no Blockscout; quando o Blockscout não responde, o RPC público da rede
(um saldo ou uma transação enviada). Sem uso em nenhuma ainda: acompanhado na Ethereum. A cada 6 horas (e no
`-check` de todas as carteiras, ou no **Ler todas agora** da web) as outras redes são procuradas de novo, e uma em que
ele passou a ser usado entra com o mesmo nome e alerta (a primeira leitura só registra). Uma rede removida com `-rm`
não volta pela busca; `-add evm <endereço>` traz de volta.

O valor em US$ de um movimento é o preço **da hora dele**, não do dia em que foi lido: a moeda, o fechamento da hora
(últimos 30 dias) ou do dia na Binance; um token, o preço da DefiLlama naquela hora **pelo contrato**. Qualquer um cria
um token chamado "USDC", então só um token conhecido tem valor: um ERC-20 que o explorer lista (Solana: um que a
DefiLlama precifica); um ERC-20 que o explorer não precifica fica sem valor (o aviso diz isso), e um que ele marca
como golpe nem é registrado. O símbolo que vem da rede fica só com letras, números e `. _ - $`.

Cada leitura também guarda os **tokens** da carteira (ERC-20, SPL) com o preço, para a web (Finanças > Carteiras: a aba
Tokens e o resumo; Finanças > Relatório). Um token marcado como spam na web não avisa.

A cada 6 horas o bot lê também as **aprovações** da carteira (quem pode gastar os tokens dela: um `approve` ERC-20,
um delegado na Solana), mostradas na aba Aprovações da web. Com o alerta ligado, uma **aprovação ilimitada nova**
avisa, com o contrato e o link do [revoke.cash](https://revoke.cash) para revogar (a primeira leitura só registra):

```
⚠️ *Aprovação ilimitada nova* na carteira *Quente* (Ethereum)

LI.FI Diamond (0x1231…5eae) pode gastar todo o seu *USDC*.
Se não foi você, revogue: https://revoke.cash/address/0x…?chainIds=1
```

| Setting | Padrão | O quê |
|---|---|---|
| `wallets.enabled` | `on` | Desligado, nenhuma carteira é lida |
| `wallets.intervalMin` | `5` | Minutos entre as leituras de cada carteira |
| `wallets.retentionDays` | `365` | Dias em que os movimentos ficam guardados |
| `wallets.max` | `20` | No máximo esta quantidade de carteiras (um endereço em várias redes conta uma) |
