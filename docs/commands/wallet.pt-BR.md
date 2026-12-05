# `/wallet` · owner

🪙 Acompanha carteiras como a lista de acompanhamento de um explorer: Bitcoin, Ethereum, Base, Arbitrum, Optimism,
Polygon e Solana. Cada carteira é lida a cada `wallets.intervalMin` minutos e cada movimento fica no banco por
`wallets.retentionDays`: recebido ou enviado, de onde ou para onde, quanto, de qual moeda ou token, em US$, a taxa,
pendente ou confirmado. Um movimento novo avisa no seu privado (ou onde a web disser), a partir do mínimo em US$ da
carteira; a primeira leitura só registra o passado. A web tem o mesmo, com filtros, em
[Cripto → Carteiras](../web.md#cripto).

| Opção | Descrição |
|---|---|
| *(nenhuma)* | O mesmo que `-list` |
| `-list`, `-l` | As carteiras: o saldo (e em US$), o que entrou e saiu em 30 dias, o último movimento e o alerta |
| `-add`, `-a` | Adiciona uma carteira: a rede (`btc`, `eth`, `base`, `arbitrum`, `optimism`, `polygon`, `sol`; sem ela, deduzida pelo endereço: `0x` é `eth`), o endereço e um nome (opcional) |
| `-history`, `-hi` | Os movimentos de uma carteira nos últimos dias (padrão 7), com os totais |
| `-alert`, `-al` | Liga (`on`) ou desliga (`off`) o aviso de movimentos novos de uma carteira (ou `all`) |
| `-min` | Só avisa movimentos de pelo menos tantos US$ (`0`: todos); um sem preço sempre avisa |
| `-name`, `-n` | Renomeia uma carteira |
| `-check`, `-c` | Lê agora todas as carteiras (ou uma) |
| `-rm` | Remove uma carteira (ou `all`), com os movimentos dela |

```text
/wallet -add btc bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh Fria
/wallet -add 0x12b2C3d4E5f60718293A4b5C6d7E8f9012345678
/wallet -add sol 7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU Phantom
/wallet
/wallet -history 1 30
/wallet -min 1 100
/wallet -alert all off
/wallet -check
/wallet -rm 2
```

```text
🟠 *Fria* recebeu *0.01 BTC* ($1,000.00) de bc1qar…5mdq (⏳ pendente)
🔗 https://mempool.space/tx/…
```

De onde lê, sem chave: [mempool.space](https://mempool.space) (Bitcoin), [Blockscout](https://www.blockscout.com)
(as redes EVM: a moeda e os tokens ERC-20) e o RPC público da Solana (SOL e os tokens SPL). Os preços em US$ vêm da
Binance (as stablecoins valem 1). A chamada de um contrato sem valor (um swap, um approve) aparece pelas
transferências de token dela.

| Setting | Padrão | O quê |
|---|---|---|
| `wallets.enabled` | `on` | Desligado, nenhuma carteira é lida |
| `wallets.intervalMin` | `5` | Minutos entre as leituras de cada carteira |
| `wallets.retentionDays` | `365` | Dias em que os movimentos ficam guardados |
| `wallets.max` | `20` | No máximo esta quantidade de carteiras |
