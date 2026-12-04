import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const engineRoot = fileURLToPath(new URL('../', import.meta.url));
const launchPage = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Neptune Game</title>
<style>
  body { background:#16202b; color:#f3f6fa; font:1rem system-ui,sans-serif; }
  #launch-status { position:absolute; top:62%; width:100%; margin:0; text-align:center; }
</style>
<body>
  <div id="neptune-gamepage">
    <button id="neptune-play" type="button">Play Game</button>
    <p id="launch-status" role="status"></p>
  </div>
  <script type="module" src="./game.js"></script>
</body>
</html>
`;

/** Build the project-independent files shipped by both export entry points. */
export async function buildProjectLauncher() {
    const result = await build({
        absWorkingDir: engineRoot,
        entryPoints: ['scripts/project-browser-entry.js'],
        outfile: 'game.js',
        bundle: true,
        keepNames: true,
        format: 'esm',
        platform: 'browser',
        target: 'es2022',
        write: false
    });
    return {
        'index.html': launchPage,
        'game.js': result.outputFiles[0].contents,
        'LICENSE': await readFile(new URL('../LICENSE', import.meta.url))
    };
}
