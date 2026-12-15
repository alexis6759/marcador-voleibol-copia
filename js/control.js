var CATS = ['10U Open','10U Club','11U Open','11U Club','12U Open','12U Club','13U Open','13U Club','14U Open','14U Club','15U Open','15U Club','16U Open','16U Club','17U Open','17U Club','18U Open','18U Club','Otra categoría'];
var DEF = {a:{name:'Local',corto:'LOCAL'},b:{name:'Visitante',corto:'VISITANTE'},pa:0,pb:0,sa:0,sb:0,set:1,serve:'a',torneo:'Copa FPV',cat:'14U Open',rama:'Femenino',
  center:'vk',big:false,bigSel:'vk',rotar:false,bigAuto:true,visible:true,bestOf:3,toA:0,toB:0,hora:'',screen:'',size:100,dx:0,dy:0,assetsV:0};
var ROSTER_DEF={};
var plyT='a', rotT='a';
function rKey(t){ return (S[t].name||'')+'|'+(S.cat||''); }
function roster(t){ var k=rKey(t); return (S.rosters&&S.rosters[k]) || ROSTER_DEF[k] || []; }
function lineup(s,t){ s.lu=s.lu||{}; if(!s.lu[t]) s.lu[t]=[null,null,null,null,null,null]; return s.lu[t]; }
function editRoster(t,fn,noHist){ change(function(s){ s.rosters=s.rosters||{}; var k=rKey(t); if(!s.rosters[k]) s.rosters[k]=JSON.parse(JSON.stringify(ROSTER_DEF[k]||[])); fn(s.rosters[k]); },noHist); }
var PINKEY='vkpr_pin_control';
var pin=localStorage.getItem(PINKEY)||'';
var S=JSON.parse(JSON.stringify(DEF)), hist=[], assets={home:'',away:'',sponsors:[]};
var pending=null, saving=false, dirtyAt=0, lastV=0;
var $=function(id){return document.getElementById(id)};

