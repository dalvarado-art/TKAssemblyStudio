import * as THREE from 'three';
import { SceneManager } from './SceneManager.js';
import { ModelLoader } from './ModelLoader.js';

export class Viewer3D {
  constructor(container) {
    this.container=container;
    this.sceneManager=new SceneManager(container);
    this.loader=new ModelLoader();
    this.objects=new Map();
    this.currentObject=null;
    this.gridVisible=true;
    this.assembly=new THREE.Group();
    this.assembly.name='TK Assembly';
    this.sceneManager.scene.add(this.assembly);
    this.raycaster=new THREE.Raycaster();
    this.pointer=new THREE.Vector2();
    this.onTransformChange=null;
    this.sceneManager.transform.addEventListener('mouseUp',()=>this.onTransformChange?.(this.currentObject));
    this.onPointerDown=event=>this.handlePointerDown(event);
    this.sceneManager.renderer.domElement.addEventListener('pointerdown',this.onPointerDown);
    this.resizeObserver=new ResizeObserver(()=>this.sceneManager.resize());
    this.resizeObserver.observe(container);
    this.sceneManager.renderer.setAnimationLoop(()=>{
      this.sceneManager.controls.update();
      this.sceneManager.renderer.render(this.sceneManager.scene,this.sceneManager.camera);
    });
  }
  handlePointerDown(event){
    if(event.button!==0||this.sceneManager.transform.dragging)return;
    const rect=this.sceneManager.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((event.clientX-rect.left)/rect.width)*2-1,-((event.clientY-rect.top)/rect.height)*2+1);
    this.raycaster.setFromCamera(this.pointer,this.sceneManager.camera);
    const hits=this.raycaster.intersectObjects([...this.objects.values()],true);
    const selected=hits.length?hits[0].object:null;
    const root=selected?this.findComponentRoot(selected):null;
    this.selectObject(root);
  }
  findComponentRoot(object){
    let current=object;
    while(current.parent&&current.parent!==this.assembly)current=current.parent;
    return current.parent===this.assembly?current:null;
  }
  selectObject(object){
    this.currentObject=object||null;
    this.sceneManager.attach(this.currentObject);
    this.onSelectionChange?.(this.currentObject);
  }
  async load(item,placement=null) {
    if(this.objects.has(item.id)){
      this.selectObject(this.objects.get(item.id));this.frameAssembly();return this.currentObject;
    }
    const geometry=item.file?await this.loader.fromFile(item.file):await this.loader.fromUrl(item.model);
    geometry.computeVertexNormals();geometry.computeBoundingBox();
    const material=new THREE.MeshStandardMaterial({color:0x8fa8ff,metalness:.22,roughness:.48});
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=item.name;mesh.userData.componentId=item.id;mesh.castShadow=true;mesh.receiveShadow=true;
    const box=new THREE.Box3().setFromObject(mesh),center=box.getCenter(new THREE.Vector3());
    mesh.geometry.translate(-center.x,-center.y,-center.z);
    if(placement?.position)mesh.position.fromArray(placement.position);
    else {
      const index=this.objects.size;
      const spacing=Math.max(box.getSize(new THREE.Vector3()).length()*1.35,45);
      mesh.position.x=index===0?0:((index%2?1:-1)*Math.ceil(index/2)*spacing);
    }
    if(placement?.quaternion)mesh.quaternion.fromArray(placement.quaternion);
    if(placement?.scale)mesh.scale.fromArray(placement.scale);
    this.assembly.add(mesh);this.objects.set(item.id,mesh);this.selectObject(mesh);this.frameAssembly();
    return mesh;
  }
  getPlacements(){return [...this.objects.entries()].map(([id,mesh])=>({id,position:mesh.position.toArray(),quaternion:mesh.quaternion.toArray(),scale:mesh.scale.toArray()}));}
  removeComponent(id){const mesh=this.objects.get(id);if(!mesh)return false;if(this.currentObject===mesh)this.selectObject(null);this.assembly.remove(mesh);mesh.geometry.dispose();if(Array.isArray(mesh.material))mesh.material.forEach(material=>material.dispose());else mesh.material.dispose();this.objects.delete(id);this.onTransformChange?.(null);this.frameAssembly();return true;}
  setTransformMode(mode){this.sceneManager.setTransformMode(mode);}
  frameAssembly(){
    if(!this.objects.size){this.sceneManager.resetCamera();return;}
    this.sceneManager.frameObject(this.assembly);
  }
  clear(){
    this.sceneManager.attach(null);
    for(const mesh of this.objects.values()){mesh.geometry.dispose();mesh.material.dispose();}
    this.objects.clear();this.assembly.clear();this.currentObject=null;this.sceneManager.resetCamera();
  }
  zoom(factor){const camera=this.sceneManager.camera;camera.zoom=THREE.MathUtils.clamp(camera.zoom*factor,.08,8);camera.updateProjectionMatrix();this.sceneManager.controls.update();}
  resetCamera(){this.frameAssembly();}
  setView(view){this.sceneManager.setView(view);}
  toggleGrid(){this.gridVisible=!this.gridVisible;this.sceneManager.grid.visible=this.gridVisible;return this.gridVisible;}
  get count(){return this.objects.size;}
  dispose(){this.sceneManager.renderer.domElement.removeEventListener('pointerdown',this.onPointerDown);this.resizeObserver.disconnect();this.sceneManager.dispose();}
}