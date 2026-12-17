import * as THREE from 'three';
import { MATE_TYPES, createMateRecord, solveMateSet } from './mates.js';
import { createAppInitializer } from './app-init.js';
import { createModelManagementController } from './model-management.js';
import { createCatalogController } from './catalog.js';
import { createPersistenceController } from './persistence.js';
import { createTools3DController } from './tools-3d.js';
import { createInterfaceController } from './interface.js';
import { createExportController } from './export.js';
import { createQrShareController } from './qr-share.js?v=7';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { importLaserDrawing, geometryFromStoredData, createLaserMaterialOptions } from './laser-import.js';
import { KNEX_COLORS, PRELOADED_PARTS, KID_KNEX_PARTS } from './catalog-data.js';
import { createGreenConnectorGeometry, createGrey45ConnectorGeometry, createWhite8WayConnectorGeometry, createMediumGearGeometry, createSmallGearGeometry, createBlueRodGeometry, createM3PhillipsScrewGeometry } from './geometry-factories.js';
import { db } from './storage/catalog-db.js';
import { state, persistActiveModelId, clearActiveModelSession, getRequestedActiveModelId } from './state.js';
import { initMobileAndPwaSupport, shareOrDownloadFile } from './mobile-pwa.js?v=51';
import { closeARViewer, initARViewerControls, openARViewer } from './ar-viewer.js?v=14';
import { createManualBuilderController } from './manual-builder.js';
import { createKnexSnapSystem } from './knex-snap.js';
import { initI18n, translateText } from './i18n.js?v=35';
import { createCloudSyncController } from './cloud-sync.js';

