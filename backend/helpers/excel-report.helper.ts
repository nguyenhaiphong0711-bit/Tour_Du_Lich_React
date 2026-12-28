export {};
const ExcelJS = require("exceljs");

const addReportSheet = (workbook, options) => {
  const { name = "Báo cáo", title, subtitle, columns, rows, totals = {} } = options;
  const sheet = workbook.addWorksheet(name, { views: [{ state: "frozen", ySplit: 4 }] });
  sheet.properties.defaultRowHeight = 22;
  sheet.mergeCells(1, 1, 1, columns.length);
  sheet.getCell(1, 1).value = title;
  sheet.getCell(1, 1).font = { name: "Aptos Display", size: 18, bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getCell(1, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF163B5C" } };
  sheet.getCell(1, 1).alignment = { vertical: "middle", indent: 1 };
  sheet.getRow(1).height = 34;
  sheet.mergeCells(2, 1, 2, columns.length);
  sheet.getCell(2, 1).value = subtitle || "Báo cáo trích xuất từ hệ thống Tour Du Lịch";
  sheet.getCell(2, 1).font = { name: "Aptos", size: 10, italic: true, color: { argb: "FF526579" } };
  sheet.getCell(2, 1).alignment = { vertical: "middle", indent: 1 };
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
    row.eachCell(cell => { cell.alignment = { vertical: "middle", indent: 1 }; });
    if(row.number % 2 === 1) row.eachCell(cell => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F7FA" } }; });
    columns.forEach((column, index) => {
      if(column.type === "money") row.getCell(index + 1).numFmt = '#,##0;[Red]-#,##0;–';
      if(column.type === "date") row.getCell(index + 1).numFmt = "dd/mm/yyyy hh:mm";
      if(column.type === "integer") row.getCell(index + 1).numFmt = "#,##0";
      if(column.type === "text") row.getCell(index + 1).numFmt = "@";
    });
  }
  if(rows.length) sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + rows.length, column: columns.length } };
  if(Object.keys(totals).length) {
    const totalRow = sheet.addRow(columns.map(column => totals[column.key] ?? null));
    totalRow.font = { bold: true, color: { argb: "FF163B5C" } };
    totalRow.height = 26;
    totalRow.eachCell(cell => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5EEF4" } }; });
    columns.forEach((column, index) => {
      if(column.type === "money") totalRow.getCell(index + 1).numFmt = '#,##0;[Red]-#,##0;–';
      if(column.type === "integer") totalRow.getCell(index + 1).numFmt = "#,##0";
    });
  }
  columns.forEach((column, index) => { sheet.getColumn(index + 1).width = column.width || 18; });
  sheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9,
    horizontalCentered: true,
    margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 }
  };
  sheet.pageSetup.printTitlesRow = "1:4";
  sheet.headerFooter.oddFooter = "Tour Du Lịch · Trang &P / &N";
  return sheet;
};

const createWorkbook = async ({ sheets, creator = "Tour Du Lịch" }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = creator;
  workbook.created = new Date();
  for(const sheet of sheets) {
    addReportSheet(workbook, sheet);
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
};

module.exports.createWorkbook = createWorkbook;
module.exports.create = async options => createWorkbook({
  creator: options.creator,
  sheets: [{ ...options, name: options.name || "Báo cáo" }]
});
