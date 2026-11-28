// src/features/orders/components/KitchenModal.jsx
// cocina en ventana (se abre desde Órdenes): las comandas por preparar, la mas vieja primero,
// y abajo las que ya estan listas esperando al mesero. Se refresca sola cada 10 segundos
// orders: las ordenes que ya cargo la lista; onChanged: recargar la lista despues de marcar una
import { useEffect, useState } from "react";
import { ChefHat, Clock, CheckCircle2, StickyNote, HandPlatter } from "lucide-react";
import { DetailModal, Button } from "@/shared";
import { changeOrderStatus } from "../services/orderService";
import { showUnexpectedErrorAlert } from "@/shared/services/alertService";
import { useAccess } from "@/features/auth/services/accessService";

const REFRESH_MS = 10000;

// minutos desde una fecha
const minutesSince = (date, now) => Math.max(0, Math.floor((now - new Date(date).getTime()) / 60000));
const waitText = (min) => (min < 1 ? "Recién llegó" : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);

// color de la tarjeta segun la espera: a tiempo, se esta demorando (10 min) y muy demorada (20 min)
const waitLevel = (min) =>
    min >= 20
        ? { bar: "bg-m3-error", chip: "bg-m3-error-container text-m3-on-error-container", label: "Demorada" }
        : min >= 10
            ? { bar: "bg-bg-t800", chip: "bg-bg-t100 text-br-t950", label: "Apurar" }
            : { bar: "bg-m3-success", chip: "bg-m3-success-container text-m3-success", label: "A tiempo" };

export default function KitchenModal({ open, onClose, orders = [], onChanged }) {
    const can = useAccess();
    const [now, setNow] = useState(() => Date.now());
    const [busy, setBusy] = useState(null);

    // mientras esta abierta: se recargan las ordenes cada 10 s y el reloj de la espera se mueve
    useEffect(() => {
        if (!open) return;
        const reload = setInterval(() => onChanged?.(), REFRESH_MS);
        const clock = setInterval(() => setNow(Date.now()), 15000);
        return () => { clearInterval(reload); clearInterval(clock); };
    }, [open, onChanged]);

    if (!open) return null;

    const byOldest = (a, b) => new Date(a.createdAt) - new Date(b.createdAt);
    const cooking = orders.filter((o) => o.status === "ACTIVA").sort(byOldest);
    const ready = orders.filter((o) => o.status === "LISTA_PARA_ENTREGA").sort(byOldest);
    const average = cooking.length ? Math.round(cooking.reduce((sum, o) => sum + minutesSince(o.createdAt, now), 0) / cooking.length) : 0;
    const canMark = can("ordenes_actualizar");

    // la cocina termino: pasa a "lista para entrega" y el mesero la ve en su lista y en el plano
    const markReady = async (order) => {
        setBusy(order.id);
        try {
            await changeOrderStatus(order.id, "LISTA_PARA_ENTREGA");
            await onChanged?.();
        } catch (error) {
            await showUnexpectedErrorAlert({ text: error.message, timer: 3000 });
        } finally {
            setBusy(null);
        }
    };

    return (
        <DetailModal
            open
            onClose={onClose}
            icon={ChefHat}
            title="Cocina"
            subtitle={cooking.length ? `${cooking.length} en preparación · espera promedio ${waitText(average)}` : "Sin comandas pendientes"}
            size="max-w-6xl"
            bodyClassName="grid-cols-1"
            footer={false}
        >
            {cooking.length === 0 ? (
                <div className="grid place-items-center gap-2 py-14 text-center">
                    <CheckCircle2 size={44} className="text-m3-success" />
                    <p className="text-m3-title-large font-bold text-br-s950">Todo al día</p>
                    <p className="text-m3-body-large text-br-s800">Cuando un mesero tome un pedido aparece aquí solo.</p>
                </div>
            ) : (
                <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-live="polite">
                    {cooking.map((order) => {
                        const min = minutesSince(order.createdAt, now);
                        const level = waitLevel(min);
                        return (
                            <li key={order.id} className="relative flex flex-col overflow-hidden rounded-m3-lg border border-bd-s100 bg-bg-w shadow-m3-1">
                                <span className={`absolute inset-y-0 left-0 w-1.5 ${level.bar}`} aria-hidden="true" />
                                <div className="flex items-start justify-between gap-3 pl-5 pr-4 pt-4">
                                    <div className="min-w-0">
                                        <p className="text-m3-title-large font-bold text-br-s950">Mesa {order.tableNumber}</p>
                                        <p className="text-m3-body-medium text-br-s800 truncate">#{order.id} · {order.waiter}</p>
                                    </div>
                                    <span className={`inline-flex items-center gap-1 shrink-0 rounded-m3-full px-2.5 py-1 text-m3-label-medium font-semibold ${level.chip}`} title={level.label}>
                                        <Clock size={14} />
                                        {waitText(min)}
                                    </span>
                                </div>

                                <ul className="flex-1 pl-5 pr-4 py-3 space-y-1.5">
                                    {(order.items ?? []).map((item) => (
                                        <li key={item.dishId} className="flex gap-2 text-m3-body-large text-br-s950">
                                            <span className="min-w-7 h-7 px-1.5 grid place-items-center rounded-m3-sm bg-bg-t50 text-br-t950 font-bold">{item.quantity}</span>
                                            <span className="pt-0.5">{item.dishName}</span>
                                        </li>
                                    ))}
                                </ul>

                                {order.notes && (
                                    <p className="mx-4 ml-5 mb-3 flex gap-2 rounded-m3-sm border border-dashed border-bd-t800 px-3 py-2 text-m3-body-medium text-br-s950">
                                        <StickyNote size={16} className="shrink-0 mt-0.5 text-br-t900" />
                                        {order.notes}
                                    </p>
                                )}

                                {canMark && (
                                    <div className="pl-5 pr-4 pb-4 [&_button]:w-full">
                                        <Button size="md" variant="espresso" type="button" disabled={busy === order.id} onClick={() => markReady(order)}>
                                            <CheckCircle2 size={16} />
                                            {busy === order.id ? "Guardando..." : "Lista para entrega"}
                                        </Button>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            {/* las que ya salieron de cocina y esperan al mesero */}
            {ready.length > 0 && (
                <section className="mt-2 rounded-m3-lg border border-bd-s100 bg-bg-t50 px-4 py-3">
                    <p className="flex items-center gap-2 text-m3-title-small font-bold text-br-s950 mb-2">
                        <HandPlatter size={18} className="text-br-t900" />
                        Listas para llevar ({ready.length})
                    </p>
                    <ul className="flex flex-wrap gap-2">
                        {ready.map((order) => (
                            <li key={order.id} className="rounded-m3-full border border-bd-s400 bg-bg-w px-3 py-1 text-m3-body-medium text-br-s950">
                                <b>Mesa {order.tableNumber}</b> · #{order.id}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </DetailModal>
    );
}
