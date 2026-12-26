// Iconos de línea, con el mismo trazo que los de index.html.
const SVG = 'http://www.w3.org/2000/svg';
const TRAZOS = {
  atras: 'M14.5 5.5L8 12l6.5 6.5',
  adelante: 'M9.5 5.5L16 12l-6.5 6.5',
  vuelve: 'M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v3.6h3.6M12 8v4.3l2.8 1.7',
  listo: 'M5 12.5l4.5 4.5L19 7.5',
  repetir: 'M5 10a7 7 0 0 1 12-3l2 2M19 4.5V9h-4.5M19 14a7 7 0 0 1-12 3l-2-2M5 19.5V15h4.5',
  foto: 'M6 5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM4 17l5-4 3 2.4 4-4.4 5 5M8.5 9.4v.1',
  compartir: 'M12 15V4M8 7.5L12 3.8l4 3.7M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12',
  fijar: 'M8 4h8M9.5 4v6L7 13.5h10L14.5 10V4M12 13.5V20',
  papelera: 'M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.5 11v5M13.5 11v5',
  sonar: 'M8 5.5v13l10.5-6.5z',
  pausa: 'M8.5 6v12M15.5 6v12',
  farol: 'M9.2 6.5a2.8 2.8 0 0 1 5.6 0M7.5 6.5h9M8.3 6.5L7.2 17.5h9.6L15.7 6.5M6 20.5h12M7.2 17.5L6 20.5M16.8 17.5L18 20.5M12 9.8c1.3 1.3 1.7 2.2 1.7 3a1.7 1.7 0 0 1-3.4 0c0-.8.4-1.7 1.7-3z',
  hoja: 'M7 4h7l4 4v11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5.5A1.5 1.5 0 0 1 7.5 4zM13.5 4v4.5H18M9 12.5h6M9 16h4',
  etiqueta: 'M4 5.5V11l8.5 8.5a1.6 1.6 0 0 0 2.3 0l4.7-4.7a1.6 1.6 0 0 0 0-2.3L11 4H5.5A1.5 1.5 0 0 0 4 5.5zM8 8v.1',
  estado: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 4v16M12 8l-4.5 2M12 12l-5.5 2.4M12 16l-3.5 1.5',
  cerrar: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  elegir: 'M4 7l1.7 1.7L8.5 5.8M4 16l1.7 1.7 2.8-2.9M12 7.5h8M12 16.5h8',
  lazo: 'M10 13.5a3.5 3.5 0 0 0 5 .2l3.3-3.3a3.5 3.5 0 0 0-5-5L12 6.7M14 10.5a3.5 3.5 0 0 0-5-.2l-3.3 3.3a3.5 3.5 0 0 0 5 5l1.3-1.3',
  temas: 'M5 9.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M14.5 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12.5 16.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M9.5 11.2l3.5 3.4M9.9 9l4.7-1.5M16.2 9l-.5 4.5',
};

export function icono(nombre) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const trazo = document.createElementNS(SVG, 'path');
  trazo.setAttribute('d', TRAZOS[nombre]);
  svg.append(trazo);
  return svg;
}
