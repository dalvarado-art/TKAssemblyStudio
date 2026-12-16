import { Viewer3D } from '../features/viewer3d/Viewer3D.js';
import { ComponentLibrary } from '../features/component-library/ComponentLibrary.js';
import { PropertiesPanel } from '../features/properties/PropertiesPanel.js';
import { categories } from '../data/categories.js';
import catalog from '../data/components.json';

export class App {
  constructor() { this.components=[...catalog]; this.selectedId=null; }
  mount(root) {
    if (!root) return;
    this.root=root;
    this.viewer=new Viewer3D(root.querySelector('#viewer'));
    this.library=new ComponentLibrary({
      list:root.querySelector('#component-list'), filters:root.querySelector('#category-filters'),
      search:root.querySelector('#component-search'), count:root.querySelector('#component-count'),
      components:this.components, categories, onSelect:item=>this.selectComponent(item)
    });
    this.properties=new PropertiesPanel(root.querySelector('#properties-content'));
    const input=root.querySelector('#stl-input');
    const open=()=>{this.showWorkspace();input.click();};
    root.querySelector('#add-component').addEventListener('click',open);
    root.querySelector('#empty-import').addEventListener('click',open);
    root.querySelector('#import-from-home').addEventListener('click',open);
    root.querySelector('#home-empty-import').addEventListener('click',open);
    root.querySelector('#new-assembly').addEventListener('click',()=>this.showWorkspace());
    root.querySelector('#back-home').addEventListener('click',()=>this.showHome());
    input.addEventListener('change',async e=>{
      for(const file of [...e.target.files||[]]) await this.importFile(file);
      input.value='';
    });
    root.querySelector('#view-home').addEventListener('click',()=>this.viewer.resetCamera());
    const grid=root.querySelector('#view-grid');
    grid.addEventListener('click',()=>{const visible=this.viewer.toggleGrid();grid.setAttribute('aria-pressed',String(visible));grid.classList.toggle('is-active',visible);});
    this.library.render();
    this.renderHomeLibrary();
  }
  showWorkspace() {
    document.querySelector('#home-screen').hidden=true;
    document.querySelector('#workspace').hidden=false;
    window.scrollTo({top:0,behavior:'instant'});
    this.viewer?.resize?.();
  }
  showHome() {
    document.querySelector('#workspace').hidden=true;
    document.querySelector('#home-screen').hidden=false;
    this.renderHomeLibrary();
    window.scrollTo({top:0,behavior:'instant'});
  }
  renderHomeLibrary() {
    const grid=document.querySelector('#home-component-grid');
    const count=document.querySelector('#home-component-count');
    if(!grid||!count)return;
    count.textContent=`${this.components.length} componente${this.components.length===1?'':'s'}`;
    if(!this.components.length) {
      grid.innerHTML='<div class="home-empty"><span class="home-empty__icon">◇</span><strong>Tu biblioteca está vacía</strong><p>Importa archivos STL para comenzar a construir tu catálogo de componentes.</p><button id="home-empty-import" class="tk-btn tk-btn--primary" type="button">＋ Importar primer componente</button></div>';
      grid.querySelector('#home-empty-import').addEventListener('click',()=>{this.showWorkspace();document.querySelector('#stl-input').click();});
      return;
    }
    grid.replaceChildren(...this.components.map(item=>{
      const card=document.createElement('button');card.type='button';card.className='home-component-card';
      const preview=document.createElement('span');preview.className='home-component-card__preview';preview.textContent='◇';
      const body=document.createElement('span');body.className='home-component-card__body';
      const title=document.createElement('strong');title.textContent=item.name;
      const meta=document.createElement('small');meta.textContent='Modelo STL · Importado en esta sesión';
      body.append(title,meta);card.append(preview,body);card.addEventListener('click',async()=>{this.showWorkspace();await this.selectComponent(item);});
      return card;
    }));
  }
  async importFile(file) {
    if (!file.name.toLowerCase().endsWith('.stl')) { window.TKDesignSystem?.toast?.('Selecciona un archivo STL válido.',{type:'warning'}); return; }
    const item={id:`local-${Date.now()}-${Math.random().toString(16).slice(2,7)}`,name:file.name.replace(/\.stl$/i,''),category:'electronics',description:'Modelo STL importado desde el equipo.',format:'stl',file,size:file.size,source:'local'};
    this.components.push(item); this.library.setComponents(this.components); this.library.render(); this.renderHomeLibrary(); await this.selectComponent(item);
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
