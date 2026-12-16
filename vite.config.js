import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages publica este repositorio bajo /TKAssemblyStudio/.
  // Vite aplicará esta base a los recursos del HTML y del bundle.
  base: '/TKAssemblyStudio/',
  server: { host: '0.0.0.0' },
  preview: { host: '0.0.0.0' },
  build: { target: 'es2022' }
});
