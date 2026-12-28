const fs = require("node:fs");
const path = require("node:path");

// Giữ import() nguyên dạng để Node nạp PDFKit qua ESM.
fs.copyFileSync(
  path.resolve(__dirname, "../helpers/pdfkit-loader.cjs"),
  path.resolve(__dirname, "../dist/helpers/pdfkit-loader.cjs")
);

fs.mkdirSync(path.resolve(__dirname, "../dist/assets"), { recursive: true });
fs.copyFileSync(
  path.resolve(__dirname, "../assets/DejaVuSans.ttf"),
  path.resolve(__dirname, "../dist/assets/DejaVuSans.ttf")
);
fs.copyFileSync(
  path.resolve(__dirname, "../assets/Times-Compatible-Regular.ttf"),
  path.resolve(__dirname, "../dist/assets/Times-Compatible-Regular.ttf")
);
fs.copyFileSync(
  path.resolve(__dirname, "../assets/Times-Compatible-Bold.ttf"),
  path.resolve(__dirname, "../dist/assets/Times-Compatible-Bold.ttf")
);
