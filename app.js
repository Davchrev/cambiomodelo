const $ = s => document.querySelector(s);
let data, editing;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value));
const fmt = value => isDate(value) ? new Date(value+'T00:00:00').toLocaleDateString('es-PE',{day:'2-digit',month:'short'}) : 'PENDIENTE';
const days = (start,end) => isDate(start) && isDate(end) ? Math.round((Date.parse(end)-Date.parse(start))/86400000) : '—';
const status = item => item.estado === 'no_aplica' ? 'NO APLICA' : item.estado === 'realizado' ? '<span class="realizado">✓ REALIZADO</span>' : item.fecha ? fmt(item.fecha) : 'PENDIENTE';
async function load(){ try { const response=await fetch('/api/datos'); const result=await response.json(); if(!response.ok) throw Error(result.error); data=result; render(); $('#message').textContent='Datos del archivo Excel actualizados.'; } catch(error) { $('#message').textContent='No se pudo leer el Excel: '+error.message; } }
function render(){
 const cases=data.casos, tasks=data.tareas;
 $('#casos').innerHTML=`<h2>Casos del proyecto</h2><div class="stats"><div class="stat">Casos<strong>${cases.length}</strong></div><div class="stat">ATMs<strong>${cases.reduce((a,c)=>a+c.atms,0)}</strong></div><div class="stat">Avance promedio<strong>${cases.some(c=>c.progreso === null) ? 'PENDIENTE' : Math.round(cases.reduce((a,c)=>a+c.progreso,0)/cases.length)+'%'}</strong></div></div><div class="panel"><table><thead><tr><th>CASO</th><th>ATMS</th><th>AVANCE</th><th>FIN PROGRAMADO</th><th>FIN REAL</th></tr></thead><tbody>${cases.map(c=>`<tr><td><strong>${esc(c.nombre)}</strong></td><td>${c.atms}</td><td>${c.progreso === null ? "PENDIENTE" : c.progreso+"%"}<div class="bar"><span style="width:${c.progreso ?? 0}%"></span></div></td><td>${fmt(c.fin_plan)}</td><td>${fmt(c.fin_real)}</td></tr>`).join('')}</tbody></table></div>`;
 let selected=$('#case-filter')?.value || String(cases[0].id); let filtered=tasks.filter(t=>String(t.caso_id)===selected);
 let starts=filtered.flatMap(t=>[t.inicio,t.fin]).filter(isDate).map(Date.parse); let min=Math.min(...starts), max=Math.max(...starts); let span=Math.max(86400000,max-min+86400000);
 $('#gantt').innerHTML=`<div class="toolbar"><h2>Gantt de actividades</h2><select id="case-filter">${cases.filter(c=>tasks.some(t=>t.caso_id===c.id)).map(c=>`<option value="${c.id}" ${selected===String(c.id)?'selected':''}>${esc(c.nombre)}</option>`).join('')}</select></div><div class="panel"><p class="muted">Fechas programadas · ${starts.length?fmt(new Date(min).toISOString().slice(0,10))+' — '+fmt(new Date(max).toISOString().slice(0,10)):'Sin actividades'}</p><table class="timeline"><thead><tr><th>ACTIVIDAD</th><th>RESPONSABLE</th><th>AVANCE</th><th>CRONOGRAMA</th></tr></thead><tbody>${filtered.map(t=>`<tr><td>${esc(t.actividad)}</td><td>${esc(t.responsable)}</td><td>${t.progreso === null ? "PENDIENTE" : t.progreso+"%"}</td><td><div class="track">${isDate(t.inicio)&&isDate(t.fin)?`<span title="${fmt(t.inicio)} — ${fmt(t.fin)}" style="left:${(Date.parse(t.inicio)-min)/span*100}%;width:${Math.max(0,(Date.parse(t.fin)-Date.parse(t.inicio)+86400000)/span*100)}%"></span>`:''}</div></td></tr>`).join('')}</tbody></table></div>`;
 $('#case-filter').onchange=render;

 const agencyGroups = new Map();
 cases.forEach(c => {
   if (!agencyGroups.has(c.agencia)) agencyGroups.set(c.agencia, []);
   agencyGroups.get(c.agencia).push(c);
 });
 const reportCases = [...agencyGroups.values()].flatMap(group =>
   group.map((item, index) => ({...item, first: index === 0, count: group.length}))
 );
 $('#reporte').innerHTML=`<div class="toolbar"><h2>Reporte gerencial</h2><button onclick="window.print()">Imprimir / PDF</button></div><div class="report-scroll"><div class="report"><table><colgroup><col class="name"><col class="atm"><col class="progress-col"><col><col><col><col class="spacer"><col><col><col><col><col><col><col class="spacer"><col><col><col><col class="spacer"><col class="comments"></colgroup><thead><tr><th class="dark" rowspan="2">SITE</th><th class="dark" rowspan="2">Cantidad<br>ATMS</th><th class="dark" rowspan="2">MODELO</th><th colspan="3">Tiempo de Ejecución</th><th class="spacer" rowspan="2"></th><th colspan="6">Seguimiento de actividades</th><th class="spacer" rowspan="2"></th><th colspan="3">Inoperatividad Cara a Cliente</th><th class="spacer" rowspan="2"></th><th rowspan="2">Comentario</th></tr><tr><th>INICIO</th><th>FIN</th><th>Cantidad<br>Días</th><th>Retiro de cajero</th><th>Instalación de nuevos cajeros</th><th>Área habilitada para clientes</th><th>Instalación de alarmas</th><th>Instalación de SW</th><th>Abastecimiento</th><th>Fecha<br>Desabastecimiento</th><th>Fecha<br>abastecimiento</th><th>Disponibilidad LE<br>Días</th></tr></thead><tbody>${reportCases.map((c, index)=>`${c.first && index > 0 ? '<tr class="agency-separator"><td colspan="19"></td></tr>' : ''}<tr>${c.first ? `<td class="site" rowspan="${c.count}">${esc(c.agencia)}</td><td rowspan="${c.count}">${c.count}</td>` : ''}<td class="model"><span class="atm-id">ATM ${esc(c.atm)}</span>${esc(c.modelo === undefined ? "REINICIA LA APP" : c.modelo || "SIN MODELO")}</td><td>${fmt(c.ejecucion_inicio)}</td><td>${fmt(c.ejecucion_fin)}</td><td>${days(c.ejecucion_inicio,c.ejecucion_fin)}</td><td class="spacer"></td><td>${status(c.hitos.retiro)}</td><td>${status(c.hitos.instalacion)}</td><td>${status(c.hitos.area)}</td><td>${status(c.hitos.alarmas)}</td><td>${status(c.hitos.software)}</td><td>${status(c.hitos.abastecimiento)}</td><td class="spacer"></td><td>${fmt(c.desabastecimiento)}</td><td>${fmt(c.abastecimiento)}</td><td>${days(c.desabastecimiento,c.abastecimiento)}</td><td class="spacer"></td><td class="comment-cell"><textarea aria-label="Comentario para ${esc(c.nombre)}" data-agencia="${esc(c.agencia)}" data-atm="${esc(c.atm)}" placeholder="">${esc(c.comentario)}</textarea><span class="comment-message" role="status"></span></td></tr>`).join('')}</tbody></table></div></div><p class="muted">Tiempo de ejecución usa el inicio de la primera actividad y el fin del abastecimiento. Los hitos usan las fechas reales del Excel.</p>`;

 document.querySelectorAll('.comment-cell textarea').forEach(textarea => {
   const message = document.querySelector('#message');
   const resize = () => {
     textarea.style.height = 'auto';
     textarea.style.height = Math.max(24, textarea.scrollHeight) + 'px';
   };
   resize();
   textarea.resizeComment = resize;
   let timer;
   let queue = Promise.resolve();
   const save = () => {
     clearTimeout(timer);
     const comment = textarea.value;
     message.textContent = 'Guardando…';
     queue = queue.catch(() => {}).then(async () => {
       const response = await fetch('/api/comentarios', {
         method: 'POST',
         headers: {'Content-Type': 'application/json'},
         body: JSON.stringify({agencia: textarea.dataset.agencia, atm: textarea.dataset.atm, comentario: comment})
       });
       const result = await response.json();
       if (!response.ok) throw new Error(result.error);
       if (textarea.value === comment) message.textContent = 'Guardado';
     }).catch(error => { message.textContent = 'Error al guardar: ' + error.message; });
   };
   textarea.addEventListener('input', () => {
     resize();
     const item = data.casos.find(c => c.agencia === textarea.dataset.agencia && c.atm === textarea.dataset.atm);
     if (item) item.comentario = textarea.value;
     message.textContent = 'Sin guardar';
     clearTimeout(timer);
     timer = setTimeout(save, 700);
   });
   textarea.addEventListener('blur', () => {
     if (timer) {
       clearTimeout(timer);
       timer = null;
       if (message.textContent === 'Sin guardar') save();
     }
   });
 });

}
document.querySelectorAll('nav button').forEach(button=>button.onclick=()=>{document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('active',x===button));document.querySelectorAll('main section').forEach(x=>x.hidden=x.id!==button.dataset.view); if(button.dataset.view==='reporte') document.querySelectorAll('.comment-cell textarea').forEach(field=>field.resizeComment());});
window.addEventListener('resize', () => { if (!document.querySelector('#reporte').hidden) document.querySelectorAll('.comment-cell textarea').forEach(field=>field.resizeComment()); });
load();
