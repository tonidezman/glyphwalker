import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs everywhere, so one build works at any path: the site root (make, Docker) and
  // https://tonidezman.github.io/glyphwalker/ (GitHub Pages) alike. Lazy chunks and fonts resolve
  // against the file that asks for them.
  base: './',
  preview: {
    // The same origin as `make` and Docker, so a game saved in one is there in the others (saves live in
    // the browser's localStorage, which is kept per origin). Fail loudly rather than drift to another port.
    port: 8080,
    strictPort: true,
  },
});
