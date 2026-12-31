import ExcelJS from 'exceljs';
import PdfPrinter from 'pdfmake';
import type { Report } from './reports.service';

// TODO(Albert): ganti dengan fungsi ekspor bersama bila sudah tersedia.
export async function toXlsx(r: Report): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(r.judul.slice(0, 31));
  ws.columns = r.kolom.map((k) => ({ header: k.label, key: k.key, width: 18 }));
  ws.getRow(1).font = { bold: true };
  r.baris.forEach((b) => ws.addRow(b));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function toPdf(r: Report): Promise<Buffer> {
  const f = {
    Helvetica: {
      normal: 'Helvetica',
      bold: 'Helvetica-Bold',
      italics: 'Helvetica-Oblique',
      bolditalics: 'Helvetica-BoldOblique',
    },
  };
  const doc = new PdfPrinter(f).createPdfKitDocument({
    pageOrientation: 'landscape',
    defaultStyle: { font: 'Helvetica', fontSize: 9 },
    content: [
      { text: 'MAIZSTOCK — ICARE Pasuruan · Koperasi Jagung Jaya Abadi', fontSize: 8, color: '#52525b', margin: [0, 0, 0, 2] },
      { text: r.judul, fontSize: 14, bold: true, margin: [0, 0, 0, 8] },
      {
        table: {
          headerRows: 1,
          body: [
            r.kolom.map((k) => ({ text: k.label, bold: true })),
            ...r.baris.map((b) => r.kolom.map((k) => String(b[k.key] ?? ''))),
          ],
        },
      },
    ],
  });
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    doc.on('data', (c: Buffer) => parts.push(c));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    doc.on('error', reject);
    doc.end();
  });
}
