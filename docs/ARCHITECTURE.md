# Architettura e pipeline

Airtable contiene Staff, commesse, assegnazioni, responsabili, turni pubblicati, attività, mezzi, alloggi e documenti. PHP renderizza le viste dopo aver controllato Staff e assegnazione. MySQL registra prenotazioni ed esiti degli inviti. Le pagine sono responsive e installabili nei browser compatibili con il manifest. I dati riservati richiedono una connessione e una verifica live.

```mermaid
flowchart LR
  Personale -->|HTTPS| PHP["PHP 8.5 · Aruba /operations/"]
  PHP <-->|OIDC PKCE e certificato login| Entra["Microsoft Entra"]
  PHP <-->|Staff e autorizzazioni live| Airtable
  Airtable -->|Webhook autenticato| PHP
  PHP <-->|Prenotazioni ed esiti| MySQL["MySQL 8.0 · schema dedicato"]
  PHP -->|Certificato inviti separato| Graph["Microsoft Graph"]
  Graph -->|Invito B2B| Personale
  Vercel["Collaudo Vercel"] -->|Callback separato| Entra
```

```mermaid
flowchart LR
  Branch["Branch o PR"] --> CI["GitHub Actions · controlli e fixture"]
  CI --> Build["Build isolata dal lockfile"]
  Build --> Verify["Cartella del sito, SHA-256, smoke Apache"]
  Verify --> Review["Approvazione della RC"]
  Review --> IT["Pipeline DevOps dell’IT"]
  IT --> Aruba["Upload Aruba e collaudo"]
  Aruba --> Rollback["Ripristino IT se necessario"]
```

Sviluppo con fixture locali e MySQL temporaneo. Collaudo esistente su Vercel. Produzione PHP autonoma su Aruba con configurazione privata. La sessione associa Tenant ID e Object ID. Ogni richiesta protetta rilegge l’identità e l’assegnazione; il download passa per PHP. Il manifest consente l’installazione dove supportata. Un service worker per dati riservati non è previsto.
