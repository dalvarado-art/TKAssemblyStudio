import * as THREE from 'three';

const ACTIVE_MODEL_STORAGE_KEY = 'tk_assembly_active_model_id';

export const state = {
      theme: localStorage.getItem('tk_assembly_studio_theme') || 'dark',
      authUser: null,
      cloudAuthResolved: false,
      cloudSyncStatus: 'signed_out',
      partsCatalog: [],
      savedModels: [],
      localSavedModels: [],
      activeModelId: null,
      activeModelName: 'Nuevo ensamblaje',
      modelSearchQuery: '',
      modelFilter: 'all',
      modelSort: 'recent',
      modelView: 'grid',
      selectedSavedModelIds: new Set(),
      renamingModelId: null,
      autosaveTimer: null,
      geometryCache: new Map(),
      sceneInstances: [],
      mates: [],
      layers: [
        { id: 'layer_default', name: 'Capa Base', visible: true, locked: false }
      ],
      activeLayerId: 'layer_default',
      sceneNotes: [],
      historyStack: [],
      historyIndex: -1,
      isRestoringHistory: false,
      selectedInstance: null,
      inspectorOpen: false,
      multiSelectedInstances: [],
      gizmoProxy: new THREE.Object3D(),
      gizmoProxyLastPos: new THREE.Vector3(),
      gizmoProxyLastQuat: new THREE.Quaternion(),
      currentView: 'ISO',
      isOrthographic: true,
      anchoredFlexibleRodsDirty: true,
      altModifierPressed: false,
      gizmoIndependent: false,
      gizmoIndependentReleased: false,
      transformMode: 'drag', // 'drag' | 'orbit' | 'translate' | 'rotate'
      portSnapEnabled: true,
      moveStep: 0,
      rotStepDeg: 45,
      filterCategory: 'ALL',
      searchQuery: '',
      clipboardItems: [],
      isIsolatedMode: false,
      isolatedBackupVisibility: new Map(),
      hiddenInstanceUids: new Set(),
      manualStepIndex: null,
      manualSteps: [],
      spaceKeyPressed: false,
      cameraFocusAnim: null,
      portEditor: {
        active: false,
        partId: null,
        selectedType: 'slot',
        markersGroup: new THREE.Group()
      },
      pendingLaserPart: null,
      pendingUpload: {
        fileName: '',
        buffer: null,
        selectedColor: '#ED1C24'
      }
    };

export function persistActiveModelId(modelId) {
  if (typeof modelId !== 'string' || !modelId.trim()) return;
  state.activeModelId = modelId;
  try {
    sessionStorage.setItem(ACTIVE_MODEL_STORAGE_KEY, modelId);
  } catch (error) {
    console.warn('No se pudo guardar el modelo activo en esta sesiÃ³n:', error);
  }
  try {
    history.replaceState(history.state, '', `#model=${encodeURIComponent(modelId)}`);
  } catch (error) {
    console.warn('No se pudo actualizar el enlace del modelo activo:', error);
  }
}

export function clearActiveModelSession({ resetState = false } = {}) {
  if (resetState) state.activeModelId = null;
  try {
    sessionStorage.removeItem(ACTIVE_MODEL_STORAGE_KEY);
  } catch (error) {
    console.warn('No se pudo limpiar el modelo activo de esta sesiÃ³n:', error);
  }
  try {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch (error) {
    console.warn('No se pudo limpiar el enlace del modelo activo:', error);
  }
}

export function getRequestedActiveModelId() {
  try {
    const hashModelId = new URLSearchParams(window.location.hash.slice(1)).get('model');
    if (hashModelId) return hashModelId;
  } catch {
    // Fall back to the session value when the hash cannot be read.
  }
  try {
    return sessionStorage.getItem(ACTIVE_MODEL_STORAGE_KEY);
  } catch {
    return null;
  }
}
