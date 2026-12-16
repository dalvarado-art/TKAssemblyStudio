import * as THREE from 'three';

export async function loadStlFile(url) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`No se pudo cargar ${url} (${res.status})`);
      return res.arrayBuffer();
    }

    // =========================================================================
    // 2. GENERADORES DE GEOMETRÍA REALISTA K'NEX Y PIEZAS PRECARGADAS
    // =========================================================================
    function buildExtrudedPart(shape, depth = 6.16) {
      const geom = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.18,
        bevelThickness: 0.18,
        curveSegments: 24
      });
      geom.translate(0, 0, -depth / 2);
      return geom;
    }

    export function createGreenConnectorGeometry() {
      const shape = new THREE.Shape();
      const rOuter = 10.2;
      const rHole = 3.28;
      shape.absarc(0, 0, rOuter, Math.PI, 0, true);
      shape.lineTo(rOuter, -3.2);
      shape.lineTo(-rOuter, -3.2);
      shape.closePath();

      const hole = new THREE.Path();
      hole.absarc(0, 0, rHole, 0, Math.PI * 2, false);
      shape.holes.push(hole);

      const base = buildExtrudedPart(shape, 6.16);
      const posAttr = base.attributes.position;
      const geometries = [base.toNonIndexed()];

      // 4 ranuras a 45° (180°, 135°, 90°, 45°)
      const angles = [Math.PI, (3 * Math.PI) / 4, Math.PI / 2, Math.PI / 4];
      angles.forEach(ang => {
        const arm1 = new THREE.BoxGeometry(8.6, 1.45, 6.16);
        arm1.translate(14.3, 2.35, 0);
        arm1.rotateZ(ang);

        const arm2 = new THREE.BoxGeometry(8.6, 1.45, 6.16);
        arm2.translate(14.3, -2.35, 0);
        arm2.rotateZ(ang);

        const tooth1 = new THREE.CylinderGeometry(0.75, 0.75, 6.16, 12);
        tooth1.rotateX(Math.PI / 2);
        tooth1.translate(14.8, 1.65, 0);
        tooth1.rotateZ(ang);

        const tooth2 = new THREE.CylinderGeometry(0.75, 0.75, 6.16, 12);
        tooth2.rotateX(Math.PI / 2);
        tooth2.translate(14.8, -1.65, 0);
        tooth2.rotateZ(ang);

        geometries.push(arm1.toNonIndexed(), arm2.toNonIndexed(), tooth1.toNonIndexed(), tooth2.toNonIndexed());
      });

      return mergeNonIndexedGeometries(geometries);
    }

    export function createGrey45ConnectorGeometry() {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, 9.6, (3 * Math.PI) / 4, -Math.PI / 4, true);
      shape.lineTo(-6.8, -6.8);
      shape.closePath();

      const hole = new THREE.Path();
      hole.absarc(0, 0, 3.28, 0, Math.PI * 2, false);
      shape.holes.push(hole);

      const geometries = [buildExtrudedPart(shape, 6.16).toNonIndexed()];
      const angles = [Math.PI, (3 * Math.PI) / 4];
      angles.forEach(ang => {
        const arm1 = new THREE.BoxGeometry(8.6, 1.45, 6.16);
        arm1.translate(14.3, 2.35, 0);
        arm1.rotateZ(ang);

        const arm2 = new THREE.BoxGeometry(8.6, 1.45, 6.16);
        arm2.translate(14.3, -2.35, 0);
        arm2.rotateZ(ang);

        const tooth1 = new THREE.CylinderGeometry(0.75, 0.75, 6.16, 12);
        tooth1.rotateX(Math.PI / 2);
        tooth1.translate(14.8, 1.65, 0);
        tooth1.rotateZ(ang);

        const tooth2 = new THREE.CylinderGeometry(0.75, 0.75, 6.16, 12);
        tooth2.rotateX(Math.PI / 2);
        tooth2.translate(14.8, -1.65, 0);
        tooth2.rotateZ(ang);

        geometries.push(arm1.toNonIndexed(), arm2.toNonIndexed(), tooth1.toNonIndexed(), tooth2.toNonIndexed());
      });
      return mergeNonIndexedGeometries(geometries);
    }

    function createSingleWayConnectorGeometry() {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, 8.8, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, 3.28, 0, Math.PI * 2, true);
      shape.holes.push(hole);

      const geometries = [buildExtrudedPart(shape, 6.16).toNonIndexed()];
      const arm1 = new THREE.BoxGeometry(8.6, 1.45, 6.16);
      arm1.translate(-14.3, 2.35, 0);
      const arm2 = new THREE.BoxGeometry(8.6, 1.45, 6.16);
      arm2.translate(-14.3, -2.35, 0);
      const tooth1 = new THREE.CylinderGeometry(0.75, 0.75, 6.16, 12);
      tooth1.rotateX(Math.PI / 2);
      tooth1.translate(-14.8, 1.65, 0);
      const tooth2 = new THREE.CylinderGeometry(0.75, 0.75, 6.16, 12);
      tooth2.rotateX(Math.PI / 2);
      tooth2.translate(-14.8, -1.65, 0);

      geometries.push(arm1.toNonIndexed(), arm2.toNonIndexed(), tooth1.toNonIndexed(), tooth2.toNonIndexed());
      return mergeNonIndexedGeometries(geometries);
    }

    export function createWhite8WayConnectorGeometry() {
      const shape = new THREE.Shape();
      const rOuter = 10.6;
      const rHole = 3.28;
      shape.absarc(0, 0, rOuter, 0, Math.PI * 2, false);

      const hole = new THREE.Path();
      hole.absarc(0, 0, rHole, 0, Math.PI * 2, true);
      shape.holes.push(hole);

      const geometries = [buildExtrudedPart(shape, 6.16).toNonIndexed()];
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const arm1 = new THREE.BoxGeometry(8.6, 1.45, 6.16);
        arm1.translate(14.3, 2.35, 0);
        arm1.rotateZ(ang);

        const arm2 = new THREE.BoxGeometry(8.6, 1.45, 6.16);
        arm2.translate(14.3, -2.35, 0);
        arm2.rotateZ(ang);

        const tooth1 = new THREE.CylinderGeometry(0.75, 0.75, 6.16, 12);
        tooth1.rotateX(Math.PI / 2);
        tooth1.translate(14.8, 1.65, 0);
        tooth1.rotateZ(ang);

        const tooth2 = new THREE.CylinderGeometry(0.75, 0.75, 6.16, 12);
        tooth2.rotateX(Math.PI / 2);
        tooth2.translate(14.8, -1.65, 0);
        tooth2.rotateZ(ang);

        geometries.push(arm1.toNonIndexed(), arm2.toNonIndexed(), tooth1.toNonIndexed(), tooth2.toNonIndexed());
      }
      return mergeNonIndexedGeometries(geometries);
    }

    export function createMediumGearGeometry() {
      const shape = new THREE.Shape();
      const numTeeth = 34;
      const rPitch = 28.5;
      const rOuter = 30.2;
      const rRoot = 26.6;
      const step = (Math.PI * 2) / numTeeth;

      for (let i = 0; i < numTeeth; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.22;
        const a2 = a0 + step * 0.34;
        const a3 = a0 + step * 0.66;
        const a4 = a0 + step * 0.78;
        if (i === 0) shape.moveTo(Math.cos(a0) * rRoot, Math.sin(a0) * rRoot);
        else shape.lineTo(Math.cos(a0) * rRoot, Math.sin(a0) * rRoot);
        shape.lineTo(Math.cos(a1) * rRoot, Math.sin(a1) * rRoot);
        shape.lineTo(Math.cos(a2) * rOuter, Math.sin(a2) * rOuter);
        shape.lineTo(Math.cos(a3) * rOuter, Math.sin(a3) * rOuter);
        shape.lineTo(Math.cos(a4) * rRoot, Math.sin(a4) * rRoot);
      }
      shape.closePath();

      // Agujero central para eje K'NEX
      const centerHole = new THREE.Path();
      centerHole.absarc(0, 0, 3.28, 0, Math.PI * 2, true);
      shape.holes.push(centerHole);

      // 6 ventanas radiales de aligeramiento
      for (let k = 0; k < 6; k++) {
        const ang0 = (k * Math.PI) / 3 + 0.14;
        const ang1 = ((k + 1) * Math.PI) / 3 - 0.14;
        const rIn = 8.5;
        const rOut = 21.5;
        const win = new THREE.Path();
        win.absarc(0, 0, rOut, ang0, ang1, false);
        win.absarc(0, 0, rIn, ang1, ang0, true);
        win.closePath();
        shape.holes.push(win);
      }

      const body = buildExtrudedPart(shape, 5.2).toNonIndexed();
      const hub = new THREE.CylinderGeometry(5.6, 5.6, 6.2, 24);
      hub.rotateX(Math.PI / 2);
      const hubHole = new THREE.CylinderGeometry(3.28, 3.28, 6.4, 24);
      hubHole.rotateX(Math.PI / 2);

      return mergeNonIndexedGeometries([body]);
    }

    export function createSmallGearGeometry() {
      const geometry = createMediumGearGeometry();
      geometry.scale(0.72, 0.72, 1);
      return geometry;
    }

    export function createBlueRodGeometry(length = 54) {
      const rShaft = 3.12;
      const rCollar = 3.6;
      const rNeck = 2.45;
      const half = length / 2;
      const pts = [
        new THREE.Vector2(0, -half),
        new THREE.Vector2(rCollar, -half),
        new THREE.Vector2(rCollar, -half + 1.8),
        new THREE.Vector2(rNeck, -half + 2.5),
        new THREE.Vector2(rNeck, -half + 4.1),
        new THREE.Vector2(rCollar, -half + 4.8),
        new THREE.Vector2(rCollar, -half + 6.2),
        new THREE.Vector2(rShaft, -half + 6.8),
        new THREE.Vector2(rShaft, half - 6.8),
        new THREE.Vector2(rCollar, half - 6.2),
        new THREE.Vector2(rCollar, half - 4.8),
        new THREE.Vector2(rNeck, half - 4.1),
        new THREE.Vector2(rNeck, half - 2.5),
        new THREE.Vector2(rCollar, half - 1.8),
        new THREE.Vector2(rCollar, half),
        new THREE.Vector2(0, half)
      ];
      const lathe = new THREE.LatheGeometry(pts, 20);
      lathe.rotateZ(Math.PI / 2);
      return lathe.toNonIndexed();
    }

    function mergeNonIndexedGeometries(geoms) {
      let totalVerts = 0;
      geoms.forEach(g => { totalVerts += g.attributes.position.count; });
      const positions = new Float32Array(totalVerts * 3);
      let offset = 0;
      geoms.forEach(g => {
        const arr = g.attributes.position.array;
        positions.set(arr, offset);
        offset += arr.length;
      });
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      return merged;
    }

