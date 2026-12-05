/*
 * As carteiras acompanhadas (/wallet, src/crypto): os avisos de um movimento e o que o /wallet responde.
 * As mesmas chaves de en_US/crypto.js.
 */
module.exports = {
    'wallet.badChain': '❌ Qual rede? Uma de: {chains}.',
    'wallet.badAddress': '❌ "{address}" não é um endereço {chain}.',
    'wallet.tooMany': '❌ No máximo {max} carteiras (wallets.max).',
    'wallet.already': '❌ {address} já é acompanhada.',
    'wallet.notFound': '❌ Nenhuma carteira #{n}.',
    'wallet.in': '{icon} *{wallet}* recebeu *{amount} {asset}*{usd} de {other}{pending}\n🔗 {link}',
    'wallet.out': '{icon} *{wallet}* enviou *{amount} {asset}*{usd} para {other}{pending}\n🔗 {link}',
    'wallet.self': '{icon} *{wallet}*: um movimento para ela mesma, {amount} {asset}{usd}{pending}\n🔗 {link}',
    'wallet.pending': ' (⏳ pendente)',
    'wallet.failed': ' (❌ falhou)',
    'wallet.empty': '🪙 Nenhuma carteira acompanhada ainda. /wallet -add <rede> <endereço> [nome] (btc, eth, base, arbitrum, optimism, polygon, sol).',
    'wallet.notRead': 'ainda não lida',
    'wallet.title': '🪙 *Carteiras*',
    'wallet.line': '*#{n}* {icon} *{name}* · {chain} · {address}\n   💰 {balance}\n   30 dias: 🟢 {in} · 🔴 {out} · {count} movimentos · {alert}\n   Último: {last}{error}',
    'wallet.alertMin': '🔔 a partir de {min}',
    'wallet.hint': '💡 _/wallet -history <#> para os movimentos; a web tem o mesmo em Cripto → Carteiras._',
    'wallet.which': '❌ Qual carteira? O # do /wallet (ou all).',
    'wallet.noMovements': '🪙 *{name}*: nenhum movimento nos últimos {days} dias.',
    'wallet.from': 'de',
    'wallet.to': 'para',
    'wallet.historyTitle': '🪙 *{name}* · últimos {days} dias',
    'wallet.totals': '🟢 entrou {in} · 🔴 saiu {out} · {count} movimentos',
    'wallet.added': '✅ *{name}* ({chain}) acompanhada: {balance}{usd}. {count} movimentos passados registrados; daqui em diante, cada novo avisa.',
    'wallet.addedNotRead': '✅ *{name}* ({chain}) adicionada, mas a primeira leitura falhou ({error}); tenta de novo a cada wallets.intervalMin minutos.',
    'wallet.removed': '🗑️ Removidas: {names}.',
    'wallet.alertOn': '🔔 Avisos ligados: {names}.',
    'wallet.alertOff': '🔕 Avisos desligados: {names}.',
    'wallet.minUsage': '❌ Uso: /wallet -min <#|all> <US$> (0: todo movimento).',
    'wallet.minSet': '🔔 {names}: só avisam movimentos a partir de {min}.',
    'wallet.renamed': '✅ Agora: {name}.',
    'wallet.checked': '🔄 {n} carteira(s) lida(s): {added} movimento(s) novo(s).'
};
