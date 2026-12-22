// Scheduled trigger: hourly. Configure hookUrl and the secret hookSecret.
const { hookUrl } = input.config();
const response = await fetch(hookUrl, {
    method: "POST",
    headers: {
        "Content-Type": "application/json",
        "X-Hook-Secret": input.secret.hookSecret
    },
    body: JSON.stringify({ action: "retry_due" })
});
const { status, results } = await response.json();
if (!response.ok || status !== "completed") {
    throw new Error("Ripresa inviti: " + status);
}
output.set("esiti", results);
if (results.service_unavailable) throw new Error("Alcuni inviti non sono stati elaborati.");
