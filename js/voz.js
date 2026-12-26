// Dictado con el reconocimiento de voz del navegador. Es opcional y nace apagado: en Chrome
// el audio viaja a los servidores de Google. El dictado del teclado no pasa por aquí.
import { ajustes } from './almacen.js';
import { crearDictado, sabeSeguir } from './dictado.js';
import { preguntar } from './ui.js';

const Motor = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
export const hayVoz = Boolean(Motor);
export const vozAceptada = () => ajustes.leer('voz') === 'si';

export async function pedirPermiso() {
  const r = await preguntar('Antes de dictar aquí', [
    'Este micrófono usa el reconocimiento de voz del navegador. En Chrome, el audio de lo que digas se envía a los servidores de Google para convertirlo en texto, y necesita internet.',
    'Escucha hasta que lo detengas, también en las pausas. Se apaga solo si sales de Escribir o de la app, o si pasan tres minutos en silencio.',
    'El micrófono de tu teclado también sirve en Cuaderno. Según tu teclado y sus ajustes, puede funcionar en el propio celular.',
    'Solo se envía lo que se oiga mientras dictas con este botón. Tus notas escritas no salen de este dispositivo.',
  ], [
    { texto: 'Usar el del teclado', valor: 'no', clase: 'principal' },
    { texto: 'Aceptar y dictar aquí', valor: 'si' },
  ]);
  if (r) ajustes.poner('voz', r);
  return r === 'si';
}

/** El dictado de este navegador. La pantalla no se apaga mientras escucha: Android lo cortaría. */
export function dictadoDelNavegador({ alEstado, ...resto }) {
  let pantalla = null;
  const soltar = () => { pantalla?.release().catch(() => {}); pantalla = null; };
  const dictado = crearDictado({
    Motor,
    continuo: sabeSeguir(navigator.userAgent),
    permiso: async () => (await navigator.permissions.query({ name: 'microphone' })).state,
    hayInternet: () => navigator.onLine,
    ...resto,
    alEstado: (estado) => {
      if (estado === 'apagado') soltar();
      alEstado(estado);
    },
  });
  return {
    ...dictado,
    empezar() {
      dictado.empezar();
      navigator.wakeLock?.request('screen').then((b) => { if (dictado.encendido()) pantalla = b; else b.release(); }).catch(() => {});
    },
  };
}
