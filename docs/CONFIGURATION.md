# Configurazione privata

Copiare `operations/private/config.sample.php` in `operations/private/config.php` direttamente nell’ambiente IT. Il file restituisce un array PHP. Tutti i valori sensibili del sample sono vuoti. La directory privata ha `Require all denied`. Prima del trasferimento dei segreti verificare che risponda 403 sul dominio effettivo.

| Chiavi | Impostazione |
|---|---|
| origin | https://milanoshowrent.it |
| db_host, db_name, db_user, db_pass | Dati del solo schema dedicato, vedi DATABASE.md |
| read_token | PAT Airtable in sola lettura con accesso alla base MSR |
| login_cert, login_key | Coppia PEM dell’app Microsoft di login |
| invite_cert, invite_key | Coppia PEM separata di MSR Invites |
| invite_token | PAT separato con permessi di lettura e scrittura necessari per Staff |
| hook_secret | Valore casuale di almeno 32 caratteri, condiviso con i soli webhook |
| invites_enabled | false fino ad approvazione esplicita |

Impostare `display_errors=Off`, `log_errors=On` e una cartella sessioni scrivibile dal solo processo PHP. Il percorso dell’app è centralizzato in `ROOT` in `operations/private/core.php`.
