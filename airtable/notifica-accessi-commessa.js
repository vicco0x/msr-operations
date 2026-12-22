const { projectId } = input.config();
const projects = base.getTable("tblIdSr8eujAaVaew");
const staff = base.getTable("tblyavHvuRMgheAtn");
const access = base.getTable("tbl9XH4MW3ZlEnoLU");
const origin = "https://msr-operations-entra.vercel.app";
const project = await projects.selectRecordAsync(projectId);

output.set("destinatari", []);
output.set("totale", 0);
for (const name of ["primaEmail", "primoId", "primaScheda", "primoRuolo", "primoMessaggio", "primoInvio", "primaImpronta"]) output.set(name, "");
if (!project) return;

const assigned = new Set((project.getCellValue("flduuVX2r4I87rxYh") || []).map(link => link.id));
const stored = JSON.parse(project.getCellValueAsString("fldI9NkYsgoCZyVgX") || "[]");
if (!Array.isArray(stored) || stored.some(id => typeof id !== "string")) {
    throw new Error("Registro assegnazioni non valido.");
}
const retained = stored.filter(id => assigned.has(id));
if (retained.length !== stored.length) {
    await projects.updateRecordAsync(projectId, {"fldI9NkYsgoCZyVgX": JSON.stringify(retained)});
}
const registered = await access.selectRecordsAsync({
    fields: ["Commessa ID", "Staff ID", "Ambito", "Stato invio", "Tecnici notifica"]
});
const technicianStatus = new Map();
const managerCoverage = new Map();
for (const row of registered.records) {
    if (row.getCellValueAsString("Commessa ID") !== projectId) continue;
    const state = row.getCellValueAsString("Stato invio");
    if (state !== "Riservato" && state !== "Inviato") continue;
    const person = row.getCellValueAsString("Staff ID");
    if (row.getCellValueAsString("Ambito") === "technician") {
        technicianStatus.set(person, state === "Inviato" ? state : technicianStatus.get(person) || state);
    }
    const coverage = managerCoverage.get(person) || new Set();
    const ids = JSON.parse(row.getCellValueAsString("Tecnici notifica") || "[]");
    if (!Array.isArray(ids) || ids.some(id => typeof id !== "string")) throw new Error("Registro Project Manager non valido.");
    ids.forEach(id => coverage.add(id));
    managerCoverage.set(person, coverage);
}
const already = new Set(retained);
const added = [...assigned].filter(id => !already.has(id) && technicianStatus.get(id) !== "Inviato");
const unsent = added.filter(id => !technicianStatus.has(id));
if (!added.length) return;

const managers = (project.getCellValue("fldZ7MldEscFUvPab") || []).map(link => link.id);
const people = await staff.selectRecordsAsync({ fields: ["fld7xNIId7ThDLqXc", "fldwTfE0HoSyxcam6", "fld3oBhc5uHvzmAkS"] });
const byId = new Map(people.records.map(person => [person.id, person]));
const contacts = new Map();
for (const id of new Set([...added, ...managers])) {
    const person = byId.get(id);
    const email = person?.getCellValueAsString("fldwTfE0HoSyxcam6").trim();
    if (person?.getCellValue("fld3oBhc5uHvzmAkS") !== true || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    contacts.set(id, email);
}
const title = project.getCellValueAsString("fldTqq8JH7aUedM62").trim() || "la commessa";
const recipients = [];
const emailSet = new Set();
for (const [ids, role] of [[unsent, "technician"], [managers, "manager"]]) {
    for (const id of ids) {
        const email = contacts.get(id);
        if (!email || emailSet.has(email.toLowerCase())) continue;
        const coverage = managerCoverage.get(id);
        const peopleToReport = role === "manager" ? added.filter(person => !coverage?.has(person)) : [];
        if (role === "manager" && !peopleToReport.length) continue;
        emailSet.add(email.toLowerCase());
        const names = peopleToReport.map(id => byId.get(id)?.getCellValueAsString("fld7xNIId7ThDLqXc")).filter(Boolean);
        const message = role === "technician"
            ? "Sei stato assegnato alla commessa " + title + "."
            : "Nuova assegnazione su " + title + (names.length ? ": " + names.join(", ") : "") + ".";
        recipients.push({ id, email, role, message, peopleToReport: role === "technician" && managers.includes(id) ? added : peopleToReport });
    }
}
const skipped = new Set([...added, ...managers].filter(id => !contacts.has(id))).size;
if (skipped) console.log("Staff inattivo o senza email valida: " + skipped);
if (!recipients.length) return;

const expiry = Math.floor(Date.now() / 1000) + 30 * 86400;
for (let offset = 0; offset < recipients.length; offset += 25) {
    const batch = recipients.slice(offset, offset + 25);
    const response = await fetch(origin + "/api/link-codes?count=" + batch.length, { method: "POST" });
    if (!response.ok) throw new Error("Generazione dei link non disponibile.");
    const { codes } = await response.json();
    if (!Array.isArray(codes) || codes.length !== batch.length || codes.some(item =>
        !/^[a-f0-9]{32}$/.test(item?.code || "") || !/^[a-f0-9]{64}$/.test(item?.hash || ""))) {
        throw new Error("Formato dei link non valido.");
    }
    const recordIds = await access.createRecordsAsync(batch.map((person, i) => ({ fields: {
        "Impronta": codes[i].hash,
        "Commessa ID": projectId,
        "Staff ID": person.id,
        "Ambito": person.role,
        "Scadenza Unix": expiry,
        "Stato invio": "Riservato",
        "Tecnici notifica": JSON.stringify(person.peopleToReport)
    }})));
    if (!Array.isArray(recordIds) || recordIds.length !== batch.length) throw new Error("Prenotazioni invio incomplete.");
    batch.forEach((person, i) => {
        person.link = origin + "/e/" + codes[i].code;
        person.invitationId = recordIds[i];
        person.fingerprint = codes[i].hash;
        delete person.peopleToReport;
    });
}
output.set("destinatari", recipients);
output.set("totale", recipients.length);
output.set("primaEmail", recipients[0].email);
output.set("primoId", recipients[0].id);
output.set("primaScheda", recipients[0].link);
output.set("primoRuolo", recipients[0].role);
output.set("primoMessaggio", recipients[0].message);
output.set("primoInvio", recipients[0].invitationId);
output.set("primaImpronta", recipients[0].fingerprint);
