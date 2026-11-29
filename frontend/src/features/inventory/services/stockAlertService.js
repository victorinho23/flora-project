// src/features/inventory/services/stockAlertService.js
// Notificaciones del inventario: revisa solo cada minuto que productos estan por debajo de su minimo
// y que lotes ya vencieron o vencen en los proximos 7 dias.
// La campana del inicio muestra la lista y, si aparece un producto nuevo bajo, sale un aviso arriba a la derecha
// en cualquier pantalla para que la persona se de cuenta. Solo le llega a quien puede ver el inventario
// (el administrador y el superusuario lo tienen, salvo que el superusuario se lo quite al admin)

import { useEffect, useSyncExternalStore } from "react";
import Swal from "sweetalert2";
import { request } from "@/features/config";
import { can, refreshAccess } from "@/features/auth/services/accessService";
import { playSound } from "@/shared/services/soundService";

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

// texto del aviso segun lo que llego: productos bajos, lotes por vencer o de los dos
const noticeText = (newItems) => {
    const first = newItems[0];
    const low = newItems.filter((item) => item.kind === "low").length;
    const expiring = newItems.length - low;
    if (newItems.length === 1 && first.kind === "low") return { title: `${first.name} está por acabarse`, text: `Quedan ${first.quantity} y el mínimo es ${first.minQuantity}.` };
    if (newItems.length === 1) return { title: first.daysLeft < 0 ? `Un lote de ${first.name} ya venció` : `Un lote de ${first.name} vence pronto`, text: expiresText(first) + "." };
    const parts = [low && `${low} con existencias bajas`, expiring && `${expiring} ${expiring === 1 ? "lote por vencer" : "lotes por vencer"}`].filter(Boolean);
    return { title: "Revisa el inventario", text: `${parts.join(" y ")}. Míralo en la campana.` };
};

// "vence hoy", "vence en 3 días", "venció hace 2 días"
export const expiresText = (item) =>
    item.daysLeft === 0 ? "Vence hoy" : item.daysLeft > 0 ? `Vence en ${item.daysLeft} ${item.daysLeft === 1 ? "día" : "días"}` : `Venció hace ${-item.daysLeft} ${item.daysLeft === -1 ? "día" : "días"}`;

// aviso pequeño arriba a la derecha, no bloquea la pantalla
const notify = async (newItems) => {
    // suena distinto si es un lote vencido o por vencer, o si es un producto que se esta acabando
    playSound(newItems.some((item) => item.kind === "expiring") ? "vencido" : "stock");
    // si ya hay otro aviso o una ventana abierta (por ejemplo una mesa llamando) no se tapa: queda en la campana
    if (Swal.isVisible()) return;
    const { title, text } = noticeText(newItems);
    const result = await Swal.fire({
        toast: true,
        position: "top-end",
        icon: "warning",
        iconColor: "var(--color-tertiary-800)",
        title,
        text,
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
        // si falla lo de vencimientos (ej. backend viejo) igual se muestran los productos bajos
        const [low, expiring] = await Promise.all([
            request("/inventory/low-stock"),
            request("/inventory/expiring").catch(() => []),
        ]);
        const items = [
            ...low.map((item) => ({ ...item, kind: "low", key: `low-${item.id}` })),
            ...expiring.map((lot) => ({ ...lot, kind: "expiring", key: `exp-${lot.lotId}` })),
        ];
        const newItems = items.filter((item) => !state.seen.has(item.key));
        // los que ya no aplican se olvidan, asi si vuelven a pasar avisa otra vez
        const current = new Set(items.map((item) => item.key));
        const seen = new Set([...state.seen, ...newItems.map((item) => item.key)].filter((key) => current.has(key)));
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
        // recien entra la persona los permisos todavia no han llegado: se revisa apenas lleguen (y no al minuto)
        refreshAccess().then(() => checkLowStock({ force: true }));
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

// lista de avisos (kind "low" = producto bajo, "expiring" = lote por vencer); onOpen = que hacer al tocar "Ver" en el aviso
export function useLowStock(onOpen) {
    const snapshot = useSyncExternalStore(subscribe, () => state);
    useEffect(() => {
        openHandler = onOpen;
    }, [onOpen]);
    return snapshot.items;
}
