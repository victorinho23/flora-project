// src/features/products/pages/PublicMenuPage.jsx
// carta digital para los clientes: se abre con el QR de la mesa (/carta/7) sin iniciar sesion
// muestra los platillos habilitados (las categorias de arriba bajan hasta su seccion) y, si la mesa existe,
// abajo salen los botones de "Llamar al mesero" y "Pedir la cuenta" que le llegan como aviso al personal
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { UtensilsCrossed, HandPlatter, Receipt, CheckCircle2 } from "lucide-react";
import { API_URL } from "@/features/config";
import logo from "@/assets/icons/flora-icon.webp";
import fotoFondo from "@/assets/images/cafeteria.webp";
import imagenPorDefecto from "@/assets/images/menu.webp";

const money = (value) => `$${Number(value ?? 0).toLocaleString("es-CO")}`;
// id para el ancla de cada categoria ("Jugos naturales" -> "cat-jugos-naturales")
const anchor = (name) => `cat-${name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

export default function PublicMenuPage() {
    const { mesa } = useParams();
    const [categories, setCategories] = useState(null);
    const [error, setError] = useState("");
    // la mesa del QR: null = revisando, false = no existe (se ve la carta pero sin botones de llamar)
    const [table, setTable] = useState(mesa ? null : false);
    const [sending, setSending] = useState("");
    const [notice, setNotice] = useState(null);

    useEffect(() => {
        if (!mesa) return;
        fetch(`${API_URL}/public/tables/${encodeURIComponent(mesa)}`)
            .then((res) => (res.ok ? res.json() : false))
            .then(setTable)
            .catch(() => setTable(false));
    }, [mesa]);

    // manda el aviso al personal; el backend no repite si ya hay uno igual pendiente
    const call = async (type) => {
        setSending(type);
        setNotice(null);
        try {
            const res = await fetch(`${API_URL}/public/tables/${encodeURIComponent(mesa)}/call`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ type }),
            });
            const data = await res.json().catch(() => ({}));
            setNotice({ ok: res.ok, text: data.message ?? data.error ?? (res.ok ? "Listo" : "No se pudo enviar el aviso, llama a tu mesero") });
        } catch {
            setNotice({ ok: false, text: "No se pudo enviar el aviso, llama a tu mesero" });
        } finally {
            setSending("");
        }
    };

    useEffect(() => {
        document.title = "Carta · Flora";
        fetch(`${API_URL}/public/menu`)
            .then((res) => (res.ok ? res.json() : Promise.reject(new Error("No se pudo cargar la carta"))))
            .then(setCategories)
            .catch(() => setError("No pudimos cargar la carta. Pídela a tu mesero o intenta de nuevo en un momento."));
    }, []);

    return (
        <div className="min-h-screen bg-bg-p50">
            {/* portada con el nombre y la mesa */}
            <header
                className="relative px-5 pt-8 pb-10 text-bg-w bg-bg-s950 bg-cover bg-center bg-[linear-gradient(160deg,color-mix(in_srgb,var(--color-bg-s950)_82%,transparent),color-mix(in_srgb,var(--color-bg-t950)_78%,transparent)),var(--foto)]"
                style={{ "--foto": `url(${fotoFondo})` }}
            >
                <div className="max-w-3xl mx-auto flex items-center gap-4">
                    <img src={logo} alt="Flora" className="w-16 h-16 object-contain" />
                    <div>
                        <h1 className="text-m3-headline-small font-bold">Nuestra carta</h1>
                        <p className="text-m3-body-large text-bg-w/85">{table ? `Mesa ${table.number} · ` : ""}Pide a tu mesero lo que quieras</p>
                    </div>
                </div>
            </header>

            {/* categorias: se quedan arriba al bajar */}
            {categories?.length > 0 && (
                <nav aria-label="Categorías" className="sticky top-0 z-10 bg-bg-p50/95 backdrop-blur border-b border-bd-s100">
                    <div className="max-w-3xl mx-auto flex gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {categories.map((cat) => (
                            <a key={cat.name} href={`#${anchor(cat.name)}`} className="shrink-0 px-4 py-2 rounded-m3-full border border-bd-s400 bg-bg-w text-m3-label-large font-semibold text-br-s950 hover:border-bd-t900">
                                {cat.name}
                            </a>
                        ))}
                    </div>
                </nav>
            )}

            <main className="max-w-3xl mx-auto px-4 py-6 space-y-8">
                {error && <p className="rounded-m3-lg bg-m3-error-container text-m3-on-error-container px-4 py-3" role="alert">{error}</p>}
                {!categories && !error && <p className="text-center text-br-s800 py-10">Cargando la carta...</p>}
                {categories?.length === 0 && (
                    <div className="grid place-items-center gap-2 py-16 text-center text-br-s800">
                        <UtensilsCrossed size={40} />
                        <p>La carta se está actualizando. Pregúntale a tu mesero.</p>
                    </div>
                )}

                {categories?.map((cat) => (
                    <section key={cat.name} id={anchor(cat.name)} className="scroll-mt-20">
                        <h2 className="text-m3-title-large font-bold text-br-t950 mb-3">{cat.name}</h2>
                        <ul className="space-y-3">
                            {cat.items.map((dish) => (
                                <li key={dish.id} className="flex gap-3 rounded-m3-lg border border-bd-s100 bg-bg-w p-3 shadow-m3-1">
                                    {/* si no alcanza el inventario la foto sale apagada y con el letrero de agotado */}
                                    <div className="relative w-20 h-20 shrink-0">
                                        <img src={dish.image || imagenPorDefecto} alt="" loading="lazy" className={`w-20 h-20 rounded-m3-md object-cover ${dish.soldOut ? "grayscale opacity-60" : ""}`} />
                                        {dish.soldOut && (
                                            <span className="absolute inset-x-1 bottom-1 rounded-m3-full bg-m3-error text-white text-m3-label-small font-bold text-center py-0.5">
                                                Agotado
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-start justify-between gap-3">
                                            <p className={`text-m3-title-medium font-bold ${dish.soldOut ? "text-br-s800" : "text-br-s950"}`}>{dish.name}</p>
                                            <p className={`shrink-0 text-m3-title-medium font-bold ${dish.soldOut ? "text-br-s800 line-through" : "text-br-t900"}`}>{money(dish.price)}</p>
                                        </div>
                                        {dish.soldOut && <p className="mt-1 text-m3-label-medium font-semibold text-m3-error">Por ahora no está disponible</p>}
                                        {dish.description && <p className="mt-1 text-m3-body-medium text-br-s800">{dish.description}</p>}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
            </main>

            <footer className={`py-8 text-center text-m3-body-small text-br-s800 ${table ? "pb-36" : ""}`}>Flora · Los precios incluyen impuestos</footer>

            {/* botones para avisarle al personal, fijos abajo (solo en mesas que existen) */}
            {table && (
                <div className="fixed inset-x-0 bottom-0 z-20 border-t border-bd-s100 bg-bg-w/95 backdrop-blur px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-m3-3">
                    <div className="max-w-3xl mx-auto space-y-2">
                        {notice && (
                            <p className={`flex items-center gap-2 text-m3-body-medium font-semibold ${notice.ok ? "text-m3-success" : "text-m3-error"}`} role="status">
                                {notice.ok && <CheckCircle2 size={18} />} {notice.text}
                            </p>
                        )}
                        <div className="grid grid-cols-2 gap-3">
                            <button type="button" disabled={Boolean(sending)} onClick={() => call("MESERO")} className="m3-state flex items-center justify-center gap-2 min-h-12 rounded-m3-full border border-bd-s400 bg-bg-w text-m3-label-large font-semibold text-br-s950 disabled:opacity-60">
                                <HandPlatter size={18} />
                                {sending === "MESERO" ? "Avisando..." : "Llamar al mesero"}
                            </button>
                            <button type="button" disabled={Boolean(sending)} onClick={() => call("CUENTA")} className="m3-state flex items-center justify-center gap-2 min-h-12 rounded-m3-full bg-bg-s950 bg-linear-120 from-bg-s950 via-bg-s800 to-bg-t950 text-m3-label-large font-semibold text-bg-w disabled:opacity-60">
                                <Receipt size={18} />
                                {sending === "CUENTA" ? "Avisando..." : "Pedir la cuenta"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
