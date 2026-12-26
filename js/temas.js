// Temas: qué palabras vuelven en las reflexiones, para reunir las que hablan de lo mismo.
// Son cuentas sobre las palabras escritas, sin IA: cada tema se puede explicar señalando
// en qué notas está su palabra.
import { clave, plano } from './etiquetas.js';
import { esReflexion } from './notas.js';

// Palabras que están en cualquier conversación y no dicen de qué se habla. Sin tildes.
const COMUNES = new Set(`
a al ante aun aunque bajo cada casi como con contra cual cuales cualquier cuando cuanto cuanta cuantos cuantas de del desde
donde dos el ella ellas ello ellos en entonces entre era eran eras eres es esa esas ese eso esos esta estas este esto estos etc
fue fuera fueron fui ha habia habian habra habria han has hasta hay haya he hemos hubo incluso jamas la las le les lo los luego
mas me mi mia mias mientras mio mios mis misma mismas mismo mismos mucha muchas mucho muchos muy nada nadie ni ningun ninguna
ninguno no nos nosotros nuestra nuestras nuestro nuestros nunca o os otra otras otro otros para pero poca pocas poco pocos por
porque pues que quien quienes se sea sean ser sera seran seria si sido siempre siendo sin sino sobre solo sola solos solas somos
son soy su sus suya suyo tal tales tambien tampoco tan tanta tantas tanto tantos te ti toda todas todavia todo todos tras tres tu
tus un una unas uno unos usted ustedes va vamos van vas vez voy y ya yo cuatro cinco seis siete ocho nueve diez cien mil primer
primera primero primeros segunda segundo tercer tercero medio media mitad varios varias ambos demas algun alguna algunas alguno
algunos alguien algo ahi alla alli aca aqui ahora hoy ayer manana antes despues pronto tarde temprano recien durante mientras
adentro afuera arriba abajo delante detras cerca lejos encima debajo dentro bien mal mejor peor mayor menor menos bastante
demasiado demasiada apenas quiza quizas acaso claro obvio realmente simplemente solamente totalmente completamente exactamente
igual misma parecido asi aja ok oka vale bueno buena buenos buenas malo mala malos malas gran grande grandes pequeno pequena nuevo
nueva nuevos nuevas viejo vieja unico unica cierto cierta ciertas ciertos posible imposible facil dificil general especial
importante necesario verdad cosa cosas tipo tipos forma formas manera maneras modo parte partes lado punto caso casos ejemplo
hecho hechos momento momentos tiempo tiempos rato ratos dia dias semana semanas mes meses ano anos hora horas minuto minutos noche
noches lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre
noviembre diciembre gente persona personas alguien senor senora numero cantidad resto final principio inicio
estar estoy estas esta estamos estan estaba estabas estabamos estaban estado estando estuve estuvo estare estaria este esten
haber habiendo tener tengo tienes tiene tenemos tienen tenia tenias tenian tuve tuvo tuvieron tendre tendria tenga tengan teniendo
hacer hago haces hace hacemos hacen hacia hacian hice hizo hicieron hare haria haga hagan haciendo hacerlo hacerme
poder puedo puedes puede podemos pueden podia podian pude pudo podre podria podrian pueda puedan pudiera
decir digo dices dice decimos dicen decia decian dije dijo dijeron dire diria diga digan diciendo dicho decirle decirme
ir iba iban ibas ire iria vaya vayan yendo ido irme irse ver veo ves ve vemos ven veia vi vio vieron vere veria vea viendo visto verlo
dar doy das da damos dan daba di dio dieron dare daria den dando dado darle darme darse
saber se sabes sabe sabemos saben sabia supe supo sabre sabria sepa sabiendo sabido
querer quiero quieres quiere queremos quieren queria querian quise quiso quisiera querria quiera queriendo querido
llegar llego llega llegan llegue llegaba llegado llegando pasar paso pasa pasan pase pasaba pasado pasando paso pasarle
deber debo debes debe debemos deben debia deberia deberian debiera
poner pongo pones pone ponen ponia puse puso ponga poniendo puesto ponerme parecer parece parecen parecia parecio parezca
quedar quedo queda quedan quede quedaba quedado quedarse creer creo crees cree creemos creen creia crei creyo crea creyendo
llevar llevo lleva llevan lleve llevaba llevado llevar dejar dejo deja dejan deje dejaba dejado dejando dejar dejarlo
seguir sigo sigue siguen seguia segui siguio siga siguiendo seguido encontrar encuentro encuentra encontre encontro
venir vengo viene vienen venia vine vino venga viniendo pensar pienso piensas piensa pensamos piensan pensaba pense penso pensando
pensado piense sentir siento sientes siente sentimos sienten sentia senti sintio sienta sintiendo sentido sentirme sentirse
salir salgo sale salen salia sali salio salga volver vuelvo vuelve vuelven volvia volvi volvio vuelva
tomar tomo toma toman tome tomado tomando conocer conozco conoce conocen conoci usar uso usa usan usado usando
necesitar necesito necesita necesitan gustar gusta gustan gustaria gusto intentar intento intenta intentando
empezar empiezo empieza empece empezo empezar terminar termino termina termine terminado acabar acabo acaba acabe
mirar miro mira mirando hablar hablo habla hablan hable hablaba hablando entender entiendo entiende entendi entendiendo
tratar trato trata tratar convertir convierte cambiar cambio cambia sirve sirven falta faltan existe existen
significa importa suele suelen mediante segun traves embargo ademas aparte cuenta serio serie puro pura
hola gracias favor listo dale bueno pues tipo osea sea jeje parcero parce marica hey eh ah oh uy ay
reflexion reflexiones nota notas mensaje mensajes audio foto fotos video videos archivo adjunto multimedia omitido
the and you that for with this
`.trim().split(/\s+/));

