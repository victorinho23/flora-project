// src/shared/services/soundService.js
// sonidos de los avisos, hechos con el navegador (sin archivos de audio)
// cada aviso suena distinto para saber que pasa sin mirar la pantalla:
// - "llamado": una mesa llama o pide la cuenta (din-don alegre, dos notas que suben)
// - "stock": un producto se esta acabando (dos golpecitos suaves y graves)
// - "listo": la cocina saco un pedido (tres notas que suben, como una campanita de cocina)
// - "vencido": un lote vencio o esta por vencer (tres pitidos cortos de alerta)
// el navegador no deja sonar nada hasta que la persona toque la pagina al menos una vez;
// por eso se "despierta" el audio con el primer toque, tecla o clic (y otra vez si se vuelve a dormir)

let audio = null;

const getAudio = () => {
    if (typeof window === "undefined") return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audio = audio || new Ctx();
    return audio;
};

// cada sonido: lista de [frecuencia, empieza en (s), dura (s), forma de la onda, volumen]
const SOUNDS = {
    llamado: [[660, 0, 0.18, "sine", 0.35], [880, 0.2, 0.32, "sine", 0.35]],
    listo: [[784, 0, 0.14, "triangle", 0.35], [988, 0.15, 0.14, "triangle", 0.35], [1319, 0.3, 0.3, "triangle", 0.35]],
    stock: [[392, 0, 0.12, "triangle", 0.4], [392, 0.18, 0.12, "triangle", 0.4]],
    vencido: [[988, 0, 0.09, "square", 0.12], [988, 0.14, 0.09, "square", 0.12], [740, 0.28, 0.18, "square", 0.12]],
};

// vibracion en el celular (si se puede): cada aviso con su propio ritmo
const VIBRATION = { llamado: [200, 100, 200], listo: [100, 50, 100, 50, 250], stock: [120], vencido: [80, 60, 80, 60, 160] };

export function playSound(kind = "llamado") {
    try {
        navigator.vibrate?.(VIBRATION[kind] ?? 150);
        const ctx = getAudio();
        if (!ctx) return;
        if (ctx.state === "suspended") ctx.resume();
        const now = ctx.currentTime;
        (SOUNDS[kind] ?? SOUNDS.llamado).forEach(([freq, at, length, wave, volume]) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = wave;
            osc.frequency.value = freq;
            // sube y baja suave para que no "truene" al empezar y terminar
            gain.gain.setValueAtTime(0.0001, now + at);
            gain.gain.exponentialRampToValueAtTime(volume, now + at + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
            osc.connect(gain).connect(ctx.destination);
            osc.start(now + at);
            osc.stop(now + at + length + 0.02);
        });
    } catch {
        // si el navegador no deja sonar, igual queda el aviso en pantalla
    }
}

// despierta el audio con cualquier toque, tecla o clic de la persona
if (typeof window !== "undefined") {
    const wake = () => {
        try {
            const ctx = getAudio();
            if (ctx && ctx.state === "suspended") ctx.resume();
        } catch {
            // nada
        }
    };
    ["pointerdown", "keydown", "touchstart"].forEach((event) => window.addEventListener(event, wake, { passive: true }));
}
