# MSR Operations

La release candidate Aruba usa PHP 8.5 e MySQL 8.0. Il collaudo Vercel resta in `entra-vercel/`. Matteo gestisce l’infrastruttura e la pubblicazione. Lo sviluppatore prepara codice, test e pacchetto ZIP.

- [Consegna IT](HANDOVER-IT.md) · [Checklist](GO-LIVE-CHECKLIST.md) · [Deploy](DEPLOYMENT.md) · [Rollback](ROLLBACK.md)
- [Architettura e pipeline](ARCHITECTURE.md) · [Configurazione](CONFIGURATION.md) · [Database](DATABASE.md)
- [Entra](ENTRA.md) · [Airtable](AIRTABLE.md) · [Sicurezza](SECURITY.md) · [Test](TESTING.md) · [Changelog](CHANGELOG.md)

## Directory

| Percorso | Contenuto |
|---|---|
| `operations/` | Sorgente PHP, CSS, JS, manifest, icona e regole Apache |
| `operations/private/` | Rendering, integrazioni, configurazione di esempio e lockfile Composer |
| `entra-vercel/` | Applicazione Vercel di collaudo |
| `airtable/` e `airtable/aruba/` | Automazioni esistenti e varianti per il dominio definitivo |
| `database/` e `aruba/install.sql` | Installazione, migrazioni additive e verifica MySQL |
| `aruba/` e `tests/` | Fixture, prove browser e MySQL, test Apache |
| `scripts/`, `tools/`, `.github/workflows/` | Build, controlli, dipendenze di sviluppo e pipeline |
| `dist/` | Risultati locali ignorati da Git |

## Rami

`main` è il ramo stabile e alimenta il collaudo Vercel attualmente in servizio. `develop` è il ramo di integrazione già presente sul remoto. Prima di integrarlo verificare il suo storico e i deployment preview. Aprire `feature/*` e `fix/*` da develop allineato, `release/*` per la stabilizzazione e `hotfix/*` dal riferimento stabile. Usare revisioni e controlli CI prima dei merge. Le vecchie linee di lavoro restano disponibili. Il pacchetto PHP viene prodotto da un riferimento approvato e pubblicato su Aruba solo dalla catena DevOps IT.

## Versione Vercel e storico

# MSR Operations

Applicazione operativa di Milano Show Rent. La PWA mostra le commesse e i file squadra secondo i permessi registrati in Airtable.

## Produzione

- Progetto Vercel: `msr-operations-production`.
- Dominio usato nelle mail: [msr-operations-entra.vercel.app](https://msr-operations-entra.vercel.app).
- Callback Entra: `https://msr-operations-entra.vercel.app/auth/callback`.
- Deploy: integrazione GitHub nativa di Vercel, branch `main`, directory radice `entra-vercel`.

I file dell’app sono in [entra-vercel/](entra-vercel/). Gli script delle automazioni sono in [airtable/](airtable/). Configurare le variabili e i segreti sul progetto di produzione Vercel.

## Sviluppo

Usare Node.js 22.x.

```sh
cd entra-vercel
npm ci
npm test
```

Per verificare un deploy, controllare su Vercel il commit e lo stato `Ready`. Dal dominio di produzione, la rotta `/auth/login` deve reindirizzare a Microsoft e ogni scheda e ogni file devono richiedere una sessione Entra. Per il collaudo completo usare un utente reale autorizzato nel tenant MSR e associato a Staff.

## Passaggio in produzione

1. Prima di pubblicare, verificare gli account di chi deve aprire le commesse. Staff richiede Active, un solo record con la coppia entra_tid e entra_oid del tenant MSR e la casella Rimosso da Entra deselezionata. I collegamenti Assigned Staff e Project Manager stabiliscono le commesse visibili. Anche i link storici richiedono Entra. Gli interni vanno collegati dall’IT. Il trigger B2B riguarda solo i freelance.
2. Far applicare all’IT [invitations.sql](entra-vercel/invitations.sql) in un database PostgreSQL aziendale dedicato. Usare un ruolo applicativo con CONNECT, USAGE sullo schema e SELECT, INSERT, UPDATE su staff_invitations. Rendere lo schema visibile nel search_path del ruolo. Verificare backup, ripristino e connettività da Vercel. Il registro contiene email, ID e stato degli inviti.
3. In Vercel Production configurare come sensibili INVITE_DATABASE_URL (URL PostgreSQL con utente e password codificati, TLS con verifica del server, eventuale sslmode=verify-full), INVITE_DATABASE_CA se l’IT usa una CA privata e INVITE_AIRTABLE_TOKEN (lettura e scrittura record limitate alla base MSR, account con permessi minimi su Staff). AIRTABLE_READ_TOKEN rimane dedicato alla consultazione. Controllare INVITE_CLIENT_ID, INVITE_CERTIFICATE, INVITE_PRIVATE_KEY e INVITE_HOOK_SECRET. Quest’ultimo corrisponde a hookSecret nelle due azioni Airtable. Mantenere INVITES_ENABLED=false.
4. Dopo la conferma IT sul certificato di MSR Invites e sul consenso applicativo User.Invite.All, verificare i test e pubblicare da main con inviti spenti. Controllare il commit servito dal dominio. Provare accesso, cambio account, scheda, file, revoca e uscita con utenti autorizzati. Verificare HTTP 401 senza login e 404 per una commessa non assegnata.
5. Con il segreto di produzione in una variabile protetta, eseguire il controllo seguente da entra-vercel. Il comando usa solo l’azione check. Richiedere checked, enabled false e tre esiti positivi.

```sh
node scripts/check-invites.mjs
```

6. Il controllo verifica la lettura di Staff, lo schema e i permessi SQL e l’emissione del token Microsoft. Per confermare anche il permesso Graph e la scrittura Airtable serve un invito reale concordato. Una volta autorizzato, impostare INVITES_ENABLED=true e ridistribuire. Tenere spenti i trigger durante il primo test puntuale. Verificare un solo invito, salvataggio degli ID e della data, esito already_linked alla ripetizione e ritorno a Operations. Attivare poi il trigger e il recupero orario. Verificare separatamente i record che soddisfacevano già le condizioni.
7. Applicare la bozza Outlook dopo il passaggio a Entra. Per invii sovrapposti o rimasti Riservato, verificare in Posta inviata prima di qualsiasi recupero. Il report mensile prepara i dati per l’IT. Concordare il destinatario aziendale e aggiungere l’invio condizionato a shouldSend prima di attivarlo.

## Arresto e ripristino

Spegnere in Airtable invito e recupero orario, ripristinare INVITES_ENABLED=false e ridistribuire. Conservare il registro. Esaminare pending e review con l’IT prima di riprovare. Per sync_pending il recupero ripete solo il collegamento. Se serve ripristinare la UI, mantenere il controllo Entra su tutte le commesse anche nelle versioni di ripristino. Verificare le vecchie URL di deployment con l’IT prima dell’apertura generale.
