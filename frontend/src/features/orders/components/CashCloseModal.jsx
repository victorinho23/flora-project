// src/features/orders/components/CashCloseModal.jsx
// cierre de caja: lo que se cobro en el dia por cada forma de pago y el arqueo
// (contar el efectivo del cajon y ver si cuadra, sobra o falta; queda guardado con quien cerro y a que hora)
import { useCallback, useEffect, useState } from "react";
import { Calculator, Printer, Banknote, Smartphone, Landmark, Wallet, CheckCircle2, AlertTriangle } from "lucide-react";
import { DetailModal, Button, Input, Textarea } from "@/shared";
import { getCashClose, saveCashCount, PAYMENT_LABELS } from "../services/orderService";
import { showSuccesAlert, showUnexpectedErrorAlert } from "@/shared/services/alertService";
import { useAccess } from "@/features/auth/services/accessService";

const money = (value) => `$${Number(value ?? 0).toLocaleString("es-CO")}`;
const today = () => new Date().toLocaleDateString("en-CA");
const hour = (date) => new Date(date).toLocaleTimeString("es-CO", { timeStyle: "short" });

// icono y color de cada forma de pago (el mismo color en las tarjetas y en la barra)
const METHOD_STYLE = {
    EFECTIVO: { icon: Banknote, bar: "bg-bg-s800" },
    NEQUI_DAVIPLATA: { icon: Smartphone, bar: "bg-bg-t800" },
    TRANSFERENCIA: { icon: Landmark, bar: "bg-bg-t300" },
};

const card = "rounded-m3-lg border border-bd-s100 bg-bg-w px-4 py-3 shadow-m3-1";

// como se pago una orden: "Efectivo" o "Efectivo + Nequi / Daviplata" o "Cortesía"
const methodsOf = (order) => {
    const parts = order.parts ?? [];
    if (!parts.length) return order.method ? PAYMENT_LABELS[order.method] ?? order.method : "Cortesía";
    return [...new Set(parts.map((p) => PAYMENT_LABELS[p.method] ?? p.method))].join(" + ");
};

