# Airtable e notifiche

Airtable è la fonte operativa. Configurare lo Staff con Active, tipo di rapporto, tenant e Object ID. Verificare che assegnazioni, pubblicazioni e relazione inversa verso Staff siano aggiornate. Le azioni della PWA ricontrollano i dati ad ogni richiesta. Per revocare l’accesso aggiornare Active o Rimosso da Entra oppure rimuovere l’assegnazione. L’IT verifica periodicamente anche i guest nel tenant.

Le varianti in `airtable/aruba/` sono destinate alle automazioni di produzione. Impostare `operationsUrl` a `https://milanoshowrent.it/operations` e passare i campi previsti, incluso recordId o projectId quando richiesto. Per gli inviti aggiungere il segreto `hookSecret`. Completare il test delle varianti su fixture o copie inattive. Conservare il percorso Vercel per i link già spediti durante la transizione.

L’azione Outlook usa l’output dello script notifica-accessi-commessa e il mittente Operations già configurato. I link brevi indicano una destinazione. L’app richiede comunque login e accesso alla commessa. L’automazione di invito e quella di ripresa restano spente fino al via libera. Per preflight, retry e casi ambigui consultare [DATABASE.md](DATABASE.md).
