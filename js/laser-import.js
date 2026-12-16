import * as THREE from 'three';

const DEFAULT_THICKNESS = 3;
const EPSILON = 0.01;

function cleanLoop(points) {
  const result = [];
  for (const point of points) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    const last = result[result.length - 1];
    if (!last || Math.hypot(point.x - last.x, point.y - last.y) > EPSILON) result.push(point);
  }
  if (result.length > 2 && Math.hypot(result[0].x - result[result.length - 1].x, result[0].y - result[result.length - 1].y) < EPSILON) result.pop();
  return result.length >= 3 ? result : null;
}

function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    const cross = (point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x);
    const dot = (point.x - a.x) * (point.x - b.x) + (point.y - a.y) * (point.y - b.y);
    if (Math.abs(cross) < 1e-7 && dot <= 1e-7) return true;
    if ((a.y > point.y) !== (b.y > point.y) &&
      point.x < (b.x - a.x) * (point.y - a.y) / ((b.y - a.y) || 1e-12) + a.x) inside = !inside;
  }
  return inside;
}

function polygonArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function getInteriorProbe(points) {
  let x = 0, y = 0;
  for (const point of points) { x += point.x; y += point.y; }
  const probe = { x: x / points.length, y: y / points.length };
  if (pointInPolygon(probe, points)) return probe;
  // Fallback: probar puntos ligeramente desplazados desde el centro de cada arista.
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const sign = Math.sign(polygonArea(points)) || 1;
    const candidate = {
      x: (a.x + b.x) / 2 - (dy / length) * sign * 0.02,
      y: (a.y + b.y) / 2 + (dx / length) * sign * 0.02
    };
    if (pointInPolygon(candidate, points)) return candidate;
  }
  return points[0];
}

function loopsToShapes(loops) {
  const valid = loops.map(cleanLoop).filter(Boolean);
  const records = valid.map(points => {
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    return {
      points,
      area: Math.abs(polygonArea(points)),
      bounds: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) },
      probe: getInteriorProbe(points),
      parent: -1,
      depth: 0
    };
  });
  records.sort((a, b) => b.area - a.area);

  // Un contorno solo puede ser hijo si está realmente contenido en el otro.
  // Usamos una muestra interior y comprobamos también sus vértices para evitar
  // clasificar piezas anidadas como agujeros por un primer vértice sobre el borde.
  records.forEach((record, index) => {
    let bestParent = -1;
    let bestArea = Infinity;
    for (let i = 0; i < index; i++) {
      const candidate = records[i];
      if (candidate.area <= record.area) continue;
      const bb = candidate.bounds, rb = record.bounds;
      const boundsInside = rb.minX >= bb.minX - 0.02 && rb.maxX <= bb.maxX + 0.02 &&
        rb.minY >= bb.minY - 0.02 && rb.maxY <= bb.maxY + 0.02;
      if (!boundsInside || !pointInPolygon(record.probe, candidate.points)) continue;
      const containedVertices = record.points.filter(point => pointInPolygon(point, candidate.points)).length;
      if (containedVertices / record.points.length < 0.98) continue;
      if (candidate.area < bestArea) {
        bestArea = candidate.area;
        bestParent = i;
      }
    }
    if (bestParent >= 0) {
      record.parent = bestParent;
      record.depth = records[bestParent].depth + 1;
    }
  });

  // Jerarquía de nesting: nivel 0 = pieza; nivel 1 = vaciado;
  // nivel 2 = pieza colocada dentro del espacio vacío; nivel 3 = vaciado de esa pieza.
  const shapes = [];
  const shapeByRecord = new Map();
  records.forEach((record, index) => {
    if (record.depth % 2 === 0) {
      const shape = new THREE.Shape();
      shape.moveTo(record.points[0].x, record.points[0].y);
      record.points.slice(1).forEach(p => shape.lineTo(p.x, p.y));
      shape.closePath();
      shapes.push(shape);
      shapeByRecord.set(index, shape);
    } else {
      let parent = record.parent;
      while (parent >= 0 && records[parent].depth % 2 !== 0) parent = records[parent].parent;
      const shape = shapeByRecord.get(parent);
      if (shape) {
        const hole = new THREE.Path();
        hole.moveTo(record.points[0].x, record.points[0].y);
        record.points.slice(1).forEach(p => hole.lineTo(p.x, p.y));
        hole.closePath();
        shape.holes.push(hole);
      }
    }
  });
  return shapes;
}

