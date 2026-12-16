import * as THREE from 'three';

export const MATE_TYPES = Object.freeze({
  fastened: { label: 'Fija (Fastened)', dof: 0 },
  revolute: { label: 'Revolución (Revolute)', dof: 1 },
  slider: { label: 'Deslizante (Slider)', dof: 1 },
  cylindrical: { label: 'Cilíndrica (Cylindrical)', dof: 2 }
});

export function createMateRecord(type, instanceA, instanceB, params = {}) {
  if (!MATE_TYPES[type]) throw new Error('Tipo de Mate no compatible.');
  if (!instanceA?.uid || !instanceB?.uid || instanceA.uid === instanceB.uid) {
    throw new Error('Selecciona dos piezas diferentes.');
  }
  return {
    id: 'mate_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
    type,
    instanceAUid: instanceA.uid,
    instanceBUid: instanceB.uid,
    // Conector por defecto: origen local de cada instancia. La siguiente iteración
    // permitirá guardar conectores definidos sobre caras, agujeros y ejes.
    connectorA: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] },
    connectorB: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] },
    params: {
      angle: Number(params.angle) || 0,
      offset: Number(params.offset) || 0,
      enabled: true,
      flipPrimary: Boolean(params.flipPrimary),
      secondaryQuarter: Number(params.secondaryQuarter) || 0
    },
    createdAt: Date.now()
  };
}

function connectorMatrix(connector) {
  const position = new THREE.Vector3(...(connector?.position || [0, 0, 0]));
  const quaternion = new THREE.Quaternion(...(connector?.quaternion || [0, 0, 0, 1]));
  return new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, 1, 1));
}

function motionMatrix(type, params = {}) {
  const angle = THREE.MathUtils.degToRad(Number(params.angle) || 0);
  const offset = Number(params.offset) || 0;
  const rotation = new THREE.Matrix4().makeRotationZ(
    (type === 'revolute' || type === 'cylindrical' ? angle : 0) + (Number(params.secondaryQuarter) || 0) * Math.PI / 2
  );
  if (params.flipPrimary) rotation.multiply(new THREE.Matrix4().makeRotationX(Math.PI));
  const translation = new THREE.Matrix4().makeTranslation(
    0, 0, type === 'slider' || type === 'cylindrical' ? offset : 0
  );
  return translation.multiply(rotation);
}

// Resuelve la pose del segundo componente respecto al primero.
// El primer componente actúa como referencia (ground) de esta relación.
export function solveMatePose(THREERef, mate, instancesByUid) {
  if (!mate?.params?.enabled) return false;
  const anchor = instancesByUid.get(mate.instanceAUid);
  const moving = instancesByUid.get(mate.instanceBUid);
  if (!anchor?.mesh || !moving?.mesh) return false;

  anchor.mesh.updateMatrixWorld(true);
  const anchorConnector = connectorMatrix(mate.connectorA);
  const movingConnector = connectorMatrix(mate.connectorB);
  const desiredConnectorWorld = anchor.mesh.matrixWorld.clone()
    .multiply(anchorConnector)
    .multiply(motionMatrix(mate.type, mate.params));
  const desiredObjectWorld = desiredConnectorWorld.multiply(movingConnector.clone().invert());

  const position = new THREERef.Vector3();
  const quaternion = new THREERef.Quaternion();
  const scale = new THREERef.Vector3();
  desiredObjectWorld.decompose(position, quaternion, scale);
  moving.mesh.position.copy(position);
  moving.mesh.quaternion.copy(quaternion);
  moving.mesh.scale.copy(scale);
  moving.mesh.updateMatrixWorld(true);
  return true;
}

export function solveMateSet(THREERef, mates, instances) {
  const byUid = new Map(instances.map(instance => [instance.uid, instance]));
  // Varias pasadas permiten propagar la pose a través de cadenas sencillas.
  for (let pass = 0; pass < Math.max(1, mates.length); pass++) {
    let changed = false;
    for (const mate of mates) changed = solveMatePose(THREERef, mate, byUid) || changed;
    if (!changed) break;
  }
}
