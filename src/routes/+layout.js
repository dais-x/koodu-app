// Native WebView requests must use the SPA entry; the website remains prerendered.
export const ssr = import.meta.env.VITE_CAPACITOR_BUILD !== 'true';
export const prerender = import.meta.env.VITE_CAPACITOR_BUILD !== 'true';
