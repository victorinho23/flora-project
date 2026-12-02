// src/features/config/api.js
// Centraliza la url del backend y la forma de hacer las peticiones

export const API_URL = import.meta.env.VITE_API_URL;

// el servidor de afuera (el nginx del hosting) no deja pasar envios de mas de 1 MB,
// y una foto del celular pesa 3 a 5 MB: antes de subirla se achica en el navegador
// (maximo 1600 px de lado, en WebP o JPG) para que quede por debajo de ~900 KB y suba rapido
const MAX_BYTES = 900 * 1024;

async function shrinkImage(file) {
    if (!(file instanceof File) || !/^image\/(jpeg|jpg|png|webp)$/.test(file.type) || file.size <= MAX_BYTES * 0.75) return file;
    try {
        const bitmap = await createImageBitmap(file);
        // se prueba primero grande y con buena calidad; si sigue pesada, mas chica
        for (const [side, quality] of [[1600, 0.82], [1280, 0.72], [1024, 0.65]]) {
            const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(bitmap.width * scale);
            canvas.height = Math.round(bitmap.height * scale);
            canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            // algunos navegadores (Safari viejo) no saben hacer WebP: ahi se usa JPG
            let blob = await new Promise((done) => canvas.toBlob(done, "image/webp", quality));
            if (!blob || blob.type !== "image/webp") blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", quality));
            if (blob && blob.size <= MAX_BYTES) {
                const ext = blob.type === "image/webp" ? "webp" : "jpg";
                return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.${ext}`, { type: blob.type });
            }
        }
    } catch {
        // si no se pudo achicar se manda como esta
    }
    return file;
}

// achica todas las fotos que lleve el formulario
async function shrinkForm(form) {
    const out = new FormData();
    for (const [key, value] of form.entries()) {
        const next = await shrinkImage(value);
        if (next instanceof File) out.append(key, next, next.name);
        else out.append(key, next);
    }
    return out;
}

// Hace la peticion al backend con el token de la sesion
// si el backend responde error se lanza con su mensaje para mostrarlo en la alerta
export async function request(path, { method = "GET", body, isForm = false } = {}) {
    const token = sessionStorage.getItem("token");
    if (isForm && body instanceof FormData) body = await shrinkForm(body);

    let response;
    try {
        response = await fetch(`${API_URL}${path}`, {
            method,
            headers: {
                ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            // con imagenes se manda FormData, si no se manda JSON
            body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
        });
    } catch {
        throw new Error("Pérdida de conexión con el servidor, intenta de nuevo en unos minutos.");
    }

    const data = await response.json().catch(() => ({}));

    // si el token vencio se cierra la sesion y se manda al login
    if (response.status === 401 && token) {
        // el login avisa que la sesion vencio (ver takeLogoutReason en logoutService)
        sessionStorage.setItem("flora-motivo-cierre", "expirada");
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");
        window.location.href = "/auth";
    }

    // sin permiso: se avisa para que la pantalla vuelva a pedir los permisos y esconda lo que ya no puede usar
    if (response.status === 403) {
        window.dispatchEvent(new Event("flora:forbidden"));
    }

    if (!response.ok) {
        // 413 = el envio pesa mas de lo que deja el servidor (casi siempre una foto)
        const fallback = response.status === 413 ? "La foto pesa demasiado para el servidor. Prueba con otra más liviana." : "Ocurrió un error en el servidor";
        const error = new Error(data.error || fallback);
        error.status = response.status;
        error.field = data.field;
        error.data = data;
        throw error;
    }

    return data;
}

// Arma el FormData para los formularios que llevan imagen
// fileField es el nombre del campo donde va el archivo (ej: userImage)
export function toFormData(data, fileField) {
    const formData = new FormData();

    Object.entries(data).forEach(([key, value]) => {
        if (key === fileField) {
            if (value?.[0]) formData.append(fileField, value[0]);
            return;
        }
        if (value === undefined || value === null) return;
        formData.append(key, value);
    });

    return formData;
}
