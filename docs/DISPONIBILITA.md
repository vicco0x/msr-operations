# Disponibilità del freelance prima dell’invito

1. Inserire il tecnico attivo di tipo Freelance in Staff. In Staff il campo **Stato accesso freelance** indica **In attesa** finché il record non ha un’identità Entra collegata.
2. In [Richieste disponibilità](https://airtable.com/appYzEN4yJpYopKBe/tblRltjAaALGU4o97), associare un solo tecnico e una sola commessa, inserire le date Dal e Al e scegliere **Da inviare**. Il server valida l’email attuale di Staff.
3. Outlook invia da `invites@milanoshowrent.it`. Quando l’azione Outlook riesce, Airtable mostra **In attesa**. Il link è valido fino a sette giorni e scade al più tardi al termine del giorno Al, ora italiana.
4. Il tecnico apre la pagina e conferma con un pulsante. Le aperture e le anteprime della mail usano GET e lasciano la richiesta in attesa. Il POST registra una sola decisione. **Non disponibile** chiude la richiesta. **Disponibile** autorizza il server a inviare l’invito Entra se occorre ancora collegare l’identità.
5. Le assegnazioni restano gestite in Projects. Rispondere sì non assegna il tecnico alla commessa. Staff mostra la data dell’invito e l’identità Entra dopo il salvataggio.

## Pubblicazione su Aruba

- Eseguire `database/migrations/003_availability.sql` solo sul database dedicato. Per una prima installazione è inclusa anche in `database/install.sql`. Verificare con `database/verify.sql`.
- Pubblicare il codice su Aruba e verificare il preflight con `{"action":"check"}`. Il PAT di scrittura deve poter leggere e aggiornare **Richieste disponibilità**.
- Verificare il permesso **Invia come** su `invites@milanoshowrent.it` per l’account Microsoft Outlook connesso ad Airtable. La mail semplice usa quel mittente. La seconda mail è gestita da Microsoft Entra B2B.
- Pubblicare la bozza [MSR · Richiedi disponibilità freelance](https://airtable.com/appYzEN4yJpYopKBe/wflMamTs5E5fkFt1n) dopo una prova con un indirizzo autorizzato. Il job **MSR Invites · Recupero orario** si occupa anche di recuperare le decisioni non ancora riportate su Airtable e gli invii pendenti. Il trigger sui nuovi record Staff può restare disattivato. La conferma stessa avvia l’invito.
- Conservare privati i log e le esecuzioni Airtable. Il link costituisce una credenziale per rispondere alla singola richiesta, quindi omettere il percorso `/operations/availability/<token>` dagli access log esportati.
- Se Outlook fallisce e lo stato resta **Da inviare**, controllare la cronologia prima di riprovare. Un record già preparato non genera un altro link. Dopo aver verificato l’esito, annullare la richiesta e crearne una nuova se serve.
- Per annullare la richiesta usare **Annullata**. Se cambiano tecnico, email, commessa o date, annullare e creare una nuova richiesta. Un invito già inviato si gestisce con le normali procedure di accesso Entra.
