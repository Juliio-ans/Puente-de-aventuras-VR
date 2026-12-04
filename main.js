import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { instalarExpansion } from './expansion.js';
import { crearHUDVR } from './hud-vr.js';
import { accionesQuest } from './controles-xr.js';

// PRÁCTICA 3.7: Continuación en primera persona de Centinela del puente (3.4 y 3.5).
const TOTAL_BALIZAS = 5;
const LIMITE = 56; // Frontera invisible para impedir que el jugador salga.
const RADIO_JUGADOR = .62;
// El joystick izquierdo usa el eje horizontal local al CUERPO virtual,
// no la orientación instantánea de la cabeza: mirar a los lados no invierte controles.
// En el mando XR estándar: Y negativo = adelante; X positivo = derecha.
const FACTOR_AVANCE_VR = -1;
const FACTOR_LATERAL_VR = 1;
const VELOCIDAD_GIRO_VR = 0.82; // rad/s (aprox. 47°/s), giro progresivo.
const VELOCIDAD_CAMINAR_VR = 2.6;
const VELOCIDAD_CORRER_VR = 5.0; // Mantener el agarre lateral (squeeze).
const SUAVIZADO_CARRERA_VR = 4.8; // Evita arrancadas y frenazos bruscos en el visor.

const GRAVEDAD = 18;
const IMPULSO_SALTO = 6.6; // Salto moderado, especialmente en VR.

const HDR = 'assets/cedar_bridge_sunset_2k.hdr';

const mensaje = document.querySelector('#estado');
const marcador = document.querySelector('#puntos');
const marcadorChoques = document.querySelector('#choques');
const botonMusica = document.querySelector('#musica');
const audio = document.querySelector('#audio-fondo');
const campana = document.querySelector('#audio-chime');
const portada = document.querySelector('#portada');

const escena = new THREE.Scene();
escena.background = new THREE.Color(0x7796ab); // Color provisional hasta cargar el HDR.
escena.fog = new THREE.Fog(0xaebdc0, 75, 180); // Niebla gris clara, como en la práctica 3.5.

// Primera persona: la cámara representa los ojos de nuestro personaje.
const jugador = new THREE.Group();
jugador.position.set(0, 0, 48);
escena.add(jugador);
const camara = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .08, 240);
camara.position.set(0, 1.65, 0);
camara.rotation.x = -.035;
jugador.add(camara);

const render = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
render.setSize(innerWidth, innerHeight);
render.setPixelRatio(Math.min(devicePixelRatio, 1.45));
render.outputColorSpace = THREE.SRGBColorSpace;
render.toneMapping = THREE.ACESFilmicToneMapping;
render.toneMappingExposure = 1.15;
render.shadowMap.enabled = true;
render.shadowMap.type = THREE.PCFSoftShadowMap;
render.xr.enabled = true;
render.xr.setReferenceSpaceType('local-floor');
document.querySelector('#escena').appendChild(render.domElement);

const entrarVR = VRButton.createButton(render);
entrarVR.style.bottom = '120px';
entrarVR.style.zIndex = '20';
document.body.appendChild(entrarVR);

// Mismo escenario HDR del puente al atardecer utilizado en 3.4 y 3.5.
// Se usa como fondo VISIBLE y como iluminación ambiental para conservar la continuidad.
// La cúpula estrellada y la luna anteriores tapaban el HDR y se retiraron.
new RGBELoader().load(HDR, hdr => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  escena.background = hdr;
  escena.environment = hdr;
  console.log('Fondo HDR del puente cargado correctamente');
}, undefined, error => {
  console.error('No se pudo cargar el HDR del puente:', error);
  mensaje.textContent = 'No se pudo cargar el fondo HDR; revisa assets/cedar_bridge_sunset_2k.hdr';
});

// Iluminación cálida acorde con el HDR de atardecer de la práctica 3.5.
escena.add(new THREE.HemisphereLight(0xffdfb9, 0x254a6b, 1.35));
const luzAtardecer = new THREE.DirectionalLight(0xffd29a, 2.65);
luzAtardecer.position.set(-24, 38, -22);
luzAtardecer.castShadow = true;
luzAtardecer.shadow.mapSize.set(1536, 1536);
luzAtardecer.shadow.camera.left = luzAtardecer.shadow.camera.bottom = -53;
luzAtardecer.shadow.camera.right = luzAtardecer.shadow.camera.top = 53;
luzAtardecer.shadow.camera.far = 110;
escena.add(luzAtardecer);

const mate = (color, rugosidad=.8, metal=.08) => new THREE.MeshStandardMaterial({color,roughness:rugosidad,metalness:metal});

