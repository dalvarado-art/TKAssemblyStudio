import * as THREE from 'three';
import { SceneManager } from './SceneManager.js';
import { ModelLoader } from './ModelLoader.js';
export class Viewer3D {
  constructor(container) {
    this.container=container; this.sceneManager=new SceneManager(container); this.loader=new ModelLoader(); this.currentObject=null; this.gridVisible=true;
    this.resizeObserver=new ResizeObserver(()=>this.sceneManager.resize()); this.resizeObserver.observe(container);
    this.sceneManager.renderer.setAnimationLoop(()=>{this.sceneManager.controls.update();this.sceneManager.renderer.render(this.sceneManager.scene,this.sceneManager.camera);});
  }
  async load(item) {
    const geometry=item.file?await this.loader.fromFile(item.file):await this.loader.fromUrl(item.model);
    geometry.computeVertexNormals(); geometry.computeBoundingBox();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x8fa8ff,metalness:.22,roughness:.48}));
    mesh.castShadow=true; mesh.receiveShadow=true;
    const box=new THREE.Box3().setFromObject(mesh), center=box.getCenter(new THREE.Vector3()), size=box.getSize(new THREE.Vector3());
    mesh.position.sub(center); mesh.scale.setScalar(120/(Math.max(size.x,size.y,size.z)||1));
    if(this.currentObject){this.sceneManager.scene.remove(this.currentObject);this.currentObject.geometry.dispose();this.currentObject.material.dispose();}
    this.currentObject=mesh; this.sceneManager.scene.add(mesh); this.sceneManager.frameObject(mesh); return mesh;
  }
  resetCamera(){this.currentObject?this.sceneManager.frameObject(this.currentObject):this.sceneManager.resetCamera();}
  toggleGrid(){this.gridVisible=!this.gridVisible;this.sceneManager.grid.visible=this.gridVisible;return this.gridVisible;}
}