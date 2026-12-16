export function createTools3DController(getContext) {
  const { state, THREE, getActiveCamera, orbitControls, viewport, frustumSize, getGridHelper, getActiveSelectionMembers, setCameraView, syncInstancesWithLayers, pushHistorySnapshot, scheduleAutoSave, showToast, selectInstance } = getContext();
  let activeCamera = getActiveCamera();
  const gridHelper = getGridHelper();
function zoomCamera(factor) {
      if (!Number.isFinite(factor) || factor <= 0) return;
      state.cameraFocusAnim = null;
      if (activeCamera.isOrthographicCamera) {
        activeCamera.zoom = THREE.MathUtils.clamp(activeCamera.zoom * factor, orbitControls.minZoom, orbitControls.maxZoom);
        activeCamera.updateProjectionMatrix();
      } else {
        const offset = activeCamera.position.clone().sub(orbitControls.target);
        const distance = THREE.MathUtils.clamp(offset.length() / factor, orbitControls.minDistance, orbitControls.maxDistance);
        activeCamera.position.copy(orbitControls.target).add(offset.normalize().multiplyScalar(distance));
      }
      orbitControls.update();
    }

    function fitCameraToModel() {
      const members = getActiveSelectionMembers();
      const targets = members.length > 0
        ? members
        : state.sceneInstances.filter(i => i.mesh && i.mesh.visible);

      if (targets.length === 0) {
        orbitControls.target.set(0, 0, 0);
        setCameraView(state.currentView === 'FREE' ? 'ISO' : state.currentView);
        return;
      }

      const box = new THREE.Box3();
      if (activeCamera.isOrthographicCamera && state.currentView === 'ISO' && gridHelper?.visible && members.length === 0) {
        box.set(new THREE.Vector3(-300, 0, -300), new THREE.Vector3(300, 0, 300));
      }
      targets.forEach(inst => {
        inst.mesh.updateMatrixWorld(true);
        box.expandByObject(inst.mesh);
      });
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);

      const dir = activeCamera.position.clone().sub(orbitControls.target).normalize();
      if (dir.lengthSq() < 0.001) dir.set(0.7, 0.6, 0.7).normalize();

      if (activeCamera.isOrthographicCamera) {
        const viewRight = new THREE.Vector3(1, 0, 0).applyQuaternion(activeCamera.quaternion);
        const viewUp = new THREE.Vector3(0, 1, 0).applyQuaternion(activeCamera.quaternion);
        const boxCorners = [];
        for (const x of [box.min.x, box.max.x]) {
          for (const y of [box.min.y, box.max.y]) {
            for (const z of [box.min.z, box.max.z]) boxCorners.push(new THREE.Vector3(x, y, z));
          }
        }
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxTowardCamera = 0;
        boxCorners.forEach(corner => {
          const offset = corner.sub(center);
          const x = offset.dot(viewRight);
          const y = offset.dot(viewUp);
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minY = Math.min(minY, y); maxY = Math.max(maxY, y);
          maxTowardCamera = Math.max(maxTowardCamera, offset.dot(dir));
        });
        const aspect = viewport.clientWidth / Math.max(viewport.clientHeight, 1);
        const margin = 0.96;
        activeCamera.zoom = THREE.MathUtils.clamp(Math.min(
          (frustumSize * aspect * margin) / Math.max(maxX - minX, 1),
          (frustumSize * margin) / Math.max(maxY - minY, 1)
        ), orbitControls.minZoom, orbitControls.maxZoom);
        activeCamera.updateProjectionMatrix();
        const distance = Math.max(state.currentView === 'ISO' ? 500 : 240, maxTowardCamera + 100);
        state.cameraFocusAnim = null;
        orbitControls.target.copy(center);
        activeCamera.position.copy(center).add(dir.multiplyScalar(distance));
        activeCamera.lookAt(center);
        orbitControls.update();
        return;
      }

      const dist = Math.max(size.x, size.y, size.z, 60) * 2.2;

      // En vista ORTO, alejar el zoom si está demasiado cerca para ver las piezas
      if (activeCamera.isOrthographicCamera) {
        const fitZoom = frustumSize / (Math.max(size.x, size.y, size.z, 60) * 1.4);
        activeCamera.zoom = Math.min(activeCamera.zoom, fitZoom);
        activeCamera.updateProjectionMatrix();
      }

      state.cameraFocusAnim = {
        targetPos: center.clone().add(dir.multiplyScalar(dist)),
        targetLook: center.clone()
      };
    }

    function hideSelectedPieces() {
      const members = getActiveSelectionMembers();
      if (members.length === 0) return;
      members.forEach(m => state.hiddenInstanceUids.add(m.uid));
      selectInstance(null);
      syncInstancesWithLayers();
      pushHistorySnapshot();
      scheduleAutoSave();
      showToast(`Ocultadas ${members.length} ${members.length === 1 ? 'pieza' : 'piezas'} (Alt+H para mostrar)`, 'info');
    }

    function showAllHiddenPieces() {
      if (state.hiddenInstanceUids.size === 0) return;
      state.hiddenInstanceUids.clear();
      syncInstancesWithLayers();
      pushHistorySnapshot();
      scheduleAutoSave();
      showToast('Todas las piezas ocultas son visibles nuevamente', 'success');
    }
  return { zoomCamera: (...args) => { activeCamera = getActiveCamera(); return zoomCamera(...args); }, fitCameraToModel: (...args) => { activeCamera = getActiveCamera(); return fitCameraToModel(...args); }, hideSelectedPieces, showAllHiddenPieces };
}
