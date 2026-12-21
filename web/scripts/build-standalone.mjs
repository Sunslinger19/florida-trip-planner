// Builds dist/florida-trip-planner.html: the whole planner in one file a tester can double-click.
// Trip data is inlined; the forecast is fetched live from the National Weather Service in the browser.
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = path.join(web, "..", "data");
const json = async (file, fallback) => {
  try {
    return JSON.parse(await readFile(path.join(data, file), "utf8"));
  } catch {
    return fallback;
  }
};

const result = await build({
  entryPoints: [path.join(web, "standalone/entry.tsx")],
  bundle: true,
  minify: true,
  write: false,
  outdir: "out",
  format: "iife",
  target: "es2020",
  jsx: "automatic",
  loader: { ".module.css": "local-css" },
  alias: { "next/navigation": path.join(web, "standalone/navigation-stub.ts"), "@": path.join(web, "src") },
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "none",
});
const js = result.outputFiles.find((f) => f.path.endsWith(".js")).text;
const css = result.outputFiles.find((f) => f.path.endsWith(".css")).text;

const props = {
  catalog: await json("venues.json", { parks: [], golf: [], resorts: {}, addons: { jacksonville: [] } }),
  weather: await json("weather/latest.json", { generated: "never", source: "none", venues: {} }),
  // Wait times go stale within minutes, so the one-file build leaves them out.
  waits: { generated: "never", source: "none", parks: {} },
  reviews: await json("golf_reviews.json", { _retrieved: "never", courses: {} }),
  extras: await json("golf_extra.json", { courses: {} }),
  jaguars: await json("jaguars.json", null),
  previews: await json("golf_previews.json", { courses: {} }),
};
// Escape "<" so data can never close the script tag.
const inline = JSON.stringify(props).replace(/</g, "\\u003c");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Florida Trip Planner</title>
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>window.__DATA__=${inline};</script>
<script>${js.replace(/<\/script/gi, "<\\/script")}</script>
</body>
</html>
`;
await mkdir(path.join(web, "dist"), { recursive: true });
const out = path.join(web, "dist", "florida-trip-planner.html");
await writeFile(out, html);
console.log(`${out} (${Math.round(html.length / 1024)} KB)`);
