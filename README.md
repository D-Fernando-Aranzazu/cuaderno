# Cuaderno

Un cuaderno de ideas para una sola persona. Abre con el cursor listo, guarda con un toque, funciona sin internet y no usa IA, cuentas ni notificaciones. Las notas viven solo en el dispositivo.

**Abrir la app:** <https://d-fernando-aranzazu.github.io/cuaderno/>

## Qué hace

- **Escribir.** Un toque guarda. El borrador se conserva aunque se cierre la app. En el computador, `Ctrl + Enter` guarda.
- **Guardado comprobado.** La app dice «guardada» solo cuando el disco lo confirmó. Si tarda, lo dice; si falla, explica por qué, conserva lo escrito y ofrece Reintentar. En Más se ve cuántas notas hay de verdad en el disco.
- **Reflexiones y simples notas.** Una nota con `#reflexion` es una reflexión y lleva estado: Abierta (círculo vacío), Para retomar (medio) o Resuelta (lleno). Todo lo demás es una simple nota o un dato: se guarda, se busca y no queda pendiente. En Notas se ven por separado, y el farol de cada una la pasa de un grupo al otro con un toque.
- **Seleccionar varias.** Mantén presionada una nota y toca las demás; mantén presionada otra para elegir todas las del medio, o usa Todas para las del filtro. Se les cambia el estado, el grupo o las etiquetas, o van a la papelera, de una vez y con Deshacer. El botón atrás sale de la selección.
- **Temas.** Muestra las palabras que vuelven en tus reflexiones y todavía no son etiqueta. Cada una abre juntas las que hablan de eso, de la más vieja a la más nueva, y con un toque quedan todas con su etiqueta. Son cuentas sobre tus palabras, sin IA.
- **Fotos.** Con el botón de imagen, pegando una copiada, arrastrándola en el computador o con «Compartir» desde la galería u otra app. Se reducen para ocupar poco y pierden los datos ocultos, como la ubicación.
- **Notas de voz.** Se graban en el dispositivo, sin internet, y se escuchan a 1×, 1,5× o 2×. Guardar mientras grabas incluye el audio. Mantén presionado el icono de la app para empezar grabando.
- **Dictar.** Se activa en Más. Con un toque sigue escuchando, también en las pausas, hasta que lo detengas; muestra lo que va oyendo y lo pone donde está el cursor. «Punto y aparte», «punto y seguido» y «nuevo párrafo» marcan el texto. Se apaga al salir de Escribir o de la app, y tras tres minutos en silencio.
- **Pendientes.** El botón Lista crea casillas (`- [ ]`, las mismas de Obsidian) que se marcan con un toque.
- **Etiquetas dentro del texto.** `#spinoza #mesa`. Se sugieren mientras escribes. `#Reflexión` y `#reflexion` cuentan como la misma.
- **Lo último en esa etiqueta.** Al escribir `#gym` aparece tu nota anterior de `#gym`; con `#spinoza`, tu última idea.
- **Repetir.** Junto a «Lo último» hay un botón que copia esa nota en el borrador: cambias los pesos o la lista de mercado y guardas. Las casillas llegan sin marcar.
- **Vuelve.** Elige un día y la nota te espera ese día arriba en Escribir, hasta que la marques lista o la dejes para otro. No hay notificaciones: aparece al abrir la app. En Notas, el filtro «Vuelven» las ordena por fecha.
- **Renombrar una etiqueta.** Filtra por ella en Notas y toca Renombrar: cambia en todas las notas a la vez, y si la nueva ya existe quedan juntas.
- **Buscar.** Palabras sin importar tildes, y `#etiqueta` aunque esté a medias. Filtros por estado, fotos, pendientes, voz y enlaces. Lo que buscas sale resaltado.
- **Notas unidas.** «Continuar la idea» hace que una nota nazca de otra, y al abrir cualquiera se ve el hilo completo en orden. «Conectar» une notas que hablan de lo mismo: sugiere las que se parecen y dice por qué. En la lista, un eslabón cuenta con cuántas va cada nota y las abre juntas. Desde la selección se conectan entre sí o se unen varias en una sola, sin perder texto: las otras quedan en la papelera.
- **Una idea vieja al día.** En Escribir reaparece una reflexión de hace más de un mes, primero las que siguen sin resolver.
- **Domingo.** Notas por etiqueta, lo que más se repite, las reflexiones que siguen abiertas y una vieja al azar.
- **Ordenar.** Las notas sin etiqueta, de a una, para ratos muertos.
- **Fijar y compartir.** Deja una nota arriba, o envíala con sus fotos a otra app.
- **Papelera.** Nada se borra sin pasar por ella y no se vacía sola.