// Piso con textura: pasto oscuro, piedras y un camino de plaza urbana.
function texturaSuelo(colorFondo, verde) {
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const x=c.getContext('2d');
  x.fillStyle=colorFondo;
  x.fillRect(0,0,512,512);
  for(let i=0;i<6500;i++) {
    const px=(i*127)%512,py=(i*293)%512;
    x.fillStyle=verde ? (i%3===0 ? '#71936528' : '#172c211a') : (i%4===0 ? '#e8d9b027' : '#182c3a25');
    x.fillRect(px,py,(i%4)+1,(i%5)+2);
  }
  const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.repeat.set(19,19);
  return t;
}
const pasto = texturaSuelo('#2b4b32',true);
const adoquin = texturaSuelo('#68717b',false);
const suelo = new THREE.Mesh(new THREE.PlaneGeometry(118,118),
  new THREE.MeshStandardMaterial({map:pasto,roughness:1}));
suelo.rotation.x=-Math.PI/2;
suelo.receiveShadow=true;
escena.add(suelo);
const sendero = new THREE.Mesh(new THREE.PlaneGeometry(8,110),
  new THREE.MeshStandardMaterial({map:adoquin,roughness:.91}));
sendero.rotation.x=-Math.PI/2;
sendero.position.y=.012;
sendero.receiveShadow=true;
escena.add(sendero);
for(let z=-49;z<=49;z+=6) {
  const linea=new THREE.Mesh(new THREE.PlaneGeometry(.14,2.7),mate(0xdfd0b2));
  linea.rotation.x=-Math.PI/2;
  linea.position.set(0,.025,z);
  escena.add(linea);
}

// Obstáculos sólidos retomados de 3.5. Usan colisión circular contra cajas.
const obstaculos=[];
function agregarCaja(x,z,ancho=2.4,profundo=2.4,alto=1.6) {
  const grupo=new THREE.Group(); grupo.position.set(x,0,z);
  const caja=new THREE.Mesh(new THREE.BoxGeometry(ancho,alto,profundo),mate(0x6b5541,.85));
  caja.position.y=alto/2;
  caja.castShadow=caja.receiveShadow=true;
  grupo.add(caja);
  const borde=new THREE.Mesh(new THREE.BoxGeometry(ancho+.07,.1,profundo+.07),mate(0xb89a68));
  borde.position.y=alto-.05; grupo.add(borde);
  escena.add(grupo);
  obstaculos.push({x,z,mx:ancho/2,mz:profundo/2});
}
agregarCaja(-7,9);
agregarCaja(8,9);
agregarCaja(-7,-2);
agregarCaja(8,-3);
agregarCaja(-8,-14);
agregarCaja(9,-14);

// Farolas con interruptor visible y accionable en VR.
const farolas=[];
const seleccionables=[];
function posteLuz(x,z) {
  const poste=new THREE.Mesh(new THREE.CylinderGeometry(.1,.16,6.6,8),mate(0x2d3d50,.4,.6));
  poste.position.set(x,3.3,z);poste.castShadow=true;escena.add(poste);
  const faro=new THREE.Mesh(new THREE.SphereGeometry(.32,12,10),
    new THREE.MeshStandardMaterial({color:0xffd696,emissive:0xffc176,emissiveIntensity:2.5}));
  faro.position.set(x,6.65,z);escena.add(faro);
  const luz=new THREE.PointLight(0xffcd93,0,16,1.7);
  luz.position.set(x,6.5,z);escena.add(luz);
  // Interruptor grande a la altura de los ojos; se activa con el gatillo.
  const interruptor=new THREE.Mesh(new THREE.SphereGeometry(.28,16,12),
    new THREE.MeshStandardMaterial({color:0x56bedc,emissive:0x217ca3,emissiveIntensity:1.4,roughness:.2}));
  interruptor.position.set(x + (x < 0 ? .46 : -.46),1.55,z+.05);
  interruptor.castShadow=true;
  escena.add(interruptor);
  const farola={faro,luz,interruptor,encendida:false};
  interruptor.userData.interaccion={tipo:'farola',objeto:farola};
  farolas.push(farola);
  seleccionables.push(interruptor);
  faro.material.emissiveIntensity=.08;
  obstaculos.push({x,z,mx:.23,mz:.23});
}
for(const [x,z] of [[-13,42],[13,42],[-13,13],[13,13],[-13,-15],[13,-15],[-13,-43],[13,-43]]) posteLuz(x,z);

// Muros visibles del puente + límite invisible de la navegación.
for(const x of [-57,57]) {
  const muro=new THREE.Mesh(new THREE.BoxGeometry(.7,.76,114),mate(0x35506a,.6,.2));
  muro.position.set(x,.38,0);muro.castShadow=true;escena.add(muro);
}
for(const z of [-57,57]) {
  const muro=new THREE.Mesh(new THREE.BoxGeometry(114,.76,.7),mate(0x35506a,.6,.2));
  muro.position.set(0,.38,z);muro.castShadow=true;escena.add(muro);
}

