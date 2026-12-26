import {readFileSync,writeFileSync} from 'node:fs';
import {operationsPage} from '../entra-vercel/lib/operations-layout.js';
const source=readFileSync('entra-vercel/lib/event-details.js','utf8');
const out='applicazione/';
const shell=operationsPage('TITLE','CONTENT',{workspace:'projects'});
writeFileSync(out+'style.css',shell.split('<style>')[1].split('</style>')[0]);
for(const [page,html] of Object.entries({workspace:shell,login:operationsPage('TITLE','CONTENT')})){
  writeFileSync(out+'private/'+page+'.php','<?php return '+JSON.stringify(html
    .replace(/<style>[^]*?<\/style>/,'<link rel="stylesheet" href="/style.css">')
    .replaceAll('="/','="/applicazione/')).replaceAll('$','\\$')+';\n');
}
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));
const render=slice('export const escapeHtml','const tables')+
  slice('function httpsUrl','export function downloadUrl')+
  source.slice(source.indexOf('function humanDate'))
   .replace('airtable, projects, staffId','shifts, projects')
   .replace("eventRole(project, staffId) === 'manager'","project.manager")
   .replace('await personalShifts(airtable, projects.map(project => project.id), staffId)','shifts')
   .replace('f[\'File squadra\'].filter(file => downloadUrl(event, file?.id))',"f['File squadra']")
   .replaceAll('href="/operations','href="/applicazione/operations');
writeFileSync(out+'ui.js',render+readFileSync('aruba/start.js','utf8'));
