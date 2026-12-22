// Inputs: recordId from the Staff trigger, hookUrl from configuration.
// Secret: hookSecret, stored in the automation's secret inputs.
const { recordId, hookUrl } = input.config();
const response = await fetch(hookUrl, {
    method: "POST",
    headers: {
        "Content-Type": "application/json",
        "X-Hook-Secret": input.secret.hookSecret
    },
    body: JSON.stringify({ recordId })
});
const { status } = await response.json();
output.set("statoInvito", status);
if (!response.ok || ["review", "identity_conflict", "conflict"].includes(status)) {
    throw new Error("Invito freelance: " + status);
}
