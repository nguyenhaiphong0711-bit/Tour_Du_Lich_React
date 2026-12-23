const path = require("node:path");
const esbuild = require("esbuild");

const output = path.resolve(__dirname, "../dist");
const sanitizer = path.join(output, "sanitize-html.cjs");

// Đóng gói htmlparser2 ESM cùng sanitize-html để CommonJS không phải require ESM.
esbuild.buildSync({
  entryPoints: [require.resolve("sanitize-html")],
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: sanitizer
});

esbuild.buildSync({
  entryPoints: [path.join(output, "src/vercel-app.js")],
  bundle: true,
  platform: "node",
  format: "cjs",
  packages: "external",
  alias: { "sanitize-html": sanitizer },
  outfile: path.join(output, "vercel-bundle.cjs")
});