const pelotas=[];
function nuevaPelota(x,z,color,n) {
  const radio=.6;
  const m=new THREE.Mesh(new THREE.SphereGeometry(radio,20,14),mate(color,.4,.15));
  m.position.set(x,radio,z);m.castShadow=true;escena.add(m);
  const raya=new THREE.Mesh(new THREE.TorusGeometry(.42,.05,6,24),mate(0xffefc1));
  raya.rotation.x=.75;m.add(raya);
  pelotas.push({m,radio,v:new THREE.Vector2(n%2 ? -.35 : .4, (n%3-1)*.35)});
}
[
  [-2,10,0x64b9e2],[4,6,0xd3aa57],[-3,-5,0xd17a7a],
  [5,-7,0xa7d19b],[-2,-13,0x998cda],[3,-14,0xe6a36d]
].forEach((val,n)=>nuevaPelota(...val,n));

const balizas=[];
function nuevaBaliza(x,z,indice) {
  const grupo=new THREE.Group(); grupo.position.set(x,0,z);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(.48,.61,.36,12),mate(0x303f55,.45,.45));
  base.position.y=.18;grupo.add(base);
  const brillo=new THREE.MeshStandardMaterial({color:0x8bddff,emissive:0x49adff,emissiveIntensity:1.7,roughness:.2,metalness:.3});
  const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.45,2),brillo);
  orb.position.y=1.18;orb.castShadow=true;grupo.add(orb);
  const aro=new THREE.Mesh(new THREE.TorusGeometry(.75,.055,8,36),mate(0xe2d6a2,.45,.3));
  aro.position.y=1.18;aro.rotation.x=.55;grupo.add(aro);
  const luz=new THREE.PointLight(0x5bb8ff,7,5,1.8);
  luz.position.y=1.18;grupo.add(luz);
  escena.add(grupo);
  const objeto={x,z,grupo,orb,aro,brillo,luz,indice,activa:false};
  orb.userData.interaccion={tipo:'baliza',objeto};
  seleccionables.push(orb);
  balizas.push(objeto);
}
[
  [-9,22],[10,5],[-23,-28],[25,-28],[0,-48]
].forEach((datos,i)=>nuevaBaliza(...datos,i));

// Se retiró el soldado GLB que caminaba en círculos sin ofrecer interacción.
// Los cuatro NPC de la expansión permanecen y sí pueden conversar con el usuario.

// Colisiones del personaje con cajas, postes y fronteras invisibles.
function golpeaObstaculo(x,z,radio=RADIO_JUGADOR) {
  if(Math.abs(x)>LIMITE-radio || Math.abs(z)>LIMITE-radio) return true;
  for(const b of obstaculos) {
    const cx=THREE.MathUtils.clamp(x,b.x-b.mx,b.x+b.mx);
    const cz=THREE.MathUtils.clamp(z,b.z-b.mz,b.z+b.mz);
    if((x-cx)**2+(z-cz)**2<radio**2) return true;
  }
  return false;
}

let iniciado=false, choques=0, ultimoChoque=-5, sonidoCtx=null;
let expansion=null;
let velocidadVertical=0, saltando=false;
const saltoBotonVR = new WeakMap(); // Evita repetir el salto al mantener A o X.
function saltar() {
  if (!iniciado || saltando) return;
  saltando = true;
  velocidadVertical = IMPULSO_SALTO;
}
function actualizarSalto(dt) {
  // Soporte para saltos sobre las plataformas del parkour.
  const previo=jugador.position.y;
  const soporte=expansion?.alturaDebajo(jugador.position.x,jugador.position.z,previo) ?? 0;
  if (!saltando) {
    if(previo > soporte + .03) { saltando=true; velocidadVertical=0; }
    else { jugador.position.y=soporte; return; }
  }
  velocidadVertical -= GRAVEDAD * dt;
  const proximo=previo + velocidadVertical*dt;
  if(velocidadVertical<=0) {
    const contacto=expansion?.aterrizaje(jugador.position.x,jugador.position.z,previo,proximo);
    if(contacto?.plataforma) {
      jugador.position.y=contacto.altura;
      velocidadVertical=0; saltando=false;
      expansion.pisar(contacto.plataforma);
      return;
    }
  }
  jugador.position.y=proximo;
  if(jugador.position.y<=0){jugador.position.y=0;velocidadVertical=0;saltando=false;}
}

const reloj=new THREE.Clock();
const teclas=new Set();

function contextoAudio() {
  const Audio=window.AudioContext || window.webkitAudioContext;
  if(!Audio) return null;
  if(!sonidoCtx) sonidoCtx=new Audio();
  if(sonidoCtx.state==='suspended') sonidoCtx.resume().catch(()=>{});
  return sonidoCtx;
}

