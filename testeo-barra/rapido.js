// Arranque rápido: si ya hubo sesión en este celular, abre la estructura de una (sin cartel de login)
try { if (localStorage.getItem("shSesion") === "1") document.documentElement.classList.add("sesion"); } catch (e) {}
