const { operationsUrl } = input.config();
if (operationsUrl !== "https://milanoshowrent.it/operations") throw new Error("Configura operationsUrl per Aruba.");
const hookSecret = input.secret('hookSecret');
if (!hookSecret) throw new Error("Configura il segreto di produzione per gli inviti MSR.");
const response = await fetch(operationsUrl + "/hooks/invita", {
    method: "POST",
    redirect: "error",
    headers: {
        "Content-Type": "application/json",
        "X-Hook-Secret": hookSecret
    },
    body: JSON.stringify({ action: "retry_due" })
});
const { status, results } = await response.json();
if (!response.ok || status !== "completed") {
    throw new Error("Ripresa inviti: " + status);
}
output.set("esiti", results);
if (["service_unavailable", "review", "identity_conflict", "conflict", "invalid_email", "pending"].some(key => results[key])) {
    throw new Error("Controlla gli inviti sospesi nel registro.");
}
