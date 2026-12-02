// src/features/settings/components/PaymentMethodsModal.jsx
// Configuracion > Medios de pago: a donde le llega la plata al negocio (Nequi, llave Bre-B o cuenta bancaria)
// al cobrar por Nequi o transferencia se le muestra al cliente el QR y los datos del medio elegido
// el formulario tiene dos botones arriba: "Nequi" y "Transferencia / Bre-B"; se pide el numero (o la llave o la cuenta),
// el banco se elige de una lista y si quieren se sube la foto del QR oficial. El nombre se arma solo
import { useEffect, useState } from "react";
import { Wallet, Plus, Pencil, Info, Smartphone, Landmark, QrCode } from "lucide-react";
import { DetailModal, Button, Input, Select, Imageinput, Checkbox, Switch } from "@/shared";
import PaymentQr from "./PaymentQr";
import { DESTINATION_TYPES, BANKS, BREB_ENTITIES, OTHER_BANK, bankOptions, getAllPaymentMethods, createPaymentMethod, updatePaymentMethod, setPaymentMethodStatus, typeLabel } from "../services/paymentMethodService";
import { showSuccesAlert, showErrorAlert, showConfirmAlert } from "@/shared/services/alertService";

// las dos interfaces del formulario y que tipos tiene cada una
const MODES = [
    { id: "app", label: "Nequi", icon: Smartphone, types: ["NEQUI"] },
    { id: "bank", label: "Transferencia / Bre-B", short: "Transferencia", icon: Landmark, types: ["BREB", "CUENTA"] },
];
const modeOf = (type) => (MODES[1].types.includes(type) ? MODES[1] : MODES[0]);
const SUB_LABELS = { BREB: "Llave Bre-B", CUENTA: "Cuenta bancaria" };

// chip para elegir (los mismos estilos de los filtros)
const chip = (active) =>
    `m3-state inline-flex items-center gap-2 h-10 px-4 rounded-m3-full border text-m3-label-large font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-focus ${active ? "bg-m3-secondary-container text-m3-on-secondary-container border-transparent" : "bg-bg-w text-br-s950 border-bd-s300"}`;

const empty = { type: "NEQUI", name: "", holder: "", number: "", bank: "", accountType: "", qrImage: [], removeQr: false };

// titulo de cada parte del formulario
const Step = ({ n, children }) => (
    <p className="flex items-center gap-2 text-m3-title-small font-bold text-br-s950">
        <span className="w-6 h-6 grid place-items-center rounded-m3-full bg-bg-s950 text-bg-w text-m3-label-medium">{n}</span>
        {children}
    </p>
);

