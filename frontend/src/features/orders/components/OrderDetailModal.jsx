// src/features/orders/components/OrderDetailModal.jsx
// Modal con el detalle de una orden (desde la tabla o desde el mapa de mesas):
// aqui mismo se cambia el estado, se imprime la comanda y se anula, ya no hay pagina aparte
import { useState } from "react";
import { ClipboardList, Printer, ChefHat, Wallet, Undo2, Pencil, Ban, MapPin, HandPlatter, Receipt } from "lucide-react";
import { DetailModal, Button } from "@/shared";
import PaymentPanel from "./PaymentPanel";
import { cancelOrder, changeOrderStatus, OPEN_STATUSES, PAYMENT_LABELS } from "../services/orderService";
import { showConfirmAlert, showConfirmDeleteAlert, showDeleteSuccessAlert, showSuccesAlert, showUnexpectedErrorAlert } from "@/shared/services/alertService";
import { useAccess } from "@/features/auth/services/accessService";
import { receiptBlobUrl } from "@/features/settings/services/paymentMethodService";
import Swal from "sweetalert2";

// abre la foto del comprobante (se pide con la sesion porque no es publica)
const showReceipt = async (name) => {
    try {
        const url = await receiptBlobUrl(name);
        await Swal.fire({ imageUrl: url, imageAlt: "Foto del comprobante", title: "Comprobante", confirmButtonText: "Cerrar", buttonsStyling: false, customClass: { popup: "rounded-m3-lg", title: "text-br-s950", image: "max-h-[70dvh] object-contain rounded-m3-md", confirmButton: "m3-state bg-bg-s950 px-5 py-2.5 rounded-m3-full text-white font-semibold" } });
        URL.revokeObjectURL(url);
    } catch (err) {
        showUnexpectedErrorAlert({ title: "No se pudo abrir el comprobante", text: err.message });
    }
};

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

const money = (value) => `$${Number(value ?? 0).toLocaleString("es-CO")}`;

// fecha y hora corta para la comanda impresa
const formatDate = (date) => new Date(date).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });

// caja de dato igual a la de los otros modales
const field = "border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3";

// onChanged: se llama cuando la orden cambia de estado o se anula, para que la lista se recargue
// (si no llega, el modal es solo de consulta: no muestra los botones de estado ni anular)
// onShowMap: abre el mapa con la mesa de la orden resaltada, para que el mesero sepa a donde llevarla
// startPaying: abre de una el panel de cobro (cuando la mesa pidio la cuenta desde el aviso)
export default function OrderDetailModal({ order, onClose, onEdit, onChanged, onShowMap, startPaying = false }) {
    const can = useAccess();
    // cuando se le da a "Registrar pago" se abre el panel para elegir como pago el cliente
    const [paying, setPaying] = useState(false);

    // al abrir otra orden se arranca sin panel, salvo que vengan a cobrar y la orden ya se pueda pagar
    const orderId = order?.id;
    const payable = ["ENTREGADA", "CUENTA_PEDIDA"].includes(order?.status) && can("ordenes_actualizar");
    // (se ajusta en el mismo render, como recomienda React, en vez de un useEffect)
    const key = `${orderId}-${startPaying}-${payable}`;
    const [lastKey, setLastKey] = useState(key);
    if (key !== lastKey) {
        setLastKey(key);
        setPaying(Boolean(startPaying && payable));
    }

    // Si no hay orden seleccionada el modal no se muestra
    if (!order) return null;

    const status = statusStyles[order.status] ?? { label: order.status, className: "bg-bg-s50 text-br-s950" };
    // Solo se puede editar si la orden no esta pagada ni cancelada
    const editable = OPEN_STATUSES.includes(order.status);
    const items = order.items ?? [];
    const steps = onChanged && can("ordenes_actualizar") ? NEXT_STEPS[order.status] ?? [] : [];
    const canCancel = onChanged && editable && can("ordenes_anular");

    const total = Number(order.total ?? 0);
    const payments = order.payments ?? [];
    const cashChange = payments.reduce((sum, p) => sum + (p.method === "EFECTIVO" ? Number(p.received) - Number(p.amount) : 0), 0);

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

            {/* pago ya registrado: propina, descuento, cada parte del pago y quien lo cobro */}
            {order.status === "PAGADA" && (order.paidAt || payments.length > 0) && (
                <div className={`${field} sm:col-span-2 space-y-2`}>
                    <div className="flex flex-wrap gap-x-6 gap-y-1 text-m3-body-large">
                        {Number(order.discount) > 0 && <span className="text-br-s950">Descuento <b>{money(order.discount)}</b>{order.discountReason ? ` · ${order.discountReason}` : ""}</span>}
                        {Number(order.tip) > 0 && <span className="text-br-s950">Propina <b>{money(order.tip)}</b></span>}
                        <span className="text-br-s950">Cobrado <b>{money(order.charged ?? total)}</b></span>
                        <span className="text-br-s800">Cobró {order.cashier ?? "—"}</span>
                    </div>
                    {payments.length > 0 ? (
                        <ul className="divide-y divide-bd-s100">
                            {payments.map((p, i) => (
                                <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-m3-body-large">
                                    <span className="font-semibold text-br-s950">{PAYMENT_LABELS[p.method] ?? p.method}</span>
                                    <span className="text-br-s800">
                                        {p.method === "EFECTIVO" && p.received > p.amount ? `recibió ${money(p.received)} · devuelta ${money(p.received - p.amount)}` : ""}
                                        {p.destination ? `a ${p.destination}` : ""}{p.reference ? ` · ref. ${p.reference}` : ""}
                                        {p.receipt && (
                                            <button type="button" onClick={() => showReceipt(p.receipt)} className="ml-2 inline-flex items-center gap-1 font-semibold text-br-t900 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-focus rounded-m3-xs">
                                                <Receipt size={14} /> Ver comprobante
                                            </button>
                                        )}
                                    </span>
                                    <span className="font-semibold text-br-t900">{money(p.amount)}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-m3-body-large font-semibold text-br-s950">{order.paymentMethod ? PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod : "Cortesía (sin cobro)"}</p>
                    )}
                </div>
            )}

            {/* panel para cobrar: propina, descuento y una o varias formas de pago */}
            {paying && (
                <PaymentPanel
                    order={order}
                    onCancel={() => setPaying(false)}
                    onPaid={async () => { setPaying(false); await onChanged(); }}
                />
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
                {/* en el recibo salen descuento, propina, cada forma de pago, la devuelta y quien cobro */}
                {order.status === "PAGADA" && (
                    <>
                        {Number(order.discount) > 0 && <p style={{ display: "flex", justifyContent: "space-between" }}><span>Descuento</span><span>-{money(order.discount)}</span></p>}
                        {Number(order.tip) > 0 && <p style={{ display: "flex", justifyContent: "space-between" }}><span>Propina</span><span>{money(order.tip)}</span></p>}
                        {(Number(order.discount) > 0 || Number(order.tip) > 0) && (
                            <p style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}><span>COBRADO</span><span>{money(order.charged)}</span></p>
                        )}
                        <p>------------------------------</p>
                        {payments.length > 0 ? payments.map((p, i) => (
                            <p key={i} style={{ display: "flex", justifyContent: "space-between" }}>
                                <span>{PAYMENT_LABELS[p.method] ?? p.method}</span>
                                <span>{money(p.amount)}</span>
                            </p>
                        )) : <p>{order.paymentMethod ? PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod : "Cortesía"}</p>}
                        {cashChange > 0 && <p>Devuelta: {money(cashChange)}</p>}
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
