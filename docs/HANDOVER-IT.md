# Handover per Matteo

La build prepara direttamente la cartella `operations/` per Aruba. I controlli GitHub Actions usano fixture locali.

1. Scegli come collegare la tua catena. Puoi usare l’artefatto del workflow riutilizzabile oppure collegare un runner `msr-deploy` con l’adattatore descritto in [DEPLOYMENT.md](DEPLOYMENT.md).
2. Registra `https://milanoshowrent.it/operations/auth/callback` nell’app Entra e conserva il callback Vercel finché il collaudo è in uso.
3. Usa il solo database dedicato. Carica i segreti nel file PHP privato dopo aver verificato il 403. Conserva configurazione, registro e sessioni compatibili ad ogni aggiornamento.
4. Esegui il collaudo della [checklist](GO-LIVE-CHECKLIST.md), quindi abilita il workflow quando la catena IT è pronta.