function parseSvgLength(value, fallback) {
  if (!value) return fallback;
  const match = String(value).trim().match(/^([0-9.]+)\s*(mm|cm|in|px|pt)?$/i);
  if (!match) return fallback;
  const number = Number(match[1]);
  const unit = (match[2] || 'px').toLowerCase();
  return number * ({ mm: 1, cm: 10, in: 25.4, px: 25.4 / 96, pt: 25.4 / 72 }[unit] || 1);
}

function parseSvgPathData(data) {
  const tokens = String(data).match(/[a-zA-Z]|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi) || [];
  let index = 0, command = '', x = 0, y = 0, start = null, points = [], loops = [];
  const isCommand = token => /^[a-z]$/i.test(token);
  const number = () => Number(tokens[index++]);
  while (index < tokens.length) {
    if (isCommand(tokens[index])) command = tokens[index++];
    if (!command) break;
    const relative = command === command.toLowerCase();
    const op = command.toUpperCase();
    if (op === 'Z') {
      if (points.length >= 3) loops.push(points);
      points = []; if (start) { x = start.x; y = start.y; }
      command = ''; continue;
    }
    if (op === 'M' || op === 'L') {
      if (index + 1 >= tokens.length) break;
      let nx = number(), ny = number();
      if (relative) { nx += x; ny += y; }
      x = nx; y = ny;
      if (op === 'M') {
        if (points.length >= 3) loops.push(points);
        points = []; start = { x, y }; command = relative ? 'l' : 'L';
      }
      points.push({ x, y });
    } else if (op === 'H' || op === 'V') {
      const n = number();
      if (op === 'H') x = relative ? x + n : n;
      else y = relative ? y + n : n;
      points.push({ x, y });
    } else if (op === 'C' || op === 'S' || op === 'Q' || op === 'T') {
      const count = op === 'C' ? 6 : op === 'S' || op === 'Q' ? 4 : 2;
      if (index + count - 1 >= tokens.length) break;
      const values = tokens.slice(index, index + count).map(Number); index += count;
      const nx = values[count - 2] + (relative ? x : 0);
      const ny = values[count - 1] + (relative ? y : 0);
      const sx = x, sy = y;
      for (let step = 1; step <= 12; step++) {
        const t = step / 12, u = 1 - t;
        let px, py;
        if (op === 'C') {
          const x1 = values[0] + (relative ? sx : 0), y1 = values[1] + (relative ? sy : 0);
          const x2 = values[2] + (relative ? sx : 0), y2 = values[3] + (relative ? sy : 0);
          px = u*u*u*sx + 3*u*u*t*x1 + 3*u*t*t*x2 + t*t*t*nx;
          py = u*u*u*sy + 3*u*u*t*y1 + 3*u*t*t*y2 + t*t*t*ny;
        } else {
          const cx = values[0] + (relative ? sx : 0), cy = values[1] + (relative ? sy : 0);
          px = u*u*sx + 2*u*t*cx + t*t*nx;
          py = u*u*sy + 2*u*t*cy + t*t*ny;
        }
        points.push({ x: px, y: py });
      }
      x = nx; y = ny;
    } else if (op === 'A') {
      if (index + 6 >= tokens.length) break;
      const rx = Math.abs(number()), ry = Math.abs(number()); number(); number(); number();
      const nx0 = number(), ny0 = number(), nx = nx0 + (relative ? x : 0), ny = ny0 + (relative ? y : 0);
      const steps = 16;
      for (let step = 1; step <= steps; step++) {
        const t = step / steps;
        points.push({ x: x + (nx - x) * t, y: y + (ny - y) * t });
      }
      x = nx; y = ny;
    } else {
      command = '';
    }
  }
  if (points.length >= 3) loops.push(points);
  return loops;
}

