import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';

const cli = fileURLToPath(new URL('../scripts/build-project-module.mjs', import.meta.url));

test('CORE-04: TypeScript and its local imports build into one usable browser module', async t => {
    const folder = await mkdtemp(path.join(os.tmpdir(), 'neptune-project-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    const source = path.join(folder, 'player.ts');
    const output = path.join(folder, 'player.js');
    const invoke = () => execFileSync(process.execPath, [cli, folder, 'player.ts', 'player.js'], { stdio: 'pipe' });
    await writeFile(path.join(folder, 'rules.ts'), 'export const points: number = 41;');
    await writeFile(source, "import { points } from './rules'; export const create = () => points + 1;");
    invoke();
    const compiled = await readFile(output);
    const { create } = await import(`data:text/javascript;base64,${compiled.toString('base64')}`);
    assert.equal(create(), 42);

    await writeFile(source, 'export const create = (): number => ;');
    assert.throws(invoke, error => error.status === 1 && /player\.ts/.test(error.stderr.toString()));
    assert.deepEqual(await readFile(output), compiled, 'a failed build preserves the last working module');
});

test('CORE-04: a bundle without a create export does not replace the last working module', async t => {
    const folder = await mkdtemp(path.join(os.tmpdir(), 'neptune-project-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    const source = path.join(folder, 'player.ts');
    const output = path.join(folder, 'player.js');
    const invoke = () => execFileSync(process.execPath, [cli, folder, 'player.ts', 'player.js'], { stdio: 'pipe' });

    await writeFile(source, 'export const create = (): number => 42;');
    invoke();
    const previous = await readFile(output);
    await writeFile(source, 'export const renamedCreate = (): number => 42;');

    assert.throws(invoke, error => error.status === 1 && /export create\(context\)/.test(error.stderr.toString()));
    assert.deepEqual(await readFile(output), previous);
});
