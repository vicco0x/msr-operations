# MySQL 8.0 · Registro degli inviti

## Responsabilità e isolamento

L’IT amministra il database dedicato `Sql1031595_2` su `wbb2t5aahs.zonewb.mysql-aruba.it`. Usare unicamente questo hostname e questo schema. L’utenza comunicata è `Sql1031595`. Poiché ha accessi ulteriori, se l’hosting lo permette l’IT dovrebbe assegnare un’utenza dedicata con SELECT, INSERT, UPDATE su `msr_invites` e SELECT, INSERT su `msr_invite_events`. Riservare il DDL all’IT. Verificare anche la visibilità degli indici con SHOW INDEX. Concordare con l’IT la rotazione della credenziale condivisa prima dell’uso. Non intervenire su WordPress.

La configurazione effettiva risiede solo in `/operations/private/config.php`. Impostare `db_host`, `db_name`, `db_user` e `db_pass` nel file PHP protetto. L’app usa PDO con utf8mb4, eccezioni e preparazione nativa. L’accesso al database è riservato al webhook autenticato. I test si svolgono nel MySQL temporaneo locale.

## Installazione e aggiornamenti

1. Mantenere spenti gli inviti nell’app e in Airtable. Se esiste già un registro, creare un backup coerente delle sole due tabelle dell’app. Conservare il backup cifrato fuori dal web, con accesso IT, e verificarne il ripristino in ambiente separato.
2. Nel pannello MySQL dell’hosting selezionare **solo** `Sql1031595_2`. Per una nuova installazione importare [database/install.sql](../database/install.sql). È lo schema completo alla revisione 003, con motore InnoDB. Per una precedente installazione con la sola tabella `msr_invites` applicare [002_invite_events.sql](../database/migrations/002_invite_events.sql) e [003_availability.sql](../database/migrations/003_availability.sql). Per uno schema alla revisione 002 basta la migrazione 003.
3. Eseguire [verify.sql](../database/verify.sql) e confrontare i DDL con l’installazione. Verificare in particolare la chiave primaria staff_id, gli indici univoci su email_hash e guest_oid e l’indice due su status e retry_at. Gli script sono riapplicabili. CREATE TABLE IF NOT EXISTS non corregge tabelle divergenti. In caso di differenze sospendere il rilascio, preparare una migrazione incrementale e farla approvare.
4. Registrare nel verbale di deploy revisione, checksum degli script, data, operatore e verifica. Dopo la configurazione aziendale eseguire il preflight autenticato con action check. Controlla schema e vincoli, lettura Staff e token Graph. Non dimostra i privilegi di scrittura né invia messaggi. Non caricare gli SQL nel webroot.

## Modello e transizioni

Airtable resta la fonte operativa. Il registro conserva l’ID Staff, l’impronta binaria SHA-256 dell’email normalizzata mediante trim e minuscole, l’Object ID guest, stato e date. Trattare impronte e identificatori come dati personali. Lo storico tecnico contiene solo ID Staff, codice di esito, identificativo progressivo e data. Nessun token, email in chiaro o contenuto delle commesse. L’IT definisce conservazione, accessi e smaltimento. Mantenere le chiavi di deduplicazione finché esistono automazioni che possono presentare di nuovo il record.

| Stato | Significato | Comportamento |
|---|---|---|
| pending | Prenotazione esclusiva prima del POST Graph | Una sola richiesta ottiene la prenotazione. Nessuna scadenza con reinvio automatico. |
| retry | Errore transitorio prima del POST oppure HTTP 429 dal POST | Attendere almeno un’ora. Alla terza risposta ritentabile in 24 ore il caso passa in review. Richieste premature registrate come waiting. |
| invited | Object ID salvato, sincronizzazione da confermare | Ripetere solo il collegamento in Staff. Un errore di lettura o scrittura restituisce sync_pending. |
| synced | Identità confermata in Airtable | Nessun nuovo invito. Le successive rimozioni o incoerenze richiedono verifica IT. |
| review | Esito ambiguo, errore permanente o conflitto | Nessun nuovo invito automatico. Verificare in Entra e Airtable. |

Il processo di recupero `retry_due` tratta al massimo tre record scaduti per chiamata. Il tempo di invio e la prossima esecuzione sono espressi in UTC. Consultare lo storico con fuso di sessione coerente. L’operazione remota e l’aggiornamento MySQL sono distinti. Se Graph ha accettato il POST ma manca la conferma locale, il sistema preferisce una verifica manuale a un secondo invio.

## Monitoraggio e riconciliazione

Nel pannello del database dedicato l’IT può esaminare le anomalie senza estrarre le email.

```sql
USE Sql1031595_2;
SELECT staff_id,status,invited_at,retry_at,updated_at
FROM msr_invites
WHERE status IN ('review','pending')
   OR (status IN ('retry','invited') AND retry_at <= UTC_TIMESTAMP())
ORDER BY updated_at LIMIT 50;

SELECT outcome,COUNT(*) AS total
FROM msr_invite_events
WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL 24 HOUR
GROUP BY outcome;
```

- Per pending persistenti, review, conflict o identity_conflict bloccare la ripresa del caso. Chiudere prima le richieste ancora in esecuzione. Confrontare ID Staff, email attuale, tenant, Object ID e tracciato inviti Entra nel pannello IT. Controllare anche duplicati e possibili modifiche concorrenti. Non collegare un account sulla sola corrispondenza dell’email.
- Se il guest esiste, dopo verifica umana correggere in modo tracciato il singolo collegamento in Staff e il registro, conservando l’Object ID e la data di invito verificati. Usare synced solo dopo riscontro dei due identificatori in Staff. Ripetere il controllo per quel record e attendere already_linked. Mai cancellare la prenotazione per forzare un nuovo invio.
- Solo se l’IT dimostra che nessun invito è stato creato, con autorizzazione esplicita e record ancora idoneo, può riportare la singola prenotazione senza Object ID in retry con scadenza concordata. Annotare l’intervento. Se rimane un dubbio lasciare review.
- Per revocare l’accesso disattivare Staff o impostare Rimosso da Entra e verificare la prima richiesta successiva con sessione aperta. La sola cancellazione in Entra non aggiorna Staff. Riesaminare mensilmente con l’IT i guest inattivi e le eccezioni. La rimozione dal tenant compete all’IT.

## Rollback

Spegnere trigger e retry e mantenere il registro. La migrazione 002 è additiva e resta compatibile con il codice precedente. Ripristinare preferibilmente solo i file. Un ripristino dati richiede riconciliazione di tutti gli inviti successivi al backup prima di riattivare il flusso. Non ripristinare interi database dell’hosting.

## Richieste su assegnazione

Applicare la [migrazione 004](../database/migrations/004_availability_assignment.sql) dopo la 003. Aggiunge un indice univoco sui dati della stessa richiesta di disponibilità e impedisce due preparazioni parallele per la stessa persona, commessa, intervallo ed email. Se esistono duplicati, verificare gli esiti e far riconciliare il registro all’IT prima di attivare il flusso. Il vincolo è già presente nello schema per installazioni nuove.
