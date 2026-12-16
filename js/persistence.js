export function createPersistenceController(getContext) {
  const { state, THREE, scene, closeFlexibleEditor, disposeInstanceRenderResources, selectInstance, getPartGeometry, addPartInstanceToScene, updateHingeAttachments, syncInstancesWithLayers, renderLayersMenu, updateSceneNotesPositions, updateSceneCountBadge, scheduleAutoSave, showToast } = getContext();

function serializeSceneData() {
      return {
        name: state.activeModelName,
        updatedAt: Date.now(),
        layers: JSON.parse(JSON.stringify(state.layers)),
        notes: JSON.parse(JSON.stringify(state.sceneNotes)),
        manualSteps: JSON.parse(JSON.stringify(state.manualSteps)),
        hiddenInstanceUids: Array.from(state.hiddenInstanceUids),
        mates: JSON.parse(JSON.stringify(state.mates || [])),
        customParts: Array.from(new Set(state.sceneInstances.map(inst => inst.partId)))
          .map(id => state.partsCatalog.find(part => part.id === id))
          .filter(part => part?.projectOnly && part.geometryData)
          .map(part => JSON.parse(JSON.stringify(part))),
        instances: state.sceneInstances.map(inst => ({
          uid: inst.uid,
          partId: inst.partId,
          orientationVersion: inst.orientationVersion,
          colorHex: inst.colorHex,
          layerId: inst.layerId,
          groupId: inst.groupId,
          mirrored: Boolean(inst.mirrored),
          position: inst.mesh.position.toArray(),
          initialPosition: inst.initialPosition.slice(),
          initialQuaternion: inst.initialQuaternion.slice(),
          quaternion: inst.mesh.quaternion.toArray(),
          ...(inst.isFlexible ? {
            flexBends: inst.flexBends.map(bend => bend.slice()),
            flexCurveBends: inst.flexCurveBends.slice(),
            flexIgnoreAutoSag: inst.flexIgnoreAutoSag,
            flexAnchors: JSON.parse(JSON.stringify(inst.flexAnchors))
          } : {}),
          ...(inst.isHinge ? {
            hingeAngle: inst.hingeAngle,
            hingeAttachments: JSON.parse(JSON.stringify(inst.hingeAttachments || []))
          } : {})
        }))
      };
    }

    async function loadSceneData(data, silent = false) {
      if (!data || typeof data !== 'object') throw new TypeError('Los datos del modelo no son válidos.');
      closeFlexibleEditor();
      state.isRestoringHistory = true;
      try {
        const restoredHiddenUids = new Set(Array.isArray(data.hiddenInstanceUids)
          ? data.hiddenInstanceUids.filter(uid => typeof uid === 'string')
          : []);
        state.sceneInstances.forEach(i => {
          scene.remove(i.mesh);
          disposeInstanceRenderResources(i);
        });
        state.sceneInstances = [];
        state.mates = Array.isArray(data.mates) ? JSON.parse(JSON.stringify(data.mates)) : [];
        state.partsCatalog = state.partsCatalog.filter(part => !part.projectOnly);
        state.geometryCache.clear();
        for (const customPart of (Array.isArray(data.customParts) ? data.customParts : [])) {
          if (customPart?.id && customPart.geometryData?.positions?.length) {
            const existingIndex = state.partsCatalog.findIndex(part => part.id === customPart.id);
            const restoredPart = { ...JSON.parse(JSON.stringify(customPart)), projectOnly: true };
            if (existingIndex >= 0) state.partsCatalog[existingIndex] = restoredPart;
            else state.partsCatalog.push(restoredPart);
          }
        }
        state.hiddenInstanceUids.clear();
        state.manualStepIndex = null;
        document.getElementById('manualStepHud')?.classList.add('hidden');
        selectInstance(null);
        state.layers = Array.isArray(data.layers) && data.layers.length > 0
          ? JSON.parse(JSON.stringify(data.layers))
          : [{ id: 'layer_default', name: 'Capa Base', visible: true, locked: false }];
        state.sceneNotes = Array.isArray(data.notes) ? JSON.parse(JSON.stringify(data.notes)) : [];
        state.manualSteps = Array.isArray(data.manualSteps) ? JSON.parse(JSON.stringify(data.manualSteps)) : [];
        for (const item of (Array.isArray(data.instances) ? data.instances : [])) {
          const part = state.partsCatalog.find(candidate => candidate.id === item.partId);
          const migrateLargeGear = item.partId === 'preloaded_yellow_large_gear' && Number(item.orientationVersion || 0) < 1;
          let position = Array.isArray(item.position) ? item.position.slice() : item.position;
          let initialPosition = Array.isArray(item.initialPosition) ? item.initialPosition.slice() : item.initialPosition;
          let quaternion = item.quaternion;
          let initialQuaternion = Array.isArray(item.initialQuaternion) ? item.initialQuaternion : [0, 0, 0, 1];
          if (migrateLargeGear && part) {
            const geometry = await getPartGeometry(part);
            geometry.computeBoundingBox();
            const flatBaseY = -geometry.boundingBox.min.y;
            const previousBaseY = initialPosition?.[1] ?? position?.[1] ?? flatBaseY;
            if (position) position[1] = flatBaseY + (position[1] - previousBaseY);
            if (initialPosition) initialPosition[1] = flatBaseY;
            quaternion = part.defaultQuaternion || [0, 0, 0, 1];
            initialQuaternion = quaternion.slice();
          }
          await addPartInstanceToScene(item.partId, {
            uid: item.uid, colorHex: item.colorHex, layerId: item.layerId, groupId: item.groupId, mirrored: item.mirrored,
            orientationVersion: part?.orientationVersion || item.orientationVersion || 0,
            position, initialPosition,
            initialQuaternion,
            quaternion,
            flexBend: item.flexBend, flexBends: item.flexBends,
            flexCurveBends: item.flexCurveBends, flexIgnoreAutoSag: item.flexIgnoreAutoSag,
            flexAnchors: item.flexAnchors, hingeAngle: item.hingeAngle,
            hingeAttachments: item.hingeAttachments, silent: true
          });
        }
        state.sceneInstances.forEach(inst => {
          if (restoredHiddenUids.has(inst.uid)) state.hiddenInstanceUids.add(inst.uid);
        });
        state.sceneInstances.filter(inst => inst.isHinge).forEach(updateHingeAttachments);
        syncInstancesWithLayers();
        renderLayersMenu();
        updateSceneNotesPositions();
        updateSceneCountBadge();
        if (!silent) scheduleAutoSave();
      } finally {
        state.isRestoringHistory = false;
      }
    }

    function pushHistorySnapshot() {
      if (state.isRestoringHistory) return;
      const snap = JSON.stringify(serializeSceneData());
      if (state.historyIndex >= 0 && state.historyStack[state.historyIndex] === snap) return;
      state.historyStack = state.historyStack.slice(0, state.historyIndex + 1);
      state.historyStack.push(snap);
      if (state.historyStack.length > 40) state.historyStack.shift();
      state.historyIndex = state.historyStack.length - 1;
      updateUndoRedoButtons();
    }

    function updateUndoRedoButtons() {
      const btnUndo = document.getElementById('btnUndo');
      const btnRedo = document.getElementById('btnRedo');
      if (btnUndo) btnUndo.disabled = state.historyIndex <= 0;
      if (btnRedo) btnRedo.disabled = state.historyIndex >= state.historyStack.length - 1;
    }

    async function undoAction() {
      if (state.historyIndex <= 0) return;
      state.historyIndex--;
      updateUndoRedoButtons();
      await loadSceneData(JSON.parse(state.historyStack[state.historyIndex]));
      showToast('Deshacer', 'info');
    }

    async function redoAction() {
      if (state.historyIndex >= state.historyStack.length - 1) return;
      state.historyIndex++;
      updateUndoRedoButtons();
      await loadSceneData(JSON.parse(state.historyStack[state.historyIndex]));
      showToast('Rehacer', 'info');
    }

  return { serializeSceneData, loadSceneData, pushHistorySnapshot, updateUndoRedoButtons, undoAction, redoAction };
}