function sonido(frecuencia=740,duracion=.17) {
  const ctx=contextoAudio();
  if(!ctx || ctx.state!=='running') return;
  const oscilador=ctx.createOscillator();
  const volumen=ctx.createGain();
  oscilador.type='sine';
  oscilador.frequency.setValueAtTime(frecuencia,ctx.currentTime);
  oscilador.frequency.exponentialRampToValueAtTime(Math.max(80,frecuencia/2),ctx.currentTime+duracion);
  volumen.gain.setValueAtTime(.075,ctx.currentTime);
  volumen.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+duracion);
  oscilador.connect(volumen);volumen.connect(ctx.destination);
  oscilador.start();oscilador.stop(ctx.currentTime+duracion);
}

function chocar() {
  const ahora=reloj.elapsedTime;
  if(ahora-ultimoChoque<.48) return;
  ultimoChoque=ahora;
  marcadorChoques.textContent=String(++choques);
  sonido(180,.11);
}

function mover(dx,dz) {
  if(dx) {
    if(!golpeaObstaculo(jugador.position.x+dx,jugador.position.z)) jugador.position.x+=dx;
    else chocar();
  }
  if(dz) {
    if(!golpeaObstaculo(jugador.position.x,jugador.position.z+dz)) jugador.position.z+=dz;
    else chocar();
  }
  for(const p of pelotas) {
    const dist=new THREE.Vector2(p.m.position.x-jugador.position.x,p.m.position.z-jugador.position.z);
    if(dist.length()<p.radio+RADIO_JUGADOR) {
      if(dist.lengthSq()<.001) dist.set(1,0);
      p.v.addScaledVector(dist.normalize(),4.8);
      chocar();
    }
  }
}

function actualizarEstadoFarolas() {
  // El panel 3D se actualiza junto con el estado de las farolas.
  if (typeof redibujarPanelVR === 'function') redibujarPanelVR();
}
function establecerFarola(farola,encendida) {
  farola.encendida=encendida;
  farola.luz.intensity=encendida ? 28 : 0;
  farola.faro.material.emissiveIntensity=encendida ? 2.5 : .08;
  farola.faro.material.color.setHex(encendida ? 0xffe5a7 : 0x607080);
  farola.interruptor.material.color.setHex(encendida ? 0xffcd82 : 0x56bedc);
  farola.interruptor.material.emissive.setHex(encendida ? 0xffa948 : 0x217ca3);
  actualizarEstadoFarolas();
}
function alternarTodasLasFarolas() {
  const encender=!farolas.every(f=>f.encendida);
  farolas.forEach((f,i)=>{establecerFarola(f,encender);if(encender) expansion?.premiar(`farola-${i}`,15,'Farola encendida');});
  mensaje.textContent=encender ? 'Farolas encendidas.' : 'Farolas apagadas.';
  sonido(580,.15);
}
function interactuar(objetivo3D) {
  if (!objetivo3D) return;
  contextoAudio();
  switch(objetivo3D.tipo) {
    case 'baliza': activarBaliza(objetivo3D.objeto); break;
    case 'farola':
      establecerFarola(objetivo3D.objeto,!objetivo3D.objeto.encendida);
      mensaje.textContent=objetivo3D.objeto.encendida ? 'Farola encendida.' : 'Farola apagada.';
      sonido(680,.12);
      if(objetivo3D.objeto.encendida) expansion?.premiar(`farola-${farolas.indexOf(objetivo3D.objeto)}`,15,'Farola encendida');
      break;
    case 'musica': void alternarMusica(); break;
    case 'todasFarolas': alternarTodasLasFarolas(); break;
    case 'diana':
    case 'npc':
    case 'reflejo':
    case 'reflejosInicio': expansion?.interaccion(objetivo3D); break;
  }
}

function activarBaliza(b) {
  if(!b || b.activa) return;
  b.activa=true;
  b.brillo.color.setHex(0x8effad);
  b.brillo.emissive.setHex(0x2fff94);
  b.luz.color.setHex(0x7fffb1);
  campana.currentTime=0;
  campana.volume=.6;
  campana.play().catch(()=>sonido(980+b.indice*90,.25));
  const total=balizas.filter(x=>x.activa).length;
  marcador.textContent=`${total} / ${TOTAL_BALIZAS}`;
  expansion?.premiar(`baliza-${b.indice}`,80,`Baliza ${total}/${TOTAL_BALIZAS} activada`);
  if(total===TOTAL_BALIZAS) expansion?.premiar('balizas-final',180,'¡Encendiste las cinco balizas!');
  mensaje.textContent=total===TOTAL_BALIZAS ? '¡Ronda completada! Encendiste las cinco balizas.' : `Baliza ${total} activada. Busca la siguiente.`;
}

const rayo=new THREE.Raycaster();
const pantalla=new THREE.Vector2();
function objetivo() {
  const impacto=rayo.intersectObjects(seleccionables,false)[0];
  return impacto?.object.userData.interaccion ?? null;
}
function desdePantalla(x=0,y=0) {
  camara.updateMatrixWorld(true);
  pantalla.set(x,y);
  rayo.setFromCamera(pantalla,camara);
  rayo.far=18;
  return objetivo();
}
function desdeControl(control) {
  control.updateMatrixWorld(true);
  rayo.ray.origin.setFromMatrixPosition(control.matrixWorld);
  rayo.ray.direction.set(0,0,-1).transformDirection(control.matrixWorld);
  rayo.far=16;
  return objetivo();
}

