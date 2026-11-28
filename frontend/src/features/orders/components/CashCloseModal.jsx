// src/features/orders/components/CashCloseModal.jsx
// cierre de caja: lo que se cobro en el dia por cada forma de pago y cuanto efectivo debe haber en el cajon
import { useEffect, useState } from "react";
import { Calculator, Printer } from "lucide-react";
import { DetailModal, Button, Input } from "@/shared";
import { getCashClose, PAYMENT_LABELS } from "../services/orderService";

const field = "border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3";
const money = (value) => `$${Number(value ?? 0).toLocaleString("es-CO")}`;
const today = () => new Date().toLocaleDateString("en-CA");
const hour = (date) => new Date(date).toLocaleTimeString("es-CO", { timeStyle: "short" });

export default function CashCloseModal({ open, onClose }) {
    const [date, setDate] = useState(today);
    const [data, setData] = useState(null);
    const [error, setError] = useState("");

    // cada vez que se abre o se cambia la fecha se vuelve a pedir el resumen
    useEffect(() => {
        if (!open || !date) return;
        let active = true;
        getCashClose(date)
            .then((result) => { if (active) { setData(result); setError(""); } })
            .catch((err) => { if (active) { setData(null); setError(err.message); } });
        return () => { active = false; };
    }, [open, date]);

    if (!open) return null;

    const methods = data?.byMethod ?? [];
    const orders = data?.orders ?? [];

    return (
        <DetailModal open onClose={onClose} icon={Calculator} title="Cierre de caja" subtitle="Lo que se cobró en el día" size="max-w-3xl" footer={false}>
            <div className="sm:col-span-2">
                <Input label="Día" htmlFor="cash-date" type="date" fullWidth value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
            </div>

            {error && <p className="sm:col-span-2 text-m3-body-large text-m3-error" role="alert">{error}</p>}

            {data && (
                <>
                    <div className={`${field} sm:col-span-2 flex items-center justify-between gap-3`}>
                        <div>
                            <p className="text-m3-label-large text-br-s800">Total cobrado</p>
                            <p className="text-m3-body-medium text-br-s800">{data.count} {data.count === 1 ? "orden pagada" : "órdenes pagadas"}</p>
                        </div>
                        <p className="text-m3-headline-small font-bold text-br-t900">{money(data.total)}</p>
                    </div>

                    {methods.map((m) => (
                        <div key={m.method} className={field}>
                            <p className="text-m3-label-large text-br-s800">{m.label}</p>
                            <p className="text-m3-title-large font-bold text-br-s950">{money(m.total)}</p>
                            <p className="text-m3-body-medium text-br-s800">{m.count} {m.count === 1 ? "pago" : "pagos"}</p>
                        </div>
                    ))}

                    {/* lo que debe quedar en el cajon: lo recibido menos las devueltas */}
                    <div className={field}>
                        <p className="text-m3-label-large text-br-s800">Efectivo en el cajón</p>
                        <p className="text-m3-title-large font-bold text-br-s950">{money(data.cash?.inDrawer)}</p>
                        <p className="text-m3-body-medium text-br-s800">Recibido {money(data.cash?.received)} · devuelta {money(data.cash?.change)}</p>
                    </div>

                    <div className={`${field} sm:col-span-2`}>
                        <p className="text-m3-label-large text-br-s800 mb-2">Órdenes cobradas</p>
                        {orders.length > 0 ? (
                            <ul className="divide-y divide-bd-s100">
                                {orders.map((order) => (
                                    <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-m3-body-large">
                                        <span className="text-br-s950"><b>#{order.id}</b> · Mesa {order.tableNumber} · {hour(order.paidAt)}</span>
                                        <span className="text-br-s800">{PAYMENT_LABELS[order.method] ?? order.method}</span>
                                        <span className="font-semibold text-br-t900">{money(order.total)}</span>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-m3-body-large text-br-s800">No se cobró ninguna orden ese día.</p>
                        )}
                    </div>

                    <div className="sm:col-span-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-3 [&_button]:w-full sm:[&_button]:w-auto">
                        <Button size="md" variant="contorno" type="button" onClick={onClose}>Cerrar</Button>
                        <Button size="md" variant="espresso" type="button" onClick={() => window.print()}>
                            <Printer size={16} />
                            Imprimir cierre
                        </Button>
                    </div>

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
                        <p>Efectivo en cajón: {money(data.cash?.inDrawer)}</p>
                    </section>
                </>
            )}
        </DetailModal>
    );
}
