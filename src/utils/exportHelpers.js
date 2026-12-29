import { format } from "date-fns";
const stamp = () => format(new Date(), "yyyyMMdd-HHmm");
const download = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const cell = (v) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : v);
const table = (cols, rows) => ({ head: cols.map((c) => c.header), body: rows.map((r) => cols.map((c) => cell(c.accessor ? c.accessor(r) : r[c.key]))) });
export function exportCSV(name, cols, rows) {
  const { head, body } = table(cols, rows);
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  download(new Blob([[head, ...body].map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" }), `${name}-${stamp()}.csv`);
}
export async function exportExcel(name, cols, rows) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet(name.slice(0, 30));
  const { head, body } = table(cols, rows);
  ws.addRow(head).font = { bold: true }; body.forEach((r) => ws.addRow(r));
  ws.columns.forEach((c) => (c.width = 18));
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${name}-${stamp()}.xlsx`);
}
export async function exportPDF(name, cols, rows, title = name) {
  const { jsPDF } = await import("jspdf"); const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: cols.length > 6 ? "landscape" : "portrait" });
  doc.setFontSize(14); doc.text(title, 14, 16);
  const { head, body } = table(cols, rows);
  autoTable(doc, { head: [head], body, startY: 22, styles: { fontSize: 8 }, headStyles: { fillColor: [16, 28, 48] } });
  doc.save(`${name}-${stamp()}.pdf`);
}
