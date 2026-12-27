const { operationsUrl } = input.config();
if (operationsUrl !== "https://milanoshowrent.it/operations") throw new Error("Configura operationsUrl per Aruba.");
const hookSecret = input.secret('hookSecret');
if (!hookSecret) throw new Error("Configura il segreto di produzione per gli inviti MSR.");
const { recordId } = input.config();
const response = await fetch(operationsUrl + "/hooks/invita", {
    method: "POST",
    redirect: "error",
    headers: {
        "Content-Type": "application/json",
        "X-Hook-Secret": hookSecret
    },
    body: JSON.stringify({ recordId })
});
const { status } = await response.json();
output.set("statoInvito", status);
if (!response.ok || !["invited", "already_linked", "retry", "sync_pending", "not_eligible"].includes(status)) {
    throw new Error("Invito freelance: " + status);
}
