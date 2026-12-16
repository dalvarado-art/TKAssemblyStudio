export function createKnexSnapSystem({
  THREE, state, dragState, flexEditor, scene, orbitControls, renderer, getActiveSelectionMembers,
  snapIndicatorRing, snapConnectorLine, getActiveCamera, setStatus, updateSceneNotesPositions,
  transformControls, pushHistorySnapshot, scheduleAutoSave, showToast, updateInspectorUI
}) {
    function autoDetectPortsFromGeometry(geom, part) {
      geom.computeBoundingBox();
      const bb = geom.boundingBox;
      const size = new THREE.Vector3();
      bb.getSize(size);
      const center = new THREE.Vector3();
      bb.getCenter(center);

      if (part.category === 'Ejes') {
        const axes = [
          { axis: 'x', len: size.x, min: bb.min.x, max: bb.max.x },
          { axis: 'y', len: size.y, min: bb.min.y, max: bb.max.y },
          { axis: 'z', len: size.z, min: bb.min.z, max: bb.max.z }
        ].sort((a, b) => b.len - a.len);
        const main = axes[0];
        const half = main.len / 2;
        const inset = Math.min(3.1, half * 0.45);
        const dirA = new THREE.Vector3(); dirA[main.axis] = 1;
        const dirB = new THREE.Vector3(); dirB[main.axis] = -1;
        const posA = dirA.clone().multiplyScalar(half - inset);
        const posB = dirB.clone().multiplyScalar(half - inset);
        const forceFitGrooveInset = Math.min(7.5, half * 0.3);
        const forceFitHalfLength = Math.max(2, half - forceFitGrooveInset);
        const forceFitUpperInset = Math.min(4, half * 0.18);
        return [
          { type: 'slot', pos: posA.toArray(), dir: dirA.toArray() },
          { type: 'slot', pos: posB.toArray(), dir: dirB.toArray() },
          {
            type: 'clip', pos: [0, 0, 0], dir: [0, 1, 0], axisDir: dirA.toArray(),
            halfLength: Math.max(2, half - 4),
            endHalfLength: half,
            forceFitHalfLength,
            forceFitMinOffset: -forceFitHalfLength,
            forceFitMaxOffset: Math.max(1, forceFitHalfLength - forceFitUpperInset)
          }
        ];
      }
      if (part.kit === 'kid-knex' && part.category === 'Conectores' && part.id !== 'kid_knex_connector_green') {
        const thicknessAxis = ['x', 'y', 'z'].sort((a, b) => size[a] - size[b])[0];
        const halfThickness = size[thicknessAxis] / 2;
        const blindDepth = Math.min(Number(part.blindHoleDepth) || 2.5, halfThickness * 0.55);
        const inset = Math.max(0, halfThickness - blindDepth);
        const positiveDir = new THREE.Vector3();
        positiveDir[thicknessAxis] = 1;
        const negativeDir = positiveDir.clone().negate();
        return [
          { type: 'blindHole', pos: center.clone().addScaledVector(positiveDir, inset).toArray(), dir: positiveDir.toArray() },
          { type: 'blindHole', pos: center.clone().addScaledVector(negativeDir, inset).toArray(), dir: negativeDir.toArray() }
        ];
      }
      return [
        { type: 'hole', pos: [0, 0, 0], dir: [0, 1, 0] }
      ];
    }
    function createFlexibleRodBaseGeometry(sourceGeometry) {
      sourceGeometry.computeBoundingBox();
      const box = sourceGeometry.boundingBox;
      const size = new THREE.Vector3();
      box.getSize(size);
      const axis = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
      const attr = sourceGeometry.attributes.position;
      const vertices = [];
      const index = sourceGeometry.index;
      const vertexCount = index ? index.count : attr.count;
      const maxAxialStep = 2.5;
      const appendTriangle = (a, b, c) => {
        vertices.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      };
      const interpolate = (a, b, c, i, j, steps) => new THREE.Vector3(
        a.x + ((b.x - a.x) * i + (c.x - a.x) * j) / steps,
        a.y + ((b.y - a.y) * i + (c.y - a.y) * j) / steps,
        a.z + ((b.z - a.z) * i + (c.z - a.z) * j) / steps
      );

      for (let face = 0; face < vertexCount; face += 3) {
        const ia = index ? index.getX(face) : face;
        const ib = index ? index.getX(face + 1) : face + 1;
        const ic = index ? index.getX(face + 2) : face + 2;
        const a = new THREE.Vector3(attr.getX(ia), attr.getY(ia), attr.getZ(ia));
        const b = new THREE.Vector3(attr.getX(ib), attr.getY(ib), attr.getZ(ib));
        const c = new THREE.Vector3(attr.getX(ic), attr.getY(ic), attr.getZ(ic));
        const axialSpan = Math.max(
          Math.abs(a.getComponent(axis) - b.getComponent(axis)),
          Math.abs(b.getComponent(axis) - c.getComponent(axis)),
          Math.abs(c.getComponent(axis) - a.getComponent(axis))
        );
        const steps = Math.min(24, Math.max(1, Math.ceil(axialSpan / maxAxialStep)));
        for (let i = 0; i < steps; i++) {
          for (let j = 0; j < steps - i; j++) {
            const p00 = interpolate(a, b, c, i, j, steps);
            const p10 = interpolate(a, b, c, i + 1, j, steps);
            const p01 = interpolate(a, b, c, i, j + 1, steps);
            appendTriangle(p00, p10, p01);
            if (j < steps - i - 1) {
              const p11 = interpolate(a, b, c, i + 1, j + 1, steps);
              appendTriangle(p10, p11, p01);
            }
          }
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      return geometry;
    }

    function normalizeFlexibleBends(opts = {}) {
      const isValidBend = bend => Array.isArray(bend) && bend.length === 3 && bend.every(Number.isFinite);
      if (Array.isArray(opts.flexBends) && opts.flexBends.length === 3 && opts.flexBends.every(isValidBend)) {
        return opts.flexBends.map(bend => bend.slice());
      }
      const legacyCenterBend = isValidBend(opts.flexBend) ? opts.flexBend.slice() : [0, 0, 0];
      return [[0, 0, 0], legacyCenterBend, [0, 0, 0]];
    }

    function normalizeFlexibleCurveBends(value) {
      const bend = Array.isArray(value) && value.length === 3
        ? value
        : Array.isArray(value) && value.length > 0 && Array.isArray(value[0]) ? value[0] : null;
      return Array.isArray(bend) && bend.length === 3 && bend.every(Number.isFinite)
        ? bend.slice()
        : [0, 0, 0];
    }

    function getFlexibleEndpoints(inst) {
      const geom = inst.flexBaseGeometry;
      geom.computeBoundingBox();
      const box = geom.boundingBox;
      const axis = inst.flexAxisIndex;
      const center = box.getCenter(new THREE.Vector3());
      const endpoints = [center.clone(), center.clone()];
      const bounds = [box.min.getComponent(axis), box.max.getComponent(axis)];
      endpoints[0].setComponent(axis, bounds[0]);
      endpoints[1].setComponent(axis, bounds[1]);
      const anchoredEnds = [false, false];
      const part = state.partsCatalog.find(item => item.id === inst.partId);
      const endPorts = [0, 1].map(endIndex => (part?.ports || [])
        .filter(port => port.type === 'slot')
        .sort((a, b) => Math.abs(a.pos[axis] - bounds[endIndex]) - Math.abs(b.pos[axis] - bounds[endIndex]))[0]);
      (inst.flexAnchors || []).forEach((anchor, endIndex) => {
        if (!anchor) return;
        const support = state.sceneInstances.find(item => item.uid === anchor.instanceUid);
        if (!support || !support.mesh || support.isFlexible) return;
        const port = getInstanceWorldPorts(support).find(item => item.index === anchor.portIndex);
        if (!port) return;
        anchoredEnds[endIndex] = true;
        const inset = endPorts[endIndex] ? Math.abs(endPorts[endIndex].pos[axis] - bounds[endIndex]) : 0;
        const endpointWorld = port.worldPos.clone().addScaledVector(port.worldDir, -inset);
        endpoints[endIndex].copy(inst.mesh.worldToLocal(endpointWorld));
      });
      const bend = new THREE.Vector3(...(inst.flexCurveBends || [0, 0, 0]));
      if (bend.lengthSq() > 0.0001) {
        const chord = endpoints[1].clone().sub(endpoints[0]);
        const chordLength = chord.length();
        const rodLength = Math.max(bounds[1] - bounds[0], 0.001);
        const bendHeight = Math.min(bend.length(), rodLength * 0.46);
        const halfArc = rodLength * 0.46;
        const inset = halfArc - Math.sqrt(Math.max(0, halfArc * halfArc - bendHeight * bendHeight));
        if (chordLength > 0.001 && inset > 0) {
          chord.normalize();
          if (!anchoredEnds[0]) endpoints[0].addScaledVector(chord, inset);
          if (!anchoredEnds[1]) endpoints[1].addScaledVector(chord, -inset);
        }
      }
      return endpoints;
    }

    function getFlexibleAutoSag(inst, start, end) {
      if (inst.flexIgnoreAutoSag) return new THREE.Vector3();
      const bothEndsSupported = inst.flexAnchors?.length === 2 && inst.flexAnchors.every(anchor => {
        if (!anchor) return false;
        const support = state.sceneInstances.find(item => item.uid === anchor.instanceUid);
        return Boolean(support?.mesh && !support.isFlexible && getInstanceWorldPorts(support).some(port => port.index === anchor.portIndex));
      });
      if (!bothEndsSupported) return new THREE.Vector3();

      const axis = inst.flexAxisIndex;
      const box = inst.flexBaseGeometry.boundingBox;
      const rodLength = box.max.getComponent(axis) - box.min.getComponent(axis);
      const chord = end.clone().sub(start);
      const chordLength = chord.length();
      if (chordLength <= 0.001 || chordLength >= rodLength) return new THREE.Vector3();

      const sag = Math.sqrt((3 * chordLength * (rodLength - chordLength)) / 8);
      const localDown = new THREE.Vector3(0, -1, 0).applyQuaternion(inst.mesh.quaternion.clone().invert());
      const chordDirection = chord.normalize();
      const bendDirection = localDown.addScaledVector(chordDirection, -localDown.dot(chordDirection));
      if (bendDirection.lengthSq() < 0.0001) {
        const perpendicular = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]
          .sort((a, b) => Math.abs(a.dot(chordDirection)) - Math.abs(b.dot(chordDirection)))[0];
        bendDirection.copy(perpendicular);
        bendDirection.addScaledVector(chordDirection, -bendDirection.dot(chordDirection));
      }
      return bendDirection.lengthSq() > 0.0001
        ? bendDirection.normalize().multiplyScalar(Math.min(sag, rodLength * 0.18))
        : new THREE.Vector3();
    }

    function getFlexibleEndpointDirections(inst) {
      const axis = new THREE.Vector3().setComponent(inst.flexAxisIndex, 1);
      const directions = [axis.clone(), axis.clone().negate()];
      inst.mesh.updateMatrixWorld(true);
      (inst.flexAnchors || []).forEach((anchor, endIndex) => {
        if (!anchor) return;
        const support = state.sceneInstances.find(item => item.uid === anchor.instanceUid);
        if (!support?.mesh || support.isFlexible) return;
        const port = getInstanceWorldPorts(support).find(item => item.index === anchor.portIndex);
        if (!port) return;
        directions[endIndex] = port.worldDir.clone()
          .transformDirection(inst.mesh.matrixWorld.clone().invert())
          .normalize();
      });
      return directions;
    }

    function createFlexibleCurveInfo(inst) {
      const endpoints = getFlexibleEndpoints(inst);
      const [start, end] = endpoints;
      const box = inst.flexBaseGeometry.boundingBox;
      const axis = inst.flexAxisIndex;
      const rodLength = Math.max(box.max.getComponent(axis) - box.min.getComponent(axis), 0.001);
      const endpointsCenter = start.clone().add(end).multiplyScalar(0.5);
      const baseCenter = endpointsCenter.clone().add(getFlexibleAutoSag(inst, start, end));
      const center = baseCenter.clone().add(new THREE.Vector3(...(inst.flexCurveBends || [0, 0, 0])));
      // El punto draggable representa el centro real del arco. En una curva cuadrática,
      // el punto de control está al doble del desplazamiento del punto medio.
      const quadraticControl = center.clone().multiplyScalar(2).sub(endpointsCenter);
      const curve = new THREE.QuadraticBezierCurve3(start, quadraticControl, end);
      return {
        endpoints,
        curve,
        controlPoints: [center],
        baseControlPoints: [baseCenter],
      };
    }

    function sampleFlexibleCurve(info, axialFraction) {
      const u = THREE.MathUtils.clamp(axialFraction, 0, 1);
      return {
        point: info.curve.getPoint(u),
        tangent: info.curve.getTangent(u).normalize()
      };
    }

    function getFlexibleLocalFrame(inst, localPoint) {
      const geom = inst.flexBaseGeometry;
      geom.computeBoundingBox();
      const box = geom.boundingBox;
      const axis = inst.flexAxisIndex;
      const baseStart = box.min.getComponent(axis);
      const baseEnd = box.max.getComponent(axis);
      const length = Math.max(baseEnd - baseStart, 0.001);
      const curveInfo = createFlexibleCurveInfo(inst);
      const u = THREE.MathUtils.clamp((localPoint.getComponent(axis) - baseStart) / length, 0, 1);
      const sample = sampleFlexibleCurve(curveInfo, u);
      const baseCenter = box.getCenter(new THREE.Vector3());
      baseCenter.setComponent(axis, THREE.MathUtils.lerp(baseStart, baseEnd, u));
      const axisDirection = new THREE.Vector3().setComponent(axis, 1);
      const rotation = new THREE.Quaternion().setFromUnitVectors(axisDirection, sample.tangent);
      const position = sample.point.add(localPoint.clone().sub(baseCenter).applyQuaternion(rotation));
      return { position, rotation };
    }

    function deformFlexibleInstance(inst, updateEdges = true) {
      if (!inst?.isFlexible || !inst.mesh || !inst.flexBaseGeometry) return;
      const base = inst.flexBaseGeometry;
      base.computeBoundingBox();
      const box = base.boundingBox;
      const axis = inst.flexAxisIndex;
      const start = box.min.getComponent(axis);
      const end = box.max.getComponent(axis);
      const length = Math.max(end - start, 0.001);
      const axisDir = new THREE.Vector3(); axisDir.setComponent(axis, 1);
      const curveInfo = createFlexibleCurveInfo(inst);
      const src = base.attributes.position;
      const dstGeometry = inst.mesh.geometry;
      const dst = dstGeometry.attributes.position;
      const transforms = new Map();
      for (let i = 0; i < src.count; i++) {
        const original = new THREE.Vector3(src.getX(i), src.getY(i), src.getZ(i));
        const u = THREE.MathUtils.clamp((original.getComponent(axis) - start) / length, 0, 1);
        const key = Math.round(u * 10000);
        let transform = transforms.get(key);
        if (!transform) {
          const baseCenter = box.getCenter(new THREE.Vector3());
          baseCenter.setComponent(axis, THREE.MathUtils.lerp(start, end, u));
          const sample = sampleFlexibleCurve(curveInfo, u);
          const rotation = new THREE.Quaternion().setFromUnitVectors(axisDir, sample.tangent);
          const bentCenter = sample.point;
          transform = { baseCenter, bentCenter, rotation };
          transforms.set(key, transform);
        }
        const bent = original.sub(transform.baseCenter).applyQuaternion(transform.rotation).add(transform.bentCenter);
        dst.setXYZ(i, bent.x, bent.y, bent.z);
      }
      dst.needsUpdate = true;
      dstGeometry.computeVertexNormals();
      dstGeometry.computeBoundingBox();
      dstGeometry.computeBoundingSphere();
      const edges = inst.mesh.getObjectByName('partEdges');
      if (edges) {
        if (updateEdges) {
          edges.geometry.dispose();
          edges.geometry = new THREE.EdgesGeometry(dstGeometry, 32);
          edges.visible = document.getElementById('chkLayerEdges')?.checked ?? true;
          inst.flexEdgesDirty = false;
        } else {
          edges.visible = false;
          inst.flexEdgesDirty = true;
        }
      }
      updateFlexibleHandles(inst);
      inst.flexLastEndpoints = getFlexibleEndpoints(inst).map(point => point.clone());
      inst.flexLastEndpointDirections = getFlexibleEndpointDirections(inst).map(direction => direction.clone());
    }

    function refreshFlexibleInstanceEdges(inst) {
      if (!inst?.isFlexible || !inst.flexEdgesDirty) return;
      const edges = inst.mesh.getObjectByName('partEdges');
      if (!edges) return;
      edges.geometry.dispose();
      edges.geometry = new THREE.EdgesGeometry(inst.mesh.geometry, 32);
      edges.visible = document.getElementById('chkLayerEdges')?.checked ?? true;
      inst.flexEdgesDirty = false;
    }

    function refreshAllFlexibleInstanceEdges() {
      state.sceneInstances.forEach(refreshFlexibleInstanceEdges);
    }

    function updateAnchoredFlexibleRods() {
      if (!state.anchoredFlexibleRodsDirty) return;
      state.anchoredFlexibleRodsDirty = false;
      state.sceneInstances.forEach(inst => {
        if (!inst.isFlexible || !inst.flexAnchors?.some(Boolean)) return;
        const endpoints = getFlexibleEndpoints(inst);
        const directions = getFlexibleEndpointDirections(inst);
        const changed = !inst.flexLastEndpoints || endpoints.some((point, index) => point.distanceTo(inst.flexLastEndpoints[index]) > 0.02) ||
          !inst.flexLastEndpointDirections || directions.some((direction, index) => direction.dot(inst.flexLastEndpointDirections[index]) < 0.9999);
        if (changed) deformFlexibleInstance(inst, !(dragState.isDragging || transformControls.dragging));
      });
    }

    function setHingeAngle(inst, angleDeg) {
      if (!inst?.isHinge || !inst.hingeJoint) return;
      state.anchoredFlexibleRodsDirty = true;
      captureHingeConnections(inst);
      inst.hingeAngle = THREE.MathUtils.clamp(Number(angleDeg) || 0, -110, 110);
      inst.hingeJoint.rotation.y = THREE.MathUtils.degToRad(inst.hingeAngle);
      inst.mesh.userData.hingeAngle = inst.hingeAngle;
      updateHingeAttachments(inst);
      const slider = document.getElementById('hingeAngleSlider');
      const label = document.getElementById('hingeAngleLabel');
      const quickSlider = document.getElementById('qpHingeAngleSlider');
      const quickLabel = document.getElementById('qpHingeAngleLabel');
      if (state.selectedInstance === inst) {
        if (slider) slider.value = String(Math.round(inst.hingeAngle));
        if (label) label.textContent = `${Math.round(inst.hingeAngle)}°`;
        if (quickSlider) quickSlider.value = String(Math.round(inst.hingeAngle));
        if (quickLabel) quickLabel.textContent = `${Math.round(inst.hingeAngle)}°`;
      }
      updateSceneNotesPositions();
    }

    function getHingeAnchorObject(inst, side) {
      return side === 'moving' ? inst?.hingeJoint : inst?.mesh;
    }

    function updateHingeAttachments(inst) {
      if (!inst?.isHinge || !Array.isArray(inst.hingeAttachments)) return;
      state.anchoredFlexibleRodsDirty = true;
      inst.mesh.updateMatrixWorld(true);
      inst.hingeAttachments = inst.hingeAttachments.filter(attachment => {
        const attached = state.sceneInstances.find(item => item.uid === attachment.attachedUid);
        const anchor = getHingeAnchorObject(inst, attachment.side);
        if (!attached?.mesh || !anchor || !Array.isArray(attachment.relativeMatrix) ||
            attachment.relativeMatrix.length !== 16 || !attachment.relativeMatrix.every(Number.isFinite)) return false;
        anchor.updateWorldMatrix(true, false);
        const relative = new THREE.Matrix4().fromArray(attachment.relativeMatrix);
        const world = anchor.matrixWorld.clone().multiply(relative);
        world.decompose(attached.mesh.position, attached.mesh.quaternion, attached.mesh.scale);
        attached.mesh.updateMatrixWorld(true);
        return true;
      });
    }

    function registerHingeAttachment(connection) {
      const hinge = state.sceneInstances.find(inst => inst.uid === connection.hingeUid && inst.isHinge);
      const attached = state.sceneInstances.find(inst => inst.uid === connection.attachedUid);
      const anchor = getHingeAnchorObject(hinge, connection.side);
      if (!hinge || !attached?.mesh || !anchor) return false;
      const hingePort = getInstanceWorldPorts(hinge).find(port => port.index === connection.hingePortIndex);
      const attachedPort = getInstanceWorldPorts(attached).find(port => port.index === connection.attachedPortIndex);
      if (!hingePort || !attachedPort) return false;
      state.sceneInstances.forEach(inst => {
        if (inst.isHinge) inst.hingeAttachments = (inst.hingeAttachments || []).filter(item => item.attachedUid !== attached.uid);
      });
      hinge.mesh.updateMatrixWorld(true);
      anchor.updateWorldMatrix(true, false);
      attached.mesh.updateMatrixWorld(true);
      const relativeMatrix = anchor.matrixWorld.clone().invert().multiply(attached.mesh.matrixWorld);
      hinge.hingeAttachments.push({
        hingePortIndex: connection.hingePortIndex,
        attachedUid: attached.uid,
        attachedPortIndex: connection.attachedPortIndex,
        side: connection.side,
        relativeMatrix: relativeMatrix.toArray()
      });
      updateHingeAttachments(hinge);
      return true;
    }

    function captureHingeConnections(hinge) {
      if (!hinge?.isHinge || hinge.hingeConnectionsCaptured) return;
      const hingePorts = getInstanceWorldPorts(hinge).filter(port => ['fixed', 'moving'].includes(port.raw.hingeSide));
      state.sceneInstances.forEach(attached => {
        if (attached === hinge || !attached.mesh?.visible || hinge.hingeAttachments.some(item => item.attachedUid === attached.uid)) return;
        const attachedPorts = getInstanceWorldPorts(attached);
        for (const hingePort of hingePorts) {
          const attachedPort = attachedPorts.find(port => arePortsConnected(hingePort, port));
          if (!attachedPort) continue;
          registerHingeAttachment({
            hingeUid: hinge.uid,
            hingePortIndex: hingePort.index,
            side: hingePort.raw.hingeSide,
            attachedUid: attached.uid,
            attachedPortIndex: attachedPort.index
          });
          break;
        }
      });
      hinge.hingeConnectionsCaptured = true;
    }

    function updateHingeAttachmentsForMoved(instances) {
      state.anchoredFlexibleRodsDirty = true;
      instances.filter(inst => inst?.isHinge).forEach(updateHingeAttachments);
    }

    function releaseHingeAttachmentsForMoved(instances, detachAcrossBoundary = false) {
      const moved = new Set(instances);
      state.sceneInstances.forEach(hinge => {
        if (!hinge.isHinge || !Array.isArray(hinge.hingeAttachments)) return;
        hinge.hingeAttachments = hinge.hingeAttachments.filter(attachment => {
          const attached = state.sceneInstances.find(item => item.uid === attachment.attachedUid);
          const hingeMoved = moved.has(hinge);
          const attachedMoved = moved.has(attached);
          return detachAcrossBoundary ? hingeMoved === attachedMoved : hingeMoved || !attachedMoved;
        });
      });
    }

    function getInstanceWorldPorts(inst) {
      const part = state.partsCatalog.find(p => p.id === inst.partId);
      if (!part || !part.ports) return [];
      inst.mesh.updateMatrixWorld(true);
      return part.ports.map((p, index) => {
        const localPos = new THREE.Vector3(...p.pos);
        const localDir = new THREE.Vector3(...p.dir);
        let localAxisDir = p.axisDir ? new THREE.Vector3(...p.axisDir) : null;
        if (inst.isFlexible) {
          const frame = getFlexibleLocalFrame(inst, localPos);
          localPos.copy(frame.position);
          localDir.applyQuaternion(frame.rotation);
          if (localAxisDir) localAxisDir.applyQuaternion(frame.rotation);
        } else if (inst.isHinge && p.hingeSide === 'moving' && inst.hingeJoint) {
          inst.hingeJoint.updateMatrix();
          localPos.sub(inst.hingeJoint.position).applyMatrix4(inst.hingeJoint.matrix);
          localDir.applyQuaternion(inst.hingeJoint.quaternion);
          if (localAxisDir) localAxisDir.applyQuaternion(inst.hingeJoint.quaternion);
        }
        const worldPos = localPos.applyMatrix4(inst.mesh.matrixWorld);
        const worldDir = localDir.transformDirection(inst.mesh.matrixWorld).normalize();
        const out = { type: p.type, worldPos, worldDir, index, inst, raw: p, endHalfLength: p.endHalfLength || p.halfLength || 18 };
        if (localAxisDir) {
          out.worldAxisDir = localAxisDir.transformDirection(inst.mesh.matrixWorld).normalize();
          out.halfLength = p.halfLength || 18;
          out.forceFitHalfLength = p.forceFitHalfLength || out.halfLength;
          out.forceFitMinOffset = p.forceFitMinOffset ?? -out.forceFitHalfLength;
          out.forceFitMaxOffset = p.forceFitMaxOffset ?? out.forceFitHalfLength;
        }
        return out;
      });
    }

    function arePortsConnected(pa, pb, maxDistance = 4) {
      const slotPair = pa.type === 'slot' && pb.type === 'slot';
      const clipHolePair = (pa.type === 'clip' && pb.type === 'hole') || (pa.type === 'hole' && pb.type === 'clip');
      const clipBlindHolePair = (pa.type === 'clip' && pb.type === 'blindHole') || (pa.type === 'blindHole' && pb.type === 'clip');
      const slotBlindHolePair = (pa.type === 'slot' && pb.type === 'blindHole') || (pa.type === 'blindHole' && pb.type === 'slot');
      const clipSlotPair = (pa.type === 'clip' && pb.type === 'slot') || (pa.type === 'slot' && pb.type === 'clip');
      if (!slotPair && !clipHolePair && !clipBlindHolePair && !slotBlindHolePair && !clipSlotPair) return false;
      if (slotPair) return pa.worldPos.distanceTo(pb.worldPos) <= maxDistance && pa.worldDir.dot(pb.worldDir) <= -0.75;
      if (slotBlindHolePair) {
        const axisPort = pa.type === 'slot' ? pa : pb;
        const holePort = pa.type === 'blindHole' ? pa : pb;
        const axisPart = state.partsCatalog.find(part => part.id === axisPort.inst?.partId);
        const connectorPart = state.partsCatalog.find(part => part.id === holePort.inst?.partId);
        return axisPart?.kit === 'kid-knex' && axisPart.category === 'Ejes' &&
          connectorPart?.kit === 'kid-knex' && connectorPart.category === 'Conectores' &&
          connectorPart.id !== 'kid_knex_connector_green' &&
          axisPort.worldPos.distanceTo(holePort.worldPos) <= maxDistance &&
          Math.abs(axisPort.worldDir.dot(holePort.worldDir)) >= 0.85;
      }
      const rod = pa.type === 'clip' ? pa : pb;
      const axisDirection = (rod.worldAxisDir || rod.worldDir).clone().normalize();
      if (clipSlotPair) {
        const connectorSlot = pa.type === 'slot' ? pa : pb;
        const axisPart = state.partsCatalog.find(part => part.id === rod.inst?.partId);
        const connectorPart = state.partsCatalog.find(part => part.id === connectorSlot.inst?.partId);
        if (axisPart?.category !== 'Ejes' || axisPart.allowsForceFit === false || connectorPart?.category !== 'Conectores') return false;
        if (Math.abs(axisDirection.dot(connectorSlot.worldDir)) > 0.4) return false;
        const betweenPorts = connectorSlot.worldPos.clone().sub(rod.worldPos);
        const axialOffset = betweenPorts.dot(axisDirection);
        const axialDistance = Math.abs(axialOffset);
        const radialDistance = Math.sqrt(Math.max(0, betweenPorts.lengthSq() - axialDistance * axialDistance));
        return radialDistance <= maxDistance && axialOffset >= rod.forceFitMinOffset && axialOffset <= rod.forceFitMaxOffset;
      }
      const hole = pa.type === 'hole' || pa.type === 'blindHole' ? pa : pb;
      if (Math.abs(axisDirection.dot(hole.worldDir)) < 0.85) return false;
      if (clipBlindHolePair) {
        const sign = axisDirection.dot(hole.worldDir) >= 0 ? 1 : -1;
        const rodTip = rod.worldPos.clone().addScaledVector(axisDirection, -sign * (rod.endHalfLength || rod.halfLength || 18));
        return rodTip.distanceTo(hole.worldPos) <= maxDistance;
      }
      const betweenPorts = hole.worldPos.clone().sub(rod.worldPos);
      const axialDistance = Math.abs(betweenPorts.dot(axisDirection));
      const radialDistance = Math.sqrt(Math.max(0, betweenPorts.lengthSq() - axialDistance * axialDistance));
      return radialDistance <= maxDistance && axialDistance <= (rod.halfLength || 18) + maxDistance;
    }


    function evaluateAndApplyKnexSnap(movingInst, rawTargetPos) {
      snapIndicatorRing.visible = false;
      snapConnectorLine.visible = false;
      if (dragState.instance === movingInst) dragState.pendingFlexConnection = null;
      if (!state.portSnapEnabled) return rawTargetPos;

      const movingMembers = new Set(dragState.isDragging && dragState.members.length
        ? dragState.members
        : getActiveSelectionMembers());
      if (movingMembers.size === 0) movingMembers.add(movingInst);

      const originalPos = movingInst.mesh.position.clone();
      movingInst.mesh.position.copy(rawTargetPos);
      const movingPorts = getInstanceWorldPorts(movingInst);
      movingInst.mesh.position.copy(originalPos);

      const targetPorts = [];
      state.sceneInstances.forEach(other => {
        if (movingMembers.has(other) || !other.mesh.visible) return;
        targetPorts.push(...getInstanceWorldPorts(other));
      });

      let bestSlotCandidate = null;
      let bestOtherCandidate = null;

      for (const mp of movingPorts) {
        for (const tp of targetPorts) {
          // 1) Ranura con Ranura (Eje <-> Conector)
          if (mp.type === 'slot' && tp.type === 'slot') {
            const dist = mp.worldPos.distanceTo(tp.worldPos);
            if (dist < 11.5) {
              const targetDir = tp.worldDir.clone().negate();
              const rotQuat = new THREE.Quaternion().setFromUnitVectors(mp.worldDir, targetDir);
              const rotatedLocalOffset = mp.worldPos.clone().sub(rawTargetPos).applyQuaternion(rotQuat);
              const snappedPos = tp.worldPos.clone().sub(rotatedLocalOffset);
              const score = dist;
              if (!bestSlotCandidate || score < bestSlotCandidate.score) {
                bestSlotCandidate = { score, snappedPos, rotQuat, anchorPos: tp.worldPos.clone(), label: 'Conexión Directa (Ranura)', movingPort: mp, targetPort: tp };
              }
            }
          }
          // 1b) Extremo del eje dentro de un agujero ciego Kid K'NEX.
          else if ((mp.type === 'slot' && tp.type === 'blindHole') || (mp.type === 'blindHole' && tp.type === 'slot')) {
            const axisEndPort = mp.type === 'slot' ? mp : tp;
            const blindHolePort = mp.type === 'blindHole' ? mp : tp;
            const axisPart = state.partsCatalog.find(part => part.id === axisEndPort.inst?.partId);
            const connectorPart = state.partsCatalog.find(part => part.id === blindHolePort.inst?.partId);
            const dist = axisEndPort.worldPos.distanceTo(blindHolePort.worldPos);
            if (axisPart?.kit === 'kid-knex' && axisPart.category === 'Ejes' &&
                connectorPart?.kit === 'kid-knex' && connectorPart.category === 'Conectores' &&
                connectorPart.id !== 'kid_knex_connector_green' && dist < 13) {
              const axisDir = axisEndPort.worldDir.clone();
              const sign = axisDir.dot(blindHolePort.worldDir) >= 0 ? 1 : -1;
              let rotQuat, rotatedOffset, snappedPos;
              if (mp.type === 'slot') {
                const desiredAxis = blindHolePort.worldDir.clone().multiplyScalar(sign);
                rotQuat = new THREE.Quaternion().setFromUnitVectors(axisDir, desiredAxis);
                rotatedOffset = axisEndPort.worldPos.clone().sub(rawTargetPos).applyQuaternion(rotQuat);
                snappedPos = blindHolePort.worldPos.clone().sub(rotatedOffset);
              } else {
                const desiredHoleDirection = axisDir.clone().multiplyScalar(sign);
                rotQuat = new THREE.Quaternion().setFromUnitVectors(blindHolePort.worldDir, desiredHoleDirection);
                rotatedOffset = blindHolePort.worldPos.clone().sub(rawTargetPos).applyQuaternion(rotQuat);
                snappedPos = axisEndPort.worldPos.clone().sub(rotatedOffset);
              }
              if (!bestOtherCandidate || dist < bestOtherCandidate.score) {
                bestOtherCandidate = {
                  score: dist, snappedPos, rotQuat, anchorPos: mp.type === 'slot' ? blindHolePort.worldPos.clone() : axisEndPort.worldPos.clone(),
                  label: 'Extremo del eje en agujero ciego', movingPort: mp, targetPort: tp
                };
              }
            }
          }
          // 2) Eje a través del Agujero Central
          else if ((mp.type === 'clip' && tp.type === 'slot') || (mp.type === 'slot' && tp.type === 'clip')) {
            const axisPort = mp.type === 'clip' ? mp : tp;
            const connectorSlot = mp.type === 'slot' ? mp : tp;
            const axisPart = state.partsCatalog.find(part => part.id === axisPort.inst?.partId);
            const connectorPart = state.partsCatalog.find(part => part.id === connectorSlot.inst?.partId);
            const axisDir = axisPort.worldAxisDir || axisPort.worldDir;
            if (axisPart?.category === 'Ejes' && axisPart.allowsForceFit !== false && connectorPart?.category === 'Conectores' &&
                Math.abs(axisDir.dot(connectorSlot.worldDir)) <= 0.4) {
              const fromAxis = connectorSlot.worldPos.clone().sub(axisPort.worldPos);
              const axialOffset = fromAxis.dot(axisDir);
              const closestOnAxis = axisPort.worldPos.clone().addScaledVector(axisDir, axialOffset);
              const radialDistance = connectorSlot.worldPos.distanceTo(closestOnAxis);
              if (radialDistance < 11.5 && axialOffset >= axisPort.forceFitMinOffset && axialOffset <= axisPort.forceFitMaxOffset) {
                const translation = mp.type === 'slot'
                  ? closestOnAxis.clone().sub(connectorSlot.worldPos)
                  : connectorSlot.worldPos.clone().sub(closestOnAxis);
                const snappedPos = rawTargetPos.clone().add(translation);
                if (!bestOtherCandidate || radialDistance < bestOtherCandidate.score) {
                  bestOtherCandidate = {
                    score: radialDistance,
                    snappedPos,
                    rotQuat: new THREE.Quaternion(),
                    anchorPos: axisPort.worldPos.clone().addScaledVector(axisDir, axialOffset),
                    label: 'Conexión a fuerza (eje-conector)',
                    movingPort: mp,
                    targetPort: tp
                  };
                }
              }
            }
          }
          else if ((mp.type === 'clip' && tp.type === 'blindHole') || (mp.type === 'blindHole' && tp.type === 'clip')) {
            const rodPort = mp.type === 'clip' ? mp : tp;
            const blindHolePort = mp.type === 'blindHole' ? mp : tp;
            const axisDir = (rodPort.worldAxisDir || rodPort.worldDir).clone().normalize();
            const sign = axisDir.dot(blindHolePort.worldDir) >= 0 ? 1 : -1;
            const endReach = rodPort.endHalfLength || rodPort.halfLength || 18;
            const currentRodTip = rodPort.worldPos.clone().addScaledVector(axisDir, -sign * endReach);
            const dist = currentRodTip.distanceTo(blindHolePort.worldPos);
            if (dist < 13) {
              let rotQuat, rotatedOffset, snappedPos;
              if (mp.type === 'clip') {
                const desiredAxis = blindHolePort.worldDir.clone().multiplyScalar(sign);
                rotQuat = new THREE.Quaternion().setFromUnitVectors(axisDir, desiredAxis);
                rotatedOffset = rodPort.worldPos.clone().sub(rawTargetPos).applyQuaternion(rotQuat);
                const targetRodCenter = blindHolePort.worldPos.clone().addScaledVector(blindHolePort.worldDir, endReach);
                snappedPos = targetRodCenter.sub(rotatedOffset);
              } else {
                const desiredHoleDir = axisDir.clone().multiplyScalar(sign);
                rotQuat = new THREE.Quaternion().setFromUnitVectors(blindHolePort.worldDir, desiredHoleDir);
                rotatedOffset = blindHolePort.worldPos.clone().sub(rawTargetPos).applyQuaternion(rotQuat);
                const targetHoleBottom = rodPort.worldPos.clone().addScaledVector(axisDir, -sign * endReach);
                snappedPos = targetHoleBottom.sub(rotatedOffset);
              }
              if (!bestOtherCandidate || dist < bestOtherCandidate.score) {
                bestOtherCandidate = { score: dist, snappedPos, rotQuat, anchorPos: mp.type === 'clip' ? blindHolePort.worldPos.clone() : currentRodTip.clone(), label: 'Conexión en agujero ciego', movingPort: mp, targetPort: tp };
              }
            }
          }
          else if ((mp.type === 'clip' && tp.type === 'hole') || (mp.type === 'hole' && tp.type === 'clip')) {
            const rodPort = mp.type === 'clip' ? mp : tp;
            const holePort = mp.type === 'hole' ? mp : tp;
            const dist = rodPort.worldPos.distanceTo(holePort.worldPos);
            if (dist < 10.5) {
              const axisDir = rodPort.worldAxisDir || rodPort.worldDir;
              const alignSign = axisDir.dot(holePort.worldDir) >= 0 ? 1 : -1;
              const desiredAxis = holePort.worldDir.clone().multiplyScalar(alignSign);
              const rotQuat = new THREE.Quaternion().setFromUnitVectors(axisDir, desiredAxis);
              const rotatedOffset = rodPort.worldPos.clone().sub(rawTargetPos).applyQuaternion(rotQuat);
              const snappedPos = mp.type === 'clip'
                ? holePort.worldPos.clone().sub(rotatedOffset)
                : rodPort.worldPos.clone().sub(mp.worldPos.clone().sub(rawTargetPos).applyQuaternion(rotQuat));
              const score = dist;
              if (!bestOtherCandidate || score < bestOtherCandidate.score) {
                bestOtherCandidate = { score, snappedPos, rotQuat, anchorPos: holePort.worldPos.clone(), label: 'A Través del Agujero', movingPort: mp, targetPort: tp };
              }
            }
          }
        }
      }

      const chosen = bestSlotCandidate && bestOtherCandidate
        ? (bestOtherCandidate.score < bestSlotCandidate.score ? bestOtherCandidate : bestSlotCandidate)
        : bestSlotCandidate || bestOtherCandidate;
      if (chosen) {
        if (dragState.instance === movingInst) {
          dragState.pendingFlexConnection = getPendingFlexConnection(movingInst, chosen) || getPendingHingeConnection(movingInst, chosen);
        }
        movingInst.mesh.quaternion.premultiply(chosen.rotQuat);
        snapIndicatorRing.position.copy(chosen.anchorPos);
        snapIndicatorRing.lookAt(getActiveCamera().position);
        snapIndicatorRing.visible = true;

        snapConnectorLine.geometry.setFromPoints([rawTargetPos, chosen.anchorPos]);
        snapConnectorLine.visible = true;
        setStatus(`⚡ ${chosen.label}`);
        return chosen.snappedPos;
      }
      return rawTargetPos;
    }

    function ensureFlexibleHandles() {
      if (flexEditor.handlesGroup) return;
      flexEditor.handlesGroup = new THREE.Group();
      flexEditor.handles = [0].map(index => {
        const handle = new THREE.Mesh(
          new THREE.SphereGeometry(2.8, 18, 14),
          new THREE.MeshBasicMaterial({ color: 0x00FF00, depthTest: false })
        );
        handle.renderOrder = 1000;
        handle.userData.flexBendIndex = index;
        flexEditor.handlesGroup.add(handle);
        return handle;
      });
      scene.add(flexEditor.handlesGroup);
    }

    function updateFlexibleHandles(inst) {
      if (!flexEditor.active || flexEditor.instance !== inst || !flexEditor.handlesGroup) return;
      inst.mesh.updateMatrixWorld(true);
      const points = createFlexibleCurveInfo(inst).controlPoints;
      points.forEach((point, index) => {
        flexEditor.handles[index].position.copy(inst.mesh.localToWorld(point));
      });
    }

    function closeFlexibleEditor() {
      if (!flexEditor.active) return;
      flexEditor.active = false;
      flexEditor.instance = null;
      if (flexEditor.handlesGroup) flexEditor.handlesGroup.visible = false;
      orbitControls.enabled = true;
      const button = document.getElementById('btnEditFlexibleRod');
      if (button) button.textContent = 'Editar curvatura';
      const quickButton = document.getElementById('btnQpEditFlexibleRod');
      if (quickButton) quickButton.textContent = 'Editar curvatura';
    }

    function toggleFlexibleEditor() {
      if (flexEditor.active) {
        closeFlexibleEditor();
        return;
      }
      const inst = state.selectedInstance;
      if (!inst?.isFlexible) return;
      ensureFlexibleHandles();
      flexEditor.active = true;
      flexEditor.instance = inst;
      flexEditor.handlesGroup.visible = true;
      updateFlexibleHandles(inst);
      document.getElementById('btnEditFlexibleRod').textContent = 'Ocultar controles';
      const quickButton = document.getElementById('btnQpEditFlexibleRod');
      if (quickButton) quickButton.textContent = 'Ocultar controles';
      showToast('Arrastra el punto central para ajustar la curvatura; los extremos permanecen fijos.', 'info');
    }

    function resetFlexibleRodShape() {
      const inst = state.selectedInstance;
      if (!inst?.isFlexible) return;
      if (flexEditor.active && flexEditor.instance === inst) closeFlexibleEditor();
      inst.flexBends = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      inst.flexCurveBends = [0, 0, 0];
      // Conservar los acoples, pero eliminar también la curva automática por tensión.
      inst.flexIgnoreAutoSag = true;
      const source = inst.flexBaseGeometry.attributes.position;
      const target = inst.mesh.geometry.attributes.position;
      if (source.count === target.count) {
        target.array.set(source.array);
        target.needsUpdate = true;
        inst.mesh.geometry.computeVertexNormals();
        inst.mesh.geometry.computeBoundingBox();
        inst.mesh.geometry.computeBoundingSphere();
      }
      inst.flexEdgesDirty = true;
      refreshFlexibleInstanceEdges(inst);
      inst.flexLastEndpoints = getFlexibleEndpoints(inst).map(point => point.clone());
      inst.flexLastEndpointDirections = getFlexibleEndpointDirections(inst).map(direction => direction.clone());
      pushHistorySnapshot();
      scheduleAutoSave();
      showToast('Curvatura restablecida; se conservaron los acoples.', 'success');
    }

    function applyFlexibleBendTarget(inst, bendIndex, targetWorld) {
      if (!inst?.isFlexible) return;
      const localTarget = inst.mesh.worldToLocal(targetWorld.clone());
      const info = createFlexibleCurveInfo(inst);
      const offset = localTarget.sub(info.baseControlPoints[bendIndex]);
      offset.setComponent(inst.flexAxisIndex, 0);
      const maxOffset = Math.max(2, inst.flexBaseGeometry.boundingBox.getSize(new THREE.Vector3()).getComponent(inst.flexAxisIndex) * 0.46);
      if (offset.length() > maxOffset) offset.setLength(maxOffset);
      inst.flexCurveBends = offset.toArray();
      inst.flexIgnoreAutoSag = false;
      deformFlexibleInstance(inst, false);
      updateFlexibleHandles(inst);
      updateInspectorUI();
      updateSceneNotesPositions();
    }

    function finishFlexibleEndpointDrag() {
      const inst = flexEditor.instance;
      const wasMoved = flexEditor.moved;
      flexEditor.draggingIndex = -1;
      flexEditor.moved = false;
      orbitControls.enabled = true;
      renderer.domElement.style.cursor = state.transformMode === 'orbit' ? 'grab' : 'default';
      if (wasMoved && inst) {
        refreshFlexibleInstanceEdges(inst);
        pushHistorySnapshot();
        scheduleAutoSave();
      }
    }

    function areInstancesConnected(a, b, portsA = getInstanceWorldPorts(a), portsB = getInstanceWorldPorts(b)) {
      return portsA.some(pa => portsB.some(pb => arePortsConnected(pa, pb)));
    }

    function getConnectedAssemblyMembers(seed, initiallySelected = [], excludedInstances = []) {
      const excluded = new Set(excludedInstances);
      const instances = state.sceneInstances.filter(inst => inst.mesh?.visible && !excluded.has(inst));
      const memberSet = new Set(initiallySelected.filter(inst => instances.includes(inst)));
      if (instances.includes(seed)) memberSet.add(seed);
      const portsByInstance = new Map(instances.map(inst => [inst, getInstanceWorldPorts(inst)]));
      const neighbors = new Map(instances.map(inst => [inst, new Set()]));

      for (let i = 0; i < instances.length; i++) {
        for (let j = i + 1; j < instances.length; j++) {
          const a = instances[i];
          const b = instances[j];
          const hingeLinked = (a.isHinge && a.hingeAttachments?.some(item => item.attachedUid === b.uid)) ||
            (b.isHinge && b.hingeAttachments?.some(item => item.attachedUid === a.uid));
          const flexibleAnchorLinked = (a.isFlexible && a.flexAnchors?.some(anchor => anchor?.instanceUid === b.uid)) ||
            (b.isFlexible && b.flexAnchors?.some(anchor => anchor?.instanceUid === a.uid));
          if (hingeLinked || flexibleAnchorLinked || areInstancesConnected(a, b, portsByInstance.get(a), portsByInstance.get(b))) {
            neighbors.get(a).add(b);
            neighbors.get(b).add(a);
          }
        }
      }

      const queue = Array.from(memberSet);
      for (let i = 0; i < queue.length; i++) {
        neighbors.get(queue[i])?.forEach(neighbor => {
          if (memberSet.has(neighbor)) return;
          memberSet.add(neighbor);
          queue.push(neighbor);
        });
      }
      return Array.from(memberSet);
    }

    function analyzeModelConnections() {
      const instances = state.sceneInstances.filter(inst => inst.mesh && inst.mesh.visible);
      const portsByInstance = new Map(instances.map(inst => [inst, getInstanceWorldPorts(inst)]));
      const connectedPairs = new Set();
      const connectedCounts = new Map(instances.map(inst => [inst, 0]));
      const nearByPair = new Map();
      const pairKey = (a, b) => [a.uid, b.uid].sort().join('|');
      const pairStates = new Map();

      for (let i = 0; i < instances.length; i++) {
        for (let j = i + 1; j < instances.length; j++) {
          const a = instances[i];
          const b = instances[j];
          const key = pairKey(a, b);
          let bestNear = null;
          let isConnected = false;

          for (const pa of portsByInstance.get(a)) {
            for (const pb of portsByInstance.get(b)) {
              const slotPair = pa.type === 'slot' && pb.type === 'slot';
              const clipHolePair = (pa.type === 'clip' && pb.type === 'hole') || (pa.type === 'hole' && pb.type === 'clip');
              const clipBlindHolePair = (pa.type === 'clip' && pb.type === 'blindHole') || (pa.type === 'blindHole' && pb.type === 'clip');
              const slotBlindHolePair = (pa.type === 'slot' && pb.type === 'blindHole') || (pa.type === 'blindHole' && pb.type === 'slot');
              if (!slotPair && !clipHolePair && !clipBlindHolePair && !slotBlindHolePair) continue;
              const rodPort = pa.type === 'clip' ? pa : pb.type === 'clip' ? pb : null;
              const axisEndPort = pa.type === 'slot' ? pa : pb.type === 'slot' ? pb : null;
              const holePort = pa.type === 'hole' || pa.type === 'blindHole' ? pa : pb;
              const axisDirection = rodPort ? (rodPort.worldAxisDir || rodPort.worldDir).clone().normalize() : axisEndPort?.worldDir;
              const sign = axisDirection && axisDirection.dot(holePort.worldDir) >= 0 ? 1 : -1;
              const distance = clipBlindHolePair && rodPort
                ? rodPort.worldPos.clone().addScaledVector(axisDirection, -sign * (rodPort.endHalfLength || rodPort.halfLength || 18)).distanceTo(holePort.worldPos)
                : pa.worldPos.distanceTo(pb.worldPos);
              if (distance > 22) continue;
              const aligned = slotPair
                ? pa.worldDir.dot(pb.worldDir) <= -0.75
                : Math.abs(axisDirection.dot(holePort.worldDir)) >= 0.85;
              if (distance <= 2.5 && aligned) isConnected = true;
              else if (!bestNear || distance < bestNear.distance) {
                bestNear = { a, b, distance, aligned, kind: slotBlindHolePair ? 'Extremo en agujero ciego' : clipBlindHolePair ? 'Eje insertado en agujero ciego' : slotPair ? 'Ranura con ranura' : 'Eje a través de agujero' };
              }
            }
          }

          if (isConnected) {
            connectedPairs.add(key);
            connectedCounts.set(a, connectedCounts.get(a) + 1);
            connectedCounts.set(b, connectedCounts.get(b) + 1);
            pairStates.set(key, 'connected');
          } else if (bestNear) {
            nearByPair.set(key, bestNear);
            pairStates.set(key, 'near');
          }
        }
      }

      const nearConnections = Array.from(nearByPair.values()).sort((a, b) => a.distance - b.distance);
      const isolated = instances.filter(inst => connectedCounts.get(inst) === 0 &&
        !nearConnections.some(pair => pair.a === inst || pair.b === inst));

      const boxes = new Map();
      instances.forEach(inst => {
        inst.mesh.updateMatrixWorld(true);
        boxes.set(inst, new THREE.Box3().setFromObject(inst.mesh));
      });
      const possibleInterferences = [];
      for (let i = 0; i < instances.length; i++) {
        for (let j = i + 1; j < instances.length; j++) {
          const a = instances[i];
          const b = instances[j];
          if (pairStates.get(pairKey(a, b)) === 'connected') continue;
          const boxA = boxes.get(a);
          const boxB = boxes.get(b);
          if (!boxA.intersectsBox(boxB)) continue;
          const overlap = boxA.clone().intersect(boxB).getSize(new THREE.Vector3());
          const overlapVolume = overlap.x * overlap.y * overlap.z;
          if (Math.min(overlap.x, overlap.y, overlap.z) < 2 || overlapVolume < 80) continue;
          const sizeA = boxA.getSize(new THREE.Vector3());
          const sizeB = boxB.getSize(new THREE.Vector3());
          const volumeA = sizeA.x * sizeA.y * sizeA.z;
          const volumeB = sizeB.x * sizeB.y * sizeB.z;
          if (overlapVolume / Math.max(1, Math.min(volumeA, volumeB)) < 0.12) continue;
          possibleInterferences.push({ a, b, overlapVolume });
        }
      }

      return { instances, connectedPairs, nearConnections, isolated, possibleInterferences };
    }

    function getPendingFlexConnection(movingInst, chosen) {
      if (!chosen.movingPort || !chosen.targetPort || chosen.movingPort.type !== 'slot' || chosen.targetPort.type !== 'slot') return null;
      let flexInstance, flexPort, supportInstance, supportPort;
      if (movingInst.isFlexible) {
        flexInstance = movingInst;
        flexPort = chosen.movingPort;
        supportInstance = chosen.targetPort.inst;
        supportPort = chosen.targetPort;
      } else if (chosen.targetPort.inst?.isFlexible) {
        flexInstance = chosen.targetPort.inst;
        flexPort = chosen.targetPort;
        supportInstance = movingInst;
        supportPort = chosen.movingPort;
      } else return null;

      const supportPart = state.partsCatalog.find(part => part.id === supportInstance.partId);
      if (!supportPart || supportPart.category !== 'Conectores') return null;
      const box = flexInstance.flexBaseGeometry.boundingBox;
      const axis = flexInstance.flexAxisIndex;
      const endpointCoord = Number(flexPort.raw.pos[axis]);
      const start = box.min.getComponent(axis);
      const end = box.max.getComponent(axis);
      const endIndex = Math.abs(endpointCoord - start) <= Math.abs(endpointCoord - end) ? 0 : 1;
      return {
        flexUid: flexInstance.uid,
        endIndex,
        supportUid: supportInstance.uid,
        supportPortIndex: supportPort.index
      };
    }

    function getPendingHingeConnection(movingInst, chosen) {
      const movingPort = chosen.movingPort;
      const targetPort = chosen.targetPort;
      if (!movingPort || !targetPort) return null;
      const hingePort = movingPort.inst?.isHinge ? movingPort : targetPort.inst?.isHinge ? targetPort : null;
      if (!hingePort || !['fixed', 'moving'].includes(hingePort.raw.hingeSide)) return null;
      const attachedPort = hingePort === movingPort ? targetPort : movingPort;
      const attachedInst = attachedPort.inst;
      if (!attachedInst || attachedInst === hingePort.inst) return null;
      return {
        hingeUid: hingePort.inst.uid,
        hingePortIndex: hingePort.index,
        side: hingePort.raw.hingeSide,
        attachedUid: attachedInst.uid,
        attachedPortIndex: attachedPort.index
      };
    }

    function commitFlexibleConnection(connection) {
      if (!connection) return;
      if (connection.hingeUid) {
        if (registerHingeAttachment(connection)) showToast('La pieza quedó vinculada a la bisagra.', 'success');
        return;
      }
      const flexInstance = state.sceneInstances.find(inst => inst.uid === connection.flexUid && inst.isFlexible);
      const support = state.sceneInstances.find(inst => inst.uid === connection.supportUid);
      if (!flexInstance || !support) return;
      flexInstance.flexAnchors[connection.endIndex] = {
        instanceUid: support.uid,
        portIndex: connection.supportPortIndex
      };
      flexInstance.flexIgnoreAutoSag = false;
      deformFlexibleInstance(flexInstance);
      showToast('El eje flexible se ajustó a la posición de sus conectores.', 'success');
    }

    return {
      autoDetectPortsFromGeometry,
      createFlexibleRodBaseGeometry, normalizeFlexibleBends, normalizeFlexibleCurveBends,
      getFlexibleEndpoints, getFlexibleAutoSag, getFlexibleEndpointDirections,
      createFlexibleCurveInfo, sampleFlexibleCurve, getFlexibleLocalFrame,
      deformFlexibleInstance, refreshFlexibleInstanceEdges, refreshAllFlexibleInstanceEdges, updateAnchoredFlexibleRods,
      ensureFlexibleHandles, updateFlexibleHandles, closeFlexibleEditor, toggleFlexibleEditor,
      resetFlexibleRodShape, applyFlexibleBendTarget, finishFlexibleEndpointDrag,
      setHingeAngle, getHingeAnchorObject, updateHingeAttachments, registerHingeAttachment,
      captureHingeConnections, updateHingeAttachmentsForMoved, releaseHingeAttachmentsForMoved,
      getInstanceWorldPorts, arePortsConnected, areInstancesConnected, getConnectedAssemblyMembers,
      analyzeModelConnections, getPendingFlexConnection, getPendingHingeConnection, commitFlexibleConnection,
      evaluateAndApplyKnexSnap
    };
}
