// src/features/orders/services/tableCallService.js
// llamados de las mesas desde la carta del QR ("llamar al mesero" y "pedir la cuenta")
// se revisan solos cada 5 segundos en cualquier pantalla (y apenas vuelves a la pestaña)
// el servidor le asigna cada llamado a UN mesero disponible (conectado, sin tomar pedido y sin otra mesa encima);
// si no le da "Atender" en 30 s pasa al siguiente. Si no hay nadie libre le llega a todos los meseros
// al mesero le suena y le queda el aviso fijo (sin "Luego", para que no se pierda) hasta que lo atienda o lo tome otro
// "Atender" = me quedo con esa mesa: se abre el mapa con la mesa para ir hasta alla y al llegar se toma el pedido
// el administrador ve todos los llamados en la campana y un aviso corto
import { useSyncExternalStore } from "react";
import Swal from "sweetalert2";
import { request } from "@/features/config";
import { can } from "@/features/auth/services/accessService";

const CHECK_MS = 5 * 1000;

// items: llamados que me tocan; me: como estoy yo (solo meseros): DISPONIBLE, TOMANDO_PEDIDO o ATENDIENDO
let state = { items: [], me: null };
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
    state = { ...state, items: before.filter((call) => call.id !== id), me: state.me?.status === "ATENDIENDO" ? { status: "DISPONIBLE", table: null } : state.me };
    emit();
    try {
        await request(`/orders/calls/${id}/attend`, { method: "PATCH" });
    } catch (err) {
        state = { ...state, items: before };
        emit();
        throw err;
    }
}

// "Atender": me quedo con la mesa (si otro ya le dio, avisa quien) y se abre el mapa para ir hasta alla
export async function acceptCall(call) {
    const shown = { ...call, mineAccepted: true };
    showCallOnMap(shown);
    try {
        await request(`/orders/calls/${call.id}/accept`, { method: "PATCH" });
        state = {
            ...state,
            items: state.items.map((item) => (item.id === call.id ? { ...item, mineAccepted: true, forMe: false } : item)),
            me: state.me ? { status: "ATENDIENDO", table: call.tableNumber } : null,
        };
        emit();
    } catch (err) {
        closeCallMap();
        check();
        Swal.fire({ toast: true, position: "top-end", icon: "info", title: err.message, timer: 4000, showConfirmButton: false });
    }
}

export const statusText = (me) =>
    me?.status === "ATENDIENDO" ? `Atendiendo la mesa ${me.table}` : me?.status === "TOMANDO_PEDIDO" ? "Tomando un pedido" : "Disponible";

// sonido corto (dos tonos) hecho con el navegador, sin archivos; en el celular tambien vibra
let audio = null;
let lastRing = 0;
function ring() {
    lastRing = Date.now();
    try {
        navigator.vibrate?.([200, 100, 200]);
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === "suspended") audio.resume();
        [[880, 0], [660, 0.22]].forEach(([freq, at]) => {
            const osc = audio.createOscillator();
            const gain = audio.createGain();
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.0001, audio.currentTime + at);
            gain.gain.exponentialRampToValueAtTime(0.3, audio.currentTime + at + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + at + 0.2);
            osc.connect(gain).connect(audio.destination);
            osc.start(audio.currentTime + at);
            osc.stop(audio.currentTime + at + 0.22);
        });
    } catch {
        // si el navegador no deja sonar, igual queda el aviso
    }
}
// el navegador solo deja sonar despues de que la persona toque algo: se prepara con el primer toque
if (typeof window !== "undefined") {
    window.addEventListener("pointerdown", () => {
        try {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            if (audio.state === "suspended") audio.resume();
        } catch {
            // nada
        }
    }, { once: true });
}

// llamado que se esta mirando en el mapa (lo abre la barra de cualquier pantalla)
let focus = null;
const focusListeners = new Set();
const emitFocus = () => focusListeners.forEach((listener) => listener());

