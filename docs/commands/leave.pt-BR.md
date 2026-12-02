# `/leave` · admin

Sai de um ou mais grupos do WhatsApp. Sem nada, lista os grupos em que você está, numerados. Para
voltar, é preciso um novo convite ([`/join`](join.md)).

![Demonstração do /leave](../assets/demo/04-join-leave.gif)

```text
/leave <grupo|nº>...  ou  /leave -l  ou  /leave -d [-yes]
```

| Opção | Valor | Descrição |
|---|---|---|
| *(nenhuma)* | `<grupo\|nº>...` | Os grupos, separados por espaço ou vírgula, pelo nome ou parte dele, como no `-to` ([Destinos](index.md#destinos-contato-grupo-número-ou-e-mail); vários que servem: você escolhe na lista), ou pelo nº da última lista do `-l` (nome com espaço entre `/.../` ou aspas; palavras soltas, sem nº, barras nem aspas, são um nome só) |
| `-list`, `-l` | | Lista os grupos em que você está (o mesmo que `/leave` sem nada) |
| `-delete`, `-d` | | Lista os grupos de que você já saiu, que ficam na lista de conversas, só leitura |
| `-yes`, `-y` | | Com `-d`, apaga as conversas de todos esses grupos (o histórico some, sem volta) |
| `-verbose`, `-v` | | Com `-d`, todos os grupos com o que o WhatsApp diz de cada um (só leitura, ainda membro, participantes, encerrado): 🚪 saiu, 👥 ainda seu |

```text
/leave -l
👥 *GRUPOS* (7)

1. 🍕 Pizza de sexta · 9 participantes
2. 📚 Clube do livro · 14 participantes
3. 🏔️ Turma da trilha 2026 · 38 participantes
4. Associação de moradores · 212 participantes
5. Festa surpresa da Ana · 1 participante
6. Amigos antigos
7. Trabalho · 40 participantes

💡 *Dicas*
/join <link> entra
/leave <nº|nome> sai

/leave 2
👋 Saí de 👥 Trabalho

/leave 2 1 /Grupo L200/  → vários de uma vez
```

- Os nº são os da última lista que você viu. Um nº fora dela: `❌ Nº 9 fora da lista; veja os
  grupos com /leave -l.`
- Uma falha não segura as outras: cada uma que falha ganha a própria linha
  (`❌ Não consegui sair de 👥 <grupo>: <motivo>.`).
- Saindo de vários, a confirmação lista os grupos (`👋 Saí de 2 grupos:`).

Saindo do próprio grupo em que o comando foi dado, a confirmação pode não chegar (você já não está
lá).

## Grupos de que você já saiu

Quem sai de um grupo (pelo `/leave`, pelo celular, ou é removido) continua com a conversa na lista,
só leitura. Eles não aparecem no `/leave -l`. O `-d` lista esses grupos, e o `-d -yes` apaga todas
essas conversas:

```text
/leave -d
👥 *GRUPOS DE QUE VOCÊ SAIU* (2)

1. Amigos antigos
2. Festa surpresa da Ana

💡 *Dicas*
/leave -d -yes apaga todas essas conversas (sem volta)

/leave -d -yes
🗑️ Apaguei 2 conversas de grupo:
👥 Amigos antigos
👥 Festa surpresa da Ana
```
