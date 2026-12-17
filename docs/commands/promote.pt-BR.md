# `/promote` · admin

Role `admin`: só você e os admins extras. Você ou um admin libera a uma pessoa ou grupo com
`/bot +u +cmd /promote` ([Delegando](index.md#delegando-um-comando-admin)).

Num grupo, ou no seu privado com o grupo primeiro (`/promote /Família/ ...`, como em
[`/group`](group.md#pelo-privado)). Torna pessoas admins do grupo. O bot é a sua conta, então **a sua conta
precisa ser admin do grupo**; senão o bot avisa e não muda nada.

```text
/promote [/contato/|@menção|+número]...
```

| Opção | Valor | Descrição |
|---|---|---|
| *(nenhuma)* | `[/contato/\|@menção\|+número]...` | As pessoas, separadas por espaço: contato da agenda pelo nome ou parte dele (nome com espaço entre `/.../` ou aspas; vários que servem: você escolhe na lista), alguém mencionado com `@` ou um número. Sem ninguém, respondendo uma mensagem, quem a escreveu |

```text
/promote @Fulano
/promote /Fulano de Tal/
/promote +5521999999999
/promote                         → respondendo uma mensagem: quem a escreveu
```

- Quem já é admin recebe um aviso, e quem não está no grupo também.
- Se o WhatsApp recusar a mudança, a resposta traz o motivo.
