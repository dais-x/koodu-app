import { readFile, readdir } from 'node:fs/promises';

export async function applyMigrations(database) {
  const directory = new URL('../supabase/migrations/', import.meta.url);
  for (const name of (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()) {
    await database.exec(await readFile(new URL(name, directory), 'utf8'));
  }
}
