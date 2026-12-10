import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { preserveAuthoredDocs } from "./preserve-authored-docs.js";

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const docsDirectory = join(projectRoot, "docs");
const productContractPath = join(docsDirectory, "PRODUCT-CONTRACT.md");
const jsdocBinary = join(projectRoot, "node_modules", "jsdoc", "jsdoc.js");
const productContract = existsSync(productContractPath) ? readFileSync(productContractPath) : null;
const temporaryDirectory = mkdtempSync(join(projectRoot, ".docs-generation-"));

let replacedDocumentation = false;
try {
  // Generate outside docs/ so a failed run cannot leave the committed site partial.
  const result = spawnSync(
    process.execPath,
    [jsdocBinary, "--configure", "jsdoc.json", "--destination", temporaryDirectory, "--pedantic"],
    { cwd: projectRoot, stdio: "inherit" },
  );

  if (result.error) {
    throw new Error(`Unable to generate documentation: ${result.error.message}`);
  }

  if (result.status !== 0) {
    throw new Error(`Documentation generation failed with exit code ${result.status ?? 1}`);
  }

  // PRODUCT-CONTRACT.md is hand-authored and must survive generated API refreshes.
  if (productContract !== null) {
    writeFileSync(join(temporaryDirectory, "PRODUCT-CONTRACT.md"), productContract);
  }

  // These developer guides are hand-authored and are not JSDoc tutorials.
  preserveAuthoredDocs(docsDirectory, temporaryDirectory);

  // Publish the same standalone game that creators can export themselves.
  // A failed export must not replace the previous documentation tree.
  const exportResult = spawnSync(
    process.execPath,
    [join(projectRoot, "scripts", "export-emberfall.mjs"), join(temporaryDirectory, "emberfall")],
    { cwd: projectRoot, stdio: "inherit" },
  );
  if (exportResult.error || exportResult.status !== 0) {
    throw new Error("Unable to export Emberfall for the documentation site", { cause: exportResult.error });
  }
  const redirect = (destination) => `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Play Emberfall Expedition</title>
<meta http-equiv="refresh" content="0; url=${destination}">
<p><a href="${destination}">Play Emberfall Expedition</a></p></html>
`;
  for (const alias of ["demo.html", "tutorial-08-Showcase Demo.html"]) {
    writeFileSync(join(temporaryDirectory, alias), redirect("./emberfall/adventure.html"));
  }
  const oldShowcase = join(temporaryDirectory, "showcase");
  mkdirSync(oldShowcase);
  writeFileSync(join(oldShowcase, "index.html"), redirect("../emberfall/adventure.html"));

  // Replace the old tree only after JSDoc has produced a complete result.
  rmSync(docsDirectory, { recursive: true, force: true });
  renameSync(temporaryDirectory, docsDirectory);
  replacedDocumentation = true;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (!replacedDocumentation) {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}
