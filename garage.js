"use strict";
// One regular private Personal row per item. Keep these rows intact for JSON backups.
const garage=(()=>{
  const marker="Kárdex · Mi moto · v1";
  const tabs={home:"Resumen",profile:"Garaje",fuel:"Combustible",money:"Finanzas",docs:"Documentos",
    service:"Mantenimiento",shop:"Compras",trip:"Viajes",stats:"Estadísticas",alerts:"Recordatorios"};
  const labels={profile:"Ficha técnica",fuel:"Tanqueada",money:"Gasto",docs:"Documento",service:"Revisión",
    shop:"Compra",trip:"Viaje",alerts:"Recordatorio"};
  const types={
    docs:["SOAT","Revisión tecnomecánica","Impuesto vehicular","Seguro","Otro"],
    service:["Llanta delantera","Llanta trasera","Frenos","Cadena","Bujía","Batería","Otro"],
    money:["Parqueadero","Peajes","Lavado","Seguro","Impuestos","Otro"],
    shop:["Kit de arrastre","Llanta delantera","Llanta trasera","Cauchos","Freno delantero","Freno trasero","Aceite","Filtro de aceite","Filtro de aire","Bujía","Batería","Repuesto","Accesorio","Equipo","Otro"]
  };
  const priorities=["Alta","Media","Baja"];
  const api={tab:"home",raw:[],installations:[],editor,installationDetail,reset,split,nav,body,bind,badge};
  let items=[],period="",urls=[];
  function release(){urls.forEach(url=>URL.revokeObjectURL(url));urls=[]}
  function reset(){partFilter="all";release();document.getElementById("garageEditor").replaceChildren();api.tab="home";api.raw=[];api.installations=[];items=[];period=""}
  function split(rows){
    api.raw=[];items=[];
    const notes=rows.filter(row=>{
      if(row.categoria!==marker)return true;
      try{
        const data=JSON.parse(row.contenido);
        if((data.kind!=="shopCategory"&&!Object.hasOwn(labels,data.kind))||typeof data.title!=="string")return true;
        if(["fuel","trip","money","service"].includes(data.kind)&&!/^\d{4}-\d{2}-\d{2}$/.test(data.date))return true;
        if(data.kind==="docs"&&typeof data.due!=="string")return true;
        if(data.kind==="shop"&&(!["Sí","No"].includes(data.done)||(data.done==="Sí"&&!data.date)))return true;
        if(data.photo&&typeof data.photo!=="string")return true;
        items.push({...data,id:row.id});
        api.raw.push(row);
        return false;
      }catch{return true}
    });
    // History is a projection of purchases. No second write, cost or reminder.
    api.installations=get("shop").filter(r=>r.installed&&typeof r.installed==="string").map(part=>({
      id:"shop-"+part.id,part,titulo:"Instalación · "+part.title,fecha:part.installed,
      created_at:part.installed+"T00:00:00Z",km:part.startKm,categoria:part.type,
      contenido:[part.brand,part.workshop,part.note,"Compras"].filter(Boolean).join(" · ")
    }));
    return notes;
  }
  const get=k=>items.filter(x=>x.kind===k);
  const sum=(rows,key)=>rows.reduce((s,r)=>s+Number(r[key]||0),0);
  const cop=x=>"$"+Math.round(x).toLocaleString("es-CO");
  const km=x=>x==null?"—":formatKm(x)+" km";
  const button=(attr,label,primary=false)=>`<button type="button" class="pill-btn text-xs ${primary?"pill-primary":""}" ${attr}>${esc(label)}</button>`;
  const go=(key,label)=>button(`data-goto="${key}"`,label);
  const editBtn=(r,label="Editar")=>button(`data-item="${esc(r.id)}"`,label);
  const hint=t=>`<p class="muted g-hint">${esc(t)}</p>`;
  const metrics=pairs=>`<dl class="g-metrics">${pairs.map(([key,value])=>`<div class="glass-box"><dt>${esc(key)}</dt><dd class="font-serif-editorial">${esc(value)}</dd></div>`).join("")}</dl>`;
  function nav(){
    return `<div class="g-mobile">${selectField("garageSection","Sección",Object.entries(tabs).map(([k,t])=>option(k,t,api.tab)).join(""))}</div><nav aria-label="Secciones de Mi moto" class="g-nav">${Object.entries(tabs).map(([key,t])=>
      button(`data-goto="${key}" aria-current="${api.tab===key?"page":"false"}"`,t,api.tab===key)).join("")}</nav>`;
  }
  function badge(){
    const profile=get("profile")[0];
    return profile?go("profile",profile.title):go("profile","Completar ficha");
  }
  // Full-to-full measurement includes partial fills between the two full tanks.
  function efficiency(){
    let last=null,liters=0;
    const samples=[];
    for(const r of get("fuel").sort((a,b)=>a.odo-b.odo)){
      liters+=Number(r.liters);
      if(r.full!=="Sí")continue;
      if(last&&r.odo>last.odo&&liters>0)samples.push({date:r.date,distance:r.odo-last.odo,liters});
      last=r;liters=0;
    }
    return samples;
  }
  const rate=rows=>rows.length?formatKm(sum(rows,"distance")/sum(rows,"liters"))+" km/L":"—";
  function ledger(){
    const costs=items.filter(r=>["fuel","money","trip","service","shop"].includes(r.kind)&&r.cost&&
      (r.kind!=="shop"||r.done==="Sí")).map(r=>({...r,category:tabs[r.kind]}));
    for(const r of get("shop")){
      if(r.installed&&r.labor)costs.push({...r,category:"Instalación",type:"Mano de obra",title:"Instalación · "+r.title,date:r.installed,cost:r.labor});
    }
    for(const r of S.data.mantenimiento){
      if(!r.programado&&r.costo!=null)costs.push({title:r.titulo,category:"Mantenimiento",
        date:r.fecha||r.created_at.slice(0,10),cost:r.costo,source:r.id});
    }
    return costs.sort((a,b)=>b.date.localeCompare(a.date));
  }
  function reminders(){
    const now=bikeDay(),current=S.data.moto[0]?.km_actual;
    const all=items.filter(r=>["docs","alerts","service"].includes(r.kind)&&(r.due||r.target!=null)&&r.done!=="Sí");
    for(const r of get("shop")){
      if(stepOf(r)===2)all.push({...r,target:changeAt(r),title:"Cambio previsto · "+r.title});
    }
    const reviewed=new Set();
    for(const r of get("service").sort((a,b)=>b.date.localeCompare(a.date)||(b.odo||0)-(a.odo||0))){
      const key=r.type==="Otro"?r.title:r.type;
      if(reviewed.has(key)&&all.includes(r))all.splice(all.indexOf(r),1);
      reviewed.add(key);
    }
    const seen=new Set();
    for(const r of maintenanceHistory()){
      if(r.part)continue;
      if(r.seguimiento&&latestRecurringService(r.seguimiento)?.id!==r.id)continue;
      const key=r.seguimiento||norm(r.titulo);
      if(seen.has(key))continue;
      seen.add(key);
      const due=r.programado?r.fecha:r.fecha&&r.plazo_cantidad?nextMaintenanceDate(r.fecha,r.plazo_cantidad,r.plazo_unidad):null;
      const target=r.programado||r.intervalo_km&&r.km!=null?serviceTarget(r):null;
      if(due||target!=null)all.push({source:r.id,title:r.titulo,due,target});
    }
    return all.map(r=>{
      const days=r.due?(Date.parse(r.due)-Date.parse(now))/86400000:Infinity;
      const left=r.target!=null&&current!=null&&!(r.kind==="shop"&&current<r.startKm)?r.target-current:Infinity;
      const rank=Math.min(days/30,left/500);
      const detail=[r.due&&dateText(r.due),r.target!=null&&km(r.target),
        Number.isFinite(left)?left<0?km(-left)+" de atraso":left===0?"Toca ahora":"Faltan "+km(left):r.target!=null?"Actualiza el odómetro":"",
        Number.isFinite(days)?days===0?"Hoy":days<0?"Hace "+(-days)+" días":"En "+days+" días":""].filter(Boolean);
      return {...r,rank,detail:detail.join(" · ")};
    }).sort((a,b)=>a.rank-b.rank);
  }
  const openBtn=r=>r.source?button(`data-open="mantenimiento" data-id="${esc(r.source)}"`,"Ver servicio"):editBtn(r);
  function notice(rows){
    return rows.map(r=>`<div class="g-line"><div><strong>${r.rank<=0?"Pendiente · ":r.rank<=1?"Próximo · ":""}${esc(r.title)}</strong>
      ${hint(r.detail)}</div>${openBtn(r)}</div>`).join("")||hint("Sin avisos para mostrar.");
  }
  function chart(title,rows,unit){
    const max=Math.max(...rows.map(x=>x[1]||0),1);
    return `<section class="glass-box g-card"><h3>${title}</h3>${rows.map(([key,value])=>
      `<div class="g-bar"><span>${esc(key)}</span><div><i style="width:${100*(value||0)/max}%"></i></div><b>${value==null?"—":unit(value)}</b></div>`).join("")}</section>`;
  }
  function monthName(m){return new Date(m+"-01T12:00:00").toLocaleDateString("es-CO",{month:"short",year:"2-digit"})}
  function monthDistance(stats,m){
    const end=new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).toISOString().slice(0,10);
    return rideStats(stats.rows,end).month;
  }
  function dashboard(stats){
    const now=bikeDay(),month=now.slice(0,7),costs=ledger(),samples=efficiency();
    const total=m=>sum(costs.filter(r=>r.date.startsWith(m)),"cost");
    if(api.tab==="home"){
      const alerts=reminders().filter(r=>r.rank<=1);
      return metrics([["Recorrido del mes",km(stats.month)],["Gastos del mes",cop(total(month))],["Rendimiento",rate(samples)]])+
        `<section class="glass-box g-card"><div class="g-line"><h2>Próximos avisos · ${alerts.length}</h2>${go("alerts","Ver todos")}</div>
        ${alerts.length?notice(alerts.slice(0,3)):hint("Sin pendientes en los próximos 30 días o 500 km.")}</section>`;
    }
    if(api.tab==="stats"){
      const months=Array.from({length:6},(_,i)=>new Date(Date.UTC(+month.slice(0,4),+month.slice(5)-6+i,1)).toISOString().slice(0,7));
      const series=fn=>months.map(m=>[monthName(m),fn(m)]);
      return `<div class="g-grid">${chart("Gastos · COP",series(total),cop)}
        ${chart("Recorrido",series(m=>monthDistance(stats,m)),km)}
        ${chart("Rendimiento · km/L",series(m=>{const a=samples.filter(r=>r.date.startsWith(m));return a.length?sum(a,"distance")/sum(a,"liters"):null}),formatKm)}</div>`+
        hint("El recorrido usa las lecturas disponibles del odómetro. El rendimiento se asigna al mes en que se vuelve a llenar el tanque.");
    }
    const months=unique([month,...costs.map(r=>r.date.slice(0,7)),...stats.rows.map(r=>r.fecha.slice(0,7))]).reverse();
    const m=months.includes(period)?period:month,rows=costs.filter(r=>r.date.startsWith(m));
    const distance=monthDistance(stats,m);
    return selectField("garageMonth","Mes",months.map(v=>option(v,monthName(v),m)).join(""))+
      metrics([["Gasto mensual",cop(total(m))],["Año "+m.slice(0,4),cop(total(m.slice(0,4)) )],["Costo por km",distance?cop(total(m)/distance):"—"]])+
      hint("Valores en COP. El costo por km usa el recorrido medido del mes. Registra aquí solo gastos adicionales.")+
      (rows.length?chart("Distribución",unique(rows.map(r=>r.type||r.category)).map(c=>[c,sum(rows.filter(r=>(r.type||r.category)===c),"cost")]),cop):"")+
      `<section class="glass-box g-card">${rows.map(r=>`<div class="g-line"><div><strong>${esc(r.title)} · ${cop(r.cost)}</strong>${hint(dateText(r.date)+" · "+r.category)}</div>${openBtn(r)}</div>`).join("")||hint("Aún no hay gastos este mes.")}</section>`;
  }
  const phases=["Por comprar","Comprado","Instalado","Retirado"];
  const stepOf=r=>r.removed?3:r.installed?2:r.done==="Sí"?1:0;
  const changeAt=r=>Number(r.startKm)+Number(r.life);
  let partFilter="all";
  function partLife(r){
    const current=r.removed?r.endKm:S.data.moto[0]?.km_actual;
    const target=changeAt(r);
    const goal=hint("Vida estimada de "+km(r.life)+" · Cambio a los "+km(target));
    if(current==null||current<r.startKm)return goal+hint("Actualiza el odómetro en Resumen para calcular el uso.");
    const used=current-r.startKm,left=target-current;
    const pct=Math.floor(used*100/r.life);
    const status=r.removed?"Duró "+km(used):left<0?"Meta superada por "+km(-left):left===0?"Llegaste al kilometraje previsto":"Quedan "+km(left);
    return `<div class="part-life" ${left<=0&&!r.removed?"data-due":""}>
      <div class="g-line"><strong>${status}</strong><span>${pct}% usado</span></div>
      <div class="moto-service-progress"><span style="width:${Math.min(100,pct)}%"></span></div>
      ${hint(km(used)+" de "+km(r.life)+" · Cambio previsto a los "+km(target))}
    </div>`;
  }
  function installationDetail(r){
    return hint("Vinculado a Compras. El precio y la mano de obra ya se incluyen en Finanzas.")+partCard(r.part,true);
  }
  function partCard(r,history=false){
    const phase=stepOf(r);
    const details=[
      ["Marca / referencia",r.brand],["Presupuesto",r.budget!=null&&cop(r.budget)],["Prioridad",!phase&&r.priority],
      ["Compra",phase>0&&dateText(r.date)],["Precio",phase>0&&cop(r.cost)],["Tienda",r.store],
      ["Instalación",r.installed&&dateText(r.installed)],["Km al instalar",r.installed&&km(r.startKm)],
      ["Taller",r.workshop],["Mano de obra",r.labor!=null&&cop(r.labor)],
      ["Total",r.labor!=null&&cop(Number(r.cost)+Number(r.labor))],
      ["Retiro",r.removed&&dateText(r.removed)],["Km al retirar",r.removed&&km(r.endKm)]
    ].filter(([,v])=>v);
    return `<article class="glass-box g-card part-card">
      <div class="g-line"><div>${hint([phases[phase],r.type!==r.title&&r.type].filter(Boolean).join(" · "))}<h3>${esc(r.title)}</h3></div>${history?"":editBtn(r)}</div>
      ${phase>=2?partLife(r):""}
      <dl class="g-info">${details.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      ${r.note?hint(r.note):""}
      <div class="g-line">${!history&&phase<3?button(`data-advance="${esc(r.id)}"`,["Registrar compra","Registrar instalación","Registrar retiro"][phase],phase<2):""}
      ${extLink(r.link,"Ver enlace")}</div></article>`;
  }
  function purchases(rows){
    const groups=phases.map((_,i)=>rows.filter(r=>stepOf(r)===i));
    groups[0].sort((a,b)=>priorities.indexOf(a.priority)-priorities.indexOf(b.priority));
    groups[1].sort((a,b)=>b.date.localeCompare(a.date));
    groups[2].sort((a,b)=>changeAt(a)-changeAt(b));
    groups[3].sort((a,b)=>b.removed.localeCompare(a.removed));
    const titles=["Por comprar","Comprado","Instalado","Historial de retiros"];
    const filters=["Todas",...titles].map((label,i)=>{
      const value=i?String(i-1):"all",active=partFilter===value;
      return button(`data-phase="${value}" aria-pressed="${active}"`,label+" · "+(i?groups[i-1].length:rows.length),active);
    }).join("");
    const content=[2,1,0,3].map(i=>{
      if(!groups[i].length||(partFilter!=="all"&&partFilter!==String(i)))return "";
      return `<h3 class="font-serif-editorial text-2xl">${titles[i]}</h3><div class="g-grid part-grid">${groups[i].map(r=>partCard(r)).join("")}</div>`;
    }).join("");
    return metrics([["Presupuesto pendiente",cop(sum(groups[0],"budget"))],["Compras realizadas",cop(sum(rows.filter(r=>stepOf(r)>0),"cost"))],["Mano de obra",cop(sum(rows,"labor"))]])+
      `<div class="g-line">${hint("Odómetro actual · "+km(S.data.moto[0]?.km_actual))}${go("home","Ir al odómetro")}</div>
      <div class="part-filters" role="group" aria-label="Filtrar compras">${filters}</div>`+
      (content||hint(rows.length?"Sin registros en este estado.":"Usa + Compra para planear un repuesto o registrar uno que ya instalaste."))+
      hint("La vida útil es una estimación según el kilometraje que indiques. Registra el retiro al reemplazar una pieza para conservar su historial y cerrar el aviso.");
  }
  function partFields(r,input,num,pick,now,advance){
    const phase=stepOf(r)+(advance?1:0);
    const date=(key,label)=>input(key,label,"date","max="+now,advance?now:"");
    return pick("stage","Estado",phases,phases[phase])+input("brand","Marca o referencia")+
      pick("priority","Prioridad",priorities,"Media")+num("budget","Presupuesto opcional (COP)")+
      `<fieldset data-step="1"><legend>Compra</legend><div class="grid2">${date("date","Fecha de compra")}${num("cost","Precio de compra (COP)")}</div>
      ${input("store","Tienda o proveedor")}</fieldset>
      <fieldset data-step="2"><legend>Instalación</legend><div class="grid2">
      ${date("installed","Fecha de instalación")}${num("startKm","Odómetro al instalar (km)","placeholder=17000",advance?S.data.moto[0]?.km_actual:"")}
      ${num("life","Vida útil estimada (km)","placeholder=10000")}${num("labor","Mano de obra adicional (COP)")}
      </div><output class="g-hint" aria-live="polite"></output>${input("workshop","Taller")}</fieldset>
      <fieldset data-step="3"><legend>Retiro</legend><div class="grid2">${date("removed","Fecha de retiro")}${num("endKm","Odómetro al retirar (km)","",advance?S.data.moto[0]?.km_actual:"")}</div></fieldset>
      <div class="part-help">${hint("Al instalar, la compra aparece automáticamente en el historial de mantenimiento. Finanzas cuenta el precio y la mano de obra una sola vez, cada uno en su fecha.")}</div>`;
  }
  function categories(){
    return [...types.shop,...unique([...get("shopCategory").map(c=>c.title),...get("shop").map(r=>r.type)].filter(t=>typeof t==="string"&&!types.shop.includes(t)))];
  }
  function categoryFields(r){
    const choices=categories().map(t=>option(t,t,r.type)).join("")+'<option value="">+ Crear categoría</option>';
    return selectField("type","Categoría",choices)+
      '<label class="field" hidden><span>Nueva categoría</span><input name="customType" maxlength="80" placeholder="Ej. Rodamientos" disabled required><small class="muted">Se guardará para tus próximas compras.</small></label>';
  }
  async function ensureCategory(title,epoch){
    const existing=categories().find(t=>norm(t)===norm(title));
    if(existing)return existing;
    const data={kind:"shopCategory",title};
    const row=await saveRow("personal",null,{categoria:marker,titulo:title,contenido:JSON.stringify(data),pasos:[]});
    if(epoch===S.epoch)split([row,...api.raw]);
    return title;
  }
  function partForm(form){
    const f=form.elements;
    function update(){
      f.customType.disabled=f.customType.parentElement.hidden=!!f.type.value;
      const phase=phases.indexOf(f.stage.value);
      for(const group of form.querySelectorAll("[data-step]")){
        group.disabled=group.hidden=phase<Number(group.dataset.step);
      }
      for(const key of ["date","cost","installed","startKm","life","removed","endKm"])f[key].required=true;
      f.life.min=1;
      f.installed.min=f.date.value;
      f.removed.min=f.installed.value;
      f.endKm.min=f.startKm.value||0;
      const target=f.startKm.valueAsNumber+f.life.valueAsNumber;
      form.querySelector("output").textContent=Number.isFinite(target)&&f.life.valueAsNumber>0?
        "Cambio previsto a los "+km(target)+" · Aviso desde "+km(Math.max(f.startKm.valueAsNumber,target-500)):
        "Indica los kilómetros de instalación y la duración estimada para calcular el próximo cambio.";
    }
    form.addEventListener("input",update);update();
  }
  function validatePart(r,x){
    const phase=phases.indexOf(x.stage);
    delete x.stage;
    x.done=phase>0?"Sí":"No";
    if(phase>0&&(!x.date||x.cost==null))throw Error("Indica la fecha y el precio de compra.");
    if(phase>=2){
      if(!x.installed||x.installed<x.date||x.startKm==null||!(x.life>0))throw Error("Revisa la instalación y la vida útil.");
      if(changeAt(x)>2147483647)throw Error("El kilometraje previsto excede el límite del odómetro.");
    }
    if(phase===3&&(!x.removed||x.removed<x.installed||x.endKm==null||x.endKm<x.startKm))throw Error("Revisa los datos del retiro.");
    if(phase<stepOf(r)&&!confirm("Al retroceder de estado se borrarán los datos de las etapas posteriores y se ajustarán los gastos. ¿Continuar?"))throw Error("Cambio cancelado.");
  }

  function card(r){
    const info=[
      ["Marca",r.brand],["Modelo",r.model],["Placa",r.plate],["Cilindraje",r.cc&&r.cc+" cc"],["Color",r.color],
      ["Fecha",r.date&&dateText(r.date)],["Odómetro",r.odo!=null&&km(r.odo)],["Cantidad",r.liters&&Number(r.liters).toLocaleString("es-CO")+" L"],
      ["Tanque lleno",r.full],["Recorrido",r.distance&&km(r.distance)],["Costo",r.cost!=null&&cop(r.cost)],
      ["Vence",r.due&&dateText(r.due)],["Próxima lectura",r.target!=null&&km(r.target)],["Presupuesto",r.budget!=null&&cop(r.budget)],
      ["Prioridad",r.priority],["Completado",r.kind==="alerts"&&r.done]
    ].filter(([,v])=>v);
    return `<article class="glass-box g-card">
      ${r.photo?`<img class="g-photo" data-photo="${esc(r.photo)}" alt="${esc(r.title)}">`:""}
      <div class="g-line"><div>${r.type?hint(r.type):""}<h3>${esc(r.title)}</h3></div>${editBtn(r)}</div>
      <dl class="g-info">${info.map(([key,v])=>`<div><dt>${key}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      ${r.note?hint(r.note):""}${extLink(r.link,"Abrir enlace ↗")}</article>`;
  }
  function body(stats){
    const k=api.tab,rows=get(k);
    if(S.pending.has("personal"))return hint("Cargando tu garaje…");
    if(S.errors.personal)return hint("Vuelve a cargar Personal para recuperar los registros de la moto.");
    const add=labels[k]&&!(k==="profile"&&rows.length)?button("data-add-moto","+ "+labels[k],true):"";
    const heading=k==="home"?"":`<div class="g-line"><h2 class="font-serif-editorial text-3xl">${tabs[k]}</h2>${add}</div>`;
    if(["home","stats","money"].includes(k))return heading+dashboard(stats);
    let intro="";
    if(k==="fuel"){
      const samples=efficiency(),eff=rate(samples);
      intro=metrics([["Rendimiento",eff],["Consumo",samples.length?formatKm(100*sum(samples,"liters")/sum(samples,"distance"))+" L/100 km":"—"],["Total en combustible",cop(sum(rows,"cost"))]])+
        hint("Para medir el rendimiento, registra dos llenados completos y todas las cargas parciales intermedias. Actualiza el odómetro en Resumen.");
    }
    if(k==="alerts")return heading+hint("Los avisos se destacan en Resumen desde 30 días o 500 km antes del plazo.")+
      `<section class="glass-box g-card">${notice(reminders())}</section>`+
      (rows.length?`<h3>Mis recordatorios</h3><div class="g-grid">${rows.map(card).join("")}</div>`:"");
    if(k==="shop")return heading+purchases(rows);
    rows.sort((a,b)=>k==="docs"?a.due.localeCompare(b.due):(b.date||"").localeCompare(a.date||"")||b.odo-a.odo);
    if(k==="trip")intro=metrics([["Viajes",rows.length],["Distancia",km(sum(rows,"distance"))],["Gastos adicionales",cop(sum(rows,"cost"))]]);
    if(k==="service")intro=hint("Controla llantas, frenos, cadena, bujía y batería. Guarda cada revisión una sola vez para evitar duplicar gastos.");
    if(k==="docs")intro=hint("Registra el SOAT, la revisión tecnomecánica, impuestos y otros vencimientos.");
    return heading+intro+(rows.length?`<div class="g-grid">${rows.map(card).join("")}</div>`:
      hint(k==="profile"?"Añade la foto y los datos de tu moto para tenerlos a mano.":"Todavía no hay registros en esta sección."));
  }
  function bind(){
    release();
    const panel=$(".moto-panel");
    const sections=panel.querySelector('[name="garageSection"]');
    sections.onchange=()=>{
      api.tab=sections.value;render();
      $('.g-mobile select')?.focus({preventScroll:true});
    };
    panel.onclick=e=>{
      const b=e.target.closest("button");
      if(!b)return;
      const d=b.dataset;
      if(d.phase!=null){partFilter=d.phase;renderDetail();return}
      if(d.advance){editor(items.find(r=>uid(r.id)===d.advance),true);return}
      if(d.goto){
        api.tab=d.goto;render();
        $(".g-nav [aria-current=page]")?.focus({preventScroll:true});
      }else if(d.item)editor(items.find(r=>uid(r.id)===d.item));
      else if("addMoto" in d)editor({kind:api.tab});
    };
    const month=panel.querySelector('[name="garageMonth"]');
    if(month)month.onchange=()=>{period=month.value;renderDetail()};
    for(const img of panel.querySelectorAll("[data-photo]"))loadImage(img);
  }
  async function loadImage(img){
    try{
      const path=img.dataset.photo;
      if(!path.startsWith(S.user.id+"/garage-"))throw Error();
      const {data,error}=await db.storage.from(receiptBucket).download(path);
      if(error)throw error;
      if(!img.isConnected)return;
      const url=URL.createObjectURL(data);urls.push(url);img.src=url;
    }catch{img.alt="Foto no disponible"}
  }
  function editor(r,advance=false){
    if(!r||S.writing||S.pending.has("personal")||S.errors.personal)return;
    const k=r.kind,dlg=$("#garageEditor"),now=bikeDay();
    const input=(key,label,type="text",attrs="",fallback="")=>field(key,label,r[key]??fallback,type,attrs+(type==="text"?" maxlength=120":""));
    const num=(key,label,attrs="",fallback="")=>input(key,label,"number","min=0 max=2147483647 "+attrs,fallback);
    const pick=(key,label,options,defaultVal)=>selectField(key,label,options.map(v=>option(v,v,r[key]??defaultVal)).join(""));
    const yes=["No","Sí"];
    let fields=k==="shop"?categoryFields(r):types[k]?pick("type","Categoría",types[k]):"";
    if(k!=="fuel")fields+=input("title",k==="profile"?"Nombre de la moto":k==="trip"?"Ruta · origen y destino":types[k]?"Nombre opcional":"Nombre","text",types[k]?"":"required");
    if(k==="profile")fields+=input("brand","Marca")+input("model","Modelo y año")+input("plate","Placa")+num("cc","Cilindraje (cc)")+input("color","Color");
    if(["fuel","money","service","trip"].includes(k))fields+=input("date","Fecha","date","max="+now+" required",now);
    if(k==="fuel"||k==="service")fields+=num("odo","Odómetro (km)",k==="fuel"?"required":"",S.data.moto[0]?.km_actual);
    if(k==="fuel")fields+=num("liters","Litros","required step=0.001")+pick("full","¿Tanque lleno?",yes,"Sí");
    if(k==="trip")fields+=num("distance","Distancia (km)","required step=0.1");
    if(k==="shop")fields+=partFields(r,input,num,pick,now,advance);
    if(k==="alerts")fields+=pick("done","¿Completado?",yes);
    if(["fuel","money","service","trip"].includes(k))fields+=num("cost",k==="trip"?"Gasto adicional sin tanqueadas (COP)":"Costo real (COP)",["fuel","money"].includes(k)?"required":"");
    if(["alerts","docs","service"].includes(k))fields+=input("due",k==="docs"?"Vencimiento":"Próxima fecha","date",k==="docs"?"required":"");
    if(["service","alerts"].includes(k))fields+=num("target","Avisar al llegar a (km)");
    if(["docs","trip","shop"].includes(k))fields+=input("link","Enlace opcional (https)","url","maxlength=600");
    if(["profile","trip"].includes(k))fields+=input("image","Foto · JPG, PNG o WebP hasta 5 MB","file",'accept="image/jpeg,image/png,image/webp"')+
      (r.photo?'<label><input type="checkbox" name="removePhoto"> Retirar foto</label>':"");
    dlg.innerHTML=`<form><div class="g-line"><h2 id="garageTitle" class="font-serif-editorial text-3xl">${labels[k]}</h2>${button("data-cancel","Cerrar")}</div>
      <div class="grid2">${fields}</div>${area("note","Notas",r.note,"maxlength=1500 rows=3")}
      <p role="alert"></p><div class="g-line">${r.id?button("data-remove","Eliminar"):""}<button class="pill-btn pill-primary" type="submit">Guardar</button></div></form>`;
    const form=dlg.querySelector("form");
    if(k==="shop")partForm(form);
    dlg.oncancel=e=>{if(S.writing)e.preventDefault()};
    form.querySelector("[data-cancel]").onclick=()=>dlg.close();
    if(r.id)form.querySelector("[data-remove]").onclick=()=>{if(confirm(r.installed?"¿Eliminar la compra, su instalación del historial y sus gastos?":"¿Eliminar este registro de Mi moto?"))persist(r,form,true)};
    form.onsubmit=e=>{e.preventDefault();persist(r,form,false)};
    dlg.showModal();dlg.scrollTop=0;
  }
  function values(r,form){
    const kind=r.kind,x={kind};
    for(const el of form.elements){
      if(el.matches(":disabled")||!el.name||el.type==="file"||el.type==="checkbox")continue;
      const v=el.value.trim();
      if(v)x[el.name]=el.type==="number"?Number(v):v;
    }
    if(kind==="shop"&&!x.type){
      const name=(x.customType||"").replace(/\s+/g," ");
      if(!name)throw Error("Escribe la nueva categoría.");
      x.type=categories().find(t=>norm(t)===norm(name))||name;
      delete x.customType;
    }
    x.title=x.title||x.type||(kind==="fuel"?"Tanqueada":"");
    if(!x.title)throw Error("Escribe un nombre.");
    if(x.link&&!httpsUrl(x.link))throw Error("Usa un enlace que empiece por https://");
    if(kind==="alerts"&&!x.due&&x.target==null)throw Error("Indica una fecha o un kilometraje.");
    if(kind==="service"&&x.target!=null&&x.odo!=null&&x.target<=x.odo)throw Error("La próxima lectura debe superar la de la revisión.");
    if(kind==="shop")validatePart(r,x);
    if(kind==="trip"&&!x.distance)throw Error("Indica la distancia recorrida.");
    if(kind==="fuel"){
      if(!x.liters)throw Error("Indica los litros.");
      if(get(kind).some(y=>y.id!==r.id&&(y.odo===x.odo||(y.date<x.date&&y.odo>x.odo)||(y.date>x.date&&y.odo<x.odo))))
        throw Error("Revisa la fecha y el odómetro. Las lecturas deben aumentar entre tanqueadas.");
    }
    if(r.photo&&!form.elements.removePhoto?.checked)x.photo=r.photo;
    return x;
  }
  async function persist(r,form,remove){
    if(S.writing||!S.user)return;
    const epoch=S.epoch,dlg=$("#garageEditor"),owner=S.user.id;
    const bucket=db.storage.from(receiptBucket);
    const lock=v=>form.querySelectorAll("button").forEach(b=>b.disabled=v);
    S.writing=true;lock(true);
    let uploaded;
    try{
      let saved,next;
      if(remove){
        const {error}=await db.from(table.personal).delete().eq("id",r.id).eq("categoria",marker).select("id").single();
        if(error)throw error;
      }else{
        next=values(r,form);
        if(next.kind==="shop"&&!form.elements.type.value){
          next.type=await ensureCategory(next.type,epoch);
          if(epoch!==S.epoch)return;
        }
        const file=form.elements.image?.files[0];
        if(file){
          if(!receiptTypes.includes(file.type)||!file.size||file.size>5242880)throw Error("Elige una foto JPG, PNG o WebP de hasta 5 MB.");
          const path=owner+"/garage-"+crypto.randomUUID();
          const {error}=await bucket.upload(path,file,{contentType:file.type});
          if(error)throw error;
          uploaded=path;next.photo=path;
        }
        if(epoch!==S.epoch)return;
        saved=await saveRow("personal",r.id,{categoria:marker,titulo:next.title,contenido:JSON.stringify(next),pasos:[]});
      }
      if(epoch!==S.epoch)return;
      uploaded=null;
      const remaining=api.raw.filter(row=>row.id!==r.id);
      split(saved?[saved,...remaining]:remaining);
      if(r.kind==="shop"){
        partFilter="all";
        if(S.selected?.k==="mantenimiento"&&S.selected.id==="shop-"+r.id&&!next?.installed)clearSelection();
      }
      dlg.close();render();toast(remove?"Registro eliminado.":next?.installed&&!r.installed?"Instalación añadida al historial de mantenimiento.":"Guardado en Mi moto.");
      if(r.photo?.startsWith(owner+"/garage-")&&r.photo!==next?.photo&&!items.some(x=>x.photo===r.photo)){
        const {error}=await bucket.remove([r.photo]);
        if(error)toast("Registro actualizado. No se pudo retirar la foto anterior.");
      }
    }catch(err){
      if(epoch===S.epoch){
        form.querySelector("[role=alert]").textContent=errorMessage(err);
        if(uploaded&&err.code)await bucket.remove([uploaded]).catch(()=>{});
      }
    }finally{if(epoch===S.epoch){S.writing=false;lock(false)}}
  }
  return api;
})();
