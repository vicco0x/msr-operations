import { escapeHtml as html } from './event-details.js';
import { brandMark } from './operations-mark.js';

const styles = `
:root {
  color-scheme: light;
  --canvas: #f5f4f1;
  --panel: #fff;
  --ink: #20232a;
  --muted: #565c67;
  --line: #dedfdc;
  --nav: #191b21;
  --brand: #ac2438;
  --brand-hover: #86182a;
  --soft: #fbefef;
  --radius: 14px;
}
* { box-sizing: border-box }
body { margin: 0; background: var(--canvas); color: var(--ink); font: 400 1rem/1.5 system-ui, sans-serif }
a { color: inherit; text-underline-offset: .2em }
button, a { -webkit-tap-highlight-color: transparent }
:focus-visible { outline: 3px solid #1666b1; outline-offset: 3px }
h1, h2, h3, p { margin: 0 }
h1 { font-size: clamp(2.1rem, 5vw, 3.8rem); line-height: 1.02; letter-spacing: -.055em; overflow-wrap: anywhere }
h2 { font-size: 1.15rem; line-height: 1.25; letter-spacing: -.022em }
h3 { font-size: 1rem; line-height: 1.3; overflow-wrap: anywhere }
button { font: inherit; cursor: pointer }
.subtle { color: var(--muted) }
.brand { display: flex; align-items: center; gap: .7rem; color: #fff; text-decoration: none }
.mark { display: block; width: 6rem; height: auto; flex: none }
.brand-name { font-size: .85rem; font-weight: 720; letter-spacing: -.015em }
.skip { position: fixed; top: .75rem; left: .75rem; z-index: 4; padding: .6rem .9rem; background: #fff; transform: translateY(-180%) }
.skip:focus { transform: none }

.workspace { min-height: 100dvh; display: grid; grid-template-columns: 220px minmax(0, 1fr) }
.app-nav { position: sticky; top: 0; min-height: 100dvh; height: fit-content; display: flex; flex-direction: column; padding: 1.95rem 1.1rem 1.2rem; background: var(--nav); color: #fff }
.app-nav .brand { display: grid; justify-items: start; gap: .55rem; margin: 0 .55rem 2.2rem }
.app-nav .mark { width: 8rem }
.app-nav .brand-name { color: #c9cbd1 }
.event-link-shell .app-nav { position: static; min-height: 0; padding: .8rem 1rem }
.event-link-shell .app-nav .brand { display: flex; margin: 0 auto; justify-items: initial }
.event-link-shell .app-nav .mark { width: 6rem }
.app-nav nav { display: grid; gap: .4rem }
.nav-link, .logout-form button { min-height: 44px; display: flex; align-items: center; gap: .6rem; padding: .65rem .82rem; border-radius: 9px; font-size: .9rem; font-weight: 650; text-decoration: none }
.nav-link { background: #343039; box-shadow: inset 3px 0 #f47785 }
.logout-form { margin-top: auto; padding-top: 1.25rem }
.logout-form button { width: 100%; color: #f5f2f2; border: 1px solid #545662; background: transparent }
.logout-form button:hover { background: #30323a }
.app-main { width: min(100%, 1160px); margin-inline: auto; padding: clamp(1.3rem, 4vw, 3.7rem) clamp(1rem, 4vw, 3.5rem) 4rem }
.page-head { margin-bottom: clamp(1.25rem, 3vw, 2.15rem) }
.page-head h1 { max-width: 24ch }
.page-head .intro { color: var(--muted); margin-top: .65rem }
.hero-meta { display: flex; gap: .6rem 1rem; align-items: center; flex-wrap: wrap; margin-top: 1rem; color: var(--muted) }
.status { display: inline-flex; align-items: center; border-radius: 999px; padding: .26rem .65rem; background: var(--soft); color: #842136; font-size: .8rem; font-weight: 740 }
.back { display: inline-flex; align-items: center; min-height: 44px; color: var(--brand); margin-bottom: .65rem; font-size: .9rem; font-weight: 680; text-decoration: none }
.back:hover { text-decoration: underline }
.section-nav { display:flex; flex-wrap:wrap; gap:.45rem; margin-bottom:.9rem }
.section-nav a { display:inline-flex; align-items:center; min-height:44px; padding:.35rem .7rem; border:1px solid var(--line); border-radius:8px; background:var(--panel); font-size:.86rem; font-weight:690; text-decoration:none }
.section-nav a:hover { color:var(--brand); border-color:#b97884 }

.auth { min-height: 100dvh; display: grid; grid-template-columns: minmax(18rem, .9fr) minmax(0, 1.1fr) }
.auth-brand { position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; gap: 3rem; padding: clamp(1.5rem, 5vw, 5rem); background: #201d24; color: white; isolation: isolate }
.auth-brand::after { content: ""; position: absolute; z-index: -1; inset: 20% -35% -55% 0; pointer-events: none; background: repeating-linear-gradient(130deg, transparent 0 42px, #e06b8026 43px 44px, transparent 45px 68px), radial-gradient(ellipse at bottom right,#a12840 0%,transparent 66%); transform: rotate(-10deg) }
.auth-brand .mark { width: 9rem }
.auth-product { font-size: clamp(2.8rem, 6vw, 6rem); font-weight: 800; letter-spacing: -.075em; line-height: .96 }
.auth-product::before { content: ""; display: block; width: 2rem; height: 4px; background: #f47785; margin-bottom: 1rem }
.auth-main { align-self: center; width: min(100%, 34rem); margin-inline: auto; padding: clamp(1.3rem, 5vw, 3rem) }
.auth-panel { background: var(--panel); border: 1px solid var(--line); border-radius: 20px; padding: clamp(1.3rem, 4vw, 2.35rem); box-shadow: 0 12px 40px #27212b0b }
.auth-panel h1 { font-size: clamp(1.75rem, 4vw, 2.85rem) }
.auth-panel p { margin-top: .85rem; color: var(--muted); max-width: 37ch }
.auth-panel a { display: inline-flex; align-items: center; gap: .7rem; min-height: 48px; margin-top: 1.15rem; padding: .65rem .9rem; border-radius: 9px; background: var(--brand); color: #fff; font-weight: 700; text-decoration: none }
.auth-panel a:hover { background: var(--brand-hover) }
.ms-mark { display: inline-grid; grid-template-columns: repeat(2,7px); grid-template-rows: repeat(2,7px); gap: 2px }
.ms-mark i { background: currentColor }

.project-group + .project-group { margin-top: 2rem }
.project-group h2 { margin-bottom: .75rem }
.project-list, .files { list-style: none; padding: 0; margin: 0 }
.project-list { display: grid; gap: .7rem }
.project-link { display: grid; grid-template-columns: minmax(0,1fr) 24px; align-items: center; gap: .75rem; min-height: 64px; padding: 1rem 1.15rem; text-decoration: none; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius) }
.project-link:hover { border-color: #b97884; background: #fffafa }
.project-title { display: block; font-size: 1.12rem; line-height: 1.28; font-weight: 760; overflow-wrap: anywhere }
.project-link dl { margin-top: .65rem; grid-template-columns: repeat(3,minmax(0,1fr)) }
.project-link .detail { border-top: 0; padding: 0 }
.project-arrow { align-self: center; color: var(--brand); font-size: 1.3rem; text-align: center }
.empty { padding: clamp(1.15rem, 4vw, 2.2rem); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); color: var(--muted) }
.empty h2 { margin-bottom: .45rem; color: var(--ink) }

.event-schedule { margin-bottom: 1rem }
.event-schedule .card { border-left: 4px solid var(--brand) }
.event-schedule dl { grid-template-columns: repeat(auto-fit,minmax(min(100%, 155px),1fr)) }
.event-schedule dd { font-weight: 750 }
.flow { display: grid; gap: 1rem; align-items: start; grid-template-columns: minmax(0,1.15fr) minmax(0,1fr) }
.card { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: clamp(1rem, 2.4vw, 1.5rem); min-width: 0 }
.card h2 { margin-bottom: .85rem }
.card p { overflow-wrap: anywhere }
dl { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .25rem .9rem; margin: 0 }
.detail { min-width: 0; border-top: 1px solid var(--line); padding: .6rem 0 .45rem }
dt { font-size: .75rem; font-weight: 650; color: var(--muted) }
dd { font-size: .93rem; font-weight: 580; margin: .14rem 0 0; overflow-wrap: anywhere }
.block { padding: .8rem; border-radius: 10px; background: var(--canvas); min-width: 0 }
.block + .block { margin-top: .65rem }
.block h3 { margin-bottom: .5rem }
.links { display: flex; flex-wrap: wrap; gap: .55rem; margin-top: .8rem }
.links:empty { display: none }
.action { display: inline-flex; align-items: center; min-height: 44px; border: 1px solid #d5b9bf; border-radius: 9px; padding: .5rem .75rem; font-size: .88rem; font-weight: 680; color: var(--brand); text-decoration: none }
.action:hover { background: var(--soft) }
.files li + li { border-top: 1px solid var(--line) }
.files a { display: flex; justify-content: space-between; align-items: center; gap: .65rem; min-height: 48px; padding: .45rem 0; font-size: .93rem; font-weight: 620; text-decoration: none; overflow-wrap: anywhere }
.files a:hover { color: var(--brand) }
.files small { flex: none; color: var(--brand); font-weight: 680 }
.flycase { display:inline-flex; align-items:center; gap:.45rem; padding:.15rem .6rem; border:1px solid var(--flycase-line,#b9bbc2); border-radius:999px; background:var(--flycase-bg,#f1f1f4); color:var(--flycase-ink,#333541); font-weight:710 }
.flycase[data-color]::before { content:""; width:.55rem; height:.55rem; border-radius:50%; flex:none; background:var(--flycase-dot) }
.flycase[data-color="rosso"] { --flycase-bg:#fbe9ed; --flycase-ink:#8f1931; --flycase-line:#db9aa9; --flycase-dot:#ad2340 }
.flycase[data-color="verde"] { --flycase-bg:#e9f4ed; --flycase-ink:#245639; --flycase-line:#9dc9ac; --flycase-dot:#30784b }
.flycase[data-color="blu"] { --flycase-bg:#eaf1ff; --flycase-ink:#234477; --flycase-line:#a0b7df; --flycase-dot:#3464ab }
.flycase[data-color="giallo"] { --flycase-bg:#fff2d6; --flycase-ink:#634703; --flycase-line:#dec180; --flycase-dot:#967000 }

@media (max-width: 760px) {
  .workspace, .auth { grid-template-columns: minmax(0,1fr) }
  .app-nav { position: static; min-height: 0; height: auto; flex-direction: row; align-items: center; justify-content: space-between; gap: .65rem; padding: .55rem .85rem }
  .app-nav .brand { display: flex; align-items: center; margin: 0 }
  .app-nav .mark { width: 5rem }
  .app-nav .brand-name { font-size: .78rem }
  .app-nav nav { display: none }
  .logout-form { margin: 0; padding: 0 }
  .logout-form button { padding: .5rem .7rem }
  .auth-brand { gap: 1.1rem; min-height: 12rem; padding: 1.35rem }
  .auth-brand .mark { width: 7rem }
  .auth-product { font-size: clamp(2.65rem, 10vw, 4rem) }
  .auth-main { align-self: start }
  .flow { grid-template-columns: 1fr }
  .project-link dl { grid-template-columns: repeat(auto-fit,minmax(min(100%, 115px),1fr)); row-gap: .55rem }
}
@media (max-width: 420px) { .event-schedule dl { grid-template-columns: repeat(2,minmax(0,1fr)) } }
`;

