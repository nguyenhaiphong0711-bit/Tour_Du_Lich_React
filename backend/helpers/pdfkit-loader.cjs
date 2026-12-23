// Nạp bản ESM của PDFKit để tương thích với fontkit trên Node.js.
module.exports = async () => {
  const pdfkit = await import("pdfkit");
  return pdfkit.default;
};
