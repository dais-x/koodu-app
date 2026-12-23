export function backendConfiguration(environment = {}) {
  const demo = environment.VITE_DATA_MODE === 'demo';
  const url = (environment.VITE_SUPABASE_URL ?? '').trim();
  const key = (environment.VITE_SUPABASE_PUBLISHABLE_KEY ?? environment.VITE_SUPABASE_ANON_KEY ?? '').trim();
  if (demo) return { demo: true, configured: false, url: '', key: '' };
  if (!url || !key) return { demo: false, configured: false, url: '', key: '' };
  try {
    const parsed = new URL(url);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/' || (!local && parsed.protocol !== 'https:') || !['http:', 'https:'].includes(parsed.protocol)) throw new Error();
    if (url.includes('your-project') || key.includes('replace_with')) throw new Error();
    let publicKey = key.startsWith('sb_publishable_') && key.length > 24;
    if (key.startsWith('eyJ')) {
      const payload = (key.split('.')[1] ?? '').replaceAll('-', '+').replaceAll('_', '/');
      const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
      const claims = JSON.parse(atob(padded));
      publicKey = claims.role === 'anon';
    }
    if (!publicKey) throw new Error();
    return { demo: false, configured: true, url: parsed.origin, key };
  } catch { return { demo: false, configured: false, url: '', key: '' }; }
}

