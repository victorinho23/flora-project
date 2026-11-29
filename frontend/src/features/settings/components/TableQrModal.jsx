// src/features/settings/components/TableQrModal.jsx
// codigos QR de cada mesa: el cliente lo escanea y abre la carta digital (solo para ver, sin pedir)
// se imprimen todos en una hoja para recortar y pegar en las mesas
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { QrCode, Printer, ExternalLink } from "lucide-react";
import { DetailModal, Button } from "@/shared";

// direccion publica de la app (la del servidor, ej. https://flora-cafe.duckdns.org) para que el QR sirva en cualquier celular
// aunque lo imprimas desde tu computador; se pone en VITE_PUBLIC_URL. Si no esta, se usa la direccion donde estas
const PUBLIC_URL = (import.meta.env.VITE_PUBLIC_URL || window.location.origin).replace(/\/+$/, "");
// localhost o una ip de la casa no se pueden abrir desde el celular de un cliente
const isLocal = /localhost|127\.0\.0\.1|192\.168\.|10\.\d+\.|\[::1\]/.test(PUBLIC_URL);
const menuUrl = (number) => `${PUBLIC_URL}/carta/${number}`;

export default function TableQrModal({ open, onClose, tables = [] }) {
    const [codes, setCodes] = useState({});

    // los QR se dibujan como imagen (svg en texto) en el navegador, no se guarda nada
    useEffect(() => {
        if (!open) return;
        let active = true;
        Promise.all(tables.map(async (t) => [t.number, await QRCode.toString(menuUrl(t.number), { type: "svg", margin: 1, width: 180, color: { dark: "#2b1a10", light: "#ffffff" } })]))
            .then((list) => active && setCodes(Object.fromEntries(list)));
        return () => { active = false; };
    }, [open, tables]);

    if (!open) return null;

    return (
        <DetailModal open onClose={onClose} icon={QrCode} title="QR de las mesas" subtitle="El cliente lo escanea y ve la carta en su celular" size="max-w-5xl" bodyClassName="grid-cols-1" footer={false}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-m3-body-medium text-br-s800 space-y-1">
                    <p>Imprímelos, recórtalos y pégalos en cada mesa. El cliente ve la carta y puede llamar al mesero o pedir la cuenta.</p>
                    <p>Dirección del QR: <b className="text-br-s950 break-all">{PUBLIC_URL}</b></p>
                </div>
                <div className="flex gap-2">
                    <Button size="md" variant="contorno" type="button" onClick={() => window.open(`${PUBLIC_URL}/carta`, "_blank", "noopener")}>
                        <ExternalLink size={16} />
                        Ver la carta
                    </Button>
                    <Button size="md" variant="espresso" type="button" onClick={() => window.print()}>
                        <Printer size={16} />
                        Imprimir
                    </Button>
                </div>
            </div>

            {/* aviso si el QR apunta a una direccion que los celulares de los clientes no pueden abrir */}
            {isLocal && (
                <p className="rounded-m3-md bg-m3-error-container text-m3-on-error-container px-4 py-3 text-m3-body-medium" role="alert">
                    Estos QR apuntan a <b>{PUBLIC_URL}</b>, que solo abre en este computador. Antes de imprimirlos publica la app en el servidor
                    o pon su dirección en <code>VITE_PUBLIC_URL</code> (archivo <code>.env.production</code> del frontend) y vuelve a compilar.
                </p>
            )}

            {/* en pantalla y al imprimir (la clase qr-hoja es la que sale en papel) */}
            <ul className="qr-hoja grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {tables.map((t) => (
                    <li key={t.id} className="flex flex-col items-center gap-1 rounded-m3-lg border border-dashed border-bd-s400 bg-bg-w p-3 text-center break-inside-avoid">
                        <p className="text-m3-label-large font-semibold text-br-t950">FLORA</p>
                        <div className="w-36 h-36 [&_svg]:w-full [&_svg]:h-full" dangerouslySetInnerHTML={{ __html: codes[t.number] ?? "" }} />
                        <p className="text-m3-title-large font-bold text-br-s950">Mesa {t.number}</p>
                        <p className="text-m3-body-small text-br-s800">Escanea para ver la carta</p>
                    </li>
                ))}
            </ul>
        </DetailModal>
    );
}