## Probarlo en el computador

Necesita [Node.js](https://nodejs.org) 22 o posterior. En Windows, doble clic en `Probar en este computador.bat`. O bien:

```
npm start
```

y abre <http://localhost:8734>.

> Las notas pertenecen a la dirección donde se escriben. Lo que anotes en `localhost` no aparece en la versión publicada; pásalo con una copia (Más, Exportar y copias).

## Publicarlo en GitHub Pages

Android solo instala apps servidas por HTTPS, y GitHub Pages lo da gratis. El repositorio debe ser público (en el plan gratuito): se publica **el código, nunca tus notas**.

1. En <https://github.com/new> crea un repositorio llamado `cuaderno`, público y sin archivos iniciales.
2. En esta carpeta, cambiando `TU_USUARIO`:
   ```
   git remote add origin https://github.com/TU_USUARIO/cuaderno.git
   git push -u origin main
   ```
3. En el repositorio: **Settings → Pages → Deploy from a branch → `main` y `/ (root)` → Save**.
4. En un par de minutos queda en `https://TU_USUARIO.github.io/cuaderno/`.

Elige bien el nombre: si luego cambias la dirección, el celular empieza un cuaderno vacío (recuperable con una copia).

## Instalarlo en Android

1. Abre la dirección en **Chrome**.
2. Menú de tres puntos, **Añadir a pantalla de inicio**, **Instalar**. También está en Más, Instalar Cuaderno.
3. Ábrelo una vez con internet. Desde ahí funciona en modo avión.

Al mantener presionado el icono salen accesos directos a Escribir, Buscar y Domingo.

## Traer el chat de WhatsApp

En el chat: tres puntos, **Más**, **Exportar chat**, **Incluir archivos** (o **Sin archivos** para solo el texto), y elige **Cuaderno** en la lista. Si no aparece, guarda el archivo y ábrelo en Más, Importar de WhatsApp (acepta `.txt` y `.zip`), o pega el texto.

La app deduce si el chat usa día/mes o mes/día, que depende del celular y no del idioma, y muestra las fechas antes de guardar. Importar el mismo chat otra vez no duplica notas. Si ya lo habías importado sin archivos, impórtalo otra vez con ellos: cada nota que tenía pie de foto recibe la suya. Videos, stickers y documentos no se importan.

## Copias y Obsidian

En Más, Exportar y copias:

- **Recordatorio de copia.** Escribir muestra un botón cuando hay notas que solo existen en el dispositivo: desde 10 notas la primera vez, y después cada semana si cambiaron al menos 5.
- **Copia automática en una carpeta.** Se elige una vez en Más → Exportar y copias (Chrome 132 o más reciente en Android). Mantiene `cuaderno-copia.json` y la carpeta `cuaderno-archivos` con fotos y audios, sin cifrar; sirve, por ejemplo, con Syncthing. Es solo de salida: no lee cambios de la carpeta ni borra nada en ella. Android puede quitar el permiso al cerrar la app; entonces Escribir muestra «Poner al día».
- **Copia completa.** Un `.zip` con las notas en JSON, las fotos y los audios. Restaura o une cuadernos: ante una nota repetida, gana la editada más tarde, y se avisa cuántas se quedaron como estaban por eso.
- **Solo el texto, en JSON.** Más liviano, sin fotos ni audios.
- **Markdown por etiqueta.** Descomprime en la bóveda: crea la carpeta `Cuaderno` con un archivo por etiqueta. Una nota con dos etiquetas aparece en los dos archivos. Las fotos y audios van en `Cuaderno/adjuntos`.
- **Markdown por día.** Crea `Diario/Cuaderno/`, con líneas `- 07:40 texto #gym`, para que las consultas de tipo `tag:#gym path:Diario` las encuentren.

**No hay sincronización automática.** Desinstalar la app o borrar los datos del sitio elimina las notas: guarda copias.

En el JSON, `continua` es el identificador de la nota de la que nace otra, y `conexiones` la lista de identificadores de notas relacionadas, escrita en las dos de cada pareja. Una copia sin `conexiones` se importa igual y no borra las que ya haya. Un identificador que no exista se ignora.

## Privacidad

- La página tiene prohibido conectarse con otros sitios (`Content-Security-Policy` en `index.html`).
- Las notas no van cifradas: las protege el bloqueo del dispositivo.
- Las notas de voz no salen del dispositivo. Convertir voz en texto con el navegador es otra cosa: viene apagado, se activa en Más y, mientras escucha, Chrome envía el audio a los servidores de Google. El dictado del teclado es aparte y depende de tu teclado.

## Para modificarlo

HTML, CSS y JavaScript sin dependencias ni compilación.

| Dónde | Qué |
|---|---|
| `js/whatsapp.js` | Importador |
| `js/resumen.js` | Domingo y notas que reaparecen |
| `js/etiquetas.js`, `js/busqueda.js` | Etiquetas y búsqueda |
| `js/exportar.js`, `js/zip.js` | JSON, Markdown y ZIP |
| `js/adjuntos.js`, `js/grabadora.js` | Fotos y notas de voz |
| `js/dictado.js`, `js/voz.js` | Dictado: la lógica, y su unión con el navegador |
| `js/tareas.js` | Pendientes |
| `js/iconos.js`, `js/resaltar.js` | Iconos y resaltado de la búsqueda |
| `js/temas.js` | Temas de las reflexiones y notas parecidas |
| `js/lazos.js`, `js/conectar.js` | Hilos, conexiones y unir notas |
| `js/notas.js` | Forma de una nota, grupos y estados |
| `js/bd.js`, `js/almacen.js` | IndexedDB y notas en memoria |
| `js/acciones.js`, `js/avisos.js` | Lo que se hace con una o varias notas, y cómo se confirma |
| `js/fila.js`, `js/seleccion.js` | Una nota en la lista, y elegir varias |
| `js/vistas/` | Una pantalla por archivo |
| `js/actualizacion.js`, `sw.js` | Versiones nuevas, modo sin conexión y «Compartir con» |

```
npm run version-sw       # después de cualquier cambio: avisa al celular que hay versión nueva
npm test                 # lógica e importador, con los ejemplos de pruebas/ejemplos
npm run test-navegador   # todo en Chrome real, con perfil temporal (necesita el historial de git y sus etiquetas)
```

Cada parte de `pruebas/navegador/` se puede correr sola. Usan notas inventadas, pantalla de celular y toques de dedo, y miran lo que quedó en el disco: con 300 y 3.000 notas, con dos ventanas, con el disco lento o fallando, en segundo plano, sin internet y actualizando desde la 1.0 y la 2.3.0 reales. Para comparar tiempos con otra versión:

```
node pruebas/navegador/medir.mjs 3000
CUADERNO=/carpeta/de/otra/version node pruebas/navegador/medir.mjs 3000
```

La versión se cambia en `package.json` y en `js/version.js`.
