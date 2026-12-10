import { cpSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export function preserveAuthoredDocs(sourceDirectory, generatedDirectory) {
  // Keep developer guides; public game assets and aliases are generated fresh.
  for (const entry of readdirSync(sourceDirectory, { withFileTypes: true })) {
    if (entry.isFile() && (entry.name.endsWith(".md") || ["vercel.json", "prepare-static-site.mjs"].includes(entry.name))) {
      cpSync(join(sourceDirectory, entry.name), join(generatedDirectory, entry.name));
    }
  }
  const tutorials = join(sourceDirectory, "tutorials");
  if (existsSync(tutorials)) {
    cpSync(tutorials, join(generatedDirectory, "tutorials"), { recursive: true });
  }
}
