"use strict";

// ───────────── Configuración ─────────────
const SUPABASE_URL = "https://jcvqubsmlydseqvkkhib.supabase.co";
const SUPABASE_KEY = "sb_publishable_yo-ElOGjLDA3u0jrFnuu6A_biyZBDbS";
const db = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = s => document.querySelector(s);
const root = document.documentElement;

const table = {
  soporte:"entradas", materia:"kx_materias",
  clase:"kx_clases", tarea:"kx_actividades", personal:"kx_personal",
  seccion:"kx_cuaderno_secciones", pagina:"kx_cuaderno_paginas",
  moto:"kx_moto_estado", mantenimiento:"kx_moto_mantenimientos", rodaje:"kx_moto_rodaje", compras:"kx_compras_rapidas"
};
const notebookTables=["seccion","pagina"];
const types = {plantilla:"Plantillas", proceso:"Procesos", nota:"Aprendizajes"};
const singular = {plantilla:"Plantilla", proceso:"Proceso", nota:"Aprendizaje"};
const states = {pendiente:"Pendiente", en_proceso:"En progreso", completada:"Completada"};
const taskTypeLabel = task => task.es_parcial?"Parcial":task.tipo==="evaluacion"?"Evaluación":"Actividad";
const supportsPartials = () => S.data.materia.some(matter=>Object.hasOwn(matter,"carpeta_url"));
const uniViews = {resumen:"Resumen", cuaderno:"Cuadernos", actividad:"Actividades", evaluacion:"Evaluaciones", calendario:"Calendario"};
const personalViews = {all:"Todo", fijadas:"Fijadas", mantenimiento:"Mi moto"};
const serviceIntervals = {dias:["día","días"], semanas:["semana","semanas"], meses:["mes","meses"]};
const recurringServices = {
  aceite:{label:"Aceite",title:"Cambio de aceite",work:"Se cambió el aceite de la moto."},
  filtro_aire:{label:"Filtro de aire",title:"Cambio de filtro de aire",work:"Se cambió el filtro de aire."}
};
const receiptBucket="kx-moto-facturas";
const receiptTypes=["image/jpeg","image/png","image/webp"];
const local = {
  get(k,f){try{return localStorage.getItem(k)||f}catch{return f}},
  set(k,v){try{localStorage.setItem(k,v)}catch{}}
};

const emptyData = () => Object.fromEntries(Object.keys(table).map(k=>[k,[]]));
const S = {
  user:null, data:emptyData(), space:"soporte", view:"all", semOpen:null,
  group:"", chip:"", q:"", selected:null, variables:new Map(), steps:new Map(),
  month:new Date(), day:"", edit:null, pending:new Set(), writing:false, errors:{}, epoch:0,
  bookSection:"", bookPage:"", missingNotebookTables:new Set(),
  get loading(){return this.pending.size>0}
};

