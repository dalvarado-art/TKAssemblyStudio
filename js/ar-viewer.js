import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { shareOrDownloadFile } from './mobile-pwa.js';

let currentGlbUrl = null;
let currentFileName = 'armado-knex.glb';
let modelViewerLoadPromise = null;
let arucoLoadPromise = null;

async function ensureModelViewerLoaded() {
  if (customElements.get('model-viewer')) return;
  if (!modelViewerLoadPromise) {
    modelViewerLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = 'https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js';
      script.onload = () => customElements.whenDefined('model-viewer').then(resolve, reject);
      script.onerror = () => {
        modelViewerLoadPromise = null;
        reject(new Error('No se pudo cargar model-viewer.'));
      };
      document.head.appendChild(script);
    });
  }
  await modelViewerLoadPromise;
}

function loadArucoScript(url) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    const timeoutId = window.setTimeout(() => {
      script.remove();
      reject(new Error(`Tiempo de espera agotado al cargar ${url}`));
    }, 8000);
    script.onload = () => {
      window.clearTimeout(timeoutId);
      resolve();
    };
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      reject(new Error(`No se pudo cargar ${url}`));
    };
    document.head.appendChild(script);
  });
}

async function ensureArucoLoaded() {
  if (window.CV && window.AR && window.POS && window.SVD) return;
  if (!arucoLoadPromise) {
    arucoLoadPromise = (async () => {
      const base = 'https://cdn.jsdelivr.net/gh/jcmellado/js-aruco@master/samples';
      await loadArucoScript(`${base}/getusermedia/cv.js`);
      await loadArucoScript(`${base}/getusermedia/aruco.js`);
      await loadArucoScript(`${base}/debug-posit/svd.js`);
      await loadArucoScript(`${base}/debug-posit/posit1.js`);
      if (!window.CV || !window.AR || !window.POS || !window.SVD) {
        throw new Error('El detector ArUco no se inicializó.');
      }
    })().catch(error => {
      arucoLoadPromise = null;
      throw error;
    });
  }
  await arucoLoadPromise;
}
let universalARArgs = null;
let fallbackRequested = false;
let cameraOverlay = null;
let pendingCameraStream = null;
let cameraStartGeneration = 0;
let cameraStopPromise = null;
let cameraAcquirePromise = null;
let webXRState = null;
let webXRStopPromise = null;
let pendingXRSession = null;

async function requestDeviceOrientationPermission() {
  const OrientationEvent = window.DeviceOrientationEvent;
  if (!OrientationEvent) return false;
  if (typeof OrientationEvent.requestPermission !== 'function') return true;
  try {
    return (await OrientationEvent.requestPermission()) === 'granted';
  } catch (error) {
    console.warn('No se pudo solicitar permiso para el movimiento del dispositivo:', error);
    return false;
  }
}

function attachDeviceOrientation(statusElement) {
  const baseline = new THREE.Quaternion();
  const current = new THREE.Quaternion();
  const target = new THREE.Quaternion();
  const horizontalOffset = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const screenAxis = new THREE.Vector3(0, 0, 1);
  const deviceRotation = new THREE.Quaternion();
  const screenRotation = new THREE.Quaternion();
  const deviceToThree = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  let calibrated = false;

  const handleOrientation = event => {
    if (event.beta == null || event.gamma == null) return;
    const alpha = event.alpha ?? 0;
    const screenAngle = THREE.MathUtils.degToRad(
      window.screen?.orientation?.angle ?? window.orientation ?? 0
    );
    euler.set(
      THREE.MathUtils.degToRad(event.beta),
      THREE.MathUtils.degToRad(alpha),
      -THREE.MathUtils.degToRad(event.gamma),
      'YXZ'
    );
    deviceRotation.setFromEuler(euler);
    screenRotation.setFromAxisAngle(screenAxis, -screenAngle);
    current.copy(deviceRotation).multiply(deviceToThree).multiply(screenRotation);
    if (!calibrated) {
      baseline.copy(current);
      calibrated = true;
      target.identity();
      if (statusElement) {
        statusElement.textContent = 'Movimiento activado: inclina o gira el teléfono para interactuar con el armado.';
      }
      return;
    }
    target.copy(baseline).invert().multiply(current).multiply(horizontalOffset);
  };

  window.addEventListener('deviceorientation', handleOrientation, true);
  return {
    target,
    handler: handleOrientation,
    adjustHorizontal(deltaRadians) {
      if (!calibrated) return;
      const yaw = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        deltaRadians
      );
      horizontalOffset.multiply(yaw);
      target.copy(baseline).invert().multiply(current).multiply(horizontalOffset);
    },
    reset() {
      if (!calibrated) return;
      baseline.copy(current);
      target.identity();
      horizontalOffset.identity();
      if (statusElement) {
        statusElement.textContent = 'Modelo recalibrado: movimiento centrado.';
      }
    }
  };
}

function attachOverlayPointers(canvas, modelRoot, orientation, initialScale = 1) {
  const pointers = new Map();
  let modelScale = initialScale;
  let pinchDistance = null;

  const updatePinch = () => {
    const points = [...pointers.values()];
    if (points.length !== 2) {
      pinchDistance = null;
      return;
    }

    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    if (pinchDistance !== null) {
      modelScale = THREE.MathUtils.clamp(modelScale * distance / pinchDistance, 0.25, 4);
      modelRoot.scale.setScalar(modelScale);
    }
    pinchDistance = distance;
  };

  const handlePointerDown = event => {
    canvas.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    updatePinch();
  };

  const handlePointerMove = event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const deltaX = event.clientX - previous.x;
    const deltaY = event.clientY - previous.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      orientation?.adjustHorizontal(deltaX * 0.004);
      if (Math.abs(deltaY) > 2) {
        modelScale = THREE.MathUtils.clamp(modelScale - deltaY * 0.0015, 0.25, 4);
        modelRoot.scale.setScalar(modelScale);
      }
    } else {
      updatePinch();
    }
  };

  const handlePointerUp = event => {
    pointers.delete(event.pointerId);
    pinchDistance = null;
    canvas.releasePointerCapture?.(event.pointerId);
  };

  const preventContextMenu = event => event.preventDefault();
  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  canvas.addEventListener('pointerup', handlePointerUp);
  canvas.addEventListener('pointercancel', handlePointerUp);
  canvas.addEventListener('contextmenu', preventContextMenu);

  return {
    cleanup() {
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointercancel', handlePointerUp);
      canvas.removeEventListener('contextmenu', preventContextMenu);
      pointers.clear();
    },
    resetScale() {
      modelScale = initialScale;
      modelRoot.scale.setScalar(initialScale);
    }
  };
}

async function createArucoMarkerLetterPdfBlob() {
  const logo = new Image();
  logo.src = new URL('./img/logo-modo-claro.svg', document.baseURI).href;
  await new Promise((resolve, reject) => {
    logo.onload = resolve;
    logo.onerror = () => reject(new Error('No se pudo cargar el logo de Tecnikids para el PDF.'));
  });

  const logoCanvas = document.createElement('canvas');
  logoCanvas.width = 482;
  logoCanvas.height = 93;
  const logoContext = logoCanvas.getContext('2d');
  if (!logoContext) throw new Error('No se pudo preparar el logo de Tecnikids.');
  logoContext.fillStyle = '#ffffff';
  logoContext.fillRect(0, 0, logoCanvas.width, logoCanvas.height);
  logoContext.drawImage(logo, 0, 0, logoCanvas.width, logoCanvas.height);
  const jpegBlob = await new Promise(resolve => logoCanvas.toBlob(resolve, 'image/jpeg', 0.96));
  if (!jpegBlob) throw new Error('No se pudo convertir el logo de Tecnikids.');
  const logoBytes = new Uint8Array(await jpegBlob.arrayBuffer());

  const pageWidth = 612;
  const pageHeight = 792;
  const markerSize = 340.157;
  const cellSize = markerSize / 7;
  const markerX = (pageWidth - markerSize) / 2;
  const markerY = (pageHeight - markerSize) / 2;
  const content = [
    "BT /F1 16 Tf 55 752 Td (TK K'nex 3D Studio - Marcador ArUco) Tj ET",
    'BT /F1 10 Tf 55 735 Td (Imprime a 100% y coloca el marcador sobre la mesa) Tj ET',
    'BT /F1 9 Tf 55 720 Td (Marcador de 120 mm - tamano real) Tj ET',
    'q 184 0 0 35.34 373 739 cm /Logo Do Q',
    '0 0 0 rg'
  ];
  for (let row = 0; row < 7; row += 1) {
    for (let column = 0; column < 7; column += 1) {
      const isBorder = row === 0 || row === 6 || column === 0 || column === 6;
      const isMarkerId0 = row > 0 && row < 6 && column !== 1;
      if (!isBorder && !isMarkerId0) continue;
      const x = markerX + column * cellSize;
      const y = markerY + (6 - row) * cellSize;
      content.push(`${x.toFixed(2)} ${y.toFixed(2)} ${cellSize.toFixed(2)} ${cellSize.toFixed(2)} re f`);
    }
  }

  const encoder = new TextEncoder();
  const ascii = value => encoder.encode(value);
  const contentBytes = ascii(content.join('\n'));
  const chunks = [new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])];
  const offsets = [0];
  let byteLength = chunks[0].length;
  const append = bytes => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const appendObject = (id, parts) => {
    offsets[id] = byteLength;
    append(ascii(`${id} 0 obj\n`));
    parts.forEach(append);
    append(ascii('\nendobj\n'));
  };
  appendObject(1, [ascii('<< /Type /Catalog /Pages 2 0 R >>')]);
  appendObject(2, [ascii('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')]);
  appendObject(3, [ascii('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> /XObject << /Logo 6 0 R >> >> /Contents 4 0 R >>')]);
  appendObject(4, [ascii(`<< /Length ${contentBytes.length} >>\nstream\n`), contentBytes, ascii('\nendstream')]);
  appendObject(5, [ascii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')]);
  appendObject(6, [
    ascii(`<< /Type /XObject /Subtype /Image /Width 482 /Height 93 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logoBytes.length} >>\nstream\n`),
    logoBytes,
    ascii('\nendstream')
  ]);

  const xrefOffset = byteLength;
  append(ascii(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`));
  for (let id = 1; id < offsets.length; id += 1) {
    append(ascii(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`));
  }
  append(ascii(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`));
  const pdfBytes = new Uint8Array(byteLength);
  let outputOffset = 0;
  chunks.forEach(chunk => {
    pdfBytes.set(chunk, outputOffset);
    outputOffset += chunk.length;
  });
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

async function downloadArucoMarkerPdf() {
  try {
    const blob = await createArucoMarkerLetterPdfBlob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'TK-Knex-ArUco-120mm-Carta.pdf';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    console.error('No se pudo generar el PDF del marcador ArUco:', error);
    universalARArgs?.showToast?.('No se pudo generar el PDF del marcador. Inténtalo de nuevo.', 'error');
  }
}

function cloneRenderable(source) {
  if (source.name === 'partEdges' || source.isLine || source.isLineSegments || source.isPoints) return null;
  const clone = source.isMesh
    ? new THREE.Mesh(source.geometry, Array.isArray(source.material)
      ? source.material.map(material => material.clone())
      : source.material.clone())
    : new THREE.Group();
  clone.name = source.name;
  clone.position.copy(source.position);
  clone.quaternion.copy(source.quaternion);
  clone.scale.copy(source.scale);
  clone.visible = source.visible;
  clone.matrixAutoUpdate = source.matrixAutoUpdate;
  if (!clone.matrixAutoUpdate) clone.matrix.copy(source.matrix);
  for (const child of source.children) {
    const childClone = cloneRenderable(child);
    if (childClone) clone.add(childClone);
  }
  return clone;
}

async function stopWebXR(endSession = true) {
  if (webXRStopPromise) return webXRStopPromise;
  if (!webXRState && !pendingXRSession) return;
  const state = webXRState;
  const session = state?.session || pendingXRSession;
  webXRState = null;
  pendingXRSession = null;
  webXRStopPromise = (async () => {
    if (state) {
      state.session.removeEventListener('select', state.handleSelect);
      state.session.removeEventListener('end', state.handleEnd);
      state.hitTestSource?.cancel();
      state.renderer.setAnimationLoop(null);
      state.renderer.xr.enabled = false;
    }
    if (endSession && session) {
      try {
        await session.end();
      } catch (error) {
        console.warn('No se pudo cerrar la sesión WebXR:', error);
      }
    }
    if (state) {
      state.renderer.dispose();
      state.renderer.forceContextLoss?.();
      state.clonedMaterials.forEach(material => material.dispose());
    }
    document.getElementById('cameraOverlayModal')?.classList.add('hidden');
  })().finally(() => {
    webXRStopPromise = null;
  });
  return webXRStopPromise;
}

async function startWebXRHitTest({ sceneInstances, modelName, showToast } = {}) {
  if (!navigator.xr || !sceneInstances?.some(instance => instance.mesh?.visible)) {
    return false;
  }
  let supported = false;
  try {
    supported = await navigator.xr.isSessionSupported('immersive-ar');
  } catch (error) {
    console.warn('No se pudo consultar soporte WebXR:', error);
  }
  if (!supported) return false;

  await stopAllCameraViews();
  closeARViewer({ stopViews: false });
  let session;
  let renderer;
  let hitTestSource;
  const clonedMaterials = new Set();
  try {
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['anchors']
    });
    pendingXRSession = session;
    const canvas = document.getElementById('cameraOverlayCanvas');
    const modal = document.getElementById('cameraOverlayModal');
    const status = document.getElementById('cameraOverlayStatus');
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');

    const xrScene = new THREE.Scene();
    xrScene.add(new THREE.HemisphereLight(0xffffff, 0x667085, 2.1));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(3, 5, 4);
    xrScene.add(keyLight);

    const anchorRoot = new THREE.Group();
    anchorRoot.matrixAutoUpdate = false;
    anchorRoot.visible = false;
    xrScene.add(anchorRoot);

    const modelRoot = new THREE.Group();
    for (const instance of sceneInstances) {
      if (!instance.mesh?.visible) continue;
      const clone = cloneRenderable(instance.mesh);
      if (clone) modelRoot.add(clone);
    }
    modelRoot.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(modelRoot);
    if (!bounds.isEmpty()) modelRoot.position.sub(bounds.getCenter(new THREE.Vector3()));
    modelRoot.updateMatrixWorld(true);
    modelRoot.scale.setScalar(0.001);
    anchorRoot.add(modelRoot);
    modelRoot.traverse(node => {
      if (!node.isMesh || !node.material) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach(material => clonedMaterials.add(material));
    });

    const reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.06, 0.075, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x13D18D, side: THREE.DoubleSide })
    );
    reticle.matrixAutoUpdate = false;
    reticle.visible = false;
    xrScene.add(reticle);

    const viewerReferenceSpace = await session.requestReferenceSpace('viewer');
    if (pendingXRSession !== session) throw new Error('AR session stopped during startup.');
    const localReferenceSpace = await session.requestReferenceSpace('local');
    if (pendingXRSession !== session) throw new Error('AR session stopped during startup.');
    hitTestSource = await session.requestHitTestSource({ space: viewerReferenceSpace });
    await renderer.xr.setSession(session);
    if (pendingXRSession !== session) throw new Error('AR session stopped during startup.');

    let latestHit = null;
    let latestHitPoseMatrix = null;
    let anchor = null;

    const placeAnchor = async () => {
      if (!latestHit) {
        if (status) status.textContent = 'Apunta hacia una superficie antes de tocar para colocar.';
        return;
      }
      try {
        if (typeof latestHit.createAnchor === 'function') {
          anchor = await latestHit.createAnchor();
          anchorRoot.visible = true;
          reticle.visible = false;
          if (status) status.textContent = 'Modelo anclado. Camina alrededor para inspeccionarlo.';
        } else if (latestHitPoseMatrix) {
          anchorRoot.matrix.copy(latestHitPoseMatrix);
          anchorRoot.visible = true;
          reticle.visible = false;
          if (status) status.textContent = 'Modelo colocado. Camina alrededor para inspeccionarlo.';
        }
      } catch (error) {
        console.error('No se pudo crear el ancla WebXR:', error);
        showToast?.('No se pudo fijar el modelo en el espacio. Inténtalo de nuevo.', 'error');
      }
    };

    const handleSelect = () => {
      void placeAnchor();
    };
    const handleEnd = () => {
      if (webXRState?.session === session) void stopWebXR(false);
    };
    session.addEventListener('select', handleSelect);
    session.addEventListener('end', handleEnd);

    renderer.setAnimationLoop((time, frame) => {
      if (frame) {
        const hitTestResults = frame.getHitTestResults(hitTestSource);
        if (hitTestResults.length) {
          latestHit = hitTestResults[0];
          const pose = latestHit.getPose(localReferenceSpace);
          if (pose) {
            latestHitPoseMatrix = new THREE.Matrix4().fromArray(pose.transform.matrix);
            if (!anchor) {
              reticle.matrix.copy(latestHitPoseMatrix);
              reticle.visible = true;
            }
          }
        }
        if (anchor) {
          const anchorPose = frame.getPose(anchor.anchorSpace, localReferenceSpace);
          if (anchorPose) anchorRoot.matrix.fromArray(anchorPose.transform.matrix);
        }
      }
      renderer.render(xrScene, renderer.xr.getCamera());
    });

    webXRState = {
      session,
      renderer,
      hitTestSource,
      clonedMaterials,
      handleSelect,
      handleEnd
    };
    pendingXRSession = null;
    modal.classList.remove('hidden');
    if (status) status.textContent = 'Apunta hacia una mesa y toca para fijar el modelo.';
    return true;
  } catch (error) {
    if (pendingXRSession === session) pendingXRSession = null;
    hitTestSource?.cancel();
    if (session) {
      try {
        await session.end();
      } catch (sessionError) {
        console.warn('No se pudo cerrar la sesión WebXR fallida:', sessionError);
      }
    }
    renderer?.dispose();
    renderer?.forceContextLoss?.();
    clonedMaterials.forEach(material => material.dispose());
    console.error('No se pudo iniciar WebXR:', error);
    showToast?.('No se pudo iniciar AR nativo. Se abrirá la cámara en vivo.', 'info');
    return false;
  }
}

async function startArucoOverlay({ sceneInstances, modelName, showToast, stream, isCurrent = () => true } = {}) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return false;
  if (!stream) return false;
  try {
    let timeoutId;
    try {
      await Promise.race([
        ensureArucoLoaded(),
        new Promise((_, reject) => {
          timeoutId = window.setTimeout(() => reject(new Error('El detector ArUco tardó demasiado en cargar.')), 6000);
        })
      ]);
    } finally {
      window.clearTimeout(timeoutId);
    }
  } catch (error) {
    console.warn('No se pudo cargar el detector ArUco:', error);
    showToast?.('No se pudo cargar el detector ArUco. Se usará el modo de movimiento.', 'info');
    return false;
  }
  if (!isCurrent()) return false;

  let renderer;
  let processingCanvas;
  let processingContext;
  const clonedMaterials = new Set();
  try {
    const video = document.getElementById('cameraOverlayVideo');
    const canvas = document.getElementById('cameraOverlayCanvas');
    const modal = document.getElementById('cameraOverlayModal');
    const status = document.getElementById('cameraOverlayStatus');
    video.srcObject = stream;
    await video.play();

    const overlayScene = new THREE.Scene();
    overlayScene.background = null;
    const workPlaneRoot = new THREE.Group();
    workPlaneRoot.visible = false;
    const modelRoot = new THREE.Group();
    for (const instance of sceneInstances) {
      if (!instance.mesh?.visible) continue;
      const clone = cloneRenderable(instance.mesh);
      if (clone) modelRoot.add(clone);
    }
    modelRoot.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(modelRoot);
    const modelCenter = bounds.isEmpty()
      ? new THREE.Vector3()
      : bounds.getCenter(new THREE.Vector3());
    if (!bounds.isEmpty()) {
      modelRoot.children.forEach(child => child.position.sub(modelCenter));
    }
    modelRoot.position.set(0, 0, 0);
    // The marker is in the XY plane; the CAD assembly uses XZ as its base plane.
    modelRoot.rotation.x = Math.PI / 2;
    modelRoot.updateMatrixWorld(true);
    workPlaneRoot.add(modelRoot);
    overlayScene.add(workPlaneRoot);
    modelRoot.traverse(node => {
      if (!node.isMesh || !node.material) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach(material => clonedMaterials.add(material));
    });
    overlayScene.add(new THREE.HemisphereLight(0xffffff, 0x667085, 2.1));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(3, 5, 4);
    overlayScene.add(keyLight);

    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const modelSize = bounds.isEmpty() ? 100 : Math.max(...bounds.getSize(new THREE.Vector3()).toArray(), 10);
    const markerSizeMm = 120;
    const initialModelScale = THREE.MathUtils.clamp(markerSizeMm * 0.75 / modelSize, 0.1, 3);
    modelRoot.scale.setScalar(initialModelScale);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 5000);
    camera.position.set(0, 0, 0);
    camera.lookAt(0, 0, -1);

    processingCanvas = document.createElement('canvas');
    processingContext = processingCanvas.getContext('2d', { willReadFrequently: true });
    if (!processingContext) throw new Error('No se pudo crear el canvas de detección ArUco.');
    let posit = null;
    let lastDetectedAt = 0;

    const resize = () => {
      const width = Math.max(1, modal.clientWidth);
      const height = Math.max(1, modal.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const portrait = height > width;
      const targetWidth = portrait ? 240 : 320;
      const targetHeight = portrait ? 320 : 240;
      if (processingCanvas.width !== targetWidth || processingCanvas.height !== targetHeight) {
        processingCanvas.width = targetWidth;
        processingCanvas.height = targetHeight;
      }
      const focalLength = targetHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      posit = new window.POS.Posit(markerSizeMm, focalLength);
    };

    const detector = new window.AR.Detector();
    const pointerControls = attachOverlayPointers(canvas, modelRoot, null, initialModelScale);
    let lastDetectionTime = 0;
    let markerDetected = false;

    const applyPose = pose => {
      const rotation = pose.bestRotation;
      const translation = pose.bestTranslation;
      workPlaneRoot.position.set(translation[0], translation[1], -translation[2]);
      workPlaneRoot.rotation.set(
        -Math.asin(-rotation[1][2]),
        -Math.atan2(rotation[0][2], rotation[2][2]),
        Math.atan2(rotation[1][0], rotation[1][1]),
        'YXZ'
      );
      workPlaneRoot.updateMatrixWorld(true);
    };

    const detectMarker = () => {
      if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
      const sourceAspect = video.videoWidth / video.videoHeight;
      const targetAspect = processingCanvas.width / processingCanvas.height;
      let sourceX = 0;
      let sourceY = 0;
      let sourceWidth = video.videoWidth;
      let sourceHeight = video.videoHeight;
      if (sourceAspect > targetAspect) {
        sourceWidth = video.videoHeight * targetAspect;
        sourceX = (video.videoWidth - sourceWidth) / 2;
      } else {
        sourceHeight = video.videoWidth / targetAspect;
        sourceY = (video.videoHeight - sourceHeight) / 2;
      }
      processingContext.drawImage(
        video,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        processingCanvas.width,
        processingCanvas.height
      );
      const imageData = processingContext.getImageData(0, 0, processingCanvas.width, processingCanvas.height);
      const markers = detector.detect(imageData);
      const marker = markers.find(item => item.id === 0);
      if (!marker) {
        if (markerDetected && status) {
          const elapsed = performance.now() - lastDetectedAt;
          status.textContent = elapsed > 15000
            ? 'Marcador fuera de vista. Se conserva la última pose; vuelve a mostrarlo para recuperar el seguimiento.'
            : 'Marcador temporalmente fuera de vista. Conservando la última pose.';
        }
        return;
      }
      lastDetectedAt = performance.now();
      const corners = marker.corners.map(corner => ({
        x: corner.x - processingCanvas.width / 2,
        y: processingCanvas.height / 2 - corner.y
      }));
      const pose = posit?.pose(corners);
      if (pose?.bestRotation && pose?.bestTranslation) {
        applyPose(pose);
        workPlaneRoot.visible = true;
        markerDetected = true;
        if (status) status.textContent = 'Marcador detectado. Modelo fijado sobre el plano de trabajo.';
      }
    };

    const frame = time => {
      if (!cameraOverlay) return;
      cameraOverlay.frameId = requestAnimationFrame(frame);
      if (time - lastDetectionTime >= 120) {
        lastDetectionTime = time;
        detectMarker();
      }
      renderer.render(overlayScene, camera);
    };

    cameraOverlay = {
      stream,
      renderer,
      resize,
      frameId: 0,
      scene: overlayScene,
      modelName,
      processingCanvas,
      clonedMaterials,
      pointerCleanup: pointerControls.cleanup,
      video,
      resetOrientation: () => {
        pointerControls.resetScale();
        workPlaneRoot.position.set(0, 0, 0);
        workPlaneRoot.rotation.set(0, 0, 0);
      }
    };
    modal.classList.remove('hidden');
    closeARViewer({ stopViews: false });
    if (status) status.textContent = 'Busca el marcador ArUco impreso al 100%. La última pose se conserva si el marcador desaparece.';
    resize();
    window.addEventListener('resize', resize);
    frame(performance.now());
    return true;
  } catch (error) {
    renderer?.dispose();
    renderer?.forceContextLoss?.();
    clonedMaterials.forEach(material => material.dispose());
    console.error('No se pudo iniciar el modo ArUco:', error);
    showToast?.('No se pudo iniciar el modo ArUco. Se usará el modo de movimiento.', 'info');
    return false;
  }
}

function stopCameraOverlay({ invalidate = true } = {}) {
  if (invalidate) cameraStartGeneration += 1;
  if (cameraStopPromise) return cameraStopPromise;
  const overlay = cameraOverlay;
  cameraOverlay = null;
  const streams = new Set([pendingCameraStream, overlay?.stream].filter(Boolean));
  pendingCameraStream = null;
  const video = document.getElementById('cameraOverlayVideo');
  if (video) {
    video.pause();
    video.srcObject = null;
  }
  streams.forEach(stream => stream.getTracks().forEach(track => {
    try { track.stop(); } catch (error) { console.warn('Could not stop a camera track:', error); }
  }));
  if (overlay) {
    try {
      cancelAnimationFrame(overlay.frameId);
      window.removeEventListener('resize', overlay.resize);
      if (overlay.orientationHandler) {
        window.removeEventListener('deviceorientation', overlay.orientationHandler, true);
      }
      overlay.pointerCleanup?.();
      overlay.controls?.dispose();
      overlay.renderer.dispose();
      overlay.renderer.forceContextLoss?.();
      if (overlay.processingCanvas) {
        overlay.processingCanvas.width = 0;
        overlay.processingCanvas.height = 0;
      }
      overlay.clonedMaterials.forEach(material => material.dispose());
    } catch (error) {
      console.warn('No se pudo liberar por completo la vista de cámara:', error);
    }
  }
  document.getElementById('cameraOverlayModal')?.classList.add('hidden');
  const startButton = document.getElementById('btnStartAR');
  if (startButton) startButton.disabled = false;
  cameraStopPromise = (async () => {
    if (streams.size > 0) await new Promise(resolve => window.setTimeout(resolve, 400));
  })().finally(() => {
    cameraStopPromise = null;
  });
  return cameraStopPromise;
}

async function releasePendingCameraAcquisition() {
  const request = cameraAcquirePromise;
  if (!request) return;
  const result = await request;
  if (cameraAcquirePromise === request) cameraAcquirePromise = null;
  if (!result?.stream) return;
  const video = document.getElementById('cameraOverlayVideo');
  if (video?.srcObject === result.stream) {
    video.pause();
    video.srcObject = null;
  }
  result.stream.getTracks().forEach(track => track.stop());
  await new Promise(resolve => window.setTimeout(resolve, 400));
}

async function cleanupARSession({ invalidate = true } = {}) {
  await stopCameraOverlay({ invalidate });
  await releasePendingCameraAcquisition();
  await stopWebXR();
  const video = document.getElementById('cameraOverlayVideo');
  if (video) {
    video.pause();
    video.srcObject = null;
    video.removeAttribute('src');
    video.load();
  }
  // WebGL contexts cannot reliably be reused after forceContextLoss().
  // ArUco and WebXR share this canvas, so give the next session a fresh one.
  const canvas = document.getElementById('cameraOverlayCanvas');
  if (canvas?.parentNode) {
    const freshCanvas = canvas.cloneNode(false);
    freshCanvas.width = 300;
    freshCanvas.height = 150;
    canvas.replaceWith(freshCanvas);
  }
}

const stopAllCameraViews = options => cleanupARSession(options);

async function startCameraOverlay({ sceneInstances, activeCamera, modelName, showToast } = {}) {
  if (!sceneInstances?.some(instance => instance.mesh?.visible)) {
    showToast?.('Agrega al menos una pieza visible para abrir la cámara superpuesta.', 'info');
    return;
  }
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    showToast?.('La cámara requiere HTTPS y permiso del navegador. Abre TK K’nex Studio desde una conexión segura.', 'error');
    return;
  }

  const button = document.getElementById('btnStartAR');
  if (button) button.disabled = true;
  // Ask for the stream immediately from the tap. Some mobile browsers drop
  // camera activation after awaiting WebXR or loading the ArUco scripts.
  const arStatus = document.getElementById('arViewerStatus');
  if (arStatus) arStatus.textContent = 'Solicitando acceso a la cámara del teléfono…';
  const startGeneration = ++cameraStartGeneration;
  // Fully release both possible camera owners before asking Android for a
  // new stream. WebXR and getUserMedia can otherwise race and leave the
  // camera unavailable until the page is reloaded.
  await cleanupARSession({ invalidate: false });
  if (/Android/i.test(navigator.userAgent)) {
    await new Promise(resolve => window.setTimeout(resolve, 150));
  }
  if (startGeneration !== cameraStartGeneration) return;
  if (button) button.disabled = true;
  const requestStream = constraints => navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
  const streamRequest = requestStream({
    facingMode: { ideal: 'environment' },
    width: { ideal: 640 },
    height: { ideal: 480 },
    frameRate: { ideal: 24, max: 30 }
  }).catch(async firstError => {
    const retryable = new Set(['AbortError', 'NotReadableError', 'OverconstrainedError', 'ConstraintNotSatisfiedError', 'TrackStartError']);
    if (startGeneration !== cameraStartGeneration || !retryable.has(firstError?.name)) throw firstError;
    await new Promise(resolve => window.setTimeout(resolve, 350));
    if (startGeneration !== cameraStartGeneration) throw firstError;
    try {
      return await requestStream({ facingMode: { ideal: 'environment' } });
    } catch (secondError) {
      if (startGeneration !== cameraStartGeneration || !retryable.has(secondError?.name)) throw secondError;
      await new Promise(resolve => window.setTimeout(resolve, 700));
      if (startGeneration !== cameraStartGeneration) throw secondError;
      return requestStream({ facingMode: { ideal: 'environment' }, width: { ideal: 320 }, height: { ideal: 240 } });
    }
  }).then(stream => ({ stream }), error => ({ error }));
  cameraAcquirePromise = streamRequest;
  const cameraResult = await streamRequest;
  if (cameraAcquirePromise === streamRequest) cameraAcquirePromise = null;
  if (startGeneration !== cameraStartGeneration) {
    cameraResult.stream?.getTracks().forEach(track => track.stop());
    return;
  }
  if (cameraResult.error) {
    const error = cameraResult.error;
    console.warn('No se pudo volver a abrir la cámara:', error);
    const message = error?.name === 'NotAllowedError'
      ? 'Permite el acceso a la cámara para abrir la vista en vivo.'
      : error?.name === 'NotFoundError'
        ? 'No se encontró una cámara disponible en este dispositivo.'
        : ['NotReadableError', 'AbortError', 'TrackStartError'].includes(error?.name)
          ? 'El teléfono todavía mantiene la cámara ocupada. Espera unos segundos, cierra otras apps que la usen e inténtalo otra vez.'
          : 'No se pudo abrir la cámara. Revisa los permisos del navegador e inténtalo de nuevo.';
    const status = document.getElementById('arViewerStatus');
    if (status) status.textContent = message;
    showToast?.(message, 'error');
    if (button) button.disabled = false;
    return;
  }
  const stream = cameraResult.stream;
  pendingCameraStream = stream;
  const liveVideo = document.getElementById('cameraOverlayVideo');
  const liveModal = document.getElementById('cameraOverlayModal');
  const liveStatus = document.getElementById('cameraOverlayStatus');
  try {
    liveVideo.srcObject = stream;
    await liveVideo.play();
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    liveVideo.pause();
    liveVideo.srcObject = null;
    if (pendingCameraStream === stream) pendingCameraStream = null;
    if (startGeneration !== cameraStartGeneration) return;
    const message = error?.name === 'NotAllowedError'
      ? 'El navegador bloqueó la reproducción de la cámara. Revisa los permisos del sitio.'
      : 'Se obtuvo permiso, pero no se pudo mostrar el video de la cámara.';
    if (arStatus) arStatus.textContent = message;
    showToast?.(message, 'error');
    if (button) button.disabled = false;
    return;
  }
  liveModal?.classList.remove('hidden');
  closeARViewer({ stopViews: false });
  if (liveStatus) liveStatus.textContent = 'Cámara en vivo. Preparando el detector ArUco…';
  const arucoStarted = await startArucoOverlay({
    sceneInstances, activeCamera, modelName, showToast, stream,
    isCurrent: () => startGeneration === cameraStartGeneration
  });
  if (startGeneration !== cameraStartGeneration) {
    if (cameraOverlay?.stream === stream) await stopCameraOverlay();
    else stream.getTracks().forEach(track => track.stop());
    return;
  }
  if (arucoStarted) {
    if (pendingCameraStream === stream) pendingCameraStream = null;
    if (button) button.disabled = false;
    return;
  }
  if (!stream.getTracks().some(track => track.readyState === 'live')) {
    if (button) button.disabled = false;
    return;
  }
  const orientationAllowed = await requestDeviceOrientationPermission();
  if (startGeneration !== cameraStartGeneration) return;
  if (!stream.getTracks().some(track => track.readyState === 'live')) {
    if (button) button.disabled = false;
    return;
  }
  let renderer;
  const clonedMaterials = new Set();
  try {
    const video = document.getElementById('cameraOverlayVideo');
    const canvas = document.getElementById('cameraOverlayCanvas');
    const modal = document.getElementById('cameraOverlayModal');
    const status = document.getElementById('cameraOverlayStatus');
    video.srcObject = stream;
    await video.play();

    const overlayScene = new THREE.Scene();
    overlayScene.background = null;
    const pivotGroup = new THREE.Group();
    const modelRoot = new THREE.Group();
    for (const instance of sceneInstances) {
      if (!instance.mesh?.visible) continue;
      const clone = cloneRenderable(instance.mesh);
      if (clone) modelRoot.add(clone);
    }
    modelRoot.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(modelRoot);
    if (!bounds.isEmpty()) modelRoot.position.sub(bounds.getCenter(new THREE.Vector3()));
    modelRoot.updateMatrixWorld(true);
    pivotGroup.add(modelRoot);
    overlayScene.add(pivotGroup);
    modelRoot.traverse(node => {
      if (!node.isMesh || !node.material) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach(material => clonedMaterials.add(material));
    });
    overlayScene.add(new THREE.HemisphereLight(0xffffff, 0x667085, 2.1));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(3, 5, 4);
    overlayScene.add(keyLight);

    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const modelSize = bounds.isEmpty() ? 100 : Math.max(...bounds.getSize(new THREE.Vector3()).toArray(), 10);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, modelSize * 100);
    camera.up.set(0, 1, 0);
    camera.position.set(0, 0, modelSize * 2.4);
    camera.lookAt(0, 0, 0);

    const resize = () => {
      const width = Math.max(1, modal.clientWidth);
      const height = Math.max(1, modal.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    modal.classList.remove('hidden');
    closeARViewer({ stopViews: false });
    const orientation = orientationAllowed
      ? attachDeviceOrientation(status)
      : null;
    const pointerControls = attachOverlayPointers(canvas, modelRoot, orientation);
    const resetOrientation = () => {
      orientation?.reset();
      pointerControls.resetScale();
    };
    if (status) {
      status.textContent = orientation
        ? 'Movimiento listo: inclina o gira el teléfono para rodear el armado.'
        : 'Movimiento no disponible. Usa un dedo para centrar y dos dedos para acercar.';
    }
    const frame = () => {
      if (!cameraOverlay) return;
      cameraOverlay.frameId = requestAnimationFrame(frame);
      if (orientation) camera.quaternion.slerp(orientation.target, 0.16);
      renderer.render(overlayScene, camera);
    };
    cameraOverlay = {
      stream,
      renderer,
      resize,
      frameId: 0,
      scene: overlayScene,
      modelName,
      clonedMaterials,
      orientationHandler: orientation?.handler || null,
      pointerCleanup: pointerControls.cleanup,
      resetOrientation
    };
    if (pendingCameraStream === stream) pendingCameraStream = null;
    stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
      if (cameraOverlay?.stream === stream) stopCameraOverlay();
    }, { once: true }));
    resize();
    window.addEventListener('resize', resize);
    frame();
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    if (pendingCameraStream === stream) pendingCameraStream = null;
    renderer?.dispose();
    renderer?.forceContextLoss?.();
    const video = document.getElementById('cameraOverlayVideo');
    if (video) {
      video.pause();
      video.srcObject = null;
    }
    document.getElementById('cameraOverlayModal')?.classList.add('hidden');
    clonedMaterials.forEach(material => material.dispose());
    console.error('No se pudo iniciar la cámara superpuesta:', error);
    const message = error?.name === 'NotAllowedError'
      ? 'Permite el acceso a la cámara para usar Cámara en Vivo.'
      : 'No se pudo iniciar la cámara. Comprueba los permisos y que otra aplicación no la esté usando.';
    const status = document.getElementById('arViewerStatus');
    if (status) status.textContent = message;
    showToast?.(message, 'error');
  } finally {
    if (button) button.disabled = false;
  }
}

export async function openUniversalArView(sceneInstances, activeCamera, modelName, { showToast } = {}) {
  universalARArgs = { sceneInstances, activeCamera, modelName, showToast };
  fallbackRequested = false;
  await openARViewer({ state: { sceneInstances, activeModelName: modelName }, THREE, showToast, activeCamera });
}

function setARPreviewExpanded(expanded) {
  const modal = document.getElementById('arViewerModal');
  if (!modal) return;
  const section = modal.querySelector('section');
  const viewer = document.getElementById('arModelViewer');
  const elements = [modal, section, viewer].filter(Boolean);
  modal.classList.toggle('ar-viewer-expanded', expanded);
  document.body.classList.toggle('ar-viewer-expanded', expanded);
  if (expanded) {
    elements.forEach(element => {
      if (element.dataset.arPreviewStyleSaved) return;
      element.dataset.arPreviewOriginalStyle = element.getAttribute('style') || '';
      element.dataset.arPreviewStyleSaved = 'true';
    });
    Object.entries({ position: 'fixed', inset: '0', width: '100vw', height: '100vh', 'z-index': '2147483647', padding: '0', background: 'var(--ar-viewer-bg)', display: 'flex' })
      .forEach(([property, value]) => modal.style.setProperty(property, value, 'important'));
    Object.entries({ width: '100vw', 'max-width': 'none', height: '100vh', border: '0', 'border-radius': '0', background: 'var(--ar-viewer-bg)', 'box-shadow': 'none' })
      .forEach(([property, value]) => section?.style.setProperty(property, value, 'important'));
    viewer?.style.setProperty('height', '100vh', 'important');
    viewer?.style.setProperty('width', '100vw', 'important');
    document.getElementById('btnToggleARFullscreenFooter')?.setAttribute('aria-pressed', 'true');
  } else {
    elements.forEach(element => {
      if (!element.dataset.arPreviewStyleSaved) return;
      const originalStyle = element.dataset.arPreviewOriginalStyle;
      if (originalStyle) element.setAttribute('style', originalStyle);
      else element.removeAttribute('style');
      delete element.dataset.arPreviewOriginalStyle;
      delete element.dataset.arPreviewStyleSaved;
    });
    document.getElementById('btnToggleARFullscreenFooter')?.setAttribute('aria-pressed', 'false');
  }
  if (!expanded && document.fullscreenElement === modal) {
    document.exitFullscreen?.().catch(() => {});
  }
}

export function closeARViewer({ stopViews = true } = {}) {
  const cleanupPromise = stopViews ? cleanupARSession() : Promise.resolve();
  const modal = document.getElementById('arViewerModal');
  const modelViewer = document.getElementById('arModelViewer');
  setARPreviewExpanded(false);
  modal?.classList.add('hidden');
  if (modelViewer) modelViewer.removeAttribute('src');
  if (currentGlbUrl) URL.revokeObjectURL(currentGlbUrl);
  currentGlbUrl = null;
  return cleanupPromise;
}

async function takeCameraOverlayPhoto(showToast) {
  if (!cameraOverlay) return;
  const video = document.getElementById('cameraOverlayVideo');
  const glCanvas = document.getElementById('cameraOverlayCanvas');
  const width = glCanvas.width || video.videoWidth;
  const height = glCanvas.height || video.videoHeight;
  const photoCanvas = document.createElement('canvas');
  photoCanvas.width = width;
  photoCanvas.height = height;
  const context = photoCanvas.getContext('2d');
  if (!context || !video.videoWidth || !video.videoHeight) {
    showToast?.('La cámara todavía no está lista para tomar la foto.', 'info');
    return;
  }
  const coverScale = Math.max(width / video.videoWidth, height / video.videoHeight);
  const sourceWidth = width / coverScale;
  const sourceHeight = height / coverScale;
  context.drawImage(video, (video.videoWidth - sourceWidth) / 2, (video.videoHeight - sourceHeight) / 2, sourceWidth, sourceHeight, 0, 0, width, height);
  context.drawImage(glCanvas, 0, 0, width, height);
  const blob = await new Promise(resolve => photoCanvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    showToast?.('No se pudo generar la captura.', 'error');
    return;
  }
  const safeName = (cameraOverlay.modelName || 'armado-knex').trim().replace(/[^\w-]+/g, '_');
  await shareOrDownloadFile({
    blob,
    fileName: `${safeName}-camara-${new Date().toISOString().replace(/[:.]/g, '-')}.png`,
    title: cameraOverlay.modelName || 'Armado K’nex',
    text: 'Captura de TK K’nex Studio'
  });
}

function makeExportScene(THREE, instances) {
  const exportScene = new THREE.Scene();

  for (const instance of instances) {
    if (!instance.mesh?.visible) continue;
    // CAD meshes keep a back-reference to their instance in userData. Three.js
    // serializes userData while cloning, so clone only the renderable mesh data.
    // Edges and editor helpers are children and are intentionally excluded.
    const source = instance.mesh;
    const clone = new THREE.Mesh(source.geometry, source.material);
    clone.name = source.name;
    clone.position.copy(source.position);
    clone.quaternion.copy(source.quaternion);
    clone.scale.copy(source.scale);
    clone.visible = source.visible;
    clone.matrixAutoUpdate = source.matrixAutoUpdate;
    if (!clone.matrixAutoUpdate) clone.matrix.copy(source.matrix);
    exportScene.add(clone);
  }

  // La escena está modelada en milímetros; glTF/AR utiliza metros.
  exportScene.scale.set(0.001, 0.001, 0.001);
  return exportScene;
}

export async function openARViewer({ state, THREE, showToast, activeCamera }) {
  const visibleInstances = (state.sceneInstances || []).filter(instance => instance.mesh?.visible);
  if (visibleInstances.length === 0) {
    showToast('Agrega al menos una pieza visible para verla en AR.', 'info');
    return;
  }

  universalARArgs = {
    sceneInstances: state.sceneInstances,
    activeCamera,
    modelName: state.activeModelName,
    showToast
  };
  fallbackRequested = false;

  const button = document.getElementById('btnViewAR');
  if (button) button.disabled = true;
  try {
    await ensureModelViewerLoaded();
    const exportScene = makeExportScene(THREE, visibleInstances);
    const arrayBuffer = await new GLTFExporter().parseAsync(exportScene, { binary: true, onlyVisible: true });
    const glbBlob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });

    if (currentGlbUrl) URL.revokeObjectURL(currentGlbUrl);
    currentGlbUrl = URL.createObjectURL(glbBlob);
    currentFileName = `${(state.activeModelName || 'armado-knex').trim().replace(/[^\w-]+/g, '_')}.glb`;

    const viewer = document.getElementById('arModelViewer');
    viewer.src = currentGlbUrl;
    document.getElementById('arViewerModal')?.classList.remove('hidden');
  } catch (error) {
    console.error('No se pudo exportar el armado para AR:', error);
    showToast('No se pudo preparar el modelo para realidad aumentada.', 'error');
  } finally {
    if (button) button.disabled = false;
  }
}

export function initARViewerControls() {
  window.addEventListener('tk:model-opened', () => {
    closeARViewer({ stopViews: false });
    void stopAllCameraViews();
  });
  const viewer = document.getElementById('arModelViewer');
  const status = document.getElementById('arViewerStatus');
  viewer?.addEventListener('load', () => {
    if (status) status.textContent = viewer.canActivateAR
      ? 'Modelo listo. En AR, mueve el teléfono despacio sobre una mesa bien iluminada y con textura; toca cuando aparezca el indicador.'
      : 'El modelo cargó. Para abrir AR necesitas un teléfono compatible, un navegador compatible y una conexión HTTPS.';
  });
  viewer?.addEventListener('error', event => {
    console.error('No se pudo cargar el modelo en el visor AR:', event.detail);
    if (status) status.textContent = 'No se pudo cargar el modelo para AR. Cierra esta ventana e inténtalo de nuevo.';
  });
  viewer?.addEventListener('ar-status', event => {
    if (!status) return;
    if (event.detail.status === 'failed') {
      status.textContent = 'El dispositivo no pudo iniciar AR. Revisa permisos de cámara y compatibilidad del navegador.';
      if (!fallbackRequested && universalARArgs) {
        fallbackRequested = true;
        void startCameraOverlay(universalARArgs);
      }
    } else if (event.detail.status === 'session-started') {
      status.textContent = 'Buscando una superficie horizontal. Mueve el teléfono despacio sobre la mesa; tócala cuando aparezca el indicador.';
    } else if (event.detail.status === 'object-placed') {
      status.textContent = 'Armado colocado. Puedes moverte alrededor para verlo desde distintos ángulos.';
    }
  });
  viewer?.addEventListener('ar-tracking', event => {
    if (event.detail.status === 'not-tracking' && status) {
      status.textContent = 'No se detecta bien el entorno. Ilumina la mesa y mueve el teléfono lentamente para ayudar al seguimiento.';
    }
  });
  document.getElementById('btnCloseARViewerFooter')?.addEventListener('click', closeARViewer);
  document.getElementById('btnCloseCameraOverlay')?.addEventListener('click', () => {
    void stopAllCameraViews();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void stopAllCameraViews();
  });
  window.addEventListener('pagehide', () => { void stopAllCameraViews(); });
  const resetCameraOverlayMotion = document.getElementById('btnResetCameraOverlayMotion');
  if (resetCameraOverlayMotion) resetCameraOverlayMotion.textContent = 'Recentrar modelo';
  resetCameraOverlayMotion?.addEventListener('click', () => {
    cameraOverlay?.resetOrientation?.();
  });
  document.getElementById('btnTakeCameraOverlayPhoto')?.addEventListener('click', () => {
    void takeCameraOverlayPhoto(universalARArgs?.showToast);
  });
  const toggleFullscreen = async () => {
    const modal = document.getElementById('arViewerModal');
    if (!modal) return;
    const expanded = !modal.classList.contains('ar-viewer-expanded');
    setARPreviewExpanded(expanded);
    if (expanded && modal.requestFullscreen) {
      try {
        await modal.requestFullscreen();
      } catch {
        // The document-level fullscreen layout remains active as a fallback.
      }
    }
  };
  document.getElementById('btnToggleARFullscreenFooter')?.addEventListener('click', toggleFullscreen);
  document.getElementById('btnExitARFullscreen')?.addEventListener('click', () => setARPreviewExpanded(false));
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) setARPreviewExpanded(false);
  });
  document.getElementById('arViewerModal')?.addEventListener('click', event => {
    if (event.target.id === 'arViewerModal') closeARViewer();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.getElementById('arViewerModal')?.classList.contains('hidden')) {
      const modal = document.getElementById('arViewerModal');
      if (modal?.classList.contains('ar-viewer-expanded')) setARPreviewExpanded(false);
      else closeARViewer();
    }
  });
  document.getElementById('btnStartAR')?.addEventListener('click', async () => {
    const viewer = document.getElementById('arModelViewer');
    const status = document.getElementById('arViewerStatus');
    if (!viewer) return;
    const openCameraFallback = () => {
      fallbackRequested = true;
      void startCameraOverlay(universalARArgs);
    };
    if (!viewer.canActivateAR) {
      const message = 'AR nativo no disponible. Abriendo cámara en vivo…';
      console.warn(message);
      if (status) status.textContent = message;
      openCameraFallback();
      return;
    }
    if (!navigator.xr) {
      openCameraFallback();
      return;
    }
    let immersiveARSupported = false;
    try {
      immersiveARSupported = await navigator.xr.isSessionSupported('immersive-ar');
    } catch (error) {
      console.warn('No se pudo comprobar soporte AR del dispositivo:', error);
    }
    if (!immersiveARSupported) {
      openCameraFallback();
      return;
    }
    if (await startWebXRHitTest(universalARArgs)) return;
    if (status) status.textContent = 'AR nativo no pudo iniciar. Abriendo cámara en vivo…';
    openCameraFallback();
  });
  document.getElementById('btnDownloadARGlb')?.addEventListener('click', () => {
    if (!currentGlbUrl) return;
    const link = document.createElement('a');
    link.href = currentGlbUrl;
    link.download = currentFileName;
    link.click();
  });
  document.getElementById('btnDownloadArucoPdf')?.addEventListener('click', downloadArucoMarkerPdf);
}
