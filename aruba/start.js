const root=document.querySelector('#content');
const data=JSON.parse(root.dataset.view);
if(data.event){
  const f=data.event.fields;
  document.querySelector('.nav-link').removeAttribute('aria-current');
  document.querySelector('.page-head').insertAdjacentHTML('beforeend','<div class="hero-meta"><span class="status">'+
    escapeHtml(statusText(f.Status))+'</span><span class="place">'+escapeHtml([f['Venue Name'],f['Città']].filter(Boolean).join(' · '))+
    '</span>'+externalLink('Apri la mappa', f['Venue Map URL'])+'</div>');
  root.innerHTML=renderEventBody(data.event,data);
}else root.innerHTML=await renderProjectList(data.shifts,data.projects);
window.addEventListener('pagehide',()=>{document.body.hidden=true});
window.addEventListener('pageshow',e=>{if(e.persisted) location.reload()});
