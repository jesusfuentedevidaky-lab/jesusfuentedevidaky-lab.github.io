(() => {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    });
  }

  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return;

  const KEY = 'instalar-cerrado';
  try {
    const t = Number(localStorage.getItem(KEY));
    if (t && Date.now() - t < 14 * 24 * 3600 * 1000) return;
  } catch (e) {}

  let barra = null;

  function ocultar() {
    if (barra) barra.remove();
    barra = null;
    document.body.classList.remove('con-barra-instalar');
  }

  function cerrar() {
    try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
    ocultar();
  }

  function mostrar(texto, onInstalar) {
    if (barra) return;
    barra = document.createElement('div');
    barra.className = 'barra-instalar';
    barra.setAttribute('role', 'region');
    barra.setAttribute('aria-label', 'Instalar la app');
    const img = document.createElement('img');
    img.src = 'img/icono-192.png';
    img.alt = '';
    const span = document.createElement('span');
    span.textContent = texto;
    barra.append(img, span);
    if (onInstalar) {
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'bi-ok';
      ok.textContent = 'Instalar';
      ok.addEventListener('click', onInstalar);
      barra.append(ok);
    }
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'bi-x';
    x.setAttribute('aria-label', 'Cerrar');
    x.textContent = '✕';
    x.addEventListener('click', cerrar);
    barra.append(x);
    document.body.append(barra);
    document.body.style.setProperty('--alto-barra-instalar', barra.offsetHeight + 'px');
    document.body.classList.add('con-barra-instalar');
  }

  let evento = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    evento = e;
    mostrar('Instala la app de la iglesia', async () => {
      const ev = evento;
      evento = null;
      ocultar();
      if (ev) { try { await ev.prompt(); } catch (err) {} }
    });
  });
  window.addEventListener('appinstalled', ocultar);

  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios && !/CriOS|FxiOS/.test(ua)) {
    const poner = () => mostrar('Instala la app: toca Compartir y luego «Añadir a pantalla de inicio»');
    if (document.body) poner(); else document.addEventListener('DOMContentLoaded', poner);
  }
})();
