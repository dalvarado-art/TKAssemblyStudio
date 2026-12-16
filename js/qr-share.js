import { persistActiveModelId } from './state.js';

export function createQrShareController(getContext) {
  let scanStream = null;
  let scanFrame = 0;
  let scanInFlight = false;
  let scanLastRun = 0;
  let scanGeneration = 0;
  let pendingShareModel = null;
  let shareAuthCheckGeneration = 0;
  let copyFeedbackTimer = 0;
  let decoderLoadPromise = null;
  let barcodeDetectorDisabled = false;

  const shareModal = document.getElementById('qrShareModal');
  const signInModal = document.getElementById('qrSignInPromptModal');
  const scanModal = document.getElementById('qrScanModal');
  const video = document.getElementById('qrScanVideo');
  const scanCanvas = document.getElementById('qrScanCanvas');

  // Conserva los diálogos fuera de cualquier stacking context del editor.
  [shareModal, signInModal, scanModal].forEach(modal => {
    if (modal && modal.parentElement !== document.body) document.body.appendChild(modal);
  });

  function ensureJsQrLoaded() {
    if (window.jsQR) return Promise.resolve();
    if (!decoderLoadPromise) {
      decoderLoadPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL('./vendor/qr/jsQR.js', document.baseURI).href;
        script.onload = () => window.jsQR ? resolve() : reject(new Error('No se pudo inicializar jsQR.'));
        script.onerror = () => reject(new Error('No se pudo cargar el lector QR local.'));
        document.head.appendChild(script);
      }).catch(error => {
        decoderLoadPromise = null;
        throw error;
      });
    }
    return decoderLoadPromise;
  }

  function setScanStatus(message) {
    const status = document.getElementById('qrScanStatus');
    if (status) status.textContent = message;
  }

  function createShareUrl(shareId) {
    return `${window.location.origin}${window.location.pathname}#shared=${encodeURIComponent(shareId)}`;
  }

  function parseShareId(value) {
    try {
      const url = new URL(value, window.location.href);
      return new URLSearchParams(url.hash.slice(1)).get('shared');
    } catch {
      return null;
    }
  }

  async function copyText(value) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }
    const input = document.createElement('textarea');
    input.value = value;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const copied = document.execCommand('copy');
    input.remove();
    if (!copied) throw new Error('El navegador no permitió copiar el enlace.');
  }

  function showSignInPrompt(model) {
    pendingShareModel = model;
    signInModal?.classList.remove('hidden');
  }

  function renderQr(shareId, model) {
    const context = getContext();
    const url = createShareUrl(shareId);
    const target = document.getElementById('shareQrRender');
    const name = document.getElementById('shareQrModelName');
    const count = document.querySelector('#shareQrPieceCount span');
    const link = document.getElementById('shareQrLink');
    if (!target || !window.QRCode) throw new Error('No se pudo cargar el generador QR local.');

    target.replaceChildren();
    name.textContent = model.name || 'Armado K\'nex';
    count.textContent = `${model.data?.instances?.length || 0} piezas`;
    link.value = url;
    link.title = url;
    new window.QRCode(target, {
      text: url,
      width: 512,
      height: 512,
      colorDark: '#111827',
      colorLight: '#ffffff',
      correctLevel: window.QRCode.CorrectLevel.H
    });
    shareModal?.classList.remove('hidden');
    const canvas = target.querySelector('canvas');
    if (!canvas) throw new Error('El código QR no pudo generarse.');
    canvas.setAttribute('aria-label', `Código QR para ${model.name || 'Armado K\'nex'}`);
    return { url, canvas, context };
  }

  async function shareModel(model, authenticatedUser = null) {
    const context = getContext();
    if (!context.state.authUser && !authenticatedUser) {
      const generation = ++shareAuthCheckGeneration;
      showSignInPrompt(model);
      if (window.location.protocol === 'file:' || !window.isSecureContext) return;
      const user = await context.cloudSyncController?.getCurrentAuthUser?.();
      if (generation !== shareAuthCheckGeneration || pendingShareModel !== model) return;
      if (user) {
        signInModal?.classList.add('hidden');
        pendingShareModel = null;
        await shareModel(model, user);
      }
      return;
    }
    const pieces = model.data?.instances || [];
    if (pieces.length < 1) {
      context.showToast('Agrega al menos una pieza antes de compartir el modelo.', 'info');
      return;
    }
    try {
      const shareId = await context.cloudSyncController.createSharedModel({ name: model.name, pieces });
      if (!shareId) {
        showSignInPrompt(model);
        return;
      }
      renderQr(shareId, model);
    } catch (error) {
      console.error('No se pudo publicar el modelo para compartir:', error);
      context.showToast(error.message || 'No se pudo generar el código QR compartible.', 'error');
    }
  }

  function shareCurrentModel() {
    const context = getContext();
    return shareModel({
      id: context.state.activeModelId,
      name: context.state.activeModelName,
      data: context.serializeSceneData()
    });
  }

  async function persistSharedModel(shared) {
    const context = getContext();
    if (!shared || typeof shared.name !== 'string' || !Array.isArray(shared.pieces) ||
        shared.pieces.length < 1 || shared.pieces.length > 1500) {
      throw new Error('El código QR no contiene un modelo válido.');
    }
    const name = shared.name.slice(0, 120) || 'Armado K\'nex';
    const id = `model_shared_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const model = {
      id,
      name,
      updatedAt: Date.now(),
      thumbnail: null,
      localOrigin: true,
      data: {
        name,
        instances: shared.pieces,
        layers: [{ id: 'layer_default', name: 'Capa Base', visible: true, locked: false }],
        notes: [],
        manualSteps: [],
        hiddenInstanceUids: []
      }
    };

    if (context.db?.db) {
      await context.db.saveModel(model);
    } else {
      const key = 'tk_knex_shared_models';
      let saved = [];
      try { saved = JSON.parse(localStorage.getItem(key) || '[]'); } catch { saved = []; }
      localStorage.setItem(key, JSON.stringify([...saved.filter(item => item.id !== id), model]));
    }
    context.state.localSavedModels ||= [];
    context.state.localSavedModels = [
      ...context.state.localSavedModels.filter(item => item.id !== id), model
    ];
    if (!context.state.authUser) {
      context.state.savedModels = [
        ...context.state.savedModels.filter(item => item.id !== id), model
      ];
    }
    context.renderSavedModelsLobby();

    await context.loadSceneData(model.data, true);
    persistActiveModelId(model.id);
    context.state.activeModelName = model.name;
    document.getElementById('activeModelTitleInput').value = model.name;
    context.state.historyStack = [];
    context.state.historyIndex = -1;
    context.pushHistorySnapshot();
    context.fitCameraToModel();
    context.onWindowResize();
    document.getElementById('homeLobbyOverlay')?.classList.add('hidden');
    window.dispatchEvent(new Event('tk:model-opened'));
    context.scheduleAutoSave();
    context.showToast('Modelo guardado en este dispositivo y abierto para editar.', 'success');
  }

  async function openSharedModel(shareId) {
    const context = getContext();
    if (!shareId || shareId.length < 8 || shareId.length > 40) {
      context.showToast('El enlace no contiene un código QR válido.', 'error');
      return false;
    }
    try {
      const shared = await context.cloudSyncController.getSharedModel(shareId);
      await persistSharedModel(shared);
      return true;
    } catch (error) {
      console.error('No se pudo abrir el modelo compartido:', error);
      context.showToast(error.message || 'No se pudo descargar el modelo compartido.', 'error');
      return false;
    }
  }

  async function stopScanner() {
    scanGeneration += 1;
    if (scanFrame) cancelAnimationFrame(scanFrame);
    scanFrame = 0;
    scanInFlight = false;
    const stream = scanStream || video?.srcObject;
    scanStream = null;
    if (stream) stream.getTracks().forEach(track => {
      try { track.stop(); } catch (error) { console.warn('No se pudo detener la cámara QR:', error); }
    });
    if (video) {
      video.pause();
      video.srcObject = null;
      video.removeAttribute('src');
      video.load();
    }
  }

  async function closeScanner() {
    await stopScanner();
    scanModal?.classList.add('hidden');
  }

  async function handleScanResult(rawValue) {
    const shareId = parseShareId(rawValue);
    if (!shareId) return false;
    await stopScanner();
    scanModal?.classList.add('hidden');
    await openSharedModel(shareId);
    return true;
  }

  async function scanFrameLoop(time) {
    if (!scanStream || scanModal?.classList.contains('hidden')) return;
    scanFrame = requestAnimationFrame(scanFrameLoop);
    if (scanInFlight || time - scanLastRun < 120 || !video?.videoWidth) return;
    scanLastRun = time;
    scanInFlight = true;
    let barcodeFound = false;
    try {
      if ('BarcodeDetector' in window && !barcodeDetectorDisabled) {
        try {
          const detector = window.qrBarcodeDetector || (window.qrBarcodeDetector = new BarcodeDetector({ formats: ['qr_code'] }));
          const codes = await detector.detect(video);
          barcodeFound = Boolean(codes[0]?.rawValue);
          if (barcodeFound && await handleScanResult(codes[0].rawValue)) return;
        } catch (error) {
          console.warn('BarcodeDetector no disponible; se usará jsQR:', error);
          barcodeDetectorDisabled = true;
          window.qrBarcodeDetector = null;
          if (!window.jsQR) void ensureJsQrLoaded().catch(loadError => console.warn(loadError));
        }
      }
      if (window.jsQR && !barcodeFound) {
        const width = Math.min(video.videoWidth, 640);
        const height = Math.round(video.videoHeight * (width / video.videoWidth));
        scanCanvas.width = width;
        scanCanvas.height = height;
        const canvasContext = scanCanvas.getContext('2d', { willReadFrequently: true });
        canvasContext.drawImage(video, 0, 0, width, height);
        const image = canvasContext.getImageData(0, 0, width, height);
        const code = window.jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
        if (code?.data && await handleScanResult(code.data)) return;
      }
    } catch (error) {
      console.warn('No se pudo leer un fotograma QR:', error);
    } finally {
      scanInFlight = false;
    }
  }

  async function openScanner() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      getContext().showToast('El escáner necesita permiso de cámara y una conexión HTTPS.', 'error');
      return;
    }
    scanModal?.classList.remove('hidden');
    setScanStatus('Solicitando acceso a la cámara…');
    try {
      await stopScanner();
      const generation = ++scanGeneration;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } }
      });
      if (generation !== scanGeneration || scanModal?.classList.contains('hidden')) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      scanStream = stream;
      video.srcObject = scanStream;
      await video.play();
      if (generation !== scanGeneration || scanModal?.classList.contains('hidden')) return;
      if (!('BarcodeDetector' in window) || barcodeDetectorDisabled) await ensureJsQrLoaded();
      if ((!('BarcodeDetector' in window) || barcodeDetectorDisabled) && !window.jsQR) {
        throw new Error('No está disponible el lector QR local.');
      }
      setScanStatus('Centra el código QR dentro del marco.');
      scanLastRun = 0;
      scanFrame = requestAnimationFrame(scanFrameLoop);
    } catch (error) {
      await stopScanner();
      console.error('No se pudo iniciar el escáner QR:', error);
      setScanStatus(error?.name === 'NotAllowedError'
        ? 'Permite el acceso a la cámara para escanear el QR.'
        : error.message || 'No se pudo iniciar la cámara.');
    }
  }

  function bindEvents() {
    document.getElementById('btnLobbyScanQr')?.addEventListener('click', openScanner);
    document.getElementById('btnScanModelQr')?.addEventListener('click', openScanner);
    document.getElementById('btnShareCurrentQr')?.addEventListener('click', shareCurrentModel);
    document.getElementById('btnCloseQrShare')?.addEventListener('click', () => shareModal?.classList.add('hidden'));
    shareModal?.addEventListener('click', event => {
      if (event.target === shareModal) shareModal.classList.add('hidden');
    });
    document.getElementById('btnDownloadQrPng')?.addEventListener('click', () => {
      const canvas = document.querySelector('#shareQrRender canvas');
      if (!canvas) return;
      const output = document.createElement('canvas');
      output.width = 608;
      output.height = 680;
      const ctx = output.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, output.width, output.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(canvas, 48, 40, 512, 512);
      ctx.fillStyle = '#172033';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const modelName = document.getElementById('shareQrModelName')?.textContent || 'Armado K\'nex';
      let fontSize = 24;
      ctx.font = `600 ${fontSize}px Arial, sans-serif`;
      while (ctx.measureText(modelName).width > 552 && fontSize > 14) {
        fontSize -= 1;
        ctx.font = `600 ${fontSize}px Arial, sans-serif`;
      }
      ctx.fillText(modelName, 304, 590, 552);
      ctx.fillStyle = '#64748b';
      ctx.font = '16px Arial, sans-serif';
      ctx.fillText(document.querySelector('#shareQrPieceCount span')?.textContent || '', 304, 628);
      const link = document.createElement('a');
      const safeName = modelName.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '').slice(0, 48) || 'modelo';
      link.download = `tk-knex-${safeName}-qr.png`;
      link.href = output.toDataURL('image/png');
      link.click();
    });
    document.getElementById('btnCopyQrLink')?.addEventListener('click', async () => {
      const copyButton = document.getElementById('btnCopyQrLink');
      const copyLabel = document.getElementById('btnCopyQrLinkLabel');
      try {
        await copyText(document.getElementById('shareQrLink').value);
        if (copyLabel) copyLabel.textContent = '\u00a1Copiado!';
        copyButton?.classList.add('is-copied');
        clearTimeout(copyFeedbackTimer);
        copyFeedbackTimer = window.setTimeout(() => {
          if (copyLabel) copyLabel.textContent = 'Copiar enlace';
          copyButton?.classList.remove('is-copied');
        }, 2000);
      } catch (error) {
        getContext().showToast(error.message || 'No se pudo copiar el enlace.', 'error');
      }
    });

    document.getElementById('btnCloseQrSignInPrompt')?.addEventListener('click', () => {
      shareAuthCheckGeneration += 1;
      pendingShareModel = null;
      signInModal?.classList.add('hidden');
    });
    document.getElementById('btnQrShareSignIn')?.addEventListener('click', async () => {
      const model = pendingShareModel;
      shareAuthCheckGeneration += 1;
      if (window.location.protocol === 'file:' || !window.isSecureContext) {
        getContext().showToast('Para crear un QR compartible, abre la versión publicada en HTTPS e inicia sesión. En este archivo local puedes seguir usando Guardar JSON.', 'info');
        return;
      }
      let user = await getContext().cloudSyncController?.getCurrentAuthUser?.();
      if (!user) await getContext().cloudSyncController?.signInWithGoogle?.();
      user = await getContext().cloudSyncController?.getCurrentAuthUser?.();
      signInModal?.classList.add('hidden');
      pendingShareModel = null;
      if (user && model) await shareModel(model, user);
    });

    document.getElementById('btnCloseQrScanner')?.addEventListener('click', async () => {
      await closeScanner();
    });
    scanModal?.addEventListener('click', async event => {
      if (event.target === scanModal) {
        await closeScanner();
      }
    });
  }

  async function handleIncomingSharedLink() {
    const shareId = new URLSearchParams(window.location.hash.slice(1)).get('shared');
    if (!shareId) return false;
    await openSharedModel(shareId);
    return true;
  }

  return { bindEvents, closeScanner, handleIncomingSharedLink, openScanner, shareCurrentModel, shareModel };
}
