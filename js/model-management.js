import { persistActiveModelId } from './state.js';

export function createModelManagementController(getContext) {
  const savedModelsGrid = document.getElementById('savedModelsGrid');

  savedModelsGrid?.addEventListener('click', async event => {
    const target = event.target instanceof Element ? event.target : event.target?.parentElement;
    const shareButton = target?.closest('[data-share-model]');
    if (!shareButton) return;
    event.preventDefault();
    event.stopPropagation();

    const context = getContext();
    const modelId = shareButton.dataset.shareModel;
    const findInMemory = () => [
      ...(context.state.savedModels || []),
      ...(context.state.localSavedModels || [])
    ].find(model => String(model.id) === String(modelId));

    let model;
    try {
      model = await context.db?.getModel?.(modelId);
    } catch (error) {
      console.warn('No se pudo leer el modelo desde IndexedDB:', error);
    }
    if (!model) {
      try {
        const localModels = JSON.parse(localStorage.getItem('tk_assembly_shared_models') || '[]');
        model = Array.isArray(localModels)
          ? localModels.find(savedModel => String(savedModel.id) === String(modelId))
          : null;
      } catch (error) {
        console.warn('No se pudo leer el modelo desde el almacenamiento local:', error);
      }
    }
    model ||= findInMemory();
    if (!model) {
      context.showToast('No se encontró este modelo guardado. Actualiza la galería e inténtalo de nuevo.', 'error');
      return;
    }
    try {
      await context.shareModel?.(model);
    } catch (error) {
      console.error('No se pudo abrir el diálogo para compartir el modelo:', error);
      context.showToast(error.message || 'No se pudo compartir este modelo.', 'error');
    }
  });

  function captureWorkspaceThumbnail() {
    const context = getContext();
    const {
      state,
      scene,
      THREE,
      getAuxiliaryRenderer,
      gridHelper,
      subGridHelper,
      shadowPlane,
      transformControls,
      activeCamera,
      renderer
    } = context;
    try {
      if (!state.sceneInstances || state.sceneInstances.length === 0) return null;
      const width = 420;
      const height = 230;
      const thumbRenderer = getAuxiliaryRenderer(width, height);

      const previousBackground = scene.background;
      const previousGridVisibility = gridHelper ? gridHelper.visible : true;
      const previousSubGridVisibility = subGridHelper ? subGridHelper.visible : true;
      const previousShadowVisibility = shadowPlane.visible;
      const previousGizmoVisibility = transformControls.visible;

      try {
        scene.background = new THREE.Color(state.theme === 'dark' ? 0x232833 : 0xf1f5f9);
        if (gridHelper) gridHelper.visible = false;
        if (subGridHelper) subGridHelper.visible = false;
        shadowPlane.visible = false;
        transformControls.visible = false;

        const box = new THREE.Box3();
        state.sceneInstances.forEach(instance => {
          if (instance.mesh && instance.mesh.visible) {
            instance.mesh.updateMatrixWorld(true);
            box.expandByObject(instance.mesh);
          }
        });
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        if (!box.isEmpty()) {
          box.getCenter(center);
          box.getSize(size);
        }

        const thumbCamera = new THREE.PerspectiveCamera(38, width / height, 0.1, 4000);
        const distance = Math.max(size.x, size.y, size.z, 55) * 1.9;
        thumbCamera.position.copy(center).add(new THREE.Vector3(distance * 0.72, distance * 0.62, distance * 0.72));
        thumbCamera.lookAt(center);
        thumbCamera.updateMatrixWorld(true);

        thumbRenderer.render(scene, thumbCamera);
        return thumbRenderer.domElement.toDataURL('image/webp', 0.8);
      } finally {
        scene.background = previousBackground;
        if (gridHelper) gridHelper.visible = previousGridVisibility;
        if (subGridHelper) subGridHelper.visible = previousSubGridVisibility;
        shadowPlane.visible = previousShadowVisibility;
        transformControls.visible = previousGizmoVisibility;
        renderer.render(scene, activeCamera);
      }
    } catch {
      return null;
    }
  }

  function renderSavedModelsLobby() {
    const context = getContext();
    const { state, escapeModelCheckText } = context;
    const grid = document.getElementById('savedModelsGrid');
    const countLabel = document.getElementById('savedModelsCountLabel');
    if (!grid) return;

    const query = state.modelSearchQuery.trim().toLowerCase();
    const sizeOf = model => new Blob([JSON.stringify(model.data || {})]).size;
    const pieceCountOf = model => (model.data?.instances || []).length;
    const list = [...state.savedModels]
      .filter(model => (!query || (model.name || '').toLowerCase().includes(query)) &&
        (state.modelFilter === 'all' || (state.modelFilter === 'empty'
          ? pieceCountOf(model) === 0
          : pieceCountOf(model) > 0)))
      .sort((a, b) => state.modelSort === 'oldest'
        ? (a.updatedAt || 0) - (b.updatedAt || 0)
        : state.modelSort === 'name'
          ? (a.name || '').localeCompare(b.name || '', 'es')
          : state.modelSort === 'pieces'
            ? pieceCountOf(b) - pieceCountOf(a)
            : state.modelSort === 'size'
              ? sizeOf(b) - sizeOf(a)
              : (b.updatedAt || 0) - (a.updatedAt || 0));

    if (countLabel) countLabel.textContent = `${state.savedModels.length} guardados`;

    const bulkButton = document.getElementById('btnDeleteSelectedModels');
    const selectedCount = document.getElementById('selectedModelsCount');
    if (bulkButton) bulkButton.classList.toggle('hidden', state.selectedSavedModelIds.size === 0);
    if (selectedCount) selectedCount.textContent = String(state.selectedSavedModelIds.size);
    grid.className = state.modelView === 'list'
      ? 'grid grid-cols-1 gap-3 pb-8'
      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-8';

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full text-center py-10 rounded-2xl border border-dashed border-slate-300 dark:border-[#454f63] text-xs text-slate-500 dark:text-slate-300/80">
          <div class="text-3xl mb-3">🧩</div>
          <strong class="block text-base text-[#2F3644] dark:text-white">${state.savedModels.length ? 'No encontramos modelos con esos filtros' : 'Tu espacio de diseños está listo'}</strong>
          <span class="block mt-1">${state.savedModels.length ? 'Prueba otra búsqueda o cambia los filtros.' : 'Crea tu primer modelo para empezar a construir.'}</span>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map(model => {
      const safeModelName = escapeModelCheckText(model.name || 'Armado K\'nex');
      const safeModelId = escapeModelCheckText(model.id);
      const instances = model.data?.instances || [];
      const pieceCount = instances.length;
      const fileSize = sizeOf(model);
      const fileSizeLabel = fileSize < 1024
        ? `${fileSize} B`
        : fileSize < 1024 * 1024
          ? `${(fileSize / 1024).toFixed(1)} KB`
          : `${(fileSize / (1024 * 1024)).toFixed(1)} MB`;
      const dateStr = new Date(model.updatedAt || Date.now()).toLocaleDateString('es-CR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
      const uniqueColors = Array.from(new Set(instances.map(instance => instance.colorHex).filter(Boolean))).slice(0, 6);
      const previewHtml = model.thumbnail
        ? `<img src="${escapeModelCheckText(model.thumbnail)}" alt="${safeModelName}" class="${state.modelView === 'list' ? 'w-36 h-28 shrink-0' : 'w-full h-36'} object-cover bg-slate-100 dark:bg-[#232833]" />`
        : `<div class="${state.modelView === 'list' ? 'w-36 h-28 shrink-0' : 'w-full h-36'} bg-slate-100 dark:bg-[#232833] flex flex-col items-center justify-center gap-2 px-4">
            <div class="flex items-center gap-1.5">
              ${(uniqueColors.length > 0 ? uniqueColors : ['#567DF6', '#13D18D', '#FFD200']).map(color =>
                `<span class="w-4 h-4 rounded-full border border-black/15 dark:border-white/25 shadow-sm" style="background:${color}"></span>`
              ).join('')}
            </div>
            <span class="text-[10px] font-mono text-slate-400">Vista previa 3D lista al abrir</span>
          </div>`;

      return `
        <div class="${state.modelView === 'list' ? 'sm:flex-row sm:items-center' : ''} rounded-2xl bg-[#FFFFFF] dark:bg-[#2F3644] border ${state.selectedSavedModelIds.has(model.id) ? 'border-[#567DF6] ring-2 ring-[#567DF6]/30' : 'border-slate-200 dark:border-[#454f63]'} hover:border-[#567DF6] overflow-hidden flex flex-col justify-between shadow-sm transition group">
          <div data-open-model="${safeModelId}" class="relative border-b border-slate-100 dark:border-[#394152] cursor-pointer overflow-hidden">
            ${previewHtml}
            <span class="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#2F3644]/85 text-[#FFFFFF] font-mono text-[10px] font-semibold backdrop-blur-sm">${pieceCount} pzs</span>
            <label class="absolute top-2.5 left-2.5 rounded-md bg-white/90 dark:bg-[#232833]/90 p-1.5 cursor-pointer" title="Seleccionar modelo"><input type="checkbox" data-select-model="${safeModelId}" ${state.selectedSavedModelIds.has(model.id) ? 'checked' : ''} aria-label="Seleccionar ${safeModelName}" /></label>
          </div>
          <div class="p-4 flex flex-col gap-3">
            <div>
              <h3 class="font-bold text-sm text-[#2F3644] dark:text-[#FFFFFF] truncate">${safeModelName}</h3>
              <p class="text-[11px] text-slate-500 dark:text-slate-300/80 mt-0.5">Actualizado: ${dateStr} · ${pieceCount} piezas · ${fileSizeLabel}</p>
            </div>
            <div class="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-[#394152]">
              <button data-open-model="${safeModelId}" class="flex-1 py-1.5 rounded-lg bg-[#567DF6] hover:bg-[#466ee8] text-white font-semibold text-xs transition cursor-pointer">Abrir</button>
              <button data-share-model="${safeModelId}" class="px-2.5 py-1.5 rounded-lg bg-[#567DF6]/15 text-[#567DF6] text-xs font-semibold transition cursor-pointer" title="Compartir QR" aria-label="Compartir ${safeModelName} mediante QR">QR</button>
              <button data-rename-model="${safeModelId}" class="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#394152] hover:bg-slate-200 dark:hover:bg-[#454f63] text-xs transition cursor-pointer" title="Renombrar">✏️</button>
              <button data-delete-model="${safeModelId}" class="px-2.5 py-1.5 rounded-lg bg-[#ED6762]/15 hover:bg-[#ED6762] text-[#ED6762] hover:text-white text-xs transition cursor-pointer" title="Eliminar">🗑️</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  async function persistActiveModelNow() {
    const context = getContext();
    const { state, db } = context;
    const dot = document.getElementById('autosaveDot');
    const txt = document.getElementById('autosaveText');
    if (!state.activeModelId) persistActiveModelId(`model_${Date.now()}`);
    const modelRecord = {
      id: state.activeModelId,
      name: state.activeModelName,
      updatedAt: Date.now(),
      thumbnail: captureWorkspaceThumbnail(),
      data: context.serializeSceneData(),
      localOrigin: true,
      ...(state.authUser?.uid ? { ownerUid: state.authUser.uid } : {})
    };
    try {
      if (db.db) await db.saveModel(modelRecord);
      if (!state.localSavedModels) state.localSavedModels = [];
      const localIndex = state.localSavedModels.findIndex(model => model.id === modelRecord.id);
      if (localIndex >= 0) state.localSavedModels[localIndex] = modelRecord;
      else state.localSavedModels.push(modelRecord);
      if (!state.authUser) {
        const index = state.savedModels.findIndex(model => model.id === modelRecord.id);
        if (index >= 0) state.savedModels[index] = modelRecord;
        else state.savedModels.push(modelRecord);
      }
      context.scheduleCloudSave?.(modelRecord);
      if (dot) dot.className = 'text-[#13D18D] text-xs leading-none';
      if (txt) txt.textContent = 'Guardado';
    } catch (error) {
      console.warn('Error en autoguardado:', error);
    }
  }

  function scheduleAutoSave() {
    const context = getContext();
    const { state } = context;
    const dot = document.getElementById('autosaveDot');
    const txt = document.getElementById('autosaveText');
    if (dot) dot.className = 'text-[#FFE870] text-xs leading-none';
    if (txt) txt.textContent = 'Guardando...';
    clearTimeout(state.autosaveTimer);
    state.autosaveTimer = setTimeout(() => void persistActiveModelNow(), 450);
  }

  async function flushAutoSave() {
    const state = getContext().state;
    clearTimeout(state.autosaveTimer);
    await persistActiveModelNow();
  }

  async function startNewModelInWorkspace() {
    const context = getContext();
    const { state, showToast, translateText } = context;
    const lobby = document.getElementById('homeLobbyOverlay');
    try {
      persistActiveModelId(`model_${Date.now()}`);
      state.activeModelName = translateText(`Ensamblaje #${state.savedModels.length + 1}`);
      const titleInput = document.getElementById('activeModelTitleInput');
      if (titleInput) titleInput.value = state.activeModelName;
      await context.loadSceneData({
        instances: [],
        layers: [{ id: 'layer_default', name: 'Capa Base', visible: true, locked: false }],
        notes: []
      }, true);
      state.historyStack = [];
      state.historyIndex = -1;
      context.pushHistorySnapshot();
      context.setCameraView('ISO');
      scheduleAutoSave();
      context.onWindowResize();
      lobby?.classList.add('hidden');
      window.dispatchEvent(new Event('tk:model-opened'));
    } catch (error) {
      console.error('No se pudo crear el modelo:', error);
      showToast('No se pudo crear el modelo. Inténtalo de nuevo.', 'error');
    }
  }

  return {
    captureWorkspaceThumbnail,
    renderSavedModelsLobby,
    scheduleAutoSave,
    flushAutoSave,
    startNewModelInWorkspace
  };
}
