// src/features/auth/services/logoutService.js
// Cerrar sesión eliminando el JWT y los datos del usuario

export function logout() {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
}

// por que se cerro la sesion sola ("inactividad" o "expirada"); el login lo lee una vez y avisa
const REASON_KEY = "flora-motivo-cierre";

export function setLogoutReason(reason) {
    try {
        sessionStorage.setItem(REASON_KEY, reason);
    } catch {
        // si no se puede guardar solo no sale el aviso
    }
}

export function takeLogoutReason() {
    try {
        const reason = sessionStorage.getItem(REASON_KEY);
        sessionStorage.removeItem(REASON_KEY);
        return reason;
    } catch {
        return null;
    }
}

// Usuario que inicio sesion (nombre, grupo y permisos)
export function getSessionUser() {
    try {
        return JSON.parse(sessionStorage.getItem("user")) ?? null;
    } catch {
        return null;
    }
}
