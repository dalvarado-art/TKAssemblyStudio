import { Viewer3D } from '../features/viewer3d/Viewer3D.js';
import { ComponentLibrary } from '../features/component-library/ComponentLibrary.js';
import { PropertiesPanel } from '../features/properties/PropertiesPanel.js';
import { categories } from '../data/categories.js';
import catalog from '../data/components.json';

export class App {
  constructor() { this.components=[...catalog]; this.selectedId=null; this.homeQuery=''; this.homeCategory='all'; this.homeSort='recent'; this.homeView='grid'; }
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
    root.querySelector('#home-search').addEventListener('input',e=>{this.homeQuery=e.target.value.trim().toLocaleLowerCase();this.renderHomeLibrary();});
    root.querySelector('#home-category').addEventListener('change',e=>{this.homeCategory=e.target.value;this.renderHomeLibrary();});
    root.querySelector('#home-sort').addEventListener('change',e=>{this.homeSort=e.target.value;this.renderHomeLibrary();});
    root.querySelector('#home-grid-view').addEventListener('click',()=>this.setHomeView('grid'));
    root.querySelector('#home-list-view').addEventListener('click',()=>this.setHomeView('list'));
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
  setHomeView(view) {
    this.homeView=view;
    const grid=document.querySelector('#home-grid-view'),list=document.querySelector('#home-list-view');
    grid.classList.toggle('active',view==='grid');list.classList.toggle('active',view==='list');
    grid.setAttribute('aria-pressed',String(view==='grid'));list.setAttribute('aria-pressed',String(view==='list'));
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
    const filtered=this.components.map((item,index)=>({item,index})).filter(({item})=>
      (this.homeCategory==='all'||item.category===this.homeCategory) &&
      (!this.homeQuery||item.name.toLocaleLowerCase().includes(this.homeQuery)||(item.description||'').toLocaleLowerCase().includes(this.homeQuery))
    );
    if(this.homeSort==='name-asc')filtered.sort((a,b)=>a.item.name.localeCompare(b.item.name,'es'));
    else if(this.homeSort==='name-desc')filtered.sort((a,b)=>b.item.name.localeCompare(a.item.name,'es'));
    else filtered.sort((a,b)=>(b.item.importedAt||b.index)-(a.item.importedAt||a.index));
    count.textContent=`${filtered.length} de ${this.components.length} guardados`;
    grid.classList.toggle('is-list',this.homeView==='list');
    if(!filtered.length) {
      const empty=document.createElement('div');empty.className='home-empty';
      const icon=document.createElement('span');icon.className='home-empty__icon';icon.textContent='⌕';
      const title=document.createElement('strong');title.textContent=this.components.length?'No encontramos componentes':'Tu biblioteca está vacía';
      const p=document.createElement('p');p.textContent=this.components.length?'Prueba con otro nombre o cambia los filtros.':'Importa archivos STL para comenzar a construir tu catálogo de componentes.';
      empty.append(icon,title,p);
      if(!this.components.length){const button=document.createElement('button');button.id='home-empty-import';button.className='tk-btn tk-btn--primary';button.type='button';button.textContent='＋ Importar primer componente';button.addEventListener('click',()=>{this.showWorkspace();document.querySelector('#stl-input').click();});empty.append(button);}
      grid.replaceChildren(empty);return;
    }
    grid.replaceChildren(...filtered.map(({item})=>{
      const card=document.createElement('button');card.type='button';card.className='home-component-card';
      const preview=document.createElement('span');preview.className='home-component-card__preview';preview.textContent=({boards:'▣',sensors:'⌁',actuators:'⚙',connectors:'⌘',electronics:'⌬'})[item.category]||'◇';
      const body=document.createElement('span');body.className='home-component-card__body';
      const title=document.createElement('strong');title.textContent=item.name;
      const meta=document.createElement('small');meta.textContent=`${categories.find(c=>c.id===item.category)?.label||'Componente'} · ${item.source==='local'?'Importado en esta sesión':'Modelo del catálogo'}`;
      body.append(title,meta);card.append(preview,body);card.addEventListener('click',async()=>{this.showWorkspace();await this.selectComponent(item);});
      return card;
    }));
  }
  async importFile(file) {
    if (!file.name.toLowerCase().endsWith('.stl')) { window.TKDesignSystem?.toast?.('Selecciona un archivo STL válido.',{type:'warning'}); return; }
    const item={id:`local-${Date.now()}-${Math.random().toString(16).slice(2,7)}`,name:file.name.replace(/\.stl$/i,''),category:'electronics',description:'Modelo STL importado desde el equipo.',format:'stl',file,size:file.size,source:'local',importedAt:Date.now()};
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
