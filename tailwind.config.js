module.exports = {
  content: ['./index.html', './js/**/*.js'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Poppins', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      },
      colors: {
        cad: {
          bg: 'var(--cad-bg)', panel: 'var(--cad-panel)', surface: 'var(--cad-surface)',
          border: 'var(--cad-border)', accent: '#567DF6', accentHover: '#436ae6',
          emerald: '#13D18D', yellow: '#FFE870', coral: '#ED6762', darkNeutral: '#2F3644',
          text: 'var(--cad-text)', muted: 'var(--cad-muted)'
        }
      }
    }
  }
};
