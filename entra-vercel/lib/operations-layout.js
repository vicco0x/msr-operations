import { createHash } from 'node:crypto';
import { escapeHtml as html, statusText, externalLink } from './event-details.js';
import { brandMark } from './operations-mark.js';

const styles = `
:root {
  color-scheme: light;
  --canvas: #f5f5f7;
  --panel: #fff;
  --ink: #20232a;
  --muted: #565c67;
  --line: #dedfdc;
  --nav: #191b21;
  --brand: #ac2438;
  --brand-hover: #86182a;
  --soft: #fbefef;
  --radius: 16px;
}
* { box-sizing: border-box }
body { margin: 0; background: var(--canvas); color: var(--ink); font: 400 1rem/1.5 system-ui, sans-serif }
a { color: inherit; text-underline-offset: .2em }
button, a { -webkit-tap-highlight-color: transparent }
:focus-visible { outline: 3px solid #1666b1; outline-offset: 3px }
h1, h2, h3, p { margin: 0 }
h1 { font-size: clamp(1.95rem, 4vw, 3rem); line-height: 1.1; letter-spacing: -.04em; overflow-wrap: anywhere }
h2 { font-size: 1.15rem; line-height: 1.25; letter-spacing: -.022em }
h3 { font-size: 1rem; line-height: 1.3; overflow-wrap: anywhere }
button { font: inherit; cursor: pointer }
.brand { display: flex; align-items: center; gap: .7rem; color: #fff; text-decoration: none }
.mark { display: block; width: 6rem; height: auto; flex: none }
.brand-name { font-size: .85rem; font-weight: 720; letter-spacing: -.015em }
.skip { position: fixed; top: .75rem; left: .75rem; z-index: 4; padding: .6rem .9rem; background: #fff; transform: translateY(-180%) }
.skip:focus { transform: none }

.app-nav { background: var(--nav); color: white }
.nav-inner, .app-main { width: min(100% - 3rem, 1112px); margin-inline: auto }
.nav-inner { display: flex; gap: 1.4rem; align-items: center; padding-block: .9rem }
.app-nav .brand { margin-right: auto }
.app-nav .brand-name { padding-left: 1rem; border-left: 1px solid #525560; letter-spacing: .01em }
.nav-link, .logout-form button { min-height: 44px; display: flex; align-items: center; padding: .5rem 1rem; border-radius: 9px; font-size: .9rem; font-weight: 650; color: white; text-decoration: none }
.nav-link:hover, .logout-form button:hover { background: #373943 }
.logout-form button { border: 1px solid #676976; background: transparent }
.app-nav :focus-visible { outline-color: #ff91a0 }
.app-main { padding: clamp(1.5rem, 4vw, 3rem) 0 4rem }
.page-head { margin-bottom: 1.7rem }
.page-head h1 { max-width: 32ch; text-wrap: balance }
.hero-meta { display: flex; gap: .65rem 1rem; align-items: center; flex-wrap: wrap; margin-top: .9rem; color: var(--muted); overflow-wrap: anywhere }
.hero-meta .action { margin-left: auto; background: var(--brand); color: white; border: 0 }
.hero-meta .action:hover { background: var(--brand-hover) }
.status { display: inline-flex; align-items: center; gap: .45rem; border-radius: 6px; padding: .25rem .55rem; background: #e6e7eb; color: #454956; font-size: .84rem; font-weight: 680 }
.status[data-active] { background: #e1f1e8; color: #176140 }
.status[data-active]::before { content: ""; height: .45rem; width: .45rem; background: #248a52; border-radius: 50% }
.section-nav { display: flex; flex-wrap: wrap; column-gap: 1.2rem; margin-bottom: 1.1rem; border-bottom: 1px solid #d5d6dc }
.section-nav a { display: inline-flex; align-items: center; min-height: 44px; padding: .3rem .1rem; color: #4d505d; font-size: .9rem; font-weight: 660; text-decoration: none; border-bottom: 2px solid transparent }
.section-nav a:hover, .section-nav a:focus-visible { color: var(--brand); border-color: var(--brand) }
.card { scroll-margin-top: 1rem }
.card:target { outline: 2px solid var(--brand) }
.auth { min-height: 100dvh; display: grid; grid-template-columns: minmax(18rem, .9fr) minmax(0, 1.1fr) }
.auth-brand { position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between; gap: 3rem; padding: clamp(1.5rem, 5vw, 5rem); background: #201d24; color: white; isolation: isolate }
.auth-brand::after { content: ""; position: absolute; z-index: -1; inset: 20% -35% -55% 0; pointer-events: none; background: repeating-linear-gradient(130deg, transparent 0 42px, #e06b8026 43px 44px, transparent 45px 68px), radial-gradient(ellipse at bottom right,#a12840 0%,transparent 66%); transform: rotate(-10deg) }
.auth-brand .mark { width: 9rem }
.auth-product { font-size: clamp(2.6rem, 5.5vw, 5.6rem); font-weight: 800; letter-spacing: -.045em; line-height: .96 }
.auth-product::before { content: ""; display: block; width: 2rem; height: 4px; background: #f47785; margin-bottom: 1rem }
.auth-main { align-self: center; width: min(100%, 34rem); margin-inline: auto; padding: clamp(1.3rem, 5vw, 3rem) }
.auth-panel { background: var(--panel); border: 1px solid var(--line); border-radius: 20px; padding: clamp(1.3rem, 4vw, 2.35rem); box-shadow: 0 12px 40px #27212b0b }
.auth-panel h1 { font-size: clamp(1.65rem, 3vw, 2.45rem) }
.auth-panel p { margin-top: .85rem; color: var(--muted); max-width: 38ch }
.auth-panel a { display: flex; justify-content: center; align-items: center; gap: .7rem; min-height: 48px; margin-top: 1.15rem; padding: .65rem .9rem; border-radius: 9px; background: var(--brand); color: #fff; font-weight: 700; text-decoration: none }
.auth-panel a:hover { background: var(--brand-hover) }
.ms-mark { display: inline-grid; grid-template-columns: repeat(2,7px); grid-template-rows: repeat(2,7px); gap: 2px }
.ms-mark i { background: currentColor }

.project-group + .project-group { margin-top: 2rem }
.project-group h2 { margin-bottom: .75rem }
.project-list, .files { list-style: none; padding: 0; margin: 0 }
.project-list { display: grid; gap: .7rem }
.project-link { display: grid; grid-template-columns: minmax(0,1fr) 24px; align-items: center; gap: .75rem; min-height: 64px; padding: 1.25rem 1.4rem; text-decoration: none; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius) }
.project-link:hover { border-color: #b97884; background: #fffafa }
.project-title { display: block; font-size: 1.12rem; line-height: 1.28; font-weight: 760; overflow-wrap: anywhere }
.project-link dl { margin-top: .65rem; grid-template-columns: repeat(3,minmax(0,1fr)) }
.project-link .detail { border-top: 0; padding: 0 }
.project-arrow { align-self: center; color: var(--brand); font-size: 1.3rem; text-align: center }
.empty { padding: clamp(1.15rem, 4vw, 2.2rem); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); color: var(--muted) }
.empty h2 { margin-bottom: .45rem; color: var(--ink) }

.event-schedule { margin-bottom: 1rem }
.event-schedule .card { border-top: 3px solid var(--brand) }
.event-schedule dt { font-weight: 600 }
.event-schedule .detail { border-top: 0; padding-block: 0 }
.event-schedule .detail + .detail { padding-left: .95rem; border-left: 1px solid var(--line) }
.event-schedule dl { grid-template-columns: repeat(auto-fit,minmax(min(100%, 166px),1fr)); row-gap: 1rem }
.event-schedule dd { font-weight: 750 }
.flow { display: grid; gap: 1rem; align-items: start; grid-template-columns: repeat(2, minmax(0,1fr)) }
.flow:has(> :only-child) { grid-template-columns: minmax(0,1fr) }
.flow > div { display: grid; gap: 1rem; min-width: 0 }
.card { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: clamp(1rem, 2.4vw, 1.5rem); min-width: 0 }
.card h2 { margin-bottom: 1rem }
.card p { overflow-wrap: anywhere }
dl { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .4rem 1rem; margin: 0 }
.detail { min-width: 0; border-top: 1px solid var(--line); padding: .6rem 0 .45rem }
dt { font-size: .8rem; font-weight: 650; color: var(--muted) }
dd { text-wrap: balance; font-size: .93rem; font-weight: 580; margin: .14rem 0 0; overflow-wrap: anywhere }
.block { min-width: 0 }
.block + .block { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--line) }
.block h3 { margin-bottom: .5rem }
.links { display: flex; flex-wrap: wrap; gap: .55rem; margin-top: .8rem }
.links:empty { display: none }
.action { display: inline-flex; align-items: center; min-height: 44px; border: 1px solid #d5b9bf; border-radius: 9px; padding: .5rem .75rem; font-size: .88rem; font-weight: 680; color: var(--brand); text-decoration: none }
.action:hover { background: var(--soft) }
.files li + li { border-top: 1px solid var(--line) }
.files a { display: flex; justify-content: space-between; align-items: center; gap: .65rem; min-height: 48px; padding: .45rem 0; font-size: .93rem; font-weight: 620; text-decoration: none; overflow-wrap: anywhere }
.files a:hover { color: var(--brand) }
.files small { flex: none; font-size: .87rem; color: var(--brand); font-weight: 680 }
.flycase { max-width:100%; display:inline-flex; align-items:center; gap:.45rem; padding:.15rem .6rem; border:1px solid var(--flycase-line,#b9bbc2); border-radius:999px; background:var(--flycase-bg,#f1f1f4); color:var(--flycase-ink,#333541); font-weight:710 }
.flycase[data-color]::before { content:""; width:.55rem; height:.55rem; border-radius:50%; flex:none; background:var(--flycase-dot) }
.flycase[data-color="rosso"] { --flycase-bg:#fbe9ed; --flycase-ink:#8f1931; --flycase-line:#db9aa9; --flycase-dot:#ad2340 }
.flycase[data-color="verde"] { --flycase-bg:#e9f4ed; --flycase-ink:#245639; --flycase-line:#9dc9ac; --flycase-dot:#30784b }
.flycase[data-color="blu"] { --flycase-bg:#eaf1ff; --flycase-ink:#234477; --flycase-line:#a0b7df; --flycase-dot:#3464ab }
.flycase[data-color="giallo"] { --flycase-bg:#fff2d6; --flycase-ink:#634703; --flycase-line:#dec180; --flycase-dot:#967000 }

@media (max-width: 760px) {
  .nav-inner, .app-main { width: min(100% - 2rem, 37rem) }
  .nav-inner { gap: .5rem; padding-block: .6rem }
  .app-nav .mark { width: 4.7rem }
  .app-nav .brand-name { display: none }
  .nav-link, .logout-form button { padding: .5rem .65rem; font-size: .86rem }
  .page-head { margin-bottom: 1rem }
  .section-nav { column-gap: 1rem }
  .section-nav a { font-size: .85rem }
  .hero-meta { gap: .65rem; font-size: .9rem }
  .hero-meta .action { margin-left: 0; font-size: .85rem }
  .hero-meta .place { width: 100%; order: -1 }
  .event-schedule dl { grid-template-columns: repeat(2, minmax(0,1fr)) }
  .event-schedule .detail + .detail { padding-left: 0; border-left: none }
  .event-schedule .detail:first-child:nth-last-child(odd) { grid-column: 1 / -1 }
  .auth { grid-template-columns: minmax(0,1fr); grid-template-rows: auto 1fr }
  .auth-brand { gap: 2.25rem; padding: 1.6rem 1.3rem 1.8rem }
  .auth-brand .mark { width: 6.5rem }
  .auth-product { font-size: clamp(2.4rem, 10vw, 3.3rem) }
  .auth-main { align-self: start; padding: 1.4rem 1rem }
  .flow { grid-template-columns: minmax(0,1fr) }
  .project-link { padding: 1rem; gap: .25rem }
  .project-link dl { grid-template-columns: 1fr; gap: .3rem }
  .project-link .detail { display: grid; grid-template-columns: 3.2rem 1fr; align-items: baseline }
  .project-link dd { font-size: .89rem }
}
@media (max-width: 370px) {
  .nav-inner, .app-main { width: calc(100% - 1.5rem) }
  .section-nav { column-gap: .6rem }
  .nav-link { padding-inline: .25rem }
  .auth-panel { padding: 1rem }
  .auth-panel a { font-size: .9rem }
  .event-schedule dl, .block dl { grid-template-columns: minmax(0,1fr) }
}
@media (forced-colors: active) {
  a { text-decoration: underline }
}
`;

