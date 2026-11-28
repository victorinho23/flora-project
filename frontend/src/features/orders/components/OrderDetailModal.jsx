// src/features/orders/components/OrderDetailModal.jsx
// Modal con el detalle de una orden (desde la tabla o desde el mapa de mesas):
// aqui mismo se cambia el estado, se imprime la comanda y se anula, ya no hay pagina aparte
import { useState } from "react";
import { ClipboardList, Printer, ChefHat, Wallet, Undo2, Pencil, Ban, MapPin, HandPlatter, Receipt, Banknote, Smartphone, Landmark } from "lucide-react";
import { DetailModal, Button, Input } from "@/shared";
import { cancelOrder, changeOrderStatus, OPEN_STATUSES, PAYMENT_LABELS } from "../services/orderService";
import { showConfirmAlert, showConfirmDeleteAlert, showDeleteSuccessAlert, showSuccesAlert, showUnexpectedErrorAlert } from "@/shared/services/alertService";
import { useAccess } from "@/features/auth/services/accessService";

// Colores de la etiqueta segun el estado (los mismos del plano de mesas y del detalle)
const statusStyles = {
    ACTIVA: { label: "Esperando pedido · en cocina", className: "bg-bg-t100 text-br-t950" },
    LISTA_PARA_ENTREGA: { label: "Pedido listo para llevar", className: "bg-m3-success-container text-m3-success" },
    ENTREGADA: { label: "Pedido entregado", className: "bg-m3-info-container text-m3-info" },
    CUENTA_PEDIDA: { label: "Pidió la cuenta", className: "bg-m3-error-container text-m3-on-error-container" },
    PAGADA: { label: "Pagada", className: "bg-bg-s50 text-br-s950" },
    CANCELADA: { label: "Cancelada", className: "bg-m3-error-container text-m3-on-error-container" },
};

// siguiente paso de la comanda segun el estado (igual que en el backend)
const NEXT_STEPS = {
    ACTIVA: [
        { status: "LISTA_PARA_ENTREGA", label: "Pedido listo", icon: ChefHat, variant: "espresso", confirm: "La cocina terminó la comanda y el pedido queda listo para llevar a la mesa." },
    ],
    LISTA_PARA_ENTREGA: [
        { status: "ACTIVA", label: "Devolver a cocina", icon: Undo2, variant: "contorno", confirm: "La orden vuelve a cocina (por ejemplo, si a la mesa le faltó algo)." },
        { status: "ENTREGADA", label: "Entregado a la mesa", icon: HandPlatter, variant: "espresso", confirm: "La mesa ya recibió su pedido." },
    ],
    ENTREGADA: [
        { status: "ACTIVA", label: "Devolver a cocina", icon: Undo2, variant: "contorno", confirm: "La orden vuelve a cocina (por ejemplo, si pidieron algo más)." },
        { status: "CUENTA_PEDIDA", label: "Pidió la cuenta", icon: Receipt, variant: "caramelo", confirm: "La mesa pidió la cuenta; en el mapa queda marcada para que alguien la lleve." },
        { status: "PAGADA", label: "Registrar pago", icon: Wallet, variant: "espresso", confirm: "La mesa queda libre y la orden ya no se podrá modificar." },
    ],
    CUENTA_PEDIDA: [
        { status: "ENTREGADA", label: "Aún no paga", icon: Undo2, variant: "contorno", confirm: "La mesa vuelve a quedar como pedido entregado." },
        { status: "PAGADA", label: "Registrar pago", icon: Wallet, variant: "espresso", confirm: "La mesa queda libre y la orden ya no se podrá modificar." },
    ],
};

// formas de pago que recibe el restaurante (las mismas del backend)
const PAYMENT_METHODS = [
    { id: "EFECTIVO", label: "Efectivo", icon: Banknote },
    { id: "NEQUI_DAVIPLATA", label: "Nequi / Daviplata", icon: Smartphone },
    { id: "TRANSFERENCIA", label: "Transferencia", icon: Landmark },
];

const money = (value) => `$${Number(value ?? 0).toLocaleString("es-CO")}`;

// billetes para no tener que escribir: el valor justo y los que suben al siguiente billete
const quickAmounts = (total) => {
    const options = new Set([total]);
    [10000, 20000, 50000, 100000].forEach((bill) => {
        const rounded = Math.ceil(total / bill) * bill;
        if (rounded > total) options.add(rounded);
    });
    return [...options].sort((a, b) => a - b).slice(0, 4);
};

// fecha y hora corta para la comanda impresa
const formatDate = (date) => new Date(date).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });

