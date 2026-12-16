// TK Design System: cargar desde el código fuente para que Vite procese
// y publique todos los recursos dentro de la subruta de GitHub Pages.
import '../vendor/tk-design-system/1.3.0/tokens/tk-tokens.css';
import '../vendor/tk-design-system/1.3.0/assets/tk-core.css';
import '../vendor/tk-design-system/1.3.0/assets/tk-app-shell.css';
import '../vendor/tk-design-system/1.3.0/assets/tk-app-header.css';
import '../vendor/tk-design-system/1.3.0/assets/tk-app-footer.css';

import '../vendor/tk-design-system/1.3.0/assets/tk-app-header.js';
import '../vendor/tk-design-system/1.3.0/assets/tk-app-footer.js';
import '../vendor/tk-design-system/1.3.0/assets/tk-core.js';
import '../vendor/tk-design-system/1.3.0/assets/tk-app-shell.js';

import './styles/main.css';
import { App } from './app/App.js';

// Mantener el logotipo del encabezado sincronizado con el tema activo.
function syncHeaderLogo() {
  const logo = document.querySelector('[data-tk-logo]');
  if (!logo) return;
  const theme = document.documentElement.getAttribute('data-tk-theme') === 'dark' ? 'dark' : 'light';
  const source = logo.getAttribute(theme === 'dark' ? 'data-logo-dark' : 'data-logo-light');
  if (source && logo.getAttribute('src') !== source) logo.setAttribute('src', source);
}

document.addEventListener('tk:themechange', syncHeaderLogo);
document.addEventListener('DOMContentLoaded', syncHeaderLogo, { once: true });
syncHeaderLogo();

const app = new App();
app.mount(document.querySelector('#workspace'));
