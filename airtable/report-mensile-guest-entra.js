// Scheduled trigger: first day of each month, Europe/Rome.
// This action prepares the report. Sending, when enabled, is a separate Outlook action.
const { tenantId } = input.config();
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
if (!uuid.test(tenantId ?? "")) throw new Error("Tenant MSR non configurato.");

const fields = [
    "Name", "Email", "Employment Type", "Active", "entra_tid", "entra_oid",
    "Rimosso da Entra", "Data disattivazione"
];
const { records } = await base.getTable("Staff").selectRecordsAsync({ fields });
const text = (record, field) => record.getCellValueAsString(field).replace(/\s+/g, " ").trim();
function disabledOn(record) {
    const value = record.getCellValue("Data disattivazione");
    if (!value) return "Data non registrata";
    const date = new Date(value);
    return Number.isFinite(date.getTime())
        ? date.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })
        : text(record, "Data disattivazione");
}
const guests = records
    .filter(record =>
        text(record, "Employment Type") === "Freelance" &&
        !record.getCellValue("Active") &&
        !record.getCellValue("Rimosso da Entra") &&
        text(record, "entra_tid").toLowerCase() === tenantId.toLowerCase() &&
        uuid.test(text(record, "entra_oid"))
    )
    .sort((a, b) => text(a, "Name").localeCompare(text(b, "Name"), "it"));

output.set("shouldSend", guests.length > 0);
output.set("guestCount", guests.length);
output.set("subject", guests.length ? "MSR Operations · Guest da verificare in Entra" : "");
output.set("body", guests.length ? [
    "Ciao Matteo,",
    "",
    "Questi freelance sono inattivi in Staff e risultano ancora da rimuovere da Entra.",
    "Verifica ogni account nel tenant MSR prima della rimozione, poi spunta «Rimosso da Entra» in Airtable.",
    "",
    ...guests.map(record => [
        text(record, "Name") || record.id, text(record, "Email") || "Email assente",
        disabledOn(record), text(record, "entra_oid")
    ].join(" | ")),
    "",
    "Utenti Microsoft Entra: https://entra.microsoft.com/#view/Microsoft_AAD_UsersAndTenants/UserManagementMenuBlade/~/AllUsers"
].join("\n") : "");
