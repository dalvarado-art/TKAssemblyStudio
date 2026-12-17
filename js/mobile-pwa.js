export function initMobileAndPwaSupport({ showToast } = {}) {
  const installButtons = Array.from(document.querySelectorAll('[data-install-app]'));
  let deferredPrompt = null;
  const userAgent = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(userAgent);
  const isStandalone = navigator.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true;

  if (!isStandalone && installButtons.length) {
    installButtons.forEach(button => {
      button.classList.remove('hidden');
      button.classList.add('flex');
    });

    if (!isIos) {
      window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        deferredPrompt = event;
      });
    }

    installButtons.forEach(installBtn => installBtn.addEventListener('click', async () => {
      if (deferredPrompt) {
        const promptEvent = deferredPrompt;
        deferredPrompt = null;
        await promptEvent.prompt();
        await promptEvent.userChoice;
        return;
      }

      const instructions = isIos
        ? 'En Safari: toca Compartir (□↑) y luego "Agregar a pantalla de inicio".'
        : isAndroid
          ? 'En Chrome: toca el menú (⋮) arriba a la derecha y selecciona "Instalar aplicación" o "Agregar a pantalla principal".'
          : 'Haz clic en el icono de instalar (⊕ / pantalla) en la barra de direcciones o en el menú (⋮) → "Instalar TK K\'nex 3D Studio".';
      showToast?.(instructions, 'info');
    }));

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      installButtons.forEach(button => button.classList.add('hidden'));
      showToast?.('TK K\'nex Studio qued\u00f3 instalada.', 'success');
    });
  }

  const isCompactViewport = () => window.matchMedia?.('(max-width: 639px), (max-device-width: 639px)').matches === true;
  const header = document.getElementById('mainStudioHeader');
  const identityRow = document.getElementById('workspaceIdentityRow');
  const utilitiesRow = document.getElementById('workspaceUtilitiesOriginal');
  const toolsRow = document.getElementById('workspaceToolsOriginal');
  const identityGroup = document.getElementById('workspaceIdentityGroup');
  const primaryControlIds = [
    'autosaveIndicator', 'btnAddNote', 'btnUndo', 'btnRedo', 'btnModeDrag', 'btnModeOrbit',
    'btnModeTranslate', 'btnModeRotate', 'btnDuplicate', 'btnDeleteSelected',
    'btnTogglePortSnap', 'btnPresentationMode', 'btnToggleCameraType'
  ];
  const originalPositions = primaryControlIds.map(id => {
    const node = document.getElementById(id);
    return node ? { node, parent: node.parentNode, next: node.nextSibling } : null;
  }).filter(Boolean);
  const originalUtilitiesPosition = utilitiesRow ? { parent: utilitiesRow.parentNode, next: utilitiesRow.nextSibling } : null;
  const originalToolsPosition = toolsRow ? { parent: toolsRow.parentNode, next: toolsRow.nextSibling } : null;
  let mobileWorkspaceToolbar = false;

  const createWorkspaceCategory = (id, label, className = '') => {
    const menu = document.createElement('details');
    menu.id = id;
    menu.className = `workspace-category-menu ${className}`.trim();
    menu.innerHTML = `<summary><span class="workspace-category-label">${label}</span><svg class="workspace-category-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="workspace-category-panel"></div>`;
    const panel = menu.querySelector('.workspace-category-panel');
    menu.addEventListener('toggle', () => {
      if (!menu.open) return;
      document.querySelectorAll('.workspace-category-menu[open]').forEach(other => {
        if (other !== menu) other.open = false;
      });
      document.getElementById('layersDropdownMenu')?.classList.add('hidden');
      const rect = menu.querySelector('summary').getBoundingClientRect();
      panel.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - panel.offsetWidth - 8))}px`;
      panel.style.top = `${Math.min(rect.bottom + 6, window.innerHeight - panel.offsetHeight - 8)}px`;
    });
    panel.addEventListener('click', event => {
      if (event.target.closest('#btnToggleLayersMenu, #layersDropdownMenu, #matesToolbarMenu')) return;
      // Mantener abierto Transformar al activar Rotar para que X/Y/Z aparezcan de inmediato.
      if (event.target.closest('#btnModeRotate')) return;
      if (event.target.closest('button, label')) requestAnimationFrame(() => { menu.open = false; });
    });
    return { menu, panel };
  };

  const organizeWorkspaceMenus = () => {
    if (!utilitiesRow || !toolsRow) return;
    const originalToolGroup = toolsRow.firstElementChild;
    const snapAndPrecisionGroup = toolsRow.lastElementChild;
    if (!originalToolGroup || !snapAndPrecisionGroup || snapAndPrecisionGroup.parentElement !== toolsRow) return;

    originalToolGroup.classList.add('workspace-tools-categorized-source');
    let toolMenusGroup = document.getElementById('workspaceToolMenusGroup');
    if (!toolMenusGroup) {
      toolMenusGroup = document.createElement('div');
      toolMenusGroup.id = 'workspaceToolMenusGroup';
      toolMenusGroup.className = 'workspace-tool-menus-group';
      toolsRow.insertBefore(toolMenusGroup, snapAndPrecisionGroup);
    }

    const categories = [
      {
        id: 'workspaceFileMenu',
        label: 'Archivo',
        items: [
          { id: 'btnExportCurrentModel' },
          { id: 'inputHeaderOpenJson', transform: node => node?.closest('label') },
          { id: 'btnClearScene' }
        ]
      },
      {
        id: 'workspaceEditMenu',
        label: 'Edición',
        items: [{ id: 'btnUndo' }, { id: 'btnRedo' }, { id: 'btnDuplicate' }, { id: 'btnDeleteSelected' }]
      },
      {
        id: 'workspaceViewMenu',
        label: 'Vista',
        items: [
          { id: 'btnToggleLayersMenu', transform: node => node?.parentElement },
          { id: 'btnShowHiddenPieces' },
          { id: 'btnPresentationMode' }
        ]
      },
      {
        id: 'workspaceTransformMenu',
        label: 'Transformar',
        items: [{ id: 'btnModeDrag' }, { id: 'btnModeOrbit' }, { id: 'btnModeTranslate' }, { id: 'btnModeRotate' }, { id: 'rotationAxisSelector' }, { id: 'btnFlushToPlane' }]
      },
      {
        id: 'workspaceConnectMenu',
        label: 'Conectar',
        items: [{ id: 'btnAlignFaces' }, { id: 'btnJoinMode' }, { id: 'btnGroupConnected' }, { id: 'btnUngroupSelected' }]
      },
      {
        id: 'workspaceMatesMenu',
        label: 'Mates',
        items: [{
          id: 'matesTypeDropdown',
          transform: node => {
            document.getElementById('btnOpenMates')?.classList.add('hidden');
            node?.classList.remove('hidden', 'absolute', 'left-0', 'top-full', 'mt-1', 'min-w-52', 'rounded-xl', 'border', 'border-cad-border', 'bg-cad-panel', 'shadow-2xl', 'p-1.5', 'z-[1300]');
            if (node) {
              node.style.position = 'static';
              node.style.display = 'grid';
              node.style.width = '100%';
              node.style.minWidth = '0';
              node.style.maxWidth = 'none';
              node.style.maxHeight = 'none';
              node.style.padding = '0';
              node.style.border = '0';
              node.style.boxShadow = 'none';
            }
            return node;
          }
        }]
      },
      {
        id: 'workspaceReportsMenu',
        label: 'Informes',
        items: [{ id: 'btnOpenBom' }, { id: 'btnOpenManualBuilder' }]
      },
      {
        id: 'workspaceShareMenu',
        label: 'Exportar',
        items: [{ id: 'btnExportPng' }, { id: 'btnShareCurrentQr' }, { id: 'btnScanModelQr' }]
      }
    ];

    categories.forEach(category => {
      let menu = document.getElementById(category.id);
      if (!menu) {
        const created = createWorkspaceCategory(category.id, category.label);
        menu = created.menu;
        toolMenusGroup.appendChild(menu);
      } else if (menu.parentElement !== toolMenusGroup) {
        toolMenusGroup.appendChild(menu);
      }
      const panel = menu.querySelector('.workspace-category-panel');
      category.items.forEach(item => {
        const raw = document.getElementById(item.id);
        const node = item.transform ? item.transform(raw) : raw;
        if (node && node.parentElement !== panel) panel.appendChild(node);
      });
      menu.hidden = panel.children.length === 0;
    });
  };

  organizeWorkspaceMenus();
  document.addEventListener('click', event => {
    if (event.target.closest('.workspace-category-menu')) return;
    document.querySelectorAll('.workspace-category-menu[open]').forEach(menu => { menu.open = false; });
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') document.querySelectorAll('.workspace-category-menu[open]').forEach(menu => { menu.open = false; });
  });

  const syncMobileWorkspaceToolbar = () => {
    if (!header || !identityRow || !utilitiesRow || !toolsRow || !identityGroup) return;
    const compact = isCompactViewport();
    if (compact === mobileWorkspaceToolbar) return;

    if (compact) {
      const moreMenu = document.createElement('details');
      moreMenu.id = 'workspaceMoreMenu';
      moreMenu.className = 'mobile-workspace-menu';
      moreMenu.innerHTML = '<summary aria-label="Más herramientas">Más <span aria-hidden="true">▾</span></summary><div id="workspaceMorePanel" class="mobile-workspace-more-panel"></div>';
      const panel = moreMenu.querySelector('#workspaceMorePanel');
      const primaryToolbar = document.createElement('div');
      primaryToolbar.id = 'mobileWorkspacePrimaryToolbar';
      primaryToolbar.className = 'mobile-workspace-primary-toolbar';

      identityRow.appendChild(moreMenu);
      identityRow.after(primaryToolbar);
      panel.append(utilitiesRow, toolsRow);
      primaryControlIds.forEach(id => {
        const control = document.getElementById(id);
        if (control) primaryToolbar.appendChild(control);
      });
      document.querySelectorAll('.workspace-category-menu').forEach(menu => {
        const panel = menu.querySelector('.workspace-category-panel');
        if (panel) menu.hidden = panel.children.length === 0;
      });
      mobileWorkspaceToolbar = true;
      return;
    }

    originalPositions.slice().reverse().forEach(({ node, parent, next }) => {
      parent.insertBefore(node, next?.parentNode === parent ? next : null);
    });
    if (originalUtilitiesPosition) {
      originalUtilitiesPosition.parent.insertBefore(utilitiesRow, originalUtilitiesPosition.next?.parentNode === originalUtilitiesPosition.parent ? originalUtilitiesPosition.next : null);
    }
    if (originalToolsPosition) {
      originalToolsPosition.parent.insertBefore(toolsRow, originalToolsPosition.next?.parentNode === originalToolsPosition.parent ? originalToolsPosition.next : null);
    }
    organizeWorkspaceMenus();
    document.getElementById('workspaceMoreMenu')?.remove();
    document.getElementById('mobileWorkspacePrimaryToolbar')?.remove();
    mobileWorkspaceToolbar = false;
  };

  syncMobileWorkspaceToolbar();
  window.addEventListener('resize', syncMobileWorkspaceToolbar, { passive: true });
  window.addEventListener('orientationchange', syncMobileWorkspaceToolbar, { passive: true });

  const collapseSidebarForMobile = () => {
    if (!isCompactViewport()) return;
    const sidebar = document.getElementById('leftSidebar');
    if (!sidebar || sidebar.classList.contains('hidden')) return;
    sidebar.classList.add('hidden');
    window.dispatchEvent(new Event('resize'));
  };
  window.addEventListener('tk:model-opened', collapseSidebarForMobile);
  window.addEventListener('resize', collapseSidebarForMobile, { passive: true });
  window.addEventListener('orientationchange', collapseSidebarForMobile, { passive: true });

  const lobby = document.getElementById('homeLobbyOverlay');
  if (lobby && typeof MutationObserver !== 'undefined') {
    const lobbyObserver = new MutationObserver(() => {
      if (!isCompactViewport()) return;
      requestAnimationFrame(collapseSidebarForMobile);
    });
    lobbyObserver.observe(lobby, { attributes: true, attributeFilter: ['class'] });
    if (!lobby.classList.contains('hidden')) collapseSidebarForMobile();
  }

  if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./service-worker.js?v=91', {
      updateViaCache: 'none'
    }).then(registration => registration.update()).catch(error => {
      console.warn('No se pudo registrar el service worker:', error);
    });
  }
}

export async function shareOrDownloadFile({ blob, fileName, title = '', text = '' } = {}) {
  if (!(blob instanceof Blob) || !fileName) throw new TypeError('Se requiere un archivo y un nombre.');

  const isMobileOrTablet = /Android|iPad|iPhone|iPod/i.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const file = typeof File === 'function'
    ? new File([blob], fileName, { type: blob.type || 'application/octet-stream' })
    : null;
  let canShareFiles = Boolean(isMobileOrTablet && file && typeof navigator.share === 'function');
  if (canShareFiles && typeof navigator.canShare === 'function') {
    try {
      canShareFiles = navigator.canShare({ files: [file] });
    } catch {
      canShareFiles = false;
    }
  }

  if (canShareFiles) {
    try {
      await navigator.share({ files: [file], title, text });
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  return 'downloaded';
}
