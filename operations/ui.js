// Recheck current permissions when restoring a protected page from browser history.
window.addEventListener('pagehide', event => {
  if (event.persisted) document.body.hidden = true;
});
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
