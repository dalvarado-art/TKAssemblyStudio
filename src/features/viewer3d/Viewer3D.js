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
    this.resizeObserver=new ResizeObserver(()=>this.sceneManager.resize());
    this.resizeObserver.observe(container);
    this.sceneManager.renderer.setAnimationLoop(()=>{
      this.sceneManager.controls.update();
      this.sceneManager.renderer.render(this.sceneManager.scene,this.sceneManager.camera);
    });
  }
  async load(item) {
    if(this.objects.has(item.id)) {
      this.currentObject=this.objects.get(item.id);
      this.frameAssembly();
      return this.currentObject;
    }
    const geometry=item.file?await this.loader.fromFile(item.file):await this.loader.fromUrl(item.model);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    const material=new THREE.MeshStandardMaterial({color:0x8fa8ff,metalness:.22,roughness:.48});
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=item.name;
    mesh.userData.componentId=item.id;
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    const box=new THREE.Box3().setFromObject(mesh);
    const center=box.getCenter(new THREE.Vector3());
    mesh.position.sub(center);
    const index=this.objects.size;
    const spacing=Math.max(box.getSize(new THREE.Vector3()).length()*1.35,45);
    mesh.position.x+=index===0?0:((index%2?1:-1)*Math.ceil(index/2)*spacing);
    this.assembly.add(mesh);
    this.objects.set(item.id,mesh);
    this.currentObject=mesh;
    this.frameAssembly();
    return mesh;
  }
  frameAssembly() {
    if(!this.objects.size){this.sceneManager.resetCamera();return;}
    const box=new THREE.Box3().setFromObject(this.assembly);
    const sphere=box.getBoundingSphere(new THREE.Sphere());
    const distance=Math.max(sphere.radius*2.8,110);
    this.sceneManager.camera.position.set(sphere.center.x+distance,sphere.center.y+distance*.75,sphere.center.z+distance);
    this.sceneManager.controls.target.copy(sphere.center);
    this.sceneManager.controls.update();
  }
  clear(){for(const mesh of this.objects.values()){mesh.geometry.dispose();mesh.material.dispose();}this.objects.clear();this.assembly.clear();this.currentObject=null;this.sceneManager.resetCamera();}
  resetCamera(){this.frameAssembly();}
  toggleGrid(){this.gridVisible=!this.gridVisible;this.sceneManager.grid.visible=this.gridVisible;return this.gridVisible;}
  get count(){return this.objects.size;}
}