export default function PaymentMethodsModal({ open, onClose }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    // null = viendo la lista; "new" o el medio que se esta editando
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(empty);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    // true si el banco no esta en la lista y lo escriben a mano
    const [bankOther, setBankOther] = useState(false);

    const load = () => getAllPaymentMethods()
        .then(setItems)
        .catch((err) => showErrorAlert({ title: "No se pudieron cargar los medios de pago", text: err.message, confirmButtonText: "Entendido", timer: 4000 }))
        .finally(() => setLoading(false));

    useEffect(() => {
        if (open) load();
    }, [open]);

    if (!open) return null;

    const type = DESTINATION_TYPES.find((t) => t.value === form.type) ?? DESTINATION_TYPES[0];
    const mode = modeOf(form.type);
    // cambiar de interfaz o de tipo limpia los errores del numero (cada tipo pide algo distinto)
    const pickType = (value) => {
        setForm((prev) => ({ ...prev, type: value, bank: "", accountType: "" }));
        setBankOther(false);
        setErrors({});
    };
    // el banco se elige de la lista; "Otro" deja escribirlo
    const banks = form.type === "BREB" ? BREB_ENTITIES : BANKS;
    const bankSelect = bankOther ? OTHER_BANK : form.bank;
    const pickBank = (e) => {
        const value = e.target.value;
        setBankOther(value === OTHER_BANK);
        setForm((prev) => ({ ...prev, bank: value === OTHER_BANK ? "" : value }));
        setErrors((prev) => ({ ...prev, bank: undefined }));
    };
    const change = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        setErrors((prev) => ({ ...prev, [name]: undefined }));
    };

    const openForm = (item) => {
        setErrors({});
        setForm(item ? { ...empty, ...item, bank: item.bank ?? "", accountType: item.accountType ?? "", qrImage: [] } : empty);
        setBankOther(Boolean(item?.bank) && ![...BANKS, ...BREB_ENTITIES].includes(item.bank));
        setEditing(item ?? "new");
    };

    const save = async () => {
        setSaving(true);
        try {
            if (editing === "new") await createPaymentMethod(form);
            else await updatePaymentMethod(editing.id, form);
            setEditing(null);
            await load();
            await showSuccesAlert({ title: "Medio de pago guardado", text: "Ya sale al cobrar por Nequi o transferencia.", timer: 2500 });
        } catch (err) {
            if (err.field) setErrors({ [err.field]: err.message });
            else await showErrorAlert({ title: "No se pudo guardar", text: err.message, confirmButtonText: "Entendido", timer: 4000 });
        } finally {
            setSaving(false);
        }
    };

    // prender o apagar un medio (apagado no sale al cobrar, pero los pagos viejos lo siguen mostrando)
    const toggle = async (item, value) => {
        const result = await showConfirmAlert({
            title: `¿${value ? "Activar" : "Desactivar"} ${item.name}?`,
            text: value ? "Va a salir al cobrar." : "Deja de salir al cobrar; los pagos que ya llegaron a este medio no cambian.",
            confirmButtonText: value ? "Activar" : "Desactivar",
        });
        if (!result.isConfirmed) return false;
        try {
            await setPaymentMethodStatus(item.id, value);
            await load();
            return true;
        } catch (err) {
            await showErrorAlert({ title: "No se pudo cambiar", text: err.message, confirmButtonText: "Entendido", timer: 4000 });
            return false;
        }
    };

    return (
        <DetailModal open onClose={onClose} icon={Wallet} title={editing ? (editing === "new" ? "Agregar medio de pago" : `Editar ${editing.name}`) : "Medios de pago"} subtitle="A dónde le llega la plata al negocio" size={editing ? "max-w-2xl" : "max-w-4xl"} bodyClassName="grid-cols-1" footer={false} closeOnBackdrop={!editing}>
            {!editing ? (
                <>
                    <p className="flex gap-2 rounded-m3-md border border-bd-t300 bg-bg-t50 px-4 py-3 text-m3-body-medium text-br-s900">
                        <Info size={18} className="shrink-0 mt-0.5" />
                        <span>Agrega el Nequi y la cuenta o llave Bre-B del negocio. Al cobrar, el mesero le muestra al cliente el QR y le toma foto al comprobante.</span>
                    </p>
                    {loading ? (
                        <p className="text-m3-body-large text-br-s800">Cargando...</p>
                    ) : items.length === 0 ? (
                        <p className="text-m3-body-large text-br-s800">Todavía no hay medios de pago. Agrega el Nequi o la cuenta (o llave Bre-B) del negocio.</p>
                    ) : (
                        <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {items.map((item) => (
                                <li key={item.id} className={`flex gap-4 rounded-m3-lg border border-bd-s100 bg-bg-w p-4 shadow-m3-1 ${item.isActive ? "" : "opacity-70"}`}>
                                    <PaymentQr destination={item} size={96} />
                                    <div className="flex-1 min-w-0 space-y-1">
                                        <p className="text-m3-label-large font-semibold text-br-t900">{typeLabel(item.type)}{item.qrImage ? " · QR oficial" : ""}</p>
                                        <p className="text-m3-title-medium font-bold text-br-s950 truncate">{item.name}</p>
                                        <p className="text-m3-body-medium text-br-s800 break-all">{item.number}{item.bank ? ` · ${item.bank}` : ""}</p>
                                        {item.holder && <p className="text-m3-body-medium text-br-s800 truncate">Titular: {item.holder}</p>}
                                    </div>
                                    <div className="flex flex-col items-end justify-between gap-2">
                                        <Switch checked={item.isActive} onChange={(value) => toggle(item, value)} />
                                        <Button size="sm" variant="contorno" type="button" onClick={() => openForm(item)} aria-label={`Editar ${item.name}`}>
                                            <Pencil size={14} />
                                            Editar
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="flex justify-end">
                        <Button size="md" variant="espresso" type="button" onClick={() => openForm(null)}>
                            <Plus size={16} />
                            Agregar medio de pago
                        </Button>
                    </div>
                </>
            ) : (
                <div className="flex flex-col gap-6">
                    {/* 1. a donde llega: Nequi o transferencia / Bre-B */}
                    <section className="flex flex-col gap-3">
                        <Step n={1}>¿Por dónde te pagan?</Step>
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-m3-full bg-bg-p100 border border-bd-s100" role="group" aria-label="Tipo de medio de pago">
                            {MODES.map(({ id, label, short, icon: Icon, types }) => (
                                <button
                                    key={id}
                                    type="button"
                                    aria-pressed={mode.id === id}
                                    onClick={() => mode.id !== id && pickType(types[0])}
                                    className={`m3-state flex items-center justify-center gap-2 h-11 px-3 rounded-m3-full text-m3-label-large font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-focus ${mode.id === id ? "bg-bg-s950 text-bg-w shadow-m3-1" : "text-br-s950"}`}
                                >
                                    <Icon size={18} aria-hidden="true" />
                                    {/* en el celular va el nombre corto para que no se corte */}
                                    {short ? (
                                        <>
                                            <span className="sm:hidden">{short}</span>
                                            <span className="hidden sm:inline truncate">{label}</span>
                                        </>
                                    ) : label}
                                </button>
                            ))}
                        </div>
                        {mode.types.length > 1 && (
                            <div className="flex flex-wrap gap-2" role="group" aria-label="Llave o cuenta">
                                {mode.types.map((value) => (
                                    <button key={value} type="button" aria-pressed={form.type === value} onClick={() => form.type !== value && pickType(value)} className={chip(form.type === value)}>
                                        {SUB_LABELS[value]}
                                    </button>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* 2. los datos: siempre en el mismo orden y con el mismo ancho */}
                    <section className="flex flex-col gap-3">
                        <Step n={2}>Datos</Step>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {form.type !== "NEQUI" && (
                                <Select label={form.type === "BREB" ? "Entidad de la llave (opcional)" : "Banco"} name="bank" htmlFor="pm-bank" value={bankSelect} placeholder="Elige de la lista" options={bankOptions(banks)} onChange={pickBank} error={bankOther ? undefined : errors.bank} fullWidth />
                            )}
                            {form.type === "CUENTA" && (
                                <Select label="Tipo de cuenta (opcional)" name="accountType" htmlFor="pm-account-type" value={form.accountType} placeholder="Elige" options={[{ value: "AHORROS", label: "Ahorros" }, { value: "CORRIENTE", label: "Corriente" }]} onChange={change} error={errors.accountType} fullWidth />
                            )}
                            {bankOther && (
                                <Input label="¿Cuál?" name="bank" htmlFor="pm-bank-other" value={form.bank} onChange={change} error={errors.bank} placeholder="Nombre del banco o la entidad" maxLength={60} fullWidth />
                            )}
                            {/* en Bre-B la llave va primero (es lo importante) y la entidad al lado */}
                            <div className={form.type === "BREB" && !bankOther ? "order-first" : "sm:col-span-2"}>
                                <Input label={type.numberLabel} name="number" htmlFor="pm-number" value={form.number} onChange={change} error={errors.number} placeholder={type.placeholder} maxLength={60} inputMode={form.type === "BREB" ? "text" : "numeric"} fullWidth />
                            </div>
                        </div>
                        {(errors.name || errors.holder) && <p className="text-m3-body-medium text-m3-error">{errors.name || errors.holder}</p>}
                    </section>

                    {/* 3. el QR oficial, en una franja: el cuadro chico a la izquierda y la explicacion al lado */}
                    <section className="flex flex-col gap-3">
                        <Step n={3}>QR oficial <span className="font-normal text-br-s800">(opcional)</span></Step>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-m3-lg border border-bd-s100 bg-bg-p50 p-4">
                            <div className="shrink-0 mx-auto sm:mx-0 [&_.border-dashed]:w-32 [&_.border-dashed]:h-32 [&_.border-dashed]:rounded-m3-md [&_.border-dashed_.text-m3-title-small]:text-m3-label-medium [&_.border-dashed_svg]:w-5 [&_.border-dashed_.opacity-80.font-normal]:hidden">
                                <Imageinput
                                    value={form.qrImage}
                                    onChange={(files) => setForm((prev) => ({ ...prev, qrImage: files, removeQr: false }))}
                                    multiple={false}
                                    variant="latte"
                                    formats={["png", "jpg", "jpeg", "webp"]}
                                    maxSizeMB={15}
                                    currentUrl={editing !== "new" && !form.removeQr ? editing.qrImage : undefined}
                                />
                            </div>
                            <div className="flex-1 space-y-2 text-m3-body-medium text-br-s900">
                                <p className="flex gap-2">
                                    <QrCode size={18} className="shrink-0 mt-0.5 text-br-t900" />
                                    <span>
                                        {mode.id === "app"
                                            ? "Sácalo en la app de Nequi (Cobrar › QR) y súbele una foto."
                                            : "Sácalo en la app de tu banco, en la zona Bre-B, y súbele una foto."}
                                    </span>
                                </p>
                                <p className="text-br-s800">Si no subes foto, Flora arma un QR con el número para que el cliente lo copie. PNG, JPG o WEBP, máximo 15 MB.</p>
                                {editing !== "new" && editing.qrImage && (
                                    <Checkbox id="pm-remove-qr" name="removeQr" label="Quitar la foto del QR oficial" checked={form.removeQr} onChange={(e) => setForm((prev) => ({ ...prev, removeQr: e.target.checked }))} />
                                )}
                            </div>
                        </div>
                    </section>

                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2 border-t border-bd-s100 [&_button]:w-full sm:[&_button]:w-auto">
                        <Button size="md" variant="contorno" type="button" onClick={() => setEditing(null)} disabled={saving}>Cancelar</Button>
                        <Button size="md" variant="espresso" type="button" onClick={save} disabled={saving}>{saving ? "Guardando..." : "Guardar"}</Button>
                    </div>
                </div>
            )}
        </DetailModal>
    );
}
