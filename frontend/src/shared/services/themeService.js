// src/shared/services/themeService.js
// Tema de la app: "auto" (el que tenga el celular o computador), "light" o "dark".
// Por defecto es automatico; si la persona elige uno en Mi perfil o con el sol/luna del inicio, se guarda en el navegador
import { useSyncExternalStore } from "react";

const KEY = "flora-theme";
const media = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
const listeners = new Set();

const readPreference = () => {
    try {
        const saved = localStorage.getItem(KEY);
        return saved === "light" || saved === "dark" ? saved : "auto";
    } catch {
        return "auto";
    }
};

let preference = readPreference();

// tema que se ve de verdad: si es automatico se pregunta al sistema
const resolve = () => (preference === "auto" ? (media?.matches ? "dark" : "light") : preference);

let state = { preference, theme: resolve() };

const apply = () => {
    state = { preference, theme: resolve() };
    document.documentElement.dataset.theme = state.theme;
    listeners.forEach((listener) => listener());
};

// si esta en automatico y la persona cambia el modo del sistema, Flora cambia con el
media?.addEventListener?.("change", () => preference === "auto" && apply());

export function initTheme() {
    apply();
}

export function setThemePreference(next) {
    preference = next === "light" || next === "dark" ? next : "auto";
    try {
        if (preference === "auto") localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, preference);
    } catch {
        // si no se puede guardar, igual cambia mientras la pagina este abierta
    }
    apply();
}

// { preference: "auto" | "light" | "dark", theme: "light" | "dark" }
export function useTheme() {
    return useSyncExternalStore((listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    }, () => state);
}
