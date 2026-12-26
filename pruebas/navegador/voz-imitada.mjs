// Imita el reconocimiento de voz de Chrome, porque el de verdad necesita micrófono y Google.
// Copia lo que hace el código de Chromium, no lo que nos convendría (SpeechRecognitionImpl.java,
// speech_recognition.cc y speech_recognizer_impl.cc, leídos en diciembre de 2026):
//
// «frase» (Android hasta Chrome 156): la sesión termina con cada frase, aunque se pida continuo.
//   Si se pide continuo, además cada parcial llega marcado como definitivo: «hola», «hola qué»…
//   Abrir otra sesión demasiado pronto falla como si no hubiera permiso.
// «continuo» (Android desde la 157, y computador): cada frase llega definitiva y la sesión sigue.
//   En el computador se cierra tras 15 segundos de silencio, u 8 si nunca oyó nada.
// En Android, Chrome aborta el dictado cuando la página se oculta.

/** Se ejecuta dentro de la página. Deja `voz` para hablarle: voz.decir('hola qué tal'). */
export function imitarVoz(modo) {
  const voz = { sesiones: [], modo, negado: false, sinRed: false, tardaEnAbrir: 40, ocupadoMs: modo === 'frase' ? 120 : 0, cerroA: -1e9, abiertas: 0, mudo: false };
  globalThis.voz = voz;
  const evento = (r, tipo, datos = {}) => { r[`on${tipo}`]?.({ type: tipo, ...datos }); };
  const luego = (f, ms = 0) => setTimeout(f, ms);
  class Reconocedor {
    lang = ''; continuous = false; interimResults = false; maxAlternatives = 1;
    #viva = false; #oyendo = false; finales = []; #parcial = '';
    start() {
      if (this.#viva) throw new DOMException('recognition has already started.', 'InvalidStateError');
      this.#viva = true;
      this.finales = [];
      voz.sesiones.push(this);
      luego(() => {
        if (!this.#viva) return;
        evento(this, 'start');
        if (voz.negado) { this.#fin('not-allowed'); return; }
        if (voz.sinRed) { this.#fin('network'); return; }
        // Android: el reconocedor anterior todavía no se ha soltado. Llega disfrazado de permiso.
        if (performance.now() - voz.cerroA < voz.ocupadoMs) { this.#fin('not-allowed'); return; }
        if (voz.mudo) return; // se quedó abriendo y no avisa nada
        this.#oyendo = true; voz.abiertas += 1;
        evento(this, 'audiostart');
      }, voz.tardaEnAbrir);
    }
    #resultados(definitivo) {
      const uno = (t, final) => Object.assign([{ transcript: t, confidence: final ? 0.9 : 0 }], { isFinal: final });
      const lista = [...this.finales.map((t) => uno(t, true)), ...(definitivo ? [] : [uno(this.#parcial, false)])];
      evento(this, 'result', { resultIndex: lista.length - 1, results: lista });
    }
    /** Un pedazo de frase, todavía sin confirmar. */
    parcial(t) {
      if (!this.#oyendo) return false;
      this.#parcial = t;
      if (!this.interimResults) return true;
      if (voz.modo === 'frase' && this.continuous) { this.finales.push(t); this.#resultados(true); } else this.#resultados(false);
      return true;
    }
    /** La frase quedó completa. */
    final(t) {
      if (!this.#oyendo) return false;
      this.#parcial = '';
      this.finales.push(t);
      this.#resultados(true);
      if (voz.modo === 'frase' || !this.continuous) this.#fin();
      return true;
    }
    #fin(error) {
      if (!this.#viva) return;
      if (this.#oyendo) { voz.abiertas -= 1; this.#oyendo = false; evento(this, 'audioend'); }
      if (error) evento(this, 'error', { error });
      this.#viva = false;
      voz.cerroA = performance.now();
      evento(this, 'end');
    }
    stop() { // al detener, lo que iba a medias llega como definitivo un momento después
      if (!this.#viva) return;
      luego(() => { if (this.#oyendo && this.#parcial && !voz.sinFinal) { const t = this.#parcial; this.#parcial = ''; this.finales.push(t); this.#resultados(true); } this.#fin(); }, voz.tardaFinal ?? 60);
    }
    abort() { if (this.#viva) this.#fin('aborted'); }
    cortar(error) { this.#fin(error); }
  }
  globalThis.webkitSpeechRecognition = Reconocedor;
  globalThis.SpeechRecognition = Reconocedor;
  const actual = () => voz.sesiones.at(-1);
  const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
  /** Habla: van llegando las palabras y al final la frase completa. Lo dicho sin nadie escuchando se pierde. */
  voz.decir = async (frase, ritmo = 25) => {
    const palabras = frase.split(' ');
    let oido = false;
    for (let i = 1; i <= palabras.length; i++) { oido = actual()?.parcial(palabras.slice(0, i).join(' ')) || oido; await espera(ritmo); }
    actual()?.final(frase);
    return oido;
  };
  voz.empezarFrase = (t) => actual()?.parcial(t);
  voz.cortar = (error) => actual()?.cortar(error);
  document.addEventListener('visibilitychange', () => { if (document.hidden) actual()?.abort(); });
  /** Espera a que haya alguien escuchando, como quien espera la señal para hablar. */
  voz.lista = async () => { for (let i = 0; i < 200 && !voz.abiertas; i++) await espera(20); return voz.abiertas === 1; };
}
