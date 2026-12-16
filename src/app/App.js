import { Viewer3D } from '../features/viewer3d/Viewer3D.js';
import { ComponentLibrary } from '../features/component-library/ComponentLibrary.js';
import { PropertiesPanel } from '../features/properties/PropertiesPanel.js';
import { categories } from '../data/categories.js';
import catalog from '../data/components.json';

const PROJECTS_KEY='tk-assembly-projects-v1';
const DB_NAME='tk-assembly-assets';
const DB_STORE='models';
function openAssetDB() {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(DB_STORE);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
async function storeAsset(key,blob) {
  const db=await openAssetDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(DB_STORE,'readwrite');tx.objectStore(DB_STORE).put(blob,key);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});
}
async function readAsset(key) {
  const db=await openAssetDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(DB_STORE,'readonly');const request=tx.objectStore(DB_STORE).get(key);request.onsuccess=()=>{db.close();resolve(request.result||null);};request.onerror=()=>{db.close();reject(request.error);};});
}
function readProjects(){try{return JSON.parse(localStorage.getItem(PROJECTS_KEY)||'[]');}catch{return [];}}
function writeProjects(items){localStorage.setItem(PROJECTS_KEY,JSON.stringify(items));}

export class App {
  constructor() {
    this.components=[...catalog]; this.selectedId=null;
    this.homeQuery='';this.homeCategory='all';this.homeSort='recent';this.homeView='grid';
    this.projects=readProjects();this.currentProject=null;this.openedFromHome=false;
  }
  mount(root) {
    if (!root) return;
    this.root=root;
    this.viewer=new Viewer3D(root.querySelector('#viewer'));
    this.library=new ComponentLibrary({
      list:root.querySelector('#component-list'),filters:root.querySelector('#category-filters'),
      search:root.querySelector('#component-search'),count:root.querySelector('#component-count'),
      components:this.components,categories,onSelect:item=>this.selectComponent(item)
    });
    this.properties=new PropertiesPanel(root.querySelector('#properties-content'));
    const input=root.querySelector('#stl-input');
    const open=()=>{input.click();};
    root.querySelector('#add-component').addEventListener('click',open);
    root.querySelector('#upload-stl').addEventListener('click',open);
    root.querySelector('#toggle-inspector').addEventListener('click',()=>{const panel=root.querySelector('#properties-panel');panel.hidden=!panel.hidden;root.classList.toggle('inspector-open',!panel.hidden);requestAnimationFrame(()=>this.viewer.sceneManager.resize());});
    root.querySelector('#project-name').addEventListener('change',e=>{if(this.currentProject){this.currentProject.name=e.target.value.trim()||'Nuevo ensamblaje';this.saveCurrentProject(false);}});
    root.querySelector('#empty-import').addEventListener('click',open);
    root.querySelector('#new-assembly').addEventListener('click',()=>this.createProject());
    root.querySelector('#load-assembly').addEventListener('click',()=>root.querySelector('#project-file-input').click());
    root.querySelector('#project-file-input').addEventListener('change',e=>this.importProjectFile(e.target.files?.[0]));
    root.querySelector('#back-home').addEventListener('click',()=>this.goBackHome());
    root.querySelector('#save-project').addEventListener('click',()=>this.saveCurrentProject(true));
    root.querySelector('#home-search').addEventListener('input',e=>{this.homeQuery=e.target.value.trim().toLocaleLowerCase();this.renderHomeLibrary();});
    root.querySelector('#home-category').addEventListener('change',e=>{this.homeCategory=e.target.value;this.renderHomeLibrary();});
    root.querySelector('#home-sort').addEventListener('change',e=>{this.homeSort=e.target.value;this.renderHomeLibrary();});
    root.querySelector('#home-grid-view').addEventListener('click',()=>this.setHomeView('grid'));
    root.querySelector('#home-list-view').addEventListener('click',()=>this.setHomeView('list'));
    input.addEventListener('change',async e=>{for(const file of [...e.target.files||[]])await this.importFile(file);input.value='';});
    root.querySelector('#view-home').addEventListener('click',()=>this.viewer.resetCamera());
    const grid=root.querySelector('#view-grid');
    grid.addEventListener('click',()=>{const visible=this.viewer.toggleGrid();grid.setAttribute('aria-pressed',String(visible));grid.classList.toggle('is-active',visible);});
    window.addEventListener('hashchange',()=>this.syncRoute());
    this.library.render();this.renderHomeLibrary();
    this.syncRoute(true);
  }
  setHomeView(view){
    this.homeView=view;
    const grid=document.querySelector('#home-grid-view'),list=document.querySelector('#home-list-view');
    grid.classList.toggle('active',view==='grid');list.classList.toggle('active',view==='list');
    grid.setAttribute('aria-pressed',String(view==='grid'));list.setAttribute('aria-pressed',String(view==='list'));
    this.renderHomeLibrary();
  }
  navigate(route){const next=route==='home'?'#/home':`#/editor/${route}`;if(route!=='home'&&(!location.hash||location.hash==='#/home'||location.hash==='#'))this.openedFromHome=true;if(location.hash!==next){history.pushState({tkAssemblyRoute:route==='home'?'home':'editor'},'',location.pathname+location.search+next);this.syncRoute();}else this.syncRoute();}
  async syncRoute(initial=false){
    const match=location.hash.match(/^#\/editor\/([^/]+)$/);
    if(!match){this.showHome(false);return;}
    const project=this.projects.find(p=>p.id===decodeURIComponent(match[1]));
    if(!project){this.showHome(false);return;}
    this.currentProject=project;this.showWorkspace(false);
    document.querySelector('#active-model-label').textContent=project.name;
    document.querySelector('#project-name').value=project.name;
    if(project.assetKey&&!this.selectedId){
      try{const blob=await readAsset(project.assetKey);if(blob){const file=new File([blob],project.modelName||'component.stl',{type:'model/stl'});const item={id:project.assetKey,name:project.modelName||'Componente',category:'custom',description:'Modelo recuperado del ensamblaje.',format:'stl',file,size:file.size,source:'local'};this.components=[item];this.library.setComponents(this.components);this.library.render();await this.selectComponent(item);}}
      catch(error){console.error('No se pudo recuperar el modelo guardado',error);}
    }
  }
  createProject(){
    const now=Date.now();const project={id:crypto.randomUUID(),name:'Nuevo ensamblaje',createdAt:now,updatedAt:now,assetKey:null,modelName:null};
    this.projects.unshift(project);writeProjects(this.projects);this.currentProject=project;
    document.querySelector('#project-name').value=project.name;
    this.renderHomeLibrary();this.navigate(project.id);
  }
  showWorkspace(scroll=true){
    document.body.classList.add('editor-mode');
    document.querySelector('#home-screen').hidden=true;document.querySelector('#workspace').hidden=false;
    if(scroll)window.scrollTo({top:0,behavior:'instant'});
    requestAnimationFrame(()=>this.viewer?.sceneManager?.resize?.());
  }
  showHome(updateRoute=true){
    document.body.classList.remove('editor-mode');
    document.querySelector('#workspace').hidden=true;document.querySelector('#home-screen').hidden=false;
    this.currentProject=null;this.openedFromHome=false;this.renderHomeLibrary();
    if(updateRoute&&location.hash!=='#/home')history.replaceState(null,'',location.pathname+location.search+'#/home');
    window.scrollTo({top:0,behavior:'instant'});
  }
  goBackHome(){
    if(this.openedFromHome){history.back();return;}
    this.navigate('home');
  }
  async saveCurrentProject(askName=false){
    if(!this.currentProject)return;
    if(askName){const name=prompt('Nombre del ensamblaje:',this.currentProject.name);if(name===null)return;if(name.trim())this.currentProject.name=name.trim();}
    this.currentProject.updatedAt=Date.now();
    this.projects=this.projects.map(p=>p.id===this.currentProject.id?this.currentProject:p);
    writeProjects(this.projects);this.renderHomeLibrary();
    window.TKDesignSystem?.toast?.('Ensamblaje guardado en este dispositivo.',{type:'success'});
  }
  renderHomeLibrary(){
    const grid=document.querySelector('#home-component-grid'),count=document.querySelector('#home-component-count');if(!grid||!count)return;
    let items=this.projects.filter(p=>(this.homeCategory==='all'||(this.homeCategory==='with-model'?!!p.assetKey:!p.assetKey))&&(!this.homeQuery||p.name.toLocaleLowerCase().includes(this.homeQuery)));
    if(this.homeSort==='name-asc')items.sort((a,b)=>a.name.localeCompare(b.name,'es'));else if(this.homeSort==='name-desc')items.sort((a,b)=>b.name.localeCompare(a.name,'es'));else items.sort((a,b)=>b.updatedAt-a.updatedAt);
    count.textContent=`${items.length} guardados`;grid.classList.toggle('is-list',this.homeView==='list');
    if(!items.length){const empty=document.createElement('div');empty.className='home-empty';const icon=document.createElement('span');icon.className='home-empty__icon';icon.textContent='◇';const title=document.createElement('strong');title.textContent=this.projects.length?'No encontramos ensamblajes':'Aún no tienes ensamblajes';const p=document.createElement('p');p.textContent=this.projects.length?'Prueba con otro nombre o filtro.':'Crea un modelo nuevo para comenzar tu biblioteca de proyectos.';empty.append(icon,title,p);grid.replaceChildren(empty);return;}
    grid.replaceChildren(...items.map(project=>{
      const card=document.createElement('article');card.className='home-project-card';
      const preview=document.createElement('div');preview.className='home-project-card__preview';preview.textContent='TK 3D';
      const pieces=document.createElement('span');pieces.className='home-project-card__pieces';pieces.textContent=project.assetKey?'1 modelo':'Vacío';preview.append(pieces);
      const body=document.createElement('div');body.className='home-project-card__body';
      const title=document.createElement('strong');title.textContent=project.name;
      const meta=document.createElement('small');meta.textContent=`Actualizado: ${new Date(project.updatedAt).toLocaleString('es-CR')} · ${project.assetKey?'con modelo STL':'sin componentes'}`;
      const actions=document.createElement('div');actions.className='home-project-card__actions';
      const open=document.createElement('button');open.type='button';open.className='tk-btn tk-btn--primary';open.textContent='Abrir';open.addEventListener('click',()=>this.navigate(project.id));
      const rename=document.createElement('button');rename.type='button';rename.className='tk-btn tk-btn--secondary';rename.textContent='✎';rename.title='Renombrar';rename.addEventListener('click',()=>{const name=prompt('Nombre del ensamblaje:',project.name);if(name?.trim()){project.name=name.trim();project.updatedAt=Date.now();writeProjects(this.projects);this.renderHomeLibrary();}});
      const exportButton=document.createElement('button');exportButton.type='button';exportButton.className='tk-btn tk-btn--secondary';exportButton.textContent='↓';exportButton.title='Exportar JSON';exportButton.addEventListener('click',()=>this.exportProject(project));
      const remove=document.createElement('button');remove.type='button';remove.className='tk-btn tk-btn--secondary';remove.textContent='⌫';remove.title='Eliminar';remove.addEventListener('click',()=>{if(!confirm(`¿Eliminar "${project.name}"?`))return;this.projects=this.projects.filter(p=>p.id!==project.id);if(this.currentProject?.id===project.id)this.currentProject=null;writeProjects(this.projects);this.renderHomeLibrary();});
      body.append(title,meta,actions);actions.append(open,rename,exportButton,remove);card.append(preview,body);return card;
    }));
  }
  async importProjectFile(file){
    if(!file)return;
    try{const data=JSON.parse(await file.text());if(!data||data.format!=='tk-assembly-project'||!data.project)throw new Error('Formato de proyecto no válido');
      const project={...data.project,id:crypto.randomUUID(),createdAt:Date.now(),updatedAt:Date.now()};if(data.model?.base64){const bytes=Uint8Array.from(atob(data.model.base64),c=>c.charCodeAt(0));const blob=new Blob([bytes],{type:'model/stl'});project.assetKey=project.id;project.modelName=data.model.name;await storeAsset(project.assetKey,blob);}
      this.projects.unshift(project);writeProjects(this.projects);this.renderHomeLibrary();this.navigate(project.id);
    }catch(error){console.error(error);window.TKDesignSystem?.toast?.('No se pudo abrir el archivo JSON.',{type:'error'});}
    finally{document.querySelector('#project-file-input').value='';}
  }
  async exportProject(project){
    const payload={format:'tk-assembly-project',version:1,project:{name:project.name,assetKey:project.assetKey||null,modelName:project.modelName||null}};
    if(project.assetKey){const blob=await readAsset(project.assetKey);if(blob){const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));payload.model={name:project.modelName,base64:btoa(binary)};}}
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`${project.name.replace(/[^a-z0-9-_ ]/gi,'').trim()||'ensamblaje'}.json`;a.click();URL.revokeObjectURL(url);
  }
  async importFile(file){
    if(!file.name.toLowerCase().endsWith('.stl')){window.TKDesignSystem?.toast?.('Selecciona un archivo STL válido.',{type:'warning'});return;}
    if(!this.currentProject){this.createProject();}
    const assetKey=this.currentProject.id;await storeAsset(assetKey,file);
    const item={id:assetKey,name:file.name.replace(/\.stl$/i,''),category:'custom',description:'Modelo STL guardado en este ensamblaje.',format:'stl',file,size:file.size,source:'local'};
    this.currentProject.assetKey=assetKey;this.currentProject.modelName=item.name;this.currentProject.updatedAt=Date.now();
    this.projects=this.projects.map(p=>p.id===this.currentProject.id?this.currentProject:p);writeProjects(this.projects);
    this.components=[item];this.library.setComponents(this.components);this.library.render();this.renderHomeLibrary();await this.selectComponent(item);
  }
  async selectComponent(item){
    this.selectedId=item.id;this.library.setSelected(item.id);this.properties.render(item);
    document.querySelector('#viewer-empty').hidden=true;document.querySelector('#active-model-label').textContent=item.name;
    document.querySelector('#viewer-loading').hidden=false;
    try{await this.viewer.load(item);document.querySelector('#scene-status').textContent='Modelo cargado';}
    catch(error){console.error(error);window.TKDesignSystem?.toast?.('No se pudo cargar el modelo STL.',{type:'error'});document.querySelector('#scene-status').textContent='Error al cargar';}
    finally{document.querySelector('#viewer-loading').hidden=true;}
    if(this.currentProject)this.saveCurrentProject(false);
  }
}
