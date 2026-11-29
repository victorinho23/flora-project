// src/features/orders/services/tableCallService.js
// llamados de las mesas desde la carta del QR ("llamar al mesero" y "pedir la cuenta")
// se revisan solos cada 5 segundos en cualquier pantalla (y apenas vuelves a la pestaña); cuando llega uno nuevo sale un aviso arriba a la derecha
// con el boton "Atender", y en la campana quedan todos los pendientes. Le llega a quien puede ver las ordenes
import { useSyncExternalStore } from "react";
import Swal from "sweetalert2";
import { request } from "@/features/config";
import { can } from "@/features/auth/services/accessService";

const CHECK_MS = 5 * 1000;

let state = { items: [] };
const listeners = new Set();
let timer = null;
// llamados que ya se avisaron en esta pantalla (para no repetir el aviso)
const notified = new Set();

const emit = () => listeners.forEach((listener) => listener());

export const callText = (call) => (call.type === "CUENTA" ? `Mesa ${call.tableNumber} pide la cuenta` : `Mesa ${call.tableNumber} llama al mesero`);

// marca el llamado como atendido; se quita de la lista de una vez (sin esperar al servidor)
// y si el servidor falla se vuelve a poner para que no se pierda
export async function attendCall(id) {
    const before = state.items;
    state = { items: before.filter((call) => call.id !== id) };
    emit();
    try {
        await request(`/orders/calls/${id}/attend`, { method: "PATCH" });
    } catch (err) {
        state = { items: before };
        emit();
        throw err;
    }
}

const notify = async (call) => {
    const result = await Swal.fire({
        toast: true,
        position: "top-end",
        icon: "info",
        iconColor: "var(--color-tertiary-800)",
        title: callText(call),
        text: call.waiter ? `La atiende ${call.waiter}.` : "Desde la carta del QR.",
        showConfirmButton: true,
        confirmButtonText: "Atender",
        showCancelButton: true,
        cancelButtonText: "Luego",
        timer: 20000,
        timerProgressBar: true,
        customClass: {
            popup: "rounded-m3-lg",
            title: "text-br-s950",
            confirmButton: "m3-state bg-bg-s950 px-4 py-2 rounded-m3-full text-white",
            cancelButton: "m3-state ml-2 px-4 py-2 rounded-m3-full border border-bd-s400 text-br-s950 font-semibold",
        },
        buttonsStyling: false,
    });
    if (result.isConfirmed) attendCall(call.id).catch(() => {});
};

let running = null;
async function check() {
    if (running) return running;
    running = (async () => {
        if (!can("ordenes_listar")) {
            if (state.items.length) { state = { items: [] }; emit(); }
            return;
        }
        try {
            const items = await request("/orders/calls");
            state = { items };
            emit();
            // se avisa uno por uno (el mas viejo primero) los que no se habian avisado
            const fresh = items.filter((call) => !notified.has(call.id));
            fresh.forEach((call) => notified.add(call.id));
            if (fresh.length) notify(fresh[0]);
        } catch {
            // si falla (sin red o falta la migracion) se intenta en la siguiente vuelta
        }
    })().finally(() => { running = null; });
    return running;
}

const subscribe = (listener) => {
    listeners.add(listener);
    if (!timer) {
        check();
        timer = setInterval(check, CHECK_MS);
    }
    return () => {
        listeners.delete(listener);
        if (!listeners.size) {
            clearInterval(timer);
            timer = null;
        }
    };
};

// al volver a la pestaña se revisa de una vez en vez de esperar la siguiente vuelta
if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && timer) check();
    });
}

// lista de llamados pendientes
export function useTableCalls() {
    return useSyncExternalStore(subscribe, () => state).items;
}
