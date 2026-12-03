import adapterNode from '@sveltejs/adapter-node';
import adapterStatic from '@sveltejs/adapter-static';

// Atelier : ATELIER_PAGES=<chemin de base> (ex. "/atelier-appart", ou "" a la racine d'un domaine) construit un site
// statique pour GitHub Pages : l'editeur tourne entierement dans le navigateur (projets en IndexedDB) ; les routes
// serveur (pont agent, partages, handoffs) ne sont pas construites. Sans la variable : adapter-node, comme upstream.
const pages = process.env.ATELIER_PAGES;

/** @type {import('@sveltejs/kit').Config} */
const config = {
	kit: {
		adapter: pages === undefined ? adapterNode() : adapterStatic({ fallback: '404.html', strict: false }),
		paths: { base: pages ?? '' }
	}
};

export default config;