const PALABRA = /(?<![\p{L}\p{N}_/#&-])\p{L}[\p{L}\p{M}]*/gu;
const RISA = /^(?:j[aeiou])+j?$/;

/**
 * Forma común de una palabra: «miedo» y «miedos», «razón» y «razones», «voz» y «voces».
 * Solo junta singular y plural; no mezcla palabras distintas como «casa» y «caso».
 */
export function raiz(palabra) {
  const p = plano(palabra);
  if (p.length < 4) return p;
  return p.replace(/([aeo])s$/, '$1').replace(/ce$/, 'z').replace(/([nrldsjy])e$/, '$1');
}

const recordadas = new WeakMap();
/** Palabras con contenido de una nota: raíz -> cómo se escribió. */
export function palabrasDe(nota) {
  if (!recordadas.has(nota)) {
    const halladas = new Map();
    for (const [cruda] of nota.texto.normalize('NFC').replace(/https?:\/\/\S+/gi, ' ').matchAll(PALABRA)) {
      const p = plano(cruda);
      if (p.length < 3 || COMUNES.has(p) || RISA.test(p)) continue;
      const r = raiz(p);
      if (!halladas.has(r)) halladas.set(r, cruda.toLowerCase());
    }
    recordadas.set(nota, halladas);
  }
  return recordadas.get(nota);
}

/**
 * Un tema se nombra mejor con «decisión» que con «decidí». Sin diccionario, la terminación
 * basta para preferir los nombres; los verbos sueltos quedan al final.
 */
function parecidoANombre(forma) {
  if (/(?:ci[oó]n|si[oó]n|dad|tad|miento|anza|[ea]ncia|ez|eza|ura|ismo)$/.test(forma)) return 1.2;
  if (/(?:[aei]r(?:me|te|se|l[oae]s?|nos)|[áé]ndo(?:me|te|se|l[oae]s?|nos))$/.test(forma) || (forma.length > 4 && /[éíó]$/.test(forma))) return 0.35;
  if (/(?:ando|iendo|aba|aban|aron|ieron|[ae]mos)$/.test(forma)) return 0.5;
  return /(?:ar|er|ir|ado|ido)$/.test(forma) ? 0.75 : 1;
}

const conEtiqueta = (nota, tema) => nota.etiquetas.some((e) => raiz(e) === tema);
/** ¿La nota tiene la palabra del tema, en el texto o como etiqueta? */
export const hablaDe = (nota, tema) => palabrasDe(nota).has(tema) || conEtiqueta(nota, tema);

/** La forma más escrita de un tema, y todas las que tiene. */
export function formasDe(notas, tema) {
  const formas = new Map();
  for (const n of notas) {
    const f = palabrasDe(n).get(tema) ?? n.etiquetas.find((e) => raiz(e) === tema);
    if (f) formas.set(f, (formas.get(f) ?? 0) + 1);
  }
  return [...formas].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).map(([f]) => f);
}

/**
 * Los temas de las reflexiones, primero los que más ayudan a ordenar.
 * Se descarta lo que sale en casi todas (no distingue nada) y lo que es más propio de las
 * simples notas. Dos palabras que van siempre juntas son un solo tema.
 */
export function temas(notas, { minimo = 3, descartados = new Set(), maximo = 40 } = {}) {
  const reflexiones = notas.filter(esReflexion);
  const simples = notas.filter((n) => !esReflexion(n));
  const total = reflexiones.length;
  const por = new Map();
  for (const n of reflexiones) {
    const suyas = new Set([...palabrasDe(n).keys(), ...n.etiquetas.map(raiz)]);
    for (const p of suyas) if (p !== raiz('reflexion')) { if (!por.has(p)) por.set(p, []); por.get(p).push(n); }
  }
  const enSimples = new Map();
  for (const n of simples) for (const p of palabrasDe(n).keys()) enSimples.set(p, (enSimples.get(p) ?? 0) + 1);

  const tope = Math.max(minimo, Math.ceil(total * 0.35));
  const candidatos = [...por]
    .filter(([p, suyas]) => suyas.length >= minimo && suyas.length <= tope && !descartados.has(p))
    .map(([p, suyas]) => {
      const aqui = suyas.length / total;
      const alla = ((enSimples.get(p) ?? 0) + 0.5) / (simples.length + 1);
      return { clave: p, notas: suyas, propio: aqui / alla, peso: suyas.length * Math.log(1 + total / suyas.length) * Math.min(2, Math.sqrt(aqui / alla)) * parecidoANombre(formasDe(suyas, p)[0]) };
    })
    .filter((c) => simples.length < 30 || c.propio >= 1)
    .sort((a, b) => b.peso - a.peso || a.clave.localeCompare(b.clave, 'es'));

  const elegidos = [];
  for (const c of candidatos) {
    const ids = new Set(c.notas);
    const par = elegidos.find((e) => {
      const comunes = e.notas.filter((n) => ids.has(n)).length;
      return comunes / (e.notas.length + c.notas.length - comunes) >= 0.6;
    });
    if (par) par.junto.push(formasDe(c.notas, c.clave)[0]);
    else if (elegidos.length < maximo) elegidos.push({ ...c, junto: [] });
  }
  return elegidos.map(({ clave: k, notas: suyas, junto }) => ({
    clave: k,
    nombre: formasDe(suyas, k)[0],
    junto: junto.slice(0, 3),
    notas: suyas,
    sinEtiqueta: suyas.filter((n) => !conEtiqueta(n, k)).length,
    pendientes: suyas.filter((n) => n.estado !== 'resuelta').length,
    desde: suyas.reduce((m, n) => Math.min(m, n.creada), Infinity),
  }));
}

/** Etiqueta que corresponde a un tema: la que ya se use para él o, si no hay, su palabra. */
export function etiquetaDe(notas, tema) {
  const usadas = new Map();
  for (const n of notas) for (const e of n.etiquetas) if (raiz(e) === tema) usadas.set(clave(e), { e, n: (usadas.get(clave(e))?.n ?? 0) + 1 });
  const [mas] = [...usadas.values()].sort((a, b) => b.n - a.n);
  return mas?.e ?? formasDe(notas, tema)[0] ?? tema;
}

/**
 * Las notas que más se parecen a una, por las palabras y etiquetas que comparten: pesan más
 * las que salen en pocas notas. Entrega [{ nota, comparte }], para poder decir por qué.
 */
export function parecidas(notas, nota, { evitar = new Set(), maximo = 8 } = {}) {
  const palabrasY = (n) => new Map([...palabrasDe(n), ...n.etiquetas.map((e) => [raiz(e), `#${e}`]).filter(([r]) => r !== raiz('reflexion'))]);
  const suyas = palabrasY(nota);
  const otras = notas.filter((n) => n.id !== nota.id && !evitar.has(n.id)).map((n) => ({ n, palabras: palabrasY(n) }));
  const cuantas = new Map([...suyas.keys()].map((p) => [p, 1 + otras.filter((o) => o.palabras.has(p)).length]));
  const total = otras.length + 1;
  const rara = Math.max(4, total * 0.03);
  return otras.map(({ n, palabras }) => {
    const comunes = [...suyas.keys()].filter((p) => palabras.has(p)).sort((a, b) => cuantas.get(a) - cuantas.get(b));
    const peso = comunes.reduce((s, p) => s + Math.log((total + 1) / cuantas.get(p)), 0) / Math.sqrt(palabras.size + 4);
    return { nota: n, comunes, peso };
  }).filter(({ comunes }) => comunes.length > 1 || (comunes.length && cuantas.get(comunes[0]) <= rara))
    .sort((a, b) => b.peso - a.peso || b.nota.creada - a.nota.creada)
    .slice(0, maximo)
    .map(({ nota: n, comunes }) => ({ nota: n, comparte: comunes.slice(0, 3).map((p) => suyas.get(p)) }));
}
