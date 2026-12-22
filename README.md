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

Per verificare un deploy, controllare su Vercel il commit e lo stato `Ready`. Dal dominio di produzione, la rotta `/auth/login` deve reindirizzare a Microsoft e la scheda Capodanno Torino deve richiedere una sessione Entra. Per il collaudo completo usare un utente reale autorizzato nel tenant MSR e associato a Staff.
