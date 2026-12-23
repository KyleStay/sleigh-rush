// Use one version for the whole page so cached files from different releases
// can't be combined when controls or script dependencies change.
const fs = require("node:fs");
const hash = require("node:crypto").createHash("sha256");
const html = fs.readFileSync("index.html", "utf8");
const pattern = /(?:src|href)="([\w-]+\.(?:js|css))(?:\?v=[\w-]+)?"/g;
const template = html.replace(
  pattern,
  (tag, file) => tag.split(file)[0] + file + '"',
);
hash.update(template);
for (const [, path] of template.matchAll(pattern))
  hash.update(fs.readFileSync(path));
const version = hash.digest("hex").slice(0, 12);
const updated = template.replace(
  pattern,
  (tag) => tag.slice(0, -1) + "?v=" + version + '"',
);
if (process.argv.includes("--check")) {
  if (updated !== html)
    throw Error("Refresh the page assets with node version-assets.cjs");
} else fs.writeFileSync("index.html", updated);
console.log(version);