// Panel REAL dentro del mundo VR: se apunta con los controles y se pulsa el gatillo.
// Permite acceder a música y farolas aunque el HUD HTML desaparezca en el visor.
const panelVR=new THREE.Group();
panelVR.position.set(0,1.86,44.7); // A 2.55 m del punto inicial del jugador.
escena.add(panelVR);
const fondoPanel=new THREE.Mesh(new THREE.PlaneGeometry(2.45,1.42),
  new THREE.MeshBasicMaterial({color:0x192c3d,side:THREE.DoubleSide,transparent:true,opacity:.94}));
panelVR.add(fondoPanel);
function textoPanel(texto,y,tamano=.16,color='#fff0bf') {
  const lienzo=document.createElement('canvas');
  lienzo.width=1024;lienzo.height=160;
  const ctx=lienzo.getContext('2d');
  ctx.clearRect(0,0,1024,160);
  ctx.font=`bold ${Math.round(160*tamano/.16*.44)}px Arial`;
  ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(texto,512,78);
  const textura=new THREE.CanvasTexture(lienzo);
  textura.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(2.35,.34),new THREE.MeshBasicMaterial({map:textura,transparent:true,side:THREE.DoubleSide}));
  m.position.set(0,y,.024);
  panelVR.add(m);
}
textoPanel('PANEL DE CONTROL VR',.50);
textoPanel('Apunta y pulsa el GATILLO',-.58,.13,'#b8dffa');
function crearBotonPanel(tipo,y) {
  const lienzo=document.createElement('canvas');lienzo.width=1024;lienzo.height=256;
  const ctx=lienzo.getContext('2d');
  const textura=new THREE.CanvasTexture(lienzo);textura.colorSpace=THREE.SRGBColorSpace;
  const objeto=new THREE.Mesh(new THREE.PlaneGeometry(2.05,.41),
    new THREE.MeshBasicMaterial({map:textura,side:THREE.DoubleSide,transparent:true}));
  objeto.position.set(0,y,.042); panelVR.add(objeto);
  objeto.userData.interaccion={tipo};seleccionables.push(objeto);
  return {ctx,textura,tipo};
}
const botonMusicaVR=crearBotonPanel('musica',.16);
const botonFarolasVR=crearBotonPanel('todasFarolas',-.29);
function redibujarBotonVR(boton,texto,activo) {
  const {ctx,textura}=boton;
  ctx.clearRect(0,0,1024,256);
  ctx.fillStyle=activo ? '#257659' : '#214a67';
  ctx.fillRect(9,7,1006,242);
  ctx.strokeStyle=activo ? '#8effc1' : '#a5d6ff';ctx.lineWidth=10;
  ctx.strokeRect(9,7,1006,242);
  ctx.fillStyle='#ffffff';ctx.font='bold 94px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(texto,512,130);
  textura.needsUpdate=true;
}
function redibujarPanelVR() {
  redibujarBotonVR(botonMusicaVR,audio.paused ? 'MÚSICA: REPRODUCIR' : 'MÚSICA: PAUSAR',!audio.paused);
  const encendidas=farolas.filter(f=>f.encendida).length;
  redibujarBotonVR(botonFarolasVR,`FAROLAS: ${encendidas}/${farolas.length}`,encendidas>0);
}
redibujarPanelVR();

// Ampliación del mundo, misiones, plataforma de parkour, dianas y NPC.
expansion=instalarExpansion({escena,jugador,seleccionables,obstaculos,mate,sonido,mensaje});
const hudVR=crearHUDVR(escena);

// Ambos controles Meta Quest lanzan rayos y responden al gatillo selectstart.
for(let i=0;i<2;i++) {
  const control=render.xr.getController(i);
  control.addEventListener('selectstart',()=>{contextoAudio();interactuar(desdeControl(control));});
  const linea=new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0,0,0),new THREE.Vector3(0,0,-14)
  ]),new THREE.LineBasicMaterial({color:0x8adaff,transparent:true,opacity:.6}));
  control.add(linea);
  jugador.add(control);
  // Representación sencilla de cada mando en VR, sin descargar modelos externos.
  const grip=render.xr.getControllerGrip(i);
  const mango=new THREE.Mesh(new THREE.CylinderGeometry(.035,.043,.18,10),mate(i===0 ? 0x90c9ee : 0xcab5ee,.35,.3));
  mango.rotation.x=Math.PI/2;
  mango.position.z=-.07;
  grip.add(mango);
  const boton=new THREE.Mesh(new THREE.SphereGeometry(.05,10,8),mate(0x263c52));
  boton.position.set(0,.035,-.11);
  grip.add(boton);
  jugador.add(grip);
}

