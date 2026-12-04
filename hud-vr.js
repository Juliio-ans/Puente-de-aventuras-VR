import * as THREE from 'three';

/** Marcador espacial que acompaña al visor. No depende del HUD HTML. */
export function crearHUDVR(escena) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1240;
  const ctx = canvas.getContext('2d');
  const textura = new THREE.CanvasTexture(canvas);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 4;

  const material = new THREE.MeshBasicMaterial({
    map: textura, transparent: true, depthTest: false, depthWrite: false,
    toneMapped: false, side: THREE.DoubleSide
  });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(.79, .96), material);
  panel.frustumCulled = false;
  panel.renderOrder = 10000;
  panel.visible = false;
  escena.add(panel);

  const ubicacion = new THREE.Vector3();
  const giro = new THREE.Quaternion();
  const posicionObjetivo = new THREE.Vector3();
  const desplazamiento = new THREE.Vector3(-.61, .12, -1.44); // A un costado: no tapa el centro.
  let ultimaImagen = '';
  let colocado = false;

  function rectRedondeado(x,y,w,h,r,color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,r);
    ctx.fill();
  }
  function texto(text,x,y,tamano,color='#e7f5fb',alineacion='left',peso=650) {
    ctx.textAlign = alineacion;
    ctx.font = `${peso} ${tamano}px Arial, sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(String(text),x,y);
  }
  function dibujar(estado, balizas, farolas, corriendo) {
    ctx.clearRect(0,0,1024,1240);
    rectRedondeado(18,18,988,1204,50,'rgba(8,22,34,.91)');
    ctx.strokeStyle='rgba(137,213,222,.70)';ctx.lineWidth=6;
    ctx.beginPath();ctx.roundRect(18,18,988,1204,50);ctx.stroke();
    rectRedondeado(48,46,928,130,25,'#17384a');
    texto('PUENTE AVENTURA  /  VR',78,105,49,'#a7ede3');
    texto('TU PROGRESO EN VIVO',78,151,28,'#c8dbe6', 'left', 500);
    texto(corriendo ? '● CORRIENDO' : '● CAMINANDO',948,151,27,corriendo?'#fdd893':'#9be6d9','right',650);

    texto('PUNTUACIÓN',74,253,42,'#cbdbe6');
    texto(estado.puntos.toLocaleString('es-MX'),946,284,104,'#ffe2a0','right',800);
    ctx.strokeStyle='#43616d';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(72,325);ctx.lineTo(948,325);ctx.stroke();

    const filas = [
      ['CRISTALES',`${estado.cristales}/12`],
      ['PARKOUR',`${estado.parkour}/6`],
      ['DIANAS',`${estado.dianas}/6`],
      ['NPC AMIGOS',`${estado.npc}/4`],
      ['BALIZAS',`${balizas}/5`],
      ['FAROLAS',`${farolas}/8`],
      ['REFLEJOS (RÉCORD)',String(estado.reflejosMejor ?? 0)]
    ];
    filas.forEach(([nombre,valor],i)=>{
      const y = 388+i*91;
      if(i%2===0) rectRedondeado(62,y-46,900,77,14,'rgba(94,151,171,.14)');
      texto(nombre,87,y+7,i===6?34:39,'#d4e9ee');
      texto(valor,922,y+9,48,i===6?'#ffdf98':'#9be6d9','right',750);
    });

    rectRedondeado(58,1028,908,119,22,estado.reflejosActivo?'#345369':'#294559');
    texto(estado.reflejosActivo ? 'REFLEJOS EXPRESS EN CURSO' : 'RETOS Y PUNTOS',86,1080,38,'#ffe4a6');
    texto(estado.reflejosActivo
      ? `${Math.ceil(estado.reflejosTiempo)} s    |    Aciertos: ${estado.reflejosActual}`
      : 'A/X: SALTAR   ·   AGARRE: CORRER',86,1126,32,'#def2f7');
    texto('El panel te sigue al mirar alrededor',79,1190,27,'#b7cfd8','left',500);
    textura.needsUpdate = true;
  }

  function actualizar(dt, presentando, camaraXR, estado, balizas, farolas, corriendo=false) {
    panel.visible = presentando;
    if (!presentando) { colocado = false; return; }
    // Evitamos redibujar la textura cuando no hay cambios de puntuación/tiempo.
    const sello = [estado.puntos,estado.cristales,estado.parkour,estado.dianas,estado.npc,
      balizas,farolas,estado.reflejosMejor,estado.reflejosActual,
      estado.reflejosActivo ? Math.ceil(estado.reflejosTiempo) : '-',estado.reflejosActivo,corriendo].join('|');
    if (sello !== ultimaImagen) { ultimaImagen=sello; dibujar(estado,balizas,farolas,corriendo); }

    camaraXR.updateMatrixWorld(true);
    camaraXR.getWorldPosition(ubicacion);
    camaraXR.getWorldQuaternion(giro);
    posicionObjetivo.copy(desplazamiento).applyQuaternion(giro).add(ubicacion);
    if (!colocado) {
      panel.position.copy(posicionObjetivo);
      panel.quaternion.copy(giro);
      colocado=true;
    } else {
      // Un seguimiento leve y progresivo resulta más cómodo que un salto brusco.
      const suavidad = 1-Math.exp(-Math.max(0,dt)*9);
      panel.position.lerp(posicionObjetivo,suavidad);
      panel.quaternion.slerp(giro,suavidad);
    }
  }
  return {actualizar, panel};
}
