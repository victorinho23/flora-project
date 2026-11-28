// src/features/inventory/services/stockAlertService.js
// Notificaciones de existencias bajas: revisa solo cada minuto que productos estan por debajo de su minimo.
// La campana del inicio muestra la lista y, si aparece un producto nuevo bajo, sale un aviso arriba a la derecha
// en cualquier pantalla para que la persona se de cuenta. Solo le llega a quien puede ver el inventario
// (el administrador y el superusuario lo tienen, salvo que el superusuario se lo quite al admin)

import { useEffect, useSyncExternalStore } from "react";
import Swal from "sweetalert2";
import { request } from "@/features/config";
import { can } from "@/features/auth/services/accessService";

const CHECK_MS = 60 * 1000;
// productos que la persona ya vio en esta sesion (para no repetirle el aviso de los mismos)
const SEEN_KEY = "flora-stock-vistos";

const readSeen = () => {
    try {
        return new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? "[]"));
    } catch {
        return new Set();
    }
};

let state = { items: [], seen: readSeen() };
const listeners = new Set();
let timer = null;
// que hacer cuando tocan "Ver" en el aviso (lo pone el Navbar, porque es quien puede navegar)
let openHandler = null;

const emit = () => listeners.forEach((listener) => listener());

const saveSeen = (seen) => {
    try {
        sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
    } catch {
        // si no se puede guardar, igual funciona mientras la pagina este abierta
    }
};

// aviso pequeño arriba a la derecha, no bloquea la pantalla
const notify = async (newItems) => {
    const first = newItems[0];
    const result = await Swal.fire({
        toast: true,
        position: "top-end",
        icon: "warning",
        iconColor: "var(--color-tertiary-800)",
        title: newItems.length === 1 ? `${first.name} está por acabarse` : `${newItems.length} productos con existencias bajas`,
        text: newItems.length === 1 ? `Quedan ${first.quantity} y el mínimo es ${first.minQuantity}.` : "Revisa las notificaciones de la campana.",
        showConfirmButton: true,
        confirmButtonText: "Ver",
        timer: 9000,
        timerProgressBar: true,
        customClass: {
            popup: "rounded-m3-lg",
            title: "text-br-s950",
            confirmButton: "m3-state bg-bg-s950 px-4 py-2 rounded-m3-full text-white",
        },
        buttonsStyling: false,
    });
    if (result.isConfirmed) openHandler?.();
};

// evita revisar dos veces al mismo tiempo (al cambiar de pantalla el Navbar se vuelve a montar)
let running = null;
let lastCheck = 0;

export function checkLowStock({ force = false } = {}) {
    if (running) return running;
    if (!force && Date.now() - lastCheck < 10 * 1000) return Promise.resolve();
    running = runCheck().finally(() => {
        running = null;
        lastCheck = Date.now();
    });
    return running;
}

async function runCheck() {
    if (!can("inventario_listar")) {
        if (state.items.length) {
            state = { ...state, items: [] };
            emit();
        }
        return;
    }
    try {
        const items = await request("/inventory/low-stock");
        const newItems = items.filter((item) => !state.seen.has(item.id));
        // los que ya no estan bajos se olvidan, asi si vuelven a bajar avisa otra vez
        const stillLow = new Set(items.map((item) => item.id));
        const seen = new Set([...state.seen, ...newItems.map((item) => item.id)].filter((id) => stillLow.has(id)));
        state = { items, seen };
        saveSeen(seen);
        emit();
        if (newItems.length) notify(newItems);
    } catch {
        // si falla la red no pasa nada, se vuelve a intentar en el siguiente minuto
    }
}

const subscribe = (listener) => {
    listeners.add(listener);
    if (!timer) {
        checkLowStock();
        timer = setInterval(() => checkLowStock({ force: true }), CHECK_MS);
    }
    return () => {
        listeners.delete(listener);
        if (!listeners.size) {
            clearInterval(timer);
            timer = null;
        }
    };
};

// lista de productos bajos; onOpen = que hacer al tocar "Ver" en el aviso
export function useLowStock(onOpen) {
    const snapshot = useSyncExternalStore(subscribe, () => state);
    useEffect(() => {
        openHandler = onOpen;
    }, [onOpen]);
    return snapshot.items;
}