function svgToLoops(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('El SVG no tiene una estructura válida.');
  const root = doc.documentElement;
  const viewBox = (root.getAttribute('viewBox') || '').trim().split(/[ ,]+/).map(Number);
  const fallbackW = viewBox.length === 4 ? viewBox[2] : 100;
  const fallbackH = viewBox.length === 4 ? viewBox[3] : 100;
  const width = parseSvgLength(root.getAttribute('width'), fallbackW);
  const height = parseSvgLength(root.getAttribute('height'), fallbackH);
  const scaleX = viewBox.length === 4 ? width / (viewBox[2] || 1) : 1;
  const scaleY = viewBox.length === 4 ? height / (viewBox[3] || 1) : 1;
  const offsetX = viewBox.length === 4 ? viewBox[0] : 0;
  const offsetY = viewBox.length === 4 ? viewBox[1] : 0;
  const loops = [];
  const map = (points, close = true) => {
    const mapped = points.map(p => ({ x: (p.x - offsetX) * scaleX, y: (fallbackH - (p.y - offsetY)) * scaleY }));
    if (close && mapped.length >= 3) loops.push(mapped);
  };
  root.querySelectorAll('path, polygon, polyline, rect, circle, ellipse').forEach(el => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'path') {
      parseSvgPathData(el.getAttribute('d') || '').forEach(loop => map(loop));
    } else if (tag === 'polygon' || tag === 'polyline') {
      const values = (el.getAttribute('points') || '').trim().split(/[ ,]+/).map(Number);
      const points = [];
      for (let i = 0; i + 1 < values.length; i += 2) points.push({ x: values[i], y: values[i + 1] });
      map(points, tag === 'polygon');
    } else if (tag === 'rect') {
      const x = Number(el.getAttribute('x') || 0), y = Number(el.getAttribute('y') || 0);
      const w = Number(el.getAttribute('width') || 0), h = Number(el.getAttribute('height') || 0);
      if (w > 0 && h > 0) map([{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]);
    } else {
      const cx = Number(el.getAttribute('cx') || 0), cy = Number(el.getAttribute('cy') || 0);
      const rx = Number(el.getAttribute(tag === 'circle' ? 'r' : 'rx') || 0);
      const ry = Number(el.getAttribute(tag === 'circle' ? 'r' : 'ry') || rx);
      if (rx > 0 && ry > 0) map(Array.from({length:64}, (_,i) => ({x:cx+Math.cos(i*Math.PI/32)*rx,y:cy+Math.sin(i*Math.PI/32)*ry})));
    }
  });
  if (!loops.length) throw new Error('No se encontraron contornos cerrados compatibles en el SVG.');
  return loops;
}

