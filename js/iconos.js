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
  papelera: 'M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.400L17 7M10.5 11v5M13.5 11v5',
  sonar: 'M8 5.5v13l10.5-6.5z',
  pausa: 'M8.5 6v12M15.5 6v12',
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
