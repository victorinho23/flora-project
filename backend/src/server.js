// Importamos dotenv para cargar las variables del archivo .env
// va primero para que todo lo demas ya las encuentre
import dotenv from "dotenv";

dotenv.config();

// Importamos la instancia de la aplicación Express ya configurada
// app.js se encarga de middlewares, rutas y configuración general.
import app from "./app.js";
import { pool } from "./config/db.js";

// Definimos el puerto del servidor
// Se prioriza el valor definido en el entorno (produccion)
// y se usa 4000 como valor por defecto en desarrollo
const PORT = process.env.PORT || 4000;

// Iniciamos el servidor HTTP usando la app de Express
// listen levanta el servidor y queda a la espera de peticiones
const server = app.listen(PORT, () => {
    // Log informativo indicando que el servidor esta corriendo
    console.log(`Servidor backend de Flora corriendo en http://localhost:${PORT}`);
});

// una promesa que falla sin catch queda en el log en vez de pasar desapercibida
process.on("unhandledRejection", (reason) => {
    console.error("PROMESA SIN MANEJAR", reason);
});

// al apagar o reiniciar (systemd manda SIGTERM) se terminan las peticiones que van y se cierran las conexiones a la base
const shutdown = (signal) => {
    console.log(`${signal}: cerrando el backend...`);
    server.close(() => pool.end().finally(() => process.exit(0)));
    // si algo se queda colgado, a los 10 segundos se cierra igual
    setTimeout(() => process.exit(1), 10000).unref();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
