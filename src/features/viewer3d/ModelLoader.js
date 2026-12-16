import { STLLoader } from 'three/addons/loaders/STLLoader.js';
export class ModelLoader {
  constructor(){this.loader=new STLLoader();}
  fromFile(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>{try{resolve(this.loader.parse(reader.result));}catch(e){reject(e);}};reader.onerror=()=>reject(reader.error||new Error('No se pudo leer el archivo.'));reader.readAsArrayBuffer(file);});}
  fromUrl(url){return new Promise((resolve,reject)=>{if(!url)return reject(new Error('Falta la ruta del modelo STL.'));this.loader.load(url,resolve,undefined,reject);});}
}