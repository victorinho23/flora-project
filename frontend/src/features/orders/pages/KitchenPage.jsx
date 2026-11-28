// src/features/orders/pages/KitchenPage.jsx
// pantalla de cocina: las comandas que faltan por preparar, de la mas vieja a la mas nueva
// se refresca sola cada 10 segundos y cada tarjeta dice hace cuanto llego el pedido
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChefHat, Clock, CheckCircle2, StickyNote } from "lucide-react";
import { Navbar, Button } from "@/shared";
import { getOrders, changeOrderStatus } from "../services/orderService";
import { showUnexpectedErrorAlert } from "@/shared/services/alertService";
import { useAccess } from "@/features/auth/services/accessService";
import fotoFondo from "@/assets/images/fondo-orders.png";

const REFRESH_MS = 10000;

// minutos que lleva esperando la comanda
const minutesSince = (date, now) => Math.max(0, Math.floor((now - new Date(date).getTime()) / 60000));
const waitText = (min) => (min < 1 ? "Recién llegó" : min < 60 ? `Hace ${min} min` : `Hace ${Math.floor(min / 60)} h ${min % 60} min`);
// color segun la espera: normal, ya se esta demorando, muy demorada
const waitStyle = (min) => (min >= 20 ? "bg-m3-error text-m3-on-error" : min >= 10 ? "bg-bg-t900 text-bg-w" : "bg-bg-s100 text-br-s950");

export default function KitchenPage() {
    const navigate = useNavigate();
    const can = useAccess();
    const [orders, setOrders] = useState([]);
    const [now, setNow] = useState(() => Date.now());
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(null);

    const load = () =>
        getOrders()
            .then((rows) => {
                setOrders(rows.filter((o) => o.status === "ACTIVA").sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)));
                setLoadError("");
                setNow(Date.now());
            })
            .catch((error) => setLoadError(error.message));

    useEffect(() => {
        load();
        const timer = setInterval(load, REFRESH_MS);
        // el reloj de la espera se mueve cada 30 segundos aunque no lleguen pedidos nuevos
        const clock = setInterval(() => setNow(Date.now()), 30000);
        return () => { clearInterval(timer); clearInterval(clock); };
    }, []);

    // la cocina termino: la comanda pasa a "lista para entrega" y sale de esta pantalla
    const markReady = async (order) => {
        setBusy(order.id);
        try {
            await changeOrderStatus(order.id, "LISTA_PARA_ENTREGA");
            setOrders((prev) => prev.filter((o) => o.id !== order.id));
        } catch (error) {
            await showUnexpectedErrorAlert({ text: error.message, timer: 3000 });
            load();
        } finally {
            setBusy(null);
        }
    };

    const canMark = can("ordenes_actualizar");

    return (
        <div className="p-6 md:p-10 min-h-screen bg-bg-p500 bg-fixed bg-[radial-gradient(50rem_32rem_at_100%_-5%,color-mix(in_srgb,var(--color-bg-t300)_40%,transparent),transparent_60%),radial-gradient(46rem_30rem_at_-5%_105%,color-mix(in_srgb,var(--color-bg-s300)_50%,transparent),transparent_62%),linear-gradient(160deg,var(--color-bg-p400)_0%,var(--color-bg-p600)_55%,var(--color-bg-s200)_100%)]">
            <div className="w-full space-y-6">
                <Navbar
                    variant="foto"
                    navigation
                    image={fotoFondo}
                    icon={ChefHat}
                    title="Cocina"
                    subtitle={orders.length ? `${orders.length} ${orders.length === 1 ? "comanda por preparar" : "comandas por preparar"}` : "No hay comandas pendientes"}
                    onBack={() => navigate("/home")}
                    className="rounded-m3-lg shadow-m3-2"
                />

                {loadError && (
                    <p role="alert" className="rounded-m3-md bg-m3-error-container text-m3-on-error-container px-4 py-3 font-semibold">
                        No se pudieron cargar las comandas: {loadError}
                    </p>
                )}

                {orders.length === 0 && !loadError ? (
                    <div className="grid place-items-center gap-3 py-20 text-center">
                        <CheckCircle2 size={48} className="text-m3-success" />
                        <p className="text-m3-title-large font-bold text-br-s950">Todo al día</p>
                        <p className="text-m3-body-large text-br-s800">Cuando un mesero tome un pedido aparece aquí solo.</p>
                    </div>
                ) : (
                    <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5" aria-live="polite">
                        {orders.map((order) => {
                            const min = minutesSince(order.createdAt, now);
                            return (
                                <li key={order.id} className="flex flex-col rounded-m3-lg border border-bd-s100 border-t-5 border-t-bd-t800 bg-bg-w bg-linear-180 from-bg-w to-bg-p50 shadow-m3-2 overflow-hidden">
                                    <div className="flex items-start justify-between gap-3 px-5 pt-4">
                                        <div>
                                            <p className="text-m3-headline-small font-bold text-br-s950">Mesa {order.tableNumber}</p>
                                            <p className="text-m3-body-medium text-br-s800">Orden #{order.id} · {order.waiter}</p>
                                        </div>
                                        <span className={`inline-flex items-center gap-1 shrink-0 rounded-m3-full px-3 py-1 text-m3-label-large font-semibold ${waitStyle(min)}`}>
                                            <Clock size={14} />
                                            {waitText(min)}
                                        </span>
                                    </div>

                                    <ul className="flex-1 divide-y divide-bd-s100 px-5 py-3">
                                        {(order.items ?? []).map((item) => (
                                            <li key={item.dishId} className="py-2 text-m3-title-medium text-br-s950">
                                                <b className="text-br-t900">{item.quantity} ×</b> {item.dishName}
                                            </li>
                                        ))}
                                    </ul>

                                    {order.notes && (
                                        <p className="mx-5 mb-3 flex gap-2 rounded-m3-sm bg-bg-t50 px-3 py-2 text-m3-body-large text-br-s950">
                                            <StickyNote size={18} className="shrink-0 mt-0.5 text-br-t900" />
                                            {order.notes}
                                        </p>
                                    )}

                                    {canMark && (
                                        <div className="px-5 pb-5 [&_button]:w-full">
                                            <Button size="md" variant="espresso" type="button" disabled={busy === order.id} onClick={() => markReady(order)}>
                                                <ChefHat size={16} />
                                                {busy === order.id ? "Guardando..." : "Lista para entrega"}
                                            </Button>
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </div>
    );
}