export default function CashCloseModal({ open, onClose }) {
    const can = useAccess();
    const [date, setDate] = useState(today);
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [counted, setCounted] = useState("");
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);

    const load = useCallback(() => {
        return getCashClose(date)
            .then((result) => { setData(result); setError(""); })
            .catch((err) => { setData(null); setError(err.message); });
    }, [date]);

    // cada vez que se abre o se cambia la fecha se vuelve a pedir el resumen
    useEffect(() => {
        if (open && date) load();
    }, [open, date, load]);

    if (!open) return null;

    const methods = data?.byMethod ?? [];
    const orders = data?.orders ?? [];
    const counts = data?.counts ?? [];
    const expected = data?.cash?.inDrawer ?? 0;
    const countedValue = counted === "" ? null : Number(counted);
    const difference = countedValue === null ? null : countedValue - expected;
    const canCount = can("ordenes_cierre_caja");

    // guarda el arqueo; si no cuadra el backend pide la observacion
    const handleSave = async () => {
        setSaving(true);
        try {
            const result = await saveCashCount({ date, counted: countedValue, notes });
            await showSuccesAlert({
                title: "Cierre guardado",
                text: result.status === "cuadra" ? "La caja cuadra." : `${result.status === "sobra" ? "Sobran" : "Faltan"} ${money(Math.abs(result.difference))}.`,
                timer: 3000,
            });
            setCounted("");
            setNotes("");
            await load();
        } catch (err) {
            await showUnexpectedErrorAlert({ text: err.message, timer: 3500 });
        } finally {
            setSaving(false);
        }
    };

    return (
        <DetailModal open onClose={onClose} icon={Calculator} title="Cierre de caja" subtitle="Ventas del día y arqueo del cajón" size="max-w-4xl" bodyClassName="grid-cols-1" footer={false}>
            {/* dia y boton de imprimir arriba, a la mano */}
            <div className="flex flex-wrap items-end justify-between gap-3">
                <Input label="Día" htmlFor="cash-date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} size="md" width="w-full sm:w-56" />
                {data && (
                    <Button size="md" variant="contorno" type="button" onClick={() => window.print()}>
                        <Printer size={16} />
                        Imprimir cierre
                    </Button>
                )}
            </div>

            {error && <p className="text-m3-body-large text-m3-error" role="alert">{error}</p>}

            {data && (
                <>
                    {/* tarjetas: total y cada forma de pago */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="rounded-m3-lg px-4 py-3 text-bg-w bg-bg-t900 bg-linear-135 from-bg-t950 to-bg-t800 shadow-m3-2">
                            <p className="flex items-center gap-1.5 text-m3-label-large text-bg-w/90"><Wallet size={16} /> Total cobrado</p>
                            <p className="text-m3-headline-small font-bold">{money(data.total)}</p>
                            <p className="text-m3-body-small text-bg-w/85">{data.count} {data.count === 1 ? "orden" : "órdenes"}</p>
                        </div>
                        {methods.map((m) => {
                            const Icon = METHOD_STYLE[m.method]?.icon ?? Wallet;
                            return (
                                <div key={m.method} className={card}>
                                    <p className="flex items-center gap-1.5 text-m3-label-large text-br-s800"><Icon size={16} /> {m.label}</p>
                                    <p className="text-m3-title-large font-bold text-br-s950">{money(m.total)}</p>
                                    <p className="text-m3-body-small text-br-s800">{m.count} {m.count === 1 ? "pago" : "pagos"}</p>
                                </div>
                            );
                        })}
                    </div>

                    {/* barra: que parte del total entro por cada medio */}
                    {data.total > 0 && (
                        <div className={card}>
                            <div className="flex h-3 overflow-hidden rounded-m3-full bg-bg-s100" role="img" aria-label={methods.map((m) => `${m.label} ${Math.round((m.total / data.total) * 100)}%`).join(", ")}>
                                {methods.filter((m) => m.total > 0).map((m) => (
                                    <span key={m.method} className={METHOD_STYLE[m.method]?.bar} style={{ width: `${(m.total / data.total) * 100}%` }} />
                                ))}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-m3-body-small text-br-s800">
                                {methods.filter((m) => m.total > 0).map((m) => (
                                    <span key={m.method} className="inline-flex items-center gap-1.5">
                                        <span className={`h-2.5 w-2.5 rounded-m3-full ${METHOD_STYLE[m.method]?.bar}`} />
                                        {m.label} {Math.round((m.total / data.total) * 100)}%
                                    </span>
                                ))}
                                <span className="ml-auto">Propinas {money(data.tips)} · Descuentos {money(data.discounts)}{data.courtesies ? ` · ${data.courtesies} cortesía${data.courtesies === 1 ? "" : "s"}` : ""}</span>
                            </div>
                        </div>
                    )}

                    {/* arqueo: contar el cajon */}
                    <section className={`${card} space-y-3`}>
                        <p className="text-m3-title-medium font-bold text-br-s950">Arqueo del cajón</p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="rounded-m3-md bg-bg-t50 px-3 py-2">
                                <p className="text-m3-label-large text-br-s800">Debería haber</p>
                                <p className="text-m3-title-large font-bold text-br-s950">{money(expected)}</p>
                                <p className="text-m3-body-small text-br-s800">Recibido {money(data.cash?.received)} − devuelta {money(data.cash?.change)}</p>
                            </div>
                            {canCount ? (
                                <Input
                                    label="Contado en el cajón"
                                    htmlFor="cash-counted"
                                    type="text"
                                    inputMode="numeric"
                                    fullWidth
                                    value={counted}
                                    onChange={(e) => setCounted(e.target.value.replace(/\D/g, ""))}
                                    placeholder={`Ej: ${expected}`}
                                />
                            ) : (
                                <p className="text-m3-body-medium text-br-s800 self-center">Para hacer el arqueo necesitas el permiso de cierre de caja.</p>
                            )}
                            {difference !== null && (
                                <div className={`rounded-m3-md px-3 py-2 flex items-center gap-2 ${difference === 0 ? "bg-m3-success-container text-m3-success" : "bg-m3-error-container text-m3-on-error-container"}`} aria-live="polite">
                                    {difference === 0 ? <CheckCircle2 size={22} /> : <AlertTriangle size={22} />}
                                    <div>
                                        <p className="text-m3-label-large">{difference === 0 ? "Cuadra" : difference > 0 ? "Sobra" : "Falta"}</p>
                                        <p className="text-m3-title-large font-bold">{money(Math.abs(difference))}</p>
                                    </div>
                                </div>
                            )}
                        </div>
                        {canCount && (
                            <div className="space-y-3 [&_textarea]:h-20">
                                <Textarea
                                    label={difference ? "Observación (obligatoria si no cuadra)" : "Observación (opcional)"}
                                    htmlFor="cash-notes"
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    maxLength={300}
                                    placeholder="Ej: se pagó un domicilio con plata de la caja"
                                />
                                <div className="flex justify-end">
                                    <Button size="md" variant="espresso" type="button" onClick={handleSave} disabled={saving || countedValue === null}>
                                        <CheckCircle2 size={16} />
                                        {saving ? "Guardando..." : "Guardar cierre"}
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* cierres ya guardados ese dia */}
                        {counts.length > 0 && (
                            <ul className="divide-y divide-bd-s100 border-t border-bd-s100 pt-1">
                                {counts.map((c) => (
                                    <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-m3-body-medium text-br-s950">
                                        <span className="font-semibold">{hour(c.createdAt)} · {c.user}</span>
                                        <span>Contó {money(c.counted)} de {money(c.expected)}</span>
                                        <span className={`font-semibold ${c.difference === 0 ? "text-m3-success" : "text-m3-error"}`}>
                                            {c.difference === 0 ? "Cuadró" : `${c.difference > 0 ? "Sobró" : "Faltó"} ${money(Math.abs(c.difference))}`}
                                        </span>
                                        {c.notes && <span className="w-full text-br-s800">“{c.notes}”</span>}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    {/* ordenes cobradas */}
                    <section className={card}>
                        <p className="text-m3-title-small font-bold text-br-s950 mb-1">Órdenes cobradas</p>
                        {orders.length > 0 ? (
                            <ul className="divide-y divide-bd-s100">
                                {orders.map((order) => (
                                    <li key={order.id} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_1fr_auto] items-center gap-2 py-2 text-m3-body-medium">
                                        <span className="text-br-s950"><b>#{order.id}</b> · Mesa {order.tableNumber} · {hour(order.paidAt)}</span>
                                        <span className="hidden sm:block text-br-s800">{methodsOf(order)}</span>
                                        <span className="font-semibold text-br-t900 text-right">{money(order.charged ?? order.total)}</span>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-m3-body-large text-br-s800">No se cobró ninguna orden ese día.</p>
                        )}
                    </section>

                    {/* ticket del cierre: solo sale al imprimir */}
                    <section className="comanda hidden print:block" aria-hidden="true">
                        <p style={{ textAlign: "center", fontWeight: 700, fontSize: "16px" }}>FLORA</p>
                        <p style={{ textAlign: "center", fontWeight: 700 }}>CIERRE DE CAJA</p>
                        <p>------------------------------</p>
                        <p>Día: {data.date}</p>
                        <p>Órdenes: {data.count}</p>
                        <p>------------------------------</p>
                        {methods.map((m) => (
                            <p key={m.method} style={{ display: "flex", justifyContent: "space-between" }}>
                                <span>{m.label} ({m.count})</span>
                                <span>{money(m.total)}</span>
                            </p>
                        ))}
                        <p>------------------------------</p>
                        <p style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                            <span>TOTAL</span>
                            <span>{money(data.total)}</span>
                        </p>
                        <p>Propinas: {money(data.tips)}</p>
                        <p>Descuentos: {money(data.discounts)}</p>
                        <p>Efectivo en cajón: {money(expected)}</p>
                        {counts[0] && (
                            <>
                                <p>------------------------------</p>
                                <p>Contado: {money(counts[0].counted)}</p>
                                <p>Diferencia: {money(counts[0].difference)}</p>
                                <p>Cerró: {counts[0].user} {hour(counts[0].createdAt)}</p>
                            </>
                        )}
                    </section>
                </>
            )}
        </DetailModal>
    );
}
