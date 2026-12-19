// Bundles src/main.ts and inlines it into src/page.html -> dist/Evolution.html (one single file).
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const result = await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  minify: true,
  write: false,
  format: "iife",
  target: "es2022",
});
const js = (result.outputFiles[0]?.text ?? "").replace(/<\/script/gi, "<\\/script");
const page = readFileSync("src/page.html", "utf8");
const html = page.replace("/*APP*/", () => js);
mkdirSync("dist", { recursive: true });
writeFileSync("dist/Evolution.html", html);
console.log(`dist/Evolution.html: ${(html.length / 1024).toFixed(1)} KB`);
