# Build e installazione Aruba

## Build riproducibile

Su runner con Docker, Python, Bash e Node 22 eseguire `bash scripts/check.sh`, `bash tests/run.sh` e `bash scripts/build.sh v1.0.0-rc.1`. I test browser richiedono Chrome. L’esecuzione manuale o un tag RC può produrre ZIP e checksum tramite GitHub Actions. L’IT può usare gli stessi script dal proprio runner.

## Pubblicazione gestita dall’IT

1. Approvare commit e versione. Copiare ZIP e checksum attraverso un canale aziendale. Verificarli dal runner con `python3 scripts/verify.py dist/msr-operations-v1.0.0-rc.1.zip`.
2. Estrarre localmente. L’archivio contiene la cartella `operations/`. Pubblicarla alla radice del sito mantenendo directory nascoste e regole Apache. L’hosting richiede PHP 8.5 con cURL, OpenSSL, PDO MySQL e sessioni, HTTPS, mod_rewrite e AllowOverride per le direttive incluse. Composer e Node sono strumenti di build.
3. Per aggiornamenti salvare l'app corrente e conservare `operations/private/config.php`, `operations/private/sessions/` e impostazioni dell’hosting. Usare una sostituzione atomica se il sistema di caricamento la supporta. Altrimenti usare una finestra di manutenzione. Gli URL degli asset includono l’impronta del contenuto.
4. Verificare che la directory fisica venga servita prima del front controller WordPress, tipicamente tramite le condizioni Apache per file e directory esistenti. Se il sito intercetta i percorsi profondi, Matteo deve verificare con Aruba una regola di hosting compatibile. Le verifiche qui si limitano ad Apache locale.
5. Verificare 403 su private e vendor. Eseguire installazione MySQL secondo [DATABASE.md](DATABASE.md), configurare il file privato e registrare il callback Entra. Proseguire con la [checklist](GO-LIVE-CHECKLIST.md).
6. Registrare versione, SHA-256, commit, esiti, orari e percorso di rollback. Gestire log PHP e access log tramite IT. Escludere dai log i parametri del callback, cookie, segreti e dati personali.