// Selección manteniendo la mirada fija 2 segundos: alternativa sin gatillo.
let observada=null, tiempoMirada=0;
function mirarBalizas(dt) {
  if(!iniciado) return;
  let b;
  if(render.xr.isPresenting) {
    const xrCam=render.xr.getCamera(camara);
    const ojo=xrCam.cameras?.[0] ?? xrCam;
    ojo.updateMatrixWorld(true);
    rayo.ray.origin.setFromMatrixPosition(ojo.matrixWorld);
    rayo.ray.direction.set(0,0,-1).transformDirection(ojo.matrixWorld);
    rayo.far=18;
    b=objetivo();
  } else b=desdePantalla();
  // Solo las balizas se encienden con la mirada (para evitar música accidental).
  const balizaVigente=b?.tipo==='baliza' && !b.objeto.activa ? b.objeto : null;
  if(balizaVigente!==observada) {observada=balizaVigente;tiempoMirada=0;}
  else if(balizaVigente) {
    tiempoMirada+=dt;
    if(tiempoMirada>=2) {activarBaliza(balizaVigente);tiempoMirada=0;}
  }
}

// En PC se captura el cursor al pulsar Comenzar recorrido.
// Una vez capturado, mover el ratón gira la cámara SIN mantener presionado el clic.
// Escape libera el ratón de manera normal (Pointer Lock API).
const botonMirar = document.querySelector('#mirar');
const estadoRaton = document.querySelector('#estado-raton');
function girarMirada(dx,dy) {
  jugador.rotation.y -= dx * .0034;
  camara.rotation.x = THREE.MathUtils.clamp(camara.rotation.x - dy * .0032,-1.2,1.2);
}
function capturarRaton() {
  if (!iniciado || render.xr.isPresenting) return;
  if (document.pointerLockElement === render.domElement) return;
  try {
    const solicitud = render.domElement.requestPointerLock?.();
    solicitud?.catch?.(() => {
      estadoRaton.textContent = 'El navegador no permitió capturar el ratón. Pulsa «Controlar mirada».';
    });
  } catch (error) {
    console.warn('No se pudo capturar el ratón:', error);
    estadoRaton.textContent = 'Pulsa «Controlar mirada» para mover la cámara.';
  }
}
render.domElement.addEventListener('mousemove',e=>{
  if (!render.xr.isPresenting && document.pointerLockElement===render.domElement) {
    girarMirada(e.movementX,e.movementY);
  }
});
// Clic en el escenario: al tener ratón capturado activa balizas;
// después de Esc, un clic en el escenario permite volver a capturarlo.
render.domElement.addEventListener('click',()=>{
  if (!iniciado || render.xr.isPresenting) return;
  if (document.pointerLockElement===render.domElement) interactuar(desdePantalla());
  else capturarRaton();
});
document.addEventListener('pointerlockchange',()=>{
  const capturado = document.pointerLockElement===render.domElement;
  botonMirar.textContent = capturado ? 'Esc: liberar ratón' : '⌖ Controlar mirada';
  estadoRaton.textContent = capturado
    ? 'Mueve el ratón para mirar, sin mantener clic. Esc libera el cursor.'
    : 'Ratón libre. Pulsa «Controlar mirada» o haz clic en el escenario para regresar.';
  if (!capturado) teclas.clear(); // Evita continuar caminando al salir con Esc.
});
document.addEventListener('pointerlockerror',()=>{
  estadoRaton.textContent = 'No se pudo capturar el ratón: usa el botón «Controlar mirada».';
});

botonMirar.addEventListener('click',()=>{
  if (!iniciado) empezar();
  if (document.pointerLockElement===render.domElement) document.exitPointerLock?.();
  else capturarRaton();
});

function empezar() {
  iniciado=true;
  portada.style.display='none';
  mensaje.textContent='Explora las cuatro misiones, consigue puntos y activa las balizas. Mira los letreros.';
  contextoAudio();
}
// El clic de inicio es el gesto del usuario requerido para activar Pointer Lock.
document.querySelector('#jugar').addEventListener('click',()=>{
  empezar();
  capturarRaton();
});
document.querySelector('#ayuda').addEventListener('click',()=>{
  const mostrar = portada.style.display==='none';
  portada.style.display=mostrar ? '' : 'none';
  if (mostrar) document.exitPointerLock?.();
  else if (iniciado) capturarRaton();
});

document.addEventListener('keydown',e=>{
  if(e.code==='Escape') {
    document.exitPointerLock?.();
    teclas.clear();
    return;
  }
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  if(e.repeat && ['KeyQ','KeyE','KeyF','Space'].includes(e.code)) return;
  teclas.add(e.code);
  if(e.code==='Space') saltar();
  if(e.code==='KeyF' && iniciado) {contextoAudio();interactuar(desdePantalla());}
  if(e.code==='KeyQ' && iniciado) jugador.rotation.y+=Math.PI/2;
  if(e.code==='KeyE' && iniciado) jugador.rotation.y-=Math.PI/2;
});
document.addEventListener('keyup',e=>teclas.delete(e.code));
window.addEventListener('blur',()=>teclas.clear());

