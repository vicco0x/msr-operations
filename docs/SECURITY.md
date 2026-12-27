# Revisione difensiva

Sessioni con cookie Secure, HttpOnly e SameSite=Lax. Logout POST con verifica dell’origine. OIDC con certificati distinti, PKCE e nonce. Il server ricontrolla Staff, commesse e file, usa risposte riservate senza cache, escape HTML e Content Security Policy. Gli endpoint per gli allegati filtrano gli host esterni. Le operazioni MySQL utilizzano PDO e parametri. Il registro degli inviti conserva un esito tecnico, senza token o email in chiaro.

Il limite Airtable coordina i processi PHP sullo stesso hosting. Concordare il budget con le automazioni esterne. Collaudare sessioni, permessi, rate limit, header, log e revoca sull’hosting effettivo.

Lo scanner usa output mascherato, include file di lavoro e cronologia disponibile, e controlla la cartella del sito. Il file `tools/known-gitleaks.txt` identifica le segnalazioni storiche già valutate, incluse fixture che usano identificatori Airtable. La credenziale di deploy storica è stata revocata e la cronologia dei branch pubblicabili è stata bonificata. Il filtro del pacchetto accetta due specifiche espressioni sorgente phpseclib che emettono delimitatori PEM. Il controllo strutturale continua a cercare materiale di chiave nel pacchetto.
