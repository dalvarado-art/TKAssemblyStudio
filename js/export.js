import { persistActiveModelId } from './state.js';

export function createExportController(getContext) {
  const context = getContext();
  const { state, renderer, scene, getActiveCamera, serializeSceneData, loadSceneData, pushHistorySnapshot, fitCameraToModel, onWindowResize, shareOrDownloadFile, showToast } = context;

  async function importModelFile(file) {
    if (!file) return;
    const text = await file.text();
    const data = JSON.parse(text);
    persistActiveModelId(`model_${Date.now()}`);
    state.activeModelName = data.name || file.name.replace(/\.json$/i, '');
    document.getElementById('activeModelTitleInput').value = state.activeModelName;
    document.getElementById('homeLobbyOverlay')?.classList.add('hidden');
    onWindowResize();
    await loadSceneData(data);
    pushHistorySnapshot();
    fitCameraToModel();
    window.dispatchEvent(new Event('tk:model-opened'));
  }

  function bindExportEvents() {
    document.getElementById('btnExportCurrentModel')?.addEventListener('click', async () => {
      const blob = new Blob([JSON.stringify(serializeSceneData(), null, 2)], { type: 'application/json' });
      const fileName = `${state.activeModelName.replace(/\s+/g, '_')}.json`;
      try {
        await shareOrDownloadFile({ blob, fileName, title: state.activeModelName, text: 'Armado de TK K\'nex 3D Studio' });
      } catch (error) {
        console.error('No se pudo compartir el modelo:', error);
        showToast('No se pudo guardar o compartir el modelo.', 'error');
      }
    });
    const handleFile = event => importModelFile(event.target.files[0]).catch(error => {
      console.error('No se pudo abrir el modelo:', error);
      showToast('No se pudo abrir el archivo del modelo.', 'error');
    });
    document.getElementById('inputImportModelJson')?.addEventListener('change', handleFile);
    document.getElementById('inputHeaderOpenJson')?.addEventListener('change', handleFile);
    document.getElementById('btnExportPng')?.addEventListener('click', () => {
      const activeCamera = getActiveCamera();
      renderer.render(scene, activeCamera);
      const fileName = `${state.activeModelName.replace(/\s+/g, '_')}.png`;
      renderer.domElement.toBlob(blob => {
        if (!blob) {
          showToast('No se pudo crear la imagen del armado.', 'error');
          return;
        }
        shareOrDownloadFile({ blob, fileName, title: state.activeModelName, text: 'Armado de TK K\'nex 3D Studio' })
          .catch(error => {
            console.error('No se pudo compartir la imagen:', error);
            showToast('No se pudo guardar o compartir la imagen.', 'error');
          });
      }, 'image/png');
    });
  }

  return { importModelFile, bindExportEvents };
}
