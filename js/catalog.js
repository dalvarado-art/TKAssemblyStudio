export function createCatalogController(getContext) {
  const { THREE, state, escapeModelCheckText, getPartGeometry, createHingeMesh, createPartMesh, getMeshMaterials } = getContext();
  let activeKit = 'standard';
  function renderCatalogUI() {
      const container = document.getElementById('partsCatalogList');
      if (!container) return;

      const q = state.searchQuery.trim().toLowerCase();
      const filtered = state.partsCatalog.filter(p => {
        const matchKit = true;
        const matchCat = state.filterCategory === 'ALL' || p.category === state.filterCategory;
        const matchQuery = !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
        return matchKit && matchCat && matchQuery;
      });

      if (filtered.length === 0) {
        container.innerHTML = `<div class="text-center py-8 text-xs text-cad-muted">Aún no hay componentes en esta categoría. El catálogo de hardware se irá incorporando progresivamente.</div>`;
        return;
      }

      const renderCard = (part) => {
        const portCount = (part.ports || []).length;
        const needsCalibration = Boolean(part.portsNeedCalibration);
        const isScrew = part.category === 'Tornillería' && part.fallbackProcedural === 'm3_phillips_screw';
        const safeId = escapeModelCheckText(part.id);
        const safeName = escapeModelCheckText(part.name);
        const safeCategory = escapeModelCheckText(part.category);
        return `
          <div class="group p-2.5 rounded-xl bg-cad-bg/70 hover:bg-cad-surface border border-cad-border hover:border-[#567DF6] transition flex items-center justify-between gap-2">
            <button data-add-part="${safeId}" title="${isScrew ? 'Insertar este tornillo en un agujero' : 'Añadir al ensamblaje'}" class="flex items-center gap-2.5 flex-1 text-left min-w-0 cursor-pointer">
              <div class="w-11 h-11 rounded-lg bg-slate-300 dark:bg-[#1e2430] border border-cad-border flex items-center justify-center shrink-0 overflow-hidden">
                <canvas data-part-preview="${safeId}" width="88" height="88" class="w-11 h-11 bg-slate-300 dark:bg-[#1e2430]" aria-label="Vista previa de ${safeName}"></canvas>
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span class="font-semibold text-xs text-cad-text truncate">${safeName}</span>
                  ${part.isFlexible ? '<span class="px-1.5 py-0.2 rounded bg-[#13D18D]/15 text-[#13D18D] text-[9px] font-mono font-bold shrink-0">FLEXIBLE</span>' : ''}${isScrew ? '<span class="px-1.5 py-0.2 rounded bg-[#567DF6]/15 text-[#567DF6] text-[9px] font-mono font-bold shrink-0">INSERTAR</span>' : ''}
                </div>
                <div class="text-[11px] text-cad-muted truncate">
                  ${safeCategory} · <span class="text-[#13D18D] font-medium">${portCount} ${portCount === 1 ? 'puerto' : 'puertos'}</span>${needsCalibration ? ' · <span class="text-amber-500 font-medium">calibrar</span>' : ''}
                </div>
              </div>
            </button>
            <button data-edit-ports="${safeId}" class="${isScrew ? 'hidden' : 'p-1.5 rounded-lg bg-cad-panel hover:bg-[#567DF6] text-cad-muted hover:text-white border border-cad-border transition shrink-0 cursor-pointer'}" title="Calibrar puertos de conexión">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/></svg>
            </button>
          </div>
        `;
      };

      if (state.filterCategory === 'ALL') {
        const categoryOrder = ['Actuadores', 'Sensores', 'Placas', 'Impresiones 3D', 'MDF', 'Acrílico', 'Tornillería', 'Otros'];
        const groupedHtml = categoryOrder.map(cat => {
          const items = filtered.filter(p => p.category === cat);
          if (items.length === 0) return '';
          return `
            <div class="space-y-1.5 pt-1">
              <div class="flex items-center justify-between px-1">
                <span class="text-[10px] font-bold uppercase tracking-wider text-cad-muted">${cat}</span>
                <span class="text-[10px] font-mono text-cad-muted">${items.length}</span>
              </div>
              ${items.map(renderCard).join('')}
            </div>
          `;
        }).join('');
        container.innerHTML = groupedHtml;
      } else {
        container.innerHTML = filtered.map(renderCard).join('');
      }
      setupCatalogPreviews(container);
    }

    let catalogPreviewObserver = null;
    function setupCatalogPreviews(container) {
      catalogPreviewObserver?.disconnect();
      const canvases = container.querySelectorAll('canvas[data-part-preview]');
      if (!canvases.length) return;
      const drawVisible = async (canvas) => {
        if (canvas.dataset.previewLoaded === 'true' || canvas.dataset.previewLoading === 'true') return;
        canvas.dataset.previewLoading = 'true';
        const part = state.partsCatalog.find(p => p.id === canvas.dataset.partPreview);
        if (!part) return;
        try {
          const geometry = await getPartGeometry(part);
          drawPartPreview(canvas, geometry, part.colorHex, part.materialColors, part);
          canvas.dataset.previewLoaded = 'true';
        } catch (err) {
          console.warn('No se pudo generar la vista previa:', part.name, err);
          drawPartPreviewFallback(canvas, part.colorHex);
        } finally {
          delete canvas.dataset.previewLoading;
        }
      };

      if ('IntersectionObserver' in window) {
        catalogPreviewObserver = new IntersectionObserver(entries => {
          entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            catalogPreviewObserver.unobserve(entry.target);
            drawVisible(entry.target);
          });
        }, { root: container, rootMargin: '80px' });
        canvases.forEach(canvas => catalogPreviewObserver.observe(canvas));
      } else {
        canvases.forEach(drawVisible);
      }
    }

    let catalogPreviewRenderer = null;
    let catalogPreviewScene = null;
    let catalogPreviewCamera = null;
    function ensureCatalogPreviewRenderer() {
      if (catalogPreviewRenderer) return;
      catalogPreviewRenderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      catalogPreviewRenderer.setPixelRatio(1);
      catalogPreviewRenderer.setSize(88, 88, false);
      catalogPreviewRenderer.shadowMap.enabled = false;
      catalogPreviewScene = new THREE.Scene();
      catalogPreviewScene.add(new THREE.AmbientLight(0xffffff, 0.72));
      const keyLight = new THREE.DirectionalLight(0xffffff, 0.95);
      keyLight.position.set(140, 240, 160);
      catalogPreviewScene.add(keyLight);
      const fillLight = new THREE.DirectionalLight(0xa5b4fc, 0.35);
      fillLight.position.set(-160, 120, -140);
      catalogPreviewScene.add(fillLight);
      catalogPreviewCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 4000);
    }

    function drawPartPreview(canvas, geometry, colorHex, materialColors = null, part = null) {
      ensureCatalogPreviewRenderer();
      catalogPreviewScene.background = new THREE.Color(state.theme === 'dark' ? 0x1e2430 : 0xcbd5e1);
      const mesh = part?.isHinge
        ? createHingeMesh(geometry, colorHex || '#567DF6', part, 0)
        : createPartMesh(geometry, colorHex || '#567DF6', materialColors, part?.materialOptions);
      catalogPreviewScene.add(mesh);
      geometry.computeBoundingSphere();
      const center = geometry.boundingSphere.center;
      const radius = Math.max(geometry.boundingSphere.radius, 1);
      const direction = new THREE.Vector3(0.72, 0.62, 0.72).normalize();
      catalogPreviewCamera.position.copy(center).addScaledVector(direction, radius * 4);
      catalogPreviewCamera.up.set(0, 1, 0);
      catalogPreviewCamera.lookAt(center);
      const halfSize = radius * 1.25;
      catalogPreviewCamera.left = -halfSize;
      catalogPreviewCamera.right = halfSize;
      catalogPreviewCamera.top = halfSize;
      catalogPreviewCamera.bottom = -halfSize;
      catalogPreviewCamera.near = Math.max(0.1, radius * 0.01);
      catalogPreviewCamera.far = radius * 10 + 10;
      catalogPreviewCamera.updateProjectionMatrix();
      catalogPreviewRenderer.render(catalogPreviewScene, catalogPreviewCamera);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(catalogPreviewRenderer.domElement, 0, 0, canvas.width, canvas.height);
      }
      catalogPreviewScene.remove(mesh);
      getMeshMaterials(mesh).forEach(material => material.dispose());
      mesh.traverse(node => {
        if (node.name === 'partEdges') {
          node.geometry.dispose();
          node.material.dispose();
        }
      });
    }

    function refreshCatalogPreviews() {
      document.querySelectorAll('#partsCatalogList canvas[data-part-preview][data-preview-loaded="true"]')
        .forEach(async canvas => {
          if (canvas.dataset.previewRefreshing === 'true') return;
          const part = state.partsCatalog.find(item => item.id === canvas.dataset.partPreview);
          if (!part) return;
          canvas.dataset.previewRefreshing = 'true';
          try {
            const geometry = await getPartGeometry(part);
            drawPartPreview(canvas, geometry, part.colorHex, part.materialColors, part);
          } catch (error) {
            drawPartPreviewFallback(canvas, part.colorHex);
          } finally {
            delete canvas.dataset.previewRefreshing;
          }
        });
    }

    function drawPartPreviewFallback(canvas, colorHex) {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = colorHex || '#94a3b8';
      ctx.beginPath();
      ctx.arc(canvas.width / 2, canvas.height / 2, canvas.width * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  function setActiveKit(kit) {
    activeKit = 'hardware';
    state.filterCategory = 'ALL';
    const categorySelect = document.getElementById('filterPartsCategory');
    if (categorySelect) categorySelect.value = 'ALL';
    renderCatalogUI();
  }
  return { renderCatalogUI, setActiveKit, setupCatalogPreviews, ensureCatalogPreviewRenderer, drawPartPreview, refreshCatalogPreviews, drawPartPreviewFallback };
}
