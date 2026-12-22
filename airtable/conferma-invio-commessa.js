const { invitationId, fingerprint } = input.config();
const access = base.getTable("tbl9XH4MW3ZlEnoLU");
if (!/^rec[A-Za-z0-9]{14}$/.test(invitationId ?? "") || !/^[a-f0-9]{64}$/.test(fingerprint ?? "")) {
    throw new Error("Identificativo della conferma non valido.");
}
const row = await access.selectRecordAsync(invitationId);
if (!row || row.getCellValueAsString("Impronta") !== fingerprint) {
    throw new Error("Il record di conferma non corrisponde al link inviato.");
}
const current = row.getCellValueAsString("Stato invio");
if (current === "Inviato") return;
if (current !== "Riservato") throw new Error("Stato della conferma inatteso.");
await access.updateRecordAsync(invitationId, { "Stato invio": "Inviato" });
