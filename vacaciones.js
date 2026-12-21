/* Cartel emergente de vacaciones. Se muestra una vez por visita y se retira solo desde el 9 de enero de 2027. */
(function () {
  if (new Date() >= new Date(2027, 0, 9)) return;
  try { if (sessionStorage.getItem("vacOk")) return; } catch (e) {}
  function armar() {
    if (document.getElementById("vacPop")) return;
    var f = document.createElement("div");
    f.id = "vacPop";
    f.setAttribute("role", "dialog");
    f.setAttribute("aria-modal", "true");
    f.setAttribute("aria-labelledby", "vacTit");
    f.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:rgba(38,43,48,.82);display:flex;align-items:center;justify-content:center;padding:18px;font-family:Barlow,Arial,sans-serif";
    var c = document.createElement("div");
    c.style.cssText = "background:#fff;color:#262B30;border-radius:14px;border-top:8px solid #F26A1B;max-width:420px;width:100%;padding:26px 22px 22px;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.45)";
    var t = document.createElement("h2");
    t.id = "vacTit";
    t.textContent = "Cerrado por vacaciones";
    t.style.cssText = "margin:0 0 10px;font-size:26px;line-height:1.15;font-weight:800";
    var p1 = document.createElement("p");
    p1.textContent = "Del 23 de diciembre al 8 de enero.";
    p1.style.cssText = "margin:0 0 6px;font-size:20px;font-weight:700;color:#F26A1B";
    var p2 = document.createElement("p");
    p2.textContent = "Volvemos el lunes 11 de enero. Podés dejarnos tu consulta por WhatsApp y te respondemos al volver.";
    p2.style.cssText = "margin:0 0 18px;font-size:17px;line-height:1.4";
    var w = document.createElement("a");
    w.href = "https://wa.me/5491167489192?text=" + encodeURIComponent("Hola, les escribo por una consulta. Vi que están de vacaciones.");
    w.textContent = "Dejar consulta por WhatsApp";
    w.style.cssText = "display:block;background:#147A3F;color:#fff;text-decoration:none;font-weight:700;font-size:18px;padding:13px 16px;border-radius:8px;margin-bottom:10px";
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = "Entendido";
    b.style.cssText = "display:block;width:100%;background:#fff;color:#262B30;border:2px solid #262B30;font:700 17px Barlow,Arial,sans-serif;padding:11px 16px;border-radius:8px;cursor:pointer";
    function cerrar() {
      try { sessionStorage.setItem("vacOk", "1"); } catch (e) {}
      document.removeEventListener("keydown", tecla);
      if (f.parentNode) f.parentNode.removeChild(f);
    }
    function tecla(e) { if (e.key === "Escape") cerrar(); }
    b.addEventListener("click", cerrar);
    f.addEventListener("click", function (e) { if (e.target === f) cerrar(); });
    document.addEventListener("keydown", tecla);
    c.appendChild(t); c.appendChild(p1); c.appendChild(p2); c.appendChild(w); c.appendChild(b);
    f.appendChild(c);
    document.body.appendChild(f);
    b.focus();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", armar);
  else armar();
})();
