// Dictado con la Web Speech API. Es opcional y nace apagado: en Chrome el audio
// viaja a los servidores de Google. El dictado del teclado no pasa por aquí.
import { ajustes } from './almacen.js';
import { preguntar } from './ui.js';

const API = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
export const hayVoz = Boolean(API);
export const vozAceptada = () => ajustes.leer('voz') === 'si';

export async function pedirPermiso() {
  const r = await preguntar('Antes de dictar aquí', [
    'Este micrófono usa el reconocimiento de voz del navegador. En Chrome, el audio de lo que digas se envía a los servidores de Google para convertirlo en texto, y necesita internet.',
    'El micrófono de tu teclado también sirve en Cuaderno. Según tu teclado y sus ajustes, puede funcionar en el propio celular.',
    'Solo se envía lo que dictes con este botón. Tus notas escritas no salen de este dispositivo.',
  ], [
    { texto: 'Usar el del teclado', valor: 'no', clase: 'principal' },
    { texto: 'Aceptar y dictar aquí', valor: 'si' },
  ]);
  if (r) ajustes.poner('voz', r);
  return r === 'si';
}

const ERRORES = {
  'not-allowed': 'El navegador no tiene permiso para usar el micrófono.',
  'service-not-allowed': 'Este navegador no permite dictar aquí. Usa el micrófono del teclado.',
  network: 'Sin internet no se puede dictar aquí. Usa el micrófono del teclado.',
  'audio-capture': 'No se encontró un micrófono.',
  'no-speech': 'No se escuchó nada.',
  'language-not-supported': 'Este navegador no reconoce español. Usa el micrófono del teclado.',
};

export function crearDictado({ alTexto, alCambiar, alError }) {
  let activo = null;
  return {
    alternar() {
      if (activo) { activo.stop(); return; }
      const r = new API();
      r.lang = 'es-CO';
      // En Android el modo continuo repite frases: allí se dicta una frase por toque.
      r.continuous = !/Android/i.test(navigator.userAgent);
      r.interimResults = false;
      r.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) alTexto(e.results[i][0].transcript.trim());
        }
      };
      r.onerror = (e) => { if (e.error !== 'aborted') alError(ERRORES[e.error] ?? 'No se pudo dictar. Usa el micrófono del teclado.'); };
      r.onend = () => { activo = null; alCambiar(false); };
      activo = r;
      r.start();
      alCambiar(true);
    },
    detener() { activo?.abort(); },
  };
}
