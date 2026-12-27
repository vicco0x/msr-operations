# Deploy su Aruba

La pipeline usa PHP 8.5, Composer da lockfile e test isolati. L’output è una directory con `operations/` e `SHA256SUMS`. La directory applicativa contiene già le dipendenze PHP e i file Apache.

## Integrazione con la pipeline IT

- `operations-ci.yml` controlla il codice e costruisce il sito. È richiamabile come workflow riutilizzabile e restituisce il nome dell’artefatto da scaricare nella stessa esecuzione.
- `deploy-production.yml` richiama la build su `main`, su push rilevante o da esecuzione manuale. Impostare `MSR_DEPLOY_ENABLED=true` come variabile del repository quando il runner e l’integrazione IT sono pronti. Il job usa l’ambiente GitHub `production`, con regole configurate dall’IT.
- Il runner Linux dell’IT ha l’etichetta `msr-deploy`. Il job scarica l’output, verifica `SHA256SUMS` ed esegue `/opt/msr/bin/deploy-operations <directory-operations> <commit>`. Matteo può fornire questo adattatore per richiamare la sua pipeline esistente oppure consumare direttamente l’artefatto nel suo workflow. L’adattatore restituisce un codice diverso da zero se il rilascio o il controllo successivo falliscono.

Il runner di deploy è riservato ai job di produzione. Le build e le pull request usano runner GitHub. I dati di accesso ad Aruba restano nella catena IT.

## Da un runner locale

```bash
bash scripts/check.sh
bash tests/run.sh
bash scripts/build.sh dist/site
bash tests/apache-smoke.sh dist/site
```

## Transizione da Vercel

Il deployment Vercel esistente usa `entra-vercel/` su `main`. Prima di integrare il ramo PHP in `main`, mantenere quel deployment puntato a un riferimento legacy oppure disattivarne i nuovi build Git. Il ramo storico `release/v1.0.0-rc.1` contiene la versione precedente. I link e il callback Vercel servono ancora durante la transizione.

## Pubblicazione gestita dall’IT

1. Pubblicare il contenuto della cartella `operations/` nella directory omonima su Aruba, compresi i file `.htaccess`. L’hosting richiede PHP 8.5, cURL, OpenSSL, PDO MySQL, HTTPS, mod_rewrite e AllowOverride per le direttive incluse.
2. Verificare che Apache serva i file e i percorsi profondi prima del front controller WordPress. Provare il blocco HTTP 403 sulla directory privata prima di caricare la configurazione.
3. Preservare `operations/private/config.php`, le sessioni compatibili e il registro MySQL. Conservare il riferimento alla versione precedente. Usare una sostituzione atomica se il sistema la supporta, altrimenti una finestra di manutenzione.
4. Registrare il commit e l’esito. Controllare dashboard, login, revoca, download e risposte della directory privata. Completare la [checklist](GO-LIVE-CHECKLIST.md) e tenere disponibile la [procedura di rollback](ROLLBACK.md).
