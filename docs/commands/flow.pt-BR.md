# `/flow` · owner

🤖 O atendimento automático: os fluxos atendem quem escreve para o bot como o atendimento de uma empresa
("Digite 1 para Vendas"), com perguntas, um atendente humano (com a conversa espelhada para ele),
encaminhamentos, etiquetas, leads, um webhook e estatísticas. Eles são montados, testados e medidos na
[interface web](../flows.md) (**Fluxos**); aqui você lista, liga e desliga, testa um no seu privado, vê os números
e a fila de atendimento humano.

| Opção | Descrição |
|---|---|
| *(nenhuma)* | O mesmo que `-list` |
| `-list`, `-l` | Os fluxos: ligado (🟢) ou não, o gatilho, as conversas de hoje, abertas agora e com humano |
| `-on` | Liga um fluxo, pelo nome ou `#id` |
| `-off` | Desliga um fluxo: as conversas abertas nele seguem até terminar |
| `-test`, `-t` | Roda o fluxo no seu privado como se você fosse um cliente (mesmo desligado); nunca conta nas estatísticas. `sair` encerra |
| `-stats`, `-s` | Os números dos últimos dias (padrão 7): conversas, concluídas, expiradas, para humano, as opções escolhidas, até onde o pessoal foi, a nota, os atendentes |
| `-queue`, `-q` | As conversas com um humano agora e as pontes abertas: quem, desde quando, quem assumiu |
| `-close`, `-c` | Encerra a conversa de um contato (com humano ou não) e fecha a ponte dela |
| `-reset`, `-r` | O mesmo, e desfaz o "parar" (opt-out) do contato |

```text
/flow -l
/flow -on Vendas
/flow -off #2
/flow -test Suporte
/flow -stats Vendas 30
/flow -q
/flow -close +5521999999999
/flow -reset @Fulano
```

Numa conversa, o cliente digita `0` para ver o menu de novo, `#` para um humano, `sair` para encerrar e
`parar` para sair de vez (as palavras são definidas em cada fluxo e no `flows.optOutWords`). Você e os admins
nunca caem num fluxo sem querer: só o `-test` coloca você em um. Tudo sobre como um fluxo funciona está em
[Atendimento automático](../flows.md).

```text
/flow -stats Vendas
📊 *Vendas* · últimos 7 dias

💬 42 conversas · ✅ 30 concluídas (71%) · ⏳ 6 expiradas · 🚪 2 saíram · 🙋 4 para humano · 🟢 1 abertas
⏱️ média 3 min · 📇 18 leads
⭐ 4.6 (12 notas)
```
