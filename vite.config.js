import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import meteo, { config as configMeteo } from './netlify/functions/meteo.mjs'

/** Sert la fonction Netlify avec `npm run dev` et `npm run preview`. */
function fonctionMeteoLocale(env) {
  const brancher = (serveur) => {
    for (const nom of ['OPENWEATHER_API_KEY', 'VITE_OPENWEATHER_API_KEY']) {
      if (env[nom]) process.env[nom] ??= env[nom]
    }
    serveur.middlewares.use(configMeteo.path, async (req, res, next) => {
      try {
        const reponse = await meteo(new Request(new URL(req.originalUrl, 'http://localhost'), { method: req.method }))
        res.writeHead(reponse.status, Object.fromEntries(reponse.headers))
        res.end(await reponse.text())
      } catch (erreur) {
        next(erreur)
      }
    })
  }
  return { name: 'fonction-meteo-locale', configureServer: brancher, configurePreviewServer: brancher }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    vue(),
    fonctionMeteoLocale(loadEnv(mode, process.cwd(), '')),
    // vueDevTools(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}))
