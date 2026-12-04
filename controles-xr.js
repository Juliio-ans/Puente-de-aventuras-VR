/** Distribución WebXR `xr-standard` (Meta Quest Touch / Touch Plus).
 *  1 = botón lateral de agarre, 3 = pulsar joystick,
 *  4 = A/X, 5 = B/Y. El gatillo principal ocupa el 0.
 */
export const BOTON_XR = Object.freeze({
  GATILLO: 0,
  AGARRE: 1,
  JOYSTICK_PULSADO: 3,
  SALTAR: 4,
  MUSICA: 5
});

function pulsado(botones, indice) {
  const boton = botones?.[indice];
  // Los botones analógicos (p. ej. agarre) pueden exponer `value`.
  return Boolean(boton?.pressed || (Number(boton?.value) || 0) >= .65);
}

export function accionesQuest(entrada) {
  const botones = entrada?.gamepad?.buttons;
  return {
    saltar: pulsado(botones, BOTON_XR.SALTAR),
    musica: pulsado(botones, BOTON_XR.MUSICA),
    correr: pulsado(botones, BOTON_XR.AGARRE)
  };
}
