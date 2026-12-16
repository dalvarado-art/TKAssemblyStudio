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
    this.projects=readProjects();this.currentProject=null;this.openedFromHome=false;this.history=[];this.historyIndex=-1;this.restoring=false;
  }
  mount(root) {
    if (!root) return;
    this.root=root;
    this.viewer=new Viewer3D(root.querySelector('#viewer'));
    this.viewer.onTransformChange=()=>this.commitSceneChange();
    this.library=new ComponentLibrary({
      list:root.querySelector('#component-list'),filters:root.querySelector('#category-filters'),
      search:root.querySelector('#component-search'),count:root.querySelector('#component-count'),
      components:this.components,categories,onSelect:item=>this.selectComponent(item)
    });
    this.properties=new PropertiesPanel(root.querySelector('#properties-content'));
    this.viewer.onSelectionChange=mesh=>{this.selectedId=mesh?.userData.componentId||null;this.library.setSelected(this.selectedId);this.updateSelectionStatus();};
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
    root.querySelector('#undo-action').addEventListener('click',()=>this.undo());
    root.querySelector('#redo-action').addEventListener('click',()=>this.redo());
    root.querySelector('#delete-component').addEventListener('click',()=>this.deleteSelected());
    window.addEventListener('keydown',e=>{if(e.target.matches('input,textarea,select,[contenteditable="true"]'))return;const mod=e.ctrlKey||e.metaKey;if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?this.redo():this.undo();}else if(mod&&e.key.toLowerCase()==='y'){e.preventDefault();this.redo();}else if(e.key==='Delete'||e.key==='Backspace'){this.deleteSelected();}});
    root.querySelector('#home-search').addEventListener('input',e=>{this.homeQuery=e.target.value.trim().toLocaleLowerCase();this.renderHomeLibrary();});
    root.querySelector('#home-category').addEventListener('change',e=>{this.homeCategory=e.target.value;this.renderHomeLibrary();});
    root.querySelector('#home-sort').addEventListener('change',e=>{this.homeSort=e.target.value;this.renderHomeLibrary();});
    root.querySelector('#home-grid-view').addEventListener('click',()=>this.setHomeView('grid'));
    root.querySelector('#home-list-view').addEventListener('click',()=>this.setHomeView('list'));
    input.addEventListener('change',async e=>{for(const file of [...e.target.files||[]])await this.importFile(file);input.value='';});
    root.querySelector('#view-home').addEventListener('click',()=>this.viewer.resetCamera());
    const setView=view=>{this.viewer.setView(view);root.querySelectorAll('[id^="view-"]').forEach(button=>button.classList.toggle('is-active',button.id===`view-${view}`));};
    root.querySelector('#view-iso').addEventListener('click',()=>setView('iso'));
    root.querySelector('#view-top').addEventListener('click',()=>setView('top'));
    root.querySelector('#view-front').addEventListener('click',()=>setView('front'));
    root.querySelectorAll('[data-camera-view]').forEach(button=>button.addEventListener('click',()=>this.viewer.setView(button.dataset.cameraView)));
    root.querySelector('#viewer-cube-iso').addEventListener('click',()=>this.viewer.setView('iso'));
    root.querySelector('#viewer-home').addEventListener('click',()=>this.viewer.setView('iso'));
    root.querySelector('#viewer-fit').addEventListener('click',()=>this.viewer.resetCamera());
    root.querySelector('#viewer-zoom-in').addEventListener('click',()=>this.viewer.zoom(1.25));
    root.querySelector('#viewer-zoom-out').addEventListener('click',()=>this.viewer.zoom(0.8));
    root.querySelector('#viewer-ar').addEventListener('click',()=>{
      const supported=Boolean(navigator.xr);
      const message=supported?'La vista AR requiere completar la integración WebXR para este ensamblaje.':'La realidad aumentada no está disponible en este navegador o dispositivo.';
      window.TKDesignSystem?.toast?.(message,{type:'info'});
    });
    root.querySelector('#transform-translate').addEventListener('click',()=>{this.viewer.setTransformMode('translate');root.querySelector('#transform-translate').classList.add('is-active');root.querySelector('#transform-rotate').classList.remove('is-active');});
    root.querySelector('#transform-rotate').addEventListener('click',()=>{this.viewer.setTransformMode('rotate');root.querySelector('#transform-rotate').classList.add('is-active');root.querySelector('#transform-translate').classList.remove('is-active');});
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
    if(this.currentProject?.id!==project.id){this.viewer.clear();this.selectedId=null;this.components=[];this.library.setComponents(this.components);this.library.render();}
    this.currentProject=project;this.showWorkspace(false);
    document.querySelector('#active-model-label').textContent=project.name;
    document.querySelector('#project-name').value=project.name;
    const assets=project.assets?.length?project.assets:(project.assetKey?[{key:project.assetKey,name:project.modelName||'Componente.stl'}]:[]);
    if(assets.length&&!this.selectedId){
      try{
        this.components=[];
        for(const asset of assets){const blob=await readAsset(asset.key);if(!blob)continue;const file=new File([blob],asset.name||'component.stl',{type:'model/stl'});this.components.push({id:asset.key,name:(asset.name||'Componente.stl').replace(/\\.stl$/i,''),category:asset.category||'custom',description:'Componente físico del ensamblaje.',format:'stl',file,size:file.size,source:'local'});}
        this.library.setComponents(this.components);this.library.render();
        for(const item of this.components)await this.selectComponent(item);
      }catch(error){console.error('No se pudieron recuperar los modelos guardados',error);}
    }
    document.querySelector('#scene-piece-count').textContent=this.viewer.count;
  }
  createProject(){
    const now=Date.now();const project={id:crypto.randomUUID(),name:'Nuevo ensamblaje',createdAt:now,updatedAt:now,assets:[]};
    this.viewer.clear();this.selectedId=null;this.components=[];this.library.setComponents(this.components);this.library.render();
    this.projects.unshift(project);writeProjects(this.projects);this.currentProject=project;this.history=[];this.historyIndex=-1;
    document.querySelector('#project-name').value=project.name;
    this.renderHomeLibrary();this.navigate(project.id);this.pushHistory();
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
  commitSceneChange(){if(this.restoring)return;this.pushHistory();if(this.currentProject){this.currentProject.placements=this.viewer.getPlacements();this.saveCurrentProject(false);}}
  snapshotScene(){return this.viewer.getPlacements().map(item=>({...item,position:[...item.position],quaternion:[...item.quaternion],scale:[...item.scale]}));}
  pushHistory(){if(!this.currentProject||this.restoring)return;const snapshot=this.snapshotScene();const previous=this.history[this.historyIndex];if(previous&&JSON.stringify(previous)===JSON.stringify(snapshot))return;this.history=this.history.slice(0,this.historyIndex+1);this.history.push(snapshot);if(this.history.length>80)this.history.shift();this.historyIndex=this.history.length-1;this.updateHistoryButtons();}
  updateHistoryButtons(){const undo=this.root?.querySelector('#undo-action'),redo=this.root?.querySelector('#redo-action');if(undo)undo.disabled=this.historyIndex<=0;if(redo)redo.disabled=this.historyIndex<0||this.historyIndex>=this.history.length-1;}
  updateSelectionStatus(){const button=this.root?.querySelector('#delete-component');if(button)button.disabled=!this.viewer.currentObject;}
  async restoreSnapshot(snapshot){if(!this.currentProject)return;this.restoring=true;try{const byId=new Map(snapshot.map(item=>[item.id,item]));for(const [id,mesh] of this.viewer.objects){const saved=byId.get(id);if(saved){mesh.position.fromArray(saved.position);mesh.quaternion.fromArray(saved.quaternion);mesh.scale.fromArray(saved.scale);}}this.currentProject.placements=this.viewer.getPlacements();writeProjects(this.projects);}finally{this.restoring=false;}this.updateHistoryButtons();}
  undo(){if(this.historyIndex<=0)return;this.historyIndex--;this.restoreSnapshot(this.history[this.historyIndex]);}
  redo(){if(this.historyIndex>=this.history.length-1)return;this.historyIndex++;this.restoreSnapshot(this.history[this.historyIndex]);}
  deleteSelected(){const mesh=this.viewer.currentObject;if(!mesh||!this.currentProject)return;const id=mesh.userData.componentId;this.viewer.removeComponent(id);this.components=this.components.filter(item=>item.id!==id);this.library.setComponents(this.components);this.library.render();this.currentProject.assets=(this.currentProject.assets||[]).filter(asset=>asset.key!==id);this.selectedId=null;this.commitSceneChange();this.root.querySelector('#scene-piece-count').textContent=this.viewer.count;this.root.querySelector('#active-model-label').textContent='Escena de ensamblaje';}
  async saveCurrentProject(askName=false){
    if(!this.currentProject)return;
    if(askName){const name=prompt('Nombre del ensamblaje:',this.currentProject.name);if(name===null)return;if(name.trim())this.currentProject.name=name.trim();}
    this.currentProject.placements=this.viewer.getPlacements();
    this.currentProject.updatedAt=Date.now();
    this.projects=this.projects.map(p=>p.id===this.currentProject.id?this.currentProject:p);
    writeProjects(this.projects);this.renderHomeLibrary();
    window.TKDesignSystem?.toast?.('Ensamblaje guardado en este dispositivo.',{type:'success'});
  }
  renderHomeLibrary(){
    const grid=document.querySelector('#home-component-grid'),count=document.querySelector('#home-component-count');if(!grid||!count)return;
    let items=this.projects.filter(p=>(this.homeCategory==='all'||(this.homeCategory==='with-model'?!!(p.assets?.length||p.assetKey):!(p.assets?.length||p.assetKey)))&&(!this.homeQuery||p.name.toLocaleLowerCase().includes(this.homeQuery)));
    if(this.homeSort==='name-asc')items.sort((a,b)=>a.name.localeCompare(b.name,'es'));else if(this.homeSort==='name-desc')items.sort((a,b)=>b.name.localeCompare(a.name,'es'));else items.sort((a,b)=>b.updatedAt-a.updatedAt);
    count.textContent=`${items.length} guardados`;grid.classList.toggle('is-list',this.homeView==='list');
    if(!items.length){const empty=document.createElement('div');empty.className='home-empty';const icon=document.createElement('span');icon.className='home-empty__icon';icon.textContent='◇';const title=document.createElement('strong');title.textContent=this.projects.length?'No encontramos ensamblajes':'Aún no tienes ensamblajes';const p=document.createElement('p');p.textContent=this.projects.length?'Prueba con otro nombre o filtro.':'Crea un modelo nuevo para comenzar tu biblioteca de proyectos.';empty.append(icon,title,p);grid.replaceChildren(empty);return;}
    grid.replaceChildren(...items.map(project=>{
      const card=document.createElement('article');card.className='home-project-card';
      const preview=document.createElement('div');preview.className='home-project-card__preview';preview.textContent='TK 3D';
      const pieces=document.createElement('span');pieces.className='home-project-card__pieces';pieces.textContent=(project.assets?.length||(project.assetKey?1:0))+' piezas';preview.append(pieces);
      const body=document.createElement('div');body.className='home-project-card__body';
      const title=document.createElement('strong');title.textContent=project.name;
      const meta=document.createElement('small');meta.textContent=`Actualizado: ${new Date(project.updatedAt).toLocaleString('es-CR')} · ${(project.assets?.length||(project.assetKey?1:0))+' componentes físicos'}`;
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
      const project={...data.project,id:crypto.randomUUID(),createdAt:Date.now(),updatedAt:Date.now(),assets:[]};
      const incoming=data.assets||(data.model?[data.model]:[]);
      for(const asset of incoming){if(!asset.base64)continue;const bytes=Uint8Array.from(atob(asset.base64),c=>c.charCodeAt(0));const blob=new Blob([bytes],{type:'model/stl'});const key=crypto.randomUUID();await storeAsset(key,blob);project.assets.push({key,name:asset.name||'Componente.stl',category:asset.category||'custom'});}
      this.projects.unshift(project);writeProjects(this.projects);this.renderHomeLibrary();this.navigate(project.id);
    }catch(error){console.error(error);window.TKDesignSystem?.toast?.('No se pudo abrir el archivo JSON.',{type:'error'});}
    finally{document.querySelector('#project-file-input').value='';}
  }
  async exportProject(project){
    const payload={format:'tk-assembly-project',version:2,project:{name:project.name},assets:[]};
    const assets=project.assets?.length?project.assets:(project.assetKey?[{key:project.assetKey,name:project.modelName||'Componente.stl'}]:[]);
    for(const asset of assets){const blob=await readAsset(asset.key);if(!blob)continue;const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));payload.assets.push({name:asset.name,category:asset.category||'custom',base64:btoa(binary)});}
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`${project.name.replace(/[^a-z0-9-_ ]/gi,'').trim()||'ensamblaje'}.json`;a.click();URL.revokeObjectURL(url);
  }
  async importFile(file){
    if(!file.name.toLowerCase().endsWith('.stl')){window.TKDesignSystem?.toast?.('Selecciona un archivo STL válido.',{type:'warning'});return;}
    if(!this.currentProject){this.createProject();}
    const assetKey=crypto.randomUUID();await storeAsset(assetKey,file);
    const item={id:assetKey,name:file.name.replace(/\.stl$/i,''),category:'custom',description:'Modelo físico STL del ensamblaje.',format:'stl',file,size:file.size,source:'local'};
    this.currentProject.assets??=(this.currentProject.assetKey?[{key:this.currentProject.assetKey,name:this.currentProject.modelName||'Componente.stl'}]:[]);
    this.currentProject.assets.push({key:assetKey,name:file.name,category:'custom'});this.currentProject.updatedAt=Date.now();
    this.projects=this.projects.map(p=>p.id===this.currentProject.id?this.currentProject:p);writeProjects(this.projects);
    this.components.push(item);this.library.setComponents(this.components);this.library.render();this.renderHomeLibrary();await this.selectComponent(item);
    document.querySelector('#viewer-empty').hidden=true;document.querySelector('#scene-piece-count').textContent=this.viewer.count;
  }
  async selectComponent(item){
    this.selectedId=item.id;this.library.setSelected(item.id);this.properties.render(item);
    const inspector=document.querySelector('#properties-panel');inspector.hidden=false;this.root.classList.add('inspector-open');requestAnimationFrame(()=>this.viewer.sceneManager.resize());
    document.querySelector('#viewer-empty').hidden=true;document.querySelector('#active-model-label').textContent=item.name;
    document.querySelector('#viewer-loading').hidden=false;
    try{await this.viewer.load(item,this.currentProject?.placements?.find(p=>p.id===item.id));document.querySelector('#scene-status').textContent='Modelo cargado';}
    catch(error){console.error(error);window.TKDesignSystem?.toast?.('No se pudo cargar el modelo STL.',{type:'error'});document.querySelector('#scene-status').textContent='Error al cargar';}
    finally{document.querySelector('#viewer-loading').hidden=true;}
    document.querySelector('#scene-piece-count').textContent=this.viewer.count;
    if(this.currentProject)this.saveCurrentProject(false);
  }
}
