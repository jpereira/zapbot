# `/wallet` · owner

🪙 Watches wallets like the watch list of an explorer: Bitcoin, Ethereum, Base, Arbitrum, Optimism, Polygon and
Solana. Each wallet is read every `wallets.intervalMin` minutes and each movement is kept in the database for
`wallets.retentionDays`: received or sent, from where or to where, how much, of what coin or token, in US$, the fee,
pending or confirmed. A new movement notifies in your private chat (or where the web says), from the least in US$
of the wallet up; the first read only records the past. The web has the same, with filters, in
[Finance → Wallets](../web.md#finance).

| Option | Description |
|---|---|
| *(none)* | The same as `-list` |
| `-list`, `-l` | The wallets: the balance (and in US$), what came in and went out in 30 days, the last movement and the alert |
| `-add`, `-a` | Adds a wallet: the chain (`btc`, `eth`, `base`, `arbitrum`, `optimism`, `polygon`, `sol`, or `evm` for all of these EVM ones; without it, guessed by the address: an `0x` goes on every EVM chain it is used on), the address and a name (optional) |
| `-history`, `-hi` | The movements of a wallet in the last days (default 7), with the totals |
| `-defi` | `/defi` reads every EVM and Solana wallet; `off` takes one (or `all`) out, `on` brings it back |
| `-alert`, `-al` | Turns the notice of new movements of a wallet (or `all`) `on` or `off` |
| `-min` | Only notifies movements of at least this many US$ (`0`: all); with a minimum, a token without a known price does not notify |
| `-name`, `-n` | Renames a wallet |
| `-check`, `-c` | Reads every wallet (or one) now; every one: also searches the EVM chains each `0x` started to be used on |
| `-rm` | Removes a wallet (or `all`), with its movements |

```text
/wallet -add btc bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh Cold
/wallet -add 0x12b2C3d4E5f60718293A4b5C6d7E8f9012345678
/wallet -add sol 7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU Phantom
/wallet
/wallet Cold                         → only that one (the # stays the one of the full list)
/wallet L1*                          → the ones whose name starts with L1
/wallet /hot|phantom/                → by a regex (case ignored)
/wallet -history 1 30
/wallet -min 1 100
/wallet -alert all off
/wallet -check
/wallet -rm 2
```

Every option that takes a wallet takes the same: its `#` (`1`, `#1`), its name (whole first, then by its
start), a name with `*` and `?`, a `/regex/`, or `all`.

```text
🟠 *Cold* received *0.01 BTC* ($1,000.00) from bc1qar…5mdq (⏳ pending)
🔗 https://mempool.space/tx/…
```

Where it reads, with no key: [mempool.space](https://mempool.space) (Bitcoin), [Blockscout](https://www.blockscout.com)
(the EVM chains: the coin and the ERC-20 tokens) and the Solana RPC of `defi.solana.rpc` (SOL and the SPL tokens;
the public one by default, limited by IP: one with a key, like Helius' free one, is much faster). A call of a
contract without a value (a swap, an approve) shows up by its token transfers.

**Blockscout's key.** The explorers of Base, Arbitrum and Polygon now answer only a browser (a Cloudflare challenge,
HTTP 403). With `wallets.blockscout.key` (free at [dev.blockscout.com](https://dev.blockscout.com), a `proapi_…`,
100k credits a day) every EVM chain is read by Blockscout's API with it. Without it, a chain that refuses gets only
its balance, by the chain's public RPC, and the wallet says why (⚠️); no movements, tokens or history there.

An `0x` address without a chain (or with `evm`) is watched on **every EVM chain it is used on** (Ethereum, Base,
Arbitrum, Optimism, Polygon), one row for each, like the "all chains" of a wallet app. Used means a balance, a token
or a token transfer on Blockscout; when Blockscout does not answer, the chain's public RPC (a balance or a
transaction sent). Not used anywhere yet: watched on Ethereum. Every 6 hours (and on `-check` of every wallet, or
**Read all now** in the web) the other chains are searched again, and one it started to be used on is added with the
same name and alert (its first read only records). A chain removed with `-rm` is not added back by the search;
`-add evm <address>` brings it back.

The value in US$ of a movement is the price **of its time**, not of the day it was read: the coin, the close of the
hour (last 30 days) or of the day on Binance; a token, DefiLlama's price at that time **by its contract**. Anyone can
create a token called "USDC", so only a known token has a value: an ERC-20 the explorer lists (Solana: one DefiLlama
prices); an ERC-20 the explorer does not price has no value (the notice says so), and one it marks as a scam is not
even recorded. The symbol that comes from the chain is reduced to letters, digits and `. _ - $`.

Each read also keeps the **tokens** of the wallet (ERC-20, SPL) with their price, for the web (Finance > Wallets: the
Tokens tab and the summary; Finance > Report). A token marked as spam on the web does not notify.

Every 6 hours the bot also reads the wallet's **approvals** (who may spend its tokens: an ERC-20 `approve`, a
delegate on Solana), shown in the web's Approvals tab. With the alert on, a **new unlimited approval** notifies,
with the contract and the [revoke.cash](https://revoke.cash) link to revoke it (the first read only records):

```
⚠️ *New unlimited approval* on the wallet *Hot* (Ethereum)

LI.FI Diamond (0x1231…5eae) may spend all your *USDC*.
If it was not you, revoke it: https://revoke.cash/address/0x…?chainIds=1
```

| Setting | Default | What |
|---|---|---|
| `wallets.enabled` | `on` | Off, no wallet is read |
| `wallets.intervalMin` | `5` | Minutes between the reads of each wallet |
| `wallets.retentionDays` | `365` | Days the movements are kept |
| `wallets.max` | `20` | At most this many wallets (an address on many chains counts as one) |