// Procedural M3 Phillips screw. Axis is Y; dimensions are millimetres.
export function createM3PhillipsScrewGeometry(length = 5) {
  const pieces = []; const headRadius = 2.8, headHeight = 2.0, shaftRadius = 1.5;
  const shaft = new THREE.CylinderGeometry(shaftRadius, shaftRadius, length, 32); shaft.translate(0, -length / 2, 0); pieces.push({ geometry: shaft, materialIndex: 0 });
  const head = new THREE.CylinderGeometry(headRadius * 0.94, headRadius, headHeight, 40); head.translate(0, headHeight / 2, 0); pieces.push({ geometry: head, materialIndex: 0 });
  const usable = Math.max(0, length - 0.5), turns = Math.max(2, Math.floor(usable / 0.5));
  for (let i = 0; i < turns; i++) { const y = -0.25 - i * (usable / Math.max(1, turns - 1)); const ridge = new THREE.TorusGeometry(1.5, 0.10, 6, 24); ridge.rotateX(Math.PI / 2); ridge.translate(0, y, 0); pieces.push({ geometry: ridge, materialIndex: 0 }); }
  const depth = 0.045; const a = new THREE.BoxGeometry(2.05, depth, 0.42); a.translate(0, headHeight - depth / 2 + 0.005, 0); pieces.push({ geometry: a, materialIndex: 1 });
  const b = new THREE.BoxGeometry(0.42, depth, 2.05); b.translate(0, headHeight - depth / 2 + 0.005, 0); pieces.push({ geometry: b, materialIndex: 1 });
  let total = 0; const geoms = pieces.map(p => { const g = p.geometry.toNonIndexed(); total += g.attributes.position.count; return { geometry: g, materialIndex: p.materialIndex }; });
  const positions = new Float32Array(total * 3), groups = []; let offset = 0;
  for (const item of geoms) { const count = item.geometry.attributes.position.count; positions.set(item.geometry.attributes.position.array, offset * 3); groups.push({ start: offset, count, materialIndex: item.materialIndex }); offset += count; item.geometry.dispose(); }
  pieces.forEach(p => p.geometry.dispose()); const merged = new THREE.BufferGeometry(); merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  groups.forEach(g => merged.addGroup(g.start, g.count, g.materialIndex)); merged.computeVertexNormals(); return merged;
}