# `/wallet` · owner

🪙 Watches wallets like the watch list of an explorer: Bitcoin, Ethereum, Base, Arbitrum, Optimism, Polygon and
Solana. Each wallet is read every `wallets.intervalMin` minutes and each movement is kept in the database for
`wallets.retentionDays`: received or sent, from where or to where, how much, of what coin or token, in US$, the fee,
pending or confirmed. A new movement notifies in your private chat (or where the web says), from the least in US$
of the wallet up; the first read only records the past. The web has the same, with filters, in
[Crypto → Wallets](../web.md#crypto).

| Option | Description |
|---|---|
| *(none)* | The same as `-list` |
| `-list`, `-l` | The wallets: the balance (and in US$), what came in and went out in 30 days, the last movement and the alert |
| `-add`, `-a` | Adds a wallet: the chain (`btc`, `eth`, `base`, `arbitrum`, `optimism`, `polygon`, `sol`; without it, guessed by the address: `0x` is `eth`), the address and a name (optional) |
| `-history`, `-hi` | The movements of a wallet in the last days (default 7), with the totals |
| `-alert`, `-al` | Turns the notice of new movements of a wallet (or `all`) `on` or `off` |
| `-min` | Only notifies movements of at least this many US$ (`0`: all); one without a price always notifies |
| `-name`, `-n` | Renames a wallet |
| `-check`, `-c` | Reads every wallet (or one) now |
| `-rm` | Removes a wallet (or `all`), with its movements |

```text
/wallet -add btc bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh Cold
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
🟠 *Cold* received *0.01 BTC* ($1,000.00) from bc1qar…5mdq (⏳ pending)
🔗 https://mempool.space/tx/…
```

Where it reads, with no key: [mempool.space](https://mempool.space) (Bitcoin), [Blockscout](https://www.blockscout.com)
(the EVM chains: the coin and the ERC-20 tokens) and the public Solana RPC (SOL and the SPL tokens). The prices in
US$ come from Binance (the stablecoins are 1). A call of a contract without a value (a swap, an approve) shows up by
its token transfers.

| Setting | Default | What |
|---|---|---|
| `wallets.enabled` | `on` | Off, no wallet is read |
| `wallets.intervalMin` | `5` | Minutes between the reads of each wallet |
| `wallets.retentionDays` | `365` | Days the movements are kept |
| `wallets.max` | `20` | At most this many wallets |
