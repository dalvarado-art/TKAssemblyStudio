import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';

export class SceneManager {
  constructor(container) {
    this.container=container;
    this.scene=new THREE.Scene();
    this.scene.background=new THREE.Color('#1b202a');
    this.frustumSize=420;
    this.camera=new THREE.OrthographicCamera(-this.frustumSize/2,this.frustumSize/2,this.frustumSize/2,-this.frustumSize/2,.1,10000);
    this.camera.position.set(320,280,360);
    this.camera.lookAt(0,0,0);
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.15;
    this.renderer.domElement.className='three-canvas';
    container.prepend(this.renderer.domElement);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);
    this.controls.enableDamping=true;
    this.controls.dampingFactor=.075;
    this.controls.screenSpacePanning=true;
    this.controls.minZoom=.08;
    this.controls.maxZoom=8;
    this.controls.minDistance=20;
    this.controls.maxDistance=4000;
    this.scene.add(new THREE.HemisphereLight(0xffffff,0x465064,1.8));
    const key=new THREE.DirectionalLight(0xffffff,2.2);
    key.position.set(260,360,240);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
    this.scene.add(key);
    const fill=new THREE.DirectionalLight(0x7898ff,.85);fill.position.set(-260,100,-220);this.scene.add(fill);
    const rim=new THREE.DirectionalLight(0xffffff,.55);rim.position.set(0,220,-300);this.scene.add(rim);
    this.grid=new THREE.GridHelper(1000,50,0x64748b,0x344052);this.grid.position.y=-.5;this.scene.add(this.grid);
    this.axes=new THREE.AxesHelper(90);this.scene.add(this.axes);
    this.transform=new TransformControls(this.camera,this.renderer.domElement);
    this.transform.setMode('translate');
    this.transform.setSize(.85);
    this.transform.addEventListener('dragging-changed',event=>{this.controls.enabled=!event.value;});
    this.scene.add(this.transform.getHelper());
    this.resize();
  }
  resize(){
    const w=Math.max(this.container.clientWidth,1),h=Math.max(this.container.clientHeight,1);
    const aspect=w/h,half=this.frustumSize/2;
    this.camera.left=-half*aspect;this.camera.right=half*aspect;
    this.camera.top=half;this.camera.bottom=-half;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w,h,false);
  }
  setView(view='iso'){
    const target=this.controls.target.clone();
    const distance=650;
    const positions={iso:[1,.85,1],top:[0,1,0],front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0]};
    const direction=new THREE.Vector3(...(positions[view]||positions.iso)).normalize();
    this.camera.position.copy(target).addScaledVector(direction,distance);
    this.camera.up.set(0,1,0);
    if(view==='top')this.camera.up.set(0,0,-1);
    this.camera.lookAt(target);this.camera.updateProjectionMatrix();this.controls.target.copy(target);this.controls.update();
  }
  frameObject(object){
    const box=new THREE.Box3().setFromObject(object);
    if(box.isEmpty()){this.resetCamera();return;}
    const sphere=box.getBoundingSphere(new THREE.Sphere());
    this.controls.target.copy(sphere.center);
    const radius=Math.max(sphere.radius,25);
    this.frustumSize=Math.max(radius*3.2,150);
    this.resize();this.setView('iso');
  }
  resetCamera(){this.controls.target.set(0,0,0);this.frustumSize=420;this.resize();this.setView('iso');}
  setTransformMode(mode){if(['translate','rotate','scale'].includes(mode))this.transform.setMode(mode);}
  attach(object){if(object)this.transform.attach(object);else this.transform.detach();}
  dispose(){
    this.transform.dispose();this.controls.dispose();this.renderer.setAnimationLoop(null);
    this.renderer.dispose();this.resizeObserver?.disconnect();
  }
}