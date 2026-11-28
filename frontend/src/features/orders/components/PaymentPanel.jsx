// src/features/orders/components/PaymentPanel.jsx
// panel para cobrar una orden (va dentro del detalle de la orden):
// propina, descuento o cortesia (con permiso), y el pago en una o varias partes (cuenta dividida)
// en efectivo se escribe con cuanto paga y sale la devuelta de esa parte
// onPaid(resultado): despues de cobrar; onCancel: cerrar el panel
import { useState } from "react";
import { Banknote, Smartphone, Landmark, Wallet, Plus, Trash2, Split, BadgePercent, HandCoins } from "lucide-react";
import { Button, Input } from "@/shared";
import { changeOrderStatus } from "../services/orderService";
import { showSuccesAlert, showUnexpectedErrorAlert, showConfirmAlert } from "@/shared/services/alertService";
import { useAccess } from "@/features/auth/services/accessService";

const METHODS = [
    { id: "EFECTIVO", label: "Efectivo", icon: Banknote },
    { id: "NEQUI_DAVIPLATA", label: "Nequi / Daviplata", icon: Smartphone },
    { id: "TRANSFERENCIA", label: "Transferencia", icon: Landmark },
];
const MAX_PARTS = 8;

const money = (value) => `$${Number(value ?? 0).toLocaleString("es-CO")}`;
const digits = (value) => value.replace(/\D/g, "");
// propina sugerida del 10%, redondeada a los 100 pesos
const suggestedTip = (subtotal) => Math.round((subtotal * 0.1) / 100) * 100;

// billetes para no tener que escribir: el valor justo y los que suben al siguiente billete
const quickAmounts = (amount) => {
    const options = new Set([amount]);
    [10000, 20000, 50000, 100000].forEach((bill) => {
        const rounded = Math.ceil(amount / bill) * bill;
        if (rounded > amount) options.add(rounded);
    });
    return [...options].sort((a, b) => a - b).slice(0, 4);
};

// reparte el total en partes iguales (lo que sobra de la division va en la primera)
const splitEqual = (total, count) => {
    const base = Math.floor(total / count / 100) * 100;
    return Array.from({ length: count }, (_, i) => (i === 0 ? total - base * (count - 1) : base));
};

const section = "rounded-m3-md border border-bd-s100 bg-bg-w px-4 py-3 space-y-3";
const chip = (active) => `m3-state min-h-10 px-3 rounded-m3-full border text-m3-label-large font-semibold transition ${active ? "border-bd-t900 bg-bg-t900 text-bg-w" : "border-bd-s400 bg-bg-w text-br-s950"}`;