const esc = v => String(v ?? "").replace(/[&<>"']/g,
  c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm = v => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const uid = v => String(v ?? "");
const find = (k,id) => k==="mantenimiento"&&uid(id).startsWith("shop-")?
  garage.installations.find(x=>x.id===uid(id)):S.data[k].find(x => uid(x.id)===uid(id));
const current = () => S.selected && find(S.selected.k,S.selected.id);
const isUni = () => S.space==="uni";
const isPersonal = () => S.space==="personal";
const isMotoView = () => isPersonal()&&S.view==="mantenimiento";
const isTodayView = () => S.view==="hoy";
const isNotebookView = () => isUni()&&S.view==="cuaderno";
const hasNoteEditor = kind => kind==="clase"||kind==="pagina";
const subject = id => find("materia",id)?.nombre || "Materia";
const unique = a => [...new Set(a.filter(Boolean))].sort((x,y)=>x.localeCompare(y,"es"));
const displayName = () => S.user?.user_metadata?.nombre || S.user?.email?.split("@")[0] || "Mi cuenta";
const pad = n => String(n).padStart(2,"0");
const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = () => isoDay(new Date());
const dateText = x => x ? new Date(x.slice(0,10)+"T12:00:00").toLocaleDateString("es",
  {day:"numeric",month:"short",year:"numeric"}) : "Sin fecha";
const titleOf = r => r.titulo || r.nombre || "Sin título";
const option = (v,t,selected) =>
  `<option value="${esc(v)}" ${uid(v)===uid(selected)?"selected":""}>${esc(t)}</option>`;
const action = (a,t,cls="btn") => `<button type="button" class="${cls}" data-act="${a}">${esc(t)}</button>`;
const keyBtn = (k,r,text,cls="subrow") =>
  `<button class="${cls}" data-open="${k}" data-id="${esc(r.id)}">${esc(text)}</button>`;

function httpsUrl(value){
  if (!value) return "";
  try {const u=new URL(value);return u.protocol==="https:" ? u.href : ""} catch{return ""}
}
function extLink(url,label){
  const safe=httpsUrl(url);
  return safe ? `<a class="btn" href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>` : "";
}
function prose(text){
  // Separar texto y enlaces antes de convertirlos en HTML.
  return String(text||"").split(/(https?:\/\/[^\s<>"']+)/gi).map((t,i)=>
    i%2 ? `<a href="${esc(t)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t)
  ).join("");
}
function toast(msg){
  const t=$("#toast"); t.textContent=msg; t.hidden=false;
  clearTimeout(toast.timer); toast.timer=setTimeout(()=>t.hidden=true,3400);
}
function errorMessage(e){return e?.message || "No se pudo completar la operación."}
const sysLight=matchMedia("(prefers-color-scheme: light)");
const themePref=()=>{const v=local.get("tema","dark");return v==="light"||v==="auto"?v:"dark"};
function applyTheme(){
  const pref=themePref();
  const noteEditor=hasNoteEditor(S.edit?.k)&&$("#editor").open;
  const university=S.user&&(noteEditor||(isUni()&&!isTodayView()));
  const light=university||pref==="light"||(pref==="auto"&&sysLight.matches);
  const mode=light?"light":"dark", meta=$('meta[name="theme-color"]');
  if(root.dataset.theme!==mode)root.dataset.theme=mode;
  const chromeColor=light?"#f6f5f2":"#0c0c0f";
  if(meta.content!==chromeColor)meta.content=chromeColor;
  for(const button of document.querySelectorAll("[data-theme-opt]")){
    const pressed=String(button.dataset.themeOpt===pref);
    if(button.getAttribute("aria-pressed")!==pressed)button.setAttribute("aria-pressed",pressed);
  }
}
function setTheme(pref){
  local.set("tema",pref==="light"||pref==="dark"?pref:"auto");
  applyTheme();
}
sysLight.addEventListener?.("change",applyTheme);
function clearSelection(){
  S.selected=null; S.variables.clear();
}
function resetFilters(){
  clearSelection(); S.group=""; S.chip=""; S.q=""; S.day=""; $("#q").value="";
  S.bookSection=""; S.bookPage="";
}
function switchSpace(space,view){
  garage.tab="home";
  resetFilters(); S.space=space==="uni"?"uni":space==="personal"?"personal":"soporte";
  S.view=view||(isUni()?"resumen":"all"); root.dataset.space=S.space;
  if(S.user)local.set("kx-space-"+S.user.id,S.space);
  render();
}
function changeView(v){
  if(v==="mantenimiento")garage.tab="home";
  clearSelection(); S.view=v; S.chip=""; S.q=""; S.day=""; $("#q").value="";
  render();
}
function supportListRow(id){
  return $(`#items [data-open="soporte"][data-id="${window.CSS.escape(uid(id))}"]`);
}
function renderSupportSelection(row){
  closeRecordMenu();
  const previous=$("#items .active");
  previous?.classList.remove("active");
  previous?.setAttribute("aria-pressed","false");
  row?.classList.add("active");
  row?.setAttribute("aria-pressed","true");
  renderDetail();
}
function openRecord(k,id,fromList=false){
  const record=find(k,id);
  if(!record)return;
  if(k==="materia")return openNotebook(id);
  if(k==="pagina"){
    const section=find("seccion",record.seccion_id);
    if(section)openNotebook(section.materia_id,section.id,record.id);
    return;
  }
  clearSelection(); S.selected={k,id};
  const row=fromList&&k==="soporte"?supportListRow(id):null;
  if(row)renderSupportSelection(row);else render();
  focusDetail();
}
function focusDetail(){
  const detail = $("#detail .moto-record") || $("#detail");
  detail.focus({preventScroll:true});
  const stacked = matchMedia("(max-width: 1023px)").matches;
  detail.scrollIntoView({block:stacked || $("#recordList").hidden ? "start" : "nearest"});
}
const searchTextByRow=new WeakMap();
function queryWords(q){return norm(q).trim().split(/\s+/).filter(Boolean)}
function searchText(k,r){
  const matters=["clase","tarea","materia","pagina"].includes(k)?S.data.materia:null;
  const sections=k==="pagina"?S.data.seccion:null;
  const cached=searchTextByRow.get(r);
  if(cached?.kind===k&&cached.matters===matters&&cached.sections===sections)return cached.text;
  const note=k==="soporte"&&r.tipo==="nota"?learningContent(r.contenido):null;
  const cierre=k==="soporte"&&r.tipo==="proceso"?null:r.cierre;
  const section=sections?find("seccion",r.seccion_id):null;
  const text=norm([titleOf(r),note?note.notes:r.contenido,note?.commands,note?.steps,r.descripcion,plain(r.resumen),cierre,
    r.categoria,r.aplicacion,r.modulo,r.estado,r.tipo,r.fecha,
    k==="mantenimiento"&&r.km!=null?[r.km,formatKm(r.km)].join(" "):"",
    section?.titulo,matters?subject(section?.materia_id??r.materia_id):""].filter(Boolean).join(" "));
  searchTextByRow.set(r,{kind:k,matters,sections,text});
  return text;
}
function matches(k,r,words){
  if(!words.length)return true;
  const text=searchText(k,r);
  return words.every(w=>text.includes(w));
}
function prepareSearchWhenIdle(k,rows,epoch){
  if(rows.length<100||!window.requestIdleCallback||!searchTables().includes(k))return;
  let next=0;
  function prepare(deadline){
    if(epoch!==S.epoch||S.data[k]!==rows)return;
    const until=performance.now()+4;
    while(next<rows.length&&deadline.timeRemaining()>1&&performance.now()<until){
      searchText(k,rows[next++]);
    }
    if(next<rows.length)window.requestIdleCallback(prepare);
  }
  window.requestIdleCallback(prepare);
}
function scoped(k){
  return S.data[k].filter(r=>!S.group||
    (k==="soporte"?r.aplicacion===S.group:k==="personal"?r.categoria===S.group:uid(r.materia_id)===uid(S.group)));
}
function isMatterSummary(){
  return isUni()&&S.view==="resumen"&&!!S.group;
}
function classesByDate(){
  return scoped("clase").sort((a,b)=>(b.fecha||"").localeCompare(a.fecha||""));
}
function listTable(){
  return isMotoView()?"mantenimiento":isPersonal()?"personal":!isUni()?"soporte":S.view==="clase"?"clase":"tarea";
}
let listCache;
function baseEntries(){
  const source=S.data[listTable()], lessons=isMatterSummary()?S.data.clase:null;
  const installations=isMotoView()?garage.installations:null;
  if(listCache?.source===source&&listCache.installations===installations&&listCache.lessons===lessons&&listCache.view===S.view&&listCache.group===S.group)
    return listCache.rows;
  let rows;
  if(isMotoView()){
    rows=maintenanceHistory().map(r=>["mantenimiento",r]);
  }else if(isPersonal()){
    rows=scoped("personal").filter(r=>S.view==="all"||(S.view==="fijadas"&&r.fijado))
      .sort((a,b)=>Number(!!b.fijado)-Number(!!a.fijado)||
        String(b.updated_at||"").localeCompare(String(a.updated_at||"")))
      .map(r=>["personal",r]);
  }else if(!isUni()){
    rows=scoped("soporte").filter(r=>S.view==="all"||
      (S.view==="fijadas"?r.fijado:r.tipo===S.view))
      .sort((a,b)=>Number(!!b.fijado)-Number(!!a.fijado)||
        String(b.updated_at||"").localeCompare(String(a.updated_at||"")))
      .map(r=>["soporte",r]);
  }else if(S.view==="clase"){
    rows=classesByDate().map(r=>["clase",r]);
  }else{
    rows=scoped("tarea").filter(r=>S.view==="resumen"||
      (S.view==="calendario"?!!r.fecha:r.tipo===S.view))
      .sort((a,b)=>(a.fecha||"9999").localeCompare(b.fecha||"9999")).map(r=>["tarea",r]);
  }
  if(lessons)rows=rows.concat(classesByDate().map(r=>["clase",r]));
  listCache={source,installations,lessons,view:S.view,group:S.group,rows};
  return rows;
}
function entries(){
  const words=queryWords(S.q), split=isMatterSummary();
  return baseEntries().filter(([k,r])=>
    (!S.chip||(split&&k==="clase")||(k==="soporte"?r.categoria:k==="clase"?r.modulo:r.estado)===S.chip)&&matches(k,r,words));
}

// ───────────── Sesión y lectura ─────────────
async function readAll(k){
  const rows=[];
  for(let start=0;;){
    const {data,error}=await db.from(table[k]).select("*").order("id").range(start,start+499);
    if(error)throw error;
    rows.push(...data);
    if(data.length<500)break;
    start+=data.length;
  }
  return rows;
}
async function load(keys=Object.keys(table)){
  const epoch=++S.epoch;
  S.pending=new Set(keys);
  for(const k of keys){
    delete S.errors[k];
    S.missingNotebookTables.delete(k);
  }
  render();
  await Promise.all(keys.map(async k=>{
    try{
      const rows=await readAll(k);
      if(epoch===S.epoch){
        S.data[k]=k==="personal"?garage.split(rows):rows;
        prepareSearchWhenIdle(k,S.data[k],epoch);
      }
    }
    catch(e){
      if(epoch!==S.epoch)return;
      if(notebookTables.includes(k)&&["PGRST205","42P01"].includes(e?.code))S.missingNotebookTables.add(k);
      else S.errors[k]=errorMessage(e);
    }
    if(epoch!==S.epoch)return;
    S.pending.delete(k);
    if(isTodayView()){
      refreshToday(k);
      const sidebarTables=isUni()?["materia","clase","tarea"]:isPersonal()?["personal"]:["soporte"];
      if(sidebarTables.includes(k))renderSide();
    }else if(visibleTables().includes(k))render();
    if($("#palette").open&&(searchTables().includes(k)||(isUni()&&k==="seccion")))renderResults();
    if(!S.loading){
      document.querySelectorAll('#detail :is([data-act="reload"],[data-act="retrybook"])').forEach(button=>button.disabled=false);
    }
  }));
}
function session(user){
  if(S.user?.id!==user?.id)garage.reset();
  if(!user){
    ++S.epoch; S.user=null; S.data=emptyData(); S.errors={}; S.steps.clear();
    clearSelection(); S.edit=null; S.writing=false; S.pending.clear(); S.missingNotebookTables.clear(); listCache=null;
    for(const d of document.querySelectorAll("dialog[open]"))d.close();
    $("#shell").hidden=true; $("#auth").hidden=false; $("#boot").hidden=true;
    $("#password").value=""; $("#detail").replaceChildren(); $("#items").replaceChildren();
    $("#formFields").replaceChildren(); $("#results").replaceChildren(); applyTheme(); return;
  }
  if(S.user?.id===user.id){S.user=user;render();return}
  S.semOpen=null;
  S.user=user; S.data=emptyData(); S.steps.clear(); S.errors={}; S.missingNotebookTables.clear();
  $("#auth").hidden=true; $("#boot").hidden=true; $("#shell").hidden=false;
  switchSpace(local.get("kx-space-"+user.id,"soporte"),"hoy"); load();
}
$("#login").onsubmit=async e=>{
  e.preventDefault(); if(!db)return;
  const b=e.target.querySelector("button"); b.disabled=true; $("#loginErr").textContent="";
  try{
    const {error}=await db.auth.signInWithPassword({
      email:$("#email").value.trim(), password:$("#password").value
    });
    if(error)throw error;
  }catch(err){$("#loginErr").textContent=/invalid/i.test(errorMessage(err))?
    "Correo o contraseña incorrectos.":errorMessage(err)}
  finally{b.disabled=false}
};

// ───────────── Navegación y lista ─────────────
const universityIconPaths={
  cuaderno:"M4 4h6a2 2 0 0 1 2 2v15a3 3 0 0 0-3-3H4z M20 4h-6a2 2 0 0 0-2 2v15a3 3 0 0 1 3-3h5z",
  resumen:'M3 11l9-8 9 8v9h-6v-6H9v6H3z',
  clase:'M3 5c4-1 7 0 9 2 2-2 5-3 9-2v14c-4-1-7 0-9 2-2-2-5-3-9-2z M12 7v14',
  actividad:'M4 20l2-6L17 3l4 4-11 11-6 2z M14 6l4 4',
  evaluacion:'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M8 12l3 3 5-6',
  calendario:'M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M7 3v4m10-4v4M3 10h18',
  entregas:'M18 8a6 6 0 0 0-12 0c0 7-2 8-3 9h18c-1-1-3-2-3-9z M10 21h4',
};
function universityIcon(kind,cls=""){
  return `<svg class="uni-icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${universityIconPaths[kind]}"/></svg>`;
}
function navButton(attr,value,label,on,count="",matter=false){
  return `<button class="nav-item ${on?"active":""}" data-${attr}="${esc(value)}" aria-pressed="${on}" ${matter?`title="${esc(label)}"`:""}>
    ${isUni()&&attr==="view"?universityIcon(value,"uni-nav-icon"):""}
    ${matter?`<span class="matter-name"><span>${esc(label)}</span></span>`:`<span class="truncate">${esc(label)}</span>`}
    <small class="text-xs opacity-75">${esc(count)}</small></button>`;
}
function measureMatterNames(){
  for(const label of document.querySelectorAll(".matter-name")){
    const distance=Math.ceil(label.firstElementChild.getBoundingClientRect().width-label.clientWidth);
    label.classList.toggle("overflows",distance>1);
    label.style.setProperty("--matter-offset",`${-distance}px`);
    label.style.setProperty("--matter-duration",`${Math.max(5,distance/28+3)}s`);
  }
}
window.addEventListener("resize",measureMatterNames);
document.fonts?.ready.then(measureMatterNames);
function semKeyOf(id){return find("materia",id)?.semestre?.trim()||"Sin semestre"}
function openSemFor(id){
  if(id)(S.semOpen??=new Set()).add(semKeyOf(id));
}
function semGroups(){
  const map=new Map();
  for(const m of S.data.materia){
    const k=m.semestre?.trim()||"Sin semestre";
    if(!map.has(k))map.set(k,[]);
    map.get(k).push(m);
  }
  const keys=[...map.keys()];
  const dated=keys.filter(k=>k!=="Sin semestre").sort((a,b)=>b.localeCompare(a,"es",{numeric:true}));
  const rest=keys.includes("Sin semestre")?["Sin semestre"]:[];
  return [...dated,...rest].map(k=>[k,map.get(k).sort((a,b)=>a.nombre.localeCompare(b.nombre,"es"))]);
}
function semesterGroupsHtml(){
  const groups=semGroups();
  if(!groups.length)return `<p class="empty">Aún no hay elementos.</p>`;
  S.semOpen??=new Set([groups[0][0]]);
  return groups.map(([sem,items],index)=>{
    const open=S.semOpen.has(sem);
    const panelId=`semester-subjects-${index}`;
    return `<div class="semgrp">
      <button type="button" class="semhead" data-semtoggle="${esc(sem)}" aria-expanded="${open}" aria-controls="${panelId}">
        <svg class="chev" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor"
          stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
        <span class="grow">${esc(sem)}</span><small>${items.length}</small>
      </button>
      <div id="${panelId}" class="semlist" ${open?"":"hidden"}>${items.map(m=>
        navButton("group",m.id,m.nombre,S.group===m.id,"",true)).join("")}</div>
    </div>`;
  }).join("");
}
function renderSide(){
  const nm=displayName();$("#whoName").textContent=nm;$("#whoAv").textContent=(nm.trim()[0]||"?").toUpperCase();
  document.querySelectorAll("button[data-space]").forEach(b=>
    b.setAttribute("aria-pressed",!isTodayView()&&b.dataset.space===S.space));
  $("#todayNav").setAttribute("aria-pressed",isTodayView());
  $("#todayNav").classList.toggle("active",isTodayView());
  const views=isUni()?uniViews:isPersonal()?personalViews:{all:"Todo",fijadas:"Fijadas",...types};
  $("#spaceSubtitle").textContent = {soporte:"Soporte Técnico", uni:"Universidad", personal:"Uso Personal"}[S.space];
  const records = isPersonal() ? S.data.personal : S.data.soporte;
  const counts = isUni()
    ? {actividad:S.data.tarea.filter(r => r.tipo === "actividad").length,
      evaluacion:S.data.tarea.filter(r => r.tipo === "evaluacion").length}
    : {all:records.length, fijadas:records.filter(r => r.fijado).length,
      ...Object.fromEntries(Object.keys(types).map(kind => [kind, records.filter(r => r.tipo === kind).length]))};
  $("#nav").innerHTML = Object.entries(views).map(([v,t]) => navButton("view",v,t,S.view===v,counts[v])).join("");
  $("#groupTitle").textContent=isUni()?"Materias":isPersonal()?"Categorías":"Aplicaciones";
  $("#addSubject").hidden=!isUni();
  const groupSrc=isPersonal()?unique(S.data.personal.map(r=>r.categoria)):unique(S.data.soporte.map(r=>r.aplicacion));
  $("#groups").innerHTML=isUni()?semesterGroupsHtml():
    (groupSrc.map(x=>navButton("group",x,x,S.group===x,S.group===x?"×":records.filter(r => (isPersonal() ? r.categoria : r.aplicacion) === x).length)).join("")||
    `<p class="empty">Aún no hay elementos.</p>`);
  if(isUni())measureMatterNames();
}
function rowHtml(k,r,showTaskType=false){
  const meta=k==="mantenimiento"?maintenanceMeta(r):k==="soporte"?`${r.aplicacion} · ${singular[r.tipo]||"Entrada"}`:
    k==="personal"?(r.categoria||"Personal"):
    k==="pagina"?`Página · ${subject(find("seccion",r.seccion_id)?.materia_id)}`:
    k==="materia"?"Materia":`${showTaskType&&k==="tarea"?taskTypeLabel(r):subject(r.materia_id)} · ${dateText(r.fecha)}`;
  const desc=k==="mantenimiento"?r.contenido:k==="soporte"?r.descripcion||supportCopyText(r):k==="personal"?(r.dato_clave||r.contenido):k==="pagina"?find("seccion",r.seccion_id)?.titulo:k==="clase"?r.modulo||plain(r.resumen):
    k==="materia"?r.semestre:states[r.estado];
  const selected=S.selected?.k===k&&uid(S.selected.id)===uid(r.id);
  return `<button class="entry-row ${selected?"active":""}" aria-pressed="${selected}" data-open="${k}" data-id="${esc(r.id)}">
    <small class="text-[11px] text-zinc-400 truncate">${esc(meta)}</small><b class="text-[13.5px] font-semibold text-white truncate">${r.fijado?"◆ ":""}${esc(titleOf(r))}</b>
    <span class="text-xs text-zinc-400 truncate">${esc(desc||"")}</span></button>`;
}
function visibleTables(){
  if(isTodayView())return Object.values(todayCardTables).flat();
  if(isNotebookView())return ["materia","clase","tarea",...notebookTables];
  if(isMotoView())return ["mantenimiento","moto","rodaje","personal"];
  if(isPersonal())return ["personal","moto","compras"];
  if(isUni())return ["materia","clase","tarea"];
  return ["soporte"];
}
function renderList(){
  const views=isUni()?uniViews:isPersonal()?personalViews:{all:"Todo",fijadas:"Fijadas",...types};
  $("#listTitle").textContent=isMotoView()?"Historial de mantenimiento":isUni()&&S.view==="clase"?"Clases":views[S.view]||"Entradas";
  $("#newBtn").textContent=isMotoView()?"+ Registrar mantenimiento":!isUni()?(!isPersonal()&&S.view==="nota"?"+ Nuevo aprendizaje":"+ Nueva entrada"):
    S.view==="calendario"||S.view==="actividad"?"+ Nueva actividad":
    S.view==="evaluacion"?"+ Nueva evaluación":"+ Nueva clase";
  const k=isPersonal()?"personal":!isUni()?"soporte":S.view==="clase"?"clase":"tarea";
  let chips=k==="personal"?[]:k==="tarea"?Object.entries(states):unique(scoped(k).filter(r=>
    k!=="soporte"||S.view==="all"||(S.view==="fijadas"?r.fijado:r.tipo===S.view)
  ).map(r=>k==="clase"?r.modulo:r.categoria)).map(v=>[v,v]);
  if(!chips.some(([v])=>v===S.chip))S.chip="";
  const sel=$("#chipSel"),all=!isUni()?"Todas las categorías":k==="clase"?"Todos los módulos":"Todos los estados";
  sel.hidden=k!=="soporte"&&!chips.length;
  sel.innerHTML=option("",all,S.chip)+chips.map(([v,t])=>option(v,t,S.chip)).join("");
  sel.setAttribute("aria-label",isMatterSummary()?"Estado de actividades y evaluaciones":"Filtrar");
  renderListRows();
}
function renderListRows(){
  const split=isMatterSummary();
  const l=entries();
  const loading=S.pending.has(listTable())||(isMotoView()&&S.pending.has("personal"))||(split&&S.pending.has("clase"));
  $("#listCount").textContent=loading?"Cargando…":`${l.length} ${l.length===1?"registro":"registros"}`;
  const items=$("#items");
  items.classList.toggle("matter-summary-list",split);
  items.classList.toggle("space-y-1",!split);
  if(split){
    items.innerHTML=matterListSection("matter-tasks","Actividades y evaluaciones",
      l.filter(([kind])=>kind==="tarea"),"No hay actividades ni evaluaciones para mostrar.")+
      matterListSection("matter-classes","Historial de clases",
        l.filter(([kind])=>kind==="clase"),"No hay clases para mostrar.");
    return;
  }
  items.innerHTML=l.map(([t,r])=>rowHtml(t,r)).join("")||
    `<p class="text-xs text-zinc-500 p-4">${loading?"Cargando…":"No hay registros en esta vista."}</p>`;
}
function matterListSection(id,title,rows,emptyMessage){
  const loading=S.pending.has(id==="matter-classes"?"clase":"tarea");
  return `<section class="matter-list-section" aria-labelledby="${id}">
    <h3 id="${id}" class="eyebrow">${title}</h3>
    <div class="matter-list-rows">${rows.map(([kind,record])=>rowHtml(kind,record,true)).join("")||
      `<div class="uni-empty">${loading?"":universityIcon(id==="matter-classes"?"calendario":"evaluacion")}
        <p>${loading?"Cargando…":emptyMessage}</p></div>`}</div>
  </section>`;
}
function loadAlert(){
  const errors=visibleTables().filter(k=>Object.hasOwn(S.errors,k));if(!errors.length)return "";
  return `<div class="box"><b>No se pudieron leer todos los datos</b>
    <p class="err">${errors.map(k=>esc(table[k]+": "+S.errors[k])).join("<br>")}</p>
    <button type="button" class="btn" data-act="reload" ${S.loading?"disabled":""}>Reintentar</button></div>`;
}
function render(){
  closeRecordMenu();
  if(!S.user)return;
  applyTheme();
  renderSide();
  if(!isTodayView()&&!isNotebookView())renderList();
  renderDetail();
}

// ───────────── Plantillas y detalle de soporte ─────────────
const varRE=/\{\{\s*([^{}]+?)\s*\}\}/g;
function variableNames(t){return [...new Set([...String(t||"").matchAll(varRE)].map(x=>x[1]))]}
function formatted(t){
  return String(t||"").split(/\{\{\s*([^{}]+?)\s*\}\}/).map((s,i)=>{
    if(!(i%2))return esc(s);
    const val=S.variables.get(s);
    return val?`<mark class="filled">${esc(val)}</mark>`:`<mark class="token">{{${esc(s)}}}</mark>`;
  }).join("");
}

function templateBox(r, linked = false){
  const cierre = linked ? "" : r.cierre;
  const vars = variableNames((r.contenido || "") + "\n" + (cierre || ""));
  return `
    ${linked ? `<div><p class="eyebrow">Plantilla vinculada</p><h3>${esc(r.titulo)}</h3></div>` :
      r.descripcion ? `<p class="doc text-zinc-300">${esc(r.descripcion)}</p>` : ""}
    ${vars.length ? `<section class="glass-box p-5 space-y-3">
      <p class="eyebrow">Variables de la plantilla (vista previa en vivo)</p>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">${vars.map(v => `
        <label class="field"><span>${esc(v)}</span>
          <input class="glass-input" data-var="${esc(v)}" value="${esc(S.variables.get(v) || "")}" placeholder="Completar ${esc(v)}…" autocomplete="off">
        </label>`).join("")}</div>
      ${action("clearvars", "Limpiar campos")}
    </section>` : ""}
    <section class="glass-box p-5 space-y-2">
      <p class="eyebrow">Contenido</p>
      <div class="doc mono" data-preview="contenido">${formatted(r.contenido)}</div>
      ${linked ? action("copytpl", "Copiar plantilla", "btn primary") : ""}
    </section>
    ${cierre ? `<section class="glass-box p-5 space-y-2">
      <p class="eyebrow">Cierre del ticket</p>
      <div class="doc mono" data-preview="cierre">${formatted(cierre)}</div>
    </section>` : ""}`;
}
function activeTemplate(){
  const r=current();if(S.selected?.k!=="soporte"||!r)return null;
  return r.tipo==="plantilla"?r:linkedTemplate(r);
}
function linkedTemplate(r){
  if(r.tipo!=="proceso"||!r.plantilla_ref)return null;
  const t=find("soporte",r.plantilla_ref);
  return t?.tipo==="plantilla"?t:null;
}
function supportSteps(text){
  return String(text||"").split(/\r?\n/).map(x=>
    x.replace(/^\s*(?:\d+\s*[.)-]|[-*•])\s*/,"").trim()).filter(Boolean);
}

function supportChecklist(r,text){
  const steps=supportSteps(text);
  if(!steps.length)return "";
  const done=S.steps.get(uid(r.id))||new Set();
  return `<div class="box" data-checklist><p class="eyebrow">Lista de comprobación · esta sesión</p>
    <progress value="${done.size}" max="${steps.length}" aria-label="Progreso de la lista de comprobación"></progress>
    <small data-step-count aria-live="polite">${checklistCount(done.size,steps.length)}</small>
    ${steps.map((v,i)=>`<label class="step"><input type="checkbox" data-step="${i}" ${done.has(i)?"checked":""}><span>${esc(v)}</span></label>`).join("")}
    <button type="button" class="btn" data-act="resetsteps" ${done.size?"":"hidden"}>Reiniciar pasos</button></div>`;
}
function checklistCount(done,total){
  return `${done} de ${total} ${total===1?"paso":"pasos"}`;
}
function updateChecklist(checklist,done){
  const progress=checklist.querySelector("progress");
  progress.value=done;
  checklist.querySelector("[data-step-count]").textContent=checklistCount(done,progress.max);
  checklist.querySelector('[data-act="resetsteps"]').hidden=!done;
}

// Store learning fields in the existing text column and still read older plain notes.
const learningPrefix="\u2063kx-aprendizaje:1\n";
function learningContent(value){
  const text=String(value||"");
  if(text.startsWith(learningPrefix)){
    try{
      const {commands,notes,steps}=JSON.parse(text.slice(learningPrefix.length));
      if(typeof commands==="string"&&typeof notes==="string"){
        return {commands,notes,steps:typeof steps==="string"?steps:""};
      }
    }catch{}
  }
  return {commands:"",notes:text,steps:""};
}

function formatLearningContent(commands,notes,steps){
  if(!commands&&!steps&&!notes.startsWith(learningPrefix))return notes;
  return learningPrefix+JSON.stringify({commands,notes,steps});
}

function supportCopyText(r){
  if(r.tipo!=="nota")return r.contenido;
  const {commands,notes,steps}=learningContent(r.contenido);
  return commands||[notes,steps].filter(Boolean).join("\n\n");
}

function supportDetail(r){
  if(r.tipo==="plantilla")return templateBox(r);
  let html="";
  if(r.tipo==="nota"){
    const {commands,notes,steps}=learningContent(r.contenido);
    if(r.descripcion)html+=`<div class="box"><p class="eyebrow">Cuándo usarlo</p>
      <div class="doc">${prose(r.descripcion)}</div></div>`;
    if(commands)html+=`<div class="box"><p class="eyebrow">Comandos</p>
      <pre class="doc mono">\n${esc(commands)}</pre></div>`;
    html+=supportChecklist(r,steps);
    if(notes)html+=`<div class="box"><p class="eyebrow">Qué revisar y qué hacer</p>
      <div class="doc">${prose(notes)}</div></div>`;
    if(r.cierre)html+=`<div class="box"><p class="eyebrow">Nota anterior</p>
      <div class="doc">${prose(r.cierre)}</div></div>`;
    return html||`<div class="box doc">Sin notas.</div>`;
  }
  if(r.tipo==="proceso"){
    html+=r.descripcion?`<p class="doc">${esc(r.descripcion)}</p>`:"";
    html+=extLink(r.manual_url,"Abrir manual en Drive");
    html+=supportChecklist(r,r.contenido);
    const linked=linkedTemplate(r);
    html+=linked?templateBox(linked,true):r.plantilla_ref?
      `<p class="muted">La plantilla vinculada ya no está disponible. Puedes cambiarla en Editar.</p>`:"";
  }else{
    html+=`<div class="box doc">${prose(r.contenido)||"Sin notas."}</div>`;
  }
  if(r.tipo!=="proceso"&&r.cierre)html+=`<div class="box"><p class="eyebrow">Cierre del ticket</p>
    <div class="doc mono">${esc(r.cierre)}</div></div>`;
  return html;
}
function personalSteps(r){return Array.isArray(r?.pasos)?r.pasos:[]}
function mergeSteps(existing,linesText){
  const lines=String(linesText||"").split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  const byText=new Map(existing.map(p=>[p.text,!!p.done]));
  return lines.map(text=>({text,done:byText.get(text)||false}));
}
async function togglePersonalStep(idx){
  const r=current();
  if(!r||S.selected?.k!=="personal"||S.writing)return;
  const pasos=personalSteps(r).map((p,i)=>i===idx?{...p,done:!p.done}:p);
  await updateCurrent({pasos});
}
function personalDetail(r){
  let html="";
  html+=`<div class="box doc">${prose(r.contenido)||"Sin notas."}</div>`;
  html+=extLink(r.enlace_url,"Abrir enlace");
  const steps=personalSteps(r),done=steps.filter(p=>p.done).length;
  if(steps.length)html+=`<div class="box"><p class="eyebrow">Lista de comprobación</p>
    <progress value="${done}" max="${steps.length}"></progress>
    <small>${done} de ${steps.length} listos</small>
    ${steps.map((p,i)=>`<label class="step"><input type="checkbox" data-pstep="${i}" ${p.done?"checked":""} ${S.writing?"disabled":""}><span>${esc(p.text)}</span></label>`).join("")}</div>`;
  return html;
}
async function copyText(text){
  if(!text)return toast("No hay texto que copiar.");
  try{await navigator.clipboard.writeText(text)}
  catch{
    const el=document.createElement("textarea"); el.value=text;document.body.append(el);
    el.select();const ok=document.execCommand("copy");el.remove();
    if(!ok)throw Error("El navegador no permitió copiar el texto.");
  }
}
async function copyTemplate(field){
  const r=activeTemplate();if(!r)return;
  const raw=r[field]||"";if(!raw)return toast("No hay texto que copiar.");
  const missing=variableNames(raw).filter(k=>!S.variables.get(k));
  await copyText(raw.replace(varRE,(m,k)=>S.variables.get(k)||m));
  toast(missing.length?"Copiado; falta completar: "+missing.join(", "):"Copiado al portapapeles.");
}

// ───────────── Universidad ─────────────
function easterSunday(year){
  // Gregorian computus (Meeus/Jones/Butcher).
  const cycle=year%19, century=Math.floor(year/100), yearInCentury=year%100;
  const leapCenturies=Math.floor(century/4), centuryRemainder=century%4;
  const correction=Math.floor((century-Math.floor((century+8)/25)+1)/3);
  const lunarOffset=(19*cycle+century-leapCenturies-correction+15)%30;
  const weekdayOffset=(32+2*centuryRemainder+2*Math.floor(yearInCentury/4)-lunarOffset-yearInCentury%4)%7;
  const adjustment=Math.floor((cycle+11*lunarOffset+22*weekdayOffset)/451);
  const date=lunarOffset+weekdayOffset-7*adjustment+114;
  return new Date(year,Math.floor(date/31)-1,date%31+1,12);
}

function colombianHolidays(year){
  // Ley 51 de 1983 y Ley 2578 de 2026, artículo 6.
  const holidays=new Map();
  function add(date,name,moveToMonday=false){
    if(moveToMonday)date.setDate(date.getDate()+(8-date.getDay())%7);
    const key=isoDay(date), names=holidays.get(key)||[];
    holidays.set(key,[...names,name]);
  }
  const fixed=[
    [1,1,"Año Nuevo"],[1,6,"Reyes Magos",true],[3,19,"San José",true],
    [5,1,"Día del Trabajo"],[6,29,"San Pedro y San Pablo",true],
    [7,20,"Independencia de Colombia"],[8,7,"Batalla de Boyacá"],
    [8,15,"Asunción de la Virgen",true],[10,12,"Día de la Diversidad Étnica y Cultural",true],
    [11,1,"Todos los Santos",true],[11,11,"Independencia de Cartagena",true],
    [12,8,"Inmaculada Concepción"],[12,25,"Navidad"],
  ];
  if(year>=2026)fixed.push([7,9,"Nuestra Señora del Rosario de Chiquinquirá",true]);
  for(const [month,day,name,monday] of fixed)add(new Date(year,month-1,day,12),name,monday);
  const easter=easterSunday(year);
  for(const [offset,name,monday] of [[-3,"Jueves Santo"],[-2,"Viernes Santo"],
    [39,"Ascensión del Señor",true],[60,"Corpus Christi",true],[68,"Sagrado Corazón de Jesús",true]]){
    add(new Date(year,easter.getMonth(),easter.getDate()+offset,12),name,monday);
  }
  return holidays;
}

const universityLinks={
  plan:{field:"plan_estudio_url",action:"studyplan",title:"Plan de estudios",open:"Abrir plan de estudios",
    add:"Agregar plan de estudios",edit:"Editar enlace del plan"},
  onedrive:{field:"onedrive_carpeta_url",action:"onedrive",title:"Carpeta de OneDrive",open:"Abrir OneDrive",
    add:"Agregar carpeta de OneDrive",edit:"Editar enlace de OneDrive"},
};

function universityLinkActions(kind){
  const config=universityLinks[kind];
  const link=extLink(S.user?.user_metadata?.[config.field],config.open);
  return link?link+action(config.action,config.edit):action(config.action,config.add);
}

const weekdays=["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"];
function scheduleSlots(matter){
  return Array.isArray(matter?.horarios?.bloques)?matter.horarios.bloques:[];
}
function scheduledClasses(matters,iso,weekday){
  return matters.flatMap(matter=>{
    const range=matter.horarios;
    if(!range||iso<range.desde||iso>range.hasta)return [];
    return scheduleSlots(matter).filter(slot=>slot.dia===weekday).map(slot=>({...slot,matter}));
  }).sort((a,b)=>a.inicio.localeCompare(b.inicio)||a.matter.nombre.localeCompare(b.matter.nombre,"es"));
}
function scheduleSummary(matter){
  const slots=scheduleSlots(matter);
  return `<section class="glass-box uni-schedule p-5 space-y-3">
    <div class="schedule-heading"><h2 class="eyebrow">Horario semanal</h2><div class="actions">
      ${action("editschedule",slots.length?"Editar horario":"Agregar horario")}${slots.length?action("calendar","Ver calendario"):""}</div></div>
    ${slots.length?`<p class="muted uni-schedule-dates">${universityIcon("calendario")}${dateText(matter.horarios.desde)} al ${dateText(matter.horarios.hasta)}</p>
    <ul class="schedule-list">${slots.map(slot=>`<li><b>${weekdays[slot.dia]}</b><span>${esc(slot.inicio)}–${esc(slot.fin)}</span></li>`).join("")}</ul>`:
    `<p class="muted">Aún no has registrado clases en el horario de esta materia.</p>`}
  </section>`;
}
function scopedTasksList(tasks){
  return tasks.length?tasks.map(r=>keyBtn("tarea",r,
    `${dateText(r.fecha)} · ${r.titulo} · ${taskTypeLabel(r)} · ${states[r.estado]}`)).join(""):
    `<p class="muted">No hay actividades para mostrar.</p>`;
}
function calendar(full = false) {
  const notebook=isNotebookView();
  const y = S.month.getFullYear(), m = S.month.getMonth();
  const firstDay = new Date(y, m, 1);
  const offset = (firstDay.getDay() + 6) % 7;
  const lastDate = new Date(y, m + 1, 0).getDate();
  const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;
  const monthTasks = scoped("tarea").filter(t => t.fecha?.startsWith(prefix))
    .sort((a,b) => a.fecha.localeCompare(b.fecha));
  const todayIso = today();
  const holidays=colombianHolidays(y);
  const matters=S.group?S.data.materia.filter(r=>uid(r.id)===uid(S.group)):S.data.materia;
  const scheduleByDay=new Map();

  let cells = ["L", "M", "X", "J", "V", "S", "D"].map(d => `<small class="text-center text-[11px] text-zinc-500 py-1">${d}</small>`).join("");
  cells += `<span></span>`.repeat(offset);

  for (let d = 1; d <= lastDate; d++) {
    const iso = `${prefix}-${String(d).padStart(2, "0")}`;
    const hasEv = monthTasks.some(t => t.fecha === iso);
    const holiday=holidays.get(iso)?.join(" y ");
    const classes=holiday?[]:scheduledClasses(matters,iso,(offset+d-1)%7);
    if(classes.length)scheduleByDay.set(iso,classes);
    const isToday = iso === todayIso;
    const isChosen = S.day === iso;
    cells += `
      <button data-day="${iso}" aria-pressed="${isChosen}" ${holiday?`title="${esc(holiday)}"`:""} aria-label="${esc(dateText(iso))}${isToday ? " (hoy)" : ""}${holiday?`, festivo: ${esc(holiday)}`:""}${classes.length ? ", con clases programadas" : ""}${hasEv ? ", con entregas" : ""}" class="cal-day ${hasEv || classes.length ? "has-event" : ""} ${holiday?"is-holiday":""} ${isToday ? "is-today" : ""} ${isChosen ? "is-chosen" : ""}">
        <span>${d}</span>
        ${holiday ? `<small class="cal-holiday-label">Festivo</small>` : ""}
        ${classes.length && full ? `<small class="cal-class-time">${esc(classes[0].inicio)}${classes.length>1?`<span> +${classes.length-1}</span>`:""}</small>` : ""}
        ${hasEv || (classes.length && !full) ? `<span class="text-[9px] leading-none" aria-hidden="true">•</span>` : ""}
      </button>
    `;
  }

  const dayTasks = S.day ? monthTasks.filter(t => t.fecha === S.day) : monthTasks;
  const dayClasses=scheduleByDay.get(S.day)||[];
  const dayHoliday=holidays.get(S.day)?.join(" y ");

  return `
    <div class="glass-box p-5 space-y-3 h-full">
      <div class="flex items-center justify-between">
        <button data-act="prevmonth" aria-label="Mes anterior" class="pill-btn py-1 px-2.5 text-xs">‹</button>
        <b class="text-xs sm:text-sm font-semibold capitalize text-white">
          ${firstDay.toLocaleDateString("es", { month: "long", year: "numeric" })}
        </b>
        <button data-act="nextmonth" aria-label="Mes siguiente" class="pill-btn py-1 px-2.5 text-xs">›</button>
      </div>
      <div class="cal-grid">${cells}</div>
      ${notebook?"":'<p class="text-[11px] text-zinc-400">Selecciona un día para ver las clases y entregas.</p>'}
      ${S.day || full ? `
        <div class="pt-2 border-t border-white/10 space-y-1.5">
          <div class="flex items-center justify-between text-xs">
            <span class="text-zinc-300 font-medium">${S.day ? dateText(S.day) : "Agenda del mes"}</span>
            ${S.day ? `<button data-act="alldays" class="text-[11px] underline" style="color: var(--accent);">Ver mes</button>` : ""}
          </div>
          ${S.day?`${dayHoliday?`<p class="cal-holiday-notice"><strong>${esc(dayHoliday)}</strong><span>Festivo nacional · Sin clases programadas</span></p>`:
            `<h3 class="eyebrow calendar-section-title">Clases programadas</h3>
            ${dayClasses.length?`<ul class="schedule-list">${dayClasses.map(slot=>
              `<li><span>${esc(slot.inicio)}–${esc(slot.fin)}</span><b>${esc(slot.matter.nombre)}</b></li>`).join("")}</ul>`:
              `<p class="text-xs text-zinc-500">Sin clases programadas.</p>`}`}
            <h3 class="eyebrow calendar-section-title">Entregas y evaluaciones</h3>`:""}
          ${dayTasks.length ? dayTasks.map(t => `
            <button data-open="tarea" data-id="${esc(t.id)}" class="block w-full text-left text-xs p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white">
              ${notebook?`<b>${taskTypeLabel(t)}</b> · `:""}${esc(t.titulo)} · <span class="opacity-75">${states[t.estado] || "Pendiente"}</span>
            </button>
          `).join("") : `<p class="text-xs text-zinc-500">Sin entregas en este período.</p>`}
        </div>
      ` : ""}
    </div>
  `;
}

function uniHome() {
  const matter = find("materia", S.group);
  const classes = classesByDate();
  const tasks = scoped("tarea");
  const upcoming = tasks.filter(t => t.fecha && t.fecha >= today() && t.estado !== "completada")
    .sort((a,b) => a.fecha.localeCompare(b.fecha));
  const late = tasks.filter(t => t.fecha && t.fecha < today() && t.estado !== "completada")
    .sort((a,b) => a.fecha.localeCompare(b.fecha));
  const done = tasks.filter(t => t.estado === "completada").length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  return `
    <div class="uni-dashboard max-w-4xl mx-auto">
      <div>
        <p class="text-[11px] uppercase tracking-widest font-semibold text-zinc-400">${matter ? esc(matter.semestre || "Materia") : "UNIVERSIDAD"}</p>
        <h1 class="font-serif-editorial text-4xl sm:text-5xl text-white">${matter ? esc(matter.nombre) : "Mi universidad"}</h1>
      </div>

      <div class="uni-command-row flex flex-wrap gap-2">
        ${matter?'<button data-view="cuaderno" class="pill-btn text-xs">Abrir cuaderno</button>':""}
        <button data-act="newclass" class="pill-btn pill-primary text-xs">Nueva clase</button>
        <button data-act="newtask" class="pill-btn text-xs">Nueva actividad</button>
        <button data-act="neweval" class="pill-btn text-xs">Nueva evaluación</button>
        ${universityLinkActions("plan")}${matter?"":universityLinkActions("onedrive")}
      </div>

      ${matter ? `<div class="actions">${action("editsubject", "Editar materia")}${universityLinkActions("onedrive")}${action("delsubject", "Borrar materia", "btn danger")}</div>` : ""}
      ${matter ? scheduleSummary(matter) : ""}

      <!-- KPIs Académicos -->
      <div class="uni-stats grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <button data-view="actividad" class="uni-stat glass-box glass-box-interactive p-5 text-left">
          ${universityIcon("actividad","uni-stat-icon")}
          <b class="font-serif-editorial text-4xl block" style="color: var(--accent);">${tasks.filter(t => t.tipo === "actividad").length}</b>
          <span class="text-xs font-medium text-zinc-300">Actividades</span>
        </button>
        <button data-view="evaluacion" class="uni-stat glass-box glass-box-interactive p-5 text-left">
          ${universityIcon("evaluacion","uni-stat-icon")}
          <b class="font-serif-editorial text-4xl block" style="color: var(--accent);">${tasks.filter(t => t.tipo === "evaluacion").length}</b>
          <span class="text-xs font-medium text-zinc-300">Evaluaciones</span>
        </button>
      </div>

      <!-- Barra de Progreso General -->
      <div class="glass-box uni-progress p-5 space-y-2.5">
        <div class="flex items-center justify-between">
          <p class="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">Progreso de actividades y evaluaciones</p>
          <span class="text-xs font-semibold" style="color: var(--accent);">${pct}%</span>
        </div>
        <div class="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
          <div class="h-full rounded-full transition-all duration-300" style="width: ${pct}%; background: var(--accent);"></div>
        </div>
        <small class="text-xs text-zinc-400 block">${done} de ${tasks.length} completadas · ${pct}%</small>
      </div>

      <!-- Bento Académico: Próximas fechas + Mini Calendario interactivo -->
      <div class="uni-bottom">
        <div class="glass-box uni-upcoming p-5 flex flex-col justify-between space-y-4">
          <div>
            <p class="text-[11px] uppercase tracking-wider font-semibold text-zinc-400 mb-3">Próximas fechas y entregas</p>
            <div class="divide-y divide-white/10">
              ${upcoming.length ? upcoming.map(t => `
                <div class="py-3 flex items-center justify-between gap-3">
                  <button data-open="tarea" data-id="${esc(t.id)}" class="text-left min-w-0 flex-1 cursor-pointer">
                    <span class="text-xs text-zinc-400 block">${dateText(t.fecha)} · ${esc(subject(t.materia_id))}</span>
                    <b class="text-xs sm:text-sm font-semibold text-white truncate block hover:underline">${esc(t.titulo)}</b>
                  </button>
                  <button data-cycle-task="${esc(t.id)}" ${S.writing ? "disabled" : ""} title="Clic para cambiar estado" class="pill-tag shrink-0 cursor-pointer">
                    ${states[t.estado] || "Pendiente"}
                  </button>
                </div>
              `).join("") : `<div class="uni-empty">${universityIcon("entregas")}<p>No hay próximas entregas.</p></div>`}
            </div>
          </div>
          ${late.length ? `<div><p class="eyebrow">Entregas vencidas</p>${scopedTasksList(late)}</div>` : ""}
          <button data-view="calendario" class="pill-btn w-full text-xs">Abrir calendario completo</button>
        </div>

        <div>
          ${calendar()}
        </div>
      </div>

      <div class="glass-box p-5 space-y-2">
        <p class="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">${matter ? "Última clase" : "Últimas clases"}</p>
        ${classes.length ? classes.slice(0, matter ? 1 : 5).map(c => `
          <button data-open="clase" data-id="${esc(c.id)}" class="w-full text-left py-2.5 border-b border-white/10 last:border-0 hover:text-white text-zinc-300 text-xs sm:text-sm cursor-pointer">
            ${dateText(c.fecha)} · <strong class="text-white">${esc(c.titulo)}</strong>
          </button>
        `).join("") : `<p class="text-xs text-zinc-400">Aún no hay clases.</p>`}
      </div>
    </div>
  `;
}

// ───────────── Cuadernos por materia ─────────────
const byNoteTitle=(a,b)=>a.titulo.localeCompare(b.titulo,"es",{numeric:true,sensitivity:"base"});
function bookSections(matterId=S.group){
  return S.data.seccion.filter(s=>uid(s.materia_id)===uid(matterId)).sort(byNoteTitle);
}
function bookPages(sectionId){
  return S.data.pagina.filter(p=>uid(p.seccion_id)===uid(sectionId)).sort(byNoteTitle);
}
function bookReady(){
  return notebookTables.every(k=>!S.pending.has(k)&&!S.missingNotebookTables.has(k)&&!S.errors[k]);
}
function openNotebook(matterId,sectionId="",pageId=""){
  if(matterId&&!find("materia",matterId))return;
  if(!isUni())switchSpace("uni","cuaderno");
  S.group=uid(matterId);
  S.bookSection=uid(sectionId); S.bookPage=uid(pageId);
  openSemFor(S.group); changeView("cuaderno");
  if(pageId)focusBookPage();else focusDetail();
}
function notebookSelection(sections=bookSections(),classes=classesByDate()){
  const section=sections.find(s=>uid(s.id)===S.bookSection)||sections[0];
  const archive=!!classes.length&&(S.bookSection==="clases"||!section);
  const pages=archive?classes:section?bookPages(section.id):[];
  return {section:archive?null:section,pages,archive,page:pages.find(p=>uid(p.id)===S.bookPage)||pages[0]};
}
function notebookChoice(type,id,title,selected,detail=""){
  return `<button type="button" class="book-choice" data-book-${type}="${esc(id)}"${selected?' aria-current="true"':""}>
    <span>${esc(title)}</span>${detail?`<small>${esc(detail)}</small>`:""}</button>`;
}
function notebookLibrary(){
  const groups=semGroups();
  return `<section class="book-view">
    <header class="book-top"><h1>Cuadernos</h1>
      ${groups.length?action("subject","+ Nueva materia","pill-btn"):""}</header>
    ${groups.length?`<nav class="book-library" aria-label="Cuadernos por materia">
      ${groups.map(([semester,matters],i)=>`<section class="book-shelf" aria-labelledby="book-shelf-${i}">
        <h2 id="book-shelf-${i}">${esc(semester)}</h2>
        <div class="book-covers">${matters.map(matter=>{
          const color=[...uid(matter.id)].reduce((hash,char)=>(hash*31+char.charCodeAt(0))%7,0);
          const compact=matter.nombre.split(/\s+/).some(word=>word.length>=13);
          return `<button type="button" class="book-cover" data-cover-color="${color}" data-book-matter="${esc(matter.id)}">
            <span class="book-cover-face"><span class="book-cover-title${compact?" compact":""}">${esc(matter.nombre)}</span>
              <span class="book-cover-arrow" aria-hidden="true">↗</span></span>
          </button>`;
        }).join("")}</div>
      </section>`).join("")}</nav>`:
      S.pending.has("materia")?'<p class="muted">Cargando materias…</p>':
        `<div class="box"><p>Crea una materia para abrir su cuaderno.</p><div>${action("subject","Nueva materia")}</div></div>`}
  </section>`;
}
function notebookAgenda(){
  const tasks=scoped("tarea").sort((a,b)=>Number(a.estado==="completada")-Number(b.estado==="completada")||
    (a.fecha||"9999").localeCompare(b.fecha||"9999")||byNoteTitle(a,b));
  return `<div class="book-agenda">
    <section aria-labelledby="book-calendar-heading">
      <h2 id="book-calendar-heading">Calendario</h2>
      ${calendar()}
    </section>
    <section aria-labelledby="book-tasks-heading">
      <div class="book-agenda-heading">
        <h2 id="book-tasks-heading">Actividades y evaluaciones</h2>
        ${action("booktask","+ Registrar","pill-btn")}
      </div>
      ${tasks.length?`<ul class="book-task-list">${tasks.map(task=>{
        const lesson=task.clase_id&&find("clase",task.clase_id);
        return `<li><button type="button" data-open="tarea" data-id="${esc(task.id)}">
          <span class="book-task-meta"><span class="pill-tag">${taskTypeLabel(task)}</span>
            <span>${task.fecha?`<time datetime="${esc(task.fecha)}">${dateText(task.fecha)}</time>`:"Sin fecha"}</span>
            <span>${esc(states[task.estado]||"Pendiente")}</span></span>
          <strong>${esc(task.titulo)}</strong>
          ${lesson?`<small>Clase · ${esc(lesson.titulo)}</small>`:""}
        </button></li>`;
      }).join("")}</ul>`:`<p class="box muted">${S.pending.has("tarea")?"Cargando actividades…":"Todavía no hay actividades ni evaluaciones registradas."}</p>`}
    </section>
  </div>`;
}
function notebookHome(){
  const matter=find("materia",S.group);
  if(!matter)return notebookLibrary();
  const sections=bookSections(), classes=classesByDate(), ready=bookReady();
  const {section,pages,archive,page}=notebookSelection(sections,classes);
  const waiting=notebookTables.some(k=>S.pending.has(k));
  const setup=S.missingNotebookTables.size>0;
  const notice=waiting?'<p class="muted" role="status">Cargando secciones y páginas…</p>':
    setup?`<div class="box book-notice"><p>Para crear secciones y páginas, activa los cuadernos en Supabase.</p>
      <div><button type="button" class="btn" data-act="retrybook" ${S.loading?"disabled":""}>Comprobar activación</button></div></div>`:"";
  return `<section class="book-view">
    <header class="book-top">
      <div>
        <button type="button" class="pill-btn book-back" data-book-matter="">← Todos los cuadernos</button>
        <h1>${esc(matter.nombre)}</h1>
      </div>
      <div class="actions">
        ${extLink(matter.carpeta_url,"Abrir carpeta de la materia")}
        ${Object.hasOwn(matter,"carpeta_url")?action("bookfolder",matter.carpeta_url?"Editar enlace":"Vincular carpeta","pill-btn"):""}
        <button type="button" data-view="resumen" class="pill-btn">Resumen de la materia</button>
      </div>
    </header>
    ${notice}
    ${notebookAgenda()}
    <div class="book-workspace">
      <section class="book-index" aria-labelledby="book-sections-heading">
        <header><h2 id="book-sections-heading" tabindex="-1">Secciones</h2>${ready?action("newsection","+ Sección"):""}</header>
        <nav aria-label="Secciones del cuaderno">
          ${sections.map(s=>notebookChoice("section",s.id,s.titulo,s===section)).join("")}
          ${classes.length?notebookChoice("section","clases","Apuntes de clase",archive):""}
        </nav>
        ${ready&&section?`<div class="actions book-index-actions">
          ${action("renamesection","Renombrar")}${action("deletesection","Borrar sección","btn danger")}</div>`:""}
      </section>
      <section class="book-index" aria-labelledby="book-pages-heading">
        <header><h2 id="book-pages-heading" tabindex="-1">Páginas</h2>${ready&&section?action("newpage","+ Página"):""}</header>
        <nav aria-label="Páginas de la sección">
          ${pages.map(p=>notebookChoice("page",p.id,p.titulo,p===page,archive?dateText(p.fecha):"")).join("")}
        </nav>
        ${section&&!pages.length?'<p class="muted">Esta sección aún no tiene páginas.</p>':""}
      </section>
      <section class="class-notebook book-sheet" aria-label="Apunte" tabindex="-1">
        <header class="class-notebook-header">
          <h2>${page?esc(page.titulo):"Apuntes"}</h2>
          ${page?`<div class="actions">
            ${archive?action("editbookclass","Editar clase"):ready?action("editpage","Editar página"):""}
            ${archive?(ready&&sections.length?action("copybookclass","Copiar a sección"):""):
              ready?action("deletepage","Borrar página","btn danger"):""}
            ${archive?extLink(page.archivo_url,"Abrir en OneDrive"):""}
          </div>`:""}
        </header>
        <div class="class-note-paper">${page?noteView(page.resumen,"Esta página todavía está vacía."):
          `<p class="muted">${!ready?"Aquí podrás leer tus apuntes.":section?"Crea una página para empezar a escribir.":"Crea una sección para organizar tus páginas."}</p>`}</div>
      </section>
    </div>
  </section>`;
}

function academicDetail(k,r){
  if(k==="clase"){
    const related=S.data.tarea.filter(a=>uid(a.clase_id)===uid(r.id));
    return `<section class="class-notebook" aria-labelledby="class-notes-heading">
      <header class="class-notebook-header">
        <h2 id="class-notes-heading">Notas de clase</h2>
        ${extLink(r.archivo_url,"Abrir apunte en OneDrive")}
      </header>
      <div class="class-note-paper">${noteView(r.resumen)}</div>
      </section>
      <div class="box"><p class="eyebrow">Actividades de esta clase</p>${scopedTasksList(related)}
      <div class="actions">${action("fromclass","Añadir actividad")}${action("evalfromclass","Añadir evaluación")}</div></div>`;
  }
  const c=r.clase_id&&find("clase",r.clase_id);
  const activity=r.tipo==="actividad";
  return `<div class="box"><label class="field"><span>Estado de seguimiento</span>
    <select id="quickState" ${S.writing?"disabled":""}>${Object.entries(states).map(([v,t])=>option(v,t,r.estado)).join("")}</select></label>
    ${r.estado!=="completada"?`<div>${action("done","Marcar completada","btn primary")}</div>`:""}
    ${r.peso!=null?`<p>Peso en la nota: <b>${esc(r.peso)}%</b></p>`:""}
    <div class="doc">${prose(r.descripcion)||"Sin descripción."}</div>
    ${activity?"":extLink(r.archivo_url,"Abrir archivo en OneDrive")}
    ${c?keyBtn("clase",c,"Ver clase de origen: "+c.titulo):""}</div>
    ${activity?`<form id="activityFileForm" class="box">
      <label class="field">
        <span>Enlace de OneDrive</span>
        <input name="archivo_url" type="url" value="${esc(r.archivo_url||"")}" placeholder="https://…" aria-describedby="activityFileHint" autocomplete="off">
      </label>
      <small id="activityFileHint">Pega el enlace compartido de un archivo o carpeta.</small>
      <p class="err" role="alert"></p>
      <div class="actions">
        <button type="submit" class="btn primary" ${S.writing?"disabled":""}>Guardar enlace</button>
        ${extLink(r.archivo_url,"Abrir en OneDrive")}
      </div>
    </form>`:""}`;
}

function chartGroups(records, field, palette){
  const counts = new Map();
  for (const record of records) {
    const group = record[field] || "";
    counts.set(group, (counts.get(group) || 0) + 1);
  }
  return [...counts.keys()].sort((a,b) => a.localeCompare(b, "es")).map((group, i) => ({
    group,
    label:group || (field === "categoria" ? "Sin categoría" : "Sin aplicación"),
    count:counts.get(group),
    color:palette[i % palette.length]
  }));
}
function chartSegments(groups, total, radius){
  const circumference = 2 * Math.PI * radius;
  const gap = groups.length > 1 ? Math.min(8, circumference / (2 * total)) : 0;
  const usable = circumference - gap * groups.length;
  let offset = 0;
  return groups.map(({group, count, color}) => {
    const length = count / total * usable;
    const segment = `<circle cx="70" cy="70" r="${radius}" fill="none" stroke="${color}"
      stroke-width="${group && S.group === group ? 15 : 12}" stroke-linecap="round"
      stroke-dasharray="${length} ${circumference - length}" stroke-dashoffset="${-offset}"
      ${group ? `class="donut-seg" data-group="${esc(group)}"` : ""}></circle>`;
    offset += length + gap;
    return segment;
  }).join("");
}
function chartLegend(groups, total){
  return groups.map(({group, label, count, color}) => {
    const attrs = group ? `data-group="${esc(group)}" aria-pressed="${S.group === group}"` : "";
    const tag = group ? "button" : "div";
    return `<${tag} ${attrs} class="chart-legend w-full flex items-center justify-between ${total ? "px-3 py-2" : "px-2.5 py-1.5"} rounded-xl text-xs hover:bg-white/[0.06] transition">
      <span class="flex min-w-0 items-center gap-2">
        <span class="${total ? "w-2.5 h-2.5" : "w-2 h-2"} rounded-full shrink-0" style="background:${color}"></span>
        <span class="truncate text-zinc-200 ${total ? "font-medium" : ""}">${esc(label)}</span>
      </span>
      <span class="flex items-center gap-2">
        ${total ? `<small class="text-zinc-400">${Math.round(100 * count / total)}%</small>` : ""}
        <b class="px-2 py-0.5 rounded-full bg-black/40 ${total ? "text-white" : "text-zinc-300"}">${count}</b>
      </span>
    </${tag}>`;
  }).join("");
}
function formatKm(km){
  return Number(km).toLocaleString("es-CO",{maximumFractionDigits:1});
}
const bikeDayFormat=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"});
const bikeDay=()=>bikeDayFormat.format(new Date());
const dayMs=86400000;
const shiftDay=(day,by)=>new Date(Date.parse(day)+by*dayMs).toISOString().slice(0,10);
function rideStats(readings,day){
  const rows=[...readings].filter(r=>r.fecha<=day).sort((a,b)=>a.fecha.localeCompare(b.fecha));
  const last=rows.at(-1);
  const distanceSince=(start,exact=false)=>{
    if(!last||last.fecha<start||(exact&&last.fecha!==start))return null;
    const baseline=rows.find(r=>r.fecha===shiftDay(start,-1))||(!exact&&rows.find(r=>r.fecha>=start));
    if(!baseline||baseline===last||last.km<baseline.km)return null;
    return last.km-baseline.km;
  };
  const weekday=(new Date(day+"T00:00:00Z").getUTCDay()+6)%7;
  const recent=rows.filter(r=>r.fecha>=shiftDay(day,-30));
  const first=recent[0];
  const days=first&&last?(Date.parse(last.fecha)-Date.parse(first.fecha))/dayMs:0;
  const distance=days?last.km-first.km:0;
  const pace=recent.length>=3&&days>=3&&distance>0&&last.fecha>=shiftDay(day,-7)?distance/days:null;
  return {today:distanceSince(day,true),week:distanceSince(shiftDay(day,-weekday)),
    month:distanceSince(day.slice(0,8)+"01"),pace,rows};
}
function rideLogHtml(stats){
  if(S.errors.rodaje)return "";
  if(S.pending.has("rodaje"))return '<section class="glass-box moto-ride-log"><h2>Bitácora del odómetro</h2><p>Cargando lecturas…</p></section>';
  const recent=stats.rows.slice(-7).reverse();
  return `<section class="glass-box moto-ride-log" aria-labelledby="ride-log-title">
    <h2 id="ride-log-title">Bitácora del odómetro</h2>
    ${recent.length?`<dl class="moto-ride-totals">
      ${[["Hoy",stats.today],["Esta semana",stats.week],["Este mes",stats.month]].map(([label,value])=>
        `<div><dt>${label}</dt><dd>${value==null?"—":formatKm(value)+" km"}</dd></div>`).join("")}
    </dl><details><summary>Últimas lecturas</summary>
      <ul>${recent.map(r=>`<li><time datetime="${esc(r.fecha)}">${dateText(r.fecha)}</time><b>${formatKm(r.km)} km</b></li>`).join("")}</ul>
    </details>`:'<p class="muted">Tu primera lectura se guardará al actualizar el odómetro.</p>'}
  </section>`;
}
function serviceEta(remaining,pace){
  return remaining>0&&pace?`<p class="muted">A tu ritmo, en unos ${Math.max(1,Math.round(remaining/pace))} días.</p>`:"";
}
const todayCardTables={uni:["materia","tarea"],soporte:["soporte"],moto:["moto","mantenimiento"]};
const todayCardLabels={uni:"Universidad",soporte:"Soporte",moto:"Mi moto"};
function todayUniversity(day){
  const tasks=S.data.tarea.filter(r=>r.fecha&&r.estado!=="completada")
    .sort((a,b)=>a.fecha.localeCompare(b.fecha));
  const task=tasks.find(r=>r.fecha>=day)||tasks.at(-1);
  return {title:task?.titulo||"Sin entregas con fecha pendientes",
    summary:task?`${subject(task.materia_id)} · ${dateText(task.fecha)}${task.fecha<day?" · Pendiente vencida":""}`:"",
    jump:task?`tarea:${task.id}`:"uni",button:task?"Abrir entrega":"Abrir Universidad"};
}
function todaySupport(){
  const pinned=S.data.soporte.filter(r=>r.fijado).sort((a,b)=>(b.updated_at||"").localeCompare(a.updated_at||""))[0];
  return {title:pinned?.titulo||"Sin entradas fijadas",summary:pinned?.aplicacion,
    jump:pinned?`soporte:${pinned.id}`:"soporte",button:pinned?"Abrir entrada":"Abrir Soporte"};
}
function todayMoto(){
  const services=Object.keys(recurringServices).map(kind=>({kind,record:latestRecurringService(kind)}));
  const stop=sharedServiceStop(services);
  const next=services.filter(({record})=>record).sort((a,b)=>serviceTarget(a.record)-serviceTarget(b.record))[0];
  const km=stop?.km??serviceTarget(next?.record);
  const mileage=S.data.moto[0]?.km_actual;
  const rideTitle=stop?"Parada de mantenimiento":next?recurringServices[next.kind].title:"";
  const rideStatus=km==null||mileage==null?"":mileage===km?" · Toca ahora":mileage<km?
    ` · Faltan ${formatKm(km-mileage)} km`:` · ${formatKm(mileage-km)} km de atraso`;
  return {title:rideTitle||"Sin servicios programados",summary:km==null?"":formatKm(km)+" km"+rideStatus,
    jump:stop?"moto":next?`mantenimiento:${next.record.id}`:"moto",button:"Abrir Mi moto"};
}
const todayCardContent={uni:todayUniversity,soporte:todaySupport,moto:todayMoto};
function todayCardHtml(kind,day){
  const heading=`<h2 class="eyebrow">${todayCardLabels[kind]}</h2>`;
  const keys=todayCardTables[kind];
  if(keys.some(k=>S.pending.has(k)))return heading+'<p class="muted" role="status">Cargando…</p>';
  const unavailable=keys.some(k=>S.errors[k]);
  const item=unavailable?
    {title:"Datos no disponibles",jump:kind,button:"Abrir "+todayCardLabels[kind]}:todayCardContent[kind](day);
  return heading+`<p class="today-card-title">${esc(item.title)}</p>
    ${item.summary?`<p class="muted">${esc(item.summary)}</p>`:""}
    <button type="button" class="pill-btn" data-today-jump="${esc(item.jump)}">${item.button}</button>`;
}
function todayHome(){
  const day=bikeDay();
  return `<section class="today-page">
    <header><h1 class="font-serif-editorial text-4xl text-white">Hoy</h1><p class="muted">${dateText(day)}</p></header>
    <div class="today-grid">${Object.keys(todayCardTables).map(kind=>`<section class="glass-box today-card"
      data-today-card="${kind}" aria-live="polite">${todayCardHtml(kind,day)}</section>`).join("")}</div>
  </section>`;
}
function refreshToday(key){
  const kind=Object.keys(todayCardTables).find(kind=>todayCardTables[kind].includes(key));
  if(!kind)return;
  const card=$(`[data-today-card="${kind}"]`);
  if(card&&!todayCardTables[kind].some(k=>S.pending.has(k)))card.innerHTML=todayCardHtml(kind,bikeDay());
  if(S.errors[key])$("#today-errors").innerHTML=loadAlert();
}
function maintenanceHistory(){
  return [...S.data.mantenimiento,...garage.installations].sort((a,b)=>(b.fecha||b.created_at.slice(0,10)).localeCompare(a.fecha||a.created_at.slice(0,10))||
    b.created_at.localeCompare(a.created_at));
}
function maintenanceMeta(r){
  if(r.part)return "Compras · "+dateText(r.fecha)+" · "+formatKm(r.km)+" km";
  if(r.programado)return ["Programado",r.fecha?dateText(r.fecha):"",formatKm(r.km)+" km"].filter(Boolean).join(" · ");
  return [dateText(r.fecha),r.km==null?"":formatKm(r.km)+" km"].filter(Boolean).join(" · ");
}
function nextMaintenanceDate(fecha, cantidad, unidad){
  const date=new Date(fecha+"T00:00:00Z");
  if(unidad==="meses"){
    const day=date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth()+cantidad+1,0);
    date.setUTCDate(Math.min(day,date.getUTCDate()));
  }else{
    date.setUTCDate(date.getUTCDate()+cantidad*(unidad==="semanas"?7:1));
  }
  return date.toISOString().slice(0,10);
}
function nextMaintenanceHtml(r){
  const units=serviceIntervals[r?.plazo_unidad];
  if(!units||!r.fecha||!r.plazo_cantidad)return "";
  const n=r.plazo_cantidad;
  const next=nextMaintenanceDate(r.fecha,n,r.plazo_unidad);
  const days=(Date.parse(next)-Date.parse(today()))/86400000;
  const count=Math.abs(days);
  const status=days===0?"Programado para hoy":days>0?
    `Falta${count===1?"":"n"} ${count} ${count===1?"día":"días"}`:
    `Vencido hace ${count} ${count===1?"día":"días"}`;
  return `<div><p><b>${dateText(next)}</b> · ${status}</p>
    <p class="muted">${n} ${units[n===1?0:1]} desde el mantenimiento registrado.</p></div>`;
}
function nextMaintenanceKmHtml(r){
  if(!r?.intervalo_km||r.km==null)return "";
  const target=r.km+r.intervalo_km;
  const currentKm=S.data.moto[0]?.km_actual;
  const remaining=currentKm>=r.km&&currentKm!=null?target-currentKm:null;
  const status=remaining==null?"":remaining===0?" · Toca ahora":remaining>0?
    ` · Faltan ${formatKm(remaining)} km`:` · Vencido hace ${formatKm(-remaining)} km`;
  return `<div><p><b>${formatKm(target)} km</b> (odómetro)${status}</p>
    <p class="muted">${formatKm(r.intervalo_km)} km desde ${esc(titleOf(r))} a los ${formatKm(r.km)} km.</p></div>`;
}
const noServicePlan='<p class="muted">Sin plazo programado.</p>';
function motoProgress(){
  const moto=S.data.moto[0];
  const pct=moto?.km_objetivo>0?Math.max(0,Math.min(100,Math.round(100*(moto.km_actual||0)/moto.km_objetivo))):0;
  return motoWidgetHtml(moto,pct);
}
function motoHome(){
  const currentKm=S.data.moto[0]?.km_actual;
  const odometerDisabled=visibleTables().some(k=>S.pending.has(k))||S.errors.moto;
  const stats=rideStats(S.data.rodaje,bikeDay());
  const services=Object.keys(recurringServices).map(kind=>({kind,record:latestRecurringService(kind)}));
  const stop=sharedServiceStop(services);
  return `<section class="moto-panel" aria-labelledby="moto-panel-title">
    <header class="moto-panel-heading">
      <h1 id="moto-panel-title" class="font-serif-editorial text-4xl text-white">Mi moto</h1>
      ${garage.badge()}
    </header>
    ${garage.nav()}
    ${garage.body(stats)}
    ${garage.tab==="home"?`<form id="moto-odometer" class="glass-box moto-odometer">
      <label for="moto-km">Odómetro actual</label>
      <div class="moto-odometer-controls">
        <div class="moto-odometer-input">
          <input id="moto-km" name="km" class="glass-input" type="number" inputmode="numeric" min="0" max="2147483647" step="1"
            value="${esc(currentKm)}" required ${odometerDisabled?"disabled":""}>
          <span aria-hidden="true">km</span>
        </div>
        <button type="submit" class="pill-btn pill-primary" ${odometerDisabled?"disabled":""}>Actualizar km</button>
      </div>
    </form>`:""}
    ${["home","service"].includes(garage.tab)?`${S.pending.has("mantenimiento")?"<p>Cargando mantenimiento…</p>":S.errors.mantenimiento?"":stop?
      serviceStopHtml(stop,currentKm,stats.pace):`<div class="moto-service-grid">
        ${services.map(({kind,record})=>recurringServiceCard(kind,record,currentKm,stats.pace)).join("")}
      </div>`}
    ${rideLogHtml(stats)}`:""}
  </section>`;
}
function latestRecurringService(kind){
  return maintenanceHistory().filter(r=>r.seguimiento===kind)
    .sort((a,b)=>Number(!!b.programado)-Number(!!a.programado)||b.km-a.km)[0];
}
function serviceTarget(record){
  if(!record)return null;
  return record.programado?record.km:record.km+record.intervalo_km;
}
function sharedServiceStop(services){
  if(services.some(({record})=>!record))return null;
  const [first,second]=services;
  const firstTarget=serviceTarget(first.record),secondTarget=serviceTarget(second.record);
  if(firstTarget===secondTarget)return {km:firstTarget,services};
  for(const [done,pending] of [[first,second],[second,first]]){
    if(!done.record.programado&&done.record.km===serviceTarget(pending.record)){
      return {km:done.record.km,services:services.map(service=>({...service,done:service===done}))};
    }
  }
  return null;
}
function serviceStopHtml(stop,currentKm,pace){
  const remaining=currentKm==null?null:stop.km-currentKm;
  const status=remaining==null?"Actualiza el odómetro":remaining===0?"Toca ahora":remaining>0?
    `Faltan ${formatKm(remaining)} km`:`Pasaste la meta por ${formatKm(-remaining)} km`;
  return `<section class="glass-box moto-stop">
    <header><h2>Parada de mantenimiento</h2><p class="font-serif-editorial moto-service-number">${formatKm(stop.km)} km</p>
      <p class="muted">${status}</p>${serviceEta(remaining,pace)}</header>
    <div class="moto-stop-services">${stop.services.map(({kind,record,done})=>`<section class="moto-service">
      <h3>${recurringServices[kind].label}</h3>
      <p class="muted">${done?"Realizado · ":""}Cada ${formatKm(record.intervalo_km)} km</p>
      <div class="moto-service-actions">
        ${done?"":action("service-"+kind,"Registrar cambio","pill-btn")}
        ${keyBtn("mantenimiento",record,done?"Ver último cambio":record.programado?"Ver programación":"Ver último cambio","pill-btn")}
      </div>
    </section>`).join("")}</div>
  </section>`;
}
function recurringServiceCard(kind,record,currentKm,pace){
  const label=recurringServices[kind].label;
  const button=action("service-"+kind,record?"Registrar cambio":"Configurar "+label.toLowerCase(),"pill-btn");
  if(!record)return `<section class="glass-box moto-service">
    <h2>${label}</h2><p class="muted">Pendiente de configurar</p><div class="moto-service-actions">${button}</div>
  </section>`;

  const target=serviceTarget(record);
  const validReading=currentKm!=null&&(record.programado||currentKm>=record.km);
  const remaining=validReading?target-currentKm:null;
  const status=remaining==null?"Actualiza el odómetro":remaining<0?"de atraso":remaining===0?"Alcanzaste el intervalo":"restantes";
  const number=remaining==null?formatKm(target)+" km":remaining===0?"Toca ahora":formatKm(Math.abs(remaining))+" km";
  if(record.programado)return `<section class="glass-box moto-service" ${remaining!=null&&remaining<=0?"data-due":""}>
    <h2>${label}</h2>
    <p class="moto-service-number font-serif-editorial">${number}</p>
    <p class="muted">${status}</p>${serviceEta(remaining,pace)}
    <dl class="moto-planned-service"><div><dt>Cambio programado</dt><dd>${formatKm(target)} km</dd></div>
      <div><dt>Después, cada</dt><dd>${formatKm(record.intervalo_km)} km</dd></div></dl>
    <div class="moto-service-actions">${button}
      ${keyBtn("mantenimiento",record,"Ver programación","pill-btn")}
    </div>
  </section>`;
  const progress=validReading?Math.min(100,Math.round(100*(currentKm-record.km)/record.intervalo_km)):0;
  return `<section class="glass-box moto-service" ${remaining!=null&&remaining<=0?"data-due":""}>
    <h2>${label}</h2>
    <p class="moto-service-number font-serif-editorial">${number}</p>
    <p class="muted">${status}</p>${serviceEta(remaining,pace)}
    <div class="moto-service-progress" role="progressbar" aria-label="Intervalo recorrido de ${label.toLowerCase()}" aria-valuenow="${progress}">
      <span style="width:${progress}%"></span>
    </div>
    <dl><div><dt>Último cambio</dt><dd>${formatKm(record.km)} km</dd></div>
      <div><dt>Próximo cambio</dt><dd>${formatKm(target)} km</dd></div></dl>
    <div class="moto-service-actions">${button}
      ${keyBtn("mantenimiento",record,"Ver último cambio","pill-btn")}
    </div>
  </section>`;
}
async function saveMotoOdometer(e){
  e.preventDefault();
  if(S.writing||["moto","rodaje","mantenimiento"].some(k=>S.pending.has(k))||S.errors.moto)return;
  const km=e.target.elements.km.valueAsNumber;
  if(!Number.isInteger(km)||km<0||km>2147483647)return;
  const epoch=S.epoch;
  e.target.querySelector("button").disabled=true;
  S.writing=true;
  try{
    const updated=await saveRow("moto",S.data.moto[0]?.id,{km_actual:km});
    if(epoch!==S.epoch)return;
    upsertLocal("moto",updated);
    render();
    $("#moto-km")?.focus({preventScroll:true});
    toast("Odómetro actualizado.");
  }catch(err){
    if(epoch===S.epoch)toast(errorMessage(err));
  }finally{
    if(epoch===S.epoch){
      S.writing=false;
      e.target.querySelector("button").disabled=false;
    }
  }
}
function maintenanceDetail(r){
  if(r.part)return garage.installationDetail(r);
  if(r.programado)return `<section class="glass-box p-5 space-y-3">
    <h2 class="eyebrow">Cambio programado</h2>
    <p>${esc(r.contenido)}</p>
    <p>Programado a los <b>${formatKm(r.km)} km</b>. Después del cambio, el intervalo será de <b>${formatKm(r.intervalo_km)} km</b>.</p>
  </section>`;
  const details=[["Aceite",r.aceite_marca],["Referencia del filtro",r.filtro_referencia],
    ["Costo",r.costo==null?"":formatKm(r.costo)+" COP"]].filter(([,value])=>value);
  return `<section class="glass-box p-5 space-y-3">
    <h2 class="eyebrow">Trabajos realizados</h2>
    <ul class="maintenance-work">${r.contenido.split(/\r?\n/).filter(line=>line.trim()).map(line=>`<li>${esc(line.trim())}</li>`).join("")}</ul>
  </section>
  <section class="glass-box p-5 space-y-3">
    <h2 class="eyebrow">Próximo mantenimiento</h2>
    ${nextMaintenanceHtml(r)+nextMaintenanceKmHtml(r)||noServicePlan}
  </section>
  ${details.length||r.factura_path?`<section class="glass-box p-5 space-y-3">
    <h2 class="eyebrow">Repuestos y factura</h2>
    ${details.length?`<dl class="moto-service-details">${details.map(([label,value])=>
      `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`:""}
    ${r.factura_path?action("receipt","Ver foto de la factura","pill-btn"):""}
  </section>`:""}`;
}
const receiptDialog=$("#receiptDialog");
receiptDialog.addEventListener("close",()=>{
  const image=receiptDialog.querySelector("img");
  if(image.hasAttribute("src"))URL.revokeObjectURL(image.src);
  image.removeAttribute("src");
});
async function openMaintenanceReceipt(record){
  const epoch=S.epoch;
  const {data,error}=await db.storage.from(receiptBucket).download(record.factura_path);
  if(epoch!==S.epoch||current()?.id!==record.id||receiptDialog.open)return;
  if(error)throw Error("No se pudo abrir la foto de la factura.");
  receiptDialog.querySelector("img").src=URL.createObjectURL(data);
  receiptDialog.showModal();
}
function motoWidgetHtml(moto, pct){
  if (!moto) return `<div class="glass-box p-5 space-y-3">
    <p class="eyebrow">Garaje moto</p>
    <p class="text-xs text-zinc-400">Registra el kilometraje para ver cuánto falta para el próximo mantenimiento.</p>
    ${action("moto", "+ Registrar kilometraje", "pill-btn pill-primary text-xs")}
  </div>`;
  const remaining = moto.km_objetivo == null ? null : Math.max(0, moto.km_objetivo - (moto.km_actual || 0));
  return `<div class="glass-box p-5 space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">Garaje moto</p>
      <div class="flex gap-2">
        ${action("moto", "Editar", "pill-btn text-xs py-1 px-3")}
        <button type="button" data-act="bumpmoto" class="pill-btn text-xs py-1 px-3" ${S.writing ? "disabled" : ""}>+100 km</button>
      </div>
    </div>
    <div class="flex items-center justify-between text-xs">
      <span class="text-zinc-400">Kilometraje</span>
      <b class="text-white">${esc(moto.km_actual ?? "—")}${moto.km_objetivo ? " / " + esc(moto.km_objetivo) : ""} km</b>
    </div>
    <div class="w-full h-2.5 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-label="Kilometraje para el próximo servicio" aria-valuenow="${pct}">
      <div class="h-full rounded-full transition-all" style="width: ${pct}%; background: var(--accent);"></div>
    </div>
    <small class="block text-xs text-zinc-400">${remaining == null ? "" : `Faltan ~${remaining} km para el próximo servicio.`} ${esc(moto.nota)}</small>
  </div>`;
}
async function saveDashboardRecord(kind, record, values){
  if (S.writing||S.pending.has(kind)) return;
  const epoch = S.epoch;
  S.writing = true;
  try {
    const updated = await saveRow(kind, record.id, values);
    if (epoch === S.epoch) upsertLocal(kind, updated);
  } catch (err) {
    if (epoch === S.epoch) toast(errorMessage(err));
  } finally {
    if (epoch === S.epoch) {
      S.writing = false;
      render();
    }
  }
}

function supportHome(){
  const records = S.data.soporte;
  const plantillas = records.filter(r => r.tipo === "plantilla").length;
  const procesos = records.filter(r => r.tipo === "proceso").length;
  const notas = records.filter(r => r.tipo === "nota").length;
  const fijadas = records.filter(r => r.fijado);
  const groups = chartGroups(records, "aplicacion", ["#e3c08d", "#caa06a", "#f2d6a9", "#b08852", "#8f6d3f", "#d8b47c"]);
  const total = records.length;
  const rad = 52;
  return `
    <div class="max-w-4xl mx-auto space-y-6">
      <div>
        <p class="text-[11px] uppercase tracking-widest font-semibold text-zinc-400 mb-1">SOPORTE TÉCNICO</p>
        <h1 class="font-serif-editorial text-4xl sm:text-5xl text-white">Hola, <i class="italic">${esc(displayName())}</i>.</h1>
        <p class="text-sm text-zinc-400 mt-1">Abre una entrada o busca por aplicación, título o contenido.</p>
      </div>

      <!-- KPIs de cristal interactivos -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <button data-view="plantilla" class="glass-box glass-box-interactive p-5 text-left">
          <b class="font-serif-editorial text-4xl block" style="color: var(--accent);">${plantillas}</b>
          <span class="text-xs font-medium text-zinc-300">Plantillas</span>
        </button>
        <button data-view="proceso" class="glass-box glass-box-interactive p-5 text-left">
          <b class="font-serif-editorial text-4xl block" style="color: var(--accent);">${procesos}</b>
          <span class="text-xs font-medium text-zinc-300">Procesos</span>
        </button>
        <button data-view="nota" class="glass-box glass-box-interactive p-5 text-left">
          <b class="font-serif-editorial text-4xl block" style="color: var(--accent);">${notas}</b>
          <span class="text-xs font-medium text-zinc-300">Aprendizajes</span>
        </button>
      </div>

      <!-- Bento de Soporte: Distribución por Aplicación + Respuestas Fijadas a 1 clic -->
      <div class="support-bento grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="glass-box p-5">
          <p class="text-[11px] uppercase tracking-wider font-semibold text-zinc-400 mb-2">Distribución por Aplicación</p>
          <div class="support-chart flex flex-col sm:flex-row items-center gap-4">
            <div class="relative w-36 h-36 shrink-0">
              <svg viewBox="0 0 140 140" class="w-full h-full -rotate-90">
                <circle cx="70" cy="70" r="${rad}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="12"></circle>
                ${chartSegments(groups, total, rad)}
              </svg>
              <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <b class="font-serif-editorial text-3xl text-white leading-none">${total}</b>
                <span class="text-[11px] text-zinc-400">Entradas</span>
              </div>
            </div>
            <div class="w-full space-y-1.5">
              ${chartLegend(groups)}
            </div>
          </div>
        </div>

        <div class="glass-box p-5 flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between mb-3">
              <p class="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">Acceso rápido · Fijadas</p>
              <span class="pill-tag">${fijadas.length} fijadas</span>
            </div>
            <div class="space-y-2">
              ${fijadas.length ? fijadas.map(item => `
                <div class="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-2">
                  <button data-open="soporte" data-id="${esc(item.id)}" class="text-left min-w-0 flex-1 cursor-pointer">
                    <span class="block text-[11px] text-zinc-400">${esc(item.aplicacion)}</span>
                    <b class="block text-xs font-semibold text-white truncate hover:underline">${esc(item.titulo)}</b>
                  </button>
                  ${item.tipo !== "proceso" ? `<button data-copy-support="${esc(item.id)}" class="pill-btn text-[11px] py-1 px-2.5 shrink-0" title="Copiar contenido">
                    Copiar
                  </button>` : ""}
                </div>
              `).join("") : `<p class="text-xs text-zinc-400">Aún no hay entradas fijadas.</p>`}
            </div>
          </div>
        </div>
      </div>

      <div class="glass-box p-4">
        <p class="text-[11px] uppercase tracking-wider font-semibold text-zinc-400 mb-1">Atajos</p>
        <p class="text-xs text-zinc-400">Ctrl / ⌘ K: buscar · N: nueva · /: filtrar · C: copiar plantilla o aprendizaje · Shift C: copiar cierre de plantilla · P: fijar</p>
      </div>
    </div>
  `;
}

function personalHome(){
  const records = S.data.personal;
  const groups = chartGroups(records, "categoria", ["#c77b4a", "#a2522a", "#caa06a", "#d08c5d"]);
  const total = records.length;
  const rad = 52;
  const pendCompras = S.data.compras.filter(c => !c.hecho).length;
  return `
    <div class="max-w-4xl mx-auto space-y-5">
      <div>
        <p class="text-[11px] uppercase tracking-widest font-semibold text-zinc-400">PERSONAL</p>
        <h1 class="font-serif-editorial text-4xl sm:text-5xl text-white">Hola, <i class="italic">${esc(displayName())}</i>.</h1>
        <p class="text-sm text-zinc-400 mt-1">Guarda enlaces y notas tuyas, organizadas por categoría, como repuestos de tu moto.</p>
      </div>

      <div class="personal-bento grid grid-cols-1 md:grid-cols-12 gap-4">
        <!-- Donut Particionado -->
        <div class="md:col-span-6 glass-box p-5">
          <p class="text-[11px] uppercase tracking-wider font-semibold text-zinc-400 mb-3">Distribución personal</p>
          <div class="relative w-36 h-36 mx-auto my-2">
            <svg viewBox="0 0 140 140" class="w-full h-full -rotate-90">
              <circle cx="70" cy="70" r="${rad}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="12"></circle>
              ${chartSegments(groups, total, rad)}
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <b class="font-serif-editorial text-3xl text-white leading-none">${total}</b>
              <span class="text-xs text-zinc-400">Entradas</span>
              <small class="text-[11px]" style="color: var(--accent);">${groups.length} categorías</small>
            </div>
          </div>
          <div class="space-y-1.5 mt-4">
            ${chartLegend(groups, total)}
          </div>
        </div>

        <!-- Columna derecha: Garaje Moto + Por Comprar -->
        <div class="md:col-span-6 space-y-4">
          ${motoProgress()}
          <div class="glass-box p-5 space-y-3">
            <div class="flex items-center justify-between">
              <p class="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">Por comprar</p>
              <span class="pill-tag">${pendCompras} pend.</span>
            </div>
            <div class="space-y-1.5">
              ${S.data.compras.map(c => `
                <button data-compra="${esc(c.id)}" aria-pressed="${!!c.hecho}" ${S.writing ? "disabled" : ""} class="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.05] text-left text-xs cursor-pointer">
                  <span class="w-4 h-4 rounded flex items-center justify-center border ${c.hecho ? "border-transparent font-bold" : "border-white/25"}" style="${c.hecho ? "background: var(--accent); color: var(--on-accent);" : ""}">
                    ${c.hecho ? "✓" : ""}
                  </span>
                  <span class="${c.hecho ? "line-through text-zinc-500" : "text-zinc-200"}">${esc(c.texto)}</span>
                </button>
              `).join("")}
            </div>
            <form id="qsForm" class="flex gap-2 pt-1">
              <input id="qsInput" type="text" aria-label="Añadir algo para comprar" autocomplete="off" placeholder="Añadir algo para comprar…" class="glass-input flex-1 text-xs" />
              <button type="submit" aria-label="Añadir compra" class="pill-btn pill-primary text-xs px-3.5">+</button>
            </form>
          </div>
        </div>
      </div>

      <div class="glass-box p-4">
        <p class="text-[11px] uppercase tracking-wider font-semibold text-zinc-400 mb-1">Atajos</p>
        <p class="text-xs text-zinc-400">Ctrl / ⌘ K: buscar · N: nueva · /: filtrar · C: copiar · P: fijar</p>
      </div>
    </div>
  `;
}

async function addCompra(texto){
  if(!texto||!texto.trim())return;
  if(S.pending.has("compras"))return toast("Espera a que carguen las compras.");
  const epoch=S.epoch;S.writing=true;
  try{
    const {data,error}=await db.from(table.compras).insert({texto:texto.trim()}).select().single();
    if(epoch!==S.epoch)return;
    if(error)throw error;
    S.data.compras.unshift(data);
  }finally{
    if(epoch===S.epoch){S.writing=false;renderDetail()}
  }
}
async function toggleCompra(id){
  const item=S.data.compras.find(x=>uid(x.id)===uid(id));
  if(!item||S.writing||S.pending.has("compras"))return;
  const epoch=S.epoch;S.writing=true;
  try{
    const {data,error}=await db.from(table.compras).update({hecho:!item.hecho}).eq("id",id).select().single();
    if(error)throw error;
    if(epoch!==S.epoch)return;
    const i=S.data.compras.findIndex(x=>uid(x.id)===uid(id));
    if(i>=0)S.data.compras[i]=data;
  }catch(e){toast(errorMessage(e))}
  finally{S.writing=false;renderDetail()}
}

function renderDetail(){
  const r = current(), k = S.selected?.k;
  const readingClass = !!r && k === "clase";
  $("#recordList").hidden = readingClass||isTodayView()||isNotebookView()||(isMotoView()&&!r&&garage.tab!=="service");
  let html;
  if(isTodayView()){
    html=todayHome();
  }else if(isNotebookView()&&!r){
    html=notebookHome();
  }else if (r) {
    const meta = k === "soporte" ? [singular[r.tipo], r.aplicacion, r.categoria] :
      k === "mantenimiento" ? [maintenanceMeta(r)] : k === "personal" ? [r.categoria, r.dato_clave] :
      [k === "clase" ? "Clase" : taskTypeLabel(r),
        subject(r.materia_id), dateText(r.fecha), r.modulo];
    const pin = k === "soporte" || k === "personal";
    const process = k === "soporte" && r.tipo === "proceso";
    const copyLabel = k === "personal" ? "Copiar notas (C)" :
      r.tipo === "plantilla" ? "Copiar plantilla (C)" :
      k === "soporte" && r.tipo === "nota" && learningContent(r.contenido).commands ?
        "Copiar comandos (C)" : "Copiar contenido (C)";
    html = `<article class="max-w-3xl mx-auto space-y-5 record-detail${readingClass ? " class-detail" : ""}${k==="mantenimiento"?" moto-record":""}"${k==="mantenimiento"?' tabindex="-1"':""}>
      <div class="flex flex-wrap items-center gap-2">
        ${action("back", "← Volver", "pill-btn text-xs py-1 px-3")}
        ${meta.filter(Boolean).map(t => `<span class="pill-tag">${esc(t)}</span>`).join("")}
      </div>
      <h1 class="font-serif-editorial text-4xl sm:text-5xl text-white leading-tight">${esc(titleOf(r))}</h1>
      <div class="actions">
        ${pin ? action("pin", r.fijado ? "◆ Desfijar (P)" : "Fijar (P)", "pill-btn text-xs") : ""}
        ${pin && !process && r.contenido ? action("copy", copyLabel, "pill-btn pill-primary text-xs") : ""}
        ${k === "soporte" && r.tipo === "plantilla" && r.cierre ? action("copyend", "Copiar cierre (Shift+C)", "pill-btn text-xs") : ""}
        ${r.part?action("edit","Editar compra"):action("edit", r.programado?"Editar programación":"Editar")+action("delete", "Borrar", "btn danger")}
      </div>
      ${k === "mantenimiento" ? maintenanceDetail(r) : k === "personal" ? personalDetail(r) : k === "soporte" ? supportDetail(r) : academicDetail(k,r)}
    </article>`;
  } else if (isUni() && S.view === "calendario") {
    html = `<div class="max-w-4xl mx-auto space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p class="text-[11px] uppercase tracking-widest font-semibold text-zinc-400">${S.group ? esc(subject(S.group)) : "Universidad"}</p>
          <h1 class="font-serif-editorial text-4xl sm:text-5xl text-white">Calendario</h1>
        </div>
        <div class="actions">${universityLinkActions("plan")}${universityLinkActions("onedrive")}${S.group?action("editschedule","Editar horario"):""}<button type="button" data-view="resumen" class="pill-btn text-xs">← Volver a Resumen</button></div>
      </div>
      ${calendar(true)}
    </div>`;
  } else {
    html = isMotoView() ? "" : isUni() ? uniHome() : isPersonal() ? personalHome() : supportHome();
  }
  const alert=loadAlert();
  $("#detail").innerHTML = (isTodayView()?`<div id="today-errors">${alert}</div>`:alert) +
    (isMotoView()&&!r?motoHome():"") + html;
  if(isMotoView()&&!r)garage.bind();
  const odometer=$("#moto-odometer");
  if(odometer)odometer.onsubmit=saveMotoOdometer;
  const form = $("#qsForm");
  if (form) form.onsubmit = async e => {
    e.preventDefault();
    if (S.writing) return;
    const input = $("#qsInput");
    const text = input.value.trim();
    if (!text) return;
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      await addCompra(text);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      button.disabled = false;
    }
  };
}

/*RT-START*/
// ───────────── Notas con formato ─────────────
const RT="\x3c!--rt-->";
let rtSel=null,rtInit="";
const OK_TAGS=new Set("P DIV BR B STRONG I EM U S STRIKE SUB SUP H1 H2 H3 UL OL LI BLOCKQUOTE PRE CODE A SPAN HR FONT".split(" "));
const DROP_TAGS=new Set("SCRIPT STYLE IFRAME OBJECT EMBED LINK META NOSCRIPT TEMPLATE SVG MATH FORM INPUT BUTTON TEXTAREA SELECT".split(" "));
const NOTE_MONO="ui-monospace, Consolas, monospace";
const NOTE_FONT_GROUPS=[
  ["Sin remates",[
    ["Inter","Inter, system-ui, sans-serif"],
    ["DM Sans","'DM Sans', Arial, sans-serif",true],
    ["Source Sans 3","'Source Sans 3', Arial, sans-serif",true],
    ["Atkinson Hyperlegible","'Atkinson Hyperlegible', Arial, sans-serif",true],
    ["Nunito","Nunito, Arial, sans-serif",true],
    ["Arial","Arial, sans-serif"],
    ["Calibri","Calibri, Arial, sans-serif"],
    ["Verdana","Verdana, sans-serif"]
  ]],
  ["Con remates",[
    ["Lora","Lora, Georgia, serif",true],
    ["Source Serif 4","'Source Serif 4', Georgia, serif",true],
    ["Playfair Display","'Playfair Display', Georgia, serif",true],
    ["Literata","Literata, Georgia, serif",true],
    ["Instrument Serif","'Instrument Serif', Georgia, serif"],
    ["Georgia","Georgia, serif"],
    ["Century","Century, Georgia, serif"],
    ["Times New Roman","'Times New Roman', Georgia, serif"]
  ]],
  ["Monoespaciadas",[
    ["IBM Plex Mono","'IBM Plex Mono', Consolas, monospace",true],
    ["JetBrains Mono","'JetBrains Mono', Consolas, monospace",true],
    ["Consolas","Consolas, ui-monospace, monospace"],
    ["Monoespaciada",NOTE_MONO]
  ]],
  ["Manuscritas",[
    ["Caveat","Caveat, 'Segoe Print', cursive","wght@400;700"],
    ["Patrick Hand","'Patrick Hand', 'Segoe Print', cursive",""]
  ]]
];
const NOTE_FONTS=NOTE_FONT_GROUPS.flatMap(([,fonts])=>fonts);
const RT_SIZES=[10,13,16,18,24,32,48];
const RT_SIZE_NAMES=["x-small","small","medium","large","x-large","xx-large","xxx-large"];
const NOTE_STYLES=[
  ["<p>","Texto normal","paragraph"],
  ["<h1>","Título 1","heading-one"],
  ["<h2>","Título 2","heading-two"],
  ["<h3>","Subtítulo","heading-three"],
  ["<blockquote>","Cita","quote"],
  ["<pre>","Código","code"]
];
const RT_ALIGN={left:"justifyLeft",center:"justifyCenter",right:"justifyRight",justify:"justifyFull"};
const NOTE_TOGGLES=["bold","italic","underline","strikeThrough","subscript","superscript","insertUnorderedList","insertOrderedList"];
const colorOk=v=>/^(#[0-9a-f]{3,8}|rgba?\([\d\s,.%\/]+\))$/i.test(v||"");
function noteFont(value){
  const first=String(value||"").split(",")[0].trim().replace(/^['"]|['"]$/g,"").toLowerCase();
  if(["mono","monospace","ui-monospace"].includes(first))return NOTE_MONO;
  return NOTE_FONTS.find(([name])=>name.toLowerCase()===first)?.[1];
}
function loadNoteFonts(){
  if($("#note-fonts"))return;
  const url=new URL("https://fonts.googleapis.com/css2");
  for(const [name,,styles] of NOTE_FONTS){
    if(styles===undefined)continue;
    const axes=styles===true?"ital,wght@0,400;0,700;1,400;1,700":styles;
    url.searchParams.append("family",name+(axes?":"+axes:""));
  }
  url.searchParams.set("display","swap");
  const sheet=document.createElement("link");
  sheet.id="note-fonts";sheet.rel="stylesheet";sheet.href=url.href;
  document.head.append(sheet);
}
function noteFontSize(value,legacy){
  const keyword=value==="xx-small"?0:RT_SIZE_NAMES.indexOf(value);
  const px=RT_SIZES[keyword] ?? (/^[1-7]$/.test(legacy||"") ? RT_SIZES[Number(legacy)-1] : null);
  if(px!==null)return `${px}px`;
  const numeric=/^(\d+(?:\.\d+)?)(px|pt)$/.exec(value);
  if(!numeric)return "";
  const size=Number(numeric[1])*(numeric[2]==="pt"?4/3:1);
  return size>=8&&size<=96 ? value : "";
}
function cleanStyle(el){
  const s=el.style,o=[],legacyFont=el.tagName==="FONT";
  const font=noteFont(s.fontFamily||(legacyFont&&el.getAttribute("face")));
  const size=noteFontSize(s.fontSize,legacyFont&&el.getAttribute("size"));
  const color=s.color||(legacyFont&&el.getAttribute("color"));
  if(font)o.push("font-family:"+font);
  if(size)o.push("font-size:"+size);
  if(colorOk(color))o.push("color:"+color);
  if(colorOk(s.backgroundColor))o.push("background-color:"+s.backgroundColor);
  const align=s.textAlign||el.getAttribute("align");
  if(["left","center","right","justify","start","end"].includes(align))o.push("text-align:"+align);
  if(["sub","super"].includes(s.verticalAlign))o.push("vertical-align:"+s.verticalAlign);
  let hasIndent=false;
  for(const property of ["margin-left","margin-right","margin-inline-start","margin-inline-end"]){
    const indent=s.getPropertyValue(property);
    if(/^\d{1,3}px$/.test(indent)&&parseInt(indent,10)<=320){
      o.push(property+":"+indent);
      hasIndent=true;
    }
  }
  if(el.tagName==="BLOCKQUOTE"&&hasIndent&&(s.borderLeftStyle==="none"||s.borderLeftWidth==="0px")){
    o.push("border:0","padding:0");
  }
  if(/^(bold|[6-9]00)$/.test(s.fontWeight))o.push("font-weight:700");
  if(s.fontStyle==="italic")o.push("font-style:italic");
  const td=s.textDecorationLine||s.textDecoration||"",u=td.includes("underline"),l=td.includes("line-through");
  if(u||l)o.push("text-decoration:"+[u&&"underline",l&&"line-through"].filter(Boolean).join(" "));
  return o.join(";");
}
function cleanHtml(html){
  const doc=new DOMParser().parseFromString("<body>"+html+"</body>","text/html");
  (function walk(node){
    for(const el of [...node.children]){
      if(DROP_TAGS.has(el.tagName)){el.remove();continue}
      walk(el);
      if(!OK_TAGS.has(el.tagName)){el.replaceWith(...el.childNodes);continue}
      const style=cleanStyle(el),href=el.tagName==="A"?httpsUrl(el.getAttribute("href")):"";
      let target=el;
      if(el.tagName==="FONT"){
        target=doc.createElement("span");
        target.append(...el.childNodes);
        el.replaceWith(target);
      }else{
        for(const a of [...el.attributes])el.removeAttribute(a.name);
      }
      if(style)target.setAttribute("style",style);
      if(target.tagName==="A"){
        if(!href){target.replaceWith(...target.childNodes);continue}
        target.setAttribute("href",href);target.setAttribute("target","_blank");target.setAttribute("rel","noopener noreferrer");
      }
    }
  })(doc.body);
  return doc.body.innerHTML;
}
const plain=s=>!s?"":String(s).startsWith(RT)?
  new DOMParser().parseFromString(cleanHtml(s.slice(RT.length)),"text/html").body.textContent.replace(/\s+/g," ").trim():s;
function noteView(s,empty="Aún no hay notas para esta clase."){
  if(!s)return `<p class="muted">${esc(empty)}</p>`;
  if(!String(s).startsWith(RT))return `<div class="doc">${prose(s)}</div>`;
  const html=cleanHtml(s.slice(RT.length));
  if(html.includes("font-family:"))loadNoteFonts();
  return `<div class="rt">${html}</div>`;
}
function rtValue(){
  const ed=$("#rtEd");if(!ed)return "";
  const h=cleanHtml(ed.innerHTML),body=new DOMParser().parseFromString(h,"text/html").body;
  return (body.textContent.trim()||body.querySelector("hr"))?RT+h:"";
}
function rtCmd(cmd,val){
  const ed=$("#rtEd");if(!ed)return;
  ed.focus({preventScroll:true});
  if(rtSel&&ed.contains(rtSel.commonAncestorContainer)){
    const selection=getSelection();
    selection.removeAllRanges();
    selection.addRange(rtSel);
  }
  if(cmd==="link"){
    const url=prompt("Enlace HTTPS","https://");
    if(url===null)return;
    val=httpsUrl(url);
    if(!val)return toast("Enlace no válido.");
    cmd="createLink";
  }
  document.execCommand("styleWithCSS",false,true);
  document.execCommand(cmd,false,val);
  rememberNoteSelection();
}
function rtField(v,label="Notas de la clase"){
  loadNoteFonts();
  const html=!v?"":String(v).startsWith(RT)?cleanHtml(v.slice(RT.length)):prose(v).replace(/\n/g,"<br>");
  const sel=(k,ph,opts)=>`<select data-rt="${k}" aria-label="${ph}"><option value="">${ph}</option>${
    opts.map(([a,b])=>`<option value="${esc(a)}">${esc(b)}</option>`).join("")}</select>`;
  const btn=(c,label,tip)=>`<button type="button" class="rtb" data-cmd="${c}" title="${tip}" aria-label="${tip}"${
    NOTE_TOGGLES.includes(c)?' aria-pressed="false"':""}>${label}</button>`;
  const group=(name,controls)=>`<div class="rtgroup" role="group" aria-label="${name}">${controls}</div>`;
  const choice=(cmd,value,name,cls,font)=>`<button type="button" class="rt-preview-option ${cls}"
    aria-pressed="false" data-rt-pick="${cmd}" data-rt-value="${esc(value)}"${font?` style="font-family:${esc(font)}"`:""}>${esc(name)}</button>`;
  const preview=(cmd,label,options)=>`<details class="rt-picker" data-rt-picker="${cmd}">
    <summary>${label}<span class="rt-current" hidden></span></summary>
    <div class="rt-picker-options" role="group" aria-label="${label}">${options}</div>
  </details>`;
  const headings=NOTE_STYLES.map(([value,name,cls])=>choice("formatBlock",value,name,cls)).join("");
  const fonts=NOTE_FONT_GROUPS.map(([name,entries])=>`<div class="rt-font-group" role="group" aria-label="${name}">
    <span aria-hidden="true">${name}</span>
    ${entries.map(([font,stack])=>choice("fontName",stack,font,"font",stack)).join("")}
  </div>`).join("");
  return `<div class="stack"><span id="rtLabel" class="lbl">${esc(label)}</span><div class="class-notebook">
    <div class="rtbar" role="group" aria-label="Formato del texto">
      ${group("Historial",btn("undo","↶","Deshacer") + btn("redo","↷","Rehacer"))}
      ${group("Tipografía",
        preview("formatBlock","Estilo",headings) +
        preview("fontName","Fuente",fonts) +
        sel("size","Tamaño",RT_SIZES.map((size,index)=>[index+1,`${size} px`])))}
      ${group("Énfasis",
        btn("bold","<b>N</b>","Negrita (Ctrl+B)") + btn("italic","<i>K</i>","Cursiva (Ctrl+I)") +
        btn("underline","<u>S</u>","Subrayado (Ctrl+U)") + btn("strikeThrough","<s>ab</s>","Tachado") +
        btn("subscript","x<sub>2</sub>","Subíndice") + btn("superscript","x<sup>2</sup>","Superíndice"))}
      ${group("Color",
        sel("color","Color",[["#a3213d","Rojo"],["#252830","Tinta oscura"],["#c58b2a","Dorado"],["#2f9e6e","Verde"],["#3b82f6","Azul"],["#8b5cf6","Morado"],["#db6d29","Naranja"],["#e35ca3","Rosa"],["#8b8b97","Gris"]]) +
        sel("hilite","Resaltar",[["rgba(250,204,21,.4)","Amarillo"],["rgba(74,222,128,.35)","Verde"],["rgba(96,165,250,.35)","Azul"],["rgba(244,114,182,.35)","Rosa"],["transparent","Quitar resaltado"]]))}
      ${group("Párrafo",
        sel("align","Alinear",[["left","Izquierda"],["center","Centrar"],["right","Derecha"],["justify","Justificar"]]) +
        btn("insertUnorderedList","• Viñetas","Lista con viñetas") + btn("insertOrderedList","1. Lista","Lista numerada") +
        btn("outdent","⇤","Reducir sangría") + btn("indent","⇥","Aumentar sangría"))}
      ${group("Insertar y limpiar",
        btn("link","Enlace","Insertar enlace") + btn("insertHorizontalRule","—","Línea separadora") +
        btn("removeFormat","Aa ✕","Quitar formato"))}
    </div>
    <div id="rtEd" class="rt class-note-paper" contenteditable="true" role="textbox" aria-multiline="true"
      aria-labelledby="rtLabel" data-placeholder="Escribe tus notas…">${html}</div>
    </div></div><input type="hidden" name="resumen">`;
}
function showNoteOption(command,value){
  const picker=$(`.rt-picker[data-rt-picker="${command}"]`);
  if(!picker)return;
  const previous=picker.querySelector('button[aria-pressed="true"]');
  const next=[...picker.querySelectorAll("button")].find(button=>button.dataset.rtValue===value);
  if((previous||undefined)===next)return;
  previous?.setAttribute("aria-pressed","false");
  next?.setAttribute("aria-pressed","true");
  const current=picker.querySelector(".rt-current");
  current.textContent=next?.textContent||"";
  current.hidden=!next;
}
function rememberNoteSelection(){
  const ed=$("#rtEd"),s=getSelection();
  if(!ed||!s.rangeCount||!ed.contains(s.anchorNode)||!ed.contains(s.focusNode))return;
  rtSel=s.getRangeAt(0).cloneRange();
  const block=document.queryCommandValue("formatBlock").toLowerCase().replace(/[<>]/g,"");
  showNoteOption("formatBlock",`<${!block||block==="div"?"p":block}>`);
  showNoteOption("fontName",noteFont(document.queryCommandValue("fontName")));
  for(const button of document.querySelectorAll('.rtbar [data-cmd][aria-pressed]')){
    const pressed=String(document.queryCommandState(button.dataset.cmd));
    if(button.getAttribute("aria-pressed")!==pressed)button.setAttribute("aria-pressed",pressed);
  }
}
document.addEventListener("selectionchange",rememberNoteSelection);
document.addEventListener("mousedown",e=>{
  if(!e.target.closest?.(".rtbar"))return;
  rememberNoteSelection();
  if(e.target.closest(".rtb,.rt-preview-option"))e.preventDefault();
});
document.addEventListener("click",e=>{
  for(const picker of document.querySelectorAll(".rt-picker[open]")){
    if(!picker.contains(e.target))picker.open=false;
  }
});
document.addEventListener("change",e=>{
  const k=e.target.dataset?.rt,v=e.target.value;if(!k||!v)return;
  e.target.value="";
  if(k==="align")rtCmd(RT_ALIGN[v]);
  else rtCmd({size:"fontSize",color:"foreColor",hilite:"hiliteColor"}[k],v);
});
document.addEventListener("paste",e=>{
  if(!e.target.closest?.("#rtEd"))return;
  e.preventDefault();
  const h=e.clipboardData.getData("text/html"),tx=e.clipboardData.getData("text/plain");
  document.execCommand("insertHTML",false,h?cleanHtml(h):esc(tx).replace(/\n/g,"<br>"));
});
const discardOk=()=>!(hasNoteEditor(S.edit?.k)&&rtValue()!==rtInit)||confirm("Tienes cambios sin guardar en las notas. ¿Descartarlos?");
/*RT-END*/

// ───────────── Editor ─────────────
const field=(name,label,value="",type="text",attrs="")=>
  `<label class="field"><span>${esc(label)}</span><input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const area=(name,label,value="",attrs="")=>
  `<label class="field"><span>${esc(label)}</span><textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
const selectField=(name,label,options)=>
  `<label class="field"><span>${esc(label)}</span><select name="${name}">${options}</select></label>`;
function scheduleRow(slot={dia:0,inicio:"",fin:""}){
  return `<fieldset class="schedule-slot">
    ${selectField("dia","Día",weekdays.map((day,i)=>option(i,day,slot.dia)).join(""))}
    ${field("inicio","Desde",slot.inicio,"time","required")}
    ${field("fin","Hasta",slot.fin,"time","required")}
    <button type="button" class="btn" data-remove-slot aria-label="Quitar bloque de horario">Quitar</button>
  </fieldset>`;
}
const form=$("#editForm");
const editorSaveButtons=[$("#saveTop"),$("#save")];
form.addEventListener("click",e=>{
  const button=e.target.closest("[data-add-slot],[data-remove-slot]");
  if(!button||S.writing)return;
  if(button.hasAttribute("data-add-slot")){
    const slots=$("#scheduleSlots");
    slots.insertAdjacentHTML("beforeend",scheduleRow());
    slots.lastElementChild.querySelector("select").focus();
  }else{
    button.closest("fieldset").remove();
    form.querySelector("[data-add-slot]").focus();
  }
});
function edit(k,r=null,preset={}){
  if(k==="mantenimiento"&&r?.part)return garage.editor(r.part);
  const requiredTables=k==="tarea"?["tarea","materia","clase"]:k==="clase"?["clase","materia"]:
    k==="horario"||k==="carpeta"?["materia"]:k==="mantenimiento"?["mantenimiento","moto"]:k==="moto"?["moto","rodaje"]:[k];
  if(S.writing||requiredTables.some(key=>S.pending.has(key)))return toast("Espera a que termine la operación.");
  if(notebookTables.includes(k)&&!bookReady())return toast("El cuaderno todavía no está disponible.");
  const sections=k==="pagina"?bookSections():[];
  if(k==="seccion"&&!find("materia",S.group))return;
  if(k==="pagina"&&!sections.length)return toast("Crea una sección para guardar la página.");
  if((k==="clase"||k==="tarea")&&!S.data.materia.length){
    toast("Primero crea la materia. Después podrás añadir clases y actividades.");return edit("materia");
  }
  S.edit={k,id:r?.id??null}; $("#formErr").textContent="";
  if(isNotebookView())S.edit.bookMatter=S.group;
  editorSaveButtons.forEach(button=>button.disabled=false);
  let html="",title="";
  if(k==="name"){
    title="Tu nombre";html=field("nombre","Cómo quieres que te salude",displayName(),"text",'required maxlength="60"');
  }else if(Object.hasOwn(universityLinks,k)){
    const config=universityLinks[k];
    title=config.title;
    html=field(config.field,"Enlace HTTPS",S.user?.user_metadata?.[config.field],"url",
      'maxlength="2048" placeholder="https://…"')+
      `<p class="muted">Deja el campo vacío para quitar el enlace.</p>`;
  }else if(k==="seccion"){
    title=r?"Renombrar sección":"Nueva sección";
    html=field("titulo","Nombre de la sección",r?.titulo,"text",'required maxlength="120"');
  }else if(k==="pagina"){
    title=r?"Editar página":"Nueva página";
    html=selectField("seccion_id","Sección",sections.map(s=>option(s.id,s.titulo,r?.seccion_id||preset.seccion_id)).join(""))+
      field("titulo","Título de la página",r?.titulo??preset.titulo,"text",'required maxlength="200"')+
      rtField(r?.resumen??preset.resumen,"Notas de la página");
  }else if(k==="materia"){
    title=r?"Editar materia":"Nueva materia";
    html=field("nombre","Nombre de la materia",r?.nombre,"text",'required maxlength="100" placeholder="Cálculo 2"')+
      field("semestre","Semestre o periodo",r?.semestre,"text",'maxlength="80" placeholder="2026-2"');
  }else if(k==="carpeta"){
    title="Carpeta de la materia";
    html=`<p class="muted">${esc(r.nombre)}</p>`+
      field("carpeta_url","Enlace a la carpeta",r.carpeta_url,"url",'maxlength="2048" placeholder="https://…"')+
      (r.carpeta_url?'<p class="muted">Deja el campo vacío para quitar el enlace.</p>':"");
  }else if(k==="horario"){
    title="Horario semanal";
    html=`<p class="muted">${esc(r.nombre)}</p><div class="grid2">
      ${field("desde","Inicio del período",r.horarios?.desde,"date")}
      ${field("hasta","Fin del período",r.horarios?.hasta,"date")}</div>
      <div id="scheduleSlots" class="stack">${scheduleSlots(r).map(scheduleRow).join("")}</div>
      <button type="button" class="btn" data-add-slot>Añadir día y hora</button>`;
  }else if(k==="soporte"){
    title=r?"Editar entrada":"Nueva entrada";
    const typ=r?.tipo||(Object.hasOwn(types,S.view)?S.view:"plantilla");
    const note=r?.tipo==="nota"?learningContent(r.contenido):null;
    html=selectField("tipo","Tipo de entrada",Object.keys(types).map(v=>option(v,singular[v],typ)).join(""))+
      `<div class="grid2">${field("aplicacion","Aplicación",r?.aplicacion??S.group,"text",'required maxlength="80" list="applist"')}
      ${field("categoria","Categoría · opcional",r?.categoria,"text",'maxlength="80" list="catlist"')}</div>
      <datalist id="applist">${unique(S.data.soporte.map(a=>a.aplicacion)).map(v=>option(v,v)).join("")}</datalist>
      <datalist id="catlist">${unique(S.data.soporte.map(a=>a.categoria)).map(v=>option(v,v)).join("")}</datalist>`+
      field("titulo","Título",r?.titulo,"text",'required maxlength="200"')+
      `<div id="supportContext">${area("descripcion","Cuándo usarlo",r?.descripcion)}</div>
      <div id="procFields" class="stack">${field("manual_url","Manual de Google Drive · enlace HTTPS",r?.manual_url,"url")}
      ${selectField("plantilla_ref","Plantilla vinculada",option("","Ninguna",r?.plantilla_ref)+
        S.data.soporte.filter(x=>x.tipo==="plantilla"&&uid(x.id)!==uid(r?.id)).map(x=>
          option(x.id,x.aplicacion+" · "+x.titulo,r?.plantilla_ref)).join(""))}</div>`+
      `<div id="learningFields" class="stack">${area("comandos","Comandos · opcional","\n"+(note?.commands||""),
        'class="mono" rows="4" spellcheck="false" placeholder="ipconfig /all"')}
      ${area("pasos","Lista de comprobación · opcional",note?.steps,'rows="4" placeholder="Escribe un paso por línea"')}</div>`+
      area("contenido","Contenido",note?note.notes:r?.contenido,'rows="7"')+
      `<small id="supportHint"></small>
      <div id="ticketFields">${area("cierre","Cierre del ticket · opcional",r?.cierre,'maxlength="500"')}</div>`;
  }else if(k==="personal"){
    title=r?"Editar entrada":"Nueva entrada personal";
    html=`<div class="grid2">${field("categoria","Categoría · opcional",r?.categoria??S.group,"text",'maxlength="80" list="persCatList"')}
      ${field("titulo","Título",r?.titulo,"text",'required maxlength="200"')}</div>
      <datalist id="persCatList">${unique(S.data.personal.map(a=>a.categoria)).map(v=>option(v,v)).join("")}</datalist>`+
      field("dato_clave","Dato clave · opcional",r?.dato_clave,"text",'maxlength="80" placeholder="$95.000 COP, o 2.450 / 3.000 km"')+
      area("contenido","Notas",r?.contenido,'rows="6"')+
      area("pasos","Lista de pasos · opcional, uno por línea",personalSteps(r).map(p=>p.text).join("\n"))+
      field("enlace_url","Enlace · opcional",r?.enlace_url,"url");
  }else if(k==="mantenimiento"){
    const tracking=r?.seguimiento||preset.seguimiento||"";
    const recurring=recurringServices[tracking];
    const completing=!!(r?.programado&&preset.completar);
    const planned=!!(r?.programado&&!completing);
    S.edit.programado=planned;
    title=completing?"Registrar cambio realizado":planned?"Editar programación":r?"Editar mantenimiento":"Registrar mantenimiento";
    html=selectField("seguimiento","Seguimiento fijo",option("","Solo historial",tracking)+
      Object.entries(recurringServices).map(([key,service])=>option(key,service.label,tracking)).join(""))+
      field("titulo","Mantenimiento",r?.titulo??recurring?.title,"text",'required maxlength="200" placeholder="Mantenimiento general"')+
      `<div class="grid2">${field("fecha","Fecha · si la conoces",completing?today():r?r.fecha:preset.fecha===null?"":today(),"date")}
        ${field("km",planned?"Kilometraje programado":"Kilometraje del servicio",completing?preset.km:r?r.km:preset.km,"number",'min="0" max="2147483647" step="1" placeholder="17000"')}</div>`+
      area("contenido",planned?"Nota de la programación":"Trabajos realizados · uno por línea",completing?recurring.work:r?.contenido??recurring?.work,'required maxlength="8000" rows="6"')+
      `<fieldset class="maintenance-plan"><legend>Próximo mantenimiento · opcional</legend><div class="grid2">
        ${field("plazo_cantidad","Cantidad",r?.plazo_cantidad,"number",'min="1" max="365" step="1" placeholder="3"')}
        ${selectField("plazo_unidad","Unidad",option("","Selecciona una unidad",r?.plazo_unidad)+
          Object.entries(serviceIntervals).map(([key,[,label]])=>option(key,label,r?.plazo_unidad)).join(""))}
      </div>${field("intervalo_km",planned?"Intervalo después del cambio (km)":"Intervalo desde este servicio (km)",r?r.intervalo_km:preset.intervalo_km,"number",'min="1" max="2147483647" step="1" placeholder="2500"')}</fieldset>`;
    if(!planned)html+=`<fieldset class="maintenance-plan"><legend>Repuestos y factura · opcional</legend>
      <div class="grid2">
        ${field("aceite_marca","Marca del aceite",r?.aceite_marca,"text",'maxlength="120"')}
        ${field("filtro_referencia","Referencia del filtro",r?.filtro_referencia,"text",'maxlength="120"')}
      </div>
      ${field("costo","Costo (COP)",r?.costo,"number",'min="0" max="2147483647" step="1"')}
      <label class="field"><span>Foto de la factura</span><input name="foto_factura" type="file" accept="image/jpeg,image/png,image/webp">
        <small>JPG, PNG o WebP · hasta 5 MB</small></label>
      ${r?.factura_path?'<label class="moto-remove-receipt"><input type="checkbox" name="retirar_factura"> Quitar la foto adjunta</label>':""}
    </fieldset>`;
  }else if(k==="moto"){
    title="Garaje moto";
    html=`<div class="grid2">${field("km_actual","Kilometraje actual",r?.km_actual,"number",'min="0" step="1"')}
      ${field("km_objetivo","Próximo mantenimiento (km)",r?.km_objetivo,"number",'min="0" step="1"')}</div>`+
      field("nota","Nota · opcional",r?.nota,"text",'maxlength="140" placeholder="Revisar cadena"');
  }else{
    const mid=r?.materia_id||preset.materia_id||S.group||S.data.materia[0].id;
    const subj=selectField("materia_id","Materia",S.data.materia.map(m=>option(m.id,
      m.nombre+(m.semestre?" · "+m.semestre:""),mid)).join(""));
    const name=field("titulo","Título",r?.titulo,"text",'required maxlength="200"');
    if(k==="clase"){
      title=r?"Editar clase":"Nueva clase";
      html=subj+name+`<div class="grid2">${field("fecha","Fecha de clase",r?.fecha||today(),"date","required")}
        ${field("modulo","Módulo o tema",r?.modulo,"text",'list="modlist" maxlength="120" placeholder="Sumas de Riemann"')}</div>
        <datalist id="modlist"></datalist>`+
        rtField(r?.resumen)+
        field("archivo_url","Apunte en OneDrive · enlace HTTPS",r?.archivo_url,"url");
    }else{
      const typ=r?.es_parcial?"parcial":r?.tipo||preset.tipo||"actividad";
      title=r?"Editar registro":preset.agenda?"Registrar en la agenda":typ==="evaluacion"?"Nueva evaluación":"Nueva actividad";
      html=subj+selectField("tipo","Tipo",option("actividad","Actividad",typ)+option("evaluacion","Evaluación",typ)+
        (supportsPartials()?option("parcial","Parcial",typ):""))+
        name+selectField("clase_id","Clase de origen · opcional","")+
        `<div class="grid2">${field("fecha","Fecha de entrega o evaluación",r?r.fecha:preset.fecha,"date")}
        ${selectField("estado","Estado",Object.entries(states).map(([v,t])=>option(v,t,r?.estado||"pendiente")).join(""))}</div>
        <div id="pesoField">${field("peso","Peso en la nota (%) · opcional",r?.peso,"number",'min="0" max="100" step="0.01"')}</div>`+
        area("descripcion","Instrucciones o notas",r?.descripcion)+
        field("archivo_url","Archivo o carpeta en OneDrive · enlace HTTPS",r?.archivo_url,"url");
    }
  }
  $("#editorTitle").textContent=title; $("#formFields").innerHTML=html;
  $("#editor").classList.toggle("wide",hasNoteEditor(k));
  syncFields(r?.clase_id||preset.clase_id||"");
  $("#editor").showModal();
  rtSel=null;
  if(hasNoteEditor(k)){applyTheme();document.execCommand("defaultParagraphSeparator",false,"p");rtInit=rtValue()}
  (form.querySelector('[name="titulo"],[name="nombre"]')||form.querySelector("input"))?.focus();
}
function syncFields(chosen){
  const k=S.edit?.k,el=form.elements;
  if(k==="soporte"){
    const proc=el.tipo.value==="proceso";
    const note=el.tipo.value==="nota";
    for(const [id,visible] of [["supportContext",proc||note],["procFields",proc],["learningFields",note],
      ["ticketFields",!proc&&!note]]){
      const group=$("#"+id);
      group.hidden=!visible;
      group.querySelectorAll("input,textarea,select").forEach(field=>field.disabled=!visible);
    }
    $("#editorTitle").textContent=S.edit.id!=null?
      (note?"Editar aprendizaje":"Editar entrada"):(note?"Nuevo aprendizaje":"Nueva entrada");
    el.aplicacion.previousElementSibling.textContent=note?"Sistema o herramienta":"Aplicación";
    el.descripcion.previousElementSibling.textContent=note?"Cuándo usarlo · opcional":"Cuándo usar este proceso";
    el.descripcion.placeholder=note?"Ej. Windows está conectado a la red, pero no tiene Internet":"";
    el.contenido.previousElementSibling.textContent=note?"Qué revisar y qué hacer · opcional":"Contenido";
    el.contenido.placeholder=note?"Ej. Revisa la dirección IP y la puerta de enlace.":"";
    el.contenido.rows=note?5:7;
    $("#supportHint").hidden=note;
    $("#supportHint").textContent=proc?"Escribe un paso por línea.":
      "Usa {{usuario}}, {{ticket}} u otros campos tanto en el texto como en el cierre.";
  }else if(k==="clase"){
    $("#modlist").innerHTML=unique(S.data.clase.filter(c=>c.materia_id===el.materia_id.value)
      .map(c=>c.modulo)).map(x=>option(x,x)).join("");
  }else if(k==="tarea"){
    const chosenId=chosen??el.clase_id.value;
    el.clase_id.innerHTML=option("","Sin vincular",chosenId)+S.data.clase
      .filter(c=>c.materia_id===el.materia_id.value).sort((a,b)=>b.fecha.localeCompare(a.fecha))
      .map(c=>option(c.id,dateText(c.fecha)+" · "+c.titulo,chosenId)).join("");
    const evalType=el.tipo.value!=="actividad";
    $("#pesoField").hidden=!evalType;el.peso.disabled=!evalType;
  }
}
form.addEventListener("change",e=>{if(["materia_id","tipo"].includes(e.target.name))syncFields()});
function values(){
  if(hasNoteEditor(S.edit?.k))form.elements.resumen.value=rtValue();
  const d=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,String(v).trim()]));
  for(const k of ["manual_url","archivo_url","enlace_url","carpeta_url",...Object.values(universityLinks).map(link=>link.field)]){
    if(d[k]&&!httpsUrl(d[k]))throw Error("El enlace debe ser una dirección HTTPS válida.");
  }
  for(const k of ["nombre","titulo","aplicacion"]){
    if(k in d && !d[k])throw Error("Completa los campos obligatorios sin dejar solo espacios.");
  }
  const k=S.edit.k;
  if(k==="name")return {nombre:d.nombre};
  if(Object.hasOwn(universityLinks,k)){
    const linkField=universityLinks[k].field;
    return {[linkField]:httpsUrl(d[linkField])||null};
  }
  if(k==="materia")return {nombre:d.nombre,semestre:d.semestre||null};
  if(k==="carpeta")return {carpeta_url:httpsUrl(d.carpeta_url)||null};
  if(k==="seccion")return {titulo:d.titulo,materia_id:S.edit.bookMatter};
  if(k==="pagina"){
    if(!bookSections(S.edit.bookMatter).some(section=>uid(section.id)===d.seccion_id))
      throw Error("Selecciona una sección de esta materia.");
    return {titulo:d.titulo,seccion_id:d.seccion_id,resumen:d.resumen};
  }
  if(k==="horario"){
    const bloques=[...form.querySelectorAll(".schedule-slot")].map(row=>({
      dia:Number(row.querySelector('[name="dia"]').value),
      inicio:row.querySelector('[name="inicio"]').value,
      fin:row.querySelector('[name="fin"]').value,
    })).sort((a,b)=>a.dia-b.dia||a.inicio.localeCompare(b.inicio));
    if(!bloques.length)return {horarios:null};
    if(!d.desde||!d.hasta||d.desde>d.hasta)throw Error("Indica un período de fechas válido.");
    if(bloques.some(b=>!b.inicio||!b.fin||b.inicio>=b.fin))throw Error("Cada clase debe terminar después de su hora de inicio.");
    if(bloques.some((b,i)=>i&&bloques[i-1].dia===b.dia&&bloques[i-1].fin>b.inicio))
      throw Error("Hay bloques de esta materia que se cruzan el mismo día.");
    return {horarios:{desde:d.desde,hasta:d.hasta,bloques}};
  }
  if(k==="soporte"){
    const commands=form.elements.comandos.value;
    const fields={tipo:d.tipo,aplicacion:d.aplicacion,titulo:d.titulo,categoria:d.categoria||null,
      manual_url:d.manual_url||null,descripcion:d.descripcion||null,plantilla_ref:d.plantilla_ref||null};
    if(d.tipo==="nota")return {...fields,contenido:formatLearningContent(commands.trim()?commands:"",d.contenido,d.pasos)};
    const convertingNote=S.edit.id!=null&&find(k,S.edit.id)?.tipo==="nota";
    const content=convertingNote?
      [commands,d.contenido,form.elements.pasos.value].filter(value=>value.trim()).join("\n\n"):d.contenido;
    return {...fields,contenido:content,...(d.tipo==="plantilla"?{cierre:d.cierre||null}:{})};
  }
  if(k==="personal"){
    const orig=S.edit.id?find("personal",S.edit.id):null;
    return {categoria:d.categoria||null,titulo:d.titulo,contenido:d.contenido||null,
      enlace_url:d.enlace_url||null,dato_clave:d.dato_clave||null,
      pasos:mergeSteps(orig?personalSteps(orig):[],d.pasos)};
  }
  if(k==="moto")return {km_actual:d.km_actual?Number(d.km_actual):null,
    km_objetivo:d.km_objetivo?Number(d.km_objetivo):null,nota:d.nota||null};
  if(k==="mantenimiento"){
    const programado=S.edit.programado;
    if(!d.contenido)throw Error(programado?"Escribe una nota para la programación.":"Escribe al menos un trabajo realizado.");
    if(programado&&!d.seguimiento)throw Error("Selecciona el servicio de la programación.");
    if(d.seguimiento&&(d.km===""||!d.intervalo_km))throw Error("Indica el kilometraje del cambio y el intervalo para activar el seguimiento fijo.");
    if(!d.fecha&&d.km==="")throw Error("Indica la fecha o el kilometraje del mantenimiento.");
    if(Boolean(d.plazo_cantidad)!==Boolean(d.plazo_unidad))throw Error("Indica la cantidad y la unidad del próximo mantenimiento.");
    if(d.plazo_cantidad&&!d.fecha)throw Error("Indica la fecha del mantenimiento para calcular un plazo de tiempo.");
    if(d.intervalo_km&&d.km==="")throw Error("Indica el kilometraje del mantenimiento para calcular el próximo servicio.");
    return {titulo:d.titulo,fecha:d.fecha||null,contenido:d.contenido,km:d.km===""?null:Number(d.km),
      plazo_cantidad:d.plazo_cantidad?Number(d.plazo_cantidad):null,plazo_unidad:d.plazo_unidad||null,
      intervalo_km:d.intervalo_km?Number(d.intervalo_km):null,seguimiento:d.seguimiento||null,programado,
      aceite_marca:d.aceite_marca||null,filtro_referencia:d.filtro_referencia||null,costo:d.costo?Number(d.costo):null};
  }
  if(k==="clase")return {...d,modulo:d.modulo||null,archivo_url:d.archivo_url||null};
  const partial=d.tipo==="parcial";
  return {...d,tipo:partial?"evaluacion":d.tipo,...(supportsPartials()?{es_parcial:partial}:{}),
    clase_id:d.clase_id||null,fecha:d.fecha||null,
    peso:d.peso?Number(d.peso):null,archivo_url:d.archivo_url||null};
}
function upsertLocal(k,r){
  const rows=S.data[k].slice();
  const i=rows.findIndex(x=>uid(x.id)===uid(r.id));
  if(i<0)rows.unshift(r);else rows[i]=r;
  S.data[k]=rows;
}
async function saveRow(k,id,v){
  const epoch=S.epoch;
  let q=id!=null?db.from(table[k]).update(v).eq("id",id):db.from(table[k]).insert(v);
  const {data,error}=await q.select().single();if(error)throw error;
  if(k==="moto"&&Object.hasOwn(v,"km_actual")&&epoch===S.epoch){
    try{
      const rows=await readAll("rodaje");
      if(epoch===S.epoch){S.data.rodaje=rows;delete S.errors.rodaje}
    }catch(err){if(epoch===S.epoch)S.errors.rodaje=errorMessage(err)}
  }
  return data;
}
async function saveMaintenance(id,values,epoch){
  const file=form.elements.foto_factura?.files?.[0];
  if(!file){
    if(form.elements.retirar_factura?.checked)values.factura_path=null;
    return saveRow("mantenimiento",id,values);
  }
  if(!receiptTypes.includes(file.type)||!file.size||file.size>5242880)throw Error("Elige una foto JPG, PNG o WebP de hasta 5 MB.");
  const path=S.user.id+"/"+crypto.randomUUID();
  const bucket=db.storage.from(receiptBucket);
  const {error}=await bucket.upload(path,file,{contentType:file.type});
  if(error)throw error;
  if(epoch!==S.epoch)return null;
  try{return await saveRow("mantenimiento",id,{...values,factura_path:path})}
  catch(err){
    if(err.code&&epoch===S.epoch)await bucket.remove([path]).catch(()=>{});
    throw err;
  }
}
form.onsubmit=async e=>{
  e.preventDefault();if(S.writing||!S.edit)return;
  const {k,id,bookMatter}=S.edit,epoch=S.epoch;
  S.writing=true;$("#formErr").textContent="";
  editorSaveButtons.forEach(button=>button.disabled=true);
  try{
    const v=values();
    if(k==="name"||Object.hasOwn(universityLinks,k)){
      const {data,error}=await db.auth.updateUser({data:v});if(error)throw error;
      if(epoch!==S.epoch)return;S.user=data.user;
    }else{
      const target=k==="horario"||k==="carpeta"?"materia":k;
      const data=await (k==="mantenimiento"?saveMaintenance(id,v,epoch):saveRow(target,id,v));if(epoch!==S.epoch)return;
      upsertLocal(target,data);
      if(k==="seccion"||k==="pagina"){
        S.bookSection=uid(k==="seccion"?data.id:data.seccion_id);
        S.bookPage=k==="pagina"?uid(data.id):"";
      }else if(k==="clase"&&bookMatter){
        clearSelection();
        S.group=uid(data.materia_id);openSemFor(S.group);
        S.bookSection="clases";S.bookPage=uid(data.id);
      }else if(k==="tarea"&&bookMatter===uid(data.materia_id)){
        S.selected={k,id:uid(data.id)};
      }else if(k==="moto"||k==="horario"||k==="carpeta"){
        /* solo refresca el widget; sin selección ni reinicio de filtros */
      }else{
      resetFilters();
      if(k==="materia"){S.group=uid(data.id);openSemFor(S.group);S.view=id==null?"cuaderno":"resumen"}
      else{
        if(k==="soporte"){S.view=data.tipo;S.steps.delete(uid(data.id))}
        else if(k==="personal"){S.view="all"}
        else if(k==="mantenimiento"){S.view="mantenimiento"}
        else{S.view=k==="clase"?"clase":data.tipo;S.group=data.materia_id}
        S.selected={k,id:uid(data.id)};
      }
      }
    }
    $("#editor").close();S.edit=null;render();
    if(k==="seccion")$('#detail [data-book-section][aria-current="true"]')?.focus({preventScroll:true});
    else if(k==="pagina"||(k==="clase"&&bookMatter))focusBookPage();
    else if(k!=="name"&&k!=="moto"&&S.selected)focusDetail();
    toast("Cambios guardados.");
  }catch(err){$("#formErr").textContent=errorMessage(err)}
  finally{
    S.writing=false;
    editorSaveButtons.forEach(button=>button.disabled=false);
  }
};
async function updateCurrent(v){
  const r=current(),k=S.selected?.k,epoch=S.epoch;
  if(!r||S.writing)return;
  if(S.pending.has(k))return toast("Espera a que cargue esta sección.");
  S.writing=true;
  try{
    const row=await saveRow(k,r.id,v);if(epoch!==S.epoch)return;
    upsertLocal(k,row);toast("Actualizado.");
  }finally{S.writing=false;render()}
}
async function removeCurrent(){
  const r=current(),k=S.selected?.k;
  if(r?.part)return toast("Usa Editar compra para gestionar esta instalación.");
  if(!r||S.writing)return;
  if(S.pending.has(k)||(k==="clase"&&S.pending.has("tarea")))return toast("Espera a que cargue esta sección.");
  if(k==="clase"&&S.data.tarea.some(a=>a.clase_id===r.id))
    return toast("Desvincula primero las actividades de esta clase desde su editor.");
  if(!confirm(`¿Borrar «${titleOf(r)}»? Esta acción no se puede deshacer.`))return;
  const epoch=S.epoch;S.writing=true;
  try{
    const {error}=await db.from(table[k]).delete().eq("id",r.id).select("id").single();
    if(error)throw error;if(epoch!==S.epoch)return;
    if(k==="soporte")S.steps.delete(uid(r.id));
    S.data[k]=S.data[k].filter(x=>uid(x.id)!==uid(r.id));clearSelection();render();toast("Registro borrado.");
  }finally{S.writing=false}
}

// ───────────── Búsqueda y acciones ─────────────
function palette(){
  if($("#editor").open)return;
  $("#paletteSpaceName").textContent = {soporte:"Soporte",uni:"Universidad",personal:"Personal"}[S.space];
  $("#pq").value="";renderResults();$("#palette").showModal();$("#pq").focus();
}
function searchTables(){
  return isPersonal()?["personal","mantenimiento"]:isUni()?["materia","clase","tarea","pagina"]:["soporte"];
}
function renderResults(){
  const words=queryWords($("#pq").value),keys=searchTables();
  const results=[];
  for(const k of keys){
    for(const r of k==="mantenimiento"?maintenanceHistory():S.data[k]){
      if(k==="pagina"&&!find("seccion",r.seccion_id))continue;
      if(matches(k,r,words))results.push(rowHtml(k,r));
      if(results.length===60)break;
    }
    if(results.length===60)break;
  }
  $("#results").innerHTML=results.join("")||
    `<p class="empty">${keys.some(k=>S.pending.has(k))?"Cargando…":"Sin resultados."}</p>`;
}
function newEntry(){
  if(isNotebookView()){
    if(!S.group)return edit("materia");
    return act(notebookSelection().section?"newpage":"newsection");
  }
  if(isMotoView()){
    if(S.errors.mantenimiento)return toast("Primero vuelve a cargar el historial de mantenimiento.");
    return edit("mantenimiento");
  }
  if(isPersonal())return edit("personal");
  if(!isUni())return edit("soporte");
  if(S.view==="actividad"||S.view==="evaluacion")return edit("tarea",null,{tipo:S.view});
  if(S.view==="calendario")return edit("tarea");
  return edit("clase");
}
const BACKUP_VERSION=5;
const BACKUP_ORDER=["materia","clase","tarea","seccion","pagina","soporte","personal","moto","compras","rodaje","mantenimiento"];
function exportData(){
  if(S.writing)return toast("Espera a que termine el guardado.");
  if(S.loading||Object.keys(S.errors).length)return toast("Carga todos los datos antes de exportar.");
  const data={version:notebookTables.every(k=>S.missingNotebookTables.has(k))?4:BACKUP_VERSION,fecha:today()};
  for(const kind of BACKUP_ORDER){
    if(!S.missingNotebookTables.has(kind))data[table[kind]]=kind==="personal"?S.data.personal.concat(garage.raw):S.data[kind];
  }
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download=`kardex-${today()}.json`;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  if(S.user)local.set("kx-backup-"+S.user.id,new Date().toISOString());
  toast("Respaldo de Soporte, Universidad y Personal exportado.");
}
function backupInfo(){
  const iso=S.user?local.get("kx-backup-"+S.user.id,""):"";
  if(!iso||isNaN(new Date(iso)))return {txt:"Aún no has exportado un respaldo · se recomienda uno por semana",stale:true};
  const days=Math.max(0,Math.floor((Date.now()-new Date(iso))/864e5)),when=dateText(isoDay(new Date(iso)));
  return days>7?{txt:`Último respaldo: ${when} · hace ${days} días, conviene exportar uno nuevo`,stale:true}:
    {txt:`Último respaldo: ${when} · se recomienda uno por semana`,stale:false};
}
function fillSettings(){
  const n=displayName(),b=backupInfo();
  $("#setName").textContent=n;$("#setAv").textContent=(n.trim()[0]||"?").toUpperCase();
  $("#setUser").textContent=S.user?.email||"";
  $("#bkText").textContent=b.txt;$("#bkDot").classList.toggle("stale",b.stale);
}
function backupRows(data){
  if(data?.version===2){
    data={version:3,entradas:data.soporte,kx_materias:data.materia,kx_clases:data.clase,kx_actividades:data.tarea};
  }
  if(![3,4,BACKUP_VERSION].includes(data?.version)){
    throw Error("Formato no reconocido. Usa un archivo exportado desde Kárdex.");
  }
  return BACKUP_ORDER.map(kind=>{
    const name=table[kind];
    const source=data[name];
    if(source===undefined)return [kind,[]];
    if(!Array.isArray(source))throw Error(`El respaldo contiene datos inválidos en ${name}.`);
    const rows=source.map(row=>{
      if(!row||typeof row!=="object"||Array.isArray(row)||!uid(row.id)){
        throw Error(`El respaldo contiene un registro sin identificador en ${name}.`);
      }
      const {user_id,...record}=row;
      if(kind==="mantenimiento"&&record.factura_path&&!String(record.factura_path).startsWith(S.user?.id+"/")){
        record.factura_path=null;
      }
      return record;
    });
    if(kind==="soporte"){
      rows.sort((a,b)=>Number(b.tipo==="plantilla")-Number(a.tipo==="plantilla"));
    }
    return [kind,rows];
  });
}
async function importData(file){
  if(!S.user||S.writing||S.loading)return toast("Espera a que termine la operación.");
  const epoch=S.epoch,userId=S.user.id;
  let data;
  try{data=JSON.parse(await file.text())}catch{throw Error("El archivo no es un JSON válido.")}
  if(epoch!==S.epoch||S.writing||S.loading)return;
  const backup=backupRows(data);
  if(!bookReady()&&backup.some(([kind,rows])=>notebookTables.includes(kind)&&rows.length))
    throw Error("Activa los cuadernos antes de importar este respaldo.");
  const total=backup.reduce((n,[,rows])=>n+rows.length,0);
  if(!total)throw Error("El archivo no contiene registros.");
  const moto=S.data.moto.length===1?S.data.moto[0]:null;
  const restoresMoto=backup.some(([kind,rows])=>kind==="moto"&&rows.length===1);
  const motoNote=moto&&restoresMoto?" También se actualizará el estado actual de tu moto.":"";
  if(!confirm(`Se importarán ${total} registros. Los que tengan el mismo id se actualizarán.${motoNote} ¿Continuar?`))return;
  S.writing=true;
  try{
    for(const [kind,rows] of backup){
      if(kind==="moto"&&moto&&rows.length===1)rows[0].id=moto.id;
      for(let i=0;i<rows.length;i+=200){
        if(epoch!==S.epoch)return;
        const batch=rows.slice(i,i+200);
        const request=kind==="rodaje"?
          db.from(table[kind]).upsert(batch.map(r=>({user_id:userId,fecha:r.fecha,km:r.km})),{onConflict:"user_id,fecha",defaultToNull:false}):
          db.from(table[kind]).upsert(batch,{onConflict:"id"});
        const {error}=await request;
        if(error)throw Error(`No se pudo completar la importación (${table[kind]}): ${error.message}`);
        if(kind==="soporte"&&epoch===S.epoch)for(const row of batch)S.steps.delete(uid(row.id));
      }
    }
  }finally{
    if(epoch===S.epoch){
      S.writing=false;
      await load();
    }
  }
  if(S.user?.id===userId)toast("Importación completada.");
}
function focusBookPage(){
  const sheet=$("#detail .book-sheet");
  sheet?.focus({preventScroll:true});
  sheet?.scrollIntoView({block:"nearest"});
}
async function removeBookRecord(kind,record){
  if(!bookReady()||S.writing||!record)return;
  const children=kind==="seccion"?bookPages(record.id):[];
  const content=kind==="seccion"?" y todas sus páginas":"";
  if(!confirm(`¿Borrar «${record.titulo}»${content}? Esta acción no se puede deshacer.`))return;
  const epoch=S.epoch;
  S.writing=true;
  try{
    const {error}=await db.from(table[kind]).delete().eq("id",record.id).select("id").single();
    if(error)throw error;
    if(epoch!==S.epoch)return;
    S.data[kind]=S.data[kind].filter(row=>uid(row.id)!==uid(record.id));
    if(kind==="seccion"){
      const removed=new Set(children.map(p=>uid(p.id)));
      S.data.pagina=S.data.pagina.filter(p=>!removed.has(uid(p.id)));
      S.bookSection="";
    }
    S.bookPage="";
    renderDetail();
    (kind==="seccion"?$("#book-sections-heading"):$("#book-pages-heading"))?.focus({preventScroll:true});
    toast(kind==="seccion"?"Sección borrada.":"Página borrada.");
  }finally{if(epoch===S.epoch)S.writing=false}
}
const bookActions=new Set(["newsection","renamesection","deletesection","newpage","editpage","deletepage",
  "editbookclass","copybookclass","retrybook"]);
function actOnNotebook(a){
  if(!isNotebookView()||!find("materia",S.group))return;
  const sections=bookSections();
  const {section,page,archive}=notebookSelection(sections);
  if(a==="editbookclass"&&archive&&page)return edit("clase",page);
  if(a==="retrybook"){if(!S.loading&&!S.writing)return load(notebookTables);return}
  if(!bookReady())return toast("El cuaderno todavía no está disponible.");
  if(a==="newsection")return edit("seccion");
  if(a==="renamesection"&&section)return edit("seccion",section);
  if(a==="deletesection")return removeBookRecord("seccion",section);
  if(a==="newpage"&&section)return edit("pagina",null,{seccion_id:section.id});
  if(a==="editpage"&&!archive&&page)return edit("pagina",page);
  if(a==="deletepage"&&!archive)return removeBookRecord("pagina",page);
  if(a==="copybookclass"&&archive&&page&&sections.length)
    return edit("pagina",null,{titulo:page.titulo,resumen:page.resumen});
}
async function act(a){
  const r=current();
  if(bookActions.has(a))return actOnNotebook(a);
  if(a==="today"){resetFilters();S.view="hoy";render();return focusDetail()}
  if(a==="settings"){fillSettings();return $("#settings").showModal()}
  if(a==="setclose")return $("#settings").close();
  if(a==="recclose")return $("#recover").close();
  if(a==="back"){
    if(isNotebookView()){
      clearSelection();renderDetail();focusDetail();
      return;
    }
    if(S.selected?.k==="soporte"&&!$("#recordList").hidden){
      const row=supportListRow(S.selected.id);
      clearSelection();renderSupportSelection(null);
      const target=row||$("#q");
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"nearest"});
      return;
    }
    const readingClass=$("#recordList").hidden;
    const classId=readingClass ? uid(r?.id) : "";
    clearSelection();
    render();
    if(isMotoView())return focusDetail();
    if(readingClass){
      const classRow=[...document.querySelectorAll('#items [data-open="clase"]')]
        .find(row=>row.dataset.id===classId);
      const target=classRow||$("#q");
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"nearest"});
    }else{
      $("#listTitle").scrollIntoView({block:"nearest"});
    }
    return;
  }
  if(a==="cancel"){if(!S.writing&&discardOk())$("#editor").close();return}
  if(a==="palclose")return $("#palette").close();
  if(a==="theme")return setTheme(themePref()==="dark"?"light":"dark");
  if(a==="export"){$("#settings").close();return exportData()}
  if(a==="search")return palette();
  if(a==="logout"){$("#settings").close();
    if(S.writing)return toast("Espera a que termine el guardado.");
    const {error}=await db.auth.signOut();if(error)throw error;return;
  }
  if(a==="reload"){
    if(!S.loading&&!S.writing)await load(Object.keys(S.errors));
    return;
  }
  if(a==="name"){$("#settings").close();return edit("name")}
  if(a==="studyplan")return edit("plan");
  if(a==="onedrive")return edit("onedrive");
  if(a==="subject")return edit("materia");
  if(a==="editsubject")return edit("materia",find("materia",S.group));
  if(a==="bookfolder"){
    const matter=find("materia",S.group);
    if(matter&&Object.hasOwn(matter,"carpeta_url"))return edit("carpeta",matter);
    return;
  }
  if(a==="booktask"){
    const {archive,page}=notebookSelection();
    return edit("tarea",null,{agenda:true,materia_id:S.group,clase_id:archive?page?.id:"",fecha:S.day});
  }
  if(a==="editschedule"){
    const matter=find("materia",S.group);
    if(!matter)return;
    if(!Object.hasOwn(matter,"horarios"))return toast("Falta activar los horarios en la base de datos.");
    return edit("horario",matter);
  }
  if(a==="moto")return edit("moto",S.data.moto[0]||null);
  if(a==="service-aceite"||a==="service-filtro_aire"){
    const seguimiento=a.slice("service-".length);
    const last=latestRecurringService(seguimiento);
    if(last?.programado)return edit("mantenimiento",last,{completar:true,km:S.data.moto[0]?.km_actual});
    return edit("mantenimiento",null,{seguimiento,fecha:last?today():null,
      km:last?S.data.moto[0]?.km_actual:null,intervalo_km:last?.intervalo_km});
  }
  if(a==="bumpmoto"){
    const moto = S.data.moto[0];
    if (moto) return saveDashboardRecord("moto", moto, {km_actual:Number(moto.km_actual || 0) + 100});
    return;
  }
  if(a==="new")return newEntry();
  if(a==="newclass")return edit("clase");
  if(a==="newtask"||a==="neweval")return edit("tarea",null,{tipo:a==="neweval"?"evaluacion":"actividad"});
  if(a==="calendar")return changeView("calendario");
  if(a==="prevmonth"||a==="nextmonth"){
    S.month=new Date(S.month.getFullYear(),S.month.getMonth()+(a==="nextmonth"?1:-1),1);
    S.day="";return renderDetail();
  }
  if(a==="alldays"){S.day="";return renderDetail()}
  if(a==="import"){$("#settings").close();return $("#importFile").click()}
  if(a==="delsubject"){
    const m=find("materia",S.group);if(!m||S.writing)return;
    if(["materia","clase","tarea",...notebookTables].some(k=>S.pending.has(k)))
      return toast("Espera a que carguen las materias y sus registros.");
    const c=S.data.clase.filter(x=>uid(x.materia_id)===uid(m.id)).length,
      t=S.data.tarea.filter(x=>uid(x.materia_id)===uid(m.id)).length;
    if(!confirm(`¿Borrar «${m.nombre}» junto con ${c} clases, ${t} actividades y su cuaderno? Esta acción no se puede deshacer.`))return;
    const epoch=S.epoch;S.writing=true;
    try{
      const {error}=await db.from(table.materia).delete().eq("id",m.id).select("id").single();
      if(error)throw error;
      if(epoch!==S.epoch)return;
      S.data.materia=S.data.materia.filter(x=>uid(x.id)!==uid(m.id));
      S.data.clase=S.data.clase.filter(x=>uid(x.materia_id)!==uid(m.id));
      S.data.tarea=S.data.tarea.filter(x=>uid(x.materia_id)!==uid(m.id));
      const sections=new Set(bookSections(m.id).map(s=>uid(s.id)));
      S.data.seccion=S.data.seccion.filter(s=>!sections.has(uid(s.id)));
      S.data.pagina=S.data.pagina.filter(p=>!sections.has(uid(p.seccion_id)));
      S.group="";changeView("resumen");toast("Materia borrada.");
    }finally{S.writing=false}
    return;
  }
  if(!r)return;
  if(a==="receipt"&&S.selected.k==="mantenimiento"&&r.factura_path)return openMaintenanceReceipt(r);
  if(a==="done")return updateCurrent({estado:"completada"});
  if(a==="edit")return edit(S.selected.k,r);
  if(a==="delete")return removeCurrent();
  if(a==="pin"&&(S.selected.k==="soporte"||S.selected.k==="personal"))return updateCurrent({fijado:!r.fijado});
  if(a==="fromclass"||a==="evalfromclass")return edit("tarea",null,{
    materia_id:r.materia_id,clase_id:r.id,tipo:a==="fromclass"?"actividad":"evaluacion"
  });
  if(a==="resetsteps"){
    const checklist=$("[data-checklist]");
    if(!checklist)return;
    S.steps.delete(uid(r.id));
    const resetFocused=document.activeElement?.dataset.act==="resetsteps";
    checklist.querySelectorAll("[data-step]").forEach(step=>step.checked=false);
    updateChecklist(checklist,0);
    if(resetFocused)checklist.querySelector("[data-step]")?.focus({preventScroll:true});
    return;
  }
  if(a==="clearvars"){S.variables.clear();return renderDetail()}
  if(a==="copytpl")return copyTemplate("contenido");
  if(a==="copy"||a==="copyend"){
    if(S.selected.k==="soporte"&&r.tipo==="proceso")return;
    if(r.tipo==="plantilla")return copyTemplate(a==="copy"?"contenido":"cierre");
    if(a==="copyend"&&S.selected.k==="soporte"&&r.tipo==="nota")return;
    const text=a==="copyend"?r.cierre:supportCopyText(r)||plain(r.resumen)||r.descripcion;
    if(!text)return toast("No hay texto que copiar.");
    await copyText(text);toast("Copiado al portapapeles.");
  }
}
function run(a){Promise.resolve(act(a)).catch(e=>toast(errorMessage(e)))}

const recordMenu=$("#record-menu");
const recordMenuTarget='#items .entry-row[data-open][data-id], #detail .moto-service';
let recordMenuTrigger=null;

function recordMenuActions(target){
  if(target.matches(".moto-service")){
    const service=target.querySelector('[data-act^="service-"]');
    const history=target.querySelector('[data-open="mantenimiento"]');
    const actions=service?[[service.textContent,()=>service.click()]]:[];
    if(history)actions.push([history.textContent,()=>history.click()]);
    const odometer=$("#moto-km");
    if(odometer&&!odometer.disabled)actions.push(["Actualizar km",()=>odometer.focus()]);
    return actions;
  }
  const {open:kind,id}=target.dataset;
  const record=find(kind,id);
  if(!record)return [];
  const actions=[["Abrir",()=>openRecord(kind,id,true)],[record.part?"Editar compra":"Editar",()=>edit(kind,record)]];
  if(kind==="soporte"||kind==="personal"){
    actions.push([record.fijado?"Desfijar":"Fijar",()=>saveDashboardRecord(kind,record,{fijado:!record.fijado})]);
  }
  if(["soporte","personal","mantenimiento"].includes(kind)&&record.tipo!=="plantilla"&&
    !(kind==="soporte"&&record.tipo==="proceso")){
    const content=supportCopyText(record);
    if(content)actions.push(["Copiar contenido",async()=>{
      await copyText(content);
      toast("Copiado al portapapeles.");
    }]);
  }
  if(kind==="tarea"&&record.estado!=="completada"){
    actions.push(["Marcar completada",()=>saveDashboardRecord(kind,record,{estado:"completada"})]);
  }
  return actions;
}
function closeRecordMenu(restoreFocus=false){
  if(recordMenu.hidden)return;
  recordMenu.hidden=true;
  recordMenu.replaceChildren();
  if(restoreFocus&&recordMenuTrigger?.isConnected)recordMenuTrigger.focus({preventScroll:true});
  recordMenuTrigger=null;
}
function openRecordMenu(target, x, y){
  const actions=recordMenuActions(target);
  if(!actions.length)return false;
  closeRecordMenu();
  recordMenuTrigger=target.matches("button")?target:target.querySelector("button");
  for(const [label,invoke] of actions){
    const item=document.createElement("button");
    item.type="button";
    item.setAttribute("role","menuitem");
    item.tabIndex=-1;
    item.textContent=label;
    item.onclick=async()=>{
      closeRecordMenu(true);
      try{await invoke()}catch(err){toast(errorMessage(err))}
    };
    recordMenu.append(item);
  }
  recordMenu.hidden=false;
  const viewport=document.documentElement;
  const margin=8;
  recordMenu.style.left=Math.max(margin,Math.min(x,viewport.clientWidth-recordMenu.offsetWidth-margin))+"px";
  recordMenu.style.top=Math.max(margin,Math.min(y,viewport.clientHeight-recordMenu.offsetHeight-margin))+"px";
  recordMenu.firstElementChild.focus({preventScroll:true});
  return true;
}
function contextMenuTarget(target){
  if(!S.user||S.writing||target.closest('a, input, textarea, select, [contenteditable]'))return null;
  const row=target.closest(recordMenuTarget);
  return row&&S.pending.has(row.dataset.open||"mantenimiento")?null:row;
}
function openTodayItem(value){
  const [kind,id]=value.split(":");
  const space=kind==="tarea"||kind==="uni"?"uni":kind==="mantenimiento"||kind==="moto"?"personal":"soporte";
  const record=id?find(kind,id):null;
  const view=kind==="tarea"?record?.tipo:kind==="mantenimiento"||kind==="moto"?"mantenimiento":
    kind==="soporte"&&id?"fijadas":undefined;
  switchSpace(space,view);
  if(record)openRecord(kind,id,kind==="soporte");
  else focusDetail();
}
document.addEventListener("contextmenu",e=>{
  const target=contextMenuTarget(e.target);
  if(!target){closeRecordMenu();return}
  const rect=e.target.getBoundingClientRect();
  if(openRecordMenu(target,e.clientX||rect.left,e.clientY||rect.bottom))e.preventDefault();
});
document.addEventListener("keydown",e=>{
  if(e.key!=="ContextMenu"&&!(e.shiftKey&&e.key==="F10"))return;
  const target=contextMenuTarget(e.target);
  if(!target)return;
  const rect=e.target.getBoundingClientRect();
  if(openRecordMenu(target,rect.left,rect.bottom))e.preventDefault();
});
recordMenu.addEventListener("keydown",e=>{
  e.stopPropagation();
  if(e.key==="Tab"){closeRecordMenu(true);return}
  if(e.key==="Escape"){e.preventDefault();closeRecordMenu(true);return}
  const items=[...recordMenu.children];
  const index=items.indexOf(e.target);
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){
    e.preventDefault();
    const step=e.key==="ArrowDown"?1:-1;
    items[(index+step+items.length)%items.length].focus();
  }else if(e.key==="Home"||e.key==="End"){
    e.preventDefault();
    (e.key==="Home"?items[0]:items.at(-1)).focus();
  }
});
document.addEventListener("pointerdown",e=>{if(!recordMenu.contains(e.target))closeRecordMenu()});
document.addEventListener("scroll",e=>{if(e.target!==recordMenu)closeRecordMenu(true)},{capture:true,passive:true});
window.addEventListener("resize",()=>closeRecordMenu(true));

