// Arranque: sin zoom con dos dedos y chequeo de versión (archivo externo porque la política de seguridad no permite scripts dentro de la página)
["gesturestart","gesturechange","gestureend"].forEach(function (e) { document.addEventListener(e, function (x) { x.preventDefault(); }); });
["touchstart", "touchmove"].forEach(function (e) { document.addEventListener(e, function (x) { if (x.touches && x.touches.length > 1) x.preventDefault(); }, { passive: false }); });
document.addEventListener("dblclick", function (x) { x.preventDefault(); });
(function () {
  try {
    var s = document.querySelector('script[src^="app.js"]');
    var cur = (s.getAttribute("src").match(/v=(\d+)/) || [])[1];
    window.__ver = cur;
    var barra = null, ESTILO = "position:fixed;top:0;left:0;right:0;z-index:2147483000;border:0;margin:0;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 10px;font:700 15px/1.25 system-ui,-apple-system,sans-serif;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.3);";
    function recargar() { location.replace(location.pathname + "?r=" + Date.now()); }
    // cartel fijo arriba: hay una versión nueva y se actualiza con un toque
    function mostrar() {
      if (barra || !document.body) return;
      barra = document.createElement("button");
      barra.type = "button"; barra.id = "updbar";
      barra.textContent = "🔄 Hay una actualización nueva · Tocá acá para actualizar";
      barra.style.cssText = ESTILO + "background:#f9c900;color:#1a1a1a;cursor:pointer";
      barra.addEventListener("click", function () {
        barra.textContent = "Actualizando…";
        try { localStorage.setItem("updHecho", "1"); } catch (e) {}
        recargar();
      });
      document.body.appendChild(barra);
    }
    // después de actualizar con el cartel: aviso verde de 3 segundos
    try {
      if (localStorage.getItem("updHecho")) {
        localStorage.removeItem("updHecho");
        var ok = document.createElement("div");
        ok.textContent = "✔ App actualizada";
        ok.style.cssText = ESTILO + "background:#1e8e3e;color:#fff;pointer-events:none";
        document.body.appendChild(ok);
        setTimeout(function () { ok.remove(); }, 3000);
      }
    } catch (e) {}
    function chequear(auto) {
      return fetch(location.pathname + "?c=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (x) {
        var m = x.match(/app\.js\?v=(\d+)/);
        if (!m || !cur || m[1] === cur) return;
        if (auto && !sessionStorage.getItem("upd" + m[1])) { sessionStorage.setItem("upd" + m[1], 1); recargar(); return; }
        mostrar();
      }).catch(function () {});
    }
    chequear(true);
    setInterval(function () { if (!document.hidden) chequear(false); }, 180000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) chequear(false); });
    window.addEventListener("online", function () { chequear(false); });
  } catch (e) {}
})();