export const styleHash = createHash('sha256').update(styles).digest('base64');

function brand() {
  return '<img class="mark" src="' + brandMark + '" alt="Milano Show Rent">';
}

function eventMeta(event) {
  if (!event) return '';
  const position = [event['Venue Name'], event['Città']].filter(Boolean).map(html).join(' · ');
  const state = statusText(event.Status);
  const active = ['Confermato', 'In corso', 'In preparazione'].includes(state);
  const status = state ? '<span class="status"' + (active ? ' data-active' : '') + '>' + html(state) + '</span>' : '';
  const map = externalLink('Apri la mappa', event['Venue Map URL']);
  if (!position && !status && !map) return '';
  return '<div class="hero-meta">' + status + (position ? '<span class="place">' + position + '</span>' : '') + map + '</div>';
}

function authPanel(title, body, login) {
  if (login) {
    return '<p>Usa l’indirizzo con cui sei stato registrato in Milano Show Rent.</p>' +
      '<a href="' + html(login) + '"><span class="ms-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Accedi con Microsoft</a>';
  }
  if (body) return body;
  if (title === 'Accesso Operations non attivo') {
    return '<p>Verifica di aver scelto l’account invitato. Se il problema continua, contatta il responsabile della commessa.</p>' +
      '<a href="/auth/login">Cambia account</a>';
  }
  if (title.includes('temporaneamente')) {
    return '<p>Attendi 30 secondi e ricarica la pagina.</p><a href="/operations">Torna alle commesse</a>';
  }
  return '<p>Puoi consultare le tue assegnazioni dalla pagina principale.</p><a href="/operations">Le mie commesse</a>';
}

