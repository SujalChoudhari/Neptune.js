import { readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const docs = fileURLToPath(new URL(".", import.meta.url));
const game = "emberfall/adventure.html";
const manual = "tutorial-00-Getting%20Started.html";

// The production project publishes the checked-in docs directory directly.
// Refuse to deploy a docs snapshot without the self-contained demo.
for (const file of [
  game, "emberfall/adventure.js", "emberfall/adventure.css",
  "emberfall/scenes/expedition.scene", "emberfall/assets/keeper.png",
]) {
  if (!(await readFile(resolve(docs, file))).length) throw new Error(`Empty public demo asset: ${file}`);
}

// A fresh JSDoc build already has these links. Update older checked-in API pages
// in the static output without rebuilding or deleting the developer reference.
const links = [
  ['<a href="tutorial-08-Showcase Demo.html">Interactive Systems Showcase</a>', ""],
  ['href="demo.html" target="_self">🎮 Live Demo</a>', `href="${game}" target="_self">Play Emberfall</a>`],
  ['href="tutorial-08-Showcase Demo.html" target="_self">Showcase Tutorial</a>', `href="${manual}" target="_self">Read the Docs</a>`],
];
for (const file of await readdir(docs)) {
  if (!file.endsWith(".html")) continue;
  const location = resolve(docs, file);
  const before = await readFile(location, "utf8");
  const after = links.reduce((html, [oldLink, newLink]) => html.replaceAll(oldLink, newLink), before);
  if (before !== after) await writeFile(location, after);
}
