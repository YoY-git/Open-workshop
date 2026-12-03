import adapterNode from '@sveltejs/adapter-node';
import adapterStatic from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { renderLabAsset } from './tooling/render-lab-asset.ts';
import { catalogAssets } from './tooling/catalog-assets.mjs';

// Atelier : ATELIER_PAGES=<chemin de base> (ex. "/atelier-appart", ou "" a la racine d'un domaine) construit un site
// statique pour GitHub Pages : l'editeur tourne entierement dans le navigateur (projets en IndexedDB) ; les routes
// serveur (pont agent, partages, handoffs) ne sont pas construites. Sans la variable : adapter-node, comme upstream.
// (SvelteKit 3 : la configuration passe par le plugin sveltekit(), svelte.config.js n'est plus lu.)
const pages = process.env.ATELIER_PAGES;

export default defineConfig({
	plugins: [
    {
      name: 'require-production-build',
      // SvelteKit 3's `svelte-kit sync` resolves the config as a build without building: check at the real build.
      buildStart() {
        if (this.environment.config.command === 'build' && !this.environment.config.isProduction) {
          throw new Error('Production builds require NODE_ENV=production. Use NPM_CONFIG_INCLUDE=dev to install build tools.');
        }
      },
    },
    renderLabAsset(), catalogAssets(), tailwindcss(),
    sveltekit({
      adapter: pages === undefined ? adapterNode() : adapterStatic({ fallback: '404.html', strict: false }),
      paths: { base: pages ?? '' },
      alias: { '$lib': 'src/lib' },
    }),
  ]
});
