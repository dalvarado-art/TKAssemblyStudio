import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
export class SceneManager {
  constructor(container) {
    this.container=container; this.scene=new THREE.Scene(); this.scene.background=new THREE.Color('#1b202a');
    this.camera=new THREE.PerspectiveCamera(42,1,.1,5000); this.camera.position.set(220,180,240);
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false}); this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    this.renderer.shadowMap.enabled=true; this.renderer.outputColorSpace=THREE.SRGBColorSpace; this.renderer.toneMapping=THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure=1.15;
    this.renderer.domElement.className='three-canvas'; container.prepend(this.renderer.domElement);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement); this.controls.enableDamping=true; this.controls.dampingFactor=.07; this.controls.minDistance=35; this.controls.maxDistance=1400;
    this.scene.add(new THREE.HemisphereLight(0xffffff,0x465064,2.1));
    const key=new THREE.DirectionalLight(0xffffff,2.4); key.position.set(160,240,180); key.castShadow=true; this.scene.add(key);
    const fill=new THREE.DirectionalLight(0x7898ff,1); fill.position.set(-160,40,-120); this.scene.add(fill);
    this.grid=new THREE.GridHelper(500,25,0x46536a,0x303949); this.grid.position.y=-.5; this.scene.add(this.grid);
    this.scene.add(new THREE.AxesHelper(65)); this.resize();
  }
  resize(){const w=Math.max(this.container.clientWidth,1),h=Math.max(this.container.clientHeight,1);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h,false);}
  frameObject(object){const box=new THREE.Box3().setFromObject(object),sphere=box.getBoundingSphere(new THREE.Sphere()),d=Math.max(sphere.radius*2.8,110);this.camera.position.set(d,d*.75,d);this.controls.target.copy(sphere.center);this.controls.update();}
  resetCamera(){this.camera.position.set(220,180,240);this.controls.target.set(0,0,0);this.controls.update();}
}