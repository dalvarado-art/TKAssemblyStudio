export function createAppInitializer(getContext) {
  return async function initApp() {
    const context = getContext();
    context.applyTheme(context.state.theme);
    context.setupUIEvents();
    context.initMobileAndPwaSupport({ showToast: context.showToast });
    context.setCameraView('ISO');

    try {
      await context.db.init();
      const customParts = await context.db.getAllParts();
      context.state.partsCatalog = [...context.PRELOADED_PARTS, ...context.KID_KNEX_PARTS, ...customParts];
      const storedModels = await context.db.getAllModels();
      context.state.localSavedModels = storedModels.filter(model => !model.ownerUid || model.localOrigin);
      context.state.savedModels = [...context.state.localSavedModels];
    } catch (error) {
      console.warn('IndexedDB no disponible, usando catálogo en memoria:', error);
      context.state.partsCatalog = [...context.PRELOADED_PARTS, ...context.KID_KNEX_PARTS];
      try {
        const fallbackModels = JSON.parse(localStorage.getItem('tk_assembly_shared_models') || '[]');
        context.state.savedModels = Array.isArray(fallbackModels) ? fallbackModels : [];
        context.state.localSavedModels = [...context.state.savedModels];
      } catch {
        context.state.savedModels = [];
        context.state.localSavedModels = [];
      }
    }

    context.renderCatalogUI();
    context.renderSavedModelsLobby();
    const openedSharedModel = await context.handleIncomingSharedLink?.();
    if (!openedSharedModel) await context.restoreActiveModel?.();
    context.renderLayersMenu();
    context.onWindowResize();
    context.animate();
    void context.initCloudSync?.();
  };
}
