const fs = require("node:fs");
const path = require("node:path");

// Giữ import() nguyên dạng để Node nạp PDFKit qua ESM.
fs.copyFileSync(
  path.resolve(__dirname, "../helpers/pdfkit-loader.cjs"),
  path.resolve(__dirname, "../dist/helpers/pdfkit-loader.cjs")
);
