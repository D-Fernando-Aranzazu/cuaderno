/** Crea un elemento: h('button', { class: 'x', onclick: f }, 'Texto', otroNodo). El texto entra siempre como texto. */
export function h(tipo, props = {}, ...hijos) {
  const el = document.createElement(tipo);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
