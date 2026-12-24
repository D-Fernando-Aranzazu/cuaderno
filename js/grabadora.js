// Notas de voz: graba en el propio dispositivo, sin internet y sin enviar nada.

export const puedeGrabar = Boolean(globalThis.MediaRecorder && navigator.mediaDevices?.getUserMedia);

/** Empieza a grabar. Devuelve { detener(), cancelar() }; detener() entrega el archivo. */
export async function grabar(alAvanzar) {
  let microfono;
  try { microfono = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {
    throw new Error(e.name === 'NotFoundError' ? 'No se encontró un micrófono.'
      : 'Chrome no tiene permiso para usar el micrófono. Puedes darlo en el candado o en los ajustes de la app.');
  }
  const grabador = new MediaRecorder(microfono, { audioBitsPerSecond: 32000 });
  const partes = [];
  const inicio = performance.now();
  let bloqueo = null;
  // La pantalla no se apaga sola: Android detendría la grabación.
  navigator.wakeLock?.request('screen').then((b) => { bloqueo = b; if (grabador.state === 'inactive') b.release(); }).catch(() => {});
  const reloj = setInterval(() => alAvanzar((performance.now() - inicio) / 1000), 500);
  grabador.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
  const fin = new Promise((r) => { grabador.onstop = r; });
  const soltar = () => {
    clearInterval(reloj);
    microfono.getTracks().forEach((p) => p.stop());
    bloqueo?.release().catch(() => {});
  };
  fin.then(soltar);
  grabador.start(1000);
  alAvanzar(0);
  const parar = () => { if (grabador.state !== 'inactive') grabador.stop(); return fin; };
  return {
    async detener() {
      const duracion = (performance.now() - inicio) / 1000;
      await parar();
      const archivo = new File(partes, 'voz', { type: grabador.mimeType || 'audio/webm' });
      archivo.duracion = Math.round(duracion * 10) / 10;
      return archivo.size ? archivo : null;
    },
    cancelar: parar,
  };
}
