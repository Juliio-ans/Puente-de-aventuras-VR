import * as THREE from 'three';

// EXPANSIÓN DEL JUEGO: actividades virtuales no violentas, parque y NPC.
// Conserva el puente, HDR, música, balizas, mandos WebXR y mecánicas anteriores.
export function instalarExpansion({escena,jugador,seleccionables,obstaculos,mate,sonido,mensaje}) {
  const estado={puntos:0,cristales:0,parkour:0,dianas:0,npc:0,
    reflejosMejor:0,reflejosActual:0,reflejosTiempo:0,reflejosActivo:false};
  const recompensas=new Set();
  const cristales=[];
  const plataformas=[];
  const dianas=[];
  const npcs=[];
  const efectos=[];
  const t=new THREE.Vector3();
  const material=(c,em=0)=>new THREE.MeshStandardMaterial({color:c,roughness:.62,metalness:.08,emissive:c,emissiveIntensity:em});
  const piedra=mate(0xb7ad9c,.94), madera=mate(0x8f6450,.83), verdor=mate(0x41775c,.95);
  const oro=material(0xffca73,.12), blanco=material(0xffefcf,.1);
  const woodBark=mate(0x745b48,1);

  // Superficies pintadas con textura de ladrillo y piedra: menos apariencia de plástico.
  function texturaProcedural(tipo) {
    const lienzo=document.createElement('canvas');
    lienzo.width=lienzo.height=512;
    const c=lienzo.getContext('2d');
    c.fillStyle=tipo==='ladrillo'?'#a3a3a0':'#a9adaf';
    c.fillRect(0,0,512,512);
    let semilla=12345;
    const azar=()=>((semilla=(1664525*semilla+1013904223)>>>0)/4294967296);
    if(tipo==='ladrillo'){
      c.fillStyle='#5b6465';c.fillRect(0,0,512,512);
      const h=54,w=110;
      for(let fila=0;fila<=10;fila++){
        for(let col=-1;col<7;col++){
          const x=col*w+(fila%2)*w/2+4,y=fila*h+3;
          const claro=Math.floor(194+azar()*30);
          c.fillStyle=`rgb(${claro},${claro-4},${claro-7})`;
          c.fillRect(x,y,w-7,h-7);
        }
      }
    }else{
      c.fillStyle='#777f82';c.fillRect(0,0,512,512);
      for(let y=0;y<512;y+=86){
        for(let x=0;x<512;x+=100){
          const claro=Math.floor(153+azar()*38);
          c.fillStyle=`rgb(${claro},${claro+4},${claro+5})`;
          c.fillRect(x+3+(y%172?49:0),y+4,94,78);
        }
      }
    }
    // Grano fino sin repetición visual evidente.
    for(let i=0;i<15500;i++){
      const v=azar()>.5 ? 255 : 15;
      c.fillStyle=`rgba(${v},${v},${v},.045)`;
      c.fillRect(azar()*512,azar()*512,1+azar()*3,1+azar()*3);
    }
    const tex=new THREE.CanvasTexture(lienzo);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.anisotropy=4;
    return tex;
  }
  const ladrillo=texturaProcedural('ladrillo');
  const piedraCamino=texturaProcedural('piedra');
  function muro(c){return new THREE.MeshStandardMaterial({
    color:c,map:ladrillo,bumpMap:ladrillo,bumpScale:.022,roughness:.94,metalness:0
  });}
  let refrescarMarcador3D=()=>{};
  const ui={
    puntos:document.getElementById('score'),
    cristales:document.getElementById('cristales'),
    parkour:document.getElementById('parkour'),
    dianas:document.getElementById('dianas'),
    npc:document.getElementById('npc'),
    reflejos:document.getElementById('reflejos'),
    reflejosTiempo:document.getElementById('reflejos-tiempo'),
    progreso:document.getElementById('progreso'),
  };
  function refrescar() {
    ui.puntos.textContent=estado.puntos.toLocaleString('es-MX');
    ui.cristales.textContent=`${estado.cristales}/12`;
    ui.parkour.textContent=`${estado.parkour}/6`;
    ui.dianas.textContent=`${estado.dianas}/6`;
    ui.npc.textContent=`${estado.npc}/4`;
    ui.reflejos.textContent=`${estado.reflejosMejor} récord`;
    ui.reflejosTiempo.textContent=estado.reflejosActivo
      ? `⚡ Reflejos: ${estado.reflejosActual} aciertos · ${Math.ceil(estado.reflejosTiempo)} s`
      : '⚡ Reflejos: inicia la ronda en la zona naranja';
    const completos=[estado.cristales===12,estado.parkour===6,estado.dianas===6,estado.reflejosMejor>=10];
    ui.progreso.textContent=completos.every(Boolean) ? '¡Reto maestro completado! Explora el puente y busca las balizas.' :
      `Misiones terminadas: ${completos.filter(Boolean).length}/4`;
    refrescarMarcador3D();
  }
  function premiar(clave,cantidad,descripcion) {
    if(recompensas.has(clave)) return false;
    recompensas.add(clave);
    estado.puntos+=cantidad;
    mensaje.textContent=`+${cantidad} puntos · ${descripcion}`;
    sonido(cantidad>=100 ? 1040 : 810,.20);
    refrescar();
    return true;
  }
  // Este reto se puede repetir; solo los premios de completar misiones son únicos.
  function sumarPuntos(cantidad,descripcion) {
    estado.puntos+=cantidad;
    mensaje.textContent=`+${cantidad} puntos · ${descripcion}`;
    sonido(cantidad>25 ? 1050 : 780,.10);
    refrescar();
  }
  function objeto(geo,mat,x,y,z,parent=escena) {
    const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);
    return m;
  }
  function caja(x,y,z,sx,sy,sz,mat,collision=false,shadow=false) {
    const m=objeto(new THREE.BoxGeometry(sx,sy,sz),mat,x,y,z);
    m.castShadow=shadow;m.receiveShadow=true;
    if(collision) obstaculos.push({x,z,mx:sx/2,mz:sz/2});
    return m;
  }
  function cilindro(r1,r2,h,x,y,z,mat,sides=10) {
    const m=objeto(new THREE.CylinderGeometry(r1,r2,h,sides),mat,x,y,z);
    m.castShadow=true;return m;
  }
  function esfera(rad,x,y,z,mat,sides=12) {
    return objeto(new THREE.SphereGeometry(rad,sides,9),mat,x,y,z);
  }
  function sueloPatch(x,z,w,d,color,altura=.02){
    const textura=piedraCamino.clone();
    textura.needsUpdate=true;
    textura.repeat.set(Math.max(1,w/5),Math.max(1,d/5));
    const mat=new THREE.MeshStandardMaterial({map:textura,color,roughness:.98,metalness:0});
    const m=objeto(new THREE.PlaneGeometry(w,d),mat,x,altura,z);
    m.rotation.x=-Math.PI/2;m.receiveShadow=true;return m;
  }
  function etiqueta(texto,{sub='',width=5,height=1.5,color='#e0aa6f',x=0,y=3,z=0,rot=0,align='center'}={}) {
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=300;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#102739';ctx.fillRect(0,0,1024,300);
    ctx.strokeStyle=color;ctx.lineWidth=22;ctx.strokeRect(12,12,1000,276);
    ctx.fillStyle='#fff0d2';ctx.textAlign=align;ctx.font='bold 76px Arial';
    const anchor=align==='center'?512:55;
    ctx.fillText(texto,anchor,126,955);
    if(sub) {ctx.fillStyle='#bce4ec';ctx.font='bold 44px Arial';ctx.fillText(sub,anchor,214,960);}
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    const mesh=objeto(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}),x,y,z);
    mesh.rotation.y=rot;return mesh;
  }
  function letreroColumnas(x,z,ancho=4,alto=2.5) {
    for(const dx of [-ancho/2,ancho/2]) cilindro(.095,.12,alto,x+dx,alto/2,z,madera,8);
  }
  function letrero(titulo,sub,x,z,{ancho=6,alto=2.3,rot=0,oro='#dca877'}={}) {
    letreroColumnas(x,z,ancho-.4,alto+1);
    return etiqueta(titulo,{sub,width:ancho,height:1.25,x,y:alto+1.05,z,rot,color:oro});
  }

  // Caminos y plazas sobre el suelo original del puente.
  sueloPatch(0,0,9,107,0x78848a,.024);
  sueloPatch(0,24,23,17,0x889294,.03);
  sueloPatch(0,-25,24,17,0x8b9296,.03);
  sueloPatch(-31,16,21,35,0x476a52,.025);
  sueloPatch(34,12,27,36,0x526d69,.027);
  sueloPatch(0,12,109,6,0x65777a,.034);
  sueloPatch(0,-34,105,5,0x6b7776,.028);
  for(let z=-49;z<50;z+=7) {
    caja(0,.055,z,.1,.015,2.2,oro);
  }
  for(let x=-52;x<=52;x+=9) {
    caja(x,.05,12,2.3,.014,.08,blanco);
  }

  // Estructuras estilizadas tipo "mini juego" con pocos polígonos para Quest.
  function edificio(x,z,w,d,h,c,tejado) {
    caja(x,h/2,z,w,h,d,muro(c),true,true);
    const techo=mate(tejado,.91);
    const roof=objeto(new THREE.ConeGeometry(Math.max(w,d)*.81,1.85,4),techo,x,h+.89,z);
    roof.rotation.y=Math.PI/4;roof.castShadow=true;
    // Aleros, zócalo y cornisas dan volumen a las fachadas.
    caja(x,h+.04,z,w+.45,.22,d+.45,techo);
    caja(x,.23,z+d/2+.12,w+.25,.46,.24,mate(0x575e64,.92));
    const marco=mate(0x2a3640,.58,.14);
    const vidrio=new THREE.MeshStandardMaterial({color:0x668e9c,roughness:.23,metalness:.22,emissive:0x263943,emissiveIntensity:.20});
    for(let piso=0;piso<2;piso++){
      for(const j of [-1,1]){
        const px=x+j*w*.28, py=2.1+piso*2.14, pz=z+d/2+.095;
        caja(px,py,pz,.94,1.28,.10,marco);
        caja(px,py,pz+.07,.74,1.07,.04,vidrio);
        caja(px,py,pz+.101,.06,1.07,.04,marco);
        caja(px,py,pz+.12,.83,.09,.14,marco);
        caja(px,py-.69,pz+.12,1.13,.13,.30,piedra);
      }
    }
    caja(x,h*.22,z+d/2+.125,1.62,h*.44,.13,madera);
    caja(x+.54,h*.24,z+d/2+.25,.13,.13,.14,oro);
    // Dos farolillos y una visera de comercio sobre la puerta.
    caja(x,Math.min(h-1.2,h*.48),z+d/2+.45,2.65,.21,.81,techo);
    for(const dx of [-1.65,1.65]){
      esfera(.15,x+dx,2.6,z+d/2+.22,material(0xffcf89,.8));
    }
  }
  edificio(-18,-32,11,10,6.2,0xc99b7c,0x43677a);
  edificio(17,-34,12,11,7.2,0x9dacc3,0x8a5b60);
  edificio(-18,36,10,8,5.6,0xaab6a1,0x5b7d67);
  edificio(18,39,11,8,6.5,0xd6b58a,0x8c5e48);
  edificio(-43,-46,11,9,6,0xb6a5aa,0x6e6c96);
  edificio(43,-45,11,9,6,0x879f98,0x527780);

  function arbol(x,z,scale=1) {
    cilindro(.22*scale,.34*scale,2.65*scale,x,1.3*scale,z,woodBark,9);
    // Copas facetadas y mate, con distintas tonalidades en lugar de bolas brillantes.
    const tintes=[0x3a674e,0x4e7853,0x587c55,0x37634d];
    const racimos=[[-.58,3.24,.05,1.19],[.67,3.39,-.16,1.12],[.04,4.16,.13,1.32],[-.32,3.60,.55,.8]];
    racimos.forEach(([dx,y,dz,r],i)=>{
      const hoja=objeto(new THREE.IcosahedronGeometry(r*scale,1),mate(tintes[(i+Math.round(x+z))&3],1),
        x+dx*scale,y*scale,z+dz*scale);
      hoja.castShadow=true;
    });
    obstaculos.push({x,z,mx:.36*scale,mz:.36*scale});
  }
  const arboles=[[-48,37],[-42,28],[-48,13],[-48,-1],[-49,-23],[-50,-37],[-28,44],[-12,47],[29,44],[49,37],[48,25],[50,0],[49,-19],[49,-37],[30,-48],[0,-50],[-29,-48],[-12,-51],[12,-51]];
  arboles.forEach(([x,z],i)=>arbol(x,z,.85+(i%3)*.13));
  for(const [x,z] of [[-17,17],[-17,12],[-17,-7],[17,18],[18,-6],[11,-25],[-11,-25]]) {
    cilindro(.82,.9,.3,x,.16,z,material(0x666e74),10);
    esfera(.9,x,.85,z,material(0x3b775a),10).scale.set(1,.85,1);
  }
  // Puerta de bienvenida con un arco y banderas suaves.
  for(const x of [-6,6]) caja(x,2.8,35,.7,5.6,.7,mate(0x426479),true);
  caja(0,5.8,35,13.0,.75,.85,oro);
  etiqueta('PUENTE AVENTURA VR',{sub:'Explora · salta · descubre',width:10.7,height:1.65,x:0,y:7.0,z:35.55,color:'#d6b071'});
  for(const x of [-5.8,5.8]) {
    const band= objeto(new THREE.ConeGeometry(.8,1.5,3),material(x<0 ? 0x6cb6db:0xe6aa73),x,5.25,34.5);
    band.rotation.z=x<0 ? -.4 : .4;
  }

  // Parque de salto de plataformas. Se visita en orden para ganar puntos.
  letrero('ISLAS DEL SALTO','6 plataformas · +45 cada una',-33,28,{ancho:8,oro:'#92e8ca'});
  const ruta=[[-34,22,.55],[-31.8,19.1,.72],[-34,16.2,.89],[-31.8,13.3,1.06],[-34,10.4,1.18],[-31.8,7.5,1.14]];
  ruta.forEach(([x,z,altura],i)=>{
    const grupo=new THREE.Group();grupo.position.set(x,0,z);escena.add(grupo);
    const base=new THREE.Mesh(new THREE.BoxGeometry(2.9,altura,2.9),mate(0x416779,.65,.12));
    base.position.y=altura/2;base.receiveShadow=base.castShadow=true;grupo.add(base);
    const arriba=new THREE.Mesh(new THREE.BoxGeometry(3,.12,3),material(i%2 ? 0x8bd1df:0xf3cb86,.2));
    arriba.position.y=altura+.065;grupo.add(arriba);
    const borde=new THREE.Mesh(new THREE.BoxGeometry(3.12,.07,3.12),material(0x294e65,.3));
    borde.position.y=altura+.016;grupo.add(borde);
    const marca=esfera(.18,x,altura+.34,z,material(0xffeea9,1),10);
    plataformas.push({x,z,h:altura,w:1.45,d:1.45,marca,arriba,visitada:false,i});
  });
  cilindro(1.6,1.8,.5,-31.8,.25,3.2,material(0xe4ad4b,.6),16);
  etiqueta('META',{width:3,height:.85,x:-31.8,y:2.7,z:3.2,color:'#ffdf8d'});
  function alturaDebajo(x,z,y=0) {
    let mejor=0;
    for(const p of plataformas) {
      if(Math.abs(x-p.x)<=p.w+.08 && Math.abs(z-p.z)<=p.d+.08 && y>=p.h-.20) {
        mejor=Math.max(mejor,p.h+.12);
      }
    }
    return mejor;
  }
  function aterrizaje(x,z,anterior,siguiente) {
    let altura=0,plataforma=null;
    for(const p of plataformas) {
      const arriba=p.h+.12;
      if(Math.abs(x-p.x)<p.w+.09 && Math.abs(z-p.z)<p.d+.09 && anterior>=arriba-.10 && siguiente<=arriba) {
        if(arriba>altura){altura=arriba;plataforma=p;}
      }
    }
    return {altura,plataforma};
  }
  function pisar(p) {
    if(p.visitada)return;
    if(p.i!==estado.parkour) {
      mensaje.textContent='Parkour: pisa las plataformas en orden, de la 1 a la 6.';
      return;
    }
    p.visitada=true;estado.parkour++;
    p.arriba.material.color.setHex(0x85ecad);
    p.marca.material.emissiveIntensity=.1;
    premiar(`parkour-${p.i}`,45,`Plataforma ${estado.parkour}/6 completada`);
    if(estado.parkour===6) premiar('parkour-final',200,'¡Circuito de parkour completado!');
  }

  // Puntería no violenta: acierta a discos luminosos apuntando y pulsando F/gatillo.
  letrero('DIANAS DE LUZ','Apunta y activa 6 discos · +55',34,29,{ancho:9,oro:'#80d8ff'});
  const soporte=mate(0x3d6379,.72);
  const colors=[0x70e5ef,0xffcf78,0xdab0ff,0x94f8ae,0xfa9f9a,0x9ed0ff];
  const coord=[[37,22],[43,18],[37,14],[43,10],[37,6],[43,2]];
  coord.forEach(([x,z],i)=>{
    const g=new THREE.Group();g.position.set(x,2.0,z);g.rotation.y=-Math.PI/2;escena.add(g);
    const pie=new THREE.Mesh(new THREE.CylinderGeometry(.08,.15,3.7,8),soporte);
    pie.position.set(0,-.05,-.18);g.add(pie);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.84,.14,10,30),material(colors[i],.65));g.add(ring);
    const disco=new THREE.Mesh(new THREE.CircleGeometry(.67,28),new THREE.MeshBasicMaterial({color:colors[i],side:THREE.DoubleSide,transparent:true,opacity:.64}));
    disco.position.z=.02;g.add(disco);
    const centro=new THREE.Mesh(new THREE.IcosahedronGeometry(.28,1),material(0xffffff,.55));centro.position.z=.10;g.add(centro);
    const d={g,ring,disco,centro,visitada:false,i,x,z};
    for(const m of [ring,disco,centro]){m.userData.interaccion={tipo:'diana',objeto:d};seleccionables.push(m);}
    dianas.push(d);
  });
  function acertar(d) {
    if(!d || d.visitada)return;
    d.visitada=true;estado.dianas++;
    d.ring.material.color.setHex(0x83ffb7);
    d.disco.material.color.setHex(0x2cb975);
    d.centro.material.emissiveIntensity=1.6;
    premiar(`diana-${d.i}`,55,`Diana luminosa ${estado.dianas}/6`);
    const puff=new THREE.Mesh(new THREE.SphereGeometry(.32,10,8),new THREE.MeshBasicMaterial({color:0xa5ffdb,transparent:true,opacity:.65,depthWrite:false}));
    d.g.add(puff);puff.position.z=.2;efectos.push({mesh:puff,vida:.7});
    if(estado.dianas===6) premiar('dianas-final',150,'¡Todas las dianas iluminadas!');
  }

  // REFLEJOS EXPRESS: minijuego repetible de tocar blancos luminosos a contrarreloj.
  // Solo uno de cinco objetivos está activo. No se dispara nada ni se daña a NPC.
  letrero('REFLEJOS EXPRESS','30 SEG · TOCA EL OBJETIVO ILUMINADO',35,-11,{ancho:13,alto:2.9,oro:'#ffcf83'});
  sueloPatch(36,-24,25,20,0x9a8e80,.045);
  const reflejos={activo:false,tiempo:0,aciertos:0,racha:0,indice:-1,restante:0,cambiador:0};
  const blancos=[];
  const mateApagado=mate(0x405b6b,.74,.18);
  const mateActivo=new THREE.MeshStandardMaterial({color:0xffe7a5,roughness:.28,metalness:.2,emissive:0xffa735,emissiveIntensity:2.5});
  const mateListo=mate(0x7db9c5,.6,.12);
  const luzBlanco=new THREE.PointLight(0xffb352,0,5,1.7);
  escena.add(luzBlanco);
  const colPos=[29.5,32.8,36.1,39.4,42.7];
  colPos.forEach((x,i)=>{
    const z=-28;
    cilindro(.28,.38,.45,x,.23,z,mate(0x404b54,.9));
    cilindro(.11,.14,1.65,x,1.11,z,soporte,12);
    const cuerpo=new THREE.Mesh(new THREE.IcosahedronGeometry(.57,2),mateApagado);
    cuerpo.position.set(x,2.22,z);escena.add(cuerpo);cuerpo.castShadow=true;
    const aro=new THREE.Mesh(new THREE.TorusGeometry(.76,.095,10,32),mateListo);
    aro.position.set(x,2.22,z);escena.add(aro);
    // El aro también es seleccionable: mejora la precisión con el gatillo en VR.
    const info={i,x,z,cuerpo,aro};
    for(const m of [cuerpo,aro]){m.userData.interaccion={tipo:'reflejo',objeto:info};seleccionables.push(m);}
    blancos.push(info);
    caja(x,.12,-30.2,2.3,.14,.32,soporte);
  });
  const baseInicio=cilindro(.75,.85,1.10,26.5,.55,-19.3,soporte,12);
  const luzInicio=new THREE.Mesh(new THREE.BoxGeometry(2.35,.82,.12),
    new THREE.MeshStandardMaterial({color:0x286b75,emissive:0x176679,emissiveIntensity:.8,roughness:.35}));
  luzInicio.position.set(26.5,1.66,-19.3);escena.add(luzInicio);
  luzInicio.userData.interaccion={tipo:'reflejosInicio'};seleccionables.push(luzInicio);
  const cartelInicio=etiqueta('INICIAR RONDA',{sub:'F O GATILLO',width:2.2,height:.7,x:26.5,y:1.65,z:-19.23,color:'#ffe2a0'});
  // Los carteles son transparentes para el rayo: la colisión corresponde al botón.
  const relojLienzo=document.createElement('canvas');relojLienzo.width=768;relojLienzo.height=280;
  const relojCtx=relojLienzo.getContext('2d');
  const relojTextura=new THREE.CanvasTexture(relojLienzo);relojTextura.colorSpace=THREE.SRGBColorSpace;
  const relojPanel=objeto(new THREE.PlaneGeometry(5.4,1.94),
    new THREE.MeshBasicMaterial({map:relojTextura,side:THREE.DoubleSide}),36.1,4.35,-29.3);
  let ultimoReloj='';
  function actualizarPanelReflejos() {
    const titulo=reflejos.activo?'RONDA EN CURSO':(reflejos.tiempo===0?'REFLEJOS EXPRESS':'RONDA TERMINADA');
    const info=reflejos.activo ? `${Math.ceil(reflejos.restante)}s   |   ${reflejos.aciertos} ACIERTOS`:
      `RECORD: ${estado.reflejosMejor}   |   F O GATILLO`;
    const firma=`${titulo}|${info}`;
    if(firma===ultimoReloj)return;
    ultimoReloj=firma;
    relojCtx.fillStyle='#162b3b';relojCtx.fillRect(0,0,768,280);
    relojCtx.strokeStyle='#f5cb8d';relojCtx.lineWidth=13;relojCtx.strokeRect(10,10,748,260);
    relojCtx.textAlign='center';relojCtx.fillStyle='#ffc77f';
    relojCtx.font='bold 59px Arial';relojCtx.fillText(titulo,384,104);
    relojCtx.fillStyle='#e1f8f7';relojCtx.font='bold 47px Arial';relojCtx.fillText(info,384,208);
    relojTextura.needsUpdate=true;
  }
  function activarSiguienteBlanco() {
    const anterior=reflejos.indice;
    let nuevo=Math.floor(Math.random()*blancos.length);
    if(nuevo===anterior)nuevo=(nuevo+1+Math.floor(Math.random()*(blancos.length-1)))%blancos.length;
    reflejos.indice=nuevo;
    reflejos.cambiador=2.2; // Cambia si no se toca en 2.2 s.
    blancos.forEach((b,i)=>{
      b.cuerpo.material=i===nuevo ? mateActivo : mateApagado;
      b.aro.material=i===nuevo ? mateActivo : mateListo;
      b.cuerpo.scale.setScalar(i===nuevo?1.18:1);
    });
    luzBlanco.position.set(blancos[nuevo].x,2.22,blancos[nuevo].z+.4);
    luzBlanco.intensity=2.2;
  }
  function terminarReflejos() {
    reflejos.activo=false;reflejos.indice=-1;reflejos.restante=0;
    estado.reflejosActivo=false;estado.reflejosTiempo=0;
    blancos.forEach(b=>{b.cuerpo.material=mateApagado;b.aro.material=mateListo;b.cuerpo.scale.setScalar(1);});
    luzBlanco.intensity=0;
    mensaje.textContent=`Fin de Reflejos Express: ${reflejos.aciertos} aciertos. Récord: ${estado.reflejosMejor}. Pulsa INICIAR para repetir.`;
    actualizarPanelReflejos();refrescar();
  }
  function iniciarReflejos() {
    reflejos.activo=true;reflejos.tiempo=30;reflejos.restante=30;
    reflejos.aciertos=0;reflejos.racha=0;
    estado.reflejosActual=0;estado.reflejosTiempo=30;estado.reflejosActivo=true;
    mensaje.textContent='¡Reflejos Express! Toca rápido el objetivo dorado con F o gatillo.';
    activarSiguienteBlanco();actualizarPanelReflejos();refrescar();
    sonido(920,.20);
  }
  function tocarReflejo(blanco){
    if(!reflejos.activo){mensaje.textContent='Para jugar Reflejos Express apunta al botón INICIAR RONDA.';return;}
    if(!blanco || blanco.i!==reflejos.indice){
      reflejos.racha=0;mensaje.textContent='Busca el blanco amarillo iluminado.';return;
    }
    reflejos.aciertos++;reflejos.racha++;
    estado.reflejosActual=reflejos.aciertos;
    estado.reflejosMejor=Math.max(estado.reflejosMejor,reflejos.aciertos);
    const extra=reflejos.racha%3===0 ? 10:0;
    sumarPuntos(20+extra,`Reflejos ${reflejos.aciertos} aciertos${extra?' · combo +10':''}`);
    // Pequeño destello al acertar; se libera al terminar su animación.
    const destello=new THREE.Mesh(new THREE.RingGeometry(.27,.50,20),
      new THREE.MeshBasicMaterial({color:0xffecad,transparent:true,opacity:.85,depthWrite:false,side:THREE.DoubleSide}));
    destello.position.set(blanco.x,2.22,blanco.z+.59);
    escena.add(destello);efectos.push({mesh:destello,vida:.7});
    if(estado.reflejosMejor>=10)premiar('reflejos-reto',150,'¡Superaste 10 reflejos! Misión completada');
    activarSiguienteBlanco();actualizarPanelReflejos();
  }
  actualizarPanelReflejos();

  // Cristales coleccionables. No requieren hacer clic: basta pasar cerca.
  const coordsCristal=[[-6,30],[8,26],[10,16],[-13,6],[-22,3],[-24,-12],[-6,-22],[9,-31],[-18,-39],[17,-45],[28,-15],[30,32]];
  coordsCristal.forEach(([x,z],i)=>{
    const m=new THREE.Mesh(new THREE.OctahedronGeometry(.43,0),material([0x7ce3ee,0xfdc982,0xd7a4ff][i%3],1.2));
    m.position.set(x,1.1,z);m.castShadow=true;escena.add(m);
    const aro=new THREE.Mesh(new THREE.TorusGeometry(.62,.045,7,26),new THREE.MeshBasicMaterial({color:0xffe7ad}));
    aro.position.set(x,.62,z);aro.rotation.x=-Math.PI/2;escena.add(aro);
    cristales.push({x,z,i,m,aro,cogido:false});
  });

  // NPCs estilizados tipo bloques, con caminata y diálogo interactivo.
  function npc(x,z,color,nombre,texto,i) {
    const g=new THREE.Group();g.position.set(x,0,z);escena.add(g);
    const mCuerpo=mate(color,.8);const piel=mate(0xefbd97,.9);
    const torso=new THREE.Mesh(new THREE.CylinderGeometry(.42,.49,1.05,12),mCuerpo);
    torso.position.y=1.42;g.add(torso);
    const cabeza=new THREE.Mesh(new THREE.SphereGeometry(.40,16,12),piel);
    cabeza.position.y=2.32;g.add(cabeza);
    const pelo=new THREE.Mesh(new THREE.SphereGeometry(.405,16,8,0,Math.PI*2,0,Math.PI*.38),mate(i%2 ? 0x4f322a : 0x273953,.96));pelo.position.y=2.32;g.add(pelo);
    const ojo=material(0x172b39,.3);
    for(const dx of [-.15,.15]) {
      const eye=new THREE.Mesh(new THREE.SphereGeometry(.048,8,7),ojo);
      eye.position.set(dx,2.39,.358);g.add(eye);
    }
    const sonrisa=new THREE.Mesh(new THREE.TorusGeometry(.10,.018,5,12,Math.PI),mate(0x805946));sonrisa.position.set(0,2.20,.372);g.add(sonrisa);
    const brazos=[],piernas=[];
    for(const dx of [-.56,.56]) {
      const brazo=new THREE.Group();brazo.position.set(dx,1.83,0);g.add(brazo);
      const parte=new THREE.Mesh(new THREE.CapsuleGeometry(.15,.62,4,9),mCuerpo);parte.position.y=-.43;brazo.add(parte);brazos.push(brazo);
    }
    for(const dx of [-.22,.22]) {
      const pierna=new THREE.Group();pierna.position.set(dx,.96,0);g.add(pierna);
      const parte=new THREE.Mesh(new THREE.CapsuleGeometry(.16,.65,4,9),mate(0x233c5c,.92));parte.position.y=-.47;pierna.add(parte);piernas.push(pierna);
    }
    const nombreCartel=etiqueta(nombre,{width:2.4,height:.60,x:0,y:3.35,z:0,color:'#7cd5cb'});
    g.add(nombreCartel);nombreCartel.position.set(0,3.3,0); // El rótulo está en coords locales.
    for(const m of [cabeza,torso]) {m.userData.interaccion={tipo:'npc',objeto:null};seleccionables.push(m);}
    const data={g,cabeza,torso,brazos,piernas,nombre,texto,i,origen:new THREE.Vector3(x,0,z),dialogo:false,angulo:i*1.5};
    cabeza.userData.interaccion.objeto=data;torso.userData.interaccion.objeto=data;
    npcs.push(data);
  }
  npc(-8,-20,0x4d9cbb,'LUZ','¡Prueba las 6 plataformas del salto!',0);
  npc(9,-19,0xb97d9f,'NOVA','Las dianas de luz dan muchos puntos.',1);
  npc(-3,-38,0x7cae6d,'AXEL','Busca cristales por toda la plaza.',2);
  npc(17,25,0xd4a85a,'MIA','Las farolas también dan puntos.',3);
  function conversar(n) {
    if(!n)return;
    mensaje.textContent=`${n.nombre}: ${n.texto}`;
    if(!n.dialogo){n.dialogo=true;estado.npc++;premiar(`npc-${n.i}`,30,`Conociste a ${n.nombre}. ${n.texto}`);}
  }

  // Zona central de controles VR visible dentro del mundo, además del panel existente.
  caja(-1.5,.33,45,13,.65,6,mate(0x425e6a));
  etiqueta('COMO JUGAR',{sub:'WASD andar  |  SHIFT correr  |  ESPACIO saltar  |  F usar',width:10.8,height:1.65,x:-.8,y:3.9,z:41.9,color:'#9cdde4'});
  etiqueta('META QUEST 3',{sub:'A/X salto  |  AGARRE correr  |  B/Y musica  |  Gatillo usar',width:10.8,height:1.65,x:-.8,y:2.15,z:41.9,color:'#efcf9b'});
  etiqueta('4 MISIONES + 5 BALIZAS',{sub:'Cristales  ·  Parkour  ·  Dianas  ·  Reflejos',width:9,height:1.28,x:0,y:4.2,z:28,color:'#b5e9af'});
  for(const [x,z,nombre,sub] of [[-35,-2,'META DEL SALTO','Consigue +200 puntos'],[31,-5,'ZONA DE PUNTERIA','Gatillo o F en las dianas'],[0,-44,'PASEO DE CRISTALES','Recogelos al caminar']]) {
    letrero(nombre,sub,x,z,{ancho:9,oro:'#9de4e4'});
  }
  // Marcador grande dentro del mundo: también se ve desde Meta Quest 3.
  const tablero=document.createElement('canvas');tablero.width=1024;tablero.height=640;
  const tablaCtx=tablero.getContext('2d');
  const mapaTabla=new THREE.CanvasTexture(tablero);mapaTabla.colorSpace=THREE.SRGBColorSpace;
  const tabla3D=objeto(new THREE.PlaneGeometry(6.0,3.6),new THREE.MeshBasicMaterial({map:mapaTabla,side:THREE.DoubleSide}),12,3.55,32);
  for(const x of [9.4,14.6]) cilindro(.13,.15,3.8,x,1.9,32.12,madera,8);
  refrescarMarcador3D=()=>{
    const ctx=tablaCtx;
    ctx.fillStyle='#102839';ctx.fillRect(0,0,1024,640);
    ctx.strokeStyle='#e5c388';ctx.lineWidth=19;ctx.strokeRect(12,12,1000,616);
    ctx.textAlign='center';ctx.fillStyle='#84e0d0';ctx.font='bold 62px Arial';ctx.fillText('TU AVENTURA',512,91);
    ctx.fillStyle='#ffe5aa';ctx.font='bold 114px Arial';ctx.fillText(`${estado.puntos} PTS`,512,226);
    ctx.fillStyle='#c9ecf0';ctx.font='bold 49px Arial';
    ctx.fillText(`CRISTALES  ${estado.cristales}/12`,512,338);
    ctx.fillText(`PARKOUR   ${estado.parkour}/6`,512,422);
    ctx.fillText(`DIANAS    ${estado.dianas}/6`,512,506);
    ctx.fillStyle='#9ae1c2';ctx.font='bold 32px Arial';ctx.fillText(`REFLEJOS   ${estado.reflejosMejor} RECORD`,512,573);
    mapaTabla.needsUpdate=true;
  };

  // Zonas de descanso y detalles.
  for(const [x,z] of [[-8,-27],[8,-27],[-8,3],[8,3],[0,-39]]) {
    const banco=caja(x,.65,z,2.8,.22,.65,madera);
    for(const dx of [-1,1]) caja(x+dx,.35,z,.14,.55,.56,mate(0x566272));
    obstaculos.push({x,z,mx:1.4,mz:.34});
  }
  // Banderines de color cerca de la zona de juego.
  for(let x=-49;x<=49;x+=7){
    const m=new THREE.Mesh(new THREE.ConeGeometry(.56,1.1,3),material(x%2 ? 0x7fc4bf : 0xf5c485));
    m.position.set(x,4.8,-3);m.rotation.z=.55;escena.add(m);
  }

  // Detalles de ambientación: fuente, bancas trabajadas y balizas de suelo discretas.
  const centroFuente={x:22,z:-5};
  cilindro(2.35,2.55,.46,centroFuente.x,.24,centroFuente.z,mate(0x8d9ca2,.95),24);
  cilindro(1.98,2.0,.12,centroFuente.x,.53,centroFuente.z,
    new THREE.MeshStandardMaterial({color:0x3f7f97,metalness:.18,roughness:.2}),24);
  cilindro(.48,.66,1.55,centroFuente.x,1.25,centroFuente.z,piedra,16);
  cilindro(.94,1.02,.18,centroFuente.x,2.02,centroFuente.z,piedra,20);
  const surtidor=esfera(.26,centroFuente.x,2.27,centroFuente.z,material(0xa0d7f3,.55),12);
  const anillosAgua=[];
  for(let i=0;i<3;i++){
    const anillo=objeto(new THREE.TorusGeometry(.78+i*.33,.018,5,40),
      new THREE.MeshBasicMaterial({color:0x97cbd9,transparent:true,opacity:.55,depthWrite:false}),
      centroFuente.x,.61,centroFuente.z);
    anillo.rotation.x=-Math.PI/2;
    anillosAgua.push(anillo);
  }
  // Remates de piedra y jardineras distribuidos sin bloquear las rutas principales.
  for(const [x,z] of [[-25,32],[25,32],[-25,-39],[25,-39]]){
    const basamento=cilindro(1.17,1.3,.48,x,.24,z,mate(0x687980,.95),12);
    cilindro(.89,.96,.61,x,.7,z,mate(0x665e54,.98),12);
    esfera(.71,x,1.34,z,mate(0x3a7653,1),12).scale.y=.73;
    for(let i=0;i<5;i++){
      const a=(i/5)*Math.PI*2;
      esfera(.17,x+Math.cos(a)*.53,1.65,z+Math.sin(a)*.53,material(i%2?0xe2bd8b:0xb2d8b8),8);
    }
  }

  function interaccion(dato) {
    if(!dato)return false;
    if(dato.tipo==='diana') {acertar(dato.objeto);return true;}
    if(dato.tipo==='npc') {conversar(dato.objeto);return true;}
    if(dato.tipo==='reflejosInicio') {iniciarReflejos();return true;}
    if(dato.tipo==='reflejo') {tocarReflejo(dato.objeto);return true;}
    return false;
  }
  let tiempo=0;
  function actualizar(dt,segundos) {
    tiempo+=dt;
    anillosAgua.forEach((a,i)=>{a.material.opacity=.32+.18*Math.sin(segundos*1.5+i);a.rotation.z+=dt*(i%2?-.20:.20);});
    surtidor.position.y=2.28+Math.sin(segundos*2)*.06;
    if(reflejos.activo){
      reflejos.restante=Math.max(0,reflejos.restante-dt);
      reflejos.cambiador-=dt;
      estado.reflejosTiempo=reflejos.restante;
      if(reflejos.restante<=0) terminarReflejos();
      else if(reflejos.cambiador<=0){reflejos.racha=0;activarSiguienteBlanco();}
      // Se redibuja el cartel de la zona solo al cambiar el segundo o los aciertos.
      actualizarPanelReflejos();
      if(Math.ceil(reflejos.restante)!==Math.ceil(reflejos.restante+dt))refrescar();
      for(const b of blancos){if(b.i===reflejos.indice){
        b.cuerpo.rotation.y+=dt*2;b.aro.rotation.z+=dt*.8;
        b.cuerpo.scale.setScalar(1.16+.09*Math.sin(segundos*10));
      }}
    }
    for(const c of cristales) {
      if(c.cogido) continue;
      c.m.rotation.y+=dt*1.25;
      c.m.position.y=1.1+Math.sin(segundos*2+c.i)*.15;
      if(Math.hypot(jugador.position.x-c.x,jugador.position.z-c.z)<1.35 && jugador.position.y<2.3) {
        c.cogido=true;c.m.visible=false;c.aro.visible=false;
        estado.cristales++;
        premiar(`cristal-${c.i}`,25,`Cristal recogido ${estado.cristales}/12`);
        if(estado.cristales===12) premiar('cristales-final',120,'¡Colección de cristales terminada!');
      }
    }
    for(const n of npcs) {
      const a=segundos*.28+n.angulo;
      n.g.position.x=n.origen.x+Math.cos(a)*2.2;
      n.g.position.z=n.origen.z+Math.sin(a)*2;
      n.g.rotation.y=-a+Math.PI/2;
      n.brazos[0].rotation.x=Math.sin(segundos*2.1+n.i)*.40;
      n.brazos[1].rotation.x=-n.brazos[0].rotation.x;
      n.piernas[0].rotation.x=-n.brazos[0].rotation.x;
      n.piernas[1].rotation.x=n.brazos[0].rotation.x;
      // Letrero orientado al jugador solo alrededor del eje vertical.
      const label=n.g.children.find(o=>o.isMesh && o.geometry?.type==='PlaneGeometry');
      if(label) label.rotation.y=-n.g.rotation.y+Math.atan2(jugador.position.x-n.g.position.x,jugador.position.z-n.g.position.z);
    }
    for(const d of dianas) {
      if(!d.visitada){d.centro.rotation.z+=dt*1.5;d.ring.rotation.z=Math.sin(segundos+d.i)*.11;}
    }
    for(let i=efectos.length-1;i>=0;i--){
      const f=efectos[i];f.vida-=dt;f.mesh.scale.setScalar(1+(.7-f.vida)*3);
      f.mesh.material.opacity=Math.max(0,f.vida/.7)*.65;
      if(f.vida<=0){f.mesh.parent.remove(f.mesh);f.mesh.geometry.dispose();f.mesh.material.dispose();efectos.splice(i,1);}
    }
  }
  refrescar();
  return {premiar,interaccion,actualizar,alturaDebajo,aterrizaje,pisar,estado,etiqueta};
}