// Una sola pista musical. El botón HTML de PC y el panel 3D de VR llaman a
// la MISMA función, evitando música duplicada o estados desincronizados.
function refrescarBotonesMusica() {
  const tocando=!audio.paused;
  botonMusica.textContent=tocando ? '♫ Pausar música' : '♫ Reproducir música';
  botonMusica.setAttribute('aria-pressed',String(tocando));
  redibujarPanelVR();
}
async function alternarMusica() {
  if(audio.paused) {
    try {
      audio.volume=.6;
      await audio.play();
    } catch(error) {
      console.warn('El navegador bloqueó el audio:',error);
      mensaje.textContent='El navegador bloqueó la música. Apunta al botón MÚSICA del panel VR y pulsa el gatillo.';
    }
  } else audio.pause();
  refrescarBotonesMusica();
}
botonMusica.addEventListener('click',()=>{void alternarMusica();});
audio.addEventListener('play',refrescarBotonesMusica);
audio.addEventListener('pause',refrescarBotonesMusica);
audio.addEventListener('ended',refrescarBotonesMusica);

// Movimiento escritorio + WebXR.
// IMPORTANTE: en VR el movimiento se calcula desde el rumbo del cuerpo virtual
// (jugador.rotation.y), NO desde la cabeza. Girar la mirada no cambia W/joystick.
const adelante=new THREE.Vector3();
const derecha=new THREE.Vector3();
const rumbo=new THREE.Vector3();
const movimientoStick=new THREE.Vector2();
let giroSuaveVR=0;
let velocidadActualVR=VELOCIDAD_CAMINAR_VR;
let corriendoVR=false;
const botonMusicaMandoVR=new WeakMap();
function aplicarDireccion(ax,ay,velocidad,dt) {
  camara.getWorldDirection(adelante);
  adelante.y=0;
  if(adelante.lengthSq()<.0001) adelante.set(0,0,-1);
  adelante.normalize();
  derecha.set(-adelante.z,0,adelante.x);
  rumbo.copy(derecha).multiplyScalar(ax).addScaledVector(adelante,ay);
  if(rumbo.lengthSq()>.001) {
    rumbo.normalize().multiplyScalar(velocidad*dt);
    mover(rumbo.x,rumbo.z);
  }
}
function aplicarDireccionVR(ax,ay,velocidad,dt) {
  const angulo=jugador.rotation.y;
  let mx=Math.cos(angulo)*ax - Math.sin(angulo)*ay;
  let mz=-Math.sin(angulo)*ax - Math.cos(angulo)*ay;
  const magnitud=Math.hypot(mx,mz);
  if(magnitud>.05) {
    const escala=Math.min(1,magnitud)*velocidad*dt/magnitud;
    mover(mx*escala,mz*escala);
  }
}
// El perfil WebXR puede colocar el stick en [2,3] o en [0,1].
function ejesStick(entrada) {
  const a=entrada.gamepad?.axes;
  if(!a || a.length<2) return [0,0];
  if(a.length>=4 && Math.hypot(a[2]||0,a[3]||0)>.06) return [a[2],a[3]];
  return [a[0]||0,a[1]||0];
}
function zonaMuerta(valor,umbral=.18) {
  return Math.abs(valor)<umbral ? 0 : Math.sign(valor)*(Math.abs(valor)-umbral)/(1-umbral);
}
function navegar(dt) {
  if(!iniciado) return;
  if(render.xr.isPresenting) {
    let ejeX=0,ejeY=0,rotar=0;
    let agarrePulsado=false;
    const sesion=render.xr.getSession();
    for(const entrada of sesion?.inputSources ?? []) {
      const acciones=accionesQuest(entrada);
      // El índice 3 es el clic del joystick, NO el botón A/X.
      // El 4 corresponde a A/X y permite brincar sin apretar la palanca.
      if(acciones.saltar && !saltoBotonVR.get(entrada)) saltar();
      saltoBotonVR.set(entrada,acciones.saltar);
      // El índice 5 corresponde a B/Y; el gatillo queda libre para interactuar.
      if(acciones.musica && !botonMusicaMandoVR.get(entrada)) void alternarMusica();
      botonMusicaMandoVR.set(entrada,acciones.musica);
      // Mantener apretado el agarre lateral de cualquiera de los mandos para correr.
      agarrePulsado ||= acciones.correr;
      const [x,y]=ejesStick(entrada);
      if(entrada.handedness==='left') {
        ejeX=zonaMuerta(x)*FACTOR_LATERAL_VR;
        ejeY=zonaMuerta(y)*FACTOR_AVANCE_VR;
      }
      if(entrada.handedness==='right') rotar=zonaMuerta(x,.24);
    }
    // El sprint solo afecta al desplazamiento; conserva salto, giro e interacciones.
    corriendoVR=agarrePulsado && Math.hypot(ejeX,ejeY)>.08;
    const velocidadObjetivo=agarrePulsado ? VELOCIDAD_CORRER_VR : VELOCIDAD_CAMINAR_VR;
    velocidadActualVR=THREE.MathUtils.damp(velocidadActualVR,velocidadObjetivo,SUAVIZADO_CARRERA_VR,dt);
    // Suavizado para evitar cambios repentinos de velocidad y orientación.
    movimientoStick.x=THREE.MathUtils.damp(movimientoStick.x,ejeX,7.5,dt);
    movimientoStick.y=THREE.MathUtils.damp(movimientoStick.y,ejeY,7.5,dt);
    aplicarDireccionVR(movimientoStick.x,movimientoStick.y,velocidadActualVR,dt);
    giroSuaveVR=THREE.MathUtils.damp(giroSuaveVR,-rotar*VELOCIDAD_GIRO_VR,6,dt);
    jugador.rotation.y+=giroSuaveVR*dt;
  } else {
    giroSuaveVR=0; movimientoStick.set(0,0);
    velocidadActualVR=VELOCIDAD_CAMINAR_VR;
    corriendoVR=false;
    const ax=Number(teclas.has('KeyD')||teclas.has('ArrowRight'))-Number(teclas.has('KeyA')||teclas.has('ArrowLeft'));
    const ay=Number(teclas.has('KeyW')||teclas.has('ArrowUp'))-Number(teclas.has('KeyS')||teclas.has('ArrowDown'));
    aplicarDireccion(ax,ay,teclas.has('ShiftLeft')||teclas.has('ShiftRight') ? 6 : 3.1,dt);
  }
}

