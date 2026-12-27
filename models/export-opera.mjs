// Node 24+    node models/export-opera.mjs
// Generate a standalone glTF 2.0 asset from the same geometry as the live set.
// The scene is in metres. No browser, texture downloads or compression plug-ins.
import { registerHooks } from 'node:module'
import { extname } from 'node:path'
import { writeFile } from 'node:fs/promises'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// The source uses Vite's extensionless imports. Only resolve these in our own src.
const src = new URL('../src/', import.meta.url).href
const hook = registerHooks({
  resolve(path, context, next) {
    if (context.parentURL?.startsWith(src) && path.startsWith('.') && !extname(path)) path += '.ts'
    return next(path, context)
  },
})
const { createOpera } = await import('../src/opera.ts')
hook.deregister()
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend?.()
  }
}

const hall = createOpera()
hall.updateMatrixWorld(true)
const scene = new T.Scene()
scene.name = 'Opera House'
const colors = {
  e9a648: 'Or', '9b5b2c': 'Bronze', edbc7f: 'Ivoire', '861123': 'Grenat',
  '441f1c': 'Acajou', '400813': 'Bordeaux', '180f1a': 'Ébène',
}
const materials = new Map()
function materialFor(mesh) {
  const m = mesh.material
  if (materials.has(m)) return materials.get(m)
  let out = m.clone()
  if (m.isMeshBasicMaterial && !m.map) {
    // Preserve radiance above 1.0 via KHR_materials_emissive_strength.
    const rgb = m.vertexColors ? new T.Color(1.63, .69, .225) : m.color
    const peak = Math.max(...rgb.toArray())
    out = new T.MeshStandardMaterial({
      color: 0x181208, side: m.side, emissive: rgb.clone().multiplyScalar(1 / peak),
      emissiveIntensity: peak, name: m.name || (peak > 5 ? 'Ampoules' : 'Opaline'),
    })
  } else if (m.map) {
    if (mesh.name !== 'Ombres') throw Error('Unsupported new texture on ' + mesh.name)
    out.map = null
    out.vertexColors = true
  }
  out.name ||= colors[m.color.getHexString()] || mesh.name || 'Matériau ' + materials.size
  materials.set(m, out)
  return out
}

// Keep the original soft seat footprints as transferable vertex opacity.
function footprint(mesh) {
  const src = mesh.geometry
  src.computeBoundingBox()
  const center = src.boundingBox.getCenter(new T.Vector3())
  const size = src.boundingBox.getSize(new T.Vector3())
  const g = new T.PlaneGeometry(size.x, size.z, 8, 8).rotateX(-Math.PI / 2)
  g.translate(...center.toArray())
  const { width, height, data } = mesh.material.map.image
  const rgba = []
  for (let i = 0; i < g.attributes.uv.count; i++) {
    const x = Math.round(g.attributes.uv.getX(i) * (width - 1))
    const y = Math.round(g.attributes.uv.getY(i) * (height - 1))
    rgba.push(0, 0, 0, data[4 * (x + width * y) + 3])
  }
  g.setAttribute('color', new T.Uint8BufferAttribute(rgba, 4, true))
  return g
}

// Base colours must stay in the glTF range. Each vertex occupies four bytes.
function prepare(mesh, tint = new T.Color(1, 1, 1)) {
  if (mesh.material.map) return footprint(mesh)
  const g = mesh.geometry.clone()
  const { color, normal } = g.attributes
  if (mesh.material.flatShading && !g.index) {
    // In glTF, omitting normals specifies flat triangles. These cuts have no maps.
    g.deleteAttribute('normal')
    g.deleteAttribute('uv')
  } else if (normal) {
    const n = new T.Vector3()
    for (let i = 0; i < normal.count; i++) {
      n.fromBufferAttribute(normal, i).normalize()
      if (!n.lengthSq()) n.y = -1
      normal.setXYZ(i, n.x, n.y, n.z)
    }
  }
  if (color && mesh.material.isMeshBasicMaterial) g.deleteAttribute('color')
  else if (color) {
    const bytes = new Uint8ClampedArray(color.count * 3)
    for (let i = 0; i < color.count; i++) {
      bytes[3*i] = 255 * color.getX(i) * tint.r
      bytes[3*i+1] = 255 * color.getY(i) * tint.g
      bytes[3*i+2] = 255 * color.getZ(i) * tint.b
    }
    g.setAttribute('color', new T.Uint8BufferAttribute(bytes, 3, true))
  }
  return g
}

function place(parent, node, name, transform = new T.Matrix4()) {
  node.name = name
  transform.decompose(node.position, node.quaternion, node.scale)
  node.quaternion.normalize()
  parent.add(node)
  return node
}
function part(parent, geometry, material, name, matrix) {
  return place(parent, new T.Mesh(geometry, material), name, matrix)
}
function matrixAt(mesh, i) {
  const mat = new T.Matrix4()
  mesh.getMatrixAt(i, mat)
  return mat
}
function copy(parent, child) {
  if (!child.isMesh) {
    const group = place(parent, new T.Group(), child.name, child.matrix)
    for (const c of child.children) copy(group, c)
    return
  }
  const mat = materialFor(child)
  if (!child.isInstancedMesh) {
    part(parent, prepare(child), mat, child.name, child.matrix)
    return
  }
  if (child.material.flatShading && child.instanceColor) {
    // The chandelier has thousands of tiny individually oriented crystals.
    // Bake their transforms and facet tints into a single mesh per cut.
    const pieces = []
    for (let i = 0; i < child.count; i++) {
      const tint = new T.Color()
      child.getColorAt(i, tint)
      pieces.push(prepare(child, tint).applyMatrix4(matrixAt(child, i)))
    }
    part(parent, mergeGeometries(pieces), mat, child.name, child.matrix)
    return
  }
  // Seat components and ceiling sections remain linked, editable objects.
  const group = place(parent, new T.Group(), child.name, child.matrix)
  const variants = new Map()
  for (let i = 0; i < child.count; i++) {
    const tint = new T.Color()
    if (child.instanceColor) child.getColorAt(i, tint)
    const key = Math.round(32 * tint.r)
    if (!variants.has(key)) variants.set(key, prepare(child, tint))
    part(group, variants.get(key), mat, child.name + ' ' + (i + 1), matrixAt(child, i))
  }
}

