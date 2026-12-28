<p align="center">
  <img src="docs/assets/msr-operations.svg" alt="Milano Show Rent" width="270" />
</p>

<h1 align="center">MSR Operations</h1>

<p align="center">
  <strong>Le commesse di Milano Show Rent, sul telefono di chi lavora sul campo.</strong><br />
  Accedi con Microsoft e consulta turni, luoghi, compiti e documenti di squadra.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/PHP-8.5-777BB4?style=for-the-badge&amp;logo=php&amp;logoColor=white" alt="PHP 8.5" />
  <img src="https://img.shields.io/badge/MySQL-8.0-4479A1?style=for-the-badge&amp;logo=mysql&amp;logoColor=white" alt="MySQL 8.0" />
  <img src="https://img.shields.io/badge/Microsoft-Entra_ID-224f91?style=for-the-badge" alt="Microsoft Entra ID" />
</p>

<p align="center">
  <a href="#avvio-locale">Avvio locale</a> ·
  <a href="docs/ARCHITECTURE.md">Architettura</a> ·
  <a href="docs/DEPLOYMENT.md">Deploy</a> ·
  <a href="docs/HANDOVER-IT.md">Istruzioni IT</a>
</p>

## Cosa puoi fare

| Funzione | Nell’app |
| --- | --- |
| Commesse | Vedi le commesse a cui sei assegnato dopo l’accesso Microsoft |
| Turni | Consulta orari, mansioni, mezzi e alloggi |
| Luoghi | Apri la mappa dell’evento o dell’alloggio |
| Documenti | Scarica gli allegati autorizzati |
| Richieste freelance | Conferma la disponibilità per una commessa prima dell’invito Microsoft |
| Collegamenti | Apri una commessa dal link ricevuto per email |

L’app è pensata per smartphone e desktop. Le informazioni operative sono disponibili anche con JavaScript disattivato. Gli accessi alle commesse e ai documenti vengono ricontrollati dal server.

## Avvio locale

Servono Docker, Python 3, Node 22 e Chrome. Il collaudo usa un database temporaneo e dati dimostrativi.

```bash
bash scripts/check.sh
bash tests/run.sh
```

Puoi costruire la cartella del sito e provarla su Apache in locale.

```bash
bash scripts/build.sh dist/site
bash tests/apache-smoke.sh dist/site
```

## Come funziona

```mermaid
flowchart LR
  Crew[Tecnici e responsabili] --> PWA["MSR Operations · PHP 8.5"]
  PWA <-->|Identità| Entra[Microsoft Entra]
  PWA <-->|Commesse e assegnazioni| Data[Airtable]
  PWA -->|Registro inviti| DB[(MySQL)]
```

## Repository

| Percorso | Contenuto |
| --- | --- |
| [docs/](docs/) | Configurazione, deploy e manutenzione |
| [operations/](operations/) | Sito e backend PHP |
| [database/](database/) | Schema MySQL dedicato alla PWA |
| [tests/](tests/) | Collaudo locale con risposte simulate |
| [scripts/](scripts/) | Controlli e preparazione della cartella del sito |
| [.github/workflows/](.github/workflows/) | Verifiche, build e consegna al runner IT |

## Branch

`dev` raccoglie le modifiche in collaudo. Aprire una pull request da `dev` verso `main` per integrare il codice approvato. Le build girano su entrambi i branch e il workflow di deploy usa `main`.

## Deploy su Aruba

GitHub Actions prepara la cartella `operations/` con le dipendenze PHP e verifica i file prima della consegna. L’IT gestisce il caricamento su Aruba, la configurazione privata e il rollback. Il deploy automatico ha un workflow dedicato. [Integrazione con la catena DevOps](docs/DEPLOYMENT.md)

[Disponibilità freelance](docs/DISPONIBILITA.md) · [Configurazione](docs/CONFIGURATION.md) · [Microsoft Entra](docs/ENTRA.md) · [Database](docs/DATABASE.md) · [Test](docs/TESTING.md) · [Checklist](docs/GO-LIVE-CHECKLIST.md)
