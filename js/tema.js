// Se carga antes que el resto para que la pantalla no parpadee en blanco.
(function () {
  const COLORES = { oscuro: '#12242a', claro: '#e9efec' };
  window.aplicarTema = function (elegido) {
    const claro = elegido === 'claro'
      || (elegido === 'sistema' && matchMedia('(prefers-color-scheme: light)').matches);
    const tema = claro ? 'claro' : 'oscuro';
    document.documentElement.dataset.tema = tema;
    document.querySelector('meta[name="theme-color"]').content = COLORES[tema];
  };
  let guardado = null;
  try { guardado = localStorage.getItem('cuaderno:tema'); } catch { /* sin permiso: queda oscuro */ }
  window.aplicarTema(guardado || 'oscuro');
})();