const root = place(scene, new T.Group(), hall.name, hall.matrix)
const gallery = place(root, new T.Group(), 'Loges et scène')
const structure = place(gallery, new T.Group(), 'Structure')
const bays = []
function addBay(x, z, angle) {
  const frame = new T.Matrix4().makeRotationY(angle).setPosition(x, 0, z)
  const node = place(gallery, new T.Group(), 'Loge ' + (bays.length + 1), frame)
  bays.push({ node, inverse: frame.invert() })
}
for (let i = -6; i <= 6; i++) {
  const a = i * Math.PI / 13
  addBay(-13.27 * Math.sin(a), -2 - 13.27 * Math.cos(a), a)
}
for (const side of [-1, 1]) for (let i = 0; i < 2; i++) addBay(-side * 13.27, -.125 + i * 3.75, side * Math.PI / 2)

// Recover whole repeated loges from the renderer's material batches. Verify
// every transform first and fall back to the individual pieces on layout changes.
function repeatCount(matrices) {
  const local = (b, i) => matrices[i].clone().premultiply(bays[b].inverse)
  const same = (a, b) => a.elements.every((v, i) => Math.abs(v - b.elements[i]) < .00001)
  for (let n = 1; n * bays.length <= matrices.length; n++) {
    if (!same(local(0, 0), local(1, n))) continue
    let matches = true
    for (let b = 1; b < bays.length && matches; b++) {
      const ref = b < 13 ? 0 : 13
      for (let k = 0; k < n; k++) {
        if (!same(local(b, b*n + k), local(ref, ref*n + k))) { matches = false; break }
      }
    }
    if (matches) return n
  }
  return 0
}
for (const child of hall.children) {
  if (!child.isInstancedMesh || child.instanceColor || child.name) {
    copy(root, child)
    continue
  }
  const matrices = Array.from({ length: child.count }, (_, i) => matrixAt(child, i).premultiply(child.matrix))
  const mat = materialFor(child)
  const name = mat.name + ' · ' + child.geometry.type.replace('Geometry', '')
  const model = prepare(child)
  const n = repeatCount(matrices)
  if (n) {
    for (const [start, end] of [[0, 13], [13, 17]]) {
      const paths = matrices.slice(start*n, (start+1)*n)
      const g = mergeGeometries(paths.map(m => model.clone().applyMatrix4(m.clone().premultiply(bays[start].inverse))))
      for (let i = start; i < end; i++) part(bays[i].node, g, mat, name)
    }
  }
  for (let i = n * bays.length; i < child.count; i++) part(structure, model, mat, name + ' ' + (i + 1), matrices[i])
}

// Verify all triangle counts and bounds before replacing the previous GLB.
function measure(object) {
  const box = new T.Box3()
  const p = new T.Vector3()
  let triangles = 0, nodes = 0
  object.updateMatrixWorld(true)
  object.traverse(o => {
    if (!o.isMesh) return
    const { position } = o.geometry.attributes
    const count = o.isInstancedMesh ? o.count : 1
    triangles += count * (o.geometry.index?.count ?? position.count) / 3
    nodes++
    for (let i = 0; i < count; i++) {
      const mat = o.isInstancedMesh ? matrixAt(o, i).premultiply(o.matrixWorld) : o.matrixWorld
      for (let j = 0; j < position.count; j++) box.expandByPoint(p.fromBufferAttribute(position, j).applyMatrix4(mat))
    }
  })
  return { box, triangles, nodes }
}
const data = await new GLTFExporter().parseAsync(scene, { binary: true, trs: true })
const check = await new GLTFLoader().parseAsync(data, '')
const original = measure(hall), before = measure(scene), after = measure(check.scene)
const lights = check.parser.json.materials.filter(m => m.extensions?.KHR_materials_emissive_strength)
for (const ref of [original, before]) {
  for (const k of ['min', 'max']) {
    if (!(ref.box[k].distanceTo(after.box[k]) < .0001)) throw Error('Bounds mismatch on ' + k)
  }
}
if (after.nodes !== before.nodes || after.triangles !== before.triangles ||
    after.triangles < original.triangles || !lights.length ||
    check.parser.json.extensionsUsed?.includes('EXT_mesh_gpu_instancing')) throw Error('GLB round-trip failed')
await writeFile(new URL('OperaHouse.glb', import.meta.url), new Uint8Array(data))
console.log('OperaHouse.glb', after, {
  bytes: data.byteLength, linkedMeshes: check.parser.json.meshes.length, luminousMaterials: lights.length,
})
