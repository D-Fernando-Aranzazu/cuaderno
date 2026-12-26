// Notas inventadas para las pruebas: parecen de WhatsApp, pero ninguna es real.
const REFLEXIONES = [
  'A veces el miedo a decidir pesa más que la decisión misma. Hoy aplacé otra vez la llamada y el cansancio fue el mismo',
  'La amistad también es paciencia: esperar sin llevar la cuenta de quién escribió primero',
  'Caminar de noche ordena la cabeza mejor que cualquier lista. El silencio de la calle hace la mitad del trabajo',
  'Spinoza dice que el deseo es la esencia: entonces no se trata de apagarlo sino de entender hacia dónde empuja',
  'Me di cuenta de que discuto para tener razón y no para entender. Con mi hermano me pasa siempre',
  'El miedo se disfraza de prudencia. Cuando digo que lo voy a pensar, casi siempre ya decidí que no',
  'Qué raro extrañar una ciudad en la que nunca fui feliz. La memoria edita sin permiso',
  'Trabajar sin descanso no es disciplina, es no saber qué hacer con el silencio',
  'La libertad se parece más a elegir la carga que a no llevar ninguna',
  'Leer despacio es otra forma de paciencia. Dos páginas bien leídas me duran toda la semana',
];
const SIMPLES = [
  'Press inclinado 50 lb: 12, 9, 8 #gym', 'Comprar pan, leche y café #compras', 'Clave del wifi de la oficina: preguntar a Marta #dato',
  'https://ejemplo.com/articulo-sobre-ciudades #enlace', 'Pagar el recibo de la luz antes del 15 #plata',
  '- [ ] Llamar al taller\n- [x] Pedir la cotización\n- [ ] Medir la mesa #mesa', 'Reunión el jueves a las 3 en la sala pequeña #trabajo',
  'Talla de los zapatos: 41', 'Sentadilla 80 lb: 10, 10, 8. Descanso de 2 minutos #gym', 'El bus de las 6:10 llega siempre a las 6:20',
];
const ESTADOS = ['abierta', 'retomar', 'abierta', 'resuelta', 'retomar'];

/** Notas con la misma forma que guardaba la 2.3, siempre iguales para poder comparar. */
export function inventar(cuantas, { ahora = Date.now(), cadaCuanto = 5.2e6, reflexiones = 0.45, extra = {} } = {}) {
  return Array.from({ length: cuantas }, (_, i) => {
    const esReflexion = (i * 0.618034) % 1 < reflexiones;
    const base = esReflexion ? `${REFLEXIONES[i % REFLEXIONES.length]} (${i}) #reflexion` : `${SIMPLES[i % SIMPLES.length]} (${i})`;
    const creada = ahora - 6e5 - i * cadaCuanto;
    return {
      id: `wa-inventada-${i}`, texto: base, etiquetas: [...base.matchAll(/(?<![\w/])#([a-z]+)/g)].map((m) => m[1]),
      estado: ESTADOS[i % ESTADOS.length], creada, modificada: creada, origen: 'whatsapp',
      adjuntos: [], fijada: false, continua: null, vuelve: null, borrada: null, ...extra,
    };
  });
}