function parseDxf(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([lines[i].trim(), lines[i + 1].trim()]);

  let units = 1;
  for (let i = 0; i < pairs.length; i++) {
    if (pairs[i][0] === '9' && pairs[i][1] === '$INSUNITS') {
      for (let j = i + 1; j < Math.min(i + 8, pairs.length); j++) {
        if (pairs[j][0] === '70') {
          const code = Number(pairs[j][1]);
          units = ({1:25.4,2:304.8,3:1609344,4:1,5:10,6:1000,7:1000000,8:0.000001,9:0.001,10:0.1,11:0.01,12:0.001,13:0.0001,14:0.00001,15:0.000001,16:0.0000001,17:0.00000001}[code] || 1);
          break;
        }
      }
      break;
    }
  }

  const loops = [];
  const segments = [];
  const get = (values, code, fallback = 0) => Number(values.find(v => v[0] === code)?.[1] ?? fallback);
  const scalePoint = (x, y) => ({ x: x * units, y: y * units });
  const bulgePoints = (a, b, bulge) => {
    if (!bulge || Math.abs(bulge) < 1e-8) return [a, b];
    const dx = b.x - a.x, dy = b.y - a.y;
    const chord = Math.hypot(dx, dy);
    if (chord < 1e-8) return [a, b];
    const sweep = 4 * Math.atan(bulge);
    const radius = chord * (1 + bulge * bulge) / (4 * Math.abs(bulge));
    const offset = chord * (1 - bulge * bulge) / (4 * bulge);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const cx = mx - dy / chord * offset, cy = my + dx / chord * offset;
    const start = Math.atan2(a.y - cy, a.x - cx);
    const steps = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 18)));
    const points = [];
    for (let k = 0; k <= steps; k++) {
      const angle = start + sweep * k / steps;
      points.push({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
    }
    return points;
  };
  const addPolyline = (inputVertices, closed) => {
    if (!closed || inputVertices.length < 3) return;

    // DXF R12 suele repetir vértices consecutivos y cerrar repitiendo el primero.
    // Esos microsegmentos provocan autointersecciones falsas en la triangulación.
    let vertices = [];
    for (const vertex of inputVertices) {
      const previous = vertices[vertices.length - 1];
      if (!previous || Math.hypot(vertex.x - previous.x, vertex.y - previous.y) > 0.01) {
        vertices.push({ ...vertex });
      }
    }
    if (vertices.length > 2 && Math.hypot(
      vertices[0].x - vertices[vertices.length - 1].x,
      vertices[0].y - vertices[vertices.length - 1].y
    ) <= 0.01) vertices.pop();
    if (vertices.length < 3) return;

    const hasArcs = vertices.some(vertex => Math.abs(vertex.bulge || 0) > 1e-8);
    if (!hasArcs) {
      // Simplificación conservadora: elimina solo vértices casi colineales.
      // Se aplica antes de teselar y nunca a polilíneas con arcos/bulges.
      let changed = true;
      while (changed && vertices.length > 3) {
        changed = false;
        for (let i = 0; i < vertices.length; i++) {
          const a = vertices[(i - 1 + vertices.length) % vertices.length];
          const b = vertices[i];
          const c = vertices[(i + 1) % vertices.length];
          const dx = c.x - a.x, dy = c.y - a.y;
          const length = Math.hypot(dx, dy);
          if (length < 1e-8) {
            vertices.splice(i, 1);
            changed = true;
            break;
          }
          const distance = Math.abs(dx * (a.y - b.y) - (a.x - b.x) * dy) / length;
          const projection = ((b.x - a.x) * dx + (b.y - a.y) * dy) / (length * length);
          if (distance <= 0.05 && projection >= -0.001 && projection <= 1.001) {
            vertices.splice(i, 1);
            changed = true;
            break;
          }
        }
      }
    }

    const points = [];
    for (let i = 0; i < vertices.length; i++) {
      const current = vertices[i];
      const next = vertices[(i + 1) % vertices.length];
      const a = scalePoint(current.x, current.y);
      const b = scalePoint(next.x, next.y);
      const arc = bulgePoints(a, b, current.bulge || 0);
      if (i === 0) points.push(arc[0]);
      points.push(...arc.slice(1));
    }
    if (points.length > 3) {
      const first = points[0], last = points[points.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) < 0.05) points.pop();
      loops.push(points);
    }
  };

  let inEntities = false;
  for (let i = 0; i < pairs.length;) {
    const [code, value] = pairs[i];
    if (code === '0' && value === 'SECTION') {
      inEntities = pairs[i + 1]?.[1] === 'ENTITIES';
      i += 2;
      continue;
    }
    if (code === '0' && value === 'ENDSEC') {
      inEntities = false;
      i++;
      continue;
    }
    if (!inEntities || code !== '0') { i++; continue; }

    const type = value;
    i++;
    const values = [];
    while (i < pairs.length && pairs[i][0] !== '0') values.push([Number(pairs[i][0]), pairs[i++][1]]);

    if (type === 'POLYLINE') {
      const vertices = [];
      const closed = (get(values, 70) & 1) !== 0;
      while (i < pairs.length && pairs[i][0] === '0' && pairs[i][1] === 'VERTEX') {
        i++;
        const vertexValues = [];
        while (i < pairs.length && pairs[i][0] !== '0') vertexValues.push([Number(pairs[i][0]), pairs[i++][1]]);
        vertices.push({
          x: get(vertexValues, 10),
          y: get(vertexValues, 20),
          bulge: get(vertexValues, 42)
        });
      }
      if (pairs[i]?.[0] === '0' && pairs[i]?.[1] === 'SEQEND') {
        i++;
        while (i < pairs.length && pairs[i][0] !== '0') i++;
      }
      addPolyline(vertices, closed);
    } else if (type === 'LWPOLYLINE') {
      const vertices = [];
      let current = null;
      for (const [group, raw] of values) {
        if (group === 10) {
          if (current) vertices.push(current);
          current = { x: Number(raw), y: 0, bulge: 0 };
        } else if (group === 20 && current) current.y = Number(raw);
        else if (group === 42 && current) current.bulge = Number(raw);
      }
      if (current) vertices.push(current);
      addPolyline(vertices, (get(values, 70) & 1) !== 0);
    } else if (type === 'CIRCLE') {
      const cx = get(values, 10) * units, cy = get(values, 20) * units, radius = get(values, 40) * units;
      if (radius > 0) loops.push(Array.from({ length: 96 }, (_, k) => ({
        x: cx + Math.cos(k * Math.PI / 48) * radius,
        y: cy + Math.sin(k * Math.PI / 48) * radius
      })));
    } else if (type === 'LINE') {
      segments.push([
        scalePoint(get(values, 10), get(values, 20)),
        scalePoint(get(values, 11), get(values, 21))
      ]);
    } else if (type === 'ARC') {
      const cx = get(values, 10) * units, cy = get(values, 20) * units, radius = get(values, 40) * units;
      const start = get(values, 50) * Math.PI / 180, end = get(values, 51) * Math.PI / 180;
      let sweep = (end - start + Math.PI * 2) % (Math.PI * 2);
      if (sweep > Math.PI * 1.95 && radius > 0) {
        loops.push(Array.from({ length: 65 }, (_, k) => {
          const angle = start + sweep * k / 64;
          return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
        }));
      }
    }
  }

  // Une segmentos LINE que formen contornos cerrados.
  while (segments.length) {
    const chain = segments.shift();
    let extended = true;
    while (extended) {
      extended = false;
      const tail = chain[chain.length - 1], head = chain[0];
      const matchIndex = segments.findIndex(segment =>
        Math.hypot(segment[0].x-tail.x, segment[0].y-tail.y) < 0.05 ||
        Math.hypot(segment[1].x-tail.x, segment[1].y-tail.y) < 0.05 ||
        Math.hypot(segment[0].x-head.x, segment[0].y-head.y) < 0.05 ||
        Math.hypot(segment[1].x-head.x, segment[1].y-head.y) < 0.05);
      if (matchIndex >= 0) {
        const [a,b] = segments.splice(matchIndex,1)[0];
        if (Math.hypot(a.x-tail.x,a.y-tail.y)<0.05) chain.push(b);
        else if (Math.hypot(b.x-tail.x,b.y-tail.y)<0.05) chain.push(a);
        else if (Math.hypot(b.x-head.x,b.y-head.y)<0.05) chain.unshift(a);
        else chain.unshift(b);
        extended = true;
      }
      if (chain.length > 5000) break;
    }
    if (chain.length >= 4 && Math.hypot(chain[0].x-chain[chain.length-1].x,chain[0].y-chain[chain.length-1].y)<0.05) {
      chain.pop();
      loops.push(chain);
    }
  }

  if (!loops.length) throw new Error('No se encontraron contornos cerrados compatibles. En DXF usa polilíneas cerradas, círculos o líneas conectadas.');
  return loops;
}

