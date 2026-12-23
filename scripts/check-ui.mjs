import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { compile, compileModule } from 'svelte/compiler';

async function files(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory() ? files(join(directory, entry.name)) : join(directory, entry.name)))).flat();
}

let count = 0;
let modules = 0;
let issues = 0;
const reported = new Set();
function reportWarnings(filename, warnings) {
  for (const warning of warnings ?? []) {
    const key = `${filename}:${warning.start?.line ?? 1}:${warning.code}:${warning.message}`;
    if (reported.has(key)) continue;
    reported.add(key);
    console.error(`${filename}:${warning.start?.line ?? 1} [${warning.code}] ${warning.message}`);
    issues++;
  }
}
for (const filename of await files('src')) {
  if (filename.endsWith('.svelte.js')) {
    modules++;
    try {
      const source = await readFile(filename, 'utf8');
      for (const generate of ['client', 'server']) {
        const result = compileModule(source, { filename, generate });
        reportWarnings(filename, result.warnings);
      }
    } catch (error) { console.error(`${filename}: ${error.message}`); issues++; }
    continue;
  }
  if (!filename.endsWith('.svelte')) continue;
  count++;
  try {
    const source = await readFile(filename, 'utf8');
    for (const generate of ['client', 'server']) {
      const result = compile(source, { filename, generate });
      reportWarnings(filename, result.warnings);
    }
  } catch (error) {
    console.error(`${filename}: ${error.message}`);
    issues++;
  }
}
console.log(`${count} Svelte components and ${modules} Svelte modules compiled for client and server; ${issues} errors or warnings.`);
process.exitCode = issues ? 1 : 0;
