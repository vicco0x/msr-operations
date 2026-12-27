# Checklist per il rilascio

- [ ] Approvare RC, commit, checksum e percorso di rollback.
- [ ] Validare PHP, Apache, HTTPS, sessioni e compatibilità dei percorsi con WordPress.
- [ ] Verificare 403 sulla directory privata prima di caricare i segreti.
- [ ] Installare solo sullo schema MySQL dedicato e configurare il file PHP privato.
- [ ] Registrare il callback Aruba mantenendo quello Vercel e definire rinnovo certificati.
- [ ] Collaudare interno e guest, revoca con sessione attiva, allegati e logout sul dominio.
- [ ] Misurare latenza e concorrenza con Airtable e verificare accessibilità su dispositivi fisici.
- [ ] Fare il preflight del webhook con inviti spenti.
- [ ] Approvare a parte il primo invito reale, il nuovo link Outlook e l’attivazione automatica.
