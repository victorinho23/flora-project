// src/features/settings/components/PaymentQr.jsx
// QR de un medio de pago: si el negocio subio la foto del QR oficial (el de Nequi o el del banco) se muestra esa,
// que el cliente puede pagar directo desde su app; si no, Flora arma un QR con los datos
// (a quien, numero, valor y referencia) para que el cliente los copie en su app
import { useEffect, useState } from "react";
import QRCode from "qrcode";

export default function PaymentQr({ destination, amount, reference, size = 220 }) {
    const [svg, setSvg] = useState("");

    // texto del QR armado por Flora: los datos del medio mas el valor y la referencia de este cobro
    const text = [destination.qrText, amount ? `Valor: $${Number(amount).toLocaleString("es-CO")}` : "", reference ? `Referencia: ${reference}` : ""]
        .filter(Boolean)
        .join("\n");

    useEffect(() => {
        if (destination.qrImage) return;
        let active = true;
        QRCode.toString(text, { type: "svg", margin: 1, width: size, color: { dark: "#2b1a10", light: "#ffffff" } })
            .then((code) => active && setSvg(code))
            .catch(() => active && setSvg(""));
        return () => { active = false; };
    }, [destination.qrImage, text, size]);

    if (destination.qrImage) {
        return (
            <img
                src={destination.qrImage}
                alt={`QR oficial de ${destination.name}`}
                style={{ width: size, height: size }}
                className="rounded-m3-md bg-bg-w object-contain border border-bd-s100"
            />
        );
    }

    return (
        <div
            role="img"
            aria-label={`QR con los datos de ${destination.name}`}
            style={{ width: size, height: size }}
            className="rounded-m3-md bg-bg-w border border-bd-s100 [&_svg]:w-full [&_svg]:h-full"
            dangerouslySetInnerHTML={{ __html: svg }}
        />
    );
}
