// Arranque rápido: si ya entraste en este celular, muestra el panel de una en vez del cartel de Google
try { if (localStorage.getItem("shSesion") === "1") document.documentElement.classList.add("sesion"); } catch (e) {}
