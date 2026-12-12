import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const goodboy = resolve(root, "../goodboy");
const www = resolve(root, "www");

rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
mkdirSync(resolve(www, "js"), { recursive: true });
mkdirSync(resolve(www, "css"), { recursive: true });
mkdirSync(resolve(www, "assets"), { recursive: true });

const index = readFileSync(resolve(goodboy, "app.html"), "utf8");
writeFileSync(resolve(www, "index.html"), index);
cpSync(resolve(goodboy, "cabinet.html"), resolve(www, "cabinet.html"));
for (const file of [
  "config.js", "demo-api.js", "api.js", "store.js", "auth.js", "map.js",
  "offline.js", "native-shell.js", "screens.js", "app.js", "native.js", "site.js"
]) {
  cpSync(resolve(goodboy, "js", file), resolve(www, "js", file));
}
cpSync(resolve(goodboy, "css", "goodboy.css"), resolve(www, "css", "goodboy.css"));
cpSync(resolve(goodboy, "css", "site.css"), resolve(www, "css", "site.css"));
cpSync(resolve(goodboy, "css", "native-shell.css"), resolve(www, "css", "native-shell.css"));
for (const file of ["logo-mark-v3.png", "logo-icon-v3.png", "shelf-sniff.jpg", "shelf-pouches.jpg"]) {
  cpSync(resolve(goodboy, "assets", file), resolve(www, "assets", file));
}
cpSync(resolve(goodboy, "assets", "fonts"), resolve(www, "assets", "fonts"), { recursive: true });
console.log("synced", www);
