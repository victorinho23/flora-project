// Utilidad para transformar datos en dataset de reporte
import { buildReportDataset } from "@/shared/reports/utils/buildReportDataset";

// Servicios de exportacion: se descargan solo cuando alguien saca un reporte (el PDF y el Excel pesan mucho)

// Patrón: Application Service (coordina utilidades y servicios)
export async function generateReport({
    format,             // "excel" | "pdf"
    data,               // Registros que ya mando filtrados el backend (orders, menu, suppliers, users...)
    selectedFields,     // Campos seleccionados por el usuario
    fileNamePrefix = "reporte",
    reportTitle = "Reporte",    // Titulo mostrado dentro del PDF
    sheetName = "Datos",        // Nombre de la pestaña del Excel
}) {

    // Construccion del dataset (desacoplado de la UI)
    const { headers, rows } = buildReportDataset({
        data,
        selectedFields,
    });

    // Validacion: evita generar archivos vacios
    if (!rows.length) {
        return false; // Corte de ejecución
    }

    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const meta = {
        company: "Flora · Cafetería y pizzería",
        title: reportTitle,
        user: "Administrador",
        generatedAt: now.toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short" }),
    };

    // Seleccion de estrategia de exportacion segun formato
    if (format === "excel") {
        const { generateExcelReport } = await import("@/shared/reports/services/generateExcelReport");
        generateExcelReport({
            headers,
            rows,
            fileName: `${fileNamePrefix}-${timestamp}.xlsx`,
            sheetName,
            meta,
        });
    }

    if (format === "pdf") {
        const { generatePdfReport } = await import("@/shared/reports/services/generatePdfReport");
        generatePdfReport({
            headers,
            rows,
            fileName: `${fileNamePrefix}-${timestamp}.pdf`,
            reportTitle,
            meta,
        });
    }

    return true;
}
