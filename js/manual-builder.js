export function createManualBuilderController({
  THREE, state, KNEX_COLORS, getAuxiliaryRenderer, scene, getGridHelpers,
  shadowPlane, transformControls, getMeshMaterials, setMeshEmissive, renderer,
  getActiveCamera, getActiveSelectionMembers, scheduleAutoSave, showToast, syncInstancesWithLayers, selectInstance
}) {
    function getOfficialKnexColorLabel(hex) {
      const found = KNEX_COLORS.find(c => c.hex.toLowerCase() === (hex || '').toLowerCase());
      return found ? found.name : hex;
    }

    function autoGenerateManualSteps() {
      const instances = state.sceneInstances.filter(i => i.mesh);
      if (instances.length === 0) {
        state.manualSteps = [];
        return;
      }

      // Ordenar por altura: primero las piezas de abajo y al final las de arriba.
      const enriched = instances.map((inst, orderIdx) => {
        inst.mesh.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(inst.mesh);
        return {
          inst,
          orderIdx,
          minY: box.min.y
        };
      }).sort((a, b) => a.minY - b.minY || a.orderIdx - b.orderIdx);

      // Cada lámina agrega como máximo tres piezas nuevas, siguiendo la altura.
      const maxPiecesPerStep = 3;
      const chunks = [];
      for (let start = 0; start < enriched.length; start += maxPiecesPerStep) {
        chunks.push(enriched.slice(start, start + maxPiecesPerStep));
      }
      const lowestY = enriched[0].minY;
      const highestY = enriched[enriched.length - 1].minY;
      const verticalRange = highestY - lowestY;
      const generatedSteps = chunks.map((chunk, index) => {
        const averageY = chunk.reduce((total, item) => total + item.minY, 0) / chunk.length;
        const progress = verticalRange > 0 ? (averageY - lowestY) / verticalRange : 0;
        const zone = progress < 0.2 ? 'Base' : progress < 0.8 ? 'Estructura intermedia' : 'Parte superior';
        return {
          title: `${zone} (${index + 1}/${chunks.length})`,
          uids: chunk.map(item => item.inst.uid)
        };
      });
      const generatedAt = Date.now();
      state.manualSteps = generatedSteps.map((step, index) => ({
        id: `mstep_${generatedAt}_${index}`,
        title: step.title,
        uids: step.uids
      }));
    }

    function renderStepSnapshot(stepUids, accumulatedUids) {
      const w = 900;
      const h = 525;
      const snapRenderer = getAuxiliaryRenderer(w, h);

      const prevBg = scene.background;
      const { gridHelper, subGridHelper } = getGridHelpers();
      const camera = getActiveCamera();
      const prevGridVis = gridHelper ? gridHelper.visible : true;
      const prevSubGridVis = subGridHelper ? subGridHelper.visible : true;
      const prevShadowVis = shadowPlane.visible;
      const prevGizmoVis = transformControls.visible;
      const prevVisMap = new Map();
      const prevEmissiveMap = new Map();
      state.sceneInstances.forEach(inst => {
        prevVisMap.set(inst.uid, inst.mesh.visible);
        prevEmissiveMap.set(inst.uid, getMeshMaterials(inst.mesh).map(material => ({
          hex: material.emissive?.getHex() ?? 0x000000,
          intensity: material.emissiveIntensity ?? 0
        })));
      });
      let dataUrl;

      try {
      scene.background = new THREE.Color(0xf8fafc);
      if (gridHelper) gridHelper.visible = false;
      if (subGridHelper) subGridHelper.visible = false;
      shadowPlane.visible = false;
      transformControls.visible = false;

      const stepSet = new Set(stepUids);
      const accSet = new Set(accumulatedUids);
      const visibleInsts = [];

      state.sceneInstances.forEach(inst => {
        const isShown = accSet.has(inst.uid);
        inst.mesh.visible = isShown;
        if (isShown) {
          visibleInsts.push(inst);
          if (stepSet.has(inst.uid)) {
            setMeshEmissive(inst.mesh, 0x567DF6, 0.28);
          } else {
            setMeshEmissive(inst.mesh, 0x000000, 0);
          }
        }
      });

      const box = new THREE.Box3();
      visibleInsts.forEach(inst => {
        inst.mesh.updateMatrixWorld(true);
        box.expandByObject(inst.mesh);
      });
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      if (!box.isEmpty()) {
        box.getCenter(center);
        box.getSize(size);
      }

      const snapCam = new THREE.PerspectiveCamera(38, w / h, 0.1, 4000);
      const dist = Math.max(size.x, size.y, size.z, 55) * 1.95;
      snapCam.position.copy(center).add(new THREE.Vector3(dist * 0.72, dist * 0.62, dist * 0.72));
      snapCam.lookAt(center);
      snapCam.updateMatrixWorld(true);

      snapRenderer.render(scene, snapCam);
      dataUrl = snapRenderer.domElement.toDataURL('image/png');
      } finally {

      // Restaurar estado original de la escena
      scene.background = prevBg;
      if (gridHelper) gridHelper.visible = prevGridVis;
      if (subGridHelper) subGridHelper.visible = prevSubGridVis;
      shadowPlane.visible = prevShadowVis;
      transformControls.visible = prevGizmoVis;
      state.sceneInstances.forEach(inst => {
        inst.mesh.visible = prevVisMap.get(inst.uid);
        const em = prevEmissiveMap.get(inst.uid);
        if (em) {
          getMeshMaterials(inst.mesh).forEach((material, index) => {
            const previousMaterial = em[index];
            if (!previousMaterial || !material.emissive) return;
            material.emissive.setHex(previousMaterial.hex);
            material.emissiveIntensity = previousMaterial.intensity;
          });
        }
      });
      renderer.render(scene, camera);
      }

      return dataUrl;
    }

    // En los conteos, cada acople compuesto equivale a sus dos conectores.
    function getCountableComponents(inst) {
      const compoundParts = {
        preloaded_grey_couple: ['preloaded_grey_connector_couple', 'preloaded_grey_connector_couple'],
        preloaded_blue_couple: ['preloaded_blue_connector_couple', 'preloaded_blue_connector_couple'],
        preloaded_grey_blue_couple: ['preloaded_grey_connector_couple', 'preloaded_blue_connector_couple']
      };
      const componentIds = compoundParts[inst.partId];
      if (!componentIds) {
        const part = state.partsCatalog.find(item => item.id === inst.partId);
        return [{ partId: inst.partId, name: part?.name || 'Pieza', category: part?.category || 'Otros', colorHex: inst.colorHex, qty: 1 }];
      }
      return componentIds.map(partId => {
        const part = state.partsCatalog.find(item => item.id === partId);
        return { partId, name: part?.name || 'Conector', category: 'Conectores', colorHex: part?.colorHex || inst.colorHex, qty: 1 };
      });
    }

    function renderManualBuilder() {
      const orgList = document.getElementById('manualStepsOrganizerList');
      const sheetsContainer = document.getElementById('manualSheetsContainer');
      const docTitle = document.getElementById('manualDocTitle');
      if (!orgList || !sheetsContainer) return;

      if (docTitle) docTitle.textContent = state.activeModelName;

      // Limpiar UIDs huérfanos si se eliminaron piezas
      const validUids = new Set(state.sceneInstances.map(i => i.uid));
      state.manualSteps.forEach(st => {
        st.uids = st.uids.filter(u => validUids.has(u));
      });

      if (state.manualSteps.length === 0) {
        orgList.innerHTML = `<div class="text-xs text-cad-muted py-6 text-center">No hay pasos configurados. Haz clic en <strong>Auto-Generar Pasos</strong>.</div>`;
        sheetsContainer.innerHTML = `<div class="bg-white text-slate-700 rounded-2xl p-10 text-center text-sm shadow">Agrega piezas al plano 3D y genera los pasos del instructivo.</div>`;
        return;
      }

      const assignedUids = new Set(state.manualSteps.flatMap(step => step.uids));
      const unassignedUids = state.sceneInstances
        .filter(inst => !assignedUids.has(inst.uid))
        .map(inst => inst.uid);
      if (unassignedUids.length > 0) {
        const finalStep = state.manualSteps[state.manualSteps.length - 1];
        finalStep.uids = Array.from(new Set([...finalStep.uids, ...unassignedUids]));
        scheduleAutoSave();
      }

      // Render organizador lateral
      orgList.innerHTML = state.manualSteps.map((st, idx) => `
        <div class="p-2.5 rounded-xl bg-cad-panel border border-cad-border space-y-2">
          <div class="flex items-center justify-between gap-1.5">
            <span class="px-2 py-0.5 rounded bg-[#567DF6] text-white font-mono text-[10px] font-bold shrink-0">PASO ${idx + 1}</span>
            <div class="flex items-center gap-1">
              <button data-mstep-up="${st.id}" class="px-1.5 py-0.5 rounded bg-cad-surface hover:bg-cad-border text-[10px] cursor-pointer" title="Subir paso">▲</button>
              <button data-mstep-down="${st.id}" class="px-1.5 py-0.5 rounded bg-cad-surface hover:bg-cad-border text-[10px] cursor-pointer" title="Bajar paso">▼</button>
              <button data-mstep-del="${st.id}" class="px-1.5 py-0.5 rounded bg-[#ED6762]/15 hover:bg-[#ED6762] text-[#ED6762] hover:text-white text-[10px] cursor-pointer" title="Eliminar paso">✕</button>
            </div>
          </div>
          <input data-mstep-title="${st.id}" type="text" value="${st.title.replace(/"/g, '&quot;')}" class="w-full px-2.5 py-1 rounded-lg bg-cad-bg border border-cad-border text-xs font-semibold text-cad-text focus:outline-none focus:border-[#567DF6]" />
          <div class="flex items-center justify-between text-[11px] text-cad-muted">
            <span>${new Set(st.uids).size} ${new Set(st.uids).size === 1 ? 'pieza' : 'piezas'} en este paso</span>
            <button data-mstep-assign="${st.id}" class="text-[#567DF6] hover:underline font-semibold cursor-pointer">+ Asignar selección</button>
          </div>
        </div>
      `).join('');

      // Render de Láminas Oficiales Estilo Instructivo K'nex
      const accumulatedUids = [];
      sheetsContainer.innerHTML = state.manualSteps.map((st, idx) => {
        const stepUids = Array.from(new Set(st.uids));
        stepUids.forEach(uid => {
          if (!accumulatedUids.includes(uid)) accumulatedUids.push(uid);
        });

        // Agrupar piezas requeridas en este paso por tipo + color oficial K'nex
        const reqMap = new Map();
        stepUids.forEach(uid => {
          const inst = state.sceneInstances.find(i => i.uid === uid);
          if (!inst) return;
          getCountableComponents(inst).forEach(component => {
            const key = `${component.partId}_${component.colorHex}`;
            if (!reqMap.has(key)) {
              reqMap.set(key, {
                name: component.name,
                colorHex: component.colorHex,
                colorName: getOfficialKnexColorLabel(component.colorHex),
                qty: 0
              });
            }
            reqMap.get(key).qty += component.qty;
          });
        });

        const reqItems = Array.from(reqMap.values());
        const snapshotUrl = stepUids.length > 0 ? renderStepSnapshot(stepUids, accumulatedUids) : '';

        return `
          <article class="knex-manual-sheet bg-white text-slate-900 rounded-2xl border-2 border-slate-300 shadow-lg overflow-hidden">
            <!-- Encabezado tipo Manual K'nex -->
            <div class="bg-[#2F3644] text-white px-4 py-2 flex items-center justify-between">
              <div class="flex items-center gap-2.5">
                <div class="w-7 h-7 rounded-lg bg-[#FFE870] text-[#2F3644] font-mono font-extrabold text-sm flex items-center justify-center shadow">
                  ${idx + 1}
                </div>
                <div>
                  <div class="text-[10px] font-mono uppercase tracking-widest text-slate-300">TK K'nex Lab • Guía de Ensamblaje</div>
                  <h4 data-sheet-title="${st.id}" class="font-bold text-sm sm:text-base text-white">${st.title}</h4>
                </div>
              </div>
              <span class="px-2 py-0.5 rounded-lg bg-white/10 font-mono text-[11px] text-[#13D18D] font-bold">
                Paso ${idx + 1} de ${state.manualSteps.length}
              </span>
            </div>

            <!-- Recuadro Superior de Piezas Exactas Requeridas con Color Oficial K'nex y Cantidad -->
            <div class="bg-slate-100 border-b-2 border-slate-300 px-4 py-2">
              <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Piezas requeridas en este paso:
              </div>
              ${reqItems.length === 0
                ? `<div class="text-xs text-slate-400 italic">Sin piezas asignadas a este paso todavía.</div>`
                : `<div class="flex flex-wrap gap-2">
                    ${reqItems.map(item => `
                      <div class="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2.5 py-1 shadow-sm">
                        <span class="w-3.5 h-3.5 rounded-full border border-slate-400 shrink-0" style="background:${item.colorHex}"></span>
                        <span class="font-mono font-extrabold text-xs text-[#567DF6]">${item.qty}x</span>
                        <span class="font-semibold text-xs text-slate-800">${item.name}</span>
                      </div>
                    `).join('')}
                  </div>`
              }
            </div>

            <!-- Vista 3D del ensamblaje acumulado -->
            <div class="p-4 bg-[#f8fafc] flex flex-col items-center justify-center">
              ${snapshotUrl
                ? `<img src="${snapshotUrl}" alt="Paso ${idx + 1}" class="w-full max-h-[420px] object-contain rounded-xl border border-slate-200 bg-white" />`
                : `<div class="h-48 flex items-center justify-center text-xs text-slate-400">Asigna piezas para previsualizar el ensamblaje 3D</div>`
              }
              <div class="w-full flex items-center justify-between text-[11px] text-slate-500 mt-2.5 px-1 font-mono">
                <span>● Piezas resaltadas en azul: nuevas en este paso</span>
              </div>
            </div>
          </article>
        `;
      }).join('');
    }

    function openManualBuilderModal() {
      if (state.sceneInstances.length === 0) {
        showToast('Agrega al menos una pieza al plano antes de generar el manual', 'warning');
        return;
      }
      const validUids = new Set(state.sceneInstances.map(i => i.uid));
      const assignedCount = state.manualSteps.reduce((acc, st) => acc + st.uids.filter(u => validUids.has(u)).length, 0);
      if (state.manualSteps.length === 0 || assignedCount === 0) {
        autoGenerateManualSteps();
      }
      document.getElementById('manualBuilderModal').classList.remove('hidden');
      renderManualBuilder();
    }

    function stepAssemblyManual(delta) {
      const total = state.sceneInstances.length;
      if (total === 0) {
        showToast('Agrega piezas al plano para usar el manual de pasos', 'warning');
        return;
      }
      if (state.manualStepIndex === null) {
        state.manualStepIndex = delta > 0 ? 0 : total - 1;
      } else {
        state.manualStepIndex = Math.max(0, Math.min(total - 1, state.manualStepIndex + delta));
      }
      syncInstancesWithLayers();
      const hud = document.getElementById('manualStepHud');
      const label = document.getElementById('manualStepLabel');
      if (hud) hud.classList.remove('hidden');
      if (label) label.textContent = `${state.manualStepIndex + 1} / ${total}`;
      const stepInst = state.sceneInstances[state.manualStepIndex];
      if (stepInst && stepInst.mesh.visible) selectInstance(stepInst, false);
    }

    function exitAssemblyManualSteps() {
      state.manualStepIndex = null;
      document.getElementById('manualStepHud')?.classList.add('hidden');
      syncInstancesWithLayers();
    }
  function closeManualBuilderModal() {
    document.getElementById('manualBuilderModal')?.classList.add('hidden');
  }

  function exportManualToPdf() {
    window.print();
  }

  function initManualBuilderEvents() {
    document.getElementById('btnOpenManualBuilder')?.addEventListener('click', openManualBuilderModal);
    document.getElementById('btnCloseManualModal')?.addEventListener('click', closeManualBuilderModal);
    document.getElementById('btnAutoGenerateSteps')?.addEventListener('click', () => {
      autoGenerateManualSteps();
      renderManualBuilder();
      scheduleAutoSave();
      showToast('Pasos de armado generados automáticamente', 'success');
    });
    document.getElementById('btnAddManualStep')?.addEventListener('click', () => {
      const selectedUids = getActiveSelectionMembers().map(m => m.uid);
      if (selectedUids.length > 0) {
        const selSet = new Set(selectedUids);
        state.manualSteps.forEach(st => { st.uids = st.uids.filter(u => !selSet.has(u)); });
      }
      state.manualSteps.push({
        id: 'mstep_' + Date.now(),
        title: `Paso ${state.manualSteps.length + 1}: Ensamblaje de sección`,
        uids: selectedUids
      });
      renderManualBuilder();
      scheduleAutoSave();
    });
    document.getElementById('btnPrintManualPdf')?.addEventListener('click', exportManualToPdf);
    document.getElementById('manualStepsOrganizerList')?.addEventListener('input', (e) => {
      const titleInput = e.target.closest('[data-mstep-title]');
      if (titleInput) {
        const st = state.manualSteps.find(s => s.id === titleInput.dataset.mstepTitle);
        if (st) {
          st.title = titleInput.value;
          const sheetTitleEl = document.querySelector(`[data-sheet-title="${st.id}"]`);
          if (sheetTitleEl) sheetTitleEl.textContent = st.title;
          scheduleAutoSave();
        }
      }
    });
    document.getElementById('manualStepsOrganizerList')?.addEventListener('click', (e) => {
      const upBtn = e.target.closest('[data-mstep-up]');
      if (upBtn) {
        const idx = state.manualSteps.findIndex(s => s.id === upBtn.dataset.mstepUp);
        if (idx > 0) {
          [state.manualSteps[idx - 1], state.manualSteps[idx]] = [state.manualSteps[idx], state.manualSteps[idx - 1]];
          renderManualBuilder();
          scheduleAutoSave();
        }
        return;
      }
      const downBtn = e.target.closest('[data-mstep-down]');
      if (downBtn) {
        const idx = state.manualSteps.findIndex(s => s.id === downBtn.dataset.mstepDown);
        if (idx >= 0 && idx < state.manualSteps.length - 1) {
          [state.manualSteps[idx + 1], state.manualSteps[idx]] = [state.manualSteps[idx], state.manualSteps[idx + 1]];
          renderManualBuilder();
          scheduleAutoSave();
        }
        return;
      }
      const assignBtn = e.target.closest('[data-mstep-assign]');
      if (assignBtn) {
        const members = getActiveSelectionMembers();
        if (members.length === 0) {
          showToast('Selecciona piezas en el plano 3D para asignarlas a este paso', 'warning');
          return;
        }
        const selSet = new Set(members.map(m => m.uid));
        state.manualSteps.forEach(st => { st.uids = st.uids.filter(u => !selSet.has(u)); });
        const targetStep = state.manualSteps.find(s => s.id === assignBtn.dataset.mstepAssign);
        if (targetStep) targetStep.uids.push(...selSet);
        renderManualBuilder();
        scheduleAutoSave();
        showToast(`${selSet.size} piezas asignadas al paso`, 'success');
        return;
      }
      const delBtn = e.target.closest('[data-mstep-del]');
      if (delBtn) {
        state.manualSteps = state.manualSteps.filter(s => s.id !== delBtn.dataset.mstepDel);
        renderManualBuilder();
        scheduleAutoSave();
      }
    });
    document.getElementById('btnPrevManualStep')?.addEventListener('click', () => stepAssemblyManual(-1));
    document.getElementById('btnNextManualStep')?.addEventListener('click', () => stepAssemblyManual(1));
    document.getElementById('btnExitManualStep')?.addEventListener('click', exitAssemblyManualSteps);
  }

  return {
    getOfficialKnexColorLabel,
    autoGenerateManualSteps,
    renderStepSnapshot,
    getCountableComponents,
    renderManualBuilder,
    openManualBuilderModal,
    closeManualBuilderModal,
    exportManualToPdf,
    initManualBuilderEvents,
    stepAssemblyManual,
    exitAssemblyManualSteps
  };
}