import {writeFileSync} from 'node:fs';
import {operationsPage} from '../entra-vercel/lib/operations-layout.js';
const out='operations/';
const shell=operationsPage('TITLE','CONTENT',{workspace:'projects'});
for(const [page,html] of Object.entries({workspace:shell,login:operationsPage('TITLE','CONTENT')})){
  writeFileSync(out+'private/'+page+'.php','<?php return '+JSON.stringify(html
    .replace(/<style>[^]*?<\/style>/,'<link rel="stylesheet" href="STYLE_URL"><link rel="manifest" href="MANIFEST_URL"><link rel="icon" href="ICON_URL">')
    .replace('</h1></header>', '</h1>EVENT_META</header>')
    .replaceAll('="/operations"', '="MSR_ROOT/"')
    .replaceAll('="/auth/', '="MSR_ROOT/auth/')).replaceAll('$','\\$')+';\n');
}