function api(url,body){ return fetch(url,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store'}).then(function(r){return r.json().then(function(j){j._status=r.status;return j})}); }
function syncMsg(t,err){ var e=$('sync'); e.textContent=t; e.classList.toggle('err',!!err); }

// ---------- login ----------
function showLogin(msg){ $('app').hidden=true; $('login').hidden=false; $('loginErr').textContent=msg||''; }
function tryLogin(p){ return api('/api/state',{op:'check',pin:p}).then(function(j){ return !!(j&&j.ok); }); }
var needPin=false;
function checkHasPin(){ return api('/api/state').then(function(j){ if(j.error==='NO_DB'){ showLogin('La app no tiene la base de datos conectada todavía.'); return null; } needPin=!j.hasPin;
  $('loginTitle').textContent=needPin?'Crea tu PIN':'Entrar'; $('loginHelp').textContent=needPin?'Es la primera vez. Escoge un PIN de 4 a 8 números para proteger el control.':'Escribe el mismo PIN que usas en tu marcador.'; $('btnLogin').textContent=needPin?'Crear PIN':'Entrar'; return j; }); }
$('btnLogin').onclick=function(){ var p=$('pin').value.trim(); if(!p) return;
  if(needPin){ if(!/^\d{4,8}$/.test(p)){ showLogin('El PIN debe tener de 4 a 8 números.'); return; }
    api('/api/state',{op:'setpin',newPin:p}).then(function(j){ if(j.ok){ needPin=false; pin=p; localStorage.setItem(PINKEY,p); start(); } else showLogin(j.error||'No se pudo crear el PIN.'); }).catch(function(){ showLogin('No hay conexión.'); }); return; }
  tryLogin(p).then(function(ok){ if(ok){ pin=p; localStorage.setItem(PINKEY,p); start(); } else showLogin('PIN incorrecto.'); }).catch(function(){ showLogin('No hay conexión.'); }); };
$('pin').addEventListener('keydown',function(e){ if(e.key==='Enter') $('btnLogin').click(); });

// ---------- state ----------
function snap(){ hist.push(JSON.stringify(S)); if(hist.length>60) hist.shift(); }
function change(fn,noHist){ if(!noHist) snap(); fn(S); render(); queueSave(); }
function queueSave(){ dirtyAt=Date.now(); clearTimeout(pending); pending=setTimeout(save,120); }
function save(){
  if(saving){ queueSave(); return; } saving=true; syncMsg('Guardando…');
  api('/api/estado-nuevo',{pin:pin,state:S}).then(function(j){
    if(j._status===401){ localStorage.removeItem(PINKEY); showLogin('El PIN cambió. Escríbelo de nuevo.'); return; }
    if(j.ok){ lastV=j.v; syncMsg('En vivo ✓'); } else syncMsg('No se guardó',true);
  }).catch(function(){ syncMsg('Sin conexión',true); }).then(function(){ saving=false; });
}
function pull(){
  if(document.hidden || Date.now()-dirtyAt<2500 || saving) return;
  api('/api/estado-nuevo').then(function(j){ if(j.ok&&j.state&&j.state.v!==lastV){ lastV=j.state.v; S=Object.assign(JSON.parse(JSON.stringify(DEF)),j.state); render(); } }).catch(function(){});
}
function loadAssets(){ return api('/api/assets').then(function(j){ if(j.ok&&j.assets){ assets=j.assets; assets.sponsors=assets.sponsors||[]; renderLogos(); } }); }
function saveAssets(){ syncMsg('Subiendo logo…');
  return api('/api/assets',{pin:pin,assets:assets}).then(function(j){ if(!j.ok){ syncMsg(j.error||'No se pudo subir',true); return; }
    change(function(s){ s.assetsV=(s.assetsV||0)+1; },true); renderLogos(); }); }

// ---------- logos de clubes guardados ----------
var clubLogos={};
function loadClubLogos(){ return api('/api/logos-clubes').then(function(j){ if(j.ok&&j.logos) clubLogos=j.logos; }).catch(function(){}); }
function saveClubLogo(name,img){ if(!name) return Promise.resolve(); if(img) clubLogos[name]=img; else delete clubLogos[name];
  return api('/api/logos-clubes',{pin:pin,name:name,img:img||''}).then(function(j){ if(!j.ok) syncMsg(j.error||'No se guardó el logo del club',true); }).catch(function(){ syncMsg('Sin conexión',true); }); }
function applyClubLogo(t,name){ var k=t==='a'?'home':'away', img=clubLogos[name]||clubLogos[splitNum(name).base]||''; if(assets[k]===img) return; assets[k]=img; saveAssets(); }

// ---------- actions ----------
function other(t){ return t==='a'?'b':'a'; }
var ACT={
  pt:function(t){ change(function(s){ s['p'+t]++; if(s.serve!==t && s.lu && s.lu[t] && s.lu[t].some(Boolean)) s.lu[t]=s.lu[t].slice(1).concat([s.lu[t][0]]); s.serve=t; if(s.big && s._autoBig){ s.big=false; s._autoBig=false; } }); },
  ptm:function(t){ change(function(s){ s['p'+t]=Math.max(0,s['p'+t]-1); }); },
  setp:function(t){ change(function(s){ s['s'+t]++; }); },
  setm:function(t){ change(function(s){ s['s'+t]=Math.max(0,s['s'+t]-1); }); },
  win:function(t){ change(function(s){ s.res=(s.res||[]).concat([{n:s.set,a:s.pa,b:s.pb,w:t}]); s['s'+t]++; s.set++; s.pa=0; s.pb=0; s.toA=0; s.toB=0; s.toT=null; if(s.bigAuto){ s.big=true; s._autoBig=true; } }); },
  nsetp:function(){ change(function(s){ s.set++; }); },
  nsetm:function(){ change(function(s){ s.set=Math.max(1,s.set-1); }); },
  srv:function(t){ change(function(s){ s.serve=t; }); },
  big:function(){ change(function(s){ s.big=!s.big; s._autoBig=false; }); },
  vis:function(){ change(function(s){ s.visible=!s.visible; }); },
  solo:function(){ change(function(s){ s.soloBig=!s.soloBig; }); },
  to:function(t){ var U=t.toUpperCase(); if((S['to'+U]||0)>=2){ alert('Ese equipo ya usó sus 2 tiempos en este set.'); return; } change(function(s){ s['to'+U]=(s['to'+U]||0)+1; s.toT={w:t,t:Date.now()}; }); },
  toUndo:function(t){ var U=t.toUpperCase(); change(function(s){ s['to'+U]=Math.max(0,(s['to'+U]||0)-1); if(s.toT&&s.toT.w===t) s.toT=null; }); },
  plyT:function(t){ plyT=t; render(); },
  plyShow:function(){ var v=$('plySel').value, n='', nm='';
    if(v==='__otra'){ n=$('plyNum').value.trim(); nm=$('plyName').value.trim(); } else { var r=roster(plyT)[+v]; if(r){ n=r.n; nm=r.name; } }
    if(!nm){ alert('Escoge o escribe el nombre de la jugadora.'); return; }
    change(function(s){ s.ply={n:n,name:nm,w:plyT,t:Date.now()}; },true); },
  screen:function(t){ change(function(s){ s.screen=(s.screen===t?'':t); }); },
  rMov:function(t){ var U=t.toUpperCase(), to=$('mv'+U).value, cur=splitNum(S[t].name), base=cur.base; if(!base||to===cur.num) return;
    var nm=withNum(base,to), k1=rKey(t), k2=nm+'|'+(S.cat||''), A=JSON.parse(JSON.stringify(roster(t))), B=JSON.parse(JSON.stringify((S.rosters&&S.rosters[k2])||ROSTER_DEF[k2]||[]));
    change(function(s){ s.rosters=s.rosters||{}; s.rosters[k1]=B; s.rosters[k2]=A; s[t].name=nm; s[t].corto=shortNum(base,to); });
    $('x'+U).value=to; applyClubLogo(t,nm); rSig[t]=''; },
  rAdd:function(t){ editRoster(t,function(l){ l.push({n:'',name:''}); }); rSig[t]=''; },
  rDel:function(t,el){ var i=+el.dataset.i; editRoster(t,function(l){ l.splice(i,1); }); rSig[t]=''; },
  rotT:function(t){ rotT=t; render(); },
  rot:function(d){ change(function(s){ var L=lineup(s,rotT); s.lu[rotT]= d==='1' ? L.slice(1).concat([L[0]]) : [L[5]].concat(L.slice(0,5)); }); },
  subDoble:function(){ var b=$('sub2'); b.hidden=!b.hidden; $('btnDoble').textContent=b.hidden?'+ Doble cambio':'Solo un cambio'; $('btnSubDo').textContent=b.hidden?'Hacer cambio':'Hacer doble cambio'; },
  subDo:function(){ var pairs=[[$('subOut').value,$('subIn').value]]; if(!$('sub2').hidden) pairs.push([$('subOut2').value,$('subIn2').value]);
    if(pairs.some(function(p){ return p[0]===''||p[1]===''; })){ alert('Escoge quién sale y quién entra'+(pairs.length>1?' en los dos cambios.':'.')); return; }
    if(pairs.length>1 && (pairs[0][0]===pairs[1][0] || pairs[0][1]===pairs[1][1])){ alert('En el doble cambio tienen que ser jugadoras distintas.'); return; }
    var R=roster(rotT);
    change(function(s){ var L=lineup(s,rotT), ins=[], outs=[];
      pairs.forEach(function(p){ var r=R[+p[1]]; if(!r) return; outs.push(L[+p[0]]); L[+p[0]]={n:r.n,name:r.name}; ins.push({n:r.n,name:r.name}); });
      s.sub={w:rotT,i:ins,o:outs,t:Date.now()}; });
    if(!$('sub2').hidden) ACT.subDoble(); },
  undo:function(){ if(!hist.length) return; S=JSON.parse(hist.pop()); render(); queueSave(); },
  reset:function(){ if(!confirm('¿Empezar un partido nuevo? Los puntos y sets vuelven a 0.')) return; change(function(s){ s.pa=s.pb=s.sa=s.sb=0; s.set=1; s.big=false; s.res=[]; s.toA=0; s.toB=0; s.toT=null; s.screen=''; s.ply=null; s.sub=null; }); },
  mv:function(t,el){ change(function(s){ s.dx=Math.max(-600,Math.min(600,s.dx+(+el.dataset.x))); s.dy=Math.max(-500,Math.min(200,s.dy+(+el.dataset.y))); },true); },
  mvReset:function(){ change(function(s){ s.dx=0; s.dy=0; s.size=100; },true); },
  upTeam:function(t){ $(t==='a'?'fA':'fB').click(); },
  rmTeam:function(t){ assets[t==='a'?'home':'away']=''; saveAssets(); saveClubLogo(splitNum(S[t].name).base,''); },
  upSp:function(){ if((assets.sponsors||[]).length>=8){ alert('Ya tienes 8 logos. Borra uno primero.'); return; } $('fS').click(); },
  rmSp:function(){ var m=/^sp(\d+)$/.exec(S.bigSel)||/^sp(\d+)$/.exec(S.center); if(!m){ alert('Escoge primero (en el centro o en el logo grande) el logo que quieres borrar. El de VolleyKidsPR no se borra.'); return; }
    var i=+m[1]; if(!confirm('¿Borrar ese logo?')) return; assets.sponsors.splice(i,1);
    change(function(s){ ['center','bigSel'].forEach(function(k){ var mm=/^sp(\d+)$/.exec(s[k]); if(mm){ var j=+mm[1]; s[k]= j===i?'vk': (j>i?'sp'+(j-1):s[k]); } }); },true); saveAssets(); }
};
document.addEventListener('click',function(e){ var b=e.target.closest('[data-act]'); if(!b) return; var f=ACT[b.dataset.act]; if(f) f(b.dataset.t,b); });

function readImg(file){ return new Promise(function(res,rej){ var fr=new FileReader(); fr.onload=function(){ var im=new Image(); im.onload=function(){ var M=420, k=Math.min(1,M/Math.max(im.width,im.height)); var c=document.createElement('canvas'); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k); c.getContext('2d').drawImage(im,0,0,c.width,c.height); var d=c.toDataURL('image/webp',0.85); if(d.indexOf('data:image/webp')!==0) d=c.toDataURL('image/png'); res(d); }; im.onerror=rej; im.src=fr.result; }; fr.onerror=rej; fr.readAsDataURL(file); }); }
$('fA').onchange=function(){ var f=this.files[0]; this.value=''; if(f) readImg(f).then(function(d){ assets.home=d; saveAssets(); saveClubLogo(splitNum(S.a.name).base,d); }); };
$('fB').onchange=function(){ var f=this.files[0]; this.value=''; if(f) readImg(f).then(function(d){ assets.away=d; saveAssets(); saveClubLogo(splitNum(S.b.name).base,d); }); };
$('fS').onchange=function(){ var f=this.files[0]; this.value=''; if(f) readImg(f).then(function(d){ assets.sponsors.push(d); var n='sp'+(assets.sponsors.length-1); saveAssets().then(function(){ change(function(s){ s.bigSel=n; },true); }); }); };

// ---------- inputs ----------
function opt(sel,groups,val){ sel.innerHTML=''; groups.forEach(function(g){ var p=sel; if(g[0]){ p=document.createElement('optgroup'); p.label=g[0]; sel.appendChild(p); } g[1].forEach(function(o){ var e=document.createElement('option'); e.textContent=o; p.appendChild(e); }); }); }
opt($('torneo'),[['Copas FPV',LISTAS.copas],['Ligas',LISTAS.ligas],['Torneos avalados',LISTAS.torneos],['',['Otro torneo']]]);
opt($('cat'),[['',CATS]]);
var ALL_C=LISTAS.clubes.concat(LISTAS.afiliados);
['eA','eB'].forEach(function(id){ opt($(id),[['Clubes FPV',LISTAS.clubes],['Clubes afiliados',LISTAS.afiliados],['',['Otro equipo']]]); });
var ALL_T=LISTAS.copas.concat(LISTAS.ligas,LISTAS.torneos);

$('torneo').onchange=function(){ var v=this.value; $('torneoOtro').hidden=v!=='Otro torneo'; if(v==='Otro torneo'){ $('torneoOtro').focus(); change(function(s){ s.torneo=$('torneoOtro').value; }); } else change(function(s){ s.torneo=v; }); };
$('torneoOtro').oninput=function(){ var v=this.value; change(function(s){ s.torneo=v; },true); };
$('cat').onchange=function(){ var v=this.value; $('catOtro').hidden=v!=='Otra categoría'; if(v==='Otra categoría'){ $('catOtro').focus(); change(function(s){ s.cat=$('catOtro').value; }); } else change(function(s){ s.cat=v; }); };
$('catOtro').oninput=function(){ var v=this.value; change(function(s){ s.cat=v; },true); };
$('rama').onchange=function(){ var v=this.value; change(function(s){ s.rama=v; }); };
function splitNum(n){ var m=/^(.*)-([1-9])$/.exec(n||''); return m?{base:m[1],num:m[2]}:{base:n||'',num:''}; }
function withNum(base,num){ return num?base+'-'+num:base; }
function shortNum(base,num){ var c=shortOf(base); if(!num) return c; return c.slice(0,10).trim()+'-'+num; }
function shortOf(n){ n=(n||'').trim(); var w=n.split(/\s+/); var c=w[0]||''; if(c.length<4 && w[1]) c=c+' '+w[1]; return c.toUpperCase().slice(0,12); }
['a','b'].forEach(function(t){ var U=t.toUpperCase();
  function setTeam(base){ var num=$('x'+U).value, nm=withNum(base,num); change(function(s){ s[t].name=nm; s[t].corto=shortNum(base,num); }); applyClubLogo(t,nm); }
  $('e'+U).onchange=function(){ var v=this.value; $('n'+U).hidden=v!=='Otro equipo'; $('x'+U).value=''; if(v==='Otro equipo'){ $('n'+U).value=''; $('n'+U).focus(); return; } setTeam(v); };
  $('n'+U).onchange=function(){ setTeam(this.value.trim()); };
  $('x'+U).onchange=function(){ var base=splitNum(S[t].name).base; if(base) setTeam(base); };
  $('c'+U).oninput=function(){ var v=this.value.toUpperCase().slice(0,12); change(function(s){ s[t].corto=v; },true); };
});
$('bestOf').onchange=function(){ var v=+this.value; change(function(s){ s.bestOf=v; }); };
$('hora').oninput=function(){ var v=this.value; change(function(s){ s.hora=v; },true); };
$('plySel').onchange=function(){ $('plyMan').hidden=this.value!=='__otra'; };
var rSig={a:'',b:''};
function renderRoster(t){ var U=t.toUpperCase(), box=$('rost'+U), l=roster(t), sig=rKey(t)+'#'+JSON.stringify(l);
  $('rh'+U).innerHTML=''; var tn=document.createElement('span'); tn.textContent=(S[t].corto||S[t].name||'')+' '; var sm=document.createElement('small'); sm.textContent=(t==='a'?'Local':'Visitante')+' · '+(S.cat||''); $('rh'+U).appendChild(tn); $('rh'+U).appendChild(sm);
  var mv=$('mv'+U); if(mv && document.activeElement!==mv) mv.value=splitNum(S[t].name).num;
  var sameKey=(rSig[t].split('#')[0]===rKey(t)); if(sig===rSig[t] || (sameKey && box.contains(document.activeElement))) return; rSig[t]=sig; box.innerHTML='';
  if(!l.length){ var p=document.createElement('p'); p.className='hint'; p.style.margin='0'; p.textContent='Todavía no hay jugadoras para este equipo en esta categoría.'; box.appendChild(p); }
  l.forEach(function(r,i){ var row=document.createElement('div'); row.className='rrow';
    var a=document.createElement('input'); a.type='text'; a.className='num'; a.inputMode='numeric'; a.maxLength=3; a.placeholder='#'; a.value=r.n||''; a.setAttribute('aria-label','Número');
    var b=document.createElement('input'); b.type='text'; b.placeholder='Nombre'; b.value=r.name||''; b.setAttribute('aria-label','Nombre');
    a.oninput=function(){ var v=a.value.trim(); editRoster(t,function(L){ L[i].n=v; },true); rSig[t]=rKey(t)+'#'+JSON.stringify(roster(t)); };
    b.oninput=function(){ var v=b.value; editRoster(t,function(L){ L[i].name=v; },true); rSig[t]=rKey(t)+'#'+JSON.stringify(roster(t)); };
    var x=document.createElement('button'); x.type='button'; x.textContent='✕'; x.dataset.act='rDel'; x.dataset.t=t; x.dataset.i=i; x.setAttribute('aria-label','Quitar jugadora');
    row.appendChild(a); row.appendChild(b); row.appendChild(x); box.appendChild(row); });
}
function renderPly(){ var sel=$('plySel'), l=roster(plyT), key=plyT+'#'+JSON.stringify(l);
  $('plyTA').textContent=S.a.corto||'Local'; $('plyTB').textContent=S.b.corto||'Visitante';
  $('plyTA').classList.toggle('sel',plyT==='a'); $('plyTB').classList.toggle('sel',plyT==='b');
  if(sel._k===key) return; sel._k=key; var cur=sel.value; sel.innerHTML='';
  l.forEach(function(r,i){ if(!r.name) return; var o=document.createElement('option'); o.value=String(i); o.textContent=(r.n?'#'+r.n+'  ':'')+r.name; sel.appendChild(o); });
  var o=document.createElement('option'); o.value='__otra'; o.textContent='Escribir otra jugadora…'; sel.appendChild(o);
  if([].some.call(sel.options,function(x){return x.value===cur;})) sel.value=cur; $('plyMan').hidden=sel.value!=='__otra'; }
var CPOS=[3,2,1,4,5,0]; // orden en la cancha: fila de frente 4 3 2, atras 5 6 1
function pLabel(x){ return x? ((x.n?'#'+x.n+' ':'')+(x.name||'')) : ''; }
function renderCourt(){ var c=$('court'), L=(S.lu&&S.lu[rotT])||[null,null,null,null,null,null], R=roster(rotT);
  $('rotTA').textContent=S.a.corto||'Local'; $('rotTB').textContent=S.b.corto||'Visitante';
  $('rotTA').classList.toggle('sel',rotT==='a'); $('rotTB').classList.toggle('sel',rotT==='b');
  var key=rotT+JSON.stringify(L)+JSON.stringify(R)+S.serve; if(c._k===key) return; c._k=key; c.innerHTML='';
  var net=document.createElement('div'); net.className='net'; net.textContent='— MALLA —'; c.appendChild(net);
  CPOS.forEach(function(i){ var x=L[i], d=document.createElement('div'); d.className='cell'+(x?'':' empty')+(i===0&&S.serve===rotT?' srv':'');
    var pn=document.createElement('div'); pn.className='pn'; pn.textContent=String(i+1)+(i===0?' · saque':''); d.appendChild(pn);
    var bb=document.createElement('b'); bb.textContent=x?(x.n?'#'+x.n:'—'):'+'; d.appendChild(bb);
    var sp=document.createElement('span'); sp.textContent=x?(x.name||'').split(' ')[0]:'Escoger'; d.appendChild(sp);
    var sel=document.createElement('select'); sel.setAttribute('aria-label','Jugadora en posición '+(i+1));
    var o0=document.createElement('option'); o0.value=''; o0.textContent='Posición '+(i+1)+': vacía'; sel.appendChild(o0);
    R.forEach(function(r,j){ if(!r.name) return; var o=document.createElement('option'); o.value=String(j); o.textContent=pLabel(r); if(x && x.name===r.name && x.n===r.n) o.selected=true; sel.appendChild(o); });
    sel.onchange=function(){ var v=sel.value; change(function(s){ var LL=lineup(s,rotT); var r=v===''?null:R[+v]; if(r){ for(var k=0;k<6;k++){ if(LL[k]&&LL[k].name===r.name&&LL[k].n===r.n) LL[k]=null; } } LL[i]=r?{n:r.n,name:r.name}:null; }); };
    d.appendChild(sel); c.appendChild(d); });
  [['subOut','subIn'],['subOut2','subIn2']].forEach(function(ids){ var so=$(ids[0]), si=$(ids[1]); so.innerHTML=''; si.innerHTML='';
    var e1=document.createElement('option'); e1.value=''; e1.textContent='Escoger…'; so.appendChild(e1);
    L.forEach(function(x,k){ if(!x) return; var o=document.createElement('option'); o.value=String(k); o.textContent=pLabel(x)+' (pos. '+(k+1)+')'; so.appendChild(o); });
    var e2=document.createElement('option'); e2.value=''; e2.textContent='Escoger…'; si.appendChild(e2);
    R.forEach(function(r,j){ if(!r.name) return; if(L.some(function(x){ return x&&x.name===r.name&&x.n===r.n; })) return; var o=document.createElement('option'); o.value=String(j); o.textContent=pLabel(r); si.appendChild(o); }); });
}
$('size').oninput=function(){ var v=+this.value; change(function(s){ s.size=v; },true); };
$('rotar').onchange=function(){ var v=this.checked; change(function(s){ s.rotar=v; }); };
$('bigAuto').onchange=function(){ var v=this.checked; change(function(s){ s.bigAuto=v; }); };
document.querySelectorAll('.tabs button').forEach(function(b){ b.onclick=function(){ document.body.dataset.tab=b.dataset.t; document.querySelectorAll('.tabs button').forEach(function(x){ x.classList.toggle('sel',x===b); }); window.scrollTo(0,0); }; });

// ---------- render ----------
$('btnPin').onclick=function(){ var o=$('pinOld').value.trim(), n=$('pinNew').value.trim(), m=$('pinMsg');
  if(!/^\d{4,8}$/.test(n)){ m.textContent='El PIN nuevo debe tener de 4 a 8 números.'; return; }
  api('/api/state',{op:'setpin',pin:o,newPin:n}).then(function(j){ if(j.ok){ pin=n; localStorage.setItem(PINKEY,n); $('pinOld').value=''; $('pinNew').value=''; m.textContent='Listo. Usa el PIN nuevo en tus otros aparatos.'; } else m.textContent=j.error||'No se pudo cambiar.'; }).catch(function(){ m.textContent='No hay conexión.'; }); };
function setVal(el,v){ if(document.activeElement!==el && el.value!==String(v)) el.value=v; }
function thumb(src,on,label,fn){ var b=document.createElement('button'); b.type='button'; b.className='thumb'+(on?' on':'')+(src?'':' txt'); b.setAttribute('aria-pressed',on?'true':'false'); b.setAttribute('aria-label',label);
  if(src){ var i=new Image(); i.src=src; i.alt=''; b.appendChild(i); } else b.textContent=label; b.onclick=fn; return b; }
function renderLogos(){
  var cp=$('centerPick'), bp=$('bigPick'); cp.innerHTML=''; bp.innerHTML='';
  cp.appendChild(thumb('/img/escudo.webp',S.center==='vk','Escudo VolleyKidsPR',function(){ change(function(s){ s.center='vk'; }); }));
  bp.appendChild(thumb('/img/logo-completo.webp',S.bigSel==='vk','Logo completo VolleyKidsPR',function(){ change(function(s){ s.bigSel='vk'; s.rotar=false; }); }));
  (assets.sponsors||[]).forEach(function(src,i){ var k='sp'+i;
    cp.appendChild(thumb(src,S.center===k,'Logo '+(i+1),function(){ change(function(s){ s.center=k; }); }));
    bp.appendChild(thumb(src,S.bigSel===k,'Logo '+(i+1),function(){ change(function(s){ s.bigSel=k; s.rotar=false; }); }));
  });
  cp.appendChild(thumb('',S.center==='none','Sin logo',function(){ change(function(s){ s.center='none'; }); }));
  [['lgA','home'],['lgB','away']].forEach(function(p){ var el=$(p[0]); el.innerHTML=''; if(assets[p[1]]){ var i=new Image(); i.src=assets[p[1]]; i.alt=''; el.appendChild(i); el.classList.remove('txt'); } else { el.textContent='Sin logo'; el.classList.add('txt'); } });
}
function render(){
  var a=S.a, b=S.b;
  $('tA').textContent=a.corto||a.name; $('tB').textContent=b.corto||b.name;
  $('srvA').textContent=a.corto||'Local'; $('srvB').textContent=b.corto||'Visitante';
  $('pA').textContent=S.pa; $('pB').textContent=S.pb; $('sA').textContent=S.sa; $('sB').textContent=S.sb; $('nSet').textContent=S.set;
  $('cardA').classList.toggle('srv',S.serve==='a'); $('cardB').classList.toggle('srv',S.serve==='b');
  $('srvA').classList.toggle('sel',S.serve==='a'); $('srvB').classList.toggle('sel',S.serve==='b');
  $('btnBig').textContent=S.big?'Quitar logo grande':'Mostrar logo grande';
  $('btnSolo').textContent=S.soloBig?'Volver a mostrar el marcador':'Solo logo grande (quitar marcador)'; $('btnSolo').classList.toggle('sel',!!S.soloBig);
  $('btnVis').textContent=S.visible?'Ocultar overlay':'Mostrar overlay';
  var inList=ALL_T.indexOf(S.torneo)>=0; setVal($('torneo'),inList?S.torneo:'Otro torneo'); $('torneoOtro').hidden=inList; if(!inList) setVal($('torneoOtro'),S.torneo);
  var inCat=CATS.indexOf(S.cat)>=0 && S.cat!=='Otra categoría'; setVal($('cat'),inCat?S.cat:'Otra categoría'); $('catOtro').hidden=inCat; if(!inCat) setVal($('catOtro'),S.cat);
  setVal($('rama'),S.rama); setVal($('cA'),a.corto); setVal($('cB'),b.corto);
  [['A',a],['B',b]].forEach(function(x){ var U=x[0], tm=x[1], sp=splitNum(tm.name), inC=ALL_C.indexOf(sp.base)>=0;
    setVal($('x'+U),sp.num);
    if(inC){ setVal($('e'+U),sp.base); $('n'+U).hidden=true; } else { setVal($('e'+U),'Otro equipo'); $('n'+U).hidden=false; setVal($('n'+U),sp.base); } });
  setVal($('size'),S.size); $('sizeV').textContent=S.size; $('rotar').checked=!!S.rotar; $('bigAuto').checked=!!S.bigAuto;
  ['A','B'].forEach(function(U){ var used=S['to'+U]||0, nm=(U==='A'?(S.a.corto||'local'):(S.b.corto||'visitante')); var b=$('toBtn'+U); b.textContent='Tiempo '+nm+' '; var sp=document.createElement('span'); sp.className='tos'; for(var i=0;i<2;i++){ var d=document.createElement('i'); if(i<used) d.className='used'; sp.appendChild(d); } b.appendChild(sp); });
  $('btnPre').classList.toggle('sel',S.screen==='pre'); $('btnFin').classList.toggle('sel',S.screen==='fin');
  $('btnPre').textContent=S.screen==='pre'?'Quitar "Empezamos pronto"':'Empezamos pronto'; $('btnFin').textContent=S.screen==='fin'?'Quitar pantalla FINAL':'Pantalla FINAL';
  setVal($('bestOf'),String(S.bestOf||3)); setVal($('hora'),S.hora||'');
  renderRoster('a'); renderRoster('b'); renderPly(); renderCourt();
  renderLogos();
}

// ---------- vista previa (se puede apagar) ----------
(function(){ var KEY='vkpr_vista_off', f=$('prev'), off=localStorage.getItem(KEY)==='1';
  function set(v){ off=v; try{ localStorage.setItem(KEY,v?'1':'0'); }catch(e){}
    if(v){ if(f.getAttribute('src')) f.removeAttribute('src'); } else if(!f.getAttribute('src')) f.setAttribute('src','/overlay-nuevo');
    $('prevOff').hidden=!v; $('btnPrev').textContent=v?'Prender la vista':'Apagar la vista (gasta menos)'; }
  set(off); $('btnPrev').onclick=function(){ set(!off); };
})();

// ---------- secciones que se esconden ----------
(function(){ var KEY='vkpr_cerrado', closed={}; try{ closed=JSON.parse(localStorage.getItem(KEY)||'{}'); }catch(e){}
  document.querySelectorAll('main section').forEach(function(sec){ var h=sec.querySelector(':scope > h2'); if(!h) return;
    var name=h.textContent.trim(); h.classList.add('tg'); h.setAttribute('role','button'); h.tabIndex=0;
    var ch=document.createElement('span'); ch.className='chev'; ch.setAttribute('aria-hidden','true'); ch.textContent='▼'; h.appendChild(ch);
    function set(c){ sec.classList.toggle('closed',c); h.setAttribute('aria-expanded',c?'false':'true'); if(c) closed[name]=1; else delete closed[name]; try{ localStorage.setItem(KEY,JSON.stringify(closed)); }catch(e){} }
    set(!!closed[name]);
    h.addEventListener('click',function(){ set(!sec.classList.contains('closed')); });
    h.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); set(!sec.classList.contains('closed')); } });
  });
})();

function start(){
  $('login').hidden=true; $('app').hidden=false; syncMsg('Conectando…');
  Promise.all([api('/api/estado-nuevo'),loadAssets(),loadClubLogos()]).then(function(r){ var j=r[0];
    if(j.ok&&j.state){ S=Object.assign(JSON.parse(JSON.stringify(DEF)),j.state); lastV=j.state.v; render(); syncMsg('En vivo ✓');  [['a','home'],['b','away']].forEach(function(p){ var n=splitNum(S[p[0]].name).base; if(assets[p[1]] && n && !clubLogos[n]) saveClubLogo(n,assets[p[1]]); }); }
    else { render(); save(); }
  }).catch(function(){ render(); syncMsg('Sin conexión',true); });
  setInterval(pull,2000);
}
checkHasPin().then(function(j){ if(!j) return; if(pin && !needPin){ tryLogin(pin).then(function(ok){ ok?start():showLogin(); }); } else showLogin(); }).catch(function(){ showLogin('No hay conexión.'); });
