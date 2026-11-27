import adapter from '@sveltejs/adapter-static';

const nativeBuild = process.env.VITE_CAPACITOR_BUILD === 'true';

export default {
  kit: {
    adapter: adapter(nativeBuild ? { pages: 'build-native', assets: 'build-native', fallback: 'index.html' } : {})
  }
};
