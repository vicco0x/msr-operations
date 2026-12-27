# Collaudo della release candidate

Dalla radice del repository eseguire i comandi su una macchina con Docker, Python, Bash, Node 22 e Chrome.

```bash
bash scripts/check.sh
PREVIEW_DIR="$PWD/dist/anteprime" HTML_DIR="$PWD/dist/render" bash tests/run.sh
bash scripts/build.sh dist/site
bash tests/apache-smoke.sh dist/site
```

| Area | Risultato locale |
|---|---|
| PHP 8.5, Composer da lockfile, audit, PHPStan | Superati |
| JS, CSS, sintassi Actions, scansione Git e cartella del sito | Superati, con una segnalazione storica da classificare descritta in SECURITY.md |
| Installazione MySQL 8.0, ripetizione del DDL e verifica migrazione | Superati su database temporaneo |
| OIDC simulato, PKCE, firme e claim, scadenza, utente interno e guest | Superati |
| Staff inattivo, assenza di assegnazioni, revoca con sessione attiva, allegati con gateway simulato, CSRF e logout | Superati |
| Errori Airtable e Microsoft, webhook spento, retry, deduplicazione e sincronizzazione | Superati |
| Cinque richieste simultanee | Una prenotazione autorizzata a simulare l’invio |
| Cartella del sito senza dipendenze di sviluppo e routing Apache | Superati incluso blocco 403 di configurazione e vendor |
| Chrome con tastiera, touch, testo al 200%, 6 larghezze e JavaScript disattivato | Superati |
| axe-core su accesso, elenco, scheda e accesso negato | Zero violazioni nei controlli eseguiti. Restano verifiche manuali. |

Fixture Capodanno Torino, nessun accesso aziendale durante i test. Lo smoke Apache avvia l’app direttamente dalla cartella del sito. Valida front controller, manifest e protezione della directory privata. Il test funzionale usa risposte simulate, incluso il contenuto dell’allegato. Giudicare download e prestazioni definitive durante il collaudo sul dominio reale e su un dispositivo fisico.

## Audit Impeccable 4.13.21

| Dimensione | Punti |
|---|---:|
| Accessibilità | 3/4 |
| Prestazioni | 3/4 |
| Tema | 3/4 |
| Responsive | 4/4 |
| Integrità | 4/4 |
| Totale | **17/20** |

Detector senza segnalazioni sul sorgente e sulle quattro copie renderizzate. Il contenuto operativo resta visibile senza JavaScript. Le misure dei colori principali in Chrome sono almeno 6,36:1. axe-core richiede ancora verifica manuale del contrasto in alcune viste. Tempi locali sulle fixture di circa 1,1 s per elenco e scheda nelle navigazioni ravvicinate, comprensivi del limite delle richieste. Il punteggio resta sotto 18/20. Restano da verificare contrasto e screen reader su dispositivi fisici, concorrenza su Aruba e tempi con la latenza reale di Airtable.
