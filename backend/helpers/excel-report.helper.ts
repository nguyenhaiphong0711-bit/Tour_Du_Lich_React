export {};
const ExcelJS = require("exceljs");

module.exports.create = async ({ title, subtitle, columns, rows, totals = {} }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Tour Du Lịch";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet("Báo cáo", { views: [{ state: "frozen", ySplit: 4 }] });
  sheet.mergeCells(1, 1, 1, columns.length);
  sheet.getCell(1, 1).value = title;
  sheet.getCell(1, 1).font = { name: "Aptos Display", size: 18, bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getCell(1, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF163B5C" } };
  sheet.getRow(1).height = 34;
  sheet.mergeCells(2, 1, 2, columns.length);
  sheet.getCell(2, 1).value = subtitle || "Báo cáo trích xuất từ hệ thống Tour Du Lịch";
  sheet.getCell(2, 1).font = { name: "Aptos", size: 10, italic: true, color: { argb: "FF526579" } };
  sheet.getRow(2).height = 22;
  sheet.addRow([]);
  const header = sheet.addRow(columns.map(column => column.header));
  header.height = 28;
  header.eachCell(cell => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F6A8A" } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = { bottom: { style: "medium", color: { argb: "FF163B5C" } } };
  });
  for(const item of rows) {
    const row = sheet.addRow(columns.map(column => item[column.key] ?? null));
    row.eachCell(cell => { cell.alignment = { vertical: "middle" }; });
    if(row.number % 2 === 1) row.eachCell(cell => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F7FA" } }; });
    columns.forEach((column, index) => {
      if(column.type === "money") row.getCell(index + 1).numFmt = '#,##0;[Red]-#,##0;–';
      if(column.type === "date") row.getCell(index + 1).numFmt = "dd/mm/yyyy hh:mm";
      if(column.type === "text") row.getCell(index + 1).numFmt = "@";
    });
  }
  if(rows.length) sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + rows.length, column: columns.length } };
  if(Object.keys(totals).length) {
    const totalRow = sheet.addRow(columns.map(column => totals[column.key] ?? null));
    totalRow.font = { bold: true, color: { argb: "FF163B5C" } };
    totalRow.eachCell(cell => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5EEF4" } }; });
  }
  columns.forEach((column, index) => { sheet.getColumn(index + 1).width = column.width || 18; });
  sheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
  sheet.headerFooter.oddFooter = "Tour Du Lịch · Trang &P / &N";
  return Buffer.from(await workbook.xlsx.writeBuffer());
};