function brand() {
  return '<img class="mark" src="' + brandMark + '" alt="Milano Show Rent">';
}

export function operationsPage(title, body = '', { event, workspace, login } = {}) {
  const titleText = String(title).trim();
  const heading = '<h1>' + html(titleText) + '</h1>';
  const position = [event?.['Venue Name'], event?.['Città']].filter(Boolean).map(html).join(' · ');
  const status = event?.Status ? '<span class="status">' + html(event.Status) + '</span>' : '';
  const metadata = status || position ? '<div class="hero-meta">' + status +
    (position ? '<span>' + position + '</span>' : '') + '</div>' : '';
  const signIn = login ? '<p>Accedi per consultare le tue commesse, i turni e i documenti di squadra.</p>' +
    '<a href="' + html(login) + '"><span class="ms-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Accedi con Microsoft</a>' : '';

  const content = workspace === 'event-link'
    ? '<div class="event-link-shell"><header class="app-nav"><div class="brand">' + brand() +
      '<span class="brand-name">Operations</span></div></header>' +
      '<main class="app-main"><header class="page-head">' + heading + metadata + '</header>' + body + '</main></div>'
    : workspace
    ? '<a href="#main" class="skip">Vai al contenuto</a><div class="workspace">' +
      '<header class="app-nav"><a class="brand" href="/operations">' + brand() + '<span class="brand-name">Operations</span></a>' +
      '<nav aria-label="Navigazione principale"><a class="nav-link" href="/operations"' +
      (workspace === 'projects' ? ' aria-current="page"' : '') + '>Le mie commesse</a></nav>' +
      '<form class="logout-form" action="/auth/logout" method="post"><button type="submit">Esci</button></form></header>' +
      '<main id="main" class="app-main"><header class="page-head">' + heading + metadata + '</header>' + body + '</main></div>'
    : '<div class="auth"><header class="auth-brand">' + brand() + '<div class="auth-product">Operations</div></header>' +
      '<main class="auth-main"><section class="auth-panel">' + heading + body + signIn + '</section></main></div>';

  return '<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    html(titleText) + ' | MSR Operations</title><style>' + styles + '</style></head><body>' + content + '</body></html>';
}
