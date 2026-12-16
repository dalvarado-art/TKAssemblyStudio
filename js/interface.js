export function createInterfaceController(getContext) {
  const { state, THREE, scene, rebuildSceneGrid, refreshCatalogPreviews, onWindowResize } = getContext();
  function mountLobbyHeaderAccount() {
    const headerRight = document.getElementById('lobbyHeaderRight');
    const accountCard = document.getElementById('lobbyAuthBar');
    if (headerRight && accountCard && accountCard.parentElement !== headerRight) headerRight.appendChild(accountCard);

    const footerUtilities = document.getElementById('lobbyFooterUtilities');
    if (footerUtilities) {
      ['btnLobbyTutorial', 'btnLobbyInstallApp', 'btnLobbySyncNow'].forEach(id => {
        const control = document.getElementById(id);
        if (control && control.parentElement !== footerUtilities) footerUtilities.appendChild(control);
      });
    }
  }

  function updateLobbyCatalogCount(count = state.partsCatalog?.length || 0) {
    const countElement = document.getElementById('lobbyPartsCount');
    if (countElement) countElement.textContent = String(Math.max(0, Number(count) || 0));
  }

  mountLobbyHeaderAccount();
function setStatus(msg) {
      const el = document.getElementById('statusMessage');
      if (el) el.textContent = msg;
    }

    function showToast(msg, type = 'info') {
      const container = document.getElementById('toastContainer');
      if (!container) return;
      const colors = {
        success: 'bg-[#13D18D] text-[#2F3644]',
        warning: 'bg-[#FFE870] text-[#2F3644]',
        error: 'bg-[#ED6762] text-white',
        info: 'bg-cad-panel text-cad-text border border-cad-border'
      };
      const el = document.createElement('div');
      el.className = `px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-xl transition-opacity duration-300 ${colors[type] || colors.info}`;
      el.textContent = msg;
      container.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        setTimeout(() => el.remove(), 300);
      }, 2200);
    }

    function applyTheme(themeName) {
      state.theme = themeName;
      localStorage.setItem('knex_studio_theme', themeName);
      const htmlEl = document.documentElement;
      const iconSun = document.getElementById('iconSun');
      const iconMoon = document.getElementById('iconMoon');
      if (themeName === 'dark') {
        htmlEl.classList.add('dark');
        scene.background = new THREE.Color(0x232833);
        iconSun?.classList.remove('hidden');
        iconMoon?.classList.add('hidden');
      } else {
        htmlEl.classList.remove('dark');
        scene.background = new THREE.Color(0xf8fafc);
        iconSun?.classList.add('hidden');
        iconMoon?.classList.remove('hidden');
      }
      rebuildSceneGrid();
      refreshCatalogPreviews();
    }

    function toggleCatalogSidebar() {
      const sidebar = document.getElementById('leftSidebar');
      sidebar?.classList.toggle('hidden');
      setTimeout(onWindowResize, 50);
    }
  return { setStatus, showToast, applyTheme, toggleCatalogSidebar, updateLobbyCatalogCount };
}