// abre el mapa con la mesa del llamado resaltada
export function showCallOnMap(call) {
    focus = call;
    emitFocus();
}

export function closeCallMap() {
    focus = null;
    emitFocus();
}

const subscribeFocus = (listener) => {
    focusListeners.add(listener);
    return () => focusListeners.delete(listener);
};

// llamado abierto en el mapa (o null)
export function useCallFocus() {
    return useSyncExternalStore(subscribeFocus, () => focus);
}

// llamado que tiene el aviso abierto ahora (para cerrarlo si lo toma otro o deja de ser mio)
let shownId = null;
const isOurToast = () => Swal.isVisible() && Swal.getPopup()?.dataset.callId === String(shownId);

const notify = async (call, waiter) => {
    shownId = call.id;
    if (waiter) ring();
    const result = await Swal.fire({
        toast: true,
        position: "top-end",
        icon: "info",
        iconColor: "var(--color-tertiary-800)",
        title: callText(call),
        text: waiter ? (call.assignedToId ? "Te toca a ti. Toca Atender y te muestro dónde queda." : "No hay meseros libres, le llegó a todos.") : call.assignedTo ? `Se le avisó a ${call.assignedTo}.` : "Se le avisó a todos los meseros.",
        showConfirmButton: true,
        confirmButtonText: "Atender",
        // el mesero no lo puede descartar: queda hasta que lo atienda (o lo tome otro); el administrador lo ve un rato
        timer: waiter ? undefined : 15000,
        timerProgressBar: !waiter,
        didOpen: (popup) => { popup.dataset.callId = String(call.id); },
        customClass: {
            popup: "rounded-m3-lg",
            title: "text-br-s950",
            confirmButton: "m3-state bg-bg-s950 px-5 py-2.5 rounded-m3-full text-white font-semibold",
        },
        buttonsStyling: false,
    });
    if (shownId === call.id) shownId = null;
    if (result.isConfirmed) acceptCall(call);
};

let running = null;
async function check() {
    if (running) return running;
    running = (async () => {
        if (!can("ordenes_listar")) {
            if (state.items.length) { state = { items: [], me: null }; emit(); }
            return;
        }
        try {
            // si esta tomando o editando un pedido se avisa que esta ocupado (asi el llamado le llega a otro)
            const busy = /^\/(createOrders|orderEdit)/.test(window.location.pathname);
            const data = await request(`/orders/calls${busy ? "?busy=1" : ""}`);
            const items = Array.isArray(data) ? data : data.calls;
            const me = Array.isArray(data) ? null : data.me;
            const waiter = Boolean(me);
            state = { items, me };
            emit();
            // el aviso abierto ya no es mio (lo tomo otro, se atendio o paso a otro mesero): se cierra
            const current = items.find((call) => call.id === shownId);
            if (shownId && (!current || (waiter && !current.forMe)) && isOurToast()) Swal.close();
            // si hay una ventana abierta (confirmar, cobrar...) no se tapa: se avisa en la siguiente vuelta
            // un aviso chico (como el del inventario) si se reemplaza, porque la mesa es mas urgente
            const modalOpen = Swal.isVisible() && !Swal.getPopup()?.classList.contains("swal2-toast");
            if (modalOpen) return;
            if (isOurToast()) {
                // sigue sin atender: vuelve a sonar cada 15 s
                if (waiter && Date.now() - lastRing > 15000) ring();
                return;
            }
            // al mesero: el mas viejo que le toca, hasta que lo atienda; al administrador: cada llamado una vez
            const next = waiter ? items.find((call) => call.forMe) : items.find((call) => !notified.has(call.id) && !call.acceptedById);
            if (next) {
                notified.add(next.id);
                notify(next, waiter);
            }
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

// como esta el mesero ahora (null si no es mesero)
export function useWaiterStatus() {
    return useSyncExternalStore(subscribe, () => state).me;
}