// caja de dato igual a la de los otros modales
const field = "border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3";

// onChanged: se llama cuando la orden cambia de estado o se anula, para que la lista se recargue
// (si no llega, el modal es solo de consulta: no muestra los botones de estado ni anular)
// onShowMap: abre el mapa con la mesa de la orden resaltada, para que el mesero sepa a donde llevarla
export default function OrderDetailModal({ order, onClose, onEdit, onChanged, onShowMap }) {
    const can = useAccess();
    // cuando se le da a "Registrar pago" se abre el panel para elegir como pago el cliente
    const [paying, setPaying] = useState(false);
    const [method, setMethod] = useState("EFECTIVO");
    const [received, setReceived] = useState("");
    const [saving, setSaving] = useState(false);

    // Si no hay orden seleccionada el modal no se muestra
    if (!order) return null;

    const status = statusStyles[order.status] ?? { label: order.status, className: "bg-bg-s50 text-br-s950" };
    // Solo se puede editar si la orden no esta pagada ni cancelada
    const editable = OPEN_STATUSES.includes(order.status);
    const items = order.items ?? [];
    const steps = onChanged && can("ordenes_actualizar") ? NEXT_STEPS[order.status] ?? [] : [];
    const canCancel = onChanged && editable && can("ordenes_anular");

    const total = Number(order.total ?? 0);
    const receivedValue = Number(received || 0);
    const change = receivedValue - total;
    const cashOk = method !== "EFECTIVO" || receivedValue >= total;

    // guarda el pago: el backend saca los ingredientes del inventario segun la receta de cada platillo
    const handlePay = async () => {
        if (!cashOk) return;
        setSaving(true);
        try {
            const payment = { method, ...(method === "EFECTIVO" ? { received: receivedValue } : {}) };
            const result = await changeOrderStatus(order.id, "PAGADA", payment);
            setPaying(false);
            await onChanged();
            const shortages = result?.shortages ?? [];
            const lines = [];
            if (method === "EFECTIVO") lines.push(`Devuelta: ${money(result?.change ?? change)}.`);
            if (shortages.length) lines.push(`Ojo, no alcanzó el inventario para: ${shortages.map((s) => `${s.name} (faltan ${s.missing})`).join(", ")}.`);
            await showSuccesAlert({ title: "Pago registrado", text: lines.join(" ") || "La mesa quedó libre.", timer: shortages.length ? 8000 : 4000 });
        } catch (error) {
            await showUnexpectedErrorAlert({ text: error.message, timer: 3000 });
        } finally {
            setSaving(false);
        }
    };

    // mueve la orden al siguiente paso pidiendo confirmacion antes
    const handleStep = async (step) => {
        // el pago tiene su propio panel con la forma de pago y la devuelta
        if (step.status === "PAGADA") {
            setPaying(true);
            return;
        }
        const confirmation = await showConfirmAlert({
            title: `¿${step.label}?`,
            text: step.confirm,
            confirmButtonText: step.label,
        });
        if (!confirmation.isConfirmed) return;

        try {
            await changeOrderStatus(order.id, step.status);
            await onChanged();
            await showSuccesAlert({ title: "Orden actualizada", text: `La orden quedó: ${step.label.toLowerCase()}`, timer: 2500 });
        } catch (error) {
            await showUnexpectedErrorAlert({ text: error.message, timer: 3000 });
        }
    };

    const handleCancelOrder = async () => {
        const result = await showConfirmDeleteAlert({
            title: "¿Anular orden?",
            text: "¿Seguro que deseas anular esta orden? Esta acción no se puede deshacer.",
            confirmButtonText: "Anular",
        });
        if (!result.isConfirmed) return;

        try {
            await cancelOrder(order.id);
            await onChanged();
            await showDeleteSuccessAlert({ title: "Orden anulada", text: "La orden ha sido anulada correctamente", timer: 3000 });
        } catch (error) {
            await showUnexpectedErrorAlert({ text: error.message, timer: 3000 });
        }
    };

    return (
        <DetailModal
            open
            onClose={onClose}
            icon={ClipboardList}
            title={`Orden #${order.id}`}
            subtitle={`Mesa ${order.tableNumber} · ${order.waiter}`}
            size="max-w-3xl"
            footer={false}
        >
            <div className={field}>
                <p className="text-m3-label-large text-br-s800 mb-1">Estado</p>
                <span className={`inline-flex px-3 py-1 rounded-m3-sm text-m3-label-large font-semibold ${status.className}`}>{status.label}</span>
            </div>
            <div className={field}>
                <p className="text-m3-label-large text-br-s800 mb-1">Fecha</p>
                <p className="text-m3-body-large font-semibold text-br-s950">{order.createdAt ? new Date(order.createdAt).toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short" }) : "Sin fecha"}</p>
            </div>

            {/* platillos uno por uno, como en la comanda */}
            <div className={`${field} sm:col-span-2`}>
                <p className="text-m3-label-large text-br-s800 mb-2">Platillos ({order.quantity ?? items.length})</p>
                {items.length > 0 ? (
                    <ul className="divide-y divide-bd-s100">
                        {items.map((item) => (
                            <li key={item.dishId} className="flex items-center justify-between gap-3 py-2 text-m3-body-large">
                                <span className="text-br-s950"><b>{item.quantity} ×</b> {item.dishName}</span>
                                <span className="font-semibold text-br-t900">${(Number(item.price) * item.quantity).toLocaleString("es-CO")}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-m3-body-large font-semibold text-br-s950">{order.product || "Sin platillos"}</p>
                )}
            </div>

            {order.notes && (
                <div className={`${field} sm:col-span-2`}>
                    <p className="text-m3-label-large text-br-s800 mb-1">Observaciones</p>
                    <p className="text-m3-body-large text-br-s950">{order.notes}</p>
                </div>
            )}

            <div className={`${field} sm:col-span-2 flex items-center justify-between gap-3`}>
                <p className="text-m3-title-medium font-bold text-br-s950">Valor total</p>
                <p className="text-m3-headline-small font-bold text-br-t900">${(order.total ?? 0).toLocaleString("es-CO")}</p>
            </div>

            {/* pago ya registrado: como pago y quien lo cobro */}
            {order.status === "PAGADA" && order.paymentMethod && (
                <div className={`${field} sm:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3`}>
                    <div>
                        <p className="text-m3-label-large text-br-s800">Pagó con</p>
                        <p className="text-m3-body-large font-semibold text-br-s950">{PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod}</p>
                    </div>
                    {order.paymentMethod === "EFECTIVO" && (
                        <>
                            <div>
                                <p className="text-m3-label-large text-br-s800">Recibido</p>
                                <p className="text-m3-body-large font-semibold text-br-s950">{money(order.received)}</p>
                            </div>
                            <div>
                                <p className="text-m3-label-large text-br-s800">Devuelta</p>
                                <p className="text-m3-body-large font-semibold text-br-s950">{money(Number(order.received) - total)}</p>
                            </div>
                        </>
                    )}
                    <div>
                        <p className="text-m3-label-large text-br-s800">Cobró</p>
                        <p className="text-m3-body-large font-semibold text-br-s950">{order.cashier ?? "—"}</p>
                    </div>
                </div>
            )}

            {/* panel para cobrar: forma de pago y, si es efectivo, con cuanto paga para sacar la devuelta */}
            {paying && (
                <div className={`${field} sm:col-span-2 space-y-4`}>
                    <p className="text-m3-title-medium font-bold text-br-s950">¿Cómo pagó el cliente?</p>
                    <div role="radiogroup" aria-label="Forma de pago" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {PAYMENT_METHODS.map((m) => {
                            const active = method === m.id;
                            return (
                                <button
                                    key={m.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={active}
                                    onClick={() => setMethod(m.id)}
                                    className={`m3-state flex items-center justify-center gap-2 min-h-12 px-3 rounded-m3-sm border font-semibold transition ${active ? "border-bd-t900 bg-bg-t900 text-bg-w shadow-m3-1" : "border-bd-s400 bg-bg-w text-br-s950"}`}
                                >
                                    <m.icon size={18} />
                                    {m.label}
                                </button>
                            );
                        })}
                    </div>

                    {method === "EFECTIVO" && (
                        <div className="space-y-3">
                            <Input
                                label="¿Con cuánto paga?"
                                htmlFor="order-received"
                                type="text"
                                inputMode="numeric"
                                fullWidth
                                value={received}
                                onChange={(e) => setReceived(e.target.value.replace(/\D/g, ""))}
                                placeholder={String(total)}
                            />
                            <div className="flex flex-wrap gap-2">
                                {quickAmounts(total).map((amount) => (
                                    <Button key={amount} size="sm" variant="contorno" type="button" onClick={() => setReceived(String(amount))}>
                                        {amount === total ? "Justo" : money(amount)}
                                    </Button>
                                ))}
                            </div>
                            <p className={`text-m3-title-medium font-bold ${received === "" ? "text-br-s800" : cashOk ? "text-m3-success" : "text-m3-error"}`} aria-live="polite">
                                {received === "" ? "Escribe con cuánto paga para ver la devuelta" : cashOk ? `Devuelta: ${money(change)}` : `Faltan ${money(-change)}`}
                            </p>
                        </div>
                    )}

                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 [&_button]:w-full sm:[&_button]:w-auto">
                        <Button size="md" variant="contorno" type="button" onClick={() => setPaying(false)} disabled={saving}>Cancelar</Button>
                        <Button size="md" variant="espresso" type="button" onClick={handlePay} disabled={saving || !cashOk || (method === "EFECTIVO" && received === "")}>
                            <Wallet size={16} />
                            {saving ? "Guardando..." : `Cobrar ${money(total)}`}
                        </Button>
                    </div>
                </div>
            )}

            {/* acciones: el siguiente paso de la comanda, actualizar, imprimir y anular (separada a la izquierda) */}
            {/* en celular los botones van uno debajo del otro y a todo el ancho */}
            <div className="sm:col-span-2 flex flex-col-reverse sm:flex-row sm:flex-wrap sm:items-center gap-3 pt-2 [&_button]:w-full sm:[&_button]:w-auto">
                {canCancel && (
                    <Button size="md" variant="danger" type="button" onClick={handleCancelOrder}>
                        <Ban size={16} />
                        Anular
                    </Button>
                )}
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-end gap-3 sm:ml-auto">
                    {onShowMap && (
                        <Button size="md" variant="contorno" type="button" onClick={() => onShowMap(order)}>
                            <MapPin size={16} />
                            Ver en el mapa
                        </Button>
                    )}
                    <Button size="md" variant="contorno" type="button" onClick={() => window.print()}>
                        <Printer size={16} />
                        {order.status === "PAGADA" ? "Imprimir recibo" : "Imprimir comanda"}
                    </Button>
                    {editable && onEdit && (
                        <Button size="md" variant="contorno" type="button" onClick={() => onEdit(order)}>
                            <Pencil size={16} />
                            Actualizar
                        </Button>
                    )}
                    {!paying && steps.map((step) => (
                        <Button key={step.status} size="md" variant={step.variant} type="button" onClick={() => handleStep(step)}>
                            <step.icon size={16} />
                            {step.label}
                        </Button>
                    ))}
                </div>
            </div>

            {/* Comanda: no se ve en pantalla, solo sale al imprimir (ticket de 80mm para cocina o caja) */}
            <section className="comanda hidden print:block" aria-hidden="true">
                <p style={{ textAlign: "center", fontWeight: 700, fontSize: "16px" }}>FLORA</p>
                <p style={{ textAlign: "center", fontWeight: 700 }}>{order.status === "PAGADA" ? "RECIBO DE PAGO" : "COMANDA"}</p>
                <p>------------------------------</p>
                <p>Orden: #{order.id}</p>
                <p style={{ fontWeight: 700, fontSize: "18px" }}>MESA {order.tableNumber}</p>
                <p>Mesero: {order.waiter}</p>
                {order.createdAt && <p>Fecha: {formatDate(order.createdAt)}</p>}
                <p>------------------------------</p>
                {items.map((item) => (
                    <p key={item.dishId} style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                        <span><b>{item.quantity} x</b> {item.dishName}</span>
                        {order.status === "PAGADA" && <span>${(Number(item.price) * item.quantity).toLocaleString("es-CO")}</span>}
                    </p>
                ))}
                {order.notes && (
                    <>
                        <p>------------------------------</p>
                        <p><b>Obs:</b> {order.notes}</p>
                    </>
                )}
                <p>------------------------------</p>
                <p style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                    <span>TOTAL</span>
                    <span>${(order.total ?? 0).toLocaleString("es-CO")}</span>
                </p>
                {/* en el recibo sale como pago, la devuelta y quien cobro */}
                {order.status === "PAGADA" && order.paymentMethod && (
                    <>
                        <p>Pago: {PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod}</p>
                        {order.paymentMethod === "EFECTIVO" && (
                            <>
                                <p>Recibido: {money(order.received)}</p>
                                <p>Devuelta: {money(Number(order.received) - total)}</p>
                            </>
                        )}
                        {order.paidAt && <p>Pagado: {formatDate(order.paidAt)}</p>}
                        {order.cashier && <p>Cajero: {order.cashier}</p>}
                        <p>------------------------------</p>
                        <p style={{ textAlign: "center" }}>¡Gracias por su visita!</p>
                    </>
                )}
            </section>
        </DetailModal>
    );
}