// Pelotas con inercia, fricción y rebote: dinámica retomada de la práctica 3.5.
function fisica(dt) {
  for(const p of pelotas) {
    const m=p.m,anterior=m.position.clone();
    m.position.x+=p.v.x*dt;
    m.position.z+=p.v.y*dt;
    if(Math.abs(m.position.x)>LIMITE-p.radio) {
      m.position.x=THREE.MathUtils.clamp(m.position.x,-LIMITE+p.radio,LIMITE-p.radio);
      p.v.x*=-.72;
    }
    if(Math.abs(m.position.z)>LIMITE-p.radio) {
      m.position.z=THREE.MathUtils.clamp(m.position.z,-LIMITE+p.radio,LIMITE-p.radio);
      p.v.y*=-.72;
    }
    if(golpeaObstaculo(m.position.x,m.position.z,p.radio)) {
      m.position.copy(anterior);
      p.v.multiplyScalar(-.7);
    }
    p.v.multiplyScalar(Math.exp(-1.25*dt));
    m.rotation.x+=p.v.y*dt/p.radio;
    m.rotation.z-=p.v.x*dt/p.radio;
  }
}

render.xr.addEventListener('sessionstart',()=>{
  if (document.pointerLockElement===render.domElement) document.exitPointerLock?.();
  iniciado=true;
  portada.style.display='none';
  document.querySelector('#mira').style.display='none';
  mensaje.textContent='VR listo: A/X salta, agarre lateral corre, gatillo interactúa y B/Y controla la música.';
});
render.xr.addEventListener('sessionend',()=>{
  movimientoStick.set(0,0);
  giroSuaveVR=0;
  velocidadActualVR=VELOCIDAD_CAMINAR_VR;
  corriendoVR=false;
  document.querySelector('#mira').style.display='';
  mensaje.textContent='Modo PC. Explora con WASD y selecciona con F.';
});

render.setAnimationLoop(()=>{
  const dt=Math.min(reloj.getDelta(),.05);
  const t=reloj.elapsedTime;
  navegar(dt);
  actualizarSalto(dt);
  fisica(dt);
  mirarBalizas(dt);
  expansion?.actualizar(dt,t);
  hudVR.actualizar(dt,render.xr.isPresenting,render.xr.getCamera(camara),expansion.estado,
    balizas.filter(b=>b.activa).length,farolas.filter(f=>f.encendida).length,corriendoVR);
  for(const b of balizas) {
    b.orb.rotation.y+=dt*(b.activa ? 2.4 : .65);
    b.orb.position.y=1.18+Math.sin(t*2+b.indice)*.085;
    b.aro.rotation.z+=dt*.4;
  }
  render.render(escena,camara);
});

window.addEventListener('resize',()=>{
  camara.aspect=innerWidth/innerHeight;
  camara.updateProjectionMatrix();
  render.setSize(innerWidth,innerHeight);
});
mensaje.textContent='Escenario listo. Comienza el recorrido o entra en VR.';
