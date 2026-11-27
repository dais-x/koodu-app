import { backendConfiguration } from './src/lib/data/backend-config.js';

export default async function ({ mode }) {
  // Dynamic loading also supports SvelteKit's nested build in this Windows sandbox.
  const kitModule = '@sveltejs/kit/vite';
  const { sveltekit } = await import(kitModule);
  const viteModule = 'vite';
  const { loadEnv } = await import(viteModule);
  const variables = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env };
  if ((variables.VITE_SUPABASE_URL || variables.VITE_SUPABASE_PUBLISHABLE_KEY || variables.VITE_SUPABASE_ANON_KEY)
    && !backendConfiguration({ ...variables, VITE_DATA_MODE: 'supabase' }).configured) {
    throw new Error('Supabase configuration must use a valid project URL and publishable/anon key. Secret and service-role keys must never be included in frontend builds.');
  }
  return {
    plugins: [sveltekit()],
    server: {
      watch: {
        ignored: ['**/android/**', '**/build-native/**', '**/build/**', '**/.android-cache/**', '**/.gradle-cache/**', '**/artifacts/**']
      }
    },
    resolve: { preserveSymlinks: true },
    optimizeDeps: { noDiscovery: true, include: [], exclude: ['svelte', 'clsx'] },
    build: { target: 'esnext', minify: false }
  };
}