export default function PaymentPanel({ order, onPaid, onCancel }) {
    const can = useAccess();
    const canDiscount = can("ordenes_descuento");
    const subtotal = Number(order.total ?? 0);

    // propina: sin propina, la sugerida del 10% u otro valor
    const [tipMode, setTipMode] = useState("none");
    const [tipCustom, setTipCustom] = useState("");
    // descuento o cortesia
    const [discountOn, setDiscountOn] = useState(false);
    const [discountValue, setDiscountValue] = useState("");
    const [discountReason, setDiscountReason] = useState("");
    // partes del pago: con una sola parte el valor es siempre el total
    const [parts, setParts] = useState([{ method: "EFECTIVO", amount: "", received: "" }]);
    const [saving, setSaving] = useState(false);

    const tip = tipMode === "10" ? suggestedTip(subtotal) : tipMode === "custom" ? Number(tipCustom || 0) : 0;
    const discount = discountOn ? Math.min(Number(discountValue || 0), subtotal) : 0;
    const total = Math.max(subtotal - discount + tip, 0);
    const split = parts.length > 1;

    // valor de cada parte (con una sola parte es el total)
    const amounts = split ? parts.map((p) => Number(p.amount || 0)) : [total];
    const assigned = amounts.reduce((sum, a) => sum + a, 0);
    const pending = total - assigned;
    const changeOf = (part, index) => (part.method === "EFECTIVO" && part.received !== "" ? Number(part.received) - amounts[index] : null);
    const totalChange = parts.reduce((sum, part, i) => sum + Math.max(changeOf(part, i) ?? 0, 0), 0);

    // lo que falta para poder cobrar (se muestra en vez de dejar el boton sin explicacion)
    const problem =
        tipMode === "custom" && tip > subtotal ? "La propina no puede ser mayor que la cuenta" :
        discountOn && discount > 0 && discountReason.trim().length < 3 ? "Escribe el motivo del descuento" :
        total === 0 ? null :
        split && pending !== 0 ? (pending > 0 ? `Faltan ${money(pending)} por repartir` : `Las partes suman ${money(-pending)} de más`) :
        parts.some((p, i) => amounts[i] <= 0) ? "Cada parte necesita un valor" :
        parts.some((p) => p.method === "EFECTIVO" && p.received === "") ? "Escribe con cuánto paga en efectivo" :
        parts.some((p, i) => (changeOf(p, i) ?? 0) < 0) ? "El efectivo recibido no alcanza" : null;

    const updatePart = (index, changes) => setParts((prev) => prev.map((p, i) => (i === index ? { ...p, ...changes } : p)));

    // dividir: agrega una parte con lo que falta por repartir
    const addPart = () => {
        setParts((prev) => {
            if (prev.length >= MAX_PARTS) return prev;
            // al pasar de 1 a 2 partes, la primera se queda con la mitad
            if (prev.length === 1) {
                const [a, b] = splitEqual(total, 2);
                return [{ ...prev[0], amount: String(a) }, { method: "NEQUI_DAVIPLATA", amount: String(b), received: "" }];
            }
            return [...prev, { method: "EFECTIVO", amount: String(Math.max(pending, 0) || ""), received: "" }];
        });
    };
    const removePart = (index) => setParts((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
    const equalParts = () => {
        const values = splitEqual(total, parts.length);
        setParts((prev) => prev.map((p, i) => ({ ...p, amount: String(values[i]) })));
    };

    const handlePay = async () => {
        if (problem) return;
        const confirmation = await showConfirmAlert({
            title: total === 0 ? "¿Registrar como cortesía?" : `¿Cobrar ${money(total)}?`,
            text: "La mesa queda libre y la orden ya no se podrá modificar.",
            confirmButtonText: total === 0 ? "Registrar cortesía" : "Cobrar",
        });
        if (!confirmation.isConfirmed) return;

        setSaving(true);
        try {
            const payment = {
                tip,
                discount,
                discountReason: discount ? discountReason.trim() : "",
                parts: total === 0 ? [] : parts.map((p, i) => ({
                    method: p.method,
                    amount: amounts[i],
                    ...(p.method === "EFECTIVO" ? { received: Number(p.received) } : {}),
                })),
            };
            const result = await changeOrderStatus(order.id, "PAGADA", payment);
            const shortages = result?.shortages ?? [];
            const lines = [];
            if (result?.change) lines.push(`Devuelta: ${money(result.change)}.`);
            if (shortages.length) lines.push(`Ojo, no alcanzó el inventario para: ${shortages.map((s) => `${s.name} (faltan ${s.missing})`).join(", ")}.`);
            await onPaid?.(result);
            await showSuccesAlert({ title: total === 0 ? "Cortesía registrada" : "Pago registrado", text: lines.join(" ") || "La mesa quedó libre.", timer: shortages.length ? 8000 : 4000 });
        } catch (error) {
            await showUnexpectedErrorAlert({ text: error.message, timer: 3500 });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="sm:col-span-2 space-y-3 rounded-m3-lg border border-bd-s100 border-l-4 border-l-bd-t800 bg-bg-t50 p-4">
            <div className="flex items-center justify-between gap-3">
                <p className="text-m3-title-medium font-bold text-br-s950">Cobrar la orden</p>
                <p className="text-m3-body-medium text-br-s800">Platillos {money(subtotal)}</p>
            </div>

            {/* propina */}
            <div className={section}>
                <p className="flex items-center gap-2 text-m3-label-large font-semibold text-br-s900"><HandCoins size={16} /> Propina</p>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Propina">
                    <button type="button" role="radio" aria-checked={tipMode === "none"} className={chip(tipMode === "none")} onClick={() => setTipMode("none")}>Sin propina</button>
                    <button type="button" role="radio" aria-checked={tipMode === "10"} className={chip(tipMode === "10")} onClick={() => setTipMode("10")}>10% · {money(suggestedTip(subtotal))}</button>
                    <button type="button" role="radio" aria-checked={tipMode === "custom"} className={chip(tipMode === "custom")} onClick={() => setTipMode("custom")}>Otro valor</button>
                </div>
                {tipMode === "custom" && (
                    <Input label="Valor de la propina" htmlFor="pay-tip" type="text" inputMode="numeric" size="md" width="w-full sm:w-56" value={tipCustom} onChange={(e) => setTipCustom(digits(e.target.value))} placeholder="Ej: 3000" />
                )}
            </div>

            {/* descuento o cortesia: solo con permiso */}
            {canDiscount && (
                <div className={section}>
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <span className="flex items-center gap-2 text-m3-label-large font-semibold text-br-s900"><BadgePercent size={16} /> Descuento o cortesía</span>
                        <input type="checkbox" className="h-5 w-5 accent-[var(--color-bg-t900)]" checked={discountOn} onChange={(e) => setDiscountOn(e.target.checked)} />
                    </label>
                    {discountOn && (
                        <>
                            <div className="flex flex-wrap items-end gap-2">
                                <Input label="Valor del descuento" htmlFor="pay-discount" type="text" inputMode="numeric" size="md" width="w-full sm:w-48" value={discountValue} onChange={(e) => setDiscountValue(digits(e.target.value))} placeholder="Ej: 2000" />
                                <button type="button" className={chip(false)} onClick={() => setDiscountValue(String(Math.round((subtotal * 0.1) / 100) * 100))}>10%</button>
                                <button type="button" className={chip(false)} onClick={() => setDiscountValue(String(Math.round((subtotal * 0.2) / 100) * 100))}>20%</button>
                                <button type="button" className={chip(Number(discountValue) === subtotal)} onClick={() => setDiscountValue(String(subtotal))}>Cortesía total</button>
                            </div>
                            <Input label="Motivo" htmlFor="pay-discount-reason" type="text" fullWidth size="md" maxLength={150} value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} placeholder="Ej: cliente frecuente, demora en la cocina" />
                        </>
                    )}
                </div>
            )}

            {/* total a cobrar */}
            <div className="flex items-center justify-between gap-3 rounded-m3-md px-4 py-3 text-bg-w bg-bg-t900 bg-linear-135 from-bg-t950 to-bg-t800 shadow-m3-1">
                <div>
                    <p className="text-m3-label-large text-bg-w/90">Total a cobrar</p>
                    {(tip > 0 || discount > 0) && (
                        <p className="text-m3-body-small text-bg-w/85">{money(subtotal)}{discount ? ` − ${money(discount)}` : ""}{tip ? ` + ${money(tip)} propina` : ""}</p>
                    )}
                </div>
                <p className="text-m3-headline-small font-bold">{money(total)}</p>
            </div>

            {/* partes del pago */}
            {total > 0 && (
                <div className={section}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-2 text-m3-label-large font-semibold text-br-s900"><Wallet size={16} /> {split ? `Cuenta dividida en ${parts.length}` : "¿Cómo paga?"}</p>
                        <div className="flex flex-wrap gap-2">
                            {split && <button type="button" className={chip(false)} onClick={equalParts}>Partes iguales</button>}
                            {parts.length < MAX_PARTS && (
                                <button type="button" className={`${chip(false)} inline-flex items-center gap-1`} onClick={addPart}>
                                    {split ? <Plus size={16} /> : <Split size={16} />} {split ? "Otra parte" : "Dividir cuenta"}
                                </button>
                            )}
                        </div>
                    </div>

                    <ul className="space-y-3">
                        {parts.map((part, index) => {
                            const change = changeOf(part, index);
                            return (
                                <li key={index} className={split ? "rounded-m3-md border border-bd-s100 p-3 space-y-2" : "space-y-2"}>
                                    {split && (
                                        <div className="flex items-center justify-between">
                                            <span className="text-m3-label-large font-semibold text-br-s900">Parte {index + 1}</span>
                                            <button type="button" onClick={() => removePart(index)} aria-label={`Quitar la parte ${index + 1}`} className="m3-state grid place-items-center h-9 w-9 rounded-m3-full text-m3-error">
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    )}
                                    <div role="radiogroup" aria-label={`Forma de pago${split ? ` de la parte ${index + 1}` : ""}`} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        {METHODS.map((m) => {
                                            const active = part.method === m.id;
                                            return (
                                                <button key={m.id} type="button" role="radio" aria-checked={active} onClick={() => updatePart(index, { method: m.id })}
                                                    className={`m3-state flex items-center justify-center gap-2 min-h-11 px-3 rounded-m3-sm border font-semibold transition ${active ? "border-bd-t900 bg-bg-t900 text-bg-w shadow-m3-1" : "border-bd-s400 bg-bg-w text-br-s950"}`}>
                                                    <m.icon size={18} />
                                                    {m.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                                        {split && (
                                            <Input label="Valor de esta parte" htmlFor={`pay-amount-${index}`} type="text" inputMode="numeric" size="md" fullWidth value={part.amount} onChange={(e) => updatePart(index, { amount: digits(e.target.value) })} />
                                        )}
                                        {part.method === "EFECTIVO" && (
                                            <Input label="¿Con cuánto paga?" htmlFor={`pay-received-${index}`} type="text" inputMode="numeric" size="md" fullWidth value={part.received} onChange={(e) => updatePart(index, { received: digits(e.target.value) })} placeholder={String(amounts[index] || "")} />
                                        )}
                                    </div>
                                    {part.method === "EFECTIVO" && amounts[index] > 0 && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            {quickAmounts(amounts[index]).map((amount) => (
                                                <button key={amount} type="button" className={chip(Number(part.received) === amount)} onClick={() => updatePart(index, { received: String(amount) })}>
                                                    {amount === amounts[index] ? "Justo" : money(amount)}
                                                </button>
                                            ))}
                                            {change !== null && (
                                                <span className={`ml-auto text-m3-title-small font-bold ${change >= 0 ? "text-m3-success" : "text-m3-error"}`} aria-live="polite">
                                                    {change >= 0 ? `Devuelta ${money(change)}` : `Faltan ${money(-change)}`}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>

                    {split && (
                        <p className={`text-m3-body-medium font-semibold ${pending === 0 ? "text-m3-success" : "text-m3-error"}`} aria-live="polite">
                            {pending === 0 ? "Las partes completan el total" : pending > 0 ? `Faltan ${money(pending)} por repartir` : `Sobran ${money(-pending)}`}
                        </p>
                    )}
                </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 [&_button]:w-full sm:[&_button]:w-auto">
                {problem && <p className="sm:mr-auto text-m3-body-medium text-br-s800" aria-live="polite">{problem}</p>}
                <Button size="md" variant="contorno" type="button" onClick={onCancel} disabled={saving}>Cancelar</Button>
                <Button size="md" variant="espresso" type="button" onClick={handlePay} disabled={saving || Boolean(problem)}>
                    <Wallet size={16} />
                    {saving ? "Guardando..." : total === 0 ? "Registrar cortesía" : `Cobrar ${money(total)}${totalChange ? ` · devuelta ${money(totalChange)}` : ""}`}
                </Button>
            </div>
        </div>
    );
}
