# Microsoft Entra

Nel tenant MSR `8a13ee82-2e25-4f16-aa6f-af4eac8a1125`, registrare il callback Web `https://milanoshowrent.it/operations/auth/callback` sull’app MSR Operations – Collaudo, client `dacc6359-3b63-4d6d-9425-e0edca926646`. Conservare il callback Vercel già registrato. Il login usa Authorization Code con PKCE, state e nonce. La firma viene verificata con le chiavi del tenant. L’app controlla issuer, audience, tenant e Object ID. Registrare gli Object ID del tenant MSR anche per i guest.

MSR Invites usa il client `cdb2c916-d24d-4784-92c7-a196b52447f2` con `User.Invite.All` Application e consenso IT. Le applicazioni usano certificati distinti e autenticazione tramite chiave privata.

| App | Impronta pubblica comunicata dall’IT | Scadenza comunicata |
|---|---|---|
| Login | `0A1ECA21CE65834D335D431EAB6D4DA315FFEC62` | 20 marzo 2027 |
| Inviti | `0699584472295F01C40EE950C791572F7BA8C34A` | 26 dicembre 2027 |

Per il rinnovo, programmare un avviso almeno 30 giorni prima. Generare una coppia per ciascuna app da rinnovare, aggiungere il solo certificato pubblico in Entra, impostare la nuova coppia nel file privato e collaudare un login o un preflight. Tenere un periodo di sovrapposizione con la coppia precedente. Revocare il vecchio certificato dopo avere verificato tutte le installazioni che lo usavano.