export function importLaserDrawing(THREERef, text, fileName, materialType, thickness = DEFAULT_THICKNESS) {
  const ext = fileName.toLowerCase().split('.').pop();
  const loops = ext === 'svg' ? svgToLoops(text) : ext === 'dxf' ? parseDxf(text) : null;
  if (!loops) throw new Error('Formato no compatible. Selecciona un archivo SVG o DXF.');
  const shapes = loopsToShapes(loops);
  if (!shapes.length) throw new Error('No fue posible construir superficies a partir de los contornos.');

  const depth = Number(thickness) || DEFAULT_THICKNESS;
  const pieces = shapes.map((shape, pieceIndex) => {
    const geometry = new THREERef.ExtrudeGeometry(shape, {
      depth, bevelEnabled: false, curveSegments: 16, steps: 1
    });
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    const placementCenter = geometry.boundingBox.getCenter(new THREERef.Vector3()).toArray();
    return {
      pieceIndex,
      // getPartGeometry centra cada geometría para el editor; este centro permite
      // devolver cada pieza a su coordenada original dentro del nesting.
      placementCenter,
      geometryData: {
        positions: Array.from(geometry.attributes.position.array),
        index: geometry.index ? Array.from(geometry.index.array) : null
      }
    };
  });

  return {
    pieces,
    pieceCount: pieces.length,
    sourceFormat: ext.toUpperCase(),
    thickness: depth,
    sourceName: fileName,
    materialType
  };
}

export function geometryFromStoredData(THREERef, data) {
  const geometry = new THREERef.BufferGeometry();
  geometry.setAttribute('position', new THREERef.Float32BufferAttribute(data.positions, 3));
  if (data.index?.length) geometry.setIndex(data.index);
  geometry.computeVertexNormals();
  if (!geometry.groups.length) geometry.addGroup(0, geometry.index ? geometry.index.count : geometry.attributes.position.count, 0);
  return geometry;
}

export function createLaserMaterialOptions(materialType, colorHex, opacity = 1) {
  if (materialType === 'Acrílico') {
    return { transparent: Number(opacity) < 1, opacity: Number(opacity), roughness: 0.12, metalness: 0, transmission: Number(opacity) >= 0.95 ? 0.82 : 0.15, thickness: 0.8, ior: 1.49, depthWrite: Number(opacity) >= 0.95 };
  }
  return { transparent: false, opacity: 1, roughness: 0.82, metalness: 0, transmission: 0 };
}