document.addEventListener("click",e=>{
  const b=e.target.closest("button, .donut-seg[data-group]");if(!b)return;
  const d=b.dataset;
  if(d.rtPick){
    b.closest(".rt-picker").open=false;
    return rtCmd(d.rtPick,d.rtValue);
  }
  if(d.cmd)return rtCmd(d.cmd);
  if(d.themeOpt)return setTheme(d.themeOpt);
  if(d.act)return run(d.act);
  if(d.todayJump)return openTodayItem(d.todayJump);
  if(d.space)return switchSpace(d.space);
  if(d.view)return changeView(d.view);
  if("bookMatter" in d)return openNotebook(d.bookMatter);
  if(d.bookSection){
    S.bookSection=d.bookSection;S.bookPage="";renderDetail();
    $('#detail [data-book-section][aria-current="true"]')?.focus({preventScroll:true});
    return;
  }
  if(d.bookPage){S.bookPage=d.bookPage;renderDetail();return focusBookPage()}
  if(d.compra){toggleCompra(d.compra);return}
  if(d.copySupport){
    const record = find("soporte", d.copySupport);
    if(record?.tipo==="proceso")return;
    const text=record?supportCopyText(record):"";
    if (!text) return toast("No hay texto que copiar.");
    copyText(text).then(() => toast("Copiado al portapapeles."))
      .catch(err => toast(errorMessage(err)));
    return;
  }
  if(d.cycleTask){
    const task = find("tarea", d.cycleTask);
    if (!task) return;
    const order = Object.keys(states);
    const estado = order[(order.indexOf(task.estado) + 1) % order.length];
    b.disabled = true;
    saveDashboardRecord("tarea", task, {estado}).finally(() => {b.disabled = false});
    return;
  }
  if(d.semtoggle){
    const open=S.semOpen.has(d.semtoggle);
    if(open)S.semOpen.delete(d.semtoggle);
    else S.semOpen.add(d.semtoggle);
    b.setAttribute("aria-expanded",String(!open));
    document.getElementById(b.getAttribute("aria-controls")).hidden=open;
    if(!open)measureMatterNames();
    return;
  }
  if("group" in d){
    if(isUni())return openNotebook(d.group);
    S.group=uid(S.group)===uid(d.group)?"":d.group;openSemFor(S.group);changeView(isTodayView()?"all":S.view);return;
  }
  if("chip" in d){S.chip=d.chip;renderList();return}
  if(d.day){
    S.day=S.day===d.day?"":d.day;renderDetail();
    if(document.activeElement===document.body)$("#detail").querySelector(`[data-day="${d.day}"]`)?.focus({preventScroll:true});
    return;
  }
  if(d.open){
    const fromPalette=$("#palette").open;
    if(fromPalette){
      $("#palette").close();
      if(d.open==="pagina"||d.open==="materia")return openRecord(d.open,d.id);
      resetFilters();
      S.view=(d.open==="soporte"||d.open==="personal")?"all":d.open==="clase"?"clase":
        d.open==="mantenimiento"?"mantenimiento":find("tarea",d.id)?.tipo||"actividad";
    }
    openRecord(d.open,d.id,!fromPalette&&!!b.closest("#items"));
  }
});
$("#q").oninput=e=>{S.q=e.target.value;renderListRows()};
$("#chipSel").onchange=e=>{S.chip=e.target.value;renderListRows()};
$("#pq").oninput=renderResults;
$("#importFile").onchange=e=>{
  const f=e.target.files[0];e.target.value="";
  if(f)importData(f).catch(err=>toast(errorMessage(err)));
};
$("#pq").onkeydown=e=>{
  if(e.key==="ArrowDown"){e.preventDefault();$("#results button")?.focus()}
  if(e.key==="Enter"){e.preventDefault();$("#results button")?.click()}
};
$("#results").onkeydown=e=>{
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){
    e.preventDefault();(e.key==="ArrowDown"?e.target.nextElementSibling:e.target.previousElementSibling)?.focus();
  }
};
$("#detail").addEventListener("input",e=>{
  if(e.target.form?.id==="activityFileForm"){
    e.target.form.querySelector(".err").textContent="";
    return;
  }
  if(!e.target.hasAttribute("data-var"))return;
  S.variables.set(e.target.dataset.var,e.target.value);
  const r=activeTemplate();if(!r)return;
  document.querySelectorAll("[data-preview]").forEach(el=>el.innerHTML=formatted(r[el.dataset.preview]));
});
$("#detail").addEventListener("submit",async e=>{
  const form=e.target;
  if(form.id!=="activityFileForm")return;
  e.preventDefault();
  const activity=current();
  if(activity?.tipo!=="actividad"||S.writing)return;
  const input=form.elements.archivo_url;
  const link=input.value.trim();
  if(link&&!httpsUrl(link)){
    form.querySelector(".err").textContent="Pega un enlace HTTPS válido.";
    input.focus();
    return;
  }
  if(link===(activity.archivo_url||""))return;
  const epoch=S.epoch;
  form.querySelector("button").disabled=true;
  try{
    await updateCurrent({archivo_url:link||null});
  }catch(err){
    const activeForm=$("#activityFileForm");
    if(epoch!==S.epoch||uid(current()?.id)!==uid(activity.id)||!activeForm)return;
    activeForm.elements.archivo_url.value=link;
    activeForm.querySelector(".err").textContent=errorMessage(err);
  }
});
$("#detail").addEventListener("change",e=>{
  const r=current();if(!r)return;
  if(e.target.id==="quickState"){
    e.target.disabled=true;updateCurrent({estado:e.target.value}).catch(err=>toast(errorMessage(err)));return;
  }
  if(e.target.hasAttribute("data-step")){
    const id=uid(r.id),i=Number(e.target.dataset.step),set=S.steps.get(id)||new Set();
    e.target.checked?set.add(i):set.delete(i);S.steps.set(id,set);
    updateChecklist(e.target.closest("[data-checklist]"),set.size);
  }
  if(e.target.hasAttribute("data-pstep")){
    e.target.disabled=true;
    togglePersonalStep(Number(e.target.dataset.pstep)).catch(err=>toast(errorMessage(err)));
  }
});
$("#editor").addEventListener("cancel",e=>{if(S.writing||!discardOk())e.preventDefault()});
$("#editor").addEventListener("close",applyTheme);
form.onkeydown=e=>{
  const picker=e.key==="Escape"?form.querySelector(".rt-picker[open]"):null;
  if(picker){e.preventDefault();picker.open=false;picker.querySelector("summary").focus();return}
  if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();form.requestSubmit()}
};
document.addEventListener("keydown",e=>{
  if(!S.user||document.querySelector("dialog[open]"))return;
  const key=e.key.toLowerCase();
  if((e.ctrlKey||e.metaKey)&&key==="k"){e.preventDefault();return run("search")}
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.matches("input,textarea,select,[contenteditable]"))return;
  if(key==="escape"){
    if(S.selected)run("back");
    return;
  }
  if(key==="/"){e.preventDefault();if($("#q").offsetParent)$("#q").focus();else run("search");return}
  if(key==="arrowdown"||key==="arrowup"){
    if($("#recordList").hidden)return;
    const l=entries();if(!l.length)return;
    const i=l.findIndex(([k,r])=>k===S.selected?.k&&uid(r.id)===uid(S.selected?.id));
    const j=i<0?(key==="arrowdown"?0:l.length-1):Math.max(0,Math.min(l.length-1,i+(key==="arrowdown"?1:-1)));
    e.preventDefault();openRecord(l[j][0],l[j][1].id,true);$("#items .active")?.scrollIntoView({block:"nearest"});return;
  }
  const a={n:"new",e:"edit",p:"pin",delete:"delete",c:e.shiftKey?"copyend":"copy"}[key];
  if(key==="c"&&S.selected?.k==="soporte"&&current()?.tipo==="proceso")return;
  if(a){e.preventDefault();run(a)}
});

// ───────────── Recuperar contraseña ─────────────
$("#forgot").onclick=async e=>{
  e.preventDefault();if(!db)return;
  const email=$("#email").value.trim(),box=$("#loginErr");box.textContent="";
  if(!email){box.textContent="Escribe tu correo arriba y vuelve a pulsar el enlace.";return}
  const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
  if(error){box.textContent=errorMessage(error);return}
  toast("Si el correo existe, recibirás un enlace para crear una contraseña nueva.");
};
$("#recForm").onsubmit=async e=>{
  e.preventDefault();$("#recErr").textContent="";
  const {error}=await db.auth.updateUser({password:$("#recPass").value});
  if(error){$("#recErr").textContent=errorMessage(error);return}
  $("#recPass").value="";$("#recover").close();toast("Contraseña actualizada.");
};

// ───────────── Inicio ─────────────
applyTheme();
if(db){
  db.auth.onAuthStateChange((ev,s)=>{setTimeout(()=>{session(s?.user||null);if(ev==="PASSWORD_RECOVERY")$("#recover").showModal()},0)});
}else{
  $("#boot").textContent="No se pudo cargar Supabase. Revisa tu conexión y recarga la página.";
}
