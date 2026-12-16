// 3. BASE DE DATOS INDEXEDDB (CATÁLOGO Y MODELOS AUTOGUARDADOS)
    // =========================================================================
    const DB_NAME = 'TKAssemblyStudioDB_v1';
    const STORE_NAME = 'custom_parts';
    const MODELS_STORE = 'saved_models';

    export class CatalogDB {
      constructor() {
        this.db = null;
      }
      init() {
        return new Promise((resolve, reject) => {
          const req = indexedDB.open(DB_NAME, 2);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(MODELS_STORE)) {
              db.createObjectStore(MODELS_STORE, { keyPath: 'id' });
            }
          };
          req.onsuccess = (e) => { this.db = e.target.result; resolve(); };
          req.onerror = (e) => reject(e.target.error);
        });
      }
      async getAllParts() {
        return new Promise((resolve, reject) => {
          const tx = this.db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
      }
      async savePart(partObj) {
        return new Promise((resolve, reject) => {
          const tx = this.db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(partObj);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
      async deletePart(id) {
        return new Promise((resolve, reject) => {
          const tx = this.db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
      async getAllModels() {
        return new Promise((resolve, reject) => {
          const tx = this.db.transaction(MODELS_STORE, 'readonly');
          const req = tx.objectStore(MODELS_STORE).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
      }
      async getModel(id) {
        if (!this.db) return null;
        return new Promise((resolve, reject) => {
          const tx = this.db.transaction(MODELS_STORE, 'readonly');
          const req = tx.objectStore(MODELS_STORE).get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        });
      }
      async saveModel(modelObj) {
        return new Promise((resolve, reject) => {
          const tx = this.db.transaction(MODELS_STORE, 'readwrite');
          tx.objectStore(MODELS_STORE).put(modelObj);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
      async deleteModel(id) {
        return new Promise((resolve, reject) => {
          const tx = this.db.transaction(MODELS_STORE, 'readwrite');
          tx.objectStore(MODELS_STORE).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
    }

    export const db = new CatalogDB();

    // =========================================================================