let catalogController, persistenceController, tools3DController, interfaceController, exportController, modelManagementController, cloudSyncController, qrShareController;

    function serializeSceneData() { return persistenceController.serializeSceneData(); }
    function loadSceneData(...args) { return persistenceController.loadSceneData(...args); }
    function pushHistorySnapshot(...args) { return persistenceController.pushHistorySnapshot(...args); }
    function updateUndoRedoButtons(...args) { return persistenceController.updateUndoRedoButtons(...args); }
    function undoAction(...args) { return persistenceController.undoAction(...args); }
    function redoAction(...args) { return persistenceController.redoAction(...args); }

    function renderCatalogUI(...args) {
      const result = catalogController.renderCatalogUI(...args);
      interfaceController?.updateLobbyCatalogCount?.(state.partsCatalog.length);
      return result;
    }
    function setupCatalogPreviews(...args) { return catalogController.setupCatalogPreviews(...args); }
    function ensureCatalogPreviewRenderer(...args) { return catalogController.ensureCatalogPreviewRenderer(...args); }
    function drawPartPreview(...args) { return catalogController.drawPartPreview(...args); }
    function refreshCatalogPreviews(...args) { return catalogController.refreshCatalogPreviews(...args); }
    function drawPartPreviewFallback(...args) { return catalogController.drawPartPreviewFallback(...args); }

    // =========================================================================
    // 4. ESTADO GLOBAL DE LA APLICACIÓN
    // =========================================================================
    // El estado compartido vive en ./state.js.

    // =========================================================================
    // 5. ESCENA THREE.JS, CÁMARAS, LUCES, VIEWCUBE Y CONTROLES CAD
    // =========================================================================
    const viewport = document.getElementById('viewportContainer');
    const scene = new THREE.Scene();

    const frustumSize = 220;
    const aspect = viewport.clientWidth / Math.max(viewport.clientHeight, 1);
    const orthoCamera = new THREE.OrthographicCamera(
      (frustumSize * aspect) / -2,
      (frustumSize * aspect) / 2,
      frustumSize / 2,
      frustumSize / -2,
      0.1,
      4000
    );
    const perspCamera = new THREE.PerspectiveCamera(42, aspect, 0.1, 4000);
    let activeCamera = orthoCamera;

    let auxiliaryRenderer = null;
    function getAuxiliaryRenderer(width, height) {
      if (!auxiliaryRenderer) {
        auxiliaryRenderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        auxiliaryRenderer.setPixelRatio(1);
      }
      auxiliaryRenderer.setSize(width, height);
      return auxiliaryRenderer;
    }

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(viewport.clientWidth, viewport.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = 'none';
    viewport.appendChild(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      showToast('El visor 3D se pausó. Esperando a que el navegador lo recupere…', 'warning');
    }, false);
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      onWindowResize();
      showToast('El visor 3D se recuperó.', 'success');
    }, false);

    // Iluminación estudio CAD
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xffffff, 0.95);
    dirLight1.position.set(140, 240, 160);
    dirLight1.castShadow = true;
    dirLight1.shadow.mapSize.width = 2048;
    dirLight1.shadow.mapSize.height = 2048;
    dirLight1.shadow.camera.near = 10;
    dirLight1.shadow.camera.far = 900;
    const dShadow = 220;
    dirLight1.shadow.camera.left = -dShadow;
    dirLight1.shadow.camera.right = dShadow;
    dirLight1.shadow.camera.top = dShadow;
    dirLight1.shadow.camera.bottom = -dShadow;
    dirLight1.shadow.bias = -0.0005;
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xa5b4fc, 0.35);
    dirLight2.position.set(-160, 120, -140);
    scene.add(dirLight2);

    // Plano receptor de sombras y rejilla
    const shadowPlaneMat = new THREE.ShadowMaterial({ opacity: 0.22 });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.02;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    let gridHelper = null;
    let subGridHelper = null;
    function rebuildSceneGrid() {
      [gridHelper, subGridHelper].forEach(helper => {
        if (!helper) return;
        scene.remove(helper);
        helper.geometry.dispose();
        if (Array.isArray(helper.material)) helper.material.forEach(material => material.dispose());
        else helper.material.dispose();
      });
      const isDark = state.theme === 'dark';
      const mainColor = isDark ? 0x454f63 : 0x94a3b8;
      const subColor = isDark ? 0x313846 : 0xcbd5e1;
      gridHelper = new THREE.GridHelper(600, 30, mainColor, mainColor);
      subGridHelper = new THREE.GridHelper(600, 120, subColor, subColor);
      subGridHelper.position.y = -0.01;
      const showGrid = document.getElementById('chkLayerGrid')?.checked ?? true;
      gridHelper.visible = showGrid;
      subGridHelper.visible = showGrid;
      scene.add(subGridHelper);
      scene.add(gridHelper);
    }
    rebuildSceneGrid();

    // Controles de Órbita y Transformación
    const orbitControls = new OrbitControls(activeCamera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.08;
    orbitControls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    orbitControls.zoomToCursor = true;
    // Límites de zoom: evitan meterse dentro de una pieza y ver todo de un color
    orbitControls.minZoom = 0.2;
    orbitControls.maxZoom = 12;
    orbitControls.minDistance = 20;
    orbitControls.maxDistance = 2000;
    orbitControls.screenSpacePanning = true;

    function updateOrbitMouseMapping() {
      if (state.spaceKeyPressed) {
        orbitControls.mouseButtons = {
          LEFT: THREE.MOUSE.PAN,
          MIDDLE: THREE.MOUSE.PAN,
          RIGHT: THREE.MOUSE.ROTATE
        };
      } else if (state.transformMode === 'orbit') {
        orbitControls.mouseButtons = {
          LEFT: THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.PAN,
          RIGHT: THREE.MOUSE.ROTATE
        };
      } else {
        orbitControls.mouseButtons = {
          LEFT: null,
          MIDDLE: THREE.MOUSE.PAN,
          RIGHT: THREE.MOUSE.ROTATE
        };
      }
    }
    updateOrbitMouseMapping();

    const transformControls = new TransformControls(activeCamera, renderer.domElement);
    transformControls.setSize(0.85);
    scene.add(transformControls);
    scene.add(state.gizmoProxy);
    scene.add(state.portEditor.markersGroup);

    const joinPortMarkersGroup = new THREE.Group();
    joinPortMarkersGroup.name = 'joinPortMarkers';
    scene.add(joinPortMarkersGroup);
    const joinPortMarkerGeometry = new THREE.SphereGeometry(4.6, 16, 12);

    // Guías visuales de encaje magnético
    const snapIndicatorRing = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 4.6, 28),
      new THREE.MeshBasicMaterial({ color: 0x13D18D, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false })
    );
    snapIndicatorRing.visible = false;
    scene.add(snapIndicatorRing);

    const snapConnectorLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0x13D18D, transparent: true, opacity: 0.85, depthTest: false })
    );
    snapConnectorLine.visible = false;
    scene.add(snapConnectorLine);

    const elevationDropLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({ color: 0x567DF6, dashSize: 2, gapSize: 1.5, transparent: true, opacity: 0.7 })
    );
    elevationDropLine.visible = false;
    scene.add(elevationDropLine);

    transformControls.addEventListener('dragging-changed', (e) => {
      orbitControls.enabled = !e.value;
      if (e.value && state.selectedInstance) {
        state.gizmoIndependent = state.altModifierPressed;
        state.gizmoIndependentReleased = false;
        state.gizmoProxyLastPos.copy(state.gizmoProxy.position);
        state.gizmoProxyLastQuat.copy(state.gizmoProxy.quaternion);
      } else if (!e.value && state.selectedInstance) {
        pushHistorySnapshot();
        scheduleAutoSave();
        state.gizmoIndependent = false;
        state.gizmoIndependentReleased = false;
      }
    });

    transformControls.addEventListener('objectChange', () => {
      if (!state.selectedInstance) return;
      state.anchoredFlexibleRodsDirty = true;
      if (state.altModifierPressed) state.gizmoIndependent = true;
      const members = state.gizmoIndependent
        ? [state.selectedInstance]
        : (gizmoConnectedMembers.length ? gizmoConnectedMembers : getActiveSelectionMembers());
      const deltaPos = state.gizmoProxy.position.clone().sub(state.gizmoProxyLastPos);
      const deltaQuat = state.gizmoProxy.quaternion.clone().multiply(state.gizmoProxyLastQuat.clone().invert());
      const pivot = state.gizmoProxyLastPos.clone();

      members.forEach(m => {
        if (deltaPos.lengthSq() > 0) {
          m.mesh.position.add(deltaPos);
        }
        if (!deltaQuat.equals(new THREE.Quaternion())) {
          if (state.gizmoIndependent) {
            // A single piece rotates around its own origin, not the assembly pivot.
            m.mesh.quaternion.premultiply(deltaQuat);
          } else {
            m.mesh.position.sub(pivot).applyQuaternion(deltaQuat).add(pivot).add(deltaPos);
            m.mesh.quaternion.premultiply(deltaQuat);
          }
        }
      });
      if (state.gizmoIndependent && !state.gizmoIndependentReleased) {
        releaseHingeAttachmentsForMoved(members, true);
        state.gizmoIndependentReleased = true;
      }
      releaseHingeAttachmentsForMoved(members);
      updateHingeAttachmentsForMoved(members);

      state.gizmoProxyLastPos.copy(state.gizmoProxy.position);
      state.gizmoProxyLastQuat.copy(state.gizmoProxy.quaternion);
      updateInspectorUI();
      updateSceneNotesPositions();
    });

    // =========================================================================
    // 6. VIEWCUBE 3D INTERACTIVO Y VISTAS DE CÁMARA
    // =========================================================================
    const VC_ADJACENT_MAP = {
      FRONT:  { up: 'TOP', down: 'BOTTOM', left: 'LEFT', right: 'RIGHT' },
      BACK:   { up: 'TOP', down: 'BOTTOM', left: 'RIGHT', right: 'LEFT' },
      RIGHT:  { up: 'TOP', down: 'BOTTOM', left: 'FRONT', right: 'BACK' },
      LEFT:   { up: 'TOP', down: 'BOTTOM', left: 'BACK', right: 'FRONT' },
      TOP:    { up: 'BACK', down: 'FRONT', left: 'LEFT', right: 'RIGHT' },
      BOTTOM: { up: 'FRONT', down: 'BACK', left: 'LEFT', right: 'RIGHT' }
    };

    function updateViewCubeArrows() {
      const arrows = document.querySelectorAll('.vc-nav-arrow');
      const isOrthogonalFace = Boolean(VC_ADJACENT_MAP[state.currentView]);
      arrows.forEach(btn => {
        if (isOrthogonalFace) btn.classList.remove('hidden');
        else btn.classList.add('hidden');
      });
    }

    function setCameraView(viewName) {
      state.cameraFocusAnim = null;
      state.currentView = viewName;
      const target = viewName === 'ISO'
        ? new THREE.Vector3(0, 0, 0)
        : orbitControls.target.clone();
      // The ISO grid's near corner can sit behind the camera when it is only
      // 240 units from the origin. Move back while the orthographic fit below
      // preserves the same on-screen grid size.
      const dist = viewName === 'ISO' ? 500 : 240;
      const offsets = {
        ISO:    new THREE.Vector3(dist * 0.72, dist * 0.62, dist * 0.72),
        FRONT:  new THREE.Vector3(0, 0, dist),
        BACK:   new THREE.Vector3(0, 0, -dist),
        RIGHT:  new THREE.Vector3(dist, 0, 0),
        LEFT:   new THREE.Vector3(-dist, 0, 0),
        TOP:    new THREE.Vector3(0, dist, 0.001),
        BOTTOM: new THREE.Vector3(0, -dist, 0.001)
      };
      const offset = offsets[viewName] || offsets.ISO;
      activeCamera.position.copy(target).add(offset);
      activeCamera.lookAt(target);
      if (viewName === 'ISO' && activeCamera.isOrthographicCamera) {
        // Fit the actual projected grid corners to the viewport. A fixed zoom
        // fails when the viewport aspect ratio or camera projection changes.
        activeCamera.updateMatrixWorld(true);
        const halfGrid = 300;
        const gridCorners = [
          new THREE.Vector3(-halfGrid, 0, -halfGrid),
          new THREE.Vector3(-halfGrid, 0, halfGrid),
          new THREE.Vector3(halfGrid, 0, -halfGrid),
          new THREE.Vector3(halfGrid, 0, halfGrid)
        ].map(corner => corner.applyMatrix4(activeCamera.matrixWorldInverse));
        const minX = Math.min(...gridCorners.map(corner => corner.x));
        const maxX = Math.max(...gridCorners.map(corner => corner.x));
        const minY = Math.min(...gridCorners.map(corner => corner.y));
        const maxY = Math.max(...gridCorners.map(corner => corner.y));
        const aspect = viewport.clientWidth / Math.max(viewport.clientHeight, 1);
        const margin = 0.96;
        activeCamera.zoom = Math.min(
          (frustumSize * aspect * margin) / (maxX - minX),
          (frustumSize * margin) / (maxY - minY)
        );
        activeCamera.updateProjectionMatrix();
      }
      orbitControls.update();

      const badge = document.getElementById('currentViewBadge');
      if (badge) badge.textContent = viewName === 'ISO' ? '3D ISO' : viewName;
      const lockBanner = document.getElementById('planarLockBanner');
      if (lockBanner) {
        if (viewName !== 'ISO' && state.isOrthographic) lockBanner.classList.remove('hidden');
        else lockBanner.classList.add('hidden');
      }
      updateViewCubeArrows();
    }

    function syncViewCubeOrientation() {
      const cubeEl = document.getElementById('viewCube3D');
      if (!cubeEl) return;
      // Convertir rotación de Three.js (+Y arriba) al espacio CSS 3D (+Y abajo)
      const q = activeCamera.quaternion.clone().invert();
      const flipY = new THREE.Matrix4().makeScale(1, -1, 1);
      const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
      const cssMat = flipY.clone().multiply(m).multiply(flipY);
      const e = cssMat.elements;
      cubeEl.style.transform = `matrix3d(${e[0]},${e[1]},${e[2]},${e[3]},${e[4]},${e[5]},${e[6]},${e[7]},${e[8]},${e[9]},${e[10]},${e[11]},${e[12]},${e[13]},${e[14]},${e[15]})`;
    }

    // =========================================================================
    // 7. CARGA Y DETECCIÓN DE GEOMETRÍAS Y PUERTOS hardware
    // =========================================================================
    // TK Assembly Studio ya no carga archivos modelo 3D: los modelos del catálogo serán componentes de hardware propios.

    async function getPartGeometry(part) {
      if (state.geometryCache.has(part.id)) {
        return state.geometryCache.get(part.id);
      }
      if (part.flexibleSourceId) {
        const sourcePart = state.partsCatalog.find(p => p.id === part.flexibleSourceId);
        if (!sourcePart) throw new Error(`No se encontró la geometría base para ${part.name}.`);
        const sourceGeometry = await getPartGeometry(sourcePart);
        part.ports = JSON.parse(JSON.stringify(sourcePart.ports || []));
        part._portsNormalized = sourcePart._portsNormalized;
        state.geometryCache.set(part.id, sourceGeometry);
        return sourceGeometry;
      }
      let geom = null;
      let usedProceduralFallback = false;
      if (part.geometryData?.positions?.length) {
        geom = geometryFromStoredData(THREE, part.geometryData);
      } else if (part.modelPath) {
        const modelUrl = new URL(part.modelPath, document.baseURI);
        const response = await fetch(modelUrl);
        if (!response.ok) throw new Error(`No se pudo cargar el modelo ${part.modelPath} (${response.status}).`);
        const buffer = await response.arrayBuffer();
        geom = new STLLoader().parse(buffer);
        if (!geom.attributes.normal) geom.computeVertexNormals();
        // STLLoader genera geometría sin grupos; crear un grupo permite renderizarla
        // también cuando el componente usa un arreglo de materiales.
        if (!geom.groups.length) geom.addGroup(0, geom.index ? geom.index.count : geom.attributes.position.count, 0);
      } else {
        usedProceduralFallback = true;
      }
      // Geometrías provisionales para componentes sin modelo propio.
      if (!geom && part.fallbackProcedural === 'grey_45_connector') geom = createGrey45ConnectorGeometry();
      else if (!geom && part.fallbackProcedural === 'white_8way_connector') geom = createWhite8WayConnectorGeometry();
      else if (!geom && part.fallbackProcedural === 'medium_gear') geom = createMediumGearGeometry();
      else if (!geom && part.fallbackProcedural === 'small_gear') geom = createSmallGearGeometry();
      else if (!geom && part.fallbackProcedural === 'm3_phillips_screw') geom = createM3PhillipsScrewGeometry(part.nominalLength || 5);
      else if (!geom && part.category === 'Actuadores') geom = new THREE.CylinderGeometry(8, 8, 22, 32);
      else if (!geom && part.category === 'Sensores') geom = new THREE.BoxGeometry(22, 12, 18);
      else if (!geom && part.category === 'Placas') geom = new THREE.BoxGeometry(42, 3, 28);
      else if (!geom && part.category === 'Impresiones 3D') geom = new THREE.BoxGeometry(28, 12, 28);
      else if (!geom && part.category === 'MDF') geom = new THREE.BoxGeometry(40, 3, 30);
      else if (!geom) geom = new THREE.BoxGeometry(20, 12, 20);
      if (usedProceduralFallback && Array.isArray(part.fallbackPorts)) {
        part.ports = JSON.parse(JSON.stringify(part.fallbackPorts));
      }

      if (Array.isArray(part.geometryGroups) && part.geometryGroups.length) {
        geom.clearGroups();
        part.geometryGroups.forEach(group => {
          geom.addGroup(group.start || 0, group.count, group.materialIndex);
        });
      }

      const scale = Number(part.scale) || 1;
      if (scale !== 1) geom.scale(scale, scale, scale);

      geom.computeBoundingBox();
      const bb = geom.boundingBox;
      const center = new THREE.Vector3();
      bb.getCenter(center);

      // Centrar en X/Y/Z manteniendo relación de puertos
      const shift = center.clone();
      geom.translate(-shift.x, -shift.y, -shift.z);
      geom.computeVertexNormals();

      // Rotar piezas planas para quedar acostadas sobre el plano X-Z por defecto
      if (!part.rawOrientation) {
        geom.rotateX(-Math.PI / 2);
      }

      // Ajustar coordenadas de puertos al nuevo espacio centrado y rotado
      if (!part._portsNormalized) {
        if ((!part.ports || part.ports.length === 0) && part.autoDetectedPorts) {
          part.ports = autoDetectPortsFromGeometry(geom, part);
        } else if (part.ports && part.ports.length > 0) {
          part.ports = part.ports.map(p => {
            const vPos = new THREE.Vector3(...p.pos).sub(shift);
            const vDir = new THREE.Vector3(...p.dir).normalize();
            if (!part.rawOrientation) {
              vPos.applyAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
              vDir.applyAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
            }
            const out = { ...p, pos: vPos.toArray(), dir: vDir.toArray() };
            if (p.axisDir) {
              const vAx = new THREE.Vector3(...p.axisDir).normalize();
              if (!part.rawOrientation) vAx.applyAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
              out.axisDir = vAx.toArray();
            }
            return out;
          });
        }
        part._portsNormalized = true;
      }

      if (Array.isArray(part.hingePivotRaw) && !part._hingePivotNormalized) {
        const pivot = new THREE.Vector3(...part.hingePivotRaw).sub(shift);
        if (!part.rawOrientation) pivot.applyAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
        part._hingePivotNormalized = pivot.toArray();
      }

      state.geometryCache.set(part.id, geom);
      return geom;
    }

    // =========================================================================
    // 8. INSTANCIACIÓN, SELECCIÓN, GRUPOS Y MANIPULACIÓN DE PIEZAS
    // =========================================================================
    function createPartMesh(geom, colorHex, materialColors = null, materialOptions = null) {
      const hasMultipleMaterials = Array.isArray(materialColors) && materialColors.length > 1;
      const makeMaterial = color => {
        const options = {
          color: new THREE.Color(color),
          roughness: Number.isFinite(materialOptions?.roughness) ? materialOptions.roughness : 0.34,
          metalness: Number.isFinite(materialOptions?.metalness) ? materialOptions.metalness : 0.06,
          transparent: Boolean(materialOptions?.transparent),
          opacity: Number.isFinite(materialOptions?.opacity) ? materialOptions.opacity : 1,
          depthWrite: materialOptions?.depthWrite !== false
        };
        if (Number(materialOptions?.transmission) > 0 && THREE.MeshPhysicalMaterial) {
          options.transmission = Number(materialOptions.transmission);
          options.thickness = Number(materialOptions.thickness) || 0.8;
          options.ior = Number(materialOptions.ior) || 1.49;
          return new THREE.MeshPhysicalMaterial(options);
        }
        return new THREE.MeshStandardMaterial(options);
      };
      const mat = hasMultipleMaterials
        ? materialColors.map((partColor, index) => makeMaterial(index === 0 ? (colorHex || partColor) : partColor))
        : makeMaterial(colorHex);
      const mesh = new THREE.Mesh(geom, mat);
      if (hasMultipleMaterials) mesh.userData.primaryColorMaterialIndex = 0;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const edgesGeom = new THREE.EdgesGeometry(geom, 32);
      const edgesMat = new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.25 });
      const edges = new THREE.LineSegments(edgesGeom, edgesMat);
      edges.name = 'partEdges';
      edges.visible = document.getElementById('chkLayerEdges')?.checked ?? true;
      mesh.add(edges);
      return mesh;
    }

    function extractGeometryRange(sourceGeometry, startVertex, vertexCount) {
      const source = sourceGeometry.index ? sourceGeometry.toNonIndexed() : sourceGeometry;
      const geometry = new THREE.BufferGeometry();
      Object.entries(source.attributes).forEach(([name, attribute]) => {
        const start = startVertex * attribute.itemSize;
        const end = (startVertex + vertexCount) * attribute.itemSize;
        geometry.setAttribute(name, new THREE.BufferAttribute(
          attribute.array.slice(start, end),
          attribute.itemSize,
          attribute.normalized
        ));
      });
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      return geometry;
    }

    function createHingeMesh(geometry, colorHex, part, angleDeg = 0) {
      const root = new THREE.Group();
      root.name = 'hingeAssembly';
      const fixedGeometry = extractGeometryRange(geometry, 0, part.hingeFixedVertexCount);
      const movingGeometry = extractGeometryRange(geometry, part.hingeMovingVertexStart, part.hingeMovingVertexCount);
      const fixedMesh = createPartMesh(fixedGeometry, colorHex || part.materialColors[0]);
      const movingMesh = createPartMesh(movingGeometry, part.materialColors[1]);
      const pivot = new THREE.Vector3(...part._hingePivotNormalized);
      const hingeJoint = new THREE.Group();
      hingeJoint.name = 'hingeJoint';
      hingeJoint.position.copy(pivot);
      movingMesh.position.copy(pivot).negate();
      hingeJoint.add(movingMesh);
      hingeJoint.rotation.y = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(Number(angleDeg) || 0, -110, 110));
      root.add(fixedMesh, hingeJoint);
      root.userData.hingeJoint = hingeJoint;
      root.userData.primaryColorMesh = fixedMesh;
      root.userData.hingeAngle = THREE.MathUtils.clamp(Number(angleDeg) || 0, -110, 110);
      return root;
    }

    function setPartMeshColor(mesh, colorHex) {
      if (!mesh) return;
      if (mesh.userData?.primaryColorMesh) {
        setPartMeshColor(mesh.userData.primaryColorMesh, colorHex);
        return;
      }
      if (!mesh.material) return;
      if (Array.isArray(mesh.material)) {
        const primaryIndex = Number.isInteger(mesh.userData.primaryColorMaterialIndex)
          ? mesh.userData.primaryColorMaterialIndex
          : 0;
        mesh.material[primaryIndex]?.color.set(colorHex);
      } else {
        mesh.material.color.set(colorHex);
      }
    }

    function getMeshMaterials(mesh) {
      if (!mesh) return [];
      const materials = [];
      mesh.traverse(node => {
        if (!node.isMesh || !node.material) return;
        materials.push(...(Array.isArray(node.material) ? node.material : [node.material]));
      });
      return materials;
    }

    function setMeshEmissive(mesh, colorHex, intensity) {
      getMeshMaterials(mesh).forEach(material => {
        if (!material.emissive) return;
        material.emissive.setHex(colorHex);
        material.emissiveIntensity = intensity;
      });
    }

    async function addPartInstanceToScene(partId, opts = {}) {
      const part = state.partsCatalog.find(p => p.id === partId);
      if (!part) return null;
      const geom = await getPartGeometry(part);
      const colorHex = opts.colorHex || part.colorHex || '#567DF6';
      const flexBaseGeometry = part.isFlexible ? createFlexibleRodBaseGeometry(geom) : null;
      const mesh = part.isHinge
        ? createHingeMesh(geom, colorHex, part, opts.hingeAngle)
        : createPartMesh(part.isFlexible ? flexBaseGeometry.clone() : geom, colorHex, part.materialColors, part.materialOptions);

      if (opts.position) {
        mesh.position.fromArray(opts.position);
      } else {
        geom.computeBoundingBox();
        const bb = geom.boundingBox;
        const minY = bb.min.y;
        const partSize = new THREE.Vector3();
        bb.getSize(partSize);

        // Calcular cajas ocupadas en el plano X-Z por las piezas existentes
        const existingBoxes = state.sceneInstances
          .filter(inst => inst.mesh && inst.mesh.visible)
          .map(inst => {
            inst.mesh.updateMatrixWorld(true);
            return new THREE.Box3().setFromObject(inst.mesh);
          });

        const margin = 4.0;
        const halfW = partSize.x / 2 + margin;
        const halfD = partSize.z / 2 + margin;
        const baseX = orbitControls.target.x;
        const baseZ = orbitControls.target.z;

        const isPositionFree = (cx, cz) => {
          const testBox = new THREE.Box3(
            new THREE.Vector3(cx - halfW, -10, cz - halfD),
            new THREE.Vector3(cx + halfW, 50, cz + halfD)
          );
          return !existingBoxes.some(b =>
            testBox.min.x < b.max.x && testBox.max.x > b.min.x &&
            testBox.min.z < b.max.z && testBox.max.z > b.min.z
          );
        };

        let chosenX = baseX;
        let chosenZ = baseZ;
        if (!isPositionFree(chosenX, chosenZ)) {
          const step = 12;
          let found = false;
          for (let radius = step; radius <= 480 && !found; radius += step) {
            for (let dx = -radius; dx <= radius && !found; dx += step) {
              for (let dz = -radius; dz <= radius && !found; dz += step) {
                if (Math.abs(dx) !== radius && Math.abs(dz) !== radius) continue;
                if (isPositionFree(baseX + dx, baseZ + dz)) {
                  chosenX = baseX + dx;
                  chosenZ = baseZ + dz;
                  found = true;
                }
              }
            }
          }
        }

        mesh.position.set(chosenX, -minY, chosenZ);
      }

      if (opts.quaternion) {
        mesh.quaternion.fromArray(opts.quaternion);
      } else if (Array.isArray(part.defaultQuaternion)) {
        mesh.quaternion.fromArray(part.defaultQuaternion);
      }
      mesh.scale.x = opts.mirrored ? -1 : 1;

      const uid = opts.uid || ('inst_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7));
      const inst = {
        uid,
        partId: part.id,
        orientationVersion: Number(part.orientationVersion) || 0,
        colorHex,
        layerId: opts.layerId || state.activeLayerId || 'layer_default',
        groupId: opts.groupId || null,
        mirrored: Boolean(opts.mirrored),
        isFlexible: Boolean(part.isFlexible),
        isHinge: Boolean(part.isHinge),
        hingeAngle: part.isHinge ? THREE.MathUtils.clamp(Number(opts.hingeAngle) || 0, -110, 110) : null,
        hingeJoint: part.isHinge ? mesh.userData.hingeJoint : null,
        initialPosition: Array.isArray(opts.initialPosition) && opts.initialPosition.length === 3 && opts.initialPosition.every(Number.isFinite)
          ? opts.initialPosition.slice()
          : mesh.position.toArray(),
        initialQuaternion: Array.isArray(opts.initialQuaternion) && opts.initialQuaternion.length === 4 && opts.initialQuaternion.every(Number.isFinite)
          ? opts.initialQuaternion.slice()
          : mesh.quaternion.toArray(),
        flexBends: part.isFlexible ? normalizeFlexibleBends(opts) : null,
        flexCurveBends: part.isFlexible ? normalizeFlexibleCurveBends(opts.flexCurveBends) : null,
        flexIgnoreAutoSag: part.isFlexible ? Boolean(opts.flexIgnoreAutoSag) : false,
        flexAnchors: part.isFlexible && Array.isArray(opts.flexAnchors)
          ? [opts.flexAnchors[0] || null, opts.flexAnchors[1] || null]
          : [null, null],
        hingeAttachments: part.isHinge && Array.isArray(opts.hingeAttachments)
          ? JSON.parse(JSON.stringify(opts.hingeAttachments))
          : [],
        hingeConnectionsCaptured: false,
        flexBaseGeometry,
        flexAxisIndex: null,
        mesh
      };
      if (inst.isFlexible) {
        geom.computeBoundingBox();
        const size = new THREE.Vector3();
        geom.boundingBox.getSize(size);
        inst.flexAxisIndex = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
        const maxBend = size.getComponent(inst.flexAxisIndex) * 0.16;
        inst.flexBends = inst.flexBends.map(bend => {
          const offset = new THREE.Vector3(...bend);
          offset.setComponent(inst.flexAxisIndex, 0);
          if (offset.length() > maxBend) offset.setLength(maxBend);
          return offset.toArray();
        });
      }
      mesh.traverse(node => { node.userData.instance = inst; });
      scene.add(mesh);
      state.sceneInstances.push(inst);
      state.anchoredFlexibleRodsDirty = true;
      if (inst.isFlexible) deformFlexibleInstance(inst);

      updateSceneCountBadge();
      if (!opts.silent) {
        selectInstance(inst);
        pushHistorySnapshot();
        scheduleAutoSave();
        setStatus(`Añadido: ${part.name}`);
      }
      return inst;
    }

    function isInstanceLocked(inst) {
      if (!inst) return true;
      const layer = state.layers.find(l => l.id === (inst.layerId || 'layer_default'));
      return Boolean(layer && layer.locked);
    }

    function getActiveSelectionMembers() {
      if (!state.selectedInstance) return [];
      const set = new Set([state.selectedInstance]);
      state.multiSelectedInstances.forEach(m => { if (m && m.mesh && m.mesh.visible) set.add(m); });
      if (state.selectedInstance.groupId) {
        state.sceneInstances.forEach(m => {
          if (m.groupId === state.selectedInstance.groupId && m.mesh && m.mesh.visible) set.add(m);
        });
      }
      return Array.from(set);
    }

    function updateSelectionHighlights() {
      const selectedSet = new Set(getActiveSelectionMembers());
      state.sceneInstances.forEach(inst => {
        if (!inst.mesh) return;
        setMeshEmissive(inst.mesh, selectedSet.has(inst) ? 0x284596 : 0x000000, selectedSet.has(inst) ? 0.45 : 0);
      });
    }

    let gizmoConnectedMembers = [];
    function attachGizmoToSelection() {
      const selected = getActiveSelectionMembers();
      const members = selected.length === 1
        ? getConnectedAssemblyMembers(selected[0], selected)
        : selected;
      gizmoConnectedMembers = members;
      if (members.length === 0 || (state.transformMode !== 'translate' && state.transformMode !== 'rotate')) {
        transformControls.detach();
        disposeSelectionRotationGizmo();
        return;
      }
      if (state.transformMode === 'rotate') {
        transformControls.detach();
        if (quickJointRotationGizmo) disposeQuickJointRotationGizmo();
        showSelectionRotationGizmo();
        return;
      }
      disposeSelectionRotationGizmo();
      const center = new THREE.Vector3();
      members.forEach(m => center.add(m.mesh.position));
      center.divideScalar(members.length);
      state.gizmoProxy.position.copy(center);
      state.gizmoProxy.quaternion.identity();
      transformControls.setMode(state.transformMode);
      transformControls.attach(state.gizmoProxy);
    }

    function selectInstance(inst, keepMulti = false) {
      if (flexEditor.active && inst !== flexEditor.instance) closeFlexibleEditor();
      if (inst && isInstanceLocked(inst)) {
        showToast('La capa de esta pieza está bloqueada', 'warning');
        return;
      }
      if (!keepMulti) {
        state.multiSelectedInstances = inst ? [inst] : [];
      } else if (inst) {
        const idx = state.multiSelectedInstances.indexOf(inst);
        if (idx >= 0 && state.multiSelectedInstances.length > 1) {
          state.multiSelectedInstances.splice(idx, 1);
          inst = state.multiSelectedInstances[state.multiSelectedInstances.length - 1];
        } else if (idx < 0) {
          state.multiSelectedInstances.push(inst);
        }
      }
      state.selectedInstance = inst || null;
      updateSelectionHighlights();
      attachGizmoToSelection();
      updateInspectorUI();

      const members = getActiveSelectionMembers();
      const hasGroup = members.some(m => m.groupId);
      const btnUngroup = document.getElementById('btnUngroupSelected');
      if (btnUngroup) btnUngroup.disabled = !hasGroup;
      updateFaceAlignButton();
    }

    function updateFaceAlignButton() {
      const button = document.getElementById('btnAlignFaces');
      if (!button) return;
      const members = getActiveSelectionMembers();
      button.disabled = !faceAlignState.active && (members.length !== 2 || members[0] === members[1]);
      button.classList.toggle('active', faceAlignState.active);
      const label = button.querySelector('span');
      if (label) label.textContent = faceAlignState.active ? 'Cancelar alineación' : 'Alinear caras';
      button.title = faceAlignState.active
        ? 'Haz clic en la cara móvil y luego en la cara objetivo. Pulsa Esc para cancelar.'
        : 'Selecciona dos piezas. Alinearás la cara de la última seleccionada con la de la otra pieza.';
    }

    function setToolMode(mode, rotationAxis = null) {
      if (faceAlignState.active) cancelFaceAlignment();
      state.transformMode = mode;
      if (mode === 'rotate' && ['x', 'y', 'z'].includes(rotationAxis)) selectionRotationPreferredAxis = rotationAxis;
      ['btnModeDrag', 'btnModeOrbit', 'btnModeTranslate', 'btnModeRotate'].forEach(id => {
        document.getElementById(id)?.classList.remove('active');
      });
      const map = {
        drag: 'btnModeDrag',
        orbit: 'btnModeOrbit',
        translate: 'btnModeTranslate',
        rotate: 'btnModeRotate'
      };
      document.getElementById(map[mode])?.classList.add('active');
      renderer.domElement.style.cursor = mode === 'orbit' ? 'grab' : 'default';
      updateOrbitMouseMapping();
      attachGizmoToSelection();
      const quickPopover = document.getElementById('quickPiecePopover');
      if (mode !== 'rotate' && quickPopover && !quickPopover.classList.contains('hidden')) {
        const connection = getConnectorAxisConnection(state.selectedInstance);
        if (connection?.connectorPort.type === 'hole' || connection?.connectorPort.type === 'blindHole') showQuickJointRotationGizmo(state.selectedInstance, connection);
      }
    }

    function rotateSelectionAroundCenter(axis, angleRad, updateGizmo = true) {
      const selected = getActiveSelectionMembers();
      const members = selected.length === 1
        ? getConnectedAssemblyMembers(selected[0], selected)
        : selected;
      if (members.length === 0) return;
      releaseHingeAttachmentsForMoved(members);
      const center = new THREE.Vector3();
      members.forEach(m => center.add(m.mesh.position));
      center.divideScalar(members.length);

      const axVec = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0);
      const q = new THREE.Quaternion().setFromAxisAngle(axVec, angleRad);
      members.forEach(m => {
        m.mesh.position.sub(center).applyQuaternion(q).add(center);
        m.mesh.quaternion.premultiply(q);
      });
      updateHingeAttachmentsForMoved(members);
      state.anchoredFlexibleRodsDirty = true;
      refreshAllFlexibleInstanceEdges();
      updateSceneNotesPositions();
      if (updateGizmo) attachGizmoToSelection();
    }

    function alignSelectedFlushToPlane() {
      const members = getActiveSelectionMembers();
      if (members.length === 0) {
        showToast('Selecciona una pieza o grupo primero', 'warning');
        return;
      }
      const box = new THREE.Box3();
      members.forEach(m => {
        m.mesh.updateMatrixWorld(true);
        box.expandByObject(m.mesh);
      });
      const minY = box.min.y;
      members.forEach(m => {
        m.mesh.position.y -= minY;
      });
      releaseHingeAttachmentsForMoved(members);
      updateHingeAttachmentsForMoved(members);
      attachGizmoToSelection();
      updateInspectorUI();
      pushHistorySnapshot();
      scheduleAutoSave();
      showToast('Alineado exactamente a ras del plano Y=0', 'success');
    }

    function resetSelectedPartOrientation() {
      const inst = state.selectedInstance;
      if (!inst || !Array.isArray(inst.initialQuaternion)) return;
      const selected = getActiveSelectionMembers();
      const members = getConnectedAssemblyMembers(inst, selected);
      const initialQuaternion = new THREE.Quaternion(...inst.initialQuaternion).normalize();
      const rotationDelta = initialQuaternion.clone().multiply(inst.mesh.quaternion.clone().invert()).normalize();
      const pivot = inst.mesh.position.clone();
      const rotationChanged = 1 - Math.abs(rotationDelta.dot(new THREE.Quaternion())) > 0.0001;
      if (!rotationChanged) {
        showToast(inst.isFlexible ? 'La orientaci\u00F3n ya es la inicial; usa "Restablecer forma original" para enderezar el eje.' : 'La pieza ya tiene su orientaci\u00F3n inicial.', 'info');
        return;
      }
      members.forEach(member => {
        member.mesh.position.sub(pivot).applyQuaternion(rotationDelta).add(pivot);
        member.mesh.quaternion.premultiply(rotationDelta);
      });
      releaseHingeAttachmentsForMoved(members);
      updateHingeAttachmentsForMoved(members);
      attachGizmoToSelection();
      updateInspectorUI();
      updateSceneNotesPositions();
      pushHistorySnapshot();
      scheduleAutoSave();
      showToast('Orientación restablecida; la posición se mantuvo.', 'success');
    }

    function groupSelectedOrConnectedPieces() {
      const members = getActiveSelectionMembers();
      if (members.length < 2) {
        showToast('Selecciona 2 o más piezas (Shift+Clic o arrastre) para agrupar', 'warning');
        return;
      }
      const newGroupId = 'grp_' + Date.now();
      members.forEach(m => { m.groupId = newGroupId; });
      selectInstance(state.selectedInstance, false);
      renderLayersMenu();
      pushHistorySnapshot();
      scheduleAutoSave();
      showToast(`Sub-ensamble agrupado (${members.length} piezas)`, 'success');
    }

    function ungroupSelectedPieces() {
      const members = getActiveSelectionMembers();
      let count = 0;
      members.forEach(m => {
        if (m.groupId) {
          m.groupId = null;
          count++;
        }
      });
      if (count > 0) {
        selectInstance(state.selectedInstance, false);
        renderLayersMenu();
        pushHistorySnapshot();
        scheduleAutoSave();
        showToast('Sub-ensamble desagrupado', 'info');
      }
    }

    function copySelectionToClipboard() {
      const members = getActiveSelectionMembers();
      if (members.length === 0) return;
      state.clipboardItems = members.map(m => ({
        partId: m.partId,
        colorHex: m.colorHex,
        layerId: m.layerId,
        groupId: m.groupId,
        mirrored: Boolean(m.mirrored),
        position: m.mesh.position.toArray(),
        quaternion: m.mesh.quaternion.toArray(),
        ...(m.isFlexible ? {
          flexBends: m.flexBends.map(bend => bend.slice()),
          flexCurveBends: m.flexCurveBends.slice(),
          flexIgnoreAutoSag: m.flexIgnoreAutoSag
        } : {}),
        ...(m.isHinge ? { hingeAngle: m.hingeAngle } : {})
      }));
      showToast(`Copiadas ${members.length} ${members.length === 1 ? 'pieza' : 'piezas'}`, 'info');
    }

    function cutSelectionToClipboard() {
      copySelectionToClipboard();
      deleteSelectedInstance();
    }

    async function pasteFromClipboard(offsetVec = new THREE.Vector3(16, 0, 16)) {
      if (!state.clipboardItems || state.clipboardItems.length === 0) return;
      const groupMap = new Map();
      const created = [];
      for (const item of state.clipboardItems) {
        let mappedGroup = null;
        if (item.groupId) {
          if (!groupMap.has(item.groupId)) groupMap.set(item.groupId, 'grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5));
          mappedGroup = groupMap.get(item.groupId);
        }
        const newPos = [
          item.position[0] + offsetVec.x,
          item.position[1] + offsetVec.y,
          item.position[2] + offsetVec.z
        ];
        const inst = await addPartInstanceToScene(item.partId, {
          colorHex: item.colorHex,
          layerId: item.layerId,
          groupId: mappedGroup,
          mirrored: Boolean(item.mirrored),
          position: newPos,
          quaternion: item.quaternion,
          flexBends: item.flexBends,
          flexCurveBends: item.flexCurveBends,
          flexIgnoreAutoSag: item.flexIgnoreAutoSag,
          flexAnchors: item.flexAnchors,
          hingeAngle: item.hingeAngle,
          silent: true
        });
        if (inst) created.push(inst);
      }
      if (created.length > 0) {
        state.multiSelectedInstances = created;
        selectInstance(created[created.length - 1], true);
        pushHistorySnapshot();
        scheduleAutoSave();
        showToast(`Pegadas ${created.length} ${created.length === 1 ? 'pieza' : 'piezas'}`, 'success');
      }
    }

    async function duplicateSelectedInstance() {
      copySelectionToClipboard();
      await pasteFromClipboard(new THREE.Vector3(18, 0, 18));
    }

    async function mirrorSelectedSubassembly(axis) {
      if (axis !== 'x' && axis !== 'z') return;
      const selected = getActiveSelectionMembers();
      const members = (selected.length === 1
        ? getConnectedAssemblyMembers(selected[0], selected)
        : selected).filter(inst => inst.mesh?.visible);
      if (members.length === 0) {
        showToast('Selecciona una pieza o sub-ensamble para reflejar.', 'warning');
        return;
      }

      const worldReflection = new THREE.Matrix4().makeScale(axis === 'x' ? -1 : 1, 1, axis === 'z' ? -1 : 1);
      const localReflection = new THREE.Matrix4().makeScale(-1, 1, 1);
      const copiesBySourceUid = new Map();
      const mirrorGroupId = `grp_mirror_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

      for (const source of members) {
        const sourceQuaternion = source.mesh.quaternion.clone().normalize();
        const rotation = new THREE.Matrix4().makeRotationFromQuaternion(sourceQuaternion);
        const mirroredRotation = worldReflection.clone().multiply(rotation).multiply(localReflection);
        const mirroredQuaternion = new THREE.Quaternion().setFromRotationMatrix(mirroredRotation).normalize();
        const position = source.mesh.position.toArray();
        const axisIndex = axis === 'x' ? 0 : 2;
        position[axisIndex] *= -1;

        const copy = await addPartInstanceToScene(source.partId, {
          colorHex: source.colorHex,
          layerId: source.layerId,
          groupId: mirrorGroupId,
          position,
          initialPosition: position,
          quaternion: mirroredQuaternion.toArray(),
          initialQuaternion: mirroredQuaternion.toArray(),
          mirrored: !source.mirrored,
          flexBends: source.isFlexible ? source.flexBends.map(bend => bend.slice()) : undefined,
          flexCurveBends: source.flexCurveBends?.slice(),
          flexIgnoreAutoSag: source.flexIgnoreAutoSag,
          flexAnchors: source.isFlexible ? [null, null] : undefined,
          hingeAngle: source.hingeAngle,
          hingeAttachments: [],
          silent: true
        });
        if (copy) copiesBySourceUid.set(source.uid, copy);
      }

      if (copiesBySourceUid.size === 0) return;
      for (const source of members) {
        const copy = copiesBySourceUid.get(source.uid);
        if (!copy) continue;
        if (source.isFlexible) {
          copy.flexAnchors = (source.flexAnchors || [null, null]).map(anchor => {
            if (!anchor) return null;
            const mirroredSupport = copiesBySourceUid.get(anchor.instanceUid);
            return mirroredSupport ? { ...anchor, instanceUid: mirroredSupport.uid } : null;
          });
          deformFlexibleInstance(copy);
        }
        if (source.isHinge) copy.hingeConnectionsCaptured = true;
      }
      for (const source of members.filter(inst => inst.isHinge)) {
        const copy = copiesBySourceUid.get(source.uid);
        if (!copy) continue;
        for (const attachment of source.hingeAttachments || []) {
          const attachedCopy = copiesBySourceUid.get(attachment.attachedUid);
          if (!attachedCopy) continue;
          registerHingeAttachment({
            hingeUid: copy.uid,
            hingePortIndex: attachment.hingePortIndex,
            side: attachment.side,
            attachedUid: attachedCopy.uid,
            attachedPortIndex: attachment.attachedPortIndex
          });
        }
      }

      const copies = Array.from(copiesBySourceUid.values());
      state.multiSelectedInstances = copies;
      selectInstance(copies[copies.length - 1], true);
      state.anchoredFlexibleRodsDirty = true;
      updateSceneCountBadge();
      renderLayersMenu();
      updateInspectorUI();
      updateSceneNotesPositions();
      pushHistorySnapshot();
      scheduleAutoSave();
      showToast(`Sub-ensamble reflejado en ${axis.toUpperCase()} (${copies.length} piezas).`, 'success');
    }

    function deleteSelectedInstance() {
      const members = getActiveSelectionMembers();
      if (members.length === 0) return;
      const toRemove = new Set(members);
      state.sceneInstances.forEach(inst => {
        if (inst.isHinge) inst.hingeAttachments = (inst.hingeAttachments || []).filter(attachment => {
          const attached = state.sceneInstances.find(item => item.uid === attachment.attachedUid);
          return attached && !toRemove.has(attached);
        });
      });
      state.sceneInstances = state.sceneInstances.filter(inst => {
        if (toRemove.has(inst)) {
          scene.remove(inst.mesh);
          disposeInstanceRenderResources(inst);
          return false;
        }
        return true;
      });
      selectInstance(null);
      updateSceneCountBadge();
      renderLayersMenu();
      pushHistorySnapshot();
      scheduleAutoSave();
      showToast(`Eliminadas ${toRemove.size} ${toRemove.size === 1 ? 'pieza' : 'piezas'}`, 'info');
    }

    function disposeInstanceRenderResources(inst) {
      const geometries = new Set();
      const materials = new Set();
      inst.mesh?.traverse(node => {
        if (node.geometry && (inst.isFlexible || inst.isHinge || node.name === 'partEdges')) {
          geometries.add(node.geometry);
        }
        if (node.material) {
          (Array.isArray(node.material) ? node.material : [node.material]).forEach(material => materials.add(material));
        }
      });
      if (inst.isFlexible && inst.flexBaseGeometry) geometries.add(inst.flexBaseGeometry);
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
    }

    // =========================================================================
    // 9. MOTOR DE ENCAJE MAGNÉTICO hardware (VIVE EN ./knex-snap.js)
    // =========================================================================
    function escapeModelCheckText(value) {
      return String(value).replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[char]));
    }

    function getModelCheckPartName(inst) {
      const part = state.partsCatalog.find(item => item.id === inst.partId);
      return part ? part.name : 'Pieza';
    }

    function renderModelCheckRows(items, description, formatItem) {
      if (items.length === 0) return `<p class="text-xs text-cad-muted py-2">${description}</p>`;
      return `<div class="space-y-1.5">${items.slice(0, 30).map(item => {
        const label = formatItem(item);
        const uids = JSON.stringify(item.b ? [item.a.uid, item.b.uid] : [item.uid]);
        return `<button data-model-check-uids="${escapeModelCheckText(uids)}" class="w-full flex items-center justify-between gap-3 text-left px-3 py-2 rounded-lg bg-cad-bg hover:bg-cad-surface border border-cad-border transition">
          <span class="text-xs text-cad-text">${escapeModelCheckText(label)}</span>
          <span class="text-[10px] text-[#567DF6] font-semibold shrink-0">Ver</span>
        </button>`;
      }).join('')}${items.length > 30 ? `<p class="text-[10px] text-cad-muted px-1">Se muestran 30 de ${items.length} resultados.</p>` : ''}</div>`;
    }

    function openModelCheck() {
      const results = document.getElementById('modelCheckResults');
      const report = analyzeModelConnections();
      if (report.instances.length === 0) {
        results.innerHTML = `<div class="text-center py-8 text-sm text-cad-muted">Agrega piezas al plano para revisar el modelo.</div>`;
      } else {
        const pending = report.nearConnections;
        const isolated = report.isolated.map(inst => ({ uid: inst.uid, inst }));
        const interferences = report.possibleInterferences;
        const issueCount = pending.length + isolated.length + interferences.length;
        const status = issueCount === 0
          ? `<div class="rounded-xl border border-[#13D18D]/40 bg-[#13D18D]/10 p-3 text-sm font-semibold text-[#13D18D]">No se encontraron conexiones pendientes ni posibles interferencias.</div>`
          : `<div class="rounded-xl border border-[#FFE870]/40 bg-[#FFE870]/10 p-3 text-sm font-semibold text-[#b38b00] dark:text-[#FFE870]">Se encontraron ${issueCount} elementos para revisar.</div>`;
        results.innerHTML = `${status}
          <p class="text-[11px] text-cad-muted">Conexiones geométricas detectadas: ${report.connectedPairs.size}</p>
          <section class="space-y-2">
            <h4 class="text-xs font-bold uppercase tracking-wide text-cad-text">Puertos compatibles cercanos sin encajar (${pending.length})</h4>
            ${renderModelCheckRows(pending, 'No se detectaron puertos compatibles cerca.', item => `${getModelCheckPartName(item.a)} ↔ ${getModelCheckPartName(item.b)} · ${item.distance.toFixed(1)} mm${item.aligned ? '' : ' · revisar orientación'}`)}
          </section>
          <section class="space-y-2">
            <h4 class="text-xs font-bold uppercase tracking-wide text-cad-text">Piezas sin conexión cercana (${isolated.length})</h4>
            ${renderModelCheckRows(isolated, 'Todas las piezas tienen al menos una conexión o un puerto cercano.', item => getModelCheckPartName(item.inst))}
          </section>
          <section class="space-y-2">
            <h4 class="text-xs font-bold uppercase tracking-wide text-cad-text">Posibles interferencias (${interferences.length})</h4>
            ${renderModelCheckRows(interferences, 'No se detectaron solapamientos grandes entre piezas sin conexión.', item => `${getModelCheckPartName(item.a)} · ${getModelCheckPartName(item.b)} · caja superpuesta aprox. ${Math.round(item.overlapVolume)} mm³`)}
            <p class="text-[10px] text-cad-muted">Las interferencias se estiman con cajas envolventes; revisa cada caso porque la forma real de las piezas puede dejar espacio libre dentro de esas cajas.</p>
          </section>`;
      }
      document.getElementById('modelCheckModal').classList.remove('hidden');
    }

    function updateJoinModeUI() {
      const button = document.getElementById('btnJoinMode');
      const panel = document.getElementById('joinModePanel');
      if (button) {
        button.classList.toggle('active', joinMode.active);
        button.setAttribute('aria-pressed', String(joinMode.active));
      }
      panel?.classList.toggle('hidden', !joinMode.active);
    }

    function stopJoinMode(clearSelection = true) {
      joinMode.active = false;
      joinMode.awaitingPort = false;
      joinMode.pieces = [];
      joinMode.moving = null;
      joinMode.receiver = null;
      joinMode.axis = null;
      joinMode.connector = null;
      joinMode.ports = [];
      joinMode.selectedMovingPortIndex = null;
      joinMode.awaitingMovingPort = false;
      clearJoinPortMarkers();
      document.getElementById('joinPortHint')?.classList.add('hidden');
      renderer.domElement.style.cursor = state.transformMode === 'orbit' ? 'grab' : 'default';
      updateJoinModeUI();
      setStatus('');
      if (clearSelection) selectInstance(null);
    }

    function toggleJoinMode() {
      if (joinMode.active) {
        stopJoinMode();
        return;
      }
      if (faceAlignState.active) cancelFaceAlignment(true);
      if (state.portEditor.active) exitPortEditor();
      if (flexEditor.active) closeFlexibleEditor();
      hideCanvasOverlays();
      setToolMode('drag');
      joinMode.active = true;
      joinMode.awaitingPort = false;
      joinMode.pieces = [];
      joinMode.moving = null;
      joinMode.receiver = null;
      joinMode.axis = null;
      joinMode.connector = null;
      joinMode.ports = [];
      state.inspectorOpen = false;
      selectInstance(null);
      renderer.domElement.style.cursor = 'crosshair';
      updateJoinModeUI();
      document.getElementById('joinModeStatus').textContent = 'Selecciona dos piezas con agujeros o boquillas compatibles.';
      setStatus('Modo unión: selecciona dos piezas con puertos compatibles.');
    }

    function isJoinPortOccupied(port, ignoredInstances = new Set()) {
      // El puerto longitudinal representa todo el eje y admite varios conectores a la vez.
      if (port.type === 'clip') return false;
      return state.sceneInstances.some(other =>
        other !== joinMode.receiver && !ignoredInstances.has(other) && other.mesh?.visible &&
        getInstanceWorldPorts(other).some(otherPort => arePortsConnected(port, otherPort))
      );
    }

    function clearJoinPortMarkers() {
      while (joinPortMarkersGroup.children.length) {
        const marker = joinPortMarkersGroup.children[0];
        joinPortMarkersGroup.remove(marker);
        marker.material?.dispose();
      }
    }

    function arePortTypesCompatible(portA, portB) {
      const clipSlotPair = (portA.type === 'clip' && portB.type === 'slot') || (portA.type === 'slot' && portB.type === 'clip');
      if (clipSlotPair) {
        const axisPort = portA.type === 'clip' ? portA : portB;
        const axis = axisPort.inst;
        const axisPart = state.partsCatalog.find(part => part.id === axis?.partId);
        return axisPart?.category === 'Ejes' && axisPart.allowsForceFit !== false;
      }
      const slotBlindHolePair = (portA.type === 'slot' && portB.type === 'blindHole') || (portA.type === 'blindHole' && portB.type === 'slot');
      if (slotBlindHolePair) {
        const axisPort = portA.type === 'slot' ? portA : portB;
        const holePort = portA.type === 'blindHole' ? portA : portB;
        const axisPart = state.partsCatalog.find(part => part.id === axisPort.inst?.partId);
        const connectorPart = state.partsCatalog.find(part => part.id === holePort.inst?.partId);
        return axisPart?.kit === 'kid-knex' && axisPart.category === 'Ejes' &&
          connectorPart?.kit === 'kid-knex' && connectorPart.category === 'Conectores' &&
          connectorPart.id !== 'kid_knex_connector_green';
      }
      return (portA.type === 'slot' && portB.type === 'slot') ||
        (portA.type === 'clip' && (portB.type === 'hole' || portB.type === 'blindHole')) ||
        ((portA.type === 'hole' || portA.type === 'blindHole') && portB.type === 'clip');
    }

    function getAvailableMovingJoinPorts(assemblyMembers) {
      if (!joinMode.moving) return [];
      const movingPorts = getInstanceWorldPorts(joinMode.moving);
      return movingPorts.filter(port => {
        // El clip representa el eje longitudinal completo, así que puede recibir más de un agujero.
        if (port.type === 'clip') return true;
        return !assemblyMembers.some(other => other !== joinMode.moving &&
          getInstanceWorldPorts(other).some(otherPort => arePortsConnected(port, otherPort)));
      });
    }

    function pickJoinPortMarkerAt(clientX, clientY) {
      if (!joinPortMarkersGroup.children.length) return null;
      getPointerNDC(clientX, clientY);
      raycaster.setFromCamera(pointerNDC, activeCamera);
      const rayHit = raycaster.intersectObjects(joinPortMarkersGroup.children, false)[0]?.object;
      if (rayHit) return rayHit;

      const rect = renderer.domElement.getBoundingClientRect();
      let nearest = null;
      let nearestDistance = 40;
      joinPortMarkersGroup.children.forEach(marker => {
        const screen = marker.position.clone().project(activeCamera);
        if (screen.z < -1 || screen.z > 1) return;
        const x = rect.left + (screen.x + 1) * rect.width / 2;
        const y = rect.top + (1 - screen.y) * rect.height / 2;
        const distance = Math.hypot(clientX - x, clientY - y);
        if (distance < nearestDistance) {
          nearest = marker;
          nearestDistance = distance;
        }
      });
      return nearest;
    }

    function renderJoinPortChoices() {
      const hint = document.getElementById('joinPortHint');
      if (!hint || !joinMode.moving || !joinMode.receiver) return;
      clearJoinPortMarkers();
      const part = state.partsCatalog.find(item => item.id === joinMode.receiver.partId);
      const movingMembers = getConnectedAssemblyMembers(joinMode.moving, []);
      const ignoredInstances = new Set(movingMembers);
      const allMovingPorts = getAvailableMovingJoinPorts(movingMembers);
      const movingPart = state.partsCatalog.find(item => item.id === joinMode.moving.partId);
      const isKidKnexAxisToKidKnexConnector = movingPart?.kit === 'kid-knex' && movingPart.category === 'Ejes' &&
        part?.kit === 'kid-knex' && part.category === 'Conectores';
      const movingPorts = isKidKnexAxisToKidKnexConnector
        ? allMovingPorts.filter(port => port.type === 'slot' || (part.id === 'kid_knex_connector_green' && port.type === 'clip'))
        : allMovingPorts;
      joinMode.awaitingMovingPort = joinMode.selectedMovingPortIndex == null;
      joinMode.ports = joinMode.awaitingMovingPort ? movingPorts.filter(movingPort =>
        getInstanceWorldPorts(joinMode.receiver).some(targetPort => arePortTypesCompatible(movingPort, targetPort))
      ) : getInstanceWorldPorts(joinMode.receiver).filter(targetPort =>
        movingPorts.some(movingPort => (joinMode.selectedMovingPortIndex == null || movingPort.index === joinMode.selectedMovingPortIndex) && arePortTypesCompatible(movingPort, targetPort))
      );
      let slotNumber = 0;
      joinMode.ports.forEach(port => {
        const occupied = isJoinPortOccupied(port, ignoredInstances);
        if (port.type === 'slot') slotNumber++;
        const material = new THREE.MeshBasicMaterial({
          color: occupied ? 0x64748b : 0x13d18d,
          transparent: occupied,
          opacity: occupied ? 0.42 : 1,
          depthTest: false,
          depthWrite: false
        });
        const marker = new THREE.Mesh(joinPortMarkerGeometry, material);
        marker.position.copy(port.worldPos);
        marker.renderOrder = 1000;
        marker.userData.joinPortIndex = port.index;
        marker.userData.joinPortOccupied = occupied;
        const markerPart = state.partsCatalog.find(item => item.id === port.inst?.partId);
        marker.userData.joinPortLabel = port.type === 'hole' ? 'Agujero pasante'
          : port.type === 'blindHole' ? 'Agujero ciego'
          : port.type === 'clip' ? 'Eje central'
          : markerPart?.kit === 'kid-knex' && markerPart.category === 'Ejes' ? `Extremo ${slotNumber}`
          : `Ranura ${slotNumber}`;
        joinPortMarkersGroup.add(marker);
      });
      joinMode.awaitingPort = true;
      document.getElementById('joinModeStatus').textContent = joinMode.awaitingMovingPort
        ? `Elige un puerto de la primera pieza (${state.partsCatalog.find(item => item.id === joinMode.moving.partId)?.name || 'pieza'}); esta se moverá.`
        : `Elige un puerto de la segunda pieza (${part?.name || 'pieza'}); esta se quedará en su posición.`;
      if (joinMode.ports.length === 0) {
        hint.classList.add('hidden');
        document.getElementById('joinModeStatus').textContent = 'No hay agujeros o boquillas compatibles entre estas dos piezas.';
      } else if (!joinMode.ports.some(port => !isJoinPortOccupied(port, ignoredInstances))) {
        hint.classList.add('hidden');
        document.getElementById('joinModeStatus').textContent = 'Todos los puertos compatibles están ocupados. Selecciona otra pieza o puerto.';
      } else {
        hint.classList.remove('hidden');
      }
    }

    function handleJoinModePick(clientX, clientY) {
      if (joinMode.awaitingPort) {
        const selectedPiece = pickInstanceAt(clientX, clientY);
        if (!selectedPiece) return;
        if (joinMode.pieces.includes(selectedPiece)) {
        document.getElementById('joinModeStatus').textContent = joinMode.awaitingMovingPort
          ? 'Haz clic en un punto verde de la primera pieza.'
          : 'Haz clic en un punto verde de la segunda pieza.';
          return;
        }
        joinMode.awaitingPort = false;
        joinMode.pieces = [];
        joinMode.moving = null;
        joinMode.receiver = null;
        joinMode.axis = null;
        joinMode.connector = null;
        joinMode.ports = [];
        clearJoinPortMarkers();
        document.getElementById('joinPortHint')?.classList.add('hidden');
      }
      const inst = pickInstanceAt(clientX, clientY);
      if (!inst) {
        document.getElementById('joinModeStatus').textContent = 'Haz clic sobre una pieza con agujeros o boquillas.';
        return;
      }
      const part = state.partsCatalog.find(item => item.id === inst.partId);
      if (!part || getInstanceWorldPorts(inst).length === 0) {
        showToast('Esta pieza no tiene agujeros o boquillas configurados para unir.', 'warning');
        return;
      }
      if (isInstanceLocked(inst)) {
        showToast('Desbloquea la capa de la pieza para unirla.', 'warning');
        return;
      }
      if (joinMode.pieces.includes(inst)) return;

      if (joinMode.pieces.length === 0) {
        joinMode.pieces.push(inst);
        selectInstance(inst, false);
        document.getElementById('joinModeStatus').textContent = `Selecciona la segunda pieza. La primera (${part.name}) se moverá.`;
        return;
      }

      const firstPart = state.partsCatalog.find(item => item.id === joinMode.pieces[0].partId);
      joinMode.pieces.push(inst);
      joinMode.moving = joinMode.pieces[0];
      joinMode.receiver = joinMode.pieces[1];
      joinMode.axis = firstPart?.category === 'Ejes' ? joinMode.pieces[0]
        : part.category === 'Ejes' ? inst : null;
      joinMode.connector = firstPart?.category === 'Conectores' ? joinMode.pieces[0]
        : part.category === 'Conectores' ? inst : null;
      joinMode.selectedMovingPortIndex = null;
      state.inspectorOpen = false;
      selectInstance(joinMode.moving, false);
      selectInstance(joinMode.receiver, true);

      if (getConnectedAssemblyMembers(joinMode.moving, []).includes(joinMode.receiver)) {
        joinMode.pieces = [];
        joinMode.moving = null;
        joinMode.receiver = null;
        joinMode.axis = null;
        joinMode.connector = null;
        selectInstance(null);
        document.getElementById('joinModeStatus').textContent = 'Estas piezas ya están conectadas. Selecciona primero otra pieza para iniciar una nueva unión.';
        return;
      }

      renderJoinPortChoices();
    }

    function handleJoinMarkerPick(portIndex) {
      if (joinMode.awaitingMovingPort) {
        joinMode.selectedMovingPortIndex = portIndex;
        renderJoinPortChoices();
        return;
      }
      joinAxisToConnectorPort(portIndex);
    }

    function joinAxisToConnectorPort(portIndex) {
      const moving = joinMode.moving;
      const receiver = joinMode.receiver;
      if (!joinMode.active || !moving?.mesh || !receiver?.mesh) return;
      if (isInstanceLocked(moving) || isInstanceLocked(receiver)) {
        showToast('Desbloquea las capas de ambas piezas para unirlas.', 'warning');
        return;
      }
      const targetPort = getInstanceWorldPorts(receiver).find(port => port.index === portIndex);
      if (!targetPort) return;
      const movingMembers = getConnectedAssemblyMembers(moving, []);
      const ignoredInstances = new Set(movingMembers);
      if (movingMembers.includes(receiver)) {
        showToast('Estas piezas ya pertenecen al mismo conjunto conectado.', 'info');
        return;
      }
      if (isJoinPortOccupied(targetPort, ignoredInstances)) {
        showToast('Ese puerto ya está ocupado. Elige otro.', 'warning');
        renderJoinPortChoices();
        return;
      }
      const movingPorts = getAvailableMovingJoinPorts(movingMembers).filter(port => arePortTypesCompatible(port, targetPort));
      if (movingPorts.length === 0) {
        showToast('El conector no tiene un puerto compatible disponible.', 'warning');
        renderJoinPortChoices();
        return;
      }
      const movingPort = movingPorts.find(port => port.index === joinMode.selectedMovingPortIndex) || movingPorts.reduce((nearest, port) =>
        port.worldPos.distanceToSquared(targetPort.worldPos) < nearest.worldPos.distanceToSquared(targetPort.worldPos) ? port : nearest
      );
      const isForceFitPair = (movingPort.type === 'clip' && targetPort.type === 'slot') ||
        (movingPort.type === 'slot' && targetPort.type === 'clip');
      const movingAxisPart = state.partsCatalog.find(part => part.id === moving.partId);
      const receiverAxisPart = state.partsCatalog.find(part => part.id === receiver.partId);
      const isMovingAxisPort = movingPort.type === 'clip';
      const axisPartForForceFit = isMovingAxisPort ? movingAxisPart : receiverAxisPart;
      const connectorPartForForceFit = isMovingAxisPort ? receiverAxisPart : movingAxisPart;
      if (isForceFitPair && (axisPartForForceFit?.category !== 'Ejes' || connectorPartForForceFit?.category !== 'Conectores')) {
        showToast('La conexión a presión requiere un eje y un conector.', 'warning');
        renderJoinPortChoices();
        return;
      }

      const pivot = moving.mesh.position.clone();
      const movingDirection = movingPort.type === 'clip' ? (movingPort.worldAxisDir || movingPort.worldDir) : movingPort.worldDir;
      const targetDirection = targetPort.type === 'clip' ? (targetPort.worldAxisDir || targetPort.worldDir) : targetPort.worldDir;
      let desiredDirection;
      if (isForceFitPair) {
        const axisDirection = (isMovingAxisPort ? movingDirection : targetDirection).clone().normalize();
        const connector = isMovingAxisPort ? receiver : moving;
        const connectorSlot = isMovingAxisPort ? targetPort : movingPort;
        const siblingHole = getInstanceWorldPorts(connector).find(port => port.type === 'hole' || port.type === 'blindHole');
        if (isMovingAxisPort) {
          desiredDirection = siblingHole?.worldDir.clone().projectOnPlane(connectorSlot.worldDir);
        } else {
          desiredDirection = movingDirection.clone().projectOnPlane(axisDirection);
          if (desiredDirection.lengthSq() < 1e-6 && siblingHole) {
            desiredDirection = siblingHole.worldDir.clone().projectOnPlane(axisDirection);
          }
        }
        if (!desiredDirection || desiredDirection.lengthSq() < 1e-6) {
          const fallback = Math.abs(connectorSlot.worldDir.y) < 0.9
            ? new THREE.Vector3(0, 1, 0)
            : new THREE.Vector3(1, 0, 0);
          desiredDirection = isMovingAxisPort
            ? fallback.projectOnPlane(connectorSlot.worldDir)
            : fallback.projectOnPlane(axisDirection);
        }
        desiredDirection.normalize();
        if (desiredDirection.dot(movingDirection) < 0) desiredDirection.negate();
      } else {
        desiredDirection = movingPort.type === 'slot'
          ? targetDirection.clone().negate()
          : targetDirection.clone().multiplyScalar(movingDirection.dot(targetDirection) >= 0 ? 1 : -1);
      }
      const rotation = new THREE.Quaternion().setFromUnitVectors(movingDirection, desiredDirection);
      const originalTransforms = movingMembers.map(member => ({
        member,
        position: member.mesh.position.clone(),
        quaternion: member.mesh.quaternion.clone()
      }));

      movingMembers.forEach(member => {
        member.mesh.position.sub(pivot).applyQuaternion(rotation).add(pivot);
        member.mesh.quaternion.premultiply(rotation);
        member.mesh.updateMatrixWorld(true);
      });

      const rotatedMovingPort = getInstanceWorldPorts(moving).find(port => port.index === movingPort.index);
      const currentTargetPort = getInstanceWorldPorts(receiver).find(port => port.index === portIndex);
      let translation;
      const isBlindHolePair = (movingPort.type === 'clip' && targetPort.type === 'blindHole') ||
        (movingPort.type === 'blindHole' && targetPort.type === 'clip');
      if (isBlindHolePair) {
        const rodPort = movingPort.type === 'clip' ? rotatedMovingPort : currentTargetPort;
        const blindHolePort = movingPort.type === 'blindHole' ? rotatedMovingPort : currentTargetPort;
        const axisDirection = (rodPort.worldAxisDir || rodPort.worldDir).clone().normalize();
        const directionSign = axisDirection.dot(blindHolePort.worldDir) >= 0 ? 1 : -1;
        const endReach = rodPort.endHalfLength || rodPort.halfLength || 18;
        const targetPortPosition = movingPort.type === 'clip'
          ? blindHolePort.worldPos.clone().addScaledVector(blindHolePort.worldDir, endReach)
          : rodPort.worldPos.clone().addScaledVector(axisDirection, -directionSign * endReach);
        translation = targetPortPosition.sub(rotatedMovingPort.worldPos);
      } else {
        translation = currentTargetPort.worldPos.clone().sub(rotatedMovingPort.worldPos);
      }
      movingMembers.forEach(member => {
        member.mesh.position.add(translation);
        member.mesh.updateMatrixWorld(true);
      });

      const finalMovingPort = getInstanceWorldPorts(moving).find(port => port.index === movingPort.index);
      const finalTargetPort = getInstanceWorldPorts(receiver).find(port => port.index === portIndex);
      if (!arePortsConnected(finalMovingPort, finalTargetPort)) {
        originalTransforms.forEach(({ member, position, quaternion }) => {
          member.mesh.position.copy(position);
          member.mesh.quaternion.copy(quaternion);
          member.mesh.updateMatrixWorld(true);
        });
        showToast('No se pudo alinear esos puertos. Elige otros puntos del conector y del eje.', 'warning');
        renderJoinPortChoices();
        return;
      }

      const selectedPort = joinMode.ports.find(port => port.index === portIndex);
      const selectedPortNumber = selectedPort?.type === 'hole' ? 'agujero pasante'
        : selectedPort?.type === 'blindHole' ? 'agujero ciego'
          : selectedPort?.type === 'clip' ? 'eje central'
          : `ranura ${joinMode.ports.filter(port => port.type === 'slot').findIndex(port => port.index === portIndex) + 1}`;
      const connection = getPendingHingeConnection(moving, { movingPort: finalMovingPort, targetPort: finalTargetPort }) ||
        getPendingFlexConnection(moving, { movingPort: finalMovingPort, targetPort: finalTargetPort });
      commitFlexibleConnection(connection);
      updateHingeAttachmentsForMoved(movingMembers);
      state.anchoredFlexibleRodsDirty = true;
      refreshAllFlexibleInstanceEdges();
      updateSceneNotesPositions();
      pushHistorySnapshot();
      scheduleAutoSave();
      state.inspectorOpen = false;
      stopJoinMode(false);
      selectInstance(moving, false);
      showToast(`Unión creada en el puerto ${selectedPortNumber} de la segunda pieza.`, 'success');
    }
    // =========================================================================
    // 10. INTERACCIÓN CON RATÓN: ARRASTRE, MARQUEE, DOBLE CLIC Y MENÚ CONTEXTUAL
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const dragState = {
      isDragging: false,
      instance: null,
      members: [],
      independent: false,
      independentReleased: false,
      offset: new THREE.Vector3(),
      startScreenX: 0,
      startScreenY: 0,
      moved: false,
      pendingFlexConnection: null
    };
    const faceAlignState = {
      active: false,
      movingInstance: null,
      targetInstance: null,
      movingLocalPoint: null,
      movingLocalNormal: null
    };
    const matePickState = { active: false, slot: null, connectorA: null, connectorB: null, instanceA: null, instanceB: null };
    const fastenerInsertState = {
      active: false, part: null, ghost: null, locked: false, flip: false,
      depth: 0, lastPointer: null, target: null, localConnectorQuaternion: null, localConnectorPosition: null
    };
    const mateConnectorMarkers = new THREE.Group();
    mateConnectorMarkers.name = 'Mate Connector Markers';
    scene.add(mateConnectorMarkers);
    function clearMateConnectorMarkers() {
      while (mateConnectorMarkers.children.length) {
        const object = mateConnectorMarkers.children.pop();
        object.parent = null;
        object.geometry?.dispose?.();
        if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
        else object.material?.dispose?.();
      }
    }
    function drawMateConnectorMarker(connector, color) {
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(2.2, 16, 12),
        new THREE.MeshBasicMaterial({ color, depthTest: false })
      );
      sphere.position.fromArray(connector.worldPosition);
      sphere.renderOrder = 999;
      mateConnectorMarkers.add(sphere);
      const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(...connector.worldQuaternion));
      const arrow = new THREE.ArrowHelper(direction, sphere.position, 12, color, 3, 2);
      arrow.renderOrder = 999;
      mateConnectorMarkers.add(arrow);
    }
    const mateConnectorPreview = new THREE.Group();
    mateConnectorPreview.name = 'Mate Connector Hover Preview';
    mateConnectorPreview.visible = false;
    const matePreviewAxes = new THREE.AxesHelper(13);
    matePreviewAxes.renderOrder = 1000;
    matePreviewAxes.traverse(object => {
      if (object.material) {
        object.material.depthTest = false;
        object.material.transparent = true;
        object.material.opacity = 0.95;
      }
    });
    const matePreviewPoint = new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false })
    );
    matePreviewPoint.renderOrder = 1001;
    const matePreviewRing = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 3.8, 32),
      new THREE.MeshBasicMaterial({ color: 0x13D18D, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.95 })
    );
    matePreviewRing.renderOrder = 1000;
    mateConnectorPreview.add(matePreviewAxes, matePreviewPoint, matePreviewRing);
    scene.add(mateConnectorPreview);
    const mateDetectionStatus = document.createElement('div');
    mateDetectionStatus.id = 'mateDetectionStatus';
    Object.assign(mateDetectionStatus.style, {
      position: 'fixed', top: '16px', left: '50%', transform: 'translateX(-50%)',
      zIndex: '1200', padding: '7px 12px', borderRadius: '8px',
      background: 'rgba(24,28,36,.92)', color: '#fff', font: '600 12px/1.3 system-ui',
      border: '1px solid rgba(255,255,255,.18)', pointerEvents: 'none',
      display: 'none', whiteSpace: 'nowrap'
    });
    document.body.appendChild(mateDetectionStatus);
    function setMateDetectionStatus(kind, feature = null) {
      const labels = {
        'cylindrical-axis': 'Eje cilíndrico aproximado',
        'cylindrical-bore-blind': 'Agujero ciego estimado · centro y eje',
        'cylindrical-bore-open': 'Agujero abierto estimado · centro y eje',
        'cylindrical-boss': 'Cilindro exterior estimado · centro y eje',
        vertex: 'Vértice',
        edge: 'Punto medio de arista',
        face: 'Centro de cara',
        surface: 'Superficie'
      };
      const base = labels[kind] || 'Superficie';
      const nominal = feature?.nominalClearance
        ? ' · posible ' + feature.nominalClearance.thread + ' (si mm)'
        : '';
      mateDetectionStatus.textContent = feature?.diameter
        ? base + ' · Ø' + feature.diameter.toFixed(2) + ' u.' + nominal
        : base;
      mateDetectionStatus.style.display = 'block';
    }

    const MATE_SNAP_RADIUS_PX = 16;
    function resolveMateSnap(hit, clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const geometry = hit.object.geometry;
      const position = geometry?.attributes?.position;
      const face = hit.face;
      if (!position || !face) return { point: hit.point.clone(), kind: 'surface' };
      const indices = [face.a, face.b, face.c];
      const candidates = [];
      const addCandidate = (a, b, kind) => {
        const local = a.clone().add(b).multiplyScalar(0.5);
        const world = local.applyMatrix4(hit.object.matrixWorld);
        candidates.push({ point: world, kind });
      };
      indices.forEach(index => {
        const local = new THREE.Vector3().fromBufferAttribute(position, index);
        candidates.push({ point: local.applyMatrix4(hit.object.matrixWorld), kind: 'vertex' });
      });
      const vertices = indices.map(index => new THREE.Vector3().fromBufferAttribute(position, index));
      addCandidate(vertices[0], vertices[1], 'edge-midpoint');
      addCandidate(vertices[1], vertices[2], 'edge-midpoint');
      addCandidate(vertices[2], vertices[0], 'edge-midpoint');
      const center = vertices[0].clone().add(vertices[1]).add(vertices[2]).multiplyScalar(1 / 3)
        .applyMatrix4(hit.object.matrixWorld);
      candidates.push({ point: center, kind: 'face-center' });
      let best = null;
      let bestDistance = MATE_SNAP_RADIUS_PX;
      for (const candidate of candidates) {
        const projected = candidate.point.clone().project(activeCamera);
        const dx = (projected.x - pointer.x) * rect.width / 2;
        const dy = (projected.y - pointer.y) * rect.height / 2;
        const distance = Math.hypot(dx, dy);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = candidate;
        }
      }
      return best || { point: hit.point.clone(), kind: 'surface' };
    }

    const cylinderFeatureCache = new WeakMap();
    function getCylinderFeatureData(geometry) {
      let cached = cylinderFeatureCache.get(geometry);
      if (cached) return cached;
      const positions = geometry?.attributes?.position;
      if (!positions || positions.count < 18) return null;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const index = geometry.index;
      const availableTriangles = Math.floor((index ? index.count : positions.count) / 3);
      const triangleCount = Math.min(availableTriangles, 5000);
      const vertices = new Float32Array(triangleCount * 9);
      const normals = new Float32Array(triangleCount * 3);
      const centers = new Float32Array(triangleCount * 3);
      const areas = new Float32Array(triangleCount);
      const vertex = (corner) => {
        const vertexIndex = index ? index.getX(corner) : corner;
        return new THREE.Vector3().fromBufferAttribute(positions, vertexIndex);
      };
      for (let i = 0; i < triangleCount; i++) {
        const a = vertex(i * 3), b = vertex(i * 3 + 1), c = vertex(i * 3 + 2);
        const offset = i * 9;
        vertices.set([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z], offset);
        const ab = b.clone().sub(a), ac = c.clone().sub(a);
        const cross = new THREE.Vector3().crossVectors(ab, ac);
        const area2 = cross.length();
        const normal = cross.normalize();
        const no = i * 3;
        normals[no] = normal.x; normals[no + 1] = normal.y; normals[no + 2] = normal.z;
        centers[no] = (a.x + b.x + c.x) / 3;
        centers[no + 1] = (a.y + b.y + c.y) / 3;
        centers[no + 2] = (a.z + b.z + c.z) / 3;
        areas[i] = area2 * 0.5;
      }
      cached = {
        vertices, normals, centers, areas, triangleCount,
        radius: geometry.boundingSphere?.radius || 30
      };
      cylinderFeatureCache.set(geometry, cached);
      return cached;
    }
    function inferCylinderFeature(hit) {
      const features = getCylinderFeatureData(hit.object.geometry);
      if (!features) return null;
      const localHit = hit.point.clone().applyMatrix4(hit.object.matrixWorld.clone().invert());
      const { vertices, normals, centers, triangleCount } = features;
      const base = hit.face.normal.clone().normalize();
      const tolerance = Math.max(0.6, features.radius * 0.035);
      const toleranceSq = tolerance * tolerance;
      let axisX = 0, axisY = 0, axisZ = 0, refX = 0, refY = 0, refZ = 0, axisSamples = 0;
      for (let i = 0; i < triangleCount; i++) {
        const t = i * 9;
        const dx1 = vertices[t] - localHit.x, dy1 = vertices[t + 1] - localHit.y, dz1 = vertices[t + 2] - localHit.z;
        const dx2 = vertices[t + 3] - localHit.x, dy2 = vertices[t + 4] - localHit.y, dz2 = vertices[t + 5] - localHit.z;
        const dx3 = vertices[t + 6] - localHit.x, dy3 = vertices[t + 7] - localHit.y, dz3 = vertices[t + 8] - localHit.z;
        if (Math.min(dx1*dx1 + dy1*dy1 + dz1*dz1, dx2*dx2 + dy2*dy2 + dz2*dz2, dx3*dx3 + dy3*dy3 + dz3*dz3) > toleranceSq) continue;
        const n = i * 3;
        const nx = normals[n], ny = normals[n + 1], nz = normals[n + 2];
        if (Math.abs(base.x * nx + base.y * ny + base.z * nz) > 0.985) continue;
        let cx = base.y * nz - base.z * ny;
        let cy = base.z * nx - base.x * nz;
        let cz = base.x * ny - base.y * nx;
        const lengthSq = cx*cx + cy*cy + cz*cz;
        if (lengthSq < 1e-5) continue;
        const inv = 1 / Math.sqrt(lengthSq);
        cx *= inv; cy *= inv; cz *= inv;
        if (axisSamples && cx*refX + cy*refY + cz*refZ < 0) { cx = -cx; cy = -cy; cz = -cz; }
        if (!axisSamples) { refX = cx; refY = cy; refZ = cz; }
        axisX += cx; axisY += cy; axisZ += cz;
        axisSamples++;
      }
      const axisLengthSq = axisX*axisX + axisY*axisY + axisZ*axisZ;
      if (axisSamples < 5 || axisLengthSq < 0.2) return null;
      const axis = new THREE.Vector3(axisX, axisY, axisZ).normalize();
      const reference = Math.abs(axis.y) < 0.9
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(1, 0, 0);
      const u = new THREE.Vector3().crossVectors(axis, reference).normalize();
      const v = new THREE.Vector3().crossVectors(axis, u).normalize();
      const hitAxial = localHit.dot(axis);
      const searchRadius = Math.max(3, features.radius * 2.2);
      const axialBand = Math.max(1.5, features.radius * 0.22);
      let suu = 0, suv = 0, svv = 0, su = 0, sv = 0, count = 0;
      const samples = [];
      const point = new THREE.Vector3();
      const normal = new THREE.Vector3();
      for (let i = 0; i < triangleCount; i++) {
        const n = i * 3;
        point.set(centers[n], centers[n + 1], centers[n + 2]);
        const delta = point.clone().sub(localHit);
        const axial = delta.dot(axis);
        if (Math.abs(axial) > axialBand) continue;
        const radialDelta = delta.addScaledVector(axis, -axial);
        if (radialDelta.lengthSq() > searchRadius * searchRadius) continue;
        normal.set(normals[n], normals[n + 1], normals[n + 2]);
        if (Math.abs(normal.dot(axis)) > 0.24) continue;
        const nu = normal.dot(u), nv = normal.dot(v);
        const normalLengthSq = nu * nu + nv * nv;
        if (normalLengthSq < 0.3) continue;
        const inv = 1 / Math.sqrt(normalLengthSq);
        const a = nu * inv, b = nv * inv;
        const pu = point.dot(u), pv = point.dot(v);
        samples.push({ pu, pv, a, b, axial, nx: a, ny: b });
        suu += a * a; suv += a * b; svv += b * b;
        su += a * (a * pu + b * pv);
        sv += b * (a * pu + b * pv);
        count++;
      }
      const determinant = suu * svv - suv * suv;
      if (count < 10 || Math.abs(determinant) < 1e-5) {
        return { axis, center: null, radius: null, confidence: 'axis-only' };
      }
      const centerU = (su * svv - sv * suv) / determinant;
      const centerV = (sv * suu - su * suv) / determinant;
      const center = u.clone().multiplyScalar(centerU).addScaledVector(v, centerV);
      const radii = samples.map(sample => Math.hypot(sample.pu - centerU, sample.pv - centerV));
      const sorted = radii.slice().sort((a, b) => a - b);
      const radius = sorted[Math.floor(sorted.length / 2)];
      const residuals = radii.map(value => Math.abs(value - radius));
      const meanResidual = residuals.reduce((sum, value) => sum + value, 0) / residuals.length;
      const bins = new Set(samples.map(sample => {
        let angle = Math.atan2(sample.pv - centerV, sample.pu - centerU);
        if (angle < 0) angle += Math.PI * 2;
        return Math.floor(angle / (Math.PI * 2) * 16);
      }));
      const coverage = bins.size / 16;
      const plausibleRadius = radius > 0.35 && radius < features.radius * 1.1;
      const accurate = meanResidual < Math.max(0.35, radius * 0.045);
      if (!plausibleRadius || !accurate || coverage < 0.5) {
        return { axis, center: null, radius: null, confidence: 'axis-only' };
      }

      // Mesh winding distinguishes an internal bore (normals point toward
      // the axis) from an external cylindrical boss (normals point outward).
      const orientation = samples.reduce((sum, sample) => {
        const radialU = sample.pu - centerU, radialV = sample.pv - centerV;
        const length = Math.hypot(radialU, radialV) || 1;
        return sum + (sample.nx * radialU + sample.ny * radialV) / length;
      }, 0) / samples.length;
      const featureType = orientation < -0.15 ? 'bore' : 'boss';


      const axialValues = samples.map(sample => sample.axial).sort((a, b) => a - b);
      const minAxial = axialValues[0], maxAxial = axialValues[axialValues.length - 1];

      // Extremos axiales de la pared cilíndrica, usados para encontrar la boca del agujero.
      let wallAxialMin = Infinity, wallAxialMax = -Infinity;
      const wallTolerance = Math.max(0.45, radius * 0.12);
      for (let i = 0; i < triangleCount; i++) {
        const n = i * 3;
        point.set(centers[n], centers[n + 1], centers[n + 2]);
        const delta = point.clone().sub(center);
        const axial = delta.dot(axis);
        const radial = delta.addScaledVector(axis, -axial).length();
        normal.set(normals[n], normals[n + 1], normals[n + 2]);
        if (Math.abs(normal.dot(axis)) > 0.28 || Math.abs(radial - radius) > wallTolerance) continue;
        wallAxialMin = Math.min(wallAxialMin, axial);
        wallAxialMax = Math.max(wallAxialMax, axial);
      }
      if (!Number.isFinite(wallAxialMin) || !Number.isFinite(wallAxialMax)) {
        wallAxialMin = minAxial;
        wallAxialMax = maxAxial;
      }

      // A planar face crossing the axis near either end suggests a blind bore.
      const capTolerance = Math.max(0.8, radius * 0.08);
      let capAtMin = false, capAtMax = false;
      const capPoint = new THREE.Vector3();
      for (let i = 0; i < triangleCount; i++) {
        const n = i * 3;
        capPoint.set(centers[n], centers[n + 1], centers[n + 2]);
        const offset = capPoint.clone().sub(center);
        const axial = offset.dot(axis);
        const radial = offset.addScaledVector(axis, -offset.dot(axis)).length();
        if (radial > radius * 0.82) continue;
        const normalDot = Math.abs(normals[n] * axis.x + normals[n + 1] * axis.y + normals[n + 2] * axis.z);
        if (normalDot < 0.9) continue;
        if (Math.abs(axial - wallAxialMin) < capTolerance) capAtMin = true;
        if (Math.abs(axial - wallAxialMax) < capTolerance) capAtMax = true;
      }
      const depthType = featureType === 'bore'
        ? (capAtMin || capAtMax ? 'blind' : 'through-or-open')
        : 'external';
      const diameter = radius * 2;
      const clearanceStandards = [
        { thread: 'M2', diameter: 2.2 }, { thread: 'M2.5', diameter: 2.7 },
        { thread: 'M3', diameter: 3.2 }, { thread: 'M4', diameter: 4.3 },
        { thread: 'M5', diameter: 5.3 }, { thread: 'M6', diameter: 6.4 },
        { thread: 'M8', diameter: 8.4 }, { thread: 'M10', diameter: 10.5 }
      ];
      const nominalMatch = featureType === 'bore'
        ? clearanceStandards.map(item => ({
            ...item, delta: Math.abs(diameter - item.diameter)
          })).sort((a, b) => a.delta - b.delta)[0]
        : null;
      const nominalClearance = nominalMatch &&
        nominalMatch.delta <= Math.max(0.16, nominalMatch.diameter * 0.045)
        ? { thread: nominalMatch.thread, nominalDiameter: nominalMatch.diameter, delta: nominalMatch.delta }
        : null;
      return {
        axis, center, radius, diameter,
        confidence: 'circle-fit', featureType, depthType,
        nominalClearance,
        axialMin: wallAxialMin, axialMax: wallAxialMax,
        capAtMin, capAtMax,
        coverage, residual: meanResidual, axialRange: wallAxialMax - wallAxialMin
      };
    }
    function inferCylinderAxis(hit) {
      return inferCylinderFeature(hit)?.axis?.clone()
        .transformDirection(hit.object.matrixWorld).normalize() || null;
    }

    let matePreviewSnapKind = 'surface';
    let matePreviewCylinder = null;
    function resolveMateConnectorFeature(hit, clientX, clientY) {
      const snap = resolveMateSnap(hit, clientX, clientY);
      const cylinder = inferCylinderFeature(hit);
      if (!cylinder?.axis || !cylinder.center || !Number.isFinite(cylinder.radius)) {
        return { point: snap.point, axis: cylinder?.axis || inferCylinderAxis(hit), kind: cylinder?.axis ? 'cylindrical-axis' : snap.kind, radius: null };
      }
      // Keep the axial coordinate at the ray hit, while replacing the radial
      // offset with the fitted cylinder axis centre.
      const localHit = hit.point.clone().applyMatrix4(hit.object.matrixWorld.clone().invert());
      const axis = cylinder.axis.clone().normalize();
      const axial = axis.clone().multiplyScalar(localHit.dot(axis));
      const localAxisPoint = cylinder.center.clone().add(axial);
      const worldPoint = localAxisPoint.applyMatrix4(hit.object.matrixWorld);
      const worldAxis = axis.transformDirection(hit.object.matrixWorld).normalize();
      const kind = cylinder.featureType === 'boss'
        ? 'cylindrical-boss'
        : (cylinder.depthType === 'blind' ? 'cylindrical-bore-blind' : 'cylindrical-bore-open');
      return {
        point: worldPoint, axis: worldAxis, kind, radius: cylinder.radius,
        feature: {
          type: cylinder.featureType,
          depthType: cylinder.depthType,
          radius: cylinder.radius,
          diameter: cylinder.diameter,
          nominalClearance: cylinder.nominalClearance || null,
          center: cylinder.center.toArray(),
          axialMin: cylinder.axialMin,
          axialMax: cylinder.axialMax,
          capAtMin: cylinder.capAtMin,
          capAtMax: cylinder.capAtMax,
          confidence: cylinder.confidence,
          coverage: cylinder.coverage,
          residual: cylinder.residual,
          axialRange: cylinder.axialRange
        }
      };
    }

    function disposeFastenerGhost() {
      const ghost = fastenerInsertState.ghost;
      if (!ghost) return;
      scene.remove(ghost);
      ghost.traverse(node => {
        if (node.name === 'partEdges') {
          node.geometry?.dispose?.();
          node.material?.dispose?.();
        }
        if (node.isMesh) {
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          materials.forEach(material => material?.dispose?.());
        }
      });
      fastenerInsertState.ghost = null;
    }

    function inferFastenerHeadFrame(geometry) {
      geometry.computeBoundingBox();
      const bounds = geometry.boundingBox;
      const size = new THREE.Vector3();
      bounds.getSize(size);
      const extents = [size.x, size.y, size.z];
      const axisIndex = extents.indexOf(Math.max(...extents));
      const min = bounds.min.getComponent(axisIndex);
      const max = bounds.max.getComponent(axisIndex);
      const range = Math.max(0.001, max - min);
      const positions = geometry.attributes.position;
      let minRadius = 0, maxRadius = 0;
      const binCount = 80;
      const radialProfile = new Float32Array(binCount);
      for (let i = 0; i < positions.count; i++) {
        const point = new THREE.Vector3().fromBufferAttribute(positions, i);
        const axial = point.getComponent(axisIndex);
        const radial = Math.hypot(
          point.getComponent((axisIndex + 1) % 3),
          point.getComponent((axisIndex + 2) % 3)
        );
        if (axial <= min + range * 0.14) minRadius = Math.max(minRadius, radial);
        if (axial >= max - range * 0.14) maxRadius = Math.max(maxRadius, radial);
        const bin = THREE.MathUtils.clamp(Math.floor((axial - min) / range * binCount), 0, binCount - 1);
        radialProfile[bin] = Math.max(radialProfile[bin], radial);
      }
      const headAtMax = maxRadius >= minRadius * 1.18;
      const direction = new THREE.Vector3();
      direction.setComponent(axisIndex, headAtMax ? 1 : -1);
      const headRadius = Math.max(minRadius, maxRadius);
      const shaftThreshold = headRadius * 0.72;
      let headBase = headAtMax ? min : max;
      let foundHead = false;
      if (headAtMax) {
        for (let bin = binCount - 1; bin >= 0; bin--) {
          if (radialProfile[bin] >= shaftThreshold) foundHead = true;
          else if (foundHead) {
            headBase = min + ((bin + 1) / binCount) * range;
            break;
          }
        }
      } else {
        for (let bin = 0; bin < binCount; bin++) {
          if (radialProfile[bin] >= shaftThreshold) foundHead = true;
          else if (foundHead) {
            headBase = min + (bin / binCount) * range;
            break;
          }
        }
      }
      const connectorPosition = new THREE.Vector3();
      connectorPosition.setComponent(axisIndex, headBase);
      return {
        quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction),
        position: connectorPosition
      };
    }

    async function beginFastenerInsertion(partId) {
      cancelFastenerInsertion(false);
      const part = state.partsCatalog.find(item => item.id === partId);
      if (!part || !(part.fallbackProcedural === 'm3_phillips_screw' || /^fastener_m3x/.test(part.id))) return;
      try {
        const geometry = await getPartGeometry(part);
        const headFrame = inferFastenerHeadFrame(geometry);
        fastenerInsertState.localConnectorQuaternion = headFrame.quaternion;
        fastenerInsertState.localConnectorPosition = headFrame.position;
        const ghost = createPartMesh(geometry, part.colorHex || '#C7CDD4', part.materialColors, part.materialOptions);
        ghost.name = 'Fastener Insertion Preview';
        ghost.traverse(node => {
          if (!node.isMesh || node.name === 'partEdges') return;
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          node.material = materials.map(material => {
            const previewMaterial = material.clone();
            previewMaterial.transparent = true;
            previewMaterial.opacity = 0.62;
            previewMaterial.depthWrite = false;
            return previewMaterial;
          });
        });
        ghost.visible = false;
        ghost.renderOrder = 1000;
        scene.add(ghost);
        fastenerInsertState.active = true;
        fastenerInsertState.part = part;
        fastenerInsertState.ghost = ghost;
        fastenerInsertState.locked = false;
        fastenerInsertState.flip = false;
        fastenerInsertState.depth = 0;
        fastenerInsertState.target = null;
        fastenerInsertState.lastPointer = null;
        document.getElementById('fastenerInsertPartName').textContent = part.name;
        document.getElementById('fastenerInsertStatus').textContent = 'Mueve el cursor sobre la pared interior de un agujero cilíndrico.';
        const depthControl = document.getElementById('fastenerInsertDepth');
        depthControl.max = String(Math.max(5, Number(part.nominalLength) || 20));
        depthControl.value = '0';
        document.getElementById('fastenerInsertDepthValue').textContent = '0.0 mm';
        document.getElementById('btnAcceptFastenerInsert').disabled = true;
        document.getElementById('fastenerInsertPanel').classList.remove('hidden');
        renderer.domElement.style.cursor = 'crosshair';
        showToast('Modo insertar tornillo: busca un agujero compatible.', 'info');
      } catch (error) {
        showToast(error.message || 'No se pudo preparar el tornillo.', 'error');
      }
    }

    function getFastenerHoleTarget(clientX, clientY) {
      getPointerNDC(clientX, clientY);
      raycaster.setFromCamera(pointerNDC, activeCamera);
      const meshes = state.sceneInstances.filter(inst => inst.mesh?.visible).map(inst => inst.mesh);
      const hit = raycaster.intersectObjects(meshes, true).find(item => item.face && item.object.userData.instance);
      if (!hit) return null;
      const instance = hit.object.userData.instance;
      if (!instance) return null;
      instance.mesh.updateMatrixWorld(true);
      const cylinder = inferCylinderFeature(hit);
      if (!cylinder?.axis || !cylinder.center || cylinder.featureType !== 'bore' || !Number.isFinite(cylinder.diameter)) return null;
      const cameraLocal = activeCamera.position.clone().applyMatrix4(instance.mesh.matrixWorld.clone().invert());
      let openingAtMax;
      if (cylinder.capAtMin && !cylinder.capAtMax) openingAtMax = true;
      else if (cylinder.capAtMax && !cylinder.capAtMin) openingAtMax = false;
      else openingAtMax = cameraLocal.dot(cylinder.axis) >= (cylinder.axialMin + cylinder.axialMax) * 0.5;
      const axial = openingAtMax ? cylinder.axialMax : cylinder.axialMin;
      const localPoint = cylinder.center.clone().addScaledVector(cylinder.axis, axial);
      const worldPoint = localPoint.clone().applyMatrix4(instance.mesh.matrixWorld);
      const localOutward = cylinder.axis.clone().multiplyScalar(openingAtMax ? 1 : -1);
      const worldOutward = localOutward.transformDirection(instance.mesh.matrixWorld).normalize();
      if (fastenerInsertState.flip) worldOutward.negate();
      const worldFrame = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), worldOutward);
      const screwLocalFrame = fastenerInsertState.localConnectorQuaternion?.clone() || new THREE.Quaternion();
      const objectQuaternion = worldFrame.clone().multiply(screwLocalFrame.clone().invert());
      const localHeadBase = fastenerInsertState.localConnectorPosition || new THREE.Vector3();
      const headBaseWorldOffset = localHeadBase.clone().applyQuaternion(objectQuaternion);
      const depth = fastenerInsertState.depth;
      const objectPosition = worldPoint.clone().sub(headBaseWorldOffset).addScaledVector(worldOutward, -depth);
      const connectorWorldPosition = worldPoint.clone().addScaledVector(worldOutward, -depth);
      const connectorPosition = connectorWorldPosition.clone().applyMatrix4(instance.mesh.matrixWorld.clone().invert());
      const connectorQuaternion = instance.mesh.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(worldFrame);
      const screwDiameter = Number(fastenerInsertState.part?.diameter) || 3;
      const clearance = cylinder.diameter - screwDiameter;
      return {
        instance, hit, cylinder, worldPoint, worldOutward, worldFrame,
        objectPosition, objectQuaternion, screwLocalFrame,
        connectorA: { position: connectorPosition.toArray(), quaternion: connectorQuaternion.toArray(), feature: {
          type: 'bore', diameter: cylinder.diameter, depthType: cylinder.depthType,
          nominalClearance: cylinder.nominalClearance || null, confidence: cylinder.confidence
        }},
        compatible: clearance >= -0.12,
        clearance
      };
    }

    function applyFastenerGhostPose(target) {
      if (!target || !fastenerInsertState.ghost) return;
      const localHeadBase = fastenerInsertState.localConnectorPosition || new THREE.Vector3();
      const headBaseWorldOffset = localHeadBase.clone().applyQuaternion(target.objectQuaternion);
      const objectPosition = target.worldPoint.clone().sub(headBaseWorldOffset).addScaledVector(target.worldOutward, -fastenerInsertState.depth);
      fastenerInsertState.ghost.position.copy(objectPosition);
      fastenerInsertState.ghost.quaternion.copy(target.objectQuaternion);
      fastenerInsertState.ghost.visible = true;
      const connectorWorldPosition = target.worldPoint.clone().addScaledVector(target.worldOutward, -fastenerInsertState.depth);
      target.connectorA.position = connectorWorldPosition.applyMatrix4(target.instance.mesh.matrixWorld.clone().invert()).toArray();
    }

    function updateFastenerInsertionPreview(clientX, clientY) {
      if (!fastenerInsertState.active || fastenerInsertState.locked) return;
      fastenerInsertState.lastPointer = { x: clientX, y: clientY };
      const target = getFastenerHoleTarget(clientX, clientY);
      if (!target) {
        if (fastenerInsertState.ghost) fastenerInsertState.ghost.visible = false;
        fastenerInsertState.target = null;
        document.getElementById('btnAcceptFastenerInsert').disabled = true;
        document.getElementById('fastenerInsertStatus').textContent = 'No se detecta un agujero cilíndrico. Apunta a la pared interior del agujero.';
        return;
      }
      fastenerInsertState.target = target;
      applyFastenerGhostPose(target);
      const diameterText = target.cylinder.diameter.toFixed(2);
      const match = target.cylinder.nominalClearance?.thread;
      document.getElementById('fastenerInsertStatus').textContent = target.compatible
        ? `Agujero Ø${diameterText} detectado${match ? ` · posible ${match}` : ''}. Haz clic para fijar esta selección.`
        : `Agujero Ø${diameterText}: es menor que el diámetro del tornillo (${fastenerInsertState.part.diameter} mm).`;
      document.getElementById('btnAcceptFastenerInsert').disabled = true;
    }

    function cancelFastenerInsertion(showMessage = true) {
      if (!fastenerInsertState.active && !fastenerInsertState.ghost) return;
      disposeFastenerGhost();
      fastenerInsertState.active = false;
      fastenerInsertState.part = null;
      fastenerInsertState.locked = false;
      fastenerInsertState.target = null;
      fastenerInsertState.lastPointer = null;
      document.getElementById('fastenerInsertPanel')?.classList.add('hidden');
      const acceptButton = document.getElementById('btnAcceptFastenerInsert');
      if (acceptButton) acceptButton.disabled = true;
      renderer.domElement.style.cursor = '';
      if (showMessage) showToast('Inserción de tornillo cancelada.', 'info');
    }

    async function acceptFastenerInsertion() {
      const target = fastenerInsertState.target;
      const part = fastenerInsertState.part;
      if (!fastenerInsertState.active || !target || !part || !target.compatible) return;
      const localHeadBase = fastenerInsertState.localConnectorPosition || new THREE.Vector3();
      const position = target.worldPoint.clone().sub(localHeadBase.clone().applyQuaternion(target.objectQuaternion))
        .addScaledVector(target.worldOutward, -fastenerInsertState.depth);
      const quaternion = target.objectQuaternion.clone();
      let screw = null;
      let mate = null;
      try {
        screw = await addPartInstanceToScene(part.id, { position: position.toArray(), quaternion: quaternion.toArray(), silent: true });
        if (!screw) throw new Error('No se pudo crear la instancia del tornillo.');
        mate = createMateRecord('fastened', target.instance, screw);
        mate.connectorA = target.connectorA;
        mate.connectorB = { position: fastenerInsertState.localConnectorPosition.toArray(), quaternion: target.screwLocalFrame.toArray() };
        mate.connectorFeatures = { A: target.connectorA.feature, B: { type: 'screw-axis', diameter: part.diameter } };
        state.mates.push(mate);
        solveMateSet(THREE, [mate], state.sceneInstances);
        selectInstance(screw);
        pushHistorySnapshot();
        scheduleAutoSave();
        renderMateList();
        cancelFastenerInsertion(false);
        showToast('Tornillo insertado y vinculado al agujero.', 'success');
      } catch (error) {
        if (mate) state.mates = state.mates.filter(item => item !== mate);
        if (screw) {
          scene.remove(screw.mesh);
          state.sceneInstances = state.sceneInstances.filter(item => item !== screw);
          updateSceneCountBadge();
        }
        showToast(error.message || 'No se pudo insertar el tornillo.', 'error');
      }
    }

    renderer.domElement.addEventListener('pointermove', event => {
      if (fastenerInsertState.active && !fastenerInsertState.locked) updateFastenerInsertionPreview(event.clientX, event.clientY);
    });
    renderer.domElement.addEventListener('pointerdown', event => {
      if (!fastenerInsertState.active || event.button !== 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      fastenerInsertState.locked = false;
      updateFastenerInsertionPreview(event.clientX, event.clientY);
      if (!fastenerInsertState.target) {
        showToast('No se detectó un agujero válido. Selecciona la pared interior del agujero.', 'warning');
        return;
      }
      if (!fastenerInsertState.target.compatible) {
        showToast('El agujero detectado es demasiado pequeño para este tornillo.', 'warning');
        return;
      }
      fastenerInsertState.locked = true;
      document.getElementById('btnAcceptFastenerInsert').disabled = false;
      document.getElementById('fastenerInsertStatus').textContent = 'Agujero seleccionado. Ajusta la profundidad o invierte el tornillo y confirma la inserción.';
    }, true);

    document.getElementById('fastenerInsertDepth')?.addEventListener('input', event => {
      fastenerInsertState.depth = Number(event.target.value) || 0;
      document.getElementById('fastenerInsertDepthValue').textContent = fastenerInsertState.depth.toFixed(1) + ' mm';
      if (fastenerInsertState.target) applyFastenerGhostPose(fastenerInsertState.target);
    });
    document.getElementById('btnFlipFastenerInsert')?.addEventListener('click', () => {
      fastenerInsertState.flip = !fastenerInsertState.flip;
      const pointer = fastenerInsertState.lastPointer;
      if (pointer && fastenerInsertState.target) {
        fastenerInsertState.locked = false;
        updateFastenerInsertionPreview(pointer.x, pointer.y);
        fastenerInsertState.locked = true;
        document.getElementById('btnAcceptFastenerInsert').disabled = !fastenerInsertState.target?.compatible;
      }
    });
    document.getElementById('btnAcceptFastenerInsert')?.addEventListener('click', acceptFastenerInsertion);
    document.getElementById('btnCancelFastenerInsert')?.addEventListener('click', () => cancelFastenerInsertion(true));
    document.getElementById('btnCloseFastenerInsert')?.addEventListener('click', () => cancelFastenerInsertion(true));

    function updateMateConnectorPreview(clientX, clientY) {
      if (!matePickState.active) {
        mateConnectorPreview.visible = false;
        matePreviewCylinder = null;
        return;
      }
      getPointerNDC(clientX, clientY);
      raycaster.setFromCamera(pointerNDC, activeCamera);
      const meshes = state.sceneInstances.filter(inst => inst.mesh?.visible).map(inst => inst.mesh);
      const hit = raycaster.intersectObjects(meshes, true).find(item => item.face && item.object.userData.instance);
      if (!hit) {
        mateConnectorPreview.visible = false;
        matePreviewCylinder = null;
        return;
      }
      const feature = resolveMateConnectorFeature(hit, clientX, clientY);
      matePreviewSnapKind = feature.kind;
      matePreviewCylinder = feature.feature ? feature : null;
      setMateDetectionStatus(matePreviewSnapKind, feature.feature);
      const worldNormal = feature.axis || hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
      const worldQuaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), worldNormal);
      mateConnectorPreview.position.copy(feature.point);
      mateConnectorPreview.quaternion.copy(worldQuaternion);
      matePreviewRing.quaternion.identity();
      matePreviewRing.position.set(0, 0, 0.15);
      matePreviewRing.scale.setScalar(feature.kind === 'surface' ? 1 : 1.35);
      mateConnectorPreview.visible = true;
    }
    renderer.domElement.addEventListener('pointermove', event => {
      if (matePickState.active) updateMateConnectorPreview(event.clientX, event.clientY);
      else mateConnectorPreview.visible = false;
    });

    function beginMateConnectorPick(slot) {
      matePickState.active = true;
      matePickState.slot = slot;
      document.getElementById('matesModal')?.classList.add('hidden');
      showToast(slot === 'A' ? 'Selecciona una cara, agujero o punto de la primera pieza.' : 'Selecciona una cara, agujero o punto de la segunda pieza.', 'info');
      renderer.domElement.style.cursor = 'crosshair';
    }
    function handleMateConnectorPick(clientX, clientY) {
      getPointerNDC(clientX, clientY);
      raycaster.setFromCamera(pointerNDC, activeCamera);
      const meshes = state.sceneInstances.filter(inst => inst.mesh?.visible).map(inst => inst.mesh);
      const hit = raycaster.intersectObjects(meshes, true).find(item => item.face && item.object.userData.instance);
      if (!hit) {
        showToast('No se detectó una superficie válida. Intenta de nuevo.', 'warning');
        return;
      }
      const instance = hit.object.userData.instance;
      instance.mesh.updateMatrixWorld(true);
      const feature = resolveMateConnectorFeature(hit, clientX, clientY);
      const worldPoint = feature.point.clone();
      const localPoint = instance.mesh.worldToLocal(worldPoint.clone());
      const worldNormal = (feature.axis || hit.face.normal.clone().transformDirection(hit.object.matrixWorld)).normalize();
      const localNormal = worldNormal.clone().transformDirection(instance.mesh.matrixWorld.clone().invert()).normalize();
      const localQuaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), localNormal);
      const connector = {
        position: localPoint.toArray(),
        quaternion: localQuaternion.toArray(),
        worldPosition: worldPoint.toArray(),
        worldQuaternion: instance.mesh.getWorldQuaternion(new THREE.Quaternion()).multiply(localQuaternion).toArray(),
        feature: feature.feature || null
      };
      if (matePickState.slot === 'A') {
        matePickState.connectorA = connector;
        matePickState.instanceA = instance;
        const selectA = document.getElementById('mateInstanceA');
        if (selectA) selectA.value = instance.uid;
        matePickState.slot = 'B';
        showToast('Conector 1 definido. Ahora selecciona la segunda pieza.', 'success');
        renderer.domElement.style.cursor = 'crosshair';
      } else {
        if (instance === matePickState.instanceA) {
          showToast('El segundo conector debe pertenecer a otra pieza.', 'warning');
          return;
        }
        matePickState.connectorB = connector;
        matePickState.instanceB = instance;
        const featureA = matePickState.connectorA?.feature;
        const featureB = connector.feature;
        if (featureA && featureB) {
          const sameFeatureClass = featureA.type === featureB.type;
          const diameterDelta = Math.abs(featureA.diameter - featureB.diameter);
          const scaleTolerance = Math.max(0.25, Math.min(featureA.diameter, featureB.diameter) * 0.08);
          const compatibleDiameter = diameterDelta <= scaleTolerance;
          const suggestedType = !sameFeatureClass ? 'cylindrical' : 'fastened';
          const mateTypeSelect = document.getElementById('mateType');
          if (mateTypeSelect && compatibleDiameter) mateTypeSelect.value = suggestedType;
          const diameterText = featureA.diameter.toFixed(2) + ' / ' + featureB.diameter.toFixed(2) + ' unidades';
          showToast(
            compatibleDiameter
              ? 'Geometrías cilíndricas compatibles (' + diameterText + '). Se sugiere ' + (suggestedType === 'cylindrical' ? 'Cylindrical' : 'Fastened') + '.'
              : 'Se detectaron cilindros, pero sus diámetros difieren (' + diameterText + '). Revisa el ajuste.',
            compatibleDiameter ? 'success' : 'warning'
          );
        }
        const selectB = document.getElementById('mateInstanceB');
        if (selectB) selectB.value = instance.uid;
        matePickState.active = false;
        renderer.domElement.style.cursor = '';
        document.getElementById('matePickAStatus').textContent = state.partsCatalog.find(p => p.id === matePickState.instanceA.partId)?.name || 'Pieza 1';
        document.getElementById('matePickBStatus').textContent = state.partsCatalog.find(p => p.id === matePickState.instanceB.partId)?.name || 'Pieza 2';
        document.getElementById('btnPreviewMate').disabled = false;
        drawMateConnectorMarker(matePickState.connectorA, 0x13D18D);
        drawMateConnectorMarker(matePickState.connectorB, 0x567DF6);
        showToast('Conectores definidos. Configura la relación y créala.', 'success');
        document.getElementById('matesModal')?.classList.remove('hidden');
      }
    }
    const joinMode = {
      active: false,
      awaitingPort: false,
      pieces: [],
      moving: null,
      receiver: null,
      axis: null,
      connector: null,
      ports: [],
      selectedMovingPortIndex: null,
      awaitingMovingPort: false
    };
    const flexEditor = {
      active: false,
      instance: null,
      handlesGroup: null,
      handles: [],
      draggingIndex: -1,
      dragOffset: new THREE.Vector3(),
      dragStartX: 0,
      dragStartY: 0,
      moved: false
    };
    const marqueeState = {
      active: false,
      startX: 0,
      startY: 0
    };
    const TOUCH_TAP_THRESHOLD_PX = 10;
    const touchNavState = {
      activePointers: new Set(),
      hadMultiTouch: false,
      tapCandidate: null
    };
    let rightClickDownPos = null;

    function getPointerNDC(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    function pickInstanceAt(clientX, clientY) {
      getPointerNDC(clientX, clientY);
      raycaster.setFromCamera(pointerNDC, activeCamera);
      const meshes = state.sceneInstances.filter(i => i.mesh && i.mesh.visible).map(i => i.mesh);
      const hits = raycaster.intersectObjects(meshes, true);
      if (hits.length > 0) {
        return hits[0].object.userData.instance || null;
      }
      return null;
    }

    function pickFaceHitAt(clientX, clientY) {
      getPointerNDC(clientX, clientY);
      raycaster.setFromCamera(pointerNDC, activeCamera);
      const meshes = state.sceneInstances.filter(inst => inst.mesh?.visible).map(inst => inst.mesh);
      return raycaster.intersectObjects(meshes, true)
        .find(hit => hit.face && hit.object.userData.instance) || null;
    }

    function cancelFaceAlignment(notify = false) {
      faceAlignState.active = false;
      faceAlignState.movingInstance = null;
      faceAlignState.targetInstance = null;
      faceAlignState.movingLocalPoint = null;
      faceAlignState.movingLocalNormal = null;
      updateFaceAlignButton();
      setStatus('');
      if (notify) showToast('Alineación de caras cancelada.', 'info');
    }

    function startFaceAlignment() {
      if (joinMode.active) stopJoinMode(false);
      if (faceAlignState.active) {
        cancelFaceAlignment(true);
        return;
      }
      const members = getActiveSelectionMembers();
      if (members.length !== 2 || !state.selectedInstance) {
        showToast('Selecciona exactamente dos piezas con Shift+Clic.', 'warning');
        return;
      }
      const movingInstance = state.selectedInstance;
      const targetInstance = members.find(inst => inst !== movingInstance);
      if (!targetInstance) return;
      closeFlexibleEditor();
      if (state.transformMode !== 'drag') setToolMode('drag');
      faceAlignState.active = true;
      faceAlignState.movingInstance = movingInstance;
      faceAlignState.targetInstance = targetInstance;
      faceAlignState.movingLocalPoint = null;
      faceAlignState.movingLocalNormal = null;
      updateFaceAlignButton();
      setStatus(`Alinear caras: elige una cara de ${state.partsCatalog.find(part => part.id === movingInstance.partId)?.name || 'la pieza móvil'}.`);
      showToast('Primero elige la cara de la última pieza seleccionada.', 'info');
    }

    function handleFaceAlignmentPick(clientX, clientY) {
      const hit = pickFaceHitAt(clientX, clientY);
      if (!hit) {
        showToast('Haz clic sobre una cara de una pieza.', 'warning');
        return;
      }
      const hitInstance = hit.object.userData.instance;
      if (!faceAlignState.movingLocalPoint) {
        if (hitInstance !== faceAlignState.movingInstance) {
          showToast('Primero elige una cara de la última pieza seleccionada.', 'warning');
          return;
        }
        hit.object.updateMatrixWorld(true);
        const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
        const worldNormal = hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
        const rootWorldQuaternion = faceAlignState.movingInstance.mesh.getWorldQuaternion(new THREE.Quaternion());
        faceAlignState.movingLocalPoint = faceAlignState.movingInstance.mesh.worldToLocal(hit.point.clone());
        faceAlignState.movingLocalNormal = worldNormal.applyQuaternion(rootWorldQuaternion.invert()).normalize();
        const targetPart = state.partsCatalog.find(part => part.id === faceAlignState.targetInstance.partId);
        setStatus(`Alinear caras: ahora elige la cara objetivo de ${targetPart?.name || 'la otra pieza'}.`);
        showToast('Ahora elige la cara objetivo de la otra pieza.', 'info');
        return;
      }
      if (hitInstance !== faceAlignState.targetInstance) {
        showToast('El segundo clic debe ser sobre la otra pieza seleccionada.', 'warning');
        return;
      }

      hit.object.updateMatrixWorld(true);
      const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
      const targetNormal = hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
      const movingInstance = faceAlignState.movingInstance;
      const currentWorldQuaternion = movingInstance.mesh.getWorldQuaternion(new THREE.Quaternion());
      const movingNormal = faceAlignState.movingLocalNormal.clone().applyQuaternion(currentWorldQuaternion).normalize();
      const rotationDelta = new THREE.Quaternion().setFromUnitVectors(movingNormal, targetNormal.clone().negate());
      const finalQuaternion = rotationDelta.multiply(currentWorldQuaternion);
      const targetPoint = hit.point.clone();
      const rotatedMovingPoint = faceAlignState.movingLocalPoint.clone().applyQuaternion(finalQuaternion);
      movingInstance.mesh.quaternion.copy(finalQuaternion);
      movingInstance.mesh.position.copy(targetPoint.sub(rotatedMovingPoint));
      movingInstance.mesh.updateMatrixWorld(true);
      releaseHingeAttachmentsForMoved([movingInstance]);
      updateHingeAttachments(movingInstance);

      cancelFaceAlignment();
      attachGizmoToSelection();
      updateInspectorUI();
      pushHistorySnapshot();
      scheduleAutoSave();
      showToast('Las caras quedaron alineadas.', 'success');
    }

    function hideCanvasOverlays() {
      document.getElementById('canvasContextMenu')?.classList.add('hidden');
      document.getElementById('quickPiecePopover')?.classList.add('hidden');
      quickJointRotationDragState = null;
      disposeQuickJointRotationGizmo();
      if (state.transformMode === 'rotate' && getActiveSelectionMembers().length) attachGizmoToSelection();
    }

    let quickJointAxisSliderState = null;
    let quickJointRotationDragState = null;
    let quickJointRotationDisplayAngle = 0;
    let quickJointRotationGizmo = null;
    let selectionRotationGizmo = null;
    let selectionRotationDragState = null;
    let selectionRotationPreferredAxis = 'y';
    const quickJointRotationRaycaster = new THREE.Raycaster();
    const quickJointRotationNdc = new THREE.Vector2();

    function getConnectorAxisConnection(connector) {
      if (!connector?.mesh || !connector.mesh.visible) return null;
      const connectorPorts = getInstanceWorldPorts(connector);
      for (const axis of state.sceneInstances) {
        if (axis === connector || !axis.mesh?.visible || state.partsCatalog.find(item => item.id === axis.partId)?.category !== 'Ejes') continue;
        const axisPorts = getInstanceWorldPorts(axis);
        for (const connectorPort of connectorPorts.filter(port => port.type === 'hole' || port.type === 'blindHole' || port.type === 'slot')) {
          const axisPort = axisPorts.find(port => port.type === 'clip' && port.worldAxisDir &&
            arePortsConnected(connectorPort, port));
          if (axisPort) return { connectorPort, axisPort, axis };
        }
      }
      return null;
    }

    function disposeQuickJointRotationGizmo() {
      if (!quickJointRotationGizmo) return;
      scene.remove(quickJointRotationGizmo.group);
      quickJointRotationGizmo.group.traverse(object => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach(material => {
          material.map?.dispose();
          material.dispose();
        });
        else if (object.material) {
          object.material.map?.dispose();
          object.material.dispose();
        }
      });
      quickJointRotationGizmo = null;
    }

    function updateQuickJointRotationGizmoPose() {
      const gizmo = quickJointRotationGizmo;
      if (!gizmo) return false;
      const connector = state.sceneInstances.find(instance => instance.uid === gizmo.connectorUid);
      const connection = getConnectorAxisConnection(connector);
      if (!connector?.mesh?.visible || !connection || connection.axis.uid !== gizmo.axisUid) {
        disposeQuickJointRotationGizmo();
        return false;
      }
      gizmo.pivot.copy(connection.connectorPort.worldPos);
      gizmo.axisDirection.copy(connection.axisPort.worldAxisDir || connection.axisPort.worldDir).normalize();
      gizmo.group.position.copy(gizmo.pivot);
      gizmo.group.quaternion.setFromUnitVectors(gizmo.localNormal, gizmo.axisDirection);
      gizmo.group.updateMatrixWorld(true);
      gizmo.basisX.set(1, 0, 0).applyQuaternion(gizmo.group.quaternion).normalize();
      gizmo.basisY.set(0, 1, 0).applyQuaternion(gizmo.group.quaternion).normalize();
      return true;
    }

    function showQuickJointRotationGizmo(connector, connection) {
      disposeSelectionRotationGizmo();
      disposeQuickJointRotationGizmo();
      if (!connector?.mesh || !connection || isInstanceLocked(connector) || isInstanceLocked(connection.axis)) return;
      connector.mesh.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(connector.mesh);
      const size = new THREE.Vector3();
      bounds.getSize(size);
      const radius = Math.max(size.x, size.y, size.z) * 1.15 + 18;
      const group = new THREE.Group();
      group.name = 'quick-joint-rotation-gizmo';

      const band = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.70, radius, 96),
        new THREE.MeshBasicMaterial({
          color: 0x25b9eb,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.26,
          depthTest: false,
          depthWrite: false
        })
      );
      band.renderOrder = 1000;
      band.userData.quickJointRotationHandle = true;
      group.add(band);

      const outline = new THREE.Mesh(
        new THREE.TorusGeometry(radius, Math.max(0.35, radius * 0.006), 5, 128),
        new THREE.MeshBasicMaterial({ color: 0x159dcc, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false })
      );
      outline.renderOrder = 1001;
      group.add(outline);

      const tickPositions = [];
      for (let index = 0; index < 16; index++) {
        const angle = index * Math.PI / 8;
        const innerRadius = radius * (index % 4 === 0 ? 0.87 : 0.92);
        const outerRadius = radius * 1.025;
        tickPositions.push(
          Math.cos(angle) * innerRadius, Math.sin(angle) * innerRadius, 0.08,
          Math.cos(angle) * outerRadius, Math.sin(angle) * outerRadius, 0.08
        );
      }
      const tickGeometry = new THREE.BufferGeometry();
      tickGeometry.setAttribute('position', new THREE.Float32BufferAttribute(tickPositions, 3));
      const ticks = new THREE.LineSegments(tickGeometry, new THREE.LineBasicMaterial({
        color: 0x087ca8,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
        depthWrite: false
      }));
      ticks.renderOrder = 1002;
      group.add(ticks);

      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 176;
      labelCanvas.height = 64;
      const labelTexture = new THREE.CanvasTexture(labelCanvas);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({
        map: labelTexture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        sizeAttenuation: true
      }));
      label.position.set(radius * 0.78, -radius * 0.68, 0.1);
      label.scale.set(radius * 0.70, radius * 0.25, 1);
      label.renderOrder = 1003;
      label.userData.labelCanvas = labelCanvas;
      label.userData.labelTexture = labelTexture;
      group.add(label);

      scene.add(group);
      quickJointRotationGizmo = {
        group,
        band,
        radius,
        connectorUid: connector.uid,
        axisUid: connection.axis.uid,
        localNormal: new THREE.Vector3(0, 0, 1),
        pivot: new THREE.Vector3(),
        axisDirection: new THREE.Vector3(),
        basisX: new THREE.Vector3(),
        basisY: new THREE.Vector3(),
        label
      };
      updateQuickJointRotationGizmoPose();
      updateQuickJointRotationDisplay(0);
    }

    function getQuickJointRotationPointerData(event, requireRingHit = false) {
      if (!quickJointRotationGizmo || !updateQuickJointRotationGizmoPose()) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      quickJointRotationNdc.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );
      quickJointRotationRaycaster.setFromCamera(quickJointRotationNdc, activeCamera);
      const gizmo = quickJointRotationGizmo;
      if (requireRingHit && !quickJointRotationRaycaster.intersectObject(gizmo.band, false).length) return null;
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(gizmo.axisDirection, gizmo.pivot);
      const point = quickJointRotationRaycaster.ray.intersectPlane(plane, new THREE.Vector3());
      if (!point) return null;
      const fromPivot = point.sub(gizmo.pivot);
      return {
        angle: Math.atan2(fromPivot.dot(gizmo.basisY), fromPivot.dot(gizmo.basisX)),
        radius: fromPivot.length()
      };
    }

    function disposeSelectionRotationGizmo() {
      if (!selectionRotationGizmo) return;
      scene.remove(selectionRotationGizmo.group);
      selectionRotationGizmo.group.traverse(object => {
        object.geometry?.dispose();
        if (Array.isArray(object.material)) object.material.forEach(material => {
          material.map?.dispose();
          material.dispose();
        });
        else if (object.material) {
          object.material.map?.dispose();
          object.material.dispose();
        }
      });
      selectionRotationGizmo = null;
      selectionRotationDragState = null;
    }

    function getRotationSelectionMembers() {
      const selected = getActiveSelectionMembers();
      return selected.length === 1
        ? getConnectedAssemblyMembers(selected[0], selected)
        : selected;
    }

    function updateSelectionRotationGizmoPose() {
      const gizmo = selectionRotationGizmo;
      if (!gizmo) return false;
      const members = getRotationSelectionMembers().filter(member => member.mesh?.visible);
      if (!members.length) {
        disposeSelectionRotationGizmo();
        return false;
      }
      gizmo.members = members;
      const pivot = new THREE.Vector3();
      const bounds = new THREE.Box3();
      members.forEach(member => {
        member.mesh.updateMatrixWorld(true);
        pivot.add(member.mesh.position);
        bounds.expandByObject(member.mesh);
      });
      pivot.divideScalar(members.length);
      gizmo.pivot.copy(pivot);
      gizmo.group.position.copy(pivot);
      gizmo.group.updateMatrixWorld(true);
      gizmo.rings.forEach(ring => {
        ring.axisDirection.set(ring.axis === 'x' ? 1 : 0, ring.axis === 'y' ? 1 : 0, ring.axis === 'z' ? 1 : 0);
        ring.group.quaternion.setFromUnitVectors(ring.localNormal, ring.axisDirection);
        ring.group.updateMatrixWorld(true);
        ring.basisX.set(1, 0, 0).applyQuaternion(ring.group.quaternion).normalize();
        ring.basisY.set(0, 1, 0).applyQuaternion(ring.group.quaternion).normalize();
      });
      return true;
    }

    function showSelectionRotationGizmo() {
      disposeSelectionRotationGizmo();
      const members = getRotationSelectionMembers().filter(member => member.mesh?.visible);
      if (!members.length) return;
      const bounds = new THREE.Box3();
      members.forEach(member => {
        member.mesh.updateMatrixWorld(true);
        bounds.expandByObject(member.mesh);
      });
      const size = new THREE.Vector3();
      bounds.getSize(size);
      const radius = Math.max(size.x, size.y, size.z, 24) * 1.2 + 16;
      const group = new THREE.Group();
      group.name = 'selection-rotation-gizmo';
      const axes = [
        { axis: 'x', color: 0xef5350 },
        { axis: 'y', color: 0x35c98a },
        { axis: 'z', color: 0x28b8e8 }
      ];
      const rings = axes.map(({ axis, color }) => {
        const ringGroup = new THREE.Group();
        const band = new THREE.Mesh(
          new THREE.RingGeometry(radius * 0.72, radius, 96),
          new THREE.MeshBasicMaterial({
            color,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: axis === selectionRotationPreferredAxis ? 0.3 : 0.13,
            depthTest: false,
            depthWrite: false
          })
        );
        band.renderOrder = 1000;
        ringGroup.add(band);
        const outline = new THREE.Mesh(
          new THREE.TorusGeometry(radius, Math.max(0.35, radius * 0.006), 5, 128),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: axis === selectionRotationPreferredAxis ? 0.95 : 0.55, depthTest: false, depthWrite: false })
        );
        outline.renderOrder = 1001;
        ringGroup.add(outline);

        const positions = [];
        for (let index = 0; index < 16; index++) {
          const angle = index * Math.PI / 8;
          const innerRadius = radius * (index % 4 === 0 ? 0.86 : 0.92);
          positions.push(
            Math.cos(angle) * innerRadius, Math.sin(angle) * innerRadius, 0.08,
            Math.cos(angle) * radius * 1.025, Math.sin(angle) * radius * 1.025, 0.08
          );
        }
        const ticksGeometry = new THREE.BufferGeometry();
        ticksGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        const ticks = new THREE.LineSegments(ticksGeometry, new THREE.LineBasicMaterial({
          color, transparent: true, opacity: 0.75, depthTest: false, depthWrite: false
        }));
        ticks.renderOrder = 1002;
        ringGroup.add(ticks);

        const labelCanvas = document.createElement('canvas');
        labelCanvas.width = 176;
        labelCanvas.height = 64;
        const labelTexture = new THREE.CanvasTexture(labelCanvas);
        const label = new THREE.Sprite(new THREE.SpriteMaterial({
          map: labelTexture, transparent: true, depthTest: false, depthWrite: false
        }));
        label.position.set(radius * 0.78, -radius * 0.68, 0.1);
        label.scale.set(radius * 0.58, radius * 0.22, 1);
        label.renderOrder = 1003;
        label.userData.labelCanvas = labelCanvas;
        label.userData.labelTexture = labelTexture;
        ringGroup.add(label);
        group.add(ringGroup);
        return {
          axis,
          group: ringGroup,
          band,
          radius,
          localNormal: new THREE.Vector3(0, 0, 1),
          axisDirection: new THREE.Vector3(),
          basisX: new THREE.Vector3(),
          basisY: new THREE.Vector3(),
          label
        };
      });
      scene.add(group);
      selectionRotationGizmo = { group, rings, members, pivot: new THREE.Vector3() };
      updateSelectionRotationGizmoPose();
      rings.forEach(ring => updateSelectionRotationAngleLabel(ring, 0));
    }

    function updateSelectionRotationAngleLabel(ring, angleRad) {
      const canvas = ring?.label?.userData.labelCanvas;
      const texture = ring?.label?.userData.labelTexture;
      if (!canvas || !texture) return;
      const context = canvas.getContext('2d');
      const degrees = Math.round(THREE.MathUtils.radToDeg(angleRad) * 10) / 10;
      const display = `${Number.isInteger(degrees) ? degrees.toFixed(0) : degrees.toFixed(1)}°`;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = 'rgba(255,255,255,0.96)';
      context.strokeStyle = `#${ring.band.material.color.getHexString()}`;
      context.lineWidth = 3;
      context.beginPath();
      context.roundRect(3, 3, canvas.width - 6, canvas.height - 6, 14);
      context.fill();
      context.stroke();
      context.fillStyle = '#17212b';
      context.font = 'bold 30px sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(display, canvas.width / 2, canvas.height / 2);
      texture.needsUpdate = true;
    }

    function getSelectionRotationPointerData(event, requireRingHit = false) {
      if (!selectionRotationGizmo || !updateSelectionRotationGizmoPose()) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      quickJointRotationNdc.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );
      quickJointRotationRaycaster.setFromCamera(quickJointRotationNdc, activeCamera);
      const gizmo = selectionRotationGizmo;
      const hit = quickJointRotationRaycaster.intersectObjects(gizmo.rings.map(ring => ring.band), false)[0];
      if (requireRingHit && !hit) return null;
      const ring = selectionRotationDragState?.ring || (hit && gizmo.rings.find(item => item.band === hit.object));
      if (!ring) return null;
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(ring.axisDirection, gizmo.pivot);
      const point = quickJointRotationRaycaster.ray.intersectPlane(plane, new THREE.Vector3());
      if (!point) return null;
      const fromPivot = point.sub(gizmo.pivot);
      return {
        ring,
        angle: Math.atan2(fromPivot.dot(ring.basisY), fromPivot.dot(ring.basisX)),
        radius: fromPivot.length()
      };
    }

    function rotateConnectorAroundConnectedAxis(connector, angleRad, recordHistory = true) {
      const connection = getConnectorAxisConnection(connector);
      if (!connection || isInstanceLocked(connector) || isInstanceLocked(connection.axis)) return false;
      const pivot = connection.connectorPort.worldPos.clone();
      const axis = (connection.axisPort.worldAxisDir || connection.axisPort.worldDir).clone().normalize();
      const rotation = new THREE.Quaternion().setFromAxisAngle(axis, angleRad);
      connector.mesh.position.sub(pivot).applyQuaternion(rotation).add(pivot);
      connector.mesh.quaternion.premultiply(rotation);
      connector.mesh.updateMatrixWorld(true);

      const connectorPort = getInstanceWorldPorts(connector).find(port => port.index === connection.connectorPort.index);
      const axisPort = getInstanceWorldPorts(connection.axis).find(port => port.index === connection.axisPort.index);
      if (!connectorPort || !axisPort || !arePortsConnected(connectorPort, axisPort)) {
        connector.mesh.position.sub(pivot).applyQuaternion(rotation.clone().invert()).add(pivot);
        connector.mesh.quaternion.premultiply(rotation.clone().invert());
        connector.mesh.updateMatrixWorld(true);
        showToast('No se pudo girar el conector manteniendo el acople.', 'warning');
        return false;
      }
      state.anchoredFlexibleRodsDirty = true;
      refreshAllFlexibleInstanceEdges();
      updateSceneNotesPositions();
      if (recordHistory) {
        pushHistorySnapshot();
        scheduleAutoSave();
      }
      return true;
    }

    function configureQuickJointAxisSlider(connector, connection) {
      const slider = document.getElementById('qpAxisOffsetSlider');
      const value = document.getElementById('qpAxisOffsetValue');
      if (!slider || !connection) return;
      const axisDirection = (connection.axisPort.worldAxisDir || connection.axisPort.worldDir).clone().normalize();
      const halfLength = connection.axisPort.halfLength || 18;
      const axialPosition = connection.connectorPort.worldPos.clone()
        .sub(connection.axisPort.worldPos)
        .dot(axisDirection);
      const minAxialPosition = connection.connectorPort.type === 'blindHole' ? axialPosition
        : connection.connectorPort.type === 'slot'
          ? connection.axisPort.forceFitMinOffset ?? -(connection.axisPort.forceFitHalfLength || halfLength)
          : -halfLength;
      const maxAxialPosition = connection.connectorPort.type === 'blindHole' ? axialPosition
        : connection.connectorPort.type === 'slot'
          ? connection.axisPort.forceFitMaxOffset ?? (connection.axisPort.forceFitHalfLength || halfLength)
          : halfLength;
      const minOffset = Math.min(0, minAxialPosition - axialPosition);
      const maxOffset = Math.max(0, maxAxialPosition - axialPosition);
      const locked = isInstanceLocked(connector) || isInstanceLocked(connection.axis);
      const boundaryLabel = connection.connectorPort.type === 'blindHole' ? 'Fondo del agujero ciego'
        : connection.connectorPort.type === 'slot' ? 'Fin del surco' : 'Extremo del eje';
      const minLabel = document.getElementById('qpAxisOffsetMinLabel');
      const maxLabel = document.getElementById('qpAxisOffsetMaxLabel');
      if (minLabel) minLabel.textContent = boundaryLabel;
      if (maxLabel) maxLabel.textContent = boundaryLabel;

      quickJointAxisSliderState = {
        connectorUid: connector.uid,
        axisUid: connection.axis.uid,
        connectorPortIndex: connection.connectorPort.index,
        axisPortIndex: connection.axisPort.index,
        basePosition: connector.mesh.position.clone(),
        axisDirection,
        minOffset,
        maxOffset,
        currentOffset: 0,
        committedOffset: 0
      };
      slider.min = minOffset.toFixed(2);
      slider.max = maxOffset.toFixed(2);
      slider.step = '0.5';
      slider.value = '0';
      slider.disabled = locked;
      if (value) value.textContent = '0 mm';
    }

    function moveConnectedConnectorAlongAxis(connector, offset) {
      const edit = quickJointAxisSliderState;
      if (!edit || connector?.uid !== edit.connectorUid || isInstanceLocked(connector)) return false;
      const axis = state.sceneInstances.find(instance => instance.uid === edit.axisUid);
      if (!axis?.mesh || isInstanceLocked(axis)) return false;

      const connection = getConnectorAxisConnection(connector);
      if (!connection || connection.axis.uid !== edit.axisUid ||
          connection.connectorPort.index !== edit.connectorPortIndex ||
          connection.axisPort.index !== edit.axisPortIndex) return false;

      const assembly = getConnectedAssemblyMembers(connector, [connector], [axis]);
      if (assembly.some(instance => isInstanceLocked(instance))) return false;
      const targetPosition = edit.basePosition.clone().addScaledVector(edit.axisDirection, offset);
      const delta = targetPosition.sub(connector.mesh.position);
      const previousPositions = assembly.map(instance => instance.mesh.position.clone());
      assembly.forEach(instance => {
        instance.mesh.position.add(delta);
        instance.mesh.updateMatrixWorld(true);
      });
      const connectorPort = getInstanceWorldPorts(connector).find(port => port.index === edit.connectorPortIndex);
      const axisPort = getInstanceWorldPorts(axis).find(port => port.index === edit.axisPortIndex);
      if (!connectorPort || !axisPort || !arePortsConnected(connectorPort, axisPort)) {
        assembly.forEach((instance, index) => {
          instance.mesh.position.copy(previousPositions[index]);
          instance.mesh.updateMatrixWorld(true);
        });
        return false;
      }

      edit.currentOffset = offset;
      state.anchoredFlexibleRodsDirty = true;
      refreshAllFlexibleInstanceEdges();
      updateSceneNotesPositions();
      return true;
    }

    function updateQuickJointRotationDisplay(angleRad, mode = 'Centro: 22.5° · borde: 1°') {
      quickJointRotationDisplayAngle = angleRad;
      const degrees = Math.round(THREE.MathUtils.radToDeg(angleRad) * 10) / 10;
      const display = `${Number.isInteger(degrees) ? degrees.toFixed(0) : degrees.toFixed(1)}°`;
      const value = document.getElementById('qpJointRotationValue');
      const modeLabel = document.getElementById('qpJointRotationMode');
      if (value) value.textContent = display;
      if (modeLabel) modeLabel.textContent = mode;
      const label = quickJointRotationGizmo?.label;
      const canvas = label?.userData.labelCanvas;
      const texture = label?.userData.labelTexture;
      if (!canvas || !texture) return;
      const context = canvas.getContext('2d');
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = 'rgba(255,255,255,0.94)';
      context.strokeStyle = '#159dcc';
      context.lineWidth = 3;
      context.beginPath();
      context.roundRect(3, 3, canvas.width - 6, canvas.height - 6, 14);
      context.fill();
      context.stroke();
      context.fillStyle = '#17212b';
      context.font = 'bold 30px sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(display, canvas.width / 2, canvas.height / 2);
      texture.needsUpdate = true;
    }

    function openQuickPiecePopover(inst) {
      const pop = document.getElementById('quickPiecePopover');
      if (!pop || !inst) return;
      const part = state.partsCatalog.find(p => p.id === inst.partId);
      document.getElementById('qpColorDot').style.backgroundColor = inst.colorHex;
      document.getElementById('qpPartName').textContent = part ? part.name : 'Pieza K\'nex';
      const quickHingeSlider = document.getElementById('qpHingeAngleSlider');
      const quickHingeLabel = document.getElementById('qpHingeAngleLabel');
      if (quickHingeSlider && inst.isHinge) quickHingeSlider.value = String(Math.round(inst.hingeAngle || 0));
      if (quickHingeLabel && inst.isHinge) quickHingeLabel.textContent = `${Math.round(inst.hingeAngle || 0)}°`;
      document.getElementById('qpHingeControls')?.classList.toggle('hidden', !inst.isHinge);
      document.getElementById('qpFlexibleControls')?.classList.toggle('hidden', !inst.isFlexible);
      const quickFlexibleButton = document.getElementById('btnQpEditFlexibleRod');
      if (quickFlexibleButton) quickFlexibleButton.textContent = flexEditor.active && flexEditor.instance === inst ? 'Ocultar controles' : 'Editar curvatura';
      const axisConnection = getConnectorAxisConnection(inst);
      const hasConnectedAxis = Boolean(axisConnection);
      quickJointAxisSliderState = null;
      quickJointRotationDragState = null;
      quickJointRotationDisplayAngle = 0;
      if (axisConnection) configureQuickJointAxisSlider(inst, axisConnection);
      updateQuickJointRotationDisplay(0);

      const jointControlsLocked = Boolean(axisConnection &&
        (isInstanceLocked(inst) || isInstanceLocked(axisConnection.axis)));
      const hasRotatableHoleConnection = axisConnection?.connectorPort.type === 'hole' || axisConnection?.connectorPort.type === 'blindHole';
      const offsetTitle = document.getElementById('qpAxisOffsetTitle');
      if (offsetTitle) offsetTitle.textContent = axisConnection?.connectorPort.type === 'slot'
        ? 'Deslizar conector a presión por el eje'
        : 'Desplazar por el eje';
      document.getElementById('qpAxisRotationControls')?.classList.toggle('hidden', !hasRotatableHoleConnection);
      const rotateButton = document.getElementById('btnRotateConnectedConnector');
      if (rotateButton) {
        rotateButton.disabled = jointControlsLocked;
        rotateButton.classList.toggle('hidden', !hasRotatableHoleConnection);
      }

      const varSection = document.getElementById('qpVariantSection');
      const varSelect = document.getElementById('qpVariantSelect');
      const compatible = state.partsCatalog.filter(p => part && p.category === part.category);
      if (compatible.length > 1 && !hasConnectedAxis) {
        varSection.classList.remove('hidden');
        document.getElementById('qpVariantLabel').textContent =
          part.category === 'Ejes' ? 'Cambiar longitud de varilla:' : 'Cambiar tipo de pieza:';
        varSelect.innerHTML = compatible.map(c =>
          `<option value="${escapeModelCheckText(c.id)}" ${c.id === inst.partId ? 'selected' : ''}>${escapeModelCheckText(c.name)}</option>`
        ).join('');
      } else {
        varSection.classList.add('hidden');
      }

      document.getElementById('qpStandardRotationSection')?.classList.toggle('hidden', hasConnectedAxis);
      document.getElementById('qpJointRotationSection')?.classList.toggle('hidden', !hasConnectedAxis);
      document.getElementById('qpColorSection')?.classList.toggle('hidden', hasConnectedAxis);
      if (hasRotatableHoleConnection && !jointControlsLocked && state.transformMode !== 'rotate') showQuickJointRotationGizmo(inst, axisConnection);
      else disposeQuickJointRotationGizmo();
      pop.style.width = hasConnectedAxis ? 'min(18rem, calc(100vw - 1.5rem))' : '';
      pop.style.padding = hasConnectedAxis ? '0.65rem' : '';

      const swatchGrid = document.getElementById('qpColorSwatches');
      swatchGrid.innerHTML = KNEX_COLORS.map(c =>
        `<button data-qp-color="${c.hex}" class="w-5 h-5 rounded-full border border-white/30 hover:scale-110 transition cursor-pointer" style="background:${c.hex}" title="${c.name}"></button>`
      ).join('');

      pop.classList.remove('hidden');
      pop.style.left = '';
      pop.style.top = '';
    }

    function openCanvasContextMenu(clientX, clientY) {
      const menu = document.getElementById('canvasContextMenu');
      if (!menu) return;
      const isoLabel = document.getElementById('ctxIsolateLabel');
      if (isoLabel) isoLabel.textContent = state.isIsolatedMode ? 'Restaurar vista completa' : 'Aislar sub-ensamble';
      menu.classList.remove('hidden');
      const left = Math.min(window.innerWidth - 235, Math.max(10, clientX));
      const top = Math.min(window.innerHeight - 330, Math.max(55, clientY));
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    }

    function toggleIsolateSubassembly() {
      if (state.isIsolatedMode) {
        state.sceneInstances.forEach(inst => {
          if (state.isolatedBackupVisibility.has(inst.uid)) {
            inst.mesh.visible = state.isolatedBackupVisibility.get(inst.uid);
          }
        });
        state.isolatedBackupVisibility.clear();
        state.isIsolatedMode = false;
        document.getElementById('isolateModeBanner')?.classList.add('hidden');
        syncInstancesWithLayers();
        showToast('Vista completa restaurada', 'info');
        return;
      }
      const members = getActiveSelectionMembers();
      if (members.length === 0) {
        showToast('Selecciona una pieza o sub-ensamble para aislar', 'warning');
        return;
      }
      const memberSet = new Set(members);
      state.isolatedBackupVisibility.clear();
      state.sceneInstances.forEach(inst => {
        state.isolatedBackupVisibility.set(inst.uid, inst.mesh.visible);
        inst.mesh.visible = memberSet.has(inst);
      });
      state.isIsolatedMode = true;
      document.getElementById('isolateModeBanner')?.classList.remove('hidden');
      fitCameraToModel();
      showToast('Sub-ensamble aislado', 'success');
    }

    function showSelectedPartSpecModal() {
      if (!state.selectedInstance) {
        showToast('Selecciona una pieza para ver su ficha técnica', 'warning');
        return;
      }
      const inst = state.selectedInstance;
      const part = state.partsCatalog.find(p => p.id === inst.partId);
      const body = document.getElementById('partSpecModalBody');
      if (!body || !part) return;
      body.innerHTML = `
        <div class="flex items-center gap-2.5 pb-2 border-b border-cad-border">
          <span class="w-4 h-4 rounded-full border border-white/30" style="background:${inst.colorHex}"></span>
          <span class="font-bold text-sm">${part.name}</span>
        </div>
        <div class="grid grid-cols-2 gap-2 text-[11px]">
          <div class="bg-cad-bg p-2 rounded-lg border border-cad-border"><span class="text-cad-muted block">Categoría</span><strong>${escapeModelCheckText(part.category)}</strong></div>
          <div class="bg-cad-bg p-2 rounded-lg border border-cad-border"><span class="text-cad-muted block">Puertos</span><strong>${(part.ports || []).length} conexiones</strong></div>
          <div class="bg-cad-bg p-2 rounded-lg border border-cad-border col-span-2 font-mono"><span class="text-cad-muted block">Coordenadas (mm)</span>X: ${inst.mesh.position.x.toFixed(1)} · Y: ${inst.mesh.position.y.toFixed(1)} · Z: ${inst.mesh.position.z.toFixed(1)}</div>
        </div>
      `;
      document.getElementById('partSpecModal').classList.remove('hidden');
    }

    renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    const workspaceContext = viewport.closest('main');
    workspaceContext?.addEventListener('contextmenu', (e) => e.preventDefault(), true);

    // Cierra el rectángulo de selección y el arrastre si el navegador los interrumpe
    function cancelPointerActions(event) {
      const wasMoved = dragState.isDragging && dragState.moved;
      if (flexEditor.draggingIndex >= 0) finishFlexibleEndpointDrag();
      if (dragState.isDragging) orbitControls.enabled = true;
      dragState.isDragging = false;
      dragState.instance = null;
      dragState.members = [];
      dragState.independent = false;
      dragState.independentReleased = false;
      dragState.pendingFlexConnection = null;
      marqueeState.active = false;
      document.getElementById('marqueeSelectionBox')?.classList.add('hidden');
      snapIndicatorRing.visible = false;
      snapConnectorLine.visible = false;
      if (event?.type === 'pointercancel' && event.pointerType === 'touch') {
        touchNavState.activePointers.delete(event.pointerId);
        if (touchNavState.tapCandidate?.pointerId === event.pointerId) touchNavState.tapCandidate = null;
        if (touchNavState.activePointers.size === 0) touchNavState.hadMultiTouch = false;
      } else if (event?.type === 'blur') {
        touchNavState.activePointers.clear();
        touchNavState.hadMultiTouch = false;
        touchNavState.tapCandidate = null;
      }
      if (wasMoved) {
        pushHistorySnapshot();
        scheduleAutoSave();
      }
    }
    window.addEventListener('pointercancel', cancelPointerActions);
    window.addEventListener('blur', cancelPointerActions);

    // Registra gestos multitáctiles antes de OrbitControls para ceder el control al zoom/paneo de 2 dedos
    renderer.domElement.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      touchNavState.activePointers.add(e.pointerId);
      if (touchNavState.activePointers.size > 1) {
        touchNavState.hadMultiTouch = true;
        touchNavState.tapCandidate = null;
        cancelPointerActions();
        orbitControls.enabled = true;
      }
    }, true);

    renderer.domElement.addEventListener('pointerdown', (e) => {
      state.altModifierPressed = e.altKey;
      const isTouch = e.pointerType === 'touch';
      if (isTouch && (touchNavState.activePointers.size > 1 || touchNavState.hadMultiTouch)) return;
      if (e.button === 2) {
        if (joinMode.active) {
          e.preventDefault();
          return;
        }
        rightClickDownPos = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.button !== 0) return;

      hideCanvasOverlays();

      if (matePickState.active) {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleMateConnectorPick(e.clientX, e.clientY);
        return;
      }

      if (faceAlignState.active) {
        e.preventDefault();
        handleFaceAlignmentPick(e.clientX, e.clientY);
        return;
      }

      if (joinMode.active) {
        e.preventDefault();
        if (joinMode.awaitingPort && joinPortMarkersGroup.children.length) {
          const markerHit = pickJoinPortMarkerAt(e.clientX, e.clientY);
          if (markerHit) {
            if (markerHit.userData.joinPortOccupied) {
              showToast('Ese puerto ya está ocupado. Elige otro punto.', 'warning');
            } else {
              handleJoinMarkerPick(markerHit.userData.joinPortIndex);
            }
            return;
          }
        }
        handleJoinModePick(e.clientX, e.clientY);
        return;
      }

      if (flexEditor.active) {
        getPointerNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNDC, activeCamera);
        const hits = raycaster.intersectObjects(flexEditor.handles, false);
        if (hits.length > 0) {
          const bendIndex = hits[0].object.userData.flexBendIndex;
          const inst = flexEditor.instance;
          flexEditor.draggingIndex = bendIndex;
          flexEditor.dragStartX = e.clientX;
          flexEditor.dragStartY = e.clientY;
          flexEditor.moved = false;
          const normal = new THREE.Vector3();
          activeCamera.getWorldDirection(normal);
          dragPlane.setFromNormalAndCoplanarPoint(normal, hits[0].object.position);
          const hitPoint = new THREE.Vector3();
          if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
            flexEditor.dragOffset.copy(hits[0].object.position).sub(hitPoint);
          }
          orbitControls.enabled = false;
          renderer.domElement.style.cursor = 'grabbing';
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        closeFlexibleEditor();
      }

      // Modo Editor de Puertos
      if (state.portEditor.active) {
        const part = state.partsCatalog.find(p => p.id === state.portEditor.partId);
        const targetInst = state.sceneInstances.find(i => i.partId === state.portEditor.partId);
        if (part && targetInst) {
          getPointerNDC(e.clientX, e.clientY);
          raycaster.setFromCamera(pointerNDC, activeCamera);
          const hits = raycaster.intersectObject(targetInst.mesh, true);
          if (hits.length > 0) {
            const hit = hits[0];
            targetInst.mesh.updateMatrixWorld(true);
            const localPos = targetInst.mesh.worldToLocal(hit.point.clone());
            const worldNormal = hit.face.normal.clone().transformDirection(targetInst.mesh.matrixWorld).normalize();
            const localDir = worldNormal.transformDirection(targetInst.mesh.matrixWorld.clone().invert()).normalize();
            part.ports = part.ports || [];
            part.ports.push({ type: state.portEditor.selectedType, pos: localPos.toArray(), dir: localDir.toArray() });
            renderPortEditorMarkers(targetInst);
            if (!part.isPreloaded) db.savePart(part);
            showToast(`Puerto ${state.portEditor.selectedType} añadido`, 'success');
          }
        }
        return;
      }

      if (state.spaceKeyPressed || state.transformMode === 'orbit' || transformControls.dragging) return;

      state.inspectorOpen = false;
      const hitInst = pickInstanceAt(e.clientX, e.clientY);
      if (hitInst) {
        // En pantallas táctiles, si no se va a arrastrar una pieza desbloqueada, diferir la selección
        // hasta el toque limpio (pointerup) para no seleccionar mientras se orbita con el dedo.
        if (isTouch && (state.transformMode !== 'drag' || isInstanceLocked(hitInst))) {
          touchNavState.tapCandidate = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            hitInst,
            moved: false
          };
          return;
        }
        selectInstance(hitInst, e.shiftKey);
        if (state.transformMode === 'drag' && !isInstanceLocked(hitInst)) {
          dragState.isDragging = true;
          dragState.instance = hitInst;
          dragState.independent = e.altKey;
          dragState.independentReleased = false;
          dragState.members = e.altKey
            ? [hitInst]
            : (gizmoConnectedMembers.includes(hitInst)
                ? gizmoConnectedMembers
                : getConnectedAssemblyMembers(hitInst, getActiveSelectionMembers()));
          dragState.startScreenX = e.clientX;
          dragState.startScreenY = e.clientY;
          dragState.moved = false;
          dragState.pendingFlexConnection = null;
          orbitControls.enabled = false;

          const viewDir = new THREE.Vector3();
          activeCamera.getWorldDirection(viewDir);
          if (Math.abs(viewDir.y) > 0.35) {
            dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), hitInst.mesh.position);
          } else {
            dragPlane.setFromNormalAndCoplanarPoint(viewDir.negate(), hitInst.mesh.position);
          }
          getPointerNDC(e.clientX, e.clientY);
          raycaster.setFromCamera(pointerNDC, activeCamera);
          const intersectPt = new THREE.Vector3();
          if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) {
            dragState.offset.copy(hitInst.mesh.position).sub(intersectPt);
          }
        }
      } else {
        if (isTouch) {
          // En tablet/táctil, arrastrar sobre el fondo solo debe orbitar (sin caja de selección ni deselección inmediata).
          touchNavState.tapCandidate = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            hitInst: null,
            moved: false
          };
          return;
        }
        if (!e.shiftKey) selectInstance(null);
        marqueeState.active = true;
        marqueeState.startX = e.clientX;
        marqueeState.startY = e.clientY;
        const boxEl = document.getElementById('marqueeSelectionBox');
        if (boxEl) {
          boxEl.style.left = `${e.clientX}px`;
          boxEl.style.top = `${e.clientY}px`;
          boxEl.style.width = '0px';
          boxEl.style.height = '0px';
          boxEl.classList.remove('hidden');
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      state.altModifierPressed = e.altKey;
      if (e.pointerType === 'touch' && touchNavState.tapCandidate?.pointerId === e.pointerId) {
        if (Math.hypot(e.clientX - touchNavState.tapCandidate.startX, e.clientY - touchNavState.tapCandidate.startY) > TOUCH_TAP_THRESHOLD_PX) {
          touchNavState.tapCandidate.moved = true;
        }
      }
      if (joinMode.active) {
        const rect = renderer.domElement.getBoundingClientRect();
        if (joinMode.awaitingPort && e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
          const markerHit = pickJoinPortMarkerAt(e.clientX, e.clientY);
          renderer.domElement.style.cursor = markerHit && !markerHit.userData.joinPortOccupied ? 'pointer' : 'default';
        } else {
          renderer.domElement.style.cursor = joinMode.awaitingPort ? 'default' : 'crosshair';
        }
      }
      // Si el botón ya no está presionado, se perdió el "soltar": terminar la acción
      if ((marqueeState.active || dragState.isDragging || flexEditor.draggingIndex >= 0) && e.pointerType !== 'touch' && !(e.buttons & 1)) {
        cancelPointerActions();
        return;
      }
      if (flexEditor.draggingIndex >= 0 && flexEditor.instance) {
        if (Math.hypot(e.clientX - flexEditor.dragStartX, e.clientY - flexEditor.dragStartY) > 3) flexEditor.moved = true;
        getPointerNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNDC, activeCamera);
        const hitPoint = new THREE.Vector3();
        if (!raycaster.ray.intersectPlane(dragPlane, hitPoint)) return;

        applyFlexibleBendTarget(flexEditor.instance, flexEditor.draggingIndex, hitPoint.add(flexEditor.dragOffset));
        return;
      }
      if (dragState.isDragging && dragState.instance) {
        if (Math.hypot(e.clientX - dragState.startScreenX, e.clientY - dragState.startScreenY) > 3) {
          dragState.moved = true;
        }
        if (e.altKey && !dragState.independent) {
          dragState.independent = true;
          dragState.members = [dragState.instance];
        }
        if (dragState.independent && dragState.moved && !dragState.independentReleased) {
          dragState.members = [dragState.instance];
          releaseHingeAttachmentsForMoved(dragState.members, true);
          dragState.independentReleased = true;
        }
        getPointerNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNDC, activeCamera);
        const intersectPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) {
          const rawPos = intersectPt.add(dragState.offset);
          if (state.moveStep > 0) {
            rawPos.x = Math.round(rawPos.x / state.moveStep) * state.moveStep;
            rawPos.z = Math.round(rawPos.z / state.moveStep) * state.moveStep;
          }
          const prevPos = dragState.instance.mesh.position.clone();
          const prevQuat = dragState.instance.mesh.quaternion.clone();
          const finalPos = (!e.altKey && state.portSnapEnabled)
            ? evaluateAndApplyKnexSnap(dragState.instance, rawPos)
            : rawPos;

          const deltaPos = finalPos.clone().sub(prevPos);
          const deltaQuat = dragState.instance.mesh.quaternion.clone().multiply(prevQuat.clone().invert());
          const members = dragState.members.length ? dragState.members : [dragState.instance];

          members.forEach(m => {
            if (m === dragState.instance) {
              m.mesh.position.copy(finalPos);
            } else {
              m.mesh.position.sub(prevPos).applyQuaternion(deltaQuat).add(finalPos);
              m.mesh.quaternion.premultiply(deltaQuat);
            }
          });
          releaseHingeAttachmentsForMoved(members);
          updateHingeAttachmentsForMoved(members);
          updateInspectorUI();
          updateSceneNotesPositions();
        }
        return;
      }

      if (marqueeState.active) {
        const boxEl = document.getElementById('marqueeSelectionBox');
        if (boxEl) {
          const x = Math.min(marqueeState.startX, e.clientX);
          const y = Math.min(marqueeState.startY, e.clientY);
          const w = Math.abs(e.clientX - marqueeState.startX);
          const h = Math.abs(e.clientY - marqueeState.startY);
          boxEl.style.left = `${x}px`;
          boxEl.style.top = `${y}px`;
          boxEl.style.width = `${w}px`;
          boxEl.style.height = `${h}px`;
        }
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') {
        touchNavState.activePointers.delete(e.pointerId);
        const candidate = touchNavState.tapCandidate;
        if (candidate && candidate.pointerId === e.pointerId) {
          touchNavState.tapCandidate = null;
          const moved = candidate.moved ||
            Math.hypot(e.clientX - candidate.startX, e.clientY - candidate.startY) > TOUCH_TAP_THRESHOLD_PX;
          if (!moved && !touchNavState.hadMultiTouch && !faceAlignState.active && !joinMode.active &&
              !state.portEditor.active && state.transformMode !== 'orbit') {
            selectInstance(candidate.hitInst, false);
          }
        }
        if (touchNavState.activePointers.size === 0) touchNavState.hadMultiTouch = false;
      }
      if (flexEditor.draggingIndex >= 0) {
        finishFlexibleEndpointDrag();
        return;
      }
      if (e.button === 2 && rightClickDownPos) {
        const movedDist = Math.hypot(e.clientX - rightClickDownPos.x, e.clientY - rightClickDownPos.y);
        rightClickDownPos = null;
        if (joinMode.active) return;
        if (movedDist < 5) {
          const hitInst = pickInstanceAt(e.clientX, e.clientY);
          if (hitInst) selectInstance(hitInst, false);
          openCanvasContextMenu(e.clientX, e.clientY);
        }
        return;
      }

      if (dragState.isDragging) {
        const wasMoved = dragState.moved;
        const flexConnection = dragState.pendingFlexConnection;
        dragState.isDragging = false;
        dragState.instance = null;
        dragState.members = [];
        dragState.independent = false;
        dragState.independentReleased = false;
        dragState.pendingFlexConnection = null;
        orbitControls.enabled = true;
        snapIndicatorRing.visible = false;
        snapConnectorLine.visible = false;
        if (wasMoved && flexConnection) commitFlexibleConnection(flexConnection);
        if (wasMoved) {
          refreshAllFlexibleInstanceEdges();
          pushHistorySnapshot();
          scheduleAutoSave();
        }
      }

      if (marqueeState.active) {
        marqueeState.active = false;
        const boxEl = document.getElementById('marqueeSelectionBox');
        boxEl?.classList.add('hidden');
        const minX = Math.min(marqueeState.startX, e.clientX);
        const maxX = Math.max(marqueeState.startX, e.clientX);
        const minY = Math.min(marqueeState.startY, e.clientY);
        const maxY = Math.max(marqueeState.startY, e.clientY);

        if (maxX - minX > 6 && maxY - minY > 6) {
          const rect = renderer.domElement.getBoundingClientRect();
          const picked = [];
          state.sceneInstances.forEach(inst => {
            if (!inst.mesh || !inst.mesh.visible || isInstanceLocked(inst)) return;
            const proj = inst.mesh.position.clone().project(activeCamera);
            const sx = ((proj.x + 1) / 2) * rect.width + rect.left;
            const sy = ((-proj.y + 1) / 2) * rect.height + rect.top;
            if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
              picked.push(inst);
            }
          });
          if (picked.length > 0) {
            const selection = e.shiftKey
              ? Array.from(new Set([...state.multiSelectedInstances, ...picked]))
              : picked;
            const active = picked[picked.length - 1];
            state.multiSelectedInstances = selection.filter(inst => inst !== active);
            selectInstance(active, true);
            showToast(`${state.multiSelectedInstances.length} piezas seleccionadas`, 'info');
          }
        }
      }
    });

    renderer.domElement.addEventListener('dblclick', (e) => {
      if (faceAlignState.active || joinMode.active) return;
      const hitInst = pickInstanceAt(e.clientX, e.clientY);
      if (!hitInst) return;
      state.inspectorOpen = false;
      selectInstance(hitInst, false);
      hideCanvasOverlays();
      openQuickPiecePopover(hitInst);
    });

    // =========================================================================
    // 11. CAPAS, NOTAS, HISTORIAL (UNDO/REDO) Y BOM
    // =========================================================================
    function updateHiddenPiecesButton() {
      const button = document.getElementById('btnShowHiddenPieces');
      if (!button) return;
      const count = state.hiddenInstanceUids.size;
      button.style.display = count === 0 ? 'none' : 'flex';
      button.title = `Mostrar todas las piezas ocultas (${count})`;
      button.setAttribute('aria-label', `Mostrar todas las piezas ocultas (${count})`);
      const badge = document.getElementById('hiddenPiecesCountBadge');
      if (badge) {
        badge.textContent = String(count);
        badge.classList.toggle('hidden', count === 0);
      }
    }

    function syncInstancesWithLayers() {
      const validIds = new Set(state.layers.map(l => l.id));
      state.sceneInstances.forEach((inst, idx) => {
        if (!inst.layerId || !validIds.has(inst.layerId)) {
          inst.layerId = inst.groupId && validIds.has(inst.groupId) ? inst.groupId : 'layer_default';
        }
        const layer = state.layers.find(l => l.id === inst.layerId);
        const layerVis = layer ? layer.visible : true;
        const manualVis = state.manualStepIndex === null || idx <= state.manualStepIndex;
        const vis = layerVis && manualVis && !state.hiddenInstanceUids.has(inst.uid);
        if (inst.mesh) inst.mesh.visible = vis;
      });
      if (state.selectedInstance) {
        const selLayer = state.layers.find(l => l.id === (state.selectedInstance.layerId || 'layer_default'));
        if ((selLayer && (!selLayer.visible || selLayer.locked)) || !state.selectedInstance.mesh.visible) {
          selectInstance(null);
        }
      }
      updateHiddenPiecesButton();
    }

    function renderLayersMenu() {
      const container = document.getElementById('layersListContainer');
      if (!container) return;
      container.innerHTML = state.layers.map(layer => {
        const safeLayerId = escapeModelCheckText(layer.id);
        const safeLayerName = escapeModelCheckText(layer.name);
        const count = state.sceneInstances.filter(i => (i.layerId || 'layer_default') === layer.id).length;
        const isActive = state.activeLayerId === layer.id;
        return `
          <div class="flex items-center justify-between px-2 py-1.5 rounded-lg border ${isActive ? 'border-[#567DF6] bg-[#567DF6]/10' : 'border-cad-border bg-cad-bg/50'}">
            <button data-select-layer="${safeLayerId}" class="flex-1 text-left truncate font-medium text-cad-text cursor-pointer">
              ${safeLayerName} <span class="text-[10px] font-mono text-cad-muted">(${count})</span>
            </button>
            <div class="flex items-center gap-1">
              <button data-toggle-layer-vis="${safeLayerId}" class="px-1.5 py-0.5 rounded hover:bg-cad-surface text-xs cursor-pointer" title="Mostrar/Ocultar">${layer.visible ? '👁️' : '🚫'}</button>
              <button data-toggle-layer-lock="${safeLayerId}" class="px-1.5 py-0.5 rounded hover:bg-cad-surface text-xs cursor-pointer" title="Bloquear/Desbloquear">${layer.locked ? '🔒' : '🔓'}</button>
            </div>
          </div>
        `;
      }).join('');
    }

    function updateSceneNotesPositions() {
      const layer = document.getElementById('sceneNotesLayer');
      if (!layer) return;
      if (!state.sceneNotes.length) {
        layer.replaceChildren();
        layer.dataset.noteIds = '';
        return;
      }
      const noteIds = state.sceneNotes.map(note => String(note.id)).join('|');
      if (layer.dataset.noteIds !== noteIds) {
        layer.dataset.noteIds = noteIds;
        layer.innerHTML = state.sceneNotes.map(note => {
          const color = /^#[\da-f]{6}$/i.test(note.color || '') ? note.color : '#FFE870';
          const channels = color.slice(1).match(/../g).map(channel => parseInt(channel, 16));
          const textColor = channels[0] * 0.299 + channels[1] * 0.587 + channels[2] * 0.114 > 155 ? '#2F3644' : '#FFFFFF';
          const width = Math.max(150, Math.min(420, Number(note.width) || 220));
          const height = Math.max(76, Math.min(360, Number(note.height) || 96));
          const noteId = escapeModelCheckText(note.id);
          return `<article data-scene-note="${noteId}" class="scene-note-card${note.collapsed ? ' is-collapsed' : ''}" style="--scene-note-color:${color};--scene-note-text-color:${textColor};width:${note.collapsed ? 40 : width}px;height:${note.collapsed ? 40 : height}px">
            <header class="scene-note-toolbar">
              <button type="button" data-note-drag="${noteId}" class="scene-note-drag" title="Arrastrar nota" aria-label="Arrastrar nota"><svg viewBox="0 0 12 16" width="12" height="16" fill="currentColor"><circle cx="3" cy="3" r="1.2"/><circle cx="9" cy="3" r="1.2"/><circle cx="3" cy="8" r="1.2"/><circle cx="9" cy="8" r="1.2"/><circle cx="3" cy="13" r="1.2"/><circle cx="9" cy="13" r="1.2"/></svg></button>
              <input type="color" data-note-color="${noteId}" value="${color}" title="Cambiar color" aria-label="Cambiar color de nota" />
              <button type="button" data-note-size="-1" data-size-note="${noteId}" class="scene-note-action" title="Reducir tamaño" aria-label="Reducir tamaño">A-</button>
              <button type="button" data-note-size="1" data-size-note="${noteId}" class="scene-note-action" title="Aumentar tamaño" aria-label="Aumentar tamaño">A+</button>
              <button type="button" data-collapse-note="${noteId}" class="scene-note-action" title="Encoger a icono" aria-label="Encoger nota">-</button>
              <button type="button" data-del-note="${noteId}" class="scene-note-action scene-note-delete" title="Eliminar nota" aria-label="Eliminar nota">x</button>
            </header>
            <textarea data-note-text="${noteId}" class="scene-note-text" aria-label="Texto de la nota" placeholder="Escribe una nota">${escapeModelCheckText(note.text || '')}</textarea>
            <button type="button" data-expand-note="${noteId}" data-note-drag="${noteId}" class="scene-note-expand" title="Ampliar o arrastrar nota" aria-label="Ampliar o arrastrar nota"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M7 8h10M7 12h7"/></svg></button>
          </article>`;
        }).join('');
      }
      const rect = renderer.domElement.getBoundingClientRect();
      state.sceneNotes.forEach((note, index) => {
        const pos = new THREE.Vector3(...note.position).project(activeCamera);
        const x = ((pos.x + 1) / 2) * rect.width;
        const y = ((-pos.y + 1) / 2) * rect.height;
        const item = layer.children[index];
        if (!item) return;
        item.style.left = '0';
        item.style.top = '0';
        item.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
        item.style.display = pos.z < -1 || pos.z > 1 ? 'none' : 'flex';
      });
    }
    // =========================================================================
    // 12. RENDERIZADO DEL CATÁLOGO (CON AGRUPACIÓN POR CATEGORÍA EN "TODAS")
    // =========================================================================
    // =========================================================================
    // 13. EDITOR DE PUERTOS, INSPECTOR Y CONTROLES DE UI
    // =========================================================================
    function renderPortEditorMarkers(targetInst) {
      const group = state.portEditor.markersGroup;
      while (group.children.length > 0) group.remove(group.children[0]);
      if (group.parent) group.parent.remove(group);
      if (!targetInst || !targetInst.mesh) {
        scene.add(group);
        return;
      }

      // Keep the port overlay in the edited modelo 3D's local coordinate system.
      // It therefore follows the mesh through translations and rotations.
      targetInst.mesh.add(group);
      const part = state.partsCatalog.find(item => item.id === targetInst.partId);
      const ports = part?.ports || [];
      document.getElementById('portCountBadge').textContent = `${ports.length} puertos`;
      const colorMap = { slot: 0x13D18D, hole: 0x567DF6, clip: 0xF59E0B };
      ports.forEach(port => {
        const color = colorMap[port.type] || 0x13D18D;
        const localPos = new THREE.Vector3(...port.pos);
        const localDir = new THREE.Vector3(...port.dir).normalize();
        const sphere = new THREE.Mesh(
          new THREE.SphereGeometry(1.5, 16, 16),
          new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false })
        );
        sphere.position.copy(localPos);
        sphere.raycast = () => {};
        const arrow = new THREE.ArrowHelper(localDir, localPos, 7, color, 2.5, 1.8);
        arrow.traverse(child => { child.raycast = () => {}; });
        group.add(sphere);
        group.add(arrow);
      });
    }

    async function enterPortEditor(partId) {
      const part = state.partsCatalog.find(p => p.id === partId);
      if (!part) return;
      let targetInst = (state.selectedInstance && state.selectedInstance.partId === partId)
        ? state.selectedInstance
        : state.sceneInstances.find(i => i.partId === partId);
      if (!targetInst) {
        targetInst = await addPartInstanceToScene(partId);
      }
      selectInstance(targetInst);
      fitCameraToModel();
      state.portEditor.active = true;
      state.portEditor.partId = partId;
      document.getElementById('portEditorPartTitle').textContent = part.name;
      document.getElementById('portEditorBanner').classList.remove('hidden');
      renderPortEditorMarkers(targetInst);
    }

    function exitPortEditor() {
      state.portEditor.active = false;
      state.portEditor.partId = null;
      const group = state.portEditor.markersGroup;
      while (group.children.length > 0) group.remove(group.children[0]);
      document.getElementById('portEditorBanner').classList.add('hidden');
      renderCatalogUI();
    }

    function updateInspectorUI() {
      const insp = document.getElementById('selectionInspector');
      if (!insp) return;
      const flexButton = document.getElementById('btnEditFlexibleRod');
      const flexResetButton = document.getElementById('btnResetFlexibleRod');
      const hingeControls = document.getElementById('hingeControls');
      if (!state.selectedInstance || !state.selectedInstance.mesh || !state.selectedInstance.mesh.position) {
        insp.classList.add('hidden');
        flexButton?.classList.add('hidden');
        flexResetButton?.classList.add('hidden');
        hingeControls?.classList.add('hidden');
        return;
      }
      insp.classList.toggle('hidden', !state.inspectorOpen);
      const inst = state.selectedInstance;
      flexButton?.classList.toggle('hidden', !state.inspectorOpen || !inst.isFlexible);
      flexResetButton?.classList.toggle('hidden', !state.inspectorOpen || !inst.isFlexible);
      hingeControls?.classList.toggle('hidden', !state.inspectorOpen || !inst.isHinge);
      const hingeSlider = document.getElementById('hingeAngleSlider');
      const hingeLabel = document.getElementById('hingeAngleLabel');
      if (hingeSlider && inst.isHinge) hingeSlider.value = String(Math.round(inst.hingeAngle || 0));
      if (hingeLabel && inst.isHinge) hingeLabel.textContent = `${Math.round(inst.hingeAngle || 0)}°`;
      if (flexButton) flexButton.textContent = flexEditor.active && flexEditor.instance === inst ? 'Ocultar controles' : 'Editar curvatura';
      const part = state.partsCatalog.find(p => p.id === inst.partId);
      const members = getActiveSelectionMembers();
      document.getElementById('inspColorDot').style.backgroundColor = inst.colorHex;
      document.getElementById('inspPartName').textContent = members.length > 1
        ? `${part ? part.name : 'Pieza'} (+${members.length - 1})`
        : (part ? part.name : 'Pieza');
      const pos = inst.mesh.position;
      document.getElementById('inspPosX').textContent = Number(pos.x || 0).toFixed(1);
      document.getElementById('inspPosY').textContent = Number(pos.y || 0).toFixed(1);
      document.getElementById('inspPosZ').textContent = Number(pos.z || 0).toFixed(1);

      const quickColors = document.getElementById('inspQuickColors');
      if (quickColors && quickColors.children.length === 0) {
        quickColors.innerHTML = KNEX_COLORS.slice(0, 7).map(c =>
          `<button data-insp-color="${c.hex}" class="w-4 h-4 rounded-full border border-white/30 hover:scale-110 transition cursor-pointer" style="background:${c.hex}" title="${c.name}"></button>`
        ).join('');
      }
    }

    function updateSceneCountBadge() {
      const el = document.getElementById('sceneCountLabel');
      if (el) el.textContent = String(state.sceneInstances.reduce((total, inst) =>
        total + getCountableComponents(inst).reduce((count, component) => count + component.qty, 0), 0
      ));
    }

    function setStatus(...args) { return interfaceController.setStatus(...args); }
    function showToast(...args) { return interfaceController.showToast(...args); }
    function applyTheme(...args) { return interfaceController.applyTheme(...args); }
    function toggleCatalogSidebar(...args) { return interfaceController.toggleCatalogSidebar(...args); }

    function initSidebarResizer() {
      const sidebar = document.getElementById('leftSidebar');
      const handle = document.getElementById('sidebarResizeHandle');
      if (!sidebar || !handle) return;

      const minWidth = 240;
      const maxWidth = () => Math.max(minWidth, Math.min(520, window.innerWidth * 0.5));
      const clampWidth = width => THREE.MathUtils.clamp(width, minWidth, maxWidth());
      const savedWidth = Number(localStorage.getItem('knex_studio_sidebar_width'));
      const initialWidth = Number.isFinite(savedWidth) && savedWidth >= minWidth
        ? savedWidth
        : (sidebar.getBoundingClientRect().width || 320);
      let activePointerId = null;
      let startX = 0;
      let startWidth = initialWidth;

      const applyWidth = (width, persist = false) => {
        const nextWidth = clampWidth(width);
        sidebar.style.setProperty('--catalog-sidebar-width', `${nextWidth}px`);
        handle.setAttribute('aria-valuenow', String(Math.round(nextWidth)));
        handle.setAttribute('aria-valuemax', String(Math.round(maxWidth())));
        if (persist) localStorage.setItem('knex_studio_sidebar_width', String(Math.round(nextWidth)));
        return nextWidth;
      };
      const resizeAndRefit = () => {
        onWindowResize(true);
        if (state.currentView === 'ISO' && activeCamera.isOrthographicCamera) fitCameraToModel();
      };

      applyWidth(initialWidth);
      handle.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        activePointerId = event.pointerId;
        startX = event.clientX;
        startWidth = sidebar.getBoundingClientRect().width;
        sidebar.classList.add('is-resizing');
        document.body.classList.add('sidebar-resizing');
        handle.setPointerCapture?.(event.pointerId);
      });
      window.addEventListener('pointermove', event => {
        if (event.pointerId !== activePointerId) return;
        applyWidth(startWidth + event.clientX - startX);
        onWindowResize(true);
      });
      const finishResize = event => {
        if (event.pointerId !== activePointerId) return;
        activePointerId = null;
        sidebar.classList.remove('is-resizing');
        document.body.classList.remove('sidebar-resizing');
        applyWidth(sidebar.getBoundingClientRect().width, true);
        resizeAndRefit();
      };
      window.addEventListener('pointerup', finishResize);
      window.addEventListener('pointercancel', finishResize);
      handle.addEventListener('keydown', event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          applyWidth(sidebar.getBoundingClientRect().width + (event.key === 'ArrowRight' ? 16 : -16), true);
          resizeAndRefit();
        } else if (event.key === 'Home') {
          event.preventDefault();
          applyWidth(320, true);
          resizeAndRefit();
        }
      });
    }

    function togglePresentation(forceExit = false) {
      const header = document.getElementById('mainStudioHeader');
      const sidebar = document.getElementById('leftSidebar');
      const exitBtn = document.getElementById('btnExitPresentation');
      if (forceExit || !header.classList.contains('hidden')) {
        if (forceExit) {
          header.classList.remove('hidden');
          sidebar.classList.remove('hidden');
          exitBtn.classList.add('hidden');
        } else {
          header.classList.add('hidden');
          sidebar.classList.add('hidden');
          exitBtn.classList.remove('hidden');
        }
        setTimeout(onWindowResize, 50);
      }
    }

    // =========================================================================
    function captureWorkspaceThumbnail(...args) { return modelManagementController.captureWorkspaceThumbnail(...args); }
    function renderSavedModelsLobby(...args) { return modelManagementController.renderSavedModelsLobby(...args); }
    function scheduleAutoSave(...args) { return modelManagementController.scheduleAutoSave(...args); }
    function flushAutoSave(...args) { return modelManagementController.flushAutoSave(...args); }
    function startNewModelInWorkspace(...args) { return modelManagementController.startNewModelInWorkspace(...args); }

    function syncEditorHistory(modelId = state.activeModelId) {
      if (typeof modelId !== 'string' || !modelId) return;
      const url = `#model=${encodeURIComponent(modelId)}`;
      const entry = { view: 'editor', modelId };
      try { sessionStorage.setItem('tk_knex_active_model_id', modelId); } catch {}
      if (history.state?.view === 'editor') history.replaceState(entry, '', url);
      else history.pushState(entry, '', url);
    }

    async function closeTopModalForNavigation() {
      const modalIds = ['qrSignInPromptModal', 'qrShareModal', 'qrScanModal', 'arViewerModal', 'modelCheckModal', 'bomModal', 'renameModelModal', 'stlImportModal', 'manualBuilderModal'];
      const modal = modalIds.map(id => document.getElementById(id))
        .find(element => element && !element.classList.contains('hidden'));
      if (!modal) return false;
      if (modal.id === 'qrScanModal') await qrShareController?.closeScanner?.();
      else if (modal.id === 'arViewerModal') await closeARViewer();
      else modal.classList.add('hidden');
      return true;
    }

    async function handleBrowserNavigation(event) {
      const lobby = document.getElementById('homeLobbyOverlay');
      if (await closeTopModalForNavigation()) {
        if (lobby?.classList.contains('hidden') && state.activeModelId) syncEditorHistory();
        else history.pushState({ view: 'lobby' }, '', window.location.pathname + window.location.search);
        return;
      }

      if (event.state?.view === 'editor') {
        if (lobby && !lobby.classList.contains('hidden')) {
          const model = state.savedModels.find(item => item.id === event.state.modelId) ||
            state.localSavedModels.find(item => item.id === event.state.modelId);
          if (model) await openSavedModel(model);
        }
        return;
      }
      if (!lobby || !lobby.classList.contains('hidden')) return;

      await flushAutoSave();
      closeARViewer();
      void cloudSyncController?.flushPendingCloudSave?.();
      clearActiveModelSession();
      document.documentElement.classList.remove('tk-restore-pending');
      renderSavedModelsLobby();
      lobby.classList.remove('hidden');
      history.replaceState({ view: 'lobby' }, '', window.location.pathname + window.location.search);
    }

    async function openSavedModel(model) {
      await loadSceneData(model.data, true);
      persistActiveModelId(model.id);
      state.activeModelName = model.name || 'Armado K\'nex';
      document.getElementById('activeModelTitleInput').value = state.activeModelName;
      state.historyStack = [];
      state.historyIndex = -1;
      pushHistorySnapshot();
      fitCameraToModel();
      onWindowResize();
      document.getElementById('homeLobbyOverlay')?.classList.add('hidden');
      window.dispatchEvent(new Event('tk:model-opened'));
    }

    async function restoreActiveModel() {
      const pendingClass = 'tk-restore-pending';
      const requestedId = getRequestedActiveModelId();
      const lobby = document.getElementById('homeLobbyOverlay');
      if (!requestedId) {
        document.documentElement.classList.remove(pendingClass);
        lobby?.classList.remove('hidden');
        return false;
      }
      if (!state.cloudAuthResolved) return false;
      const model = state.savedModels.find(item => item.id === requestedId &&
        item.data && typeof item.data === 'object' && Array.isArray(item.data.instances));
      if (!model) {
        if (state.authUser && state.cloudSyncStatus === 'syncing') return false;
        clearActiveModelSession({ resetState: true });
        document.documentElement.classList.remove(pendingClass);
        lobby?.classList.remove('hidden');
        return false;
      }
      try {
        await openSavedModel(model);
        document.documentElement.classList.remove(pendingClass);
        return true;
      } catch (error) {
        console.error('No se pudo restaurar el modelo activo:', error);
        clearActiveModelSession({ resetState: true });
        document.documentElement.classList.remove(pendingClass);
        lobby?.classList.remove('hidden');
        return false;
      }
    }

    // 15. REGISTRO DE EVENTOS DE INTERFAZ Y ATAJOS DE TECLADO
    // =========================================================================
    function setupUIEvents() {
      initI18n();
      initARViewerControls();
      qrShareController?.bindEvents();
      if (!['editor', 'lobby'].includes(history.state?.view)) {
        history.replaceState({ view: 'lobby' }, '', window.location.href);
      }
      window.addEventListener('tk:model-opened', () => syncEditorHistory());
      window.addEventListener('popstate', event => { void handleBrowserNavigation(event); });
      window.addEventListener('tk:cloud-models-ready', () => {
        if (document.documentElement.classList.contains('tk-restore-pending')) {
          void restoreActiveModel();
        }
      });
      document.getElementById('btnViewAR')?.addEventListener('click', () => {
        const catalogSidebar = document.getElementById('leftSidebar');
        if (catalogSidebar && !catalogSidebar.classList.contains('hidden')) toggleCatalogSidebar();
        openARViewer({ state, THREE, showToast, activeCamera });
      });
      document.getElementById('btnNewModel')?.addEventListener('click', startNewModelInWorkspace);
      document.getElementById('btnLobbyToggleTheme')?.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
      document.getElementById('btnToggleTheme')?.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));

      document.getElementById('btnBackToHome')?.addEventListener('click', async () => {
        if (history.state?.view === 'editor') {
          await flushAutoSave();
          void cloudSyncController?.flushPendingCloudSave?.();
          history.back();
          return;
        }
        await flushAutoSave();
        closeARViewer();
        clearActiveModelSession();
        renderSavedModelsLobby();
        document.getElementById('homeLobbyOverlay')?.classList.remove('hidden');
        history.replaceState({ view: 'lobby' }, '', window.location.pathname + window.location.search);
      });

      document.getElementById('activeModelTitleInput')?.addEventListener('input', (e) => {
        state.activeModelName = e.target.value.trim() || translateText('Armado K\'nex');
        scheduleAutoSave();
      });

      document.getElementById('searchModelsInput')?.addEventListener('input', (e) => {
        state.modelSearchQuery = e.target.value;
        renderSavedModelsLobby();
      });

      document.getElementById('filterModelsSelect')?.addEventListener('change', e => { state.modelFilter = e.target.value; renderSavedModelsLobby(); });
      document.getElementById('sortModelsSelect')?.addEventListener('change', e => { state.modelSort = e.target.value; renderSavedModelsLobby(); });
      document.getElementById('btnToggleModelOptions')?.addEventListener('click', e => {
        const controls = document.getElementById('modelAdvancedControls');
        const isOpen = controls?.classList.toggle('is-open') || false;
        e.currentTarget.setAttribute('aria-expanded', String(isOpen));
      });
      const setModelsView = view => {
        state.modelView = view;
        document.getElementById('btnModelsGridView')?.classList.toggle('bg-[#567DF6]', view === 'grid');
        document.getElementById('btnModelsGridView')?.classList.toggle('text-white', view === 'grid');
        document.getElementById('btnModelsListView')?.classList.toggle('bg-[#567DF6]', view === 'list');
        document.getElementById('btnModelsListView')?.classList.toggle('text-white', view === 'list');
        renderSavedModelsLobby();
      };
      document.getElementById('btnModelsGridView')?.addEventListener('click', () => setModelsView('grid'));
      document.getElementById('btnModelsListView')?.addEventListener('click', () => setModelsView('list'));
      document.getElementById('btnDeleteSelectedModels')?.addEventListener('click', async () => {
        const ids = [...state.selectedSavedModelIds];
        if (!ids.length || !confirm(`¿Eliminar ${ids.length} modelo(s) seleccionado(s)? Esta acción no se puede deshacer.`)) return;
        if (ids.includes(state.activeModelId)) clearActiveModelSession({ resetState: true });
        for (const id of ids) {
          if (db.db) await db.deleteModel(id);
          void cloudSyncController?.deleteModelFromCloud(id);
        }
        state.savedModels = state.savedModels.filter(m => !state.selectedSavedModelIds.has(m.id));
        state.localSavedModels = (state.localSavedModels || []).filter(m => !ids.includes(m.id));
        state.selectedSavedModelIds.clear();
        renderSavedModelsLobby();
        showToast(`${ids.length} modelo(s) eliminado(s)`, 'info');
      });

      document.getElementById('savedModelsGrid')?.addEventListener('click', async (e) => {
        const selection = e.target.closest('[data-select-model]');
        if (selection) {
          const id = selection.dataset.selectModel;
          if (selection.checked) state.selectedSavedModelIds.add(id); else state.selectedSavedModelIds.delete(id);
          renderSavedModelsLobby();
          return;
        }
        const openBtn = e.target.closest('[data-open-model]');
        if (openBtn) {
          const model = state.savedModels.find(m => m.id === openBtn.dataset.openModel);
          if (model) {
            try {
              await openSavedModel(model);
            } catch (err) {
              console.error('No se pudo abrir el modelo:', err);
              showToast('No se pudo abrir el modelo. El modelo puede estar dañado.', 'error');
            }
          }
          return;
        }
        const delBtn = e.target.closest('[data-delete-model]');
        if (delBtn) {
          const id = delBtn.dataset.deleteModel;
          if (id === state.activeModelId) clearActiveModelSession({ resetState: true });
          if (db.db) await db.deleteModel(id);
          state.savedModels = state.savedModels.filter(m => m.id !== id);
          state.localSavedModels = (state.localSavedModels || []).filter(m => m.id !== id);
          state.selectedSavedModelIds.delete(id);
          renderSavedModelsLobby();
          void cloudSyncController?.deleteModelFromCloud(id);
          showToast('Modelo eliminado', 'info');
          return;
        }
        const renBtn = e.target.closest('[data-rename-model]');
        if (renBtn) {
          const model = state.savedModels.find(m => m.id === renBtn.dataset.renameModel);
          if (model) {
            state.renamingModelId = model.id;
            document.getElementById('inputRenameModelValue').value = model.name;
            document.getElementById('renameModelModal').classList.remove('hidden');
          }
        }
      });

      document.getElementById('btnCloseRenameModal')?.addEventListener('click', () => document.getElementById('renameModelModal').classList.add('hidden'));
      document.getElementById('btnCancelRenameModal')?.addEventListener('click', () => document.getElementById('renameModelModal').classList.add('hidden'));
      document.getElementById('btnConfirmRenameModal')?.addEventListener('click', async () => {
        const model = state.savedModels.find(m => m.id === state.renamingModelId);
        const newName = document.getElementById('inputRenameModelValue').value.trim();
        if (model && newName) {
          model.name = newName;
          model.updatedAt = Date.now();
          if (db.db) await db.saveModel(model);
          void cloudSyncController?.saveModelToCloud(model);
          renderSavedModelsLobby();
        }
        document.getElementById('renameModelModal').classList.add('hidden');
      });

      // Catálogo y filtros
      initSidebarResizer();
      document.getElementById('btnToggleCatalogSidebar')?.addEventListener('click', toggleCatalogSidebar);
      document.getElementById('btnCollapseSidebarInner')?.addEventListener('click', toggleCatalogSidebar);
      document.getElementById('searchPartsInput')?.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        renderCatalogUI();
      });

      const updateKitButtons = active => {
        const standardButton = document.getElementById('btnKitStandard');
        const kidButton = document.getElementById('btnKitKid');
        [[standardButton, active === 'standard'], [kidButton, active === 'kid-knex']].forEach(([button, selected]) => {
          if (!button) return;
          button.setAttribute('aria-pressed', String(selected));
          button.classList.toggle('border-[#567DF6]', selected);
          button.classList.toggle('bg-[#567DF6]/15', selected);
          button.classList.toggle('text-[#567DF6]', selected);
          button.classList.toggle('border-cad-border', !selected);
          button.classList.toggle('bg-cad-bg', !selected);
          button.classList.toggle('text-cad-muted', !selected);
        });
      };
      document.getElementById('btnKitStandard')?.addEventListener('click', () => {
        catalogController.setActiveKit('standard');
        updateKitButtons('standard');
      });
      document.getElementById('btnKitKid')?.addEventListener('click', () => {
        catalogController.setActiveKit('kid-knex');
        updateKitButtons('kid-knex');
      });

      document.getElementById('btnImportLaserDrawing')?.addEventListener('click', () => document.getElementById('laserDrawingModal')?.classList.remove('hidden'));
      document.getElementById('btnCloseLaserDrawing')?.addEventListener('click', () => document.getElementById('laserDrawingModal')?.classList.add('hidden'));
      document.getElementById('btnCancelLaserDrawing')?.addEventListener('click', () => document.getElementById('laserDrawingModal')?.classList.add('hidden'));
      document.getElementById('laserDrawingFile')?.addEventListener('change', async event => {
        const file = event.target.files?.[0];
        if (!file) return;
        const status = document.getElementById('laserDrawingStatus');
        const nameInput = document.getElementById('laserPartName');
        if (nameInput && !nameInput.value.trim()) nameInput.value = file.name.replace(/\\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        const button = document.getElementById('btnCreateLaserPart');
        try {
          const materialType = document.getElementById('laserMaterialType').value;
          const thickness = Math.max(0.5, Math.min(30, Number(document.getElementById('laserThickness').value) || 3));
          const parsed = importLaserDrawing(THREE, await file.text(), file.name, materialType, thickness);
          state.pendingLaserPart = { ...parsed, fileName: file.name };
          status.textContent = `Archivo listo: ${parsed.pieceCount} piezas independientes detectadas.`;
          button.disabled = false;
        } catch (error) {
          state.pendingLaserPart = null;
          button.disabled = true;
          status.textContent = error.message || 'No se pudo interpretar el archivo.';
        }
      });
      document.getElementById('laserMaterialType')?.addEventListener('change', () => {
        const isAcrylic = document.getElementById('laserMaterialType').value === 'Acrílico';
        document.getElementById('laserOpacityRow')?.classList.toggle('hidden', !isAcrylic);
      });
      document.getElementById('btnCreateLaserPart')?.addEventListener('click', async () => {
        const pending = state.pendingLaserPart;
        if (!pending?.pieces?.length) return;
        const materialType = document.getElementById('laserMaterialType').value;
        const colorHex = document.getElementById('laserColor').value;
        const opacity = materialType === 'Acrílico' ? Number(document.getElementById('laserOpacity').value) : 1;
        const baseName = document.getElementById('laserPartName').value.trim() || pending.fileName.replace(/\.[^.]+$/, '');
        const saveLocally = Boolean(document.getElementById('saveLaserPartLocally')?.checked);
        const createdParts = [];

        try {
          for (let index = 0; index < pending.pieces.length; index++) {
            const piece = pending.pieces[index];
            const suffix = String(index + 1).padStart(2, '0');
            const part = {
              id: 'laser_' + Date.now() + '_' + index + '_' + Math.random().toString(36).slice(2, 7),
              name: pending.pieces.length === 1 ? baseName : `${baseName} · ${suffix}`,
              category: materialType,
              colorHex,
              material: materialType,
              materialOptions: createLaserMaterialOptions(materialType, colorHex, opacity),
              geometryData: piece.geometryData,
              importPlacementCenter: piece.placementCenter,
              sourceFormat: pending.sourceFormat,
              sourceName: pending.sourceName,
              sourcePieceIndex: index,
              sourcePieceCount: pending.pieceCount,
              thickness: pending.thickness,
              projectOnly: true,
              rawOrientation: false,
              ports: [],
              fallbackPorts: []
            };

            await getPartGeometry(part);
            state.partsCatalog.push(part);
            // getPartGeometry centra cada malla individualmente. Reaplicamos
            // el centro original de su contorno para reconstruir el nesting.
            const importCenter = Array.isArray(part.importPlacementCenter)
              ? new THREE.Vector3(...part.importPlacementCenter).applyAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2).toArray()
              : [0, 0, 0];
            await addPartInstanceToScene(part.id, { position: importCenter });
            createdParts.push(part);
          }

          if (saveLocally && db.db) {
            for (const part of createdParts) {
              await db.savePart({ ...part, projectOnly: false, savedLocally: true });
            }
            showToast(`${createdParts.length} piezas añadidas y guardadas en Mis piezas locales.`, 'success');
          } else if (saveLocally) {
            showToast(`${createdParts.length} piezas añadidas al proyecto; el almacenamiento local no está disponible.`, 'warning');
          } else {
            showToast(`${createdParts.length} piezas independientes añadidas al proyecto.`, 'success');
          }

          renderCatalogUI();
          document.getElementById('laserDrawingModal').classList.add('hidden');
          document.getElementById('laserDrawingFile').value = '';
          document.getElementById('btnCreateLaserPart').disabled = true;
          document.getElementById('laserDrawingStatus').textContent = 'Selecciona un archivo SVG o DXF.';
          state.pendingLaserPart = null;
          pushHistorySnapshot();
          scheduleAutoSave();
        } catch (error) {
          showToast(error.message || 'No se pudieron crear todas las piezas.', 'error');
        }
      });

      document.getElementById('filterPartsCategory')?.addEventListener('change', (e) => {
        state.filterCategory = e.target.value;
        renderCatalogUI();
      });

      document.getElementById('partsCatalogList')?.addEventListener('click', (e) => {
        const addBtn = e.target.closest('[data-add-part]');
        if (addBtn) {
          const selectedPart = state.partsCatalog.find(part => part.id === addBtn.dataset.addPart);
          if (selectedPart?.category === 'Tornillería' && selectedPart.fallbackProcedural === 'm3_phillips_screw') {
            beginFastenerInsertion(addBtn.dataset.addPart);
          } else {
            addPartInstanceToScene(addBtn.dataset.addPart);
          }
          return;
        }
        const portBtn = e.target.closest('[data-edit-ports]');
        if (portBtn) {
          enterPortEditor(portBtn.dataset.editPorts);
        }
      });

      // Herramientas de barra superior
      document.getElementById('btnUndo')?.addEventListener('click', undoAction);
      document.getElementById('btnRedo')?.addEventListener('click', redoAction);
      document.getElementById('btnModeDrag')?.addEventListener('click', () => setToolMode('drag'));
      document.getElementById('btnModeOrbit')?.addEventListener('click', () => setToolMode('orbit'));
      document.getElementById('btnModeTranslate')?.addEventListener('click', () => setToolMode('translate'));
      document.getElementById('btnModeRotate')?.addEventListener('click', () => setToolMode('rotate'));
      document.getElementById('btnShowHiddenPieces')?.addEventListener('click', showAllHiddenPieces);
      document.getElementById('btnFlushToPlane')?.addEventListener('click', alignSelectedFlushToPlane);
      document.getElementById('btnInspFlushPlane')?.addEventListener('click', alignSelectedFlushToPlane);
      document.getElementById('btnEditFlexibleRod')?.addEventListener('click', toggleFlexibleEditor);
      document.getElementById('btnResetFlexibleRod')?.addEventListener('click', resetFlexibleRodShape);
      document.getElementById('hingeAngleSlider')?.addEventListener('input', (e) => {
        setHingeAngle(state.selectedInstance, e.currentTarget.value);
        scheduleAutoSave();
      });
      document.getElementById('qpHingeAngleSlider')?.addEventListener('input', (e) => {
        setHingeAngle(state.selectedInstance, e.currentTarget.value);
        scheduleAutoSave();
      });
      document.getElementById('hingeAngleSlider')?.addEventListener('change', () => pushHistorySnapshot());
      document.getElementById('qpHingeAngleSlider')?.addEventListener('change', () => pushHistorySnapshot());
      document.getElementById('btnResetHinge')?.addEventListener('click', () => {
        setHingeAngle(state.selectedInstance, 0);
        updateInspectorUI();
        pushHistorySnapshot();
        scheduleAutoSave();
      });
      document.getElementById('btnQpResetHinge')?.addEventListener('click', () => {
        setHingeAngle(state.selectedInstance, 0);
        pushHistorySnapshot();
        scheduleAutoSave();
      });
      document.getElementById('btnQpEditFlexibleRod')?.addEventListener('click', toggleFlexibleEditor);
      document.getElementById('btnQpResetFlexibleRod')?.addEventListener('click', resetFlexibleRodShape);
      document.getElementById('btnGroupConnected')?.addEventListener('click', groupSelectedOrConnectedPieces);
      document.getElementById('btnAlignFaces')?.addEventListener('click', startFaceAlignment);
      document.getElementById('btnPickMateA')?.addEventListener('click', () => beginMateConnectorPick('A'));
      document.getElementById('btnPickMateB')?.addEventListener('click', () => {
        if (!matePickState.connectorA) { showToast('Primero selecciona el primer conector.', 'warning'); return; }
        beginMateConnectorPick('B');
      });
      // Mates permanece en su posición estática dentro de la barra CAD.
      // No reubicarlo por búsqueda de texto: puede coincidir con menús ocultos o duplicados.
      let pendingMatePreview = null;
      let matePreviewAnimationFrame = 0;
      let matePreviewAnimationStart = 0;
      const matesDropdown = document.getElementById('matesTypeDropdown');
      const matesMenuButton = document.getElementById('btnOpenMates');
      matesMenuButton?.addEventListener('click', event => {
        event.stopPropagation();
        const opening = matesDropdown?.classList.contains('hidden');
        matesDropdown?.classList.toggle('hidden', !opening);
        matesMenuButton.setAttribute('aria-expanded', String(Boolean(opening)));
      });
      document.addEventListener('click', event => {
        if (!event.target.closest('#matesToolbarMenu')) {
          matesDropdown?.classList.add('hidden');
          matesMenuButton?.setAttribute('aria-expanded', 'false');
        }
      });
      function openMateAssistant(type) {
        const modal = document.getElementById('matesModal');
        const selectA = document.getElementById('mateInstanceA');
        const selectB = document.getElementById('mateInstanceB');
        if (!modal || !selectA || !selectB) return;
        cancelMatePreview(false);
        const options = state.sceneInstances.map((inst, index) => {
          const part = state.partsCatalog.find(item => item.id === inst.partId);
          return { uid: inst.uid, label: part?.name || `Pieza ${index + 1}` };
        });
        const markup = options.map((item, index) => `<option value="${item.uid}">${item.label.replace(/[<>&"]/g, '')} · ${index + 1}</option>`).join('');
        selectA.innerHTML = markup;
        selectB.innerHTML = markup;
        if (options.length > 1) selectB.selectedIndex = 1;
        document.getElementById('mateType').value = type;
        document.getElementById('mateCreateStatus').textContent = options.length > 1
          ? 'Paso 1: selecciona el conector primario directamente sobre una pieza.'
          : 'Añade al menos dos piezas al ensamblaje.';
        document.getElementById('btnPreviewMate').disabled = true;
        document.getElementById('matePreviewActions').classList.add('hidden');
        document.getElementById('matePreviewActions').classList.remove('flex');
        modal.classList.remove('hidden');
        renderMateList();
      }
      matesDropdown?.querySelectorAll('[data-mate-type]').forEach(button => {
        button.addEventListener('click', () => {
          matesDropdown.classList.add('hidden');
          matesMenuButton?.setAttribute('aria-expanded', 'false');
          openMateAssistant(button.dataset.mateType);
        });
      });
      document.getElementById('btnPickMateA')?.addEventListener('click', () => beginMateConnectorPick('A'));
      document.getElementById('btnPickMateB')?.addEventListener('click', () => {
        if (!matePickState.connectorA) { showToast('Primero selecciona el primer conector.', 'warning'); return; }
        beginMateConnectorPick('B');
      });
      document.getElementById('btnCloseMates')?.addEventListener('click', () => {
        cancelMatePreview(false);
        document.getElementById('matesModal')?.classList.add('hidden');
      });

      function getMateSelection() {
        const a = state.sceneInstances.find(inst => inst.uid === document.getElementById('mateInstanceA')?.value);
        const b = state.sceneInstances.find(inst => inst.uid === document.getElementById('mateInstanceB')?.value);
        const connectorA = matePickState.connectorA;
        const connectorB = matePickState.connectorB;
        if (!a || !b || a === b) throw new Error('Selecciona dos piezas diferentes.');
        if (!connectorA || !connectorB || a !== matePickState.instanceA || b !== matePickState.instanceB) {
          throw new Error('Selecciona los dos conectores directamente sobre las piezas.');
        }
        return { a, b, connectorA, connectorB, type: document.getElementById('mateType')?.value || 'fastened' };
      }
      function captureInstancePose(instance) {
        return { position: instance.mesh.position.clone(), quaternion: instance.mesh.quaternion.clone(), scale: instance.mesh.scale.clone() };
      }
      function restoreInstancePose(instance, pose) {
        if (!instance?.mesh || !pose) return;
        instance.mesh.position.copy(pose.position);
        instance.mesh.quaternion.copy(pose.quaternion);
        instance.mesh.scale.copy(pose.scale);
        instance.mesh.updateMatrixWorld(true);
      }
      function stopMatePreviewAnimation() {
        if (matePreviewAnimationFrame) cancelAnimationFrame(matePreviewAnimationFrame);
        matePreviewAnimationFrame = 0;
        const playButton = document.getElementById('btnPlayMatePreview');
        if (playButton) playButton.textContent = '▶ Reproducir';
      }
      function animateMatePreview(timestamp) {
        if (!pendingMatePreview) { stopMatePreviewAnimation(); return; }
        if (!matePreviewAnimationStart) matePreviewAnimationStart = timestamp;
        const elapsed = (timestamp - matePreviewAnimationStart) / 2800;
        const phase = Math.sin(elapsed * Math.PI * 2);
        const type = pendingMatePreview.mate.type;
        const angleInput = document.getElementById('mateInitialAngle');
        const offsetInput = document.getElementById('mateInitialOffset');
        const baseAngle = Number(angleInput?.value) || 0;
        const baseOffset = Number(offsetInput?.value) || 0;
        if (type === 'revolute' || type === 'cylindrical') pendingMatePreview.mate.params.angle = baseAngle + phase * 45;
        if (type === 'slider' || type === 'cylindrical') pendingMatePreview.mate.params.offset = baseOffset + phase * 20;
        restoreInstancePose(pendingMatePreview.moving, pendingMatePreview.originalPose);
        solveMateSet(THREE, [pendingMatePreview.mate], state.sceneInstances);
        matePreviewAnimationFrame = requestAnimationFrame(animateMatePreview);
      }
      function cancelMatePreview(updateStatus = true) {
        stopMatePreviewAnimation();
        matePreviewAnimationStart = 0;
        if (!pendingMatePreview) return;
        restoreInstancePose(pendingMatePreview.moving, pendingMatePreview.originalPose);
        pendingMatePreview = null;
        document.getElementById('matePreviewActions')?.classList.add('hidden');
        document.getElementById('matePreviewActions')?.classList.remove('flex');
        document.getElementById('btnPreviewMate')?.classList.remove('hidden');
        if (updateStatus) document.getElementById('mateCreateStatus').textContent = 'Vista previa cancelada. El ensamblaje volvió a su posición anterior.';
      }
      function buildPendingMate() {
        const { a, b, connectorA, connectorB, type } = getMateSelection();
        const mate = createMateRecord(type, a, b, {
          angle: Number(document.getElementById('mateInitialAngle')?.value) || 0,
          offset: Number(document.getElementById('mateInitialOffset')?.value) || 0
        });
        mate.connectorA = { position: connectorA.position, quaternion: connectorA.quaternion };
        mate.connectorB = { position: connectorB.position, quaternion: connectorB.quaternion };
        mate.connectorFeatures = { A: connectorA.feature || null, B: connectorB.feature || null };
        return { mate, a, b };
      }
      function previewMate() {
        try {
          cancelMatePreview(false);
          const { mate, b } = buildPendingMate();
          pendingMatePreview = { mate, moving: b, originalPose: captureInstancePose(b) };
          solveMateSet(THREE, [mate], state.sceneInstances);
          document.getElementById('matePreviewActions').classList.remove('hidden');
          document.getElementById('matePreviewActions').classList.add('flex');
          document.getElementById('btnPreviewMate').classList.add('hidden');
          document.getElementById('mateCreateStatus').textContent = 'Vista previa activa. Ajusta ángulo o desplazamiento; acepta para guardar o cancela para restaurar.';
          showToast('Vista previa del Mate activa.', 'success');
        } catch (error) {
          document.getElementById('mateCreateStatus').textContent = error.message;
        }
      }
      function updateMatePreview() {
        if (!pendingMatePreview) return;
        try {
          restoreInstancePose(pendingMatePreview.moving, pendingMatePreview.originalPose);
          const { mate } = buildPendingMate();
          pendingMatePreview.mate = mate;
          solveMateSet(THREE, [mate], state.sceneInstances);
        } catch (error) {
          cancelMatePreview(false);
          document.getElementById('mateCreateStatus').textContent = error.message;
        }
      }
      document.getElementById('btnPreviewMate')?.addEventListener('click', previewMate);
      document.getElementById('btnPlayMatePreview')?.addEventListener('click', () => {
        if (!pendingMatePreview) return;
        if (matePreviewAnimationFrame) {
          stopMatePreviewAnimation();
          matePreviewAnimationStart = 0;
          return;
        }
        matePreviewAnimationStart = 0;
        const type = pendingMatePreview.mate.type;
        if (type === 'fastened') {
          document.getElementById('mateCreateStatus').textContent = 'La relación fija no tiene grados de libertad; la vista previa muestra únicamente el acoplamiento.';
          return;
        }
        const playButton = document.getElementById('btnPlayMatePreview');
        if (playButton) playButton.textContent = 'Ⅱ Pausar';
        matePreviewAnimationFrame = requestAnimationFrame(animateMatePreview);
      });
      document.getElementById('mateInitialAngle')?.addEventListener('input', () => { stopMatePreviewAnimation(); updateMatePreview(); });
      document.getElementById('mateInitialOffset')?.addEventListener('input', () => { stopMatePreviewAnimation(); updateMatePreview(); });
      document.getElementById('btnCancelMatePreview')?.addEventListener('click', () => cancelMatePreview(true));
      document.getElementById('btnAcceptMatePreview')?.addEventListener('click', () => {
        if (!pendingMatePreview) return;
        stopMatePreviewAnimation();
        matePreviewAnimationStart = 0;
        restoreInstancePose(pendingMatePreview.moving, pendingMatePreview.originalPose);
        pendingMatePreview.mate.params.angle = Number(document.getElementById('mateInitialAngle')?.value) || 0;
        pendingMatePreview.mate.params.offset = Number(document.getElementById('mateInitialOffset')?.value) || 0;
        solveMateSet(THREE, [pendingMatePreview.mate], state.sceneInstances);
        const mate = pendingMatePreview.mate;
        state.mates.push(mate);
        pendingMatePreview = null;
        document.getElementById('matePreviewActions').classList.add('hidden');
        document.getElementById('matePreviewActions').classList.remove('flex');
        document.getElementById('btnPreviewMate').classList.remove('hidden');
        clearMateConnectorMarkers();
        renderMateList();
        document.getElementById('mateCreateStatus').textContent = 'Relación aceptada y guardada en el ensamblaje.';
        pushHistorySnapshot();
        scheduleAutoSave();
      });
      document.getElementById('btnCreateMate')?.addEventListener('click', previewMate);
      function renderMateList() {
        const list = document.getElementById('mateList');
        if (!list) return;
        list.innerHTML = state.mates.map(mate => {
          const a = state.sceneInstances.find(inst => inst.uid === mate.instanceAUid);
          const b = state.sceneInstances.find(inst => inst.uid === mate.instanceBUid);
          const name = uid => {
            const inst = state.sceneInstances.find(item => item.uid === uid);
            return state.partsCatalog.find(part => part.id === inst?.partId)?.name || 'Pieza';
          };
          return `<div class="rounded-lg border border-cad-border bg-cad-bg p-2 space-y-2"><div class="flex items-center justify-between gap-2"><div class="min-w-0"><strong class="block truncate">${MATE_TYPES[mate.type]?.label || mate.type}</strong><span class="text-[10px] text-cad-muted">${name(mate.instanceAUid)} ↔ ${name(mate.instanceBUid)}</span></div><button type="button" data-delete-mate="${mate.id}" class="rounded px-2 py-1 text-[#ED6762] hover:bg-[#ED6762]/10">Eliminar</button></div><div class="flex gap-2"><button type="button" data-mate-flip="${mate.id}" class="flex-1 rounded border border-cad-border px-2 py-1 text-[10px] text-cad-text">${mate.params.flipPrimary ? '✓ ' : ''}Invertir eje Z</button><button type="button" data-mate-rotate="${mate.id}" class="flex-1 rounded border border-cad-border px-2 py-1 text-[10px] text-cad-text">Girar secundario 90°</button></div>${mate.type === 'revolute' || mate.type === 'cylindrical' ? `<label class="block text-[10px] text-cad-muted">Ángulo <span>${mate.params.angle}°</span><input data-mate-angle="${mate.id}" type="range" min="-180" max="180" step="1" value="${mate.params.angle}" class="w-full accent-[#567DF6]"></label>` : ''}${mate.type === 'slider' || mate.type === 'cylindrical' ? `<label class="block text-[10px] text-cad-muted">Desplazamiento <span>${mate.params.offset.toFixed(1)} mm</span><input data-mate-offset="${mate.id}" type="range" min="-100" max="100" step="0.5" value="${mate.params.offset}" class="w-full accent-[#567DF6]"></label>` : ''}</div>`;
        }).join('') || '<p class="text-xs text-cad-muted">Todavía no hay relaciones.</p>';
        list.querySelectorAll('[data-mate-angle]').forEach(input => input.addEventListener('input', () => {
          const mate = state.mates.find(item => item.id === input.dataset.mateAngle);
          if (!mate) return;
          mate.params.angle = Number(input.value);
          const label = input.previousElementSibling;
          if (label) label.textContent = `${mate.params.angle}°`;
          solveMateSet(THREE, [mate], state.sceneInstances);
          scheduleAutoSave();
        }));
        list.querySelectorAll('[data-mate-offset]').forEach(input => input.addEventListener('input', () => {
          const mate = state.mates.find(item => item.id === input.dataset.mateOffset);
          if (!mate) return;
          mate.params.offset = Number(input.value);
          const label = input.previousElementSibling;
          if (label) label.textContent = `${mate.params.offset.toFixed(1)} mm`;
          solveMateSet(THREE, [mate], state.sceneInstances);
          scheduleAutoSave();
        }));
        list.querySelectorAll('[data-mate-flip]').forEach(button => button.addEventListener('click', () => {
          const mate = state.mates.find(item => item.id === button.dataset.mateFlip);
          if (!mate) return;
          mate.params.flipPrimary = !mate.params.flipPrimary;
          solveMateSet(THREE, [mate], state.sceneInstances);
          renderMateList();
          pushHistorySnapshot();
          scheduleAutoSave();
        }));
        list.querySelectorAll('[data-mate-rotate]').forEach(button => button.addEventListener('click', () => {
          const mate = state.mates.find(item => item.id === button.dataset.mateRotate);
          if (!mate) return;
          mate.params.secondaryQuarter = ((Number(mate.params.secondaryQuarter) || 0) + 1) % 4;
          solveMateSet(THREE, [mate], state.sceneInstances);
          renderMateList();
          pushHistorySnapshot();
          scheduleAutoSave();
        }));
        list.querySelectorAll('[data-delete-mate]').forEach(button => button.addEventListener('click', () => {
          state.mates = state.mates.filter(mate => mate.id !== button.dataset.deleteMate);
          renderMateList();
          pushHistorySnapshot();
          scheduleAutoSave();
        }));
      }
      document.getElementById('btnJoinMode')?.addEventListener('click', toggleJoinMode);
      document.getElementById('btnCancelJoinMode')?.addEventListener('click', () => stopJoinMode());
      document.getElementById('btnUngroupSelected')?.addEventListener('click', ungroupSelectedPieces);
      document.getElementById('btnInspGroupToggle')?.addEventListener('click', groupSelectedOrConnectedPieces);
      document.getElementById('btnDuplicate')?.addEventListener('click', duplicateSelectedInstance);
      document.getElementById('btnDeleteSelected')?.addEventListener('click', deleteSelectedInstance);
      document.getElementById('btnPresentationMode')?.addEventListener('click', () => togglePresentation(false));
      document.getElementById('btnExitPresentation')?.addEventListener('click', () => togglePresentation(true));

      document.getElementById('btnTogglePortSnap')?.addEventListener('click', (e) => {
        state.portSnapEnabled = !state.portSnapEnabled;
        const btn = e.currentTarget;
        btn.querySelector('span:last-child').textContent = state.portSnapEnabled ? 'Imán: ON' : 'Imán: OFF';
        btn.style.opacity = state.portSnapEnabled ? '1' : '0.55';
      });

      document.getElementById('selectMoveStep')?.addEventListener('change', (e) => {
        state.moveStep = parseFloat(e.target.value) || 0;
      });
      document.getElementById('selectRotStep')?.addEventListener('change', (e) => {
        state.rotStepDeg = parseFloat(e.target.value) || 0;
        transformControls.setRotationSnap(state.rotStepDeg > 0 ? THREE.MathUtils.degToRad(state.rotStepDeg) : null);
      });

      document.getElementById('btnToggleCameraType')?.addEventListener('click', (e) => {
        state.isOrthographic = !state.isOrthographic;
        const prevPos = activeCamera.position.clone();
        activeCamera = state.isOrthographic ? orthoCamera : perspCamera;
        activeCamera.position.copy(prevPos);
        orbitControls.object = activeCamera;
        transformControls.camera = activeCamera;
        e.currentTarget.textContent = state.isOrthographic ? 'ORTO' : 'PERSP';
        setCameraView(state.currentView);
      });

      document.getElementById('btnClearScene')?.addEventListener('click', async () => {
        await loadSceneData({ instances: [], layers: state.layers, notes: [] });
        pushHistorySnapshot();
        showToast('Plano de trabajo vaciado', 'info');
      });

      exportController.bindExportEvents();

      // Capas y entorno
      document.getElementById('btnToggleLayersMenu')?.addEventListener('click', (e) => {
        const menu = document.getElementById('layersDropdownMenu');
        const rect = e.currentTarget.getBoundingClientRect();
        menu.style.left = `${Math.max(12, rect.right - 320)}px`;
        menu.style.top = `${rect.bottom + 6}px`;
        menu.classList.toggle('hidden');
        renderLayersMenu();
      });
      document.getElementById('btnAddLayer')?.addEventListener('click', () => {
        const id = 'layer_' + Date.now();
        state.layers.push({ id, name: `Capa ${state.layers.length + 1}`, visible: true, locked: false });
        state.activeLayerId = id;
        renderLayersMenu();
        scheduleAutoSave();
      });
      document.getElementById('layersListContainer')?.addEventListener('click', (e) => {
        const sel = e.target.closest('[data-select-layer]');
        if (sel) { state.activeLayerId = sel.dataset.selectLayer; renderLayersMenu(); return; }
        const vis = e.target.closest('[data-toggle-layer-vis]');
        if (vis) {
          const l = state.layers.find(x => x.id === vis.dataset.toggleLayerVis);
          if (l) { l.visible = !l.visible; syncInstancesWithLayers(); renderLayersMenu(); scheduleAutoSave(); }
          return;
        }
        const lck = e.target.closest('[data-toggle-layer-lock]');
        if (lck) {
          const l = state.layers.find(x => x.id === lck.dataset.toggleLayerLock);
          if (l) { l.locked = !l.locked; syncInstancesWithLayers(); renderLayersMenu(); scheduleAutoSave(); }
        }
      });
      document.getElementById('chkLayerGrid')?.addEventListener('change', (e) => {
        if (gridHelper) gridHelper.visible = e.target.checked;
        if (subGridHelper) subGridHelper.visible = e.target.checked;
      });
      document.getElementById('chkLayerShadows')?.addEventListener('change', (e) => {
        shadowPlane.visible = e.target.checked;
      });
      document.getElementById('chkLayerEdges')?.addEventListener('change', (e) => {
        state.sceneInstances.forEach(inst => {
          const edges = inst.mesh.getObjectByName('partEdges');
          if (edges) edges.visible = e.target.checked;
        });
      });

      // Notas adhesivas editables
      document.getElementById('btnAddNote')?.addEventListener('click', () => {
        const pos = state.selectedInstance ? state.selectedInstance.mesh.position.clone().add(new THREE.Vector3(0, 14, 0)) : new THREE.Vector3(0, 12, 0);
        state.sceneNotes.push({ id: 'note_' + Date.now(), text: `Paso ${state.sceneNotes.length + 1}: Encajar pieza`, position: pos.toArray(), color: '#FFE870', width: 220, height: 96, collapsed: false });
        updateSceneNotesPositions();
        pushHistorySnapshot();
        scheduleAutoSave();
      });
      const notesLayer = document.getElementById('sceneNotesLayer');
      let noteDrag = null;
      let noteResize = null;
      notesLayer?.addEventListener('pointerdown', e => {
        const noteCard = e.target.closest('[data-scene-note]');
        if (!noteCard) return;
        noteResize = { id: noteCard.dataset.sceneNote, width: noteCard.offsetWidth, height: noteCard.offsetHeight };
        const handle = e.target.closest('[data-note-drag]');
        if (!handle) return;
        const note = state.sceneNotes.find(item => item.id === handle.dataset.noteDrag);
        if (!note) return;
        handle.setPointerCapture?.(e.pointerId);
        const rect = renderer.domElement.getBoundingClientRect();
        const projected = new THREE.Vector3(...note.position).project(activeCamera);
        const anchorX = rect.left + ((projected.x + 1) / 2) * rect.width;
        const anchorY = rect.top + ((-projected.y + 1) / 2) * rect.height;
        noteDrag = { id: note.id, pointerId: e.pointerId, offsetX: anchorX - e.clientX, offsetY: anchorY - e.clientY, depth: projected.z };
      });
      window.addEventListener('pointermove', e => {
        if (!noteDrag || e.pointerId !== noteDrag.pointerId) return;
        const rect = renderer.domElement.getBoundingClientRect();
        const x = e.clientX + noteDrag.offsetX - rect.left;
        const y = e.clientY + noteDrag.offsetY - rect.top;
        const note = state.sceneNotes.find(item => item.id === noteDrag.id);
        if (!note) return;
        note.position = new THREE.Vector3((x / rect.width) * 2 - 1, 1 - (y / rect.height) * 2, noteDrag.depth).unproject(activeCamera).toArray();
        updateSceneNotesPositions();
      });
      const finishNotePointer = e => {
        if (noteDrag && e.pointerId === noteDrag.pointerId) {
          noteDrag = null;
          pushHistorySnapshot();
          scheduleAutoSave();
        }
        if (noteResize) {
          const note = state.sceneNotes.find(item => item.id === noteResize.id);
          const card = Array.from(notesLayer?.querySelectorAll('[data-scene-note]') || []).find(item => item.dataset.sceneNote === noteResize.id);
          if (note && card && (Math.abs(card.offsetWidth - noteResize.width) > 2 || Math.abs(card.offsetHeight - noteResize.height) > 2)) {
            note.width = card.offsetWidth;
            note.height = card.offsetHeight;
            pushHistorySnapshot();
            scheduleAutoSave();
          }
          noteResize = null;
        }
      };
      window.addEventListener('pointerup', finishNotePointer);
      window.addEventListener('pointercancel', finishNotePointer);
      notesLayer?.addEventListener('input', e => {
        const textInput = e.target.closest('[data-note-text]');
        if (textInput) {
          const note = state.sceneNotes.find(item => item.id === textInput.dataset.noteText);
          if (note) { note.text = textInput.value; scheduleAutoSave(); }
          return;
        }
        const colorInput = e.target.closest('[data-note-color]');
        if (colorInput) {
          const note = state.sceneNotes.find(item => item.id === colorInput.dataset.noteColor);
          const card = colorInput.closest('[data-scene-note]');
          if (note && card) {
            note.color = colorInput.value;
            card.style.setProperty('--scene-note-color', colorInput.value);
            const channels = colorInput.value.slice(1).match(/../g).map(channel => parseInt(channel, 16));
            const textColor = channels[0] * 0.299 + channels[1] * 0.587 + channels[2] * 0.114 > 155 ? '#2F3644' : '#FFFFFF';
            card.style.setProperty('--scene-note-text-color', textColor);
          }
        }
      });
      notesLayer?.addEventListener('change', e => {
        if (e.target.matches('[data-note-text], [data-note-color]')) {
          pushHistorySnapshot();
          scheduleAutoSave();
        }
      });
      notesLayer?.addEventListener('keydown', e => {
        if (e.target.matches('[data-note-text]')) e.stopPropagation();
      });
      notesLayer?.addEventListener('click', e => {
        const del = e.target.closest('[data-del-note]');
        const collapse = e.target.closest('[data-collapse-note]');
        const expand = e.target.closest('[data-expand-note]');
        const sizeButton = e.target.closest('[data-size-note]');
        if (del) {
          state.sceneNotes = state.sceneNotes.filter(note => note.id !== del.dataset.delNote);
        } else if (sizeButton) {
          const note = state.sceneNotes.find(item => item.id === sizeButton.dataset.sizeNote);
          const card = sizeButton.closest('[data-scene-note]');
          if (!note || !card) return;
          const step = Number(sizeButton.dataset.noteSize) || 1;
          note.width = Math.max(150, Math.min(420, (Number(note.width) || 220) + step * 24));
          note.height = Math.max(76, Math.min(360, (Number(note.height) || 96) + step * 16));
          card.style.width = `${note.width}px`;
          card.style.height = `${note.height}px`;
        } else if (collapse || expand) {
          const noteId = collapse?.dataset.collapseNote || expand?.dataset.expandNote;
          const note = state.sceneNotes.find(item => item.id === noteId);
          if (note) note.collapsed = Boolean(collapse);
        } else return;
        notesLayer.dataset.noteIds = '__refresh__';
        updateSceneNotesPositions();
        pushHistorySnapshot();
        scheduleAutoSave();
      });
      // BOM Modal
      document.getElementById('btnOpenBom')?.addEventListener('click', () => {
        document.getElementById('bomModelTitle').textContent = state.activeModelName;
        const counts = new Map();
        let totalCount = 0;
        state.sceneInstances.forEach(inst => {
          getCountableComponents(inst).forEach(component => {
            const key = `${component.partId}_${component.colorHex}`;
            if (!counts.has(key)) counts.set(key, { name: component.name, category: component.category, colorHex: component.colorHex, qty: 0 });
            counts.get(key).qty += component.qty;
            totalCount += component.qty;
          });
        });
        const rows = Array.from(counts.values());
        document.getElementById('bomTableBody').innerHTML = rows.length === 0
          ? `<tr><td colspan="4" class="py-6 text-center text-cad-muted">No hay piezas en el armado aún.</td></tr>`
          : rows.map(r => `
              <tr>
                <td class="py-2 font-medium text-cad-text">${escapeModelCheckText(r.name)}</td>
                <td class="py-2 text-cad-muted">${escapeModelCheckText(r.category)}</td>
                <td class="py-2"><span class="inline-block w-3 h-3 rounded-full border border-white/30" style="background:${r.colorHex}"></span></td>
                <td class="py-2 text-right font-mono font-bold text-cad-text">${r.qty}</td>
              </tr>
            `).join('');
        document.getElementById('bomTotalCount').textContent = String(totalCount);
        document.getElementById('bomModal').classList.remove('hidden');
      });
      document.getElementById('btnCopyBom')?.addEventListener('click', async () => {
        const rows = Array.from(document.querySelectorAll('#bomTableBody tr'))
          .map(row => Array.from(row.cells).map(cell => cell.textContent.trim()).join('\t'))
          .filter(Boolean);
        const content = ['Pieza\tCategoría\tColor\tCantidad', ...rows].join('\n');
        try {
          await navigator.clipboard.writeText(content);
          showToast('Lista de materiales copiada.', 'success');
        } catch (error) {
          showToast('No se pudo copiar la lista de materiales.', 'warning');
        }
      });
      document.getElementById('btnCloseBomModal')?.addEventListener('click', () => document.getElementById('bomModal').classList.add('hidden'));
      document.getElementById('btnCloseBomFooter')?.addEventListener('click', () => document.getElementById('bomModal').classList.add('hidden'));

      const closeModelCheck = () => document.getElementById('modelCheckModal')?.classList.add('hidden');
      document.getElementById('btnCloseModelCheck')?.addEventListener('click', closeModelCheck);
      document.getElementById('btnCloseModelCheckFooter')?.addEventListener('click', closeModelCheck);
      document.getElementById('modelCheckResults')?.addEventListener('click', (e) => {
        const row = e.target.closest('[data-model-check-uids]');
        if (!row) return;
        const selected = JSON.parse(row.dataset.modelCheckUids)
          .map(uid => state.sceneInstances.find(inst => inst.uid === uid))
          .filter(Boolean);
        if (selected.length === 0) return;
        selectInstance(selected[0]);
        if (selected.length > 1) selectInstance(selected[1], true);
        closeModelCheck();
        fitCameraToModel();
      });

      // Generador de Manual de Armado Paso a Paso (Estilo Instructivo TK Assembly + PDF)
      initManualBuilderEvents();

      // ViewCube 3D interactivo (Clic en caras, arrastre para orbitar y flechas adyacentes)
      let vcDragging = false;
      let vcMoved = false;
      let vcLast = { x: 0, y: 0 };
      const vcScene = document.getElementById('viewCubeScene');
      vcScene?.addEventListener('pointerdown', (e) => {
        vcDragging = true;
        vcMoved = false;
        vcLast = { x: e.clientX, y: e.clientY };
        e.stopPropagation();
      });
      window.addEventListener('pointermove', (e) => {
        if (!vcDragging) return;
        const dx = e.clientX - vcLast.x;
        const dy = e.clientY - vcLast.y;
        if (Math.hypot(dx, dy) > 2) vcMoved = true;
        vcLast = { x: e.clientX, y: e.clientY };
        if (vcMoved) {
          state.currentView = 'FREE';
          updateViewCubeArrows();
          const offset = activeCamera.position.clone().sub(orbitControls.target);
          const sph = new THREE.Spherical().setFromVector3(offset);
          sph.theta -= dx * 0.012;
          sph.phi = THREE.MathUtils.clamp(sph.phi - dy * 0.012, 0.05, Math.PI - 0.05);
          offset.setFromSpherical(sph);
          activeCamera.position.copy(orbitControls.target).add(offset);
          activeCamera.lookAt(orbitControls.target);
          orbitControls.update();
        }
      });
      window.addEventListener('pointerup', (e) => {
        if (!vcDragging) return;
        vcDragging = false;
        if (!vcMoved) {
          const face = e.target.closest('[data-vc-view]');
          if (face) setCameraView(face.dataset.vcView);
        }
      });
      document.getElementById('btnViewCubeIso')?.addEventListener('click', () => setCameraView('ISO'));
      document.getElementById('btnViewHome')?.addEventListener('click', () => setCameraView('ISO'));
      document.getElementById('btnZoomFit')?.addEventListener('click', fitCameraToModel);
      document.getElementById('btnZoomIn')?.addEventListener('click', () => zoomCamera(1.25));
      document.getElementById('btnZoomOut')?.addEventListener('click', () => zoomCamera(0.8));
      document.querySelectorAll('.vc-nav-arrow').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const adj = VC_ADJACENT_MAP[state.currentView];
          if (adj && adj[btn.dataset.vcDir]) setCameraView(adj[btn.dataset.vcDir]);
        });
      });

      // Inspector y Popover de Doble Clic
      document.getElementById('btnCloseInspector')?.addEventListener('click', () => {
        state.inspectorOpen = false;
        document.getElementById('selectionInspector')?.classList.add('hidden');
      });
      document.getElementById('btnResetInitialPosition')?.addEventListener('click', resetSelectedPartOrientation);
      document.querySelectorAll('.quick-rot-btn').forEach(btn => {
        btn.addEventListener('click', () => setToolMode('rotate', btn.dataset.rotAxis));
      });
      document.getElementById('inspQuickColors')?.addEventListener('click', (e) => {
        const swatch = e.target.closest('[data-insp-color]');
        if (!swatch) return;
        getActiveSelectionMembers().forEach(m => {
          m.colorHex = swatch.dataset.inspColor;
          setPartMeshColor(m.mesh, m.colorHex);
        });
        updateInspectorUI();
        pushHistorySnapshot();
        scheduleAutoSave();
      });

      document.getElementById('btnCloseQuickPopover')?.addEventListener('click', () => {
        document.getElementById('quickPiecePopover').classList.add('hidden');
        quickJointRotationDragState = null;
        disposeQuickJointRotationGizmo();
        if (state.transformMode === 'rotate') attachGizmoToSelection();
      });
      document.getElementById('btnRotateConnectedConnector')?.addEventListener('click', () => setToolMode('rotate'));
      const axisOffsetSlider = document.getElementById('qpAxisOffsetSlider');
      axisOffsetSlider?.addEventListener('input', event => {
        const connector = state.selectedInstance;
        const offset = Number(event.currentTarget.value);
        if (!moveConnectedConnectorAlongAxis(connector, offset)) {
          const edit = quickJointAxisSliderState;
          if (edit && connector?.uid === edit.connectorUid) event.currentTarget.value = String(edit.currentOffset);
          return;
        }
        const displayValue = Number(offset.toFixed(1));
        const output = document.getElementById('qpAxisOffsetValue');
        if (output) output.textContent = `${displayValue > 0 ? '+' : ''}${displayValue} mm`;
      });
      axisOffsetSlider?.addEventListener('change', () => {
        const edit = quickJointAxisSliderState;
        if (!edit || Math.abs(edit.currentOffset - edit.committedOffset) < 0.001) return;
        edit.committedOffset = edit.currentOffset;
        pushHistorySnapshot();
        scheduleAutoSave();
      });

      const canvas = renderer.domElement;
      const finishSelectionRotationDrag = event => {
        const drag = selectionRotationDragState;
        if (!drag || (event && drag.pointerId !== event.pointerId)) return;
        selectionRotationDragState = null;
        if (!drag.didRotate) return;
        pushHistorySnapshot();
        scheduleAutoSave();
      };
      canvas.addEventListener('pointerdown', event => {
        if ((event.pointerType === 'mouse' && event.button !== 0) || !selectionRotationGizmo) return;
        const hit = getSelectionRotationPointerData(event, true);
        if (!hit) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        selectionRotationDragState = {
          pointerId: event.pointerId,
          ring: hit.ring,
          lastPointerAngle: hit.angle,
          accumulatedAngle: 0,
          appliedAngle: 0,
          didRotate: false
        };
        canvas.setPointerCapture(event.pointerId);
      }, true);
      canvas.addEventListener('pointermove', event => {
        const drag = selectionRotationDragState;
        if (!drag || drag.pointerId !== event.pointerId) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const hit = getSelectionRotationPointerData(event);
        if (!hit) return;
        let deltaAngle = hit.angle - drag.lastPointerAngle;
        if (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
        else if (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
        drag.lastPointerAngle = hit.angle;
        drag.accumulatedAngle += deltaAngle;

        const fineAdjustment = hit.radius >= drag.ring.radius * 0.86;
        const step = fineAdjustment ? Math.PI / 180 : Math.PI / 8;
        const targetAngle = Math.round(drag.accumulatedAngle / step) * step;
        const rotationDelta = targetAngle - drag.appliedAngle;
        if (Math.abs(rotationDelta) < 0.0001) return;
        rotateSelectionAroundCenter(drag.ring.axis, rotationDelta, false);
        drag.appliedAngle = targetAngle;
        drag.didRotate = true;
        updateSelectionRotationAngleLabel(drag.ring, drag.accumulatedAngle);
        updateSelectionRotationGizmoPose();
      }, true);
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
        canvas.addEventListener(type, event => {
          if (!selectionRotationDragState || selectionRotationDragState.pointerId !== event.pointerId) return;
          event.stopImmediatePropagation();
          finishSelectionRotationDrag(event);
        }, true);
      });

      const finishJointRotationDrag = event => {
        const drag = quickJointRotationDragState;
        if (!drag || (event && drag.pointerId !== event.pointerId)) return;
        quickJointRotationDragState = null;
        if (!drag.didRotate) return;
        pushHistorySnapshot();
        scheduleAutoSave();
      };
      canvas.addEventListener('pointerdown', event => {
        if ((event.pointerType === 'mouse' && event.button !== 0) || !quickJointRotationGizmo) return;
        const hit = getQuickJointRotationPointerData(event, true);
        if (!hit) return;
        const connector = state.sceneInstances.find(instance => instance.uid === quickJointRotationGizmo.connectorUid);
        const connection = getConnectorAxisConnection(connector);
        if (!connection || isInstanceLocked(connector) || isInstanceLocked(connection.axis)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        quickJointRotationDragState = {
          pointerId: event.pointerId,
          connector,
          lastPointerAngle: hit.angle,
          accumulatedAngle: 0,
          appliedAngle: 0,
          didRotate: false
        };
        canvas.setPointerCapture(event.pointerId);
      }, true);
      canvas.addEventListener('pointermove', event => {
        const drag = quickJointRotationDragState;
        if (!drag || drag.pointerId !== event.pointerId) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const hit = getQuickJointRotationPointerData(event);
        if (!hit) return;
        let deltaAngle = hit.angle - drag.lastPointerAngle;
        if (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
        else if (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
        drag.lastPointerAngle = hit.angle;
        drag.accumulatedAngle += deltaAngle;

        const fineAdjustment = hit.radius >= quickJointRotationGizmo.radius * 0.86;
        const step = fineAdjustment ? Math.PI / 180 : Math.PI / 8;
        const targetAngle = Math.round(drag.accumulatedAngle / step) * step;
        const rotationDelta = targetAngle - drag.appliedAngle;
        const mode = fineAdjustment ? 'Ajuste fino · 1°' : 'Ajuste grueso · 22.5°';
        if (Math.abs(rotationDelta) < 0.0001) {
          updateQuickJointRotationDisplay(quickJointRotationDisplayAngle, mode);
          return;
        }
        if (!rotateConnectorAroundConnectedAxis(drag.connector, rotationDelta, false)) return;
        drag.appliedAngle = targetAngle;
        drag.didRotate = true;
        updateQuickJointRotationDisplay(quickJointRotationDisplayAngle + rotationDelta, mode);
      }, true);
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => {
        canvas.addEventListener(type, event => {
          if (!quickJointRotationDragState || quickJointRotationDragState.pointerId !== event.pointerId) return;
          event.stopImmediatePropagation();
          finishJointRotationDrag(event);
        }, true);
      });

      document.querySelectorAll('[data-qp-rot]').forEach(btn => {
        btn.addEventListener('click', () => setToolMode('rotate', btn.dataset.qpRot));
      });
      document.getElementById('qpColorSwatches')?.addEventListener('click', (e) => {
        const swatch = e.target.closest('[data-qp-color]');
        if (!swatch) return;
        getActiveSelectionMembers().forEach(m => {
          m.colorHex = swatch.dataset.qpColor;
          setPartMeshColor(m.mesh, m.colorHex);
        });
        document.getElementById('qpColorDot').style.backgroundColor = swatch.dataset.qpColor;
        updateInspectorUI();
        pushHistorySnapshot();
        scheduleAutoSave();
      });
      document.getElementById('qpVariantSelect')?.addEventListener('change', async (e) => {
        const inst = state.selectedInstance;
        if (!inst) return;
        const newPart = state.partsCatalog.find(p => p.id === e.target.value);
        if (!newPart) return;
        const oldIndex = state.sceneInstances.indexOf(inst);
        if (oldIndex < 0) return;
        const variantOptions = {
          uid: inst.uid,
          position: inst.mesh.position.toArray(),
          quaternion: inst.mesh.quaternion.toArray(),
          initialPosition: inst.initialPosition.slice(),
          initialQuaternion: inst.initialQuaternion.slice(),
          colorHex: inst.colorHex,
          layerId: inst.layerId,
          groupId: inst.groupId,
          mirrored: inst.mirrored,
          silent: true
        };
        if (newPart.isFlexible && inst.isFlexible) {
          variantOptions.flexBends = inst.flexBends.map(bend => bend.slice());
          variantOptions.flexCurveBends = inst.flexCurveBends.slice();
          variantOptions.flexIgnoreAutoSag = inst.flexIgnoreAutoSag;
          variantOptions.flexAnchors = JSON.parse(JSON.stringify(inst.flexAnchors));
        }
        if (newPart.isHinge && inst.isHinge) {
          variantOptions.hingeAngle = inst.hingeAngle;
          variantOptions.hingeAttachments = JSON.parse(JSON.stringify(inst.hingeAttachments || []));
        }

        const replacement = await addPartInstanceToScene(newPart.id, variantOptions);
        if (!replacement) return;
        scene.remove(inst.mesh);
        disposeInstanceRenderResources(inst);
        state.sceneInstances = state.sceneInstances.filter(item => item !== inst && item !== replacement);
        state.sceneInstances.splice(Math.min(oldIndex, state.sceneInstances.length), 0, replacement);
        if (replacement.isHinge) updateHingeAttachments(replacement);
        state.anchoredFlexibleRodsDirty = true;
        selectInstance(replacement, false);
        updateSceneCountBadge();
        renderLayersMenu();
        updateInspectorUI();
        document.getElementById('qpPartName').textContent = newPart.name;
        pushHistorySnapshot();
        scheduleAutoSave();
      });

      // Menú Contextual
      document.getElementById('canvasContextMenu')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-ctx]');
        if (!btn) return;
        const action = btn.dataset.ctx;
        hideCanvasOverlays();
        if (action === 'copy') copySelectionToClipboard();
        else if (action === 'cut') cutSelectionToClipboard();
        else if (action === 'paste') await pasteFromClipboard();
        else if (action === 'duplicate') await duplicateSelectedInstance();
        else if (action === 'mirror-x') await mirrorSelectedSubassembly('x');
        else if (action === 'mirror-z') await mirrorSelectedSubassembly('z');
        else if (action === 'hide') hideSelectedPieces();
        else if (action === 'rot45' || action === 'rot90') setToolMode('rotate');
        else if (action === 'group') groupSelectedOrConnectedPieces();
        else if (action === 'ungroup') ungroupSelectedPieces();
        else if (action === 'isolate') toggleIsolateSubassembly();
        else if (action === 'spec') showSelectedPartSpecModal();
        else if (action === 'delete') deleteSelectedInstance();
      });

      // Editor de Puertos Banner
      document.querySelectorAll('.port-type-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.port-type-btn').forEach(b => { b.classList.remove('active', 'bg-[#567DF6]', 'text-white'); b.classList.add('bg-cad-surface', 'text-cad-muted'); });
          btn.classList.add('active', 'bg-[#567DF6]', 'text-white');
          btn.classList.remove('bg-cad-surface', 'text-cad-muted');
          state.portEditor.selectedType = btn.dataset.portType;
        });
      });
      document.getElementById('btnClearPorts')?.addEventListener('click', () => {
        const part = state.partsCatalog.find(p => p.id === state.portEditor.partId);
        const targetInst = state.sceneInstances.find(i => i.partId === state.portEditor.partId);
        if (part) {
          part.ports = [];
          renderPortEditorMarkers(targetInst);
          if (!part.isPreloaded) db.savePart(part);
        }
      });
      document.getElementById('btnExitPortEditor')?.addEventListener('click', exitPortEditor);

      // Modal Subir modelo 3D
      const paletteGrid = document.getElementById('knexColorPaletteGrid');
      if (paletteGrid) {
        paletteGrid.innerHTML = KNEX_COLORS.map(c =>
          `<button type="button" data-upload-color="${c.hex}" data-upload-cname="${c.name}" class="w-6 h-6 rounded-full border border-white/30 hover:scale-110 transition cursor-pointer" style="background:${c.hex}" title="${c.name}"></button>`
        ).join('');
      }
      document.getElementById('btnOpenUploadModal')?.addEventListener('click', () => document.getElementById('uploadModal').classList.remove('hidden'));
      document.getElementById('btnCloseUploadModal')?.addEventListener('click', () => document.getElementById('uploadModal').classList.add('hidden'));
      document.getElementById('btnCancelUpload')?.addEventListener('click', () => document.getElementById('uploadModal').classList.add('hidden'));
      document.getElementById('stlDropZone')?.addEventListener('click', () => document.getElementById('stlFileInput').click());
      document.getElementById('stlFileInput')?.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        state.pendingUpload.fileName = file.name;
        state.pendingUpload.buffer = await file.arrayBuffer();
        document.getElementById('stlFileNameLabel').textContent = `Archivo listo: ${file.name}`;
        const nameInput = document.getElementById('partNameInput');
        if (!nameInput.value) nameInput.value = file.name.replace(/\.stl$/i, '').replace(/[_-]+/g, ' ');
        document.getElementById('btnSaveStlPart').disabled = false;
      });
      paletteGrid?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-upload-color]');
        if (!btn) return;
        state.pendingUpload.selectedColor = btn.dataset.uploadColor;
        document.getElementById('selectedColorName').textContent = `${btn.dataset.uploadCname} (${btn.dataset.uploadColor})`;
      });
      document.getElementById('customColorPicker')?.addEventListener('input', (e) => {
        state.pendingUpload.selectedColor = e.target.value;
        document.getElementById('selectedColorName').textContent = `Personalizado (${e.target.value})`;
      });
      document.getElementById('btnSaveStlPart')?.addEventListener('click', async () => {
        if (!state.pendingUpload.buffer) return;
        const newPart = {
          id: 'custom_' + Date.now(),
          name: document.getElementById('partNameInput').value.trim() || 'Pieza modelo 3D',
          category: document.getElementById('partCategoryInput').value,
          colorHex: state.pendingUpload.selectedColor,
          scale: parseFloat(document.getElementById('partScaleInput').value) || 1,
          stlBuffer: state.pendingUpload.buffer,
          autoDetectedPorts: true,
          ports: []
        };
        await getPartGeometry(newPart);
        if (db.db) await db.savePart(newPart);
        state.partsCatalog.push(newPart);
        renderCatalogUI();
        document.getElementById('uploadModal').classList.add('hidden');
        showToast(`Pieza "${newPart.name}" guardada en catálogo`, 'success');
      });

      document.getElementById('btnExitIsolateMode').addEventListener('click', toggleIsolateSubassembly);
      document.getElementById('btnClosePartSpecModal').addEventListener('click', () => document.getElementById('partSpecModal').classList.add('hidden'));
      document.getElementById('btnOkPartSpecModal')?.addEventListener('click', () => document.getElementById('partSpecModal').classList.add('hidden'));
    }

    // =========================================================================
    // 16. ATAJOS DE TECLADO, MANUAL DE PASOS, CÁMARA Y ARRANQUE
    // =========================================================================
    const {
      autoDetectPortsFromGeometry,
      createFlexibleRodBaseGeometry, normalizeFlexibleBends, normalizeFlexibleCurveBends,
      getFlexibleEndpoints, getFlexibleAutoSag, getFlexibleEndpointDirections,
      createFlexibleCurveInfo, sampleFlexibleCurve, getFlexibleLocalFrame,
      deformFlexibleInstance, refreshFlexibleInstanceEdges, refreshAllFlexibleInstanceEdges, updateAnchoredFlexibleRods,
      ensureFlexibleHandles, updateFlexibleHandles, closeFlexibleEditor, toggleFlexibleEditor,
      resetFlexibleRodShape, applyFlexibleBendTarget, finishFlexibleEndpointDrag,
      setHingeAngle, getHingeAnchorObject, updateHingeAttachments, registerHingeAttachment,
      captureHingeConnections, updateHingeAttachmentsForMoved, releaseHingeAttachmentsForMoved,
      getInstanceWorldPorts, arePortsConnected, areInstancesConnected, getConnectedAssemblyMembers,
      analyzeModelConnections, getPendingFlexConnection, getPendingHingeConnection, commitFlexibleConnection,
      evaluateAndApplyKnexSnap
    } = createKnexSnapSystem({
      THREE, state, dragState, flexEditor, scene, orbitControls, renderer, getActiveSelectionMembers,
      snapIndicatorRing, snapConnectorLine, getActiveCamera: () => activeCamera, setStatus,
      updateSceneNotesPositions, transformControls, pushHistorySnapshot, scheduleAutoSave, showToast, updateInspectorUI
    });
    const {
      getOfficialKnexColorLabel, autoGenerateManualSteps, renderStepSnapshot, getCountableComponents,
      renderManualBuilder, openManualBuilderModal, closeManualBuilderModal, exportManualToPdf,
      initManualBuilderEvents, stepAssemblyManual, exitAssemblyManualSteps
    } = createManualBuilderController({
      THREE, state, KNEX_COLORS, getAuxiliaryRenderer, scene, getGridHelpers: () => ({ gridHelper, subGridHelper }),
      shadowPlane, transformControls, getMeshMaterials, setMeshEmissive, renderer, getActiveCamera: () => activeCamera,
      getActiveSelectionMembers, scheduleAutoSave, showToast, syncInstancesWithLayers, selectInstance
    });

    function zoomCamera(...args) { return tools3DController.zoomCamera(...args); }
    function fitCameraToModel(...args) { return tools3DController.fitCameraToModel(...args); }
    function hideSelectedPieces(...args) { return tools3DController.hideSelectedPieces(...args); }
    function showAllHiddenPieces(...args) { return tools3DController.showAllHiddenPieces(...args); }

    window.addEventListener('keydown', async (e) => {
      state.altModifierPressed = e.altKey;
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (joinMode.active && e.key !== 'Escape' && e.key.toLowerCase() !== 'u') return;

      if (e.code === 'Space' && !isTyping) {
        if (!state.spaceKeyPressed) {
          state.spaceKeyPressed = true;
          updateOrbitMouseMapping();
          renderer.domElement.style.cursor = 'grab';
        }
        e.preventDefault();
        return;
      }

      if (isTyping) return;

      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (!ctrl && key === 'u' && !e.repeat) { e.preventDefault(); toggleJoinMode(); return; }

      if (ctrl && key === 'z') { e.preventDefault(); await undoAction(); return; }
      if (ctrl && key === 'y') { e.preventDefault(); await redoAction(); return; }
      if (ctrl && key === 'c') { e.preventDefault(); copySelectionToClipboard(); return; }
      if (ctrl && key === 'x') { e.preventDefault(); cutSelectionToClipboard(); return; }
      if (ctrl && key === 'v') { e.preventDefault(); await pasteFromClipboard(); return; }
      if (ctrl && key === 'd') { e.preventDefault(); await duplicateSelectedInstance(); return; }
      if (ctrl && key === 'a') {
        e.preventDefault();
        const allVis = state.sceneInstances.filter(i => i.mesh && i.mesh.visible && !isInstanceLocked(i));
        if (allVis.length > 0) {
          state.multiSelectedInstances = allVis;
          selectInstance(allVis[allVis.length - 1], true);
          showToast(`${allVis.length} piezas seleccionadas`, 'info');
        }
        return;
      }
      if (ctrl && e.shiftKey && key === 'g') { e.preventDefault(); ungroupSelectedPieces(); return; }
      if (ctrl && key === 'g') { e.preventDefault(); groupSelectedOrConnectedPieces(); return; }

      if (e.altKey && key === 'h') { e.preventDefault(); showAllHiddenPieces(); return; }
      if (!ctrl && key === 'h') { e.preventDefault(); hideSelectedPieces(); return; }

      if (!ctrl && key === 'w') { setToolMode('translate'); return; }
      if (!ctrl && key === 'e') { setToolMode('rotate'); return; }
      if (!ctrl && key === 'v') { setToolMode('drag'); return; }
      if (!ctrl && key === 'o') { setToolMode('orbit'); return; }
      if (!ctrl && key === 'r') {
        setToolMode('rotate');
        return;
      }
      if (!ctrl && key === 'g') { alignSelectedFlushToPlane(); return; }
      if (!ctrl && key === 'f') { fitCameraToModel(); return; }
      if (!ctrl && (e.key === '+' || e.code === 'NumpadAdd' || e.key === '=')) { e.preventDefault(); zoomCamera(1.25); return; }
      if (!ctrl && (e.key === '-' || e.code === 'NumpadSubtract')) { e.preventDefault(); zoomCamera(0.8); return; }
      if (!ctrl && key === 'd') { await duplicateSelectedInstance(); return; }

      if (!ctrl && key === '1') { setCameraView('FRONT'); return; }
      if (!ctrl && key === '2') { setCameraView('TOP'); return; }
      if (!ctrl && key === '3') { setCameraView('RIGHT'); return; }
      if (!ctrl && key === '0') { setCameraView('ISO'); return; }

      if (e.key === 'ArrowLeft') { e.preventDefault(); stepAssemblyManual(-1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); stepAssemblyManual(1); return; }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelectedInstance();
        return;
      }

      if (e.key === 'Escape') {
        hideCanvasOverlays();
        if (fastenerInsertState.active) cancelFastenerInsertion(true);
        else if (state.portEditor.active) exitPortEditor();
        else if (joinMode.active) stopJoinMode();
        else if (state.manualStepIndex !== null) exitAssemblyManualSteps();
        else if (state.isIsolatedMode) toggleIsolateSubassembly();
        else if (faceAlignState.active) cancelFaceAlignment(true);
        else if (!document.getElementById('mainStudioHeader').classList.contains('hidden') === false) togglePresentation(true);
        else selectInstance(null);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.key === 'Alt') state.altModifierPressed = false;
      if (e.code === 'Space') {
        state.spaceKeyPressed = false;
        updateOrbitMouseMapping();
        renderer.domElement.style.cursor = state.transformMode === 'orbit' ? 'grab' : 'default';
      }
    });
    window.addEventListener('blur', () => {
      state.altModifierPressed = false;
      state.spaceKeyPressed = false;
    });

    function onWindowResize(preserveCamera = false) {
      const w = viewport.clientWidth || window.innerWidth;
      const h = viewport.clientHeight || window.innerHeight;
      const asp = w / Math.max(h, 1);

      orthoCamera.left = (frustumSize * asp) / -2;
      orthoCamera.right = (frustumSize * asp) / 2;
      orthoCamera.top = frustumSize / 2;
      orthoCamera.bottom = frustumSize / -2;
      orthoCamera.updateProjectionMatrix();

      perspCamera.aspect = asp;
      perspCamera.updateProjectionMatrix();

      renderer.setSize(w, h);
      if (!preserveCamera && state.currentView === 'ISO' && activeCamera.isOrthographicCamera) {
        setCameraView('ISO');
      }
    }
    window.addEventListener('resize', () => onWindowResize());

    function animate() {
      requestAnimationFrame(animate);
      const expectedBackground = state.theme === 'dark' ? 0x232833 : 0xf8fafc;
      if (scene.background?.isColor && scene.background.getHex() !== expectedBackground) {
        scene.background.setHex(expectedBackground);
      }
      if (state.cameraFocusAnim) {
        activeCamera.position.lerp(state.cameraFocusAnim.targetPos, 0.16);
        orbitControls.target.lerp(state.cameraFocusAnim.targetLook, 0.16);
        if (activeCamera.position.distanceTo(state.cameraFocusAnim.targetPos) < 0.4) {
          activeCamera.position.copy(state.cameraFocusAnim.targetPos);
          orbitControls.target.copy(state.cameraFocusAnim.targetLook);
          state.cameraFocusAnim = null;
        }
      }
      orbitControls.update();
      syncViewCubeOrientation();
      updateSceneNotesPositions();
      updateAnchoredFlexibleRods();
      if (state.mates?.length) solveMateSet(THREE, state.mates, state.sceneInstances);
      if (quickJointRotationGizmo) updateQuickJointRotationGizmoPose();
      if (selectionRotationGizmo) updateSelectionRotationGizmoPose();
      renderer.render(scene, activeCamera);
    }

    const appContext = {
      state, THREE, db, PRELOADED_PARTS, KID_KNEX_PARTS, KNEX_COLORS,
      get activeCamera() { return activeCamera; },
      viewport, frustumSize, scene, renderer, orbitControls, gridHelper, subGridHelper, shadowPlane, transformControls,
      getGridHelper: () => gridHelper,
      getAuxiliaryRenderer, getPartGeometry, createHingeMesh, createPartMesh, getMeshMaterials,
      escapeModelCheckText, rebuildSceneGrid, renderLayersMenu, updateSceneNotesPositions,
      updateSceneCountBadge, updateInspectorUI, closeFlexibleEditor, disposeInstanceRenderResources,
      addPartInstanceToScene, updateHingeAttachments, syncInstancesWithLayers, selectInstance,
      getInstanceWorldPorts, setCameraView, getActiveSelectionMembers, setStatus, refreshCatalogPreviews,
      pushHistorySnapshot, scheduleAutoSave, showToast, serializeSceneData, loadSceneData,
      onWindowResize, fitCameraToModel, translateText, applyTheme, setupUIEvents, initMobileAndPwaSupport,
      renderCatalogUI, renderSavedModelsLobby, restoreActiveModel,
      handleIncomingSharedLink: () => qrShareController?.handleIncomingSharedLink(),
      animate, shareOrDownloadFile, getActiveCamera: () => activeCamera
    };
    catalogController = createCatalogController(() => appContext);
    persistenceController = createPersistenceController(() => appContext);
    tools3DController = createTools3DController(() => appContext);
    interfaceController = createInterfaceController(() => appContext);
    modelManagementController = createModelManagementController(() => appContext);
    Object.assign(appContext, modelManagementController);
    cloudSyncController = createCloudSyncController(() => appContext);
    Object.assign(appContext, cloudSyncController);
    appContext.cloudSyncController = cloudSyncController;
    qrShareController = createQrShareController(() => appContext);
    Object.assign(appContext, qrShareController);
    exportController = createExportController(() => appContext);
    const initApp = createAppInitializer(() => appContext);
    initApp();