export function operationsPage(title, body = '', { event, workspace, login } = {}) {
  const titleText = String(title).trim();
  const heading = '<h1>' + html(titleText) + '</h1>';
  const content = workspace
    ? '<a href="#main" class="skip">Vai al contenuto</a><div class="workspace">' +
      '<header class="app-nav"><div class="nav-inner"><a class="brand" href="/operations">' + brand() +
      '<span class="brand-name">Operations</span></a>' +
      '<nav aria-label="Navigazione principale"><a class="nav-link" href="/operations"' +
      (workspace === 'projects' ? ' aria-current="page"' : '') + '>Le mie commesse</a></nav>' +
      '<form class="logout-form" action="/auth/logout" method="post"><button type="submit">Esci</button></form></div></header>' +
      '<main id="main" class="app-main"><header class="page-head">' + heading + eventMeta(event) + '</header>' + body + '</main></div>'
    : '<div class="auth"><header class="auth-brand">' + brand() + '<div class="auth-product">Operations</div></header>' +
      '<main class="auth-main"><section class="auth-panel">' + heading + authPanel(title, body, login) + '</section></main></div>';

  return '<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="theme-color" content="#191b21"><title>' + html(titleText) +
    ' | MSR Operations</title><style>' + styles + '</style></head><body>' + content + '</body></html>';
}
