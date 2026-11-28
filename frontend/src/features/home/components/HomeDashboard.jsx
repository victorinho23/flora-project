// src/features/home/components/HomeDashboard.jsx
// tablero de ventas (se abre en ventana desde el inicio, para quien ve los reportes de ordenes): ventas de hoy y de la semana,
// los platos mas vendidos y las horas de mas movimiento (ultimos 30 dias). Se actualiza cada minuto mientras esta abierto
import { useEffect, useState } from "react";
import { Wallet, CalendarDays, ClipboardList, Receipt, Trophy, Clock } from "lucide-react";
import { getOrderStats } from "@/features/orders/services/orderService";

const money = (value) => `$${Number(value ?? 0).toLocaleString("es-CO")}`;
// "lun 23" para las barras de la semana
const dayLabel = (day) => new Date(`${day}T12:00:00`).toLocaleDateString("es-CO", { weekday: "short", day: "numeric" });

const panel = "rounded-m3-lg border border-bd-s100 bg-bg-w px-5 py-4 shadow-m3-1";

export default function HomeDashboard() {
    const [stats, setStats] = useState(null);

    useEffect(() => {
        const load = () => getOrderStats().then(setStats).catch(() => {});
        load();
        const timer = setInterval(load, 60000);
        return () => clearInterval(timer);
    }, []);

    if (!stats) return <p className="py-10 text-center text-br-s800">Cargando las ventas...</p>;

    const maxDay = Math.max(...stats.days.map((d) => d.total), 1);
    const maxDish = Math.max(...stats.topDishes.map((d) => d.quantity), 1);
    // horas de 6 am a 10 pm para que se vea el dia de trabajo completo
    const hours = Array.from({ length: 17 }, (_, i) => i + 6).map((h) => ({ hour: h, orders: stats.hours.find((x) => x.hour === h)?.orders ?? 0 }));
    const maxHour = Math.max(...hours.map((h) => h.orders), 1);
    const peak = hours.reduce((best, h) => (h.orders > best.orders ? h : best), hours[0]);
    const average = stats.today.orders ? Math.round(stats.today.total / stats.today.orders) : 0;

    const tiles = [
        { label: "Ventas de hoy", value: money(stats.today.total), hint: `${stats.today.orders} ${stats.today.orders === 1 ? "orden cobrada" : "órdenes cobradas"}`, icon: Wallet, strong: true },
        { label: "Últimos 7 días", value: money(stats.week.total), hint: `${stats.week.orders} órdenes`, icon: CalendarDays },
        { label: "Ticket promedio hoy", value: money(average), hint: "por orden cobrada", icon: Receipt },
        { label: "Órdenes abiertas", value: stats.openOrders, hint: "en cocina, en mesa o pidiendo cuenta", icon: ClipboardList },
    ];

    return (
        <section aria-label="Resumen del negocio" className="w-full space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {tiles.map((tile) => (
                    <div key={tile.label} className={tile.strong ? "rounded-m3-lg px-5 py-4 text-bg-w bg-bg-t900 bg-linear-135 from-bg-t950 to-bg-t800 shadow-m3-2" : panel}>
                        <p className={`flex items-center gap-1.5 text-m3-label-large ${tile.strong ? "text-bg-w/90" : "text-br-s800"}`}><tile.icon size={16} /> {tile.label}</p>
                        <p className={`text-m3-headline-small font-bold ${tile.strong ? "" : "text-br-s950"}`}>{tile.value}</p>
                        <p className={`text-m3-body-small ${tile.strong ? "text-bg-w/85" : "text-br-s800"}`}>{tile.hint}</p>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {/* ventas por dia */}
                <div className={panel}>
                    <p className="text-m3-title-small font-bold text-br-s950 mb-3">Ventas de la semana</p>
                    <div className="flex items-end gap-2 h-36" role="img" aria-label={stats.days.map((d) => `${dayLabel(d.day)}: ${money(d.total)}`).join(", ")}>
                        {stats.days.map((d) => (
                            <div key={d.day} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
                                <span className="text-[11px] text-br-s800">{d.total ? `${Math.round(d.total / 1000)}k` : ""}</span>
                                <span className="w-full rounded-t-m3-xs bg-bg-t800" style={{ height: `${Math.max((d.total / maxDay) * 100, d.total ? 4 : 1)}%` }} />
                                <span className="text-[11px] text-br-s800 capitalize">{dayLabel(d.day)}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* platos mas vendidos */}
                <div className={panel}>
                    <p className="flex items-center gap-1.5 text-m3-title-small font-bold text-br-s950 mb-3"><Trophy size={16} className="text-br-t900" /> Lo más vendido (30 días)</p>
                    {stats.topDishes.length ? (
                        <ul className="space-y-2.5">
                            {stats.topDishes.map((dish) => (
                                <li key={dish.name}>
                                    <div className="flex justify-between gap-2 text-m3-body-medium text-br-s950"><span className="truncate">{dish.name}</span><b>{dish.quantity}</b></div>
                                    <div className="h-2 rounded-m3-full bg-bg-s100"><div className="h-full rounded-m3-full bg-bg-t800" style={{ width: `${(dish.quantity / maxDish) * 100}%` }} /></div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-m3-body-medium text-br-s800">Todavía no hay ventas en los últimos 30 días.</p>
                    )}
                </div>

                {/* horas pico */}
                <div className={panel}>
                    <p className="flex items-center gap-1.5 text-m3-title-small font-bold text-br-s950 mb-1"><Clock size={16} className="text-br-t900" /> Horas pico (30 días)</p>
                    <p className="text-m3-body-small text-br-s800 mb-2">{peak.orders ? `Más movimiento a las ${peak.hour}:00` : "Sin datos todavía"}</p>
                    <div className="flex items-end gap-0.5 h-28" role="img" aria-label={hours.filter((h) => h.orders).map((h) => `${h.hour}:00: ${h.orders} órdenes`).join(", ") || "Sin datos"}>
                        {hours.map((h) => (
                            <span key={h.hour} title={`${h.hour}:00 · ${h.orders} órdenes`} className={`flex-1 rounded-t-m3-xs ${h.hour === peak.hour && h.orders ? "bg-bg-t900" : "bg-bg-t300"}`} style={{ height: `${Math.max((h.orders / maxHour) * 100, 2)}%` }} />
                        ))}
                    </div>
                    <div className="flex justify-between text-[11px] text-br-s800 mt-1"><span>6 am</span><span>2 pm</span><span>10 pm</span></div>
                </div>
            </div>
        </section>
    );
}
