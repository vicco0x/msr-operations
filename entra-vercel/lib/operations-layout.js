import { escapeHtml as html } from './event-details.js';
import { brandMark } from './operations-mark.js';

const styles = `
:root{color-scheme:dark;--ink:#f4f3f5;--muted:#bcbac3;--line:#34343e;--paper:#0e0e11;--surface:#19191f;--inset:#121216;--red:#f33c50;--accent:#ff8c99;--wide:72rem}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:1.25rem}
body{margin:0;background:var(--paper);color:var(--ink);font:400 1rem/1.55 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
a{color:var(--accent);text-underline-offset:.2em}a:focus-visible,button:focus-visible{outline:3px solid #f75c68;outline-offset:3px}
.top{background:#000;color:var(--ink);border-top:3px solid var(--red)}
.wrap{width:min(calc(100% - 3rem),var(--wide));margin-inline:auto}
.topline{display:flex;align-items:center;gap:.8rem;min-height:4.65rem}
.mark{width:8rem;height:auto;display:block;flex:none}
.wordmark{border-left:1px solid #45434b;margin-left:.2rem;padding-left:.9rem;font-size:.84rem;font-weight:700;color:#d5d3dc;letter-spacing:.02em}
.hero{position:relative;isolation:isolate;overflow:hidden;background:#131317;color:white;border-top:1px solid #2c2b33}
.hero:after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(ellipse at 98% 20%,#471620 0%,transparent 56%),repeating-linear-gradient(130deg,transparent 0 42px,#ffffff10 43px 44px,transparent 45px 64px);mask-image:linear-gradient(90deg,transparent 16%,#000 85%)}
.hero-inner{padding:clamp(2rem,6vw,4.2rem) 0}
.hero h1{margin:0;max-width:18ch;font-size:clamp(2rem,6.4vw,4.7rem);font-weight:850;letter-spacing:-.055em;line-height:1.02;overflow-wrap:anywhere;text-wrap:balance}
.hero h1:before{display:block;content:"";height:4px;width:3rem;margin-bottom:1.1rem;background:#ef3949}
.hero-meta{display:flex;gap:.5rem .85rem;align-items:center;flex-wrap:wrap;margin:1.2rem 0 0;color:#e3e3e7;font-size:.94rem}
.status{background:#ffffff18;border:1px solid #ffffff35;padding:.32rem .62rem;border-radius:.28rem;font-size:.8rem;font-weight:700;color:white;margin-right:.15rem}
main{padding-top:1.7rem;padding-bottom:3rem}
.back{margin:0 0 1.15rem;font-size:.91rem}
.flow{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,.92fr);align-items:start;gap:1.1rem}
.column{display:grid;gap:1.1rem;min-width:0}
.card{background:var(--surface);border:1px solid var(--line);border-radius:.7rem;padding:clamp(1rem,3vw,1.55rem);box-shadow:0 5px 16px #0003;min-width:0}
.card h2{display:flex;align-items:baseline;gap:.6rem;font-size:1.13rem;line-height:1.24;letter-spacing:-.015em;margin:0 0 .95rem;font-weight:790}
.card h2:before{content:"";width:.22rem;height:.85rem;background:var(--red);border-radius:.2rem;flex:none}
.card p{margin:.5rem 0 0;overflow-wrap:anywhere}.subtle{color:var(--muted)}
dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.25rem .9rem;margin:0}
.detail{min-width:0;border-top:1px solid var(--line);padding:.55rem 0 .45rem}
dt{font-size:.75rem;font-weight:670;color:var(--muted);line-height:1.32}
dd{font-size:.94rem;font-weight:570;margin:.18rem 0 0;overflow-wrap:anywhere}
.flycase{display:inline-flex;align-items:center;gap:.45rem;border:1px solid var(--badge-border,#4a4b56);border-radius:1rem;padding:.19rem .62rem;background:var(--badge-bg,#23242d);color:var(--badge-text,#ececf1);font-size:.82rem;font-weight:720;line-height:1.35}
.flycase[data-color]:before{content:"";flex:none;width:.65rem;height:.65rem;border-radius:50%;background:var(--badge-dot);box-shadow:0 0 0 1px var(--badge-border)}
.flycase[data-color="rosso"]{--badge-bg:#361820;--badge-text:#ffb1ba;--badge-border:#783244;--badge-dot:#ff6274}
.flycase[data-color="verde"]{--badge-bg:#162b22;--badge-text:#a7e7be;--badge-border:#345f46;--badge-dot:#72d898}
.flycase[data-color="blu"]{--badge-bg:#19283d;--badge-text:#b5d3ff;--badge-border:#3b5f8c;--badge-dot:#7eb3ff}
.flycase[data-color="giallo"]{--badge-bg:#302718;--badge-text:#ffe0a0;--badge-border:#69512d;--badge-dot:#ffc45b}

.block{padding:.75rem .85rem;border:1px solid var(--line);border-radius:.45rem;background:var(--inset)}
.block+.block{margin-top:.7rem}.block h3{margin:0 0 .35rem;font-size:.98rem;line-height:1.35;overflow-wrap:anywhere}
.links{display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.7rem}.links:empty{display:none}
.action{display:inline-flex;align-items:center;gap:.4rem;border:1px solid #743545;border-radius:.35rem;background:#331820;color:var(--accent);text-decoration:none;padding:.48rem .7rem;font-size:.86rem;font-weight:720}
.action:hover{background:#48212c}
.files{list-style:none;padding:0;margin:0}.files li+li{border-top:1px solid var(--line)}
.files a{display:flex;justify-content:space-between;align-items:center;gap:.8rem;padding:.68rem 0;color:var(--ink);font-weight:650;text-decoration:none;overflow-wrap:anywhere}
.files a:hover{color:var(--accent)}.files small{flex:none;color:var(--accent);font-weight:730}
.simple{max-width:40rem}.simple form{margin-top:1rem}
button{color:#fff;background:#aa2034;border:0;border-radius:.35rem;padding:.55rem .85rem;font:inherit;font-weight:680;cursor:pointer}
@media(max-width:46rem){.wrap{width:min(calc(100% - 1.55rem),var(--wide))}.flow{grid-template-columns:minmax(0,1fr);gap:.8rem}.column{display:contents}.card{padding:1rem}.topline{min-height:3.8rem}.mark{width:6.5rem}main{padding-top:1rem}.hero-inner{padding:1.9rem 0 1.65rem}.hero h1{max-width:none}.hero-meta{margin-top:.85rem}}
@media(max-width:24rem){dl{grid-template-columns:minmax(0,1fr)}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;

export function operationsPage(title, body = '', { event } = {}) {
  const titleText = String(title).trim();
  const status = event?.Status ? '<span class="status">' + html(event.Status) + '</span>' : '';
  const position = [event?.['Venue Name'], event?.['Città']].filter(Boolean).map(html).join(' · ');
  const metadata = status || position ? '<div class="hero-meta">' + status +
    (position ? '<span>' + position + '</span>' : '') + '</div>' : '';
  return '<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    html(titleText) + ' | MSR Operations</title><style>' + styles + '</style></head><body>' +
    '<header class="top"><div class="wrap topline"><img class="mark" src="' + brandMark +
    '" width="130" height="50" alt="Milano Show Rent"><span class="wordmark">Operations</span></div></header>' +
    '<div class="hero"><div class="wrap hero-inner"><h1>' + html(titleText) + '</h1>' + metadata + '</div></div>' +
    '<main class="wrap' + (event ? '' : ' simple') + '">' + body + '</main></body></html>';
}
