// src/app/app.jsx
// Punto de arranque: monta el router y vigila la inactividad para cerrar la sesion
import { useEffect, Suspense } from "react";
import { RouterProvider } from "react-router-dom";
import Swal from "sweetalert2";
import router from "@/app/router";
import { setLogoutReason } from "@/features/auth/services/logoutService";

// Minutos sin actividad antes de cerrar la sesion
const IDLE_MINUTES = 10;
// segundos antes de cerrar en los que se le avisa a la persona para que alcance a quedarse
const WARNING_SECONDS = 60;

export default function App(){
  useEffect(() => {
    let warningTimer;
    let logoutTimer;
    let countdown;
    let warningOpen = false;

    // sin sesion o ya en el login no hay nada que cerrar
    // la carta publica (QR de las mesas) no cuenta como sesion: ahi no se cierra nada
    const loggedIn = () => router.state.location.pathname !== "/auth" && !router.state.location.pathname.startsWith("/carta") && Boolean(sessionStorage.getItem("token"));

    // se cierra la sesion y en el login sale el aviso de por que (ver AuthLayout)
    const logout = async () => {
      if (!loggedIn()) return;
      warningOpen = false;
      clearInterval(countdown);
      Swal.close();
      setLogoutReason("inactividad");
      await router.navigate("/auth");
    };

    // aviso un minuto antes con cuenta regresiva y un boton para seguir conectado
    const warn = () => {
      if (!loggedIn()) return;
      warningOpen = true;
      let left = WARNING_SECONDS;
      Swal.fire({
        icon: "warning",
        iconColor: "var(--color-tertiary-800)",
        title: "¿Sigues ahí?",
        html: `Por seguridad tu sesión se cerrará en <b id="flora-cuenta">${left}</b> segundos por inactividad.`,
        confirmButtonText: "Seguir conectado",
        allowOutsideClick: false,
        customClass: {
          popup: "rounded-m3-xl",
          title: "text-br-s950",
          confirmButton: "m3-state bg-bg-s950 px-6 py-2.5 rounded-m3-full text-white",
        },
        buttonsStyling: false,
        didOpen: () => {
          countdown = setInterval(() => {
            left -= 1;
            const label = document.getElementById("flora-cuenta");
            if (label) label.textContent = String(Math.max(left, 0));
          }, 1000);
        },
        willClose: () => clearInterval(countdown),
      }).then((result) => {
        warningOpen = false;
        if (result.isConfirmed) restart(true);
      });
    };

    // Cada vez que el usuario hace algo se reinicia el contador
    // (mientras esta el aviso abierto solo cuenta tocar "Seguir conectado", para que no se cierre solo con mover el mouse)
    const restart = (force = false) => {
      if (warningOpen && force !== true) return;
      clearTimeout(warningTimer);
      clearTimeout(logoutTimer);
      warningTimer = setTimeout(warn, (IDLE_MINUTES * 60 - WARNING_SECONDS) * 1000);
      logoutTimer = setTimeout(logout, IDLE_MINUTES * 60000);
    };

    // Eventos que cuentan como actividad del usuario
    const events = ["mousemove", "mousedown", "keydown", "scroll", "touchstart"];
    events.forEach((event) => window.addEventListener(event, restart, { passive: true }));
    restart();

    // Limpieza: quita los contadores y los eventos cuando se desmonta
    return () => {
      clearTimeout(warningTimer);
      clearTimeout(logoutTimer);
      clearInterval(countdown);
      events.forEach((event) => window.removeEventListener(event, restart));
    };
  }, []);

  // mientras llega la parte de una pagina (la primera vez que se entra) se ve un cargando corto
  return (
    <Suspense fallback={<div className="min-h-dvh grid place-items-center bg-bg-p500" role="status" aria-label="Cargando"><span className="w-10 h-10 rounded-m3-full border-4 border-bd-t300 border-t-bd-t900 animate-spin" /></div>}>
      <RouterProvider router={router}/>
    </Suspense>
  );
}
