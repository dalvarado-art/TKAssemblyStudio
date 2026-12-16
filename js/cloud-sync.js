import { FIREBASE_SDK_VERSION, firebaseConfig } from './firebase-config.js';

const MAX_CLOUD_THUMBNAIL_CHARS = 280000;
const MAX_CLOUD_MODEL_BYTES = 900000;

export function createCloudSyncController(getContext) {
  let firebaseModules = null;
  let firebaseApp = null;
  let auth = null;
  let firestore = null;
  let initPromise = null;
  let unsubscribeModels = null;
  let initialCloudSyncDone = false;
  let cloudSaveTimer = null;
  let pendingModelToSync = null;
  const localWriteTimestamps = new Map();

  function escapeText(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));
  }

  function updateCloudStatusUI(status, detail = '') {
    const { state } = getContext();
    state.cloudSyncStatus = status;

    const lobbyDot = document.getElementById('lobbyCloudSyncDot');
    const lobbyText = document.getElementById('lobbyCloudSyncText');
    const workspaceBadge = document.getElementById('cloudSyncIndicator');
    const workspaceText = document.getElementById('cloudSyncText');

    const statusConfig = {
      signed_out: { dot: 'bg-slate-400', label: 'Solo en este navegador', wsLabel: 'Local' },
      syncing: { dot: 'bg-[#FFE870] animate-pulse', label: 'Sincronizando con la nube...', wsLabel: 'Sincronizando...' },
      synced: { dot: 'bg-[#13D18D]', label: 'Sincronizado en la nube', wsLabel: 'Nube activa' },
      offline: { dot: 'bg-amber-400', label: 'Sin conexión (guardado local)', wsLabel: 'Sin conexión' },
      error: { dot: 'bg-[#ED6762]', label: detail || 'Error al sincronizar', wsLabel: 'Error nube' }
    };
    const cfg = statusConfig[status] || statusConfig.signed_out;

    if (lobbyDot) lobbyDot.className = `w-2 h-2 rounded-full shrink-0 ${cfg.dot}`;
    if (lobbyText) lobbyText.textContent = cfg.label;
    if (workspaceBadge) {
      workspaceBadge.classList.toggle('hidden', !state.authUser);
      workspaceBadge.classList.toggle('inline-flex', Boolean(state.authUser));
    }
    if (workspaceText) workspaceText.textContent = cfg.wsLabel;
  }

  function updateAuthUI() {
    const { state } = getContext();
    const user = state.authUser;

    const lobbySignedOut = document.getElementById('lobbyAuthSignedOut');
    const lobbySignedIn = document.getElementById('lobbyAuthSignedIn');
    const lobbyAvatar = document.getElementById('lobbyUserAvatar');
    const lobbyInitial = document.getElementById('lobbyUserInitial');
    const lobbyName = document.getElementById('lobbyUserName');
    const lobbyEmail = document.getElementById('lobbyUserEmail');

    const headerLoginBtn = document.getElementById('btnHeaderGoogleLogin');
    const headerProfileWrap = document.getElementById('headerUserProfile');
    const headerAvatar = document.getElementById('headerUserAvatar');
    const headerInitial = document.getElementById('headerUserInitial');
    const headerName = document.getElementById('headerUserName');

    const lobbyModelsHeading = document.getElementById('lobbyModelsHeading');
    const lobbyModelsSubheading = document.getElementById('lobbyModelsSubheading');

    if (user) {
      const displayName = user.displayName || user.email || 'Usuario Google';
      const initial = displayName.trim().charAt(0).toUpperCase() || 'U';

      lobbySignedOut?.classList.add('hidden');
      lobbySignedIn?.classList.remove('hidden');
      lobbySignedIn?.classList.add('flex');
      if (lobbyName) lobbyName.textContent = displayName;
      if (lobbyEmail) lobbyEmail.textContent = user.email || '';

      if (user.photoURL && lobbyAvatar) {
        lobbyAvatar.src = user.photoURL;
        lobbyAvatar.classList.remove('hidden');
        lobbyInitial?.classList.add('hidden');
      } else {
        if (lobbyAvatar) {
          lobbyAvatar.src = 'img/IsotipoTK-app-192.png';
          lobbyAvatar.classList.remove('hidden');
        }
        lobbyInitial?.classList.add('hidden');
      }

      headerLoginBtn?.classList.add('hidden');
      headerProfileWrap?.classList.remove('hidden');
      headerProfileWrap?.classList.add('flex');
      if (headerName) headerName.textContent = displayName.split(' ')[0];
      if (user.photoURL && headerAvatar) {
        headerAvatar.src = user.photoURL;
        headerAvatar.classList.remove('hidden');
        headerInitial?.classList.add('hidden');
      } else {
        headerAvatar?.classList.add('hidden');
        headerInitial?.classList.remove('hidden');
        if (headerInitial) headerInitial.textContent = initial;
      }

      if (lobbyModelsHeading) lobbyModelsHeading.textContent = 'Tus Modelos en la Nube';
      if (lobbyModelsSubheading) lobbyModelsSubheading.textContent = 'Aquí aparecen solo los armados sincronizados con tu cuenta de Google.';
    } else {
      lobbySignedOut?.classList.remove('hidden');
      lobbySignedIn?.classList.add('hidden');
      lobbySignedIn?.classList.remove('flex');

      headerLoginBtn?.classList.remove('hidden');
      headerProfileWrap?.classList.add('hidden');
      headerProfileWrap?.classList.remove('flex');

      if (lobbyModelsHeading) lobbyModelsHeading.textContent = 'Modelos Previos en este Navegador';
      if (lobbyModelsSubheading) lobbyModelsSubheading.textContent = 'Tus avances se guardan automáticamente mientras trabajas.';
    }
  }

  function prepareCloudModelPayload(modelRecord) {
    const rawName = String(modelRecord?.name || 'Armado K\'nex').trim() || 'Armado K\'nex';
    const rawData = modelRecord?.data && typeof modelRecord.data === 'object' ? modelRecord.data : {};
    const normalizedLayers = Array.isArray(rawData.layers) && rawData.layers.length > 0
      ? rawData.layers
      : [{ id: 'layer_default', name: 'Capa Base', visible: true, locked: false }];
    const normalizedInstances = Array.isArray(rawData.instances) ? rawData.instances : [];
    const safeThumbnail = typeof modelRecord?.thumbnail === 'string' &&
      modelRecord.thumbnail.length <= MAX_CLOUD_THUMBNAIL_CHARS
      ? modelRecord.thumbnail
      : null;

    const basePayload = JSON.parse(JSON.stringify({
      id: String(modelRecord.id).slice(0, 128),
      name: rawName.slice(0, 200),
      updatedAt: Number(modelRecord.updatedAt) || Date.now(),
      thumbnail: safeThumbnail,
      data: {
        ...rawData,
        name: rawName.slice(0, 200),
        updatedAt: Number(rawData.updatedAt || modelRecord.updatedAt) || Date.now(),
        layers: normalizedLayers,
        instances: normalizedInstances,
        notes: Array.isArray(rawData.notes) ? rawData.notes : [],
        manualSteps: Array.isArray(rawData.manualSteps) ? rawData.manualSteps : [],
        hiddenInstanceUids: Array.isArray(rawData.hiddenInstanceUids) ? rawData.hiddenInstanceUids : []
      }
    }));

    const sizeBytes = new Blob([JSON.stringify(basePayload)]).size;
    if (sizeBytes > MAX_CLOUD_MODEL_BYTES && basePayload.thumbnail) {
      basePayload.thumbnail = null;
    }
    const finalBytes = new Blob([JSON.stringify(basePayload)]).size;
    if (finalBytes > MAX_CLOUD_MODEL_BYTES) {
      throw new Error('El modelo supera el límite de 900 KB para sincronización directa en Firestore.');
    }
    return basePayload;
  }

  async function ensureFirebaseReady() {
    if (auth && firestore && firebaseModules) return true;
    if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
      updateCloudStatusUI('signed_out');
      return false;
    }
    if (!navigator.onLine) {
      updateCloudStatusUI('offline');
      return false;
    }
    if (!initPromise) {
      initPromise = (async () => {
        const baseUrl = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
        const [appMod, authMod, fsMod] = await Promise.all([
          import(`${baseUrl}/firebase-app.js`),
          import(`${baseUrl}/firebase-auth.js`),
          import(`${baseUrl}/firebase-firestore.js`)
        ]);
        firebaseModules = { appMod, authMod, fsMod };
        firebaseApp = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
        auth = authMod.getAuth(firebaseApp);
        try {
          firestore = fsMod.initializeFirestore(firebaseApp, { ignoreUndefinedProperties: true });
        } catch {
          firestore = fsMod.getFirestore(firebaseApp);
        }
        return true;
      })().catch(error => {
        initPromise = null;
        console.warn('No se pudo inicializar Firebase (modo local activo):', error);
        updateCloudStatusUI(navigator.onLine ? 'error' : 'offline', 'Servicio en la nube no disponible');
        return false;
      });
    }
    return initPromise;
  }

  async function upsertLocalModel(modelRecord) {
    const { state, db } = getContext();
    const isLocalOrigin = Boolean(modelRecord.localOrigin || state.localSavedModels?.some(item => item.id === modelRecord.id));
    const storedRecord = isLocalOrigin ? { ...modelRecord, localOrigin: true } : modelRecord;
    const idx = state.savedModels.findIndex(item => item.id === storedRecord.id);
    if (idx >= 0) state.savedModels[idx] = storedRecord;
    else state.savedModels.push(storedRecord);
    if (isLocalOrigin) {
      if (!state.localSavedModels) state.localSavedModels = [];
      const localIndex = state.localSavedModels.findIndex(item => item.id === storedRecord.id);
      if (localIndex >= 0) state.localSavedModels[localIndex] = storedRecord;
      else state.localSavedModels.push(storedRecord);
    }
    if (db.db) {
      try {
        await db.saveModel(storedRecord);
      } catch (err) {
        console.warn('No se pudo guardar en IndexedDB:', err);
      }
    }
  }

  async function removeLocalModel(modelId) {
    const { state, db } = getContext();
    state.savedModels = state.savedModels.filter(item => item.id !== modelId);
    state.selectedSavedModelIds.delete(modelId);
    state.localSavedModels = (state.localSavedModels || []).filter(item => item.id !== modelId);
    if (db.db) {
      try {
        await db.deleteModel(modelId);
      } catch (err) {
        console.warn('No se pudo eliminar de IndexedDB:', err);
      }
    }
  }

  async function saveUserProfile(user) {
    if (!user || !firestore || !firebaseModules) return;
    const { doc, setDoc } = firebaseModules.fsMod;
    try {
      await setDoc(doc(firestore, 'users', user.uid), {
        uid: user.uid,
        displayName: user.displayName ? String(user.displayName).slice(0, 120) : null,
        email: user.email ? String(user.email).slice(0, 200) : null,
        photoURL: user.photoURL ? String(user.photoURL).slice(0, 1000) : null,
        updatedAt: Date.now()
      }, { merge: true });
    } catch (error) {
      console.warn('No se pudo actualizar el perfil en Firestore:', error);
    }
  }

  async function saveModelToCloud(modelRecord) {
    const { state } = getContext();
    if (!state.authUser || !modelRecord?.id) return false;
    if (!navigator.onLine) {
      updateCloudStatusUI('offline');
      return false;
    }
    const ready = await ensureFirebaseReady();
    if (!ready || !firestore || !firebaseModules) return false;

    const { doc, setDoc } = firebaseModules.fsMod;
    try {
      updateCloudStatusUI('syncing');
      const payload = prepareCloudModelPayload(modelRecord);
      localWriteTimestamps.set(payload.id, payload.updatedAt);
      await setDoc(doc(firestore, 'users', state.authUser.uid, 'models', payload.id), payload);
      modelRecord.ownerUid = state.authUser.uid;
      modelRecord.localOrigin = true;
      await upsertLocalModel(modelRecord);
      updateCloudStatusUI('synced');
      return true;
    } catch (error) {
      console.warn('Error guardando modelo en la nube:', error);
      const isPerm = error?.code === 'permission-denied';
      updateCloudStatusUI('error', isPerm ? 'Faltan reglas de Firestore' : 'Error al sincronizar');
      return false;
    }
  }

  function scheduleCloudSave(modelRecord) {
    const { state } = getContext();
    if (!state.authUser || !modelRecord?.id) return;
    pendingModelToSync = modelRecord;
    clearTimeout(cloudSaveTimer);
    cloudSaveTimer = setTimeout(() => {
      const target = pendingModelToSync;
      pendingModelToSync = null;
      if (target) void saveModelToCloud(target);
    }, 1100);
  }

  async function flushPendingCloudSave() {
    clearTimeout(cloudSaveTimer);
    const target = pendingModelToSync;
    pendingModelToSync = null;
    if (target) await saveModelToCloud(target);
  }

  async function deleteModelFromCloud(modelId) {
    const { state } = getContext();
    if (!state.authUser || !modelId) return;
    if (!navigator.onLine) {
      updateCloudStatusUI('offline');
      return;
    }
    const ready = await ensureFirebaseReady();
    if (!ready || !firestore || !firebaseModules) return;
    const { doc, deleteDoc } = firebaseModules.fsMod;
    try {
      updateCloudStatusUI('syncing');
      await deleteDoc(doc(firestore, 'users', state.authUser.uid, 'models', modelId));
      updateCloudStatusUI('synced');
    } catch (error) {
      console.warn('Error eliminando modelo de la nube:', error);
      updateCloudStatusUI('error', 'Error al eliminar en nube');
    }
  }

  async function getCurrentAuthUser() {
    const ready = await ensureFirebaseReady();
    if (!ready || !auth) {
      const cachedUser = getContext().state.authUser;
      return cachedUser ? { uid: cachedUser.uid } : null;
    }
    await auth.authStateReady?.();
    return auth.currentUser || null;
  }

  async function createSharedModel({ name, pieces } = {}) {
    const user = await getCurrentAuthUser();
    if (!user) return null;
    if (!Array.isArray(pieces) || pieces.length < 1 || pieces.length > 1500) {
      throw new Error('El modelo debe tener entre 1 y 1500 piezas para compartirlo.');
    }
    const ready = await ensureFirebaseReady();
    const currentUser = await getCurrentAuthUser();
    if (!ready || !currentUser || currentUser.uid !== user.uid || !firestore || !firebaseModules) {
      throw new Error('La sesión o la conexión con la nube ya no está disponible.');
    }
    const safeName = String(name || 'Armado K\'nex').trim().slice(0, 120) || 'Armado K\'nex';
    const piecesBytes = new Blob([JSON.stringify(pieces)]).size;
    if (piecesBytes > 850_000) throw new Error('El modelo es demasiado grande para compartir mediante QR.');

    const { addDoc, collection, serverTimestamp } = firebaseModules.fsMod;
    const reference = await addDoc(collection(firestore, 'shared_models'), {
      name: safeName,
      pieces,
      createdAt: serverTimestamp(),
      ownerUid: currentUser.uid
    });
    return reference.id;
  }

  async function getSharedModel(shareId) {
    if (typeof shareId !== 'string' || shareId.length < 8 || shareId.length > 40) {
      throw new Error('El código QR no contiene un identificador válido.');
    }
    const ready = await ensureFirebaseReady();
    if (!ready || !firestore || !firebaseModules) {
      throw new Error('Se necesita conexión a internet para descargar este modelo compartido.');
    }
    const { doc, getDoc } = firebaseModules.fsMod;
    const snapshot = await getDoc(doc(firestore, 'shared_models', shareId));
    if (!snapshot.exists()) throw new Error('El enlace QR no existe o su propietario lo eliminó.');
    return { id: snapshot.id, ...snapshot.data() };
  }

  async function syncAndSubscribeUserModels(user) {
    if (!user || !firestore || !firebaseModules) return;
    const { state, renderSavedModelsLobby, showToast } = getContext();
    const { collection, getDocs, onSnapshot } = firebaseModules.fsMod;

    unsubscribeModels?.();
    unsubscribeModels = null;
    initialCloudSyncDone = false;
    state.savedModels = [];
    renderSavedModelsLobby();
    updateCloudStatusUI('syncing');

    const modelsCol = collection(firestore, 'users', user.uid, 'models');
    try {
      const snapshot = await getDocs(modelsCol);
      const cloudMap = new Map();
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data?.id) cloudMap.set(data.id, data);
      });

      let downloadedCount = 0;

      // La cuenta solo muestra modelos en la nube; los modelos del navegador quedan aparte.
      // Descargar modelos nuevos o más recientes desde la nube hacia IndexedDB.
      for (const [id, cloudModel] of cloudMap.entries()) {
        const localModel = state.savedModels.find(m => m.id === id);
        const localUpdated = Number(localModel?.updatedAt || 0);
        const cloudUpdated = Number(cloudModel.updatedAt || 0);
        if (!localModel || cloudUpdated > localUpdated) {
          await upsertLocalModel({
            id: cloudModel.id,
            name: cloudModel.name || 'Armado K\'nex',
            updatedAt: cloudUpdated || Date.now(),
            thumbnail: cloudModel.thumbnail || null,
            data: cloudModel.data || { instances: [], layers: [{ id: 'layer_default', name: 'Capa Base', visible: true, locked: false }], notes: [] },
            ownerUid: user.uid
          });
          downloadedCount++;
        }
      }

      initialCloudSyncDone = true;
      state.cloudAuthResolved = true;
      renderSavedModelsLobby();
      updateCloudStatusUI('synced');
      window.dispatchEvent(new Event('tk:cloud-models-ready'));
      if (downloadedCount > 0) {
        showToast(`Modelos de la nube listos (${downloadedCount})`, 'success');
      }
    } catch (error) {
      console.warn('No se pudieron sincronizar los modelos iniciales:', error);
      const isPerm = error?.code === 'permission-denied';
      state.cloudAuthResolved = true;
      state.cloudSyncStatus = 'error';
      window.dispatchEvent(new Event('tk:cloud-models-ready'));
      updateCloudStatusUI('error', isPerm ? 'Publica firestore.rules en Firebase' : 'Error de sincronización');
    }

    // Escucha en tiempo real para reflejar cambios desde otros dispositivos.
    unsubscribeModels = onSnapshot(modelsCol, async snapshot => {
      if (!initialCloudSyncDone || !state.authUser || state.authUser.uid !== user.uid) return;
      let changed = false;
      for (const change of snapshot.docChanges()) {
        const cloudModel = change.doc.data();
        if (!cloudModel?.id) continue;
        if (change.type === 'added' || change.type === 'modified') {
          const lastLocalWrite = localWriteTimestamps.get(cloudModel.id) || 0;
          const cloudUpdated = Number(cloudModel.updatedAt || 0);
          if (cloudUpdated <= lastLocalWrite) continue;
          const existing = state.savedModels.find(m => m.id === cloudModel.id);
          if (!existing || cloudUpdated > Number(existing.updatedAt || 0)) {
            await upsertLocalModel({
              id: cloudModel.id,
              name: cloudModel.name || 'Armado K\'nex',
              updatedAt: cloudUpdated || Date.now(),
              thumbnail: cloudModel.thumbnail || null,
              data: cloudModel.data || { instances: [], layers: [{ id: 'layer_default', name: 'Capa Base', visible: true, locked: false }], notes: [] },
              ownerUid: user.uid
            });
            changed = true;
          }
        } else if (change.type === 'removed' && !snapshot.metadata.fromCache) {
          if (state.savedModels.some(m => m.id === cloudModel.id)) {
            await removeLocalModel(cloudModel.id);
            changed = true;
          }
        }
      }
      if (changed) renderSavedModelsLobby();
    }, error => {
      console.warn('Error en listener de sincronización:', error);
    });
  }

  async function signInWithGoogle() {
    const { showToast } = getContext();
    if (!navigator.onLine) {
      showToast('Conéctate a internet para iniciar sesión con Google.', 'warning');
      return;
    }
    const ready = await ensureFirebaseReady();
    if (!ready || !auth || !firebaseModules) {
      showToast('No se pudo conectar con Firebase Authentication.', 'error');
      return;
    }

    const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } = firebaseModules.authMod;
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      const code = error?.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, provider);
        return;
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        showToast(`Autoriza el dominio "${location.hostname}" en Firebase Console > Authentication.`, 'error');
        return;
      }
      console.error('Error al iniciar sesión con Google:', error);
      showToast('No se pudo iniciar sesión con Google.', 'error');
    }
  }

  async function signOutGoogle() {
    const { showToast } = getContext();
    await flushPendingCloudSave();
    unsubscribeModels?.();
    unsubscribeModels = null;
    if (!auth || !firebaseModules) return;
    try {
      await firebaseModules.authMod.signOut(auth);
      showToast('Sesión de Google cerrada', 'info');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
      showToast('No se pudo cerrar sesión.', 'error');
    }
  }

  async function initCloudSync() {
    const { state, showToast } = getContext();
    updateAuthUI();
    updateCloudStatusUI(navigator.onLine ? 'signed_out' : 'offline');

    const bindButtons = () => {
      document.getElementById('btnLobbyGoogleLogin')?.addEventListener('click', signInWithGoogle);
      document.getElementById('btnHeaderGoogleLogin')?.addEventListener('click', signInWithGoogle);
      document.getElementById('btnLobbyGoogleLogout')?.addEventListener('click', signOutGoogle);
      document.getElementById('btnHeaderGoogleLogout')?.addEventListener('click', signOutGoogle);
      document.getElementById('btnLobbySyncNow')?.addEventListener('click', () => {
        if (state.authUser) void syncAndSubscribeUserModels(state.authUser);
      });
    };
    bindButtons();

    window.addEventListener('online', () => {
      if (state.authUser) {
        void flushPendingCloudSave().then(() => syncAndSubscribeUserModels(state.authUser));
      } else {
        updateCloudStatusUI('signed_out');
        void startAuthObserver();
      }
    });
    window.addEventListener('offline', () => updateCloudStatusUI('offline'));
    window.addEventListener('pagehide', () => { void flushPendingCloudSave(); });

    async function startAuthObserver() {
      const ready = await ensureFirebaseReady();
      if (!ready || !auth || !firebaseModules) {
        state.cloudAuthResolved = true;
        window.dispatchEvent(new Event('tk:cloud-models-ready'));
        return;
      }

      const { onAuthStateChanged, getRedirectResult } = firebaseModules.authMod;
      getRedirectResult(auth).catch(err => {
        if (err?.code === 'auth/unauthorized-domain') {
          showToast(`Autoriza "${location.hostname}" en Firebase Console.`, 'error');
        } else if (err) {
          console.warn('Redirect sign-in:', err);
        }
      });

      onAuthStateChanged(auth, async user => {
        state.authUser = user ? {
          uid: user.uid,
          displayName: user.displayName || '',
          email: user.email || '',
          photoURL: user.photoURL || ''
        } : null;
        updateAuthUI();
        if (user) {
          await saveUserProfile(user);
          await syncAndSubscribeUserModels(user);
        } else {
          unsubscribeModels?.();
          unsubscribeModels = null;
          initialCloudSyncDone = false;
          state.savedModels = [...(state.localSavedModels || [])];
          getContext().renderSavedModelsLobby();
          updateCloudStatusUI(navigator.onLine ? 'signed_out' : 'offline');
          state.cloudAuthResolved = true;
          window.dispatchEvent(new Event('tk:cloud-models-ready'));
        }
      });
    }

    await startAuthObserver();
  }

  return {
    initCloudSync,
    signInWithGoogle,
    signOutGoogle,
    saveModelToCloud,
    scheduleCloudSave,
    flushPendingCloudSave,
    deleteModelFromCloud,
    getCurrentAuthUser,
    createSharedModel,
    getSharedModel,
    escapeText
  };
}
