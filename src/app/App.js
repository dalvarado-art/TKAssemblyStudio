import { Viewer3D } from '../features/viewer3d/Viewer3D.js';
import { ComponentLibrary } from '../features/component-library/ComponentLibrary.js';
import { PropertiesPanel } from '../features/properties/PropertiesPanel.js';
import { categories } from '../data/categories.js';
import catalog from '../data/components.json';

export class App {
  constructor() { this.components=[...catalog]; this.selectedId=null; }
  mount(root) {
    if (!root) return;
    this.viewer=new Viewer3D(root.querySelector('#viewer'));
    this.library=new ComponentLibrary({
      list:root.querySelector('#component-list'), filters:root.querySelector('#category-filters'),
      search:root.querySelector('#component-search'), count:root.querySelector('#component-count'),
      components:this.components, categories, onSelect:item=>this.selectComponent(item)
    });
    this.properties=new PropertiesPanel(root.querySelector('#properties-content'));
    const input=root.querySelector('#stl-input');
    const open=()=>input.click();
    root.querySelector('#add-component').addEventListener('click',open);
    root.querySelector('#empty-import').addEventListener('click',open);
    input.addEventListener('change',async e=>{
      for(const file of [...e.target.files||[]]) await this.importFile(file);
      input.value='';
    });
    root.querySelector('#view-home').addEventListener('click',()=>this.viewer.resetCamera());
    const grid=root.querySelector('#view-grid');
    grid.addEventListener('click',()=>{const visible=this.viewer.toggleGrid();grid.setAttribute('aria-pressed',String(visible));grid.classList.toggle('is-active',visible);});
    this.library.render();
  }
  async importFile(file) {
    if(!file.name.toLowerCase().endsWith('.stl')) { window.TKDesignSystem?.toast?.('Selecciona un archivo STL válido.',{type:'warning'}); return; }
    const item={id:`local-${Date.now()}-${Math.random().toString(16).slice(2,7)}`,name:file.name.replace(/\.stl$/i,''),category:'electronics',description:'Modelo STL importado desde el equipo.',format:'stl',file,size:file.size,source:'local'};
    this.components.push(item); this.library.setComponents(this.components); this.library.render(); await this.selectComponent(item);
    window.TKDesignSystem?.toast?.('Modelo importado correctamente.',{type:'success'});
  }
  async selectComponent(item) {
    this.selectedId=item.id; this.library.setSelected(item.id); this.properties.render(item);
    document.querySelector('#viewer-empty').hidden=true;
    document.querySelector('#active-model-label').textContent=item.name;
    document.querySelector('#viewer-loading').hidden=false;
    try { await this.viewer.load(item); document.querySelector('#scene-status').textContent='Modelo cargado'; }
    catch(error) { console.error(error); window.TKDesignSystem?.toast?.('No se pudo cargar el modelo STL.',{type:'error'}); document.querySelector('#scene-status').textContent='Error al cargar'; }
    finally { document.querySelector('#viewer-loading').hidden=true; }
  }
}