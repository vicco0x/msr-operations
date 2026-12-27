# Handover per Matteo

La RC è un pacchetto ZIP con checksum e directory `operations/`. Puoi produrlo sul tuo runner con `bash scripts/build.sh v1.0.0-rc.1`. I controlli GitHub Actions usano solo fixture. Il rilascio Aruba resta nella tua catena DevOps.

1. Conferma la modalità di consegna dello ZIP e il percorso `https://milanoshowrent.it/operations/`. Controlla che l’hosting serva i percorsi profondi e blocchi la directory privata.
2. Registra `https://milanoshowrent.it/operations/auth/callback` nell’app di login Entra e conserva il callback Vercel.
3. Usa il solo database dedicato. Carica i segreti nel file PHP privato dopo aver verificato il 403. Conserva configurazione, registro e sessioni compatibili in ogni aggiornamento.
4. Esegui il collaudo della [checklist](GO-LIVE-CHECKLIST.md). Per le istruzioni dettagliate consulta [deploy](DEPLOYMENT.md), [configurazione](CONFIGURATION.md) e [rollback](ROLLBACK.md).
