import * as THREE from 'three'

// One radius for every row keeps identical chairs flush along the curve.
const radius = 39, pitch = .69, first = 1.66
type Place = { x: number; z: number; cos: number; sin: number }
const chairs: Place[] = [], arms: Place[] = []
function place(row: number, distance: number): Place {
  const sin = Math.sin(distance / radius), cos = Math.cos(distance / radius)
  return { x: radius * sin, z: 2.47 - row * .9 + radius * (1 - cos), sin, cos }
}
for (let row = 0; row < 16; ++row) {
  for (const side of [-1, 1]) {
    arms.push(place(row, side * (first - pitch / 2)))
    for (let col = 0; col < 11; ++col) {
      const distance = side * (first + col * pitch)
      const p = place(row, distance)
      if (Math.hypot(Math.abs(p.x) + .39, Math.min(0, p.z + 1.65)) > 10.8) break
      chairs.push(p)
      arms.push(place(row, distance + side * pitch / 2))
    }
  }
}

/** Circle against the local rectangle of the seat, including its two shared arms. */
export function isSeat(x: number, z: number): boolean {
  if (Math.abs(x) < 1.1 || Math.abs(x) > 9.2 || z > 4 || z < -11.6) return false
  for (const p of chairs) {
    const dx = x - p.x, dz = z - p.z
    if (Math.abs(dx) > .7 || Math.abs(dz) > .7) continue
    const a = Math.max(0, Math.abs(dx * p.cos + dz * p.sin) - .384)
    const b = Math.max(0, Math.abs(dz * p.cos - dx * p.sin + .015) - .286)
    if (a * a + b * b <= .16 ** 2) return true
  }
  return false
}

type Point = [x: number, z: number]
type Ring = [y: number, width: number, depth: number, centerZ: number, crown: number, shade: number]
const rounded: Point[] = [
  [-1, 0], [-.92, .81], [-.56, 1], [0, 1.01], [.56, 1], [.92, .81],
  [1, 0], [.94, -.78], [.59, -.99], [0, -1], [-.59, -.99], [-.94, -.78],
]
const oval: Point[] = [
  [-1, -.8], [-1, .75], [-.82, 1], [.82, 1], [1, .75], [1, -.8], [.82, -1], [-.82, -1],
]
const rectangle: Point[] = [[-1, 1], [1, 1], [1, -1], [-1, -1]]

// Sweep shaped sections vertically. The rings also encode occlusion in the folds,
// the darker reverse side, and the raised sheen at the edge of the upholstery.
function shell(path: Point[], sections: Ring[]) {
  const positions: number[] = [], colors: number[] = [], index: number[] = []
  const n = path.length
  for (let j = 0; j < sections.length; ++j) {
    const [y, width, depth, z, crown, shade] = sections[j]
    for (let i = 0; i < n; ++i) {
      const [u, v] = path[i]
      positions.push(width * u, y + crown * (1 - u * u), z + v * depth)
      const c = shade * (v < 0 ? .58 : 1) * (1 - .13 * u ** 2)
      colors.push(c, c, c)
      if (j) {
        const a = (j - 1) * n + i, b = (j - 1) * n + (i + 1) % n
        index.push(a, b, a + n, b, b + n, a + n)
      }
    }
  }
  for (const top of [false, true]) {
    const end = top ? sections.length - 1 : 0
    const [y, , , z, crown, shade] = sections[end]
    const center = positions.length / 3
    positions.push(0, y + crown, z)
    colors.push(shade, shade, shade)
    for (let i = 0; i < n; ++i) {
      const a = end * n + i, b = end * n + (i + 1) % n
      index.push(center, top ? a : b, top ? b : a)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

export function createSeats(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Fauteuils d’orchestre'
  group.position.y = -.85
  const wood = new THREE.MeshStandardMaterial({
    color: 0x512315, vertexColors: true, roughness: .3, metalness: .08,
  })
  const velvet = new THREE.MeshPhysicalMaterial({
    color: 0xa20927, vertexColors: true, roughness: .91,
    sheen: .85, sheenColor: 0xb33845, sheenRoughness: .65,
  })
  const gilding = new THREE.MeshStandardMaterial({
    color: 0xe9ab53, roughness: .32, metalness: .63,
  })
  const transform = new THREE.Matrix4()
  function batch(name: string, sites: Place[], geo: THREE.BufferGeometry, mat: THREE.Material) {
    const mesh = new THREE.InstancedMesh(geo, mat, sites.length)
    mesh.name = name
    sites.forEach(({x, z, sin, cos}, i) => {
      transform.set(cos, 0, -sin, x, 0, 1, 0, 0, sin, 0, cos, z, 0, 0, 0, 1)
      mesh.setMatrixAt(i, transform)
      if (mat === velvet) {
        const tint = .83 + .15 * Math.sin(i * 171.11)
        mesh.setColorAt(i, new THREE.Color(tint, tint * .95, tint))
      }
    })
    group.add(mesh)
  }

  batch('Dossiers', chairs, shell(rounded, [
    [.32, .28, .055, -.147, 0, .24],
    [.45, .289, .068, -.155, 0, .32],
    [.53, .287, .077, -.167, 0, .55],
    [.71, .287, .067, -.201, .02, .86],
    [.85, .297, .078, -.216, .055, .96],
    [.91, .297, .075, -.225, .082, .93],
    [.944, .286, .068, -.227, .076, 1.1],
    [.97, .26, .052, -.232, .067, 1.23],
    [.985, .238, .025, -.232, .057, 1.04],
  ]), velvet)
  batch('Coussins', chairs, shell(oval, [
    [.332, .27, .193, .045, 0, .23],
    [.372, .296, .222, .045, 0, .54],
    [.427, .303, .224, .045, .004, .91],
    [.461, .294, .211, .043, -.003, 1.16],
    [.478, .248, .176, .04, -.01, .79],
  ]), velvet)

  // A narrow raised brass bead follows the arched silhouette of the back.
  const profile = new THREE.CatmullRomCurve3([
    [-.294, .66, -.165], [-.299, .87, -.177], [-.286, .945, -.177],
    [-.232, .982, -.182], [0, 1.036, -.184],
    [.232, .982, -.182], [.286, .945, -.177], [.299, .87, -.177], [.294, .66, -.165],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z)))
  batch('Passepoil', chairs, new THREE.TubeGeometry(profile, 12, .006, 3), gilding)
  batch('Joues', arms, shell(rectangle, [
    [0, .042, .201, -.018, 0, .23],
    [.059, .043, .196, -.018, 0, .57],
    [.085, .027, .162, -.024, 0, .33],
    [.362, .03, .185, -.022, 0, .57],
    [.555, .024, .193, -.011, 0, .87],
    [.604, .034, .202, 0, 0, .7],
  ]), wood)
  batch('Accoudoirs', arms, shell(oval, [
    [.604, .038, .231, .005, 0, .58],
    [.631, .043, .241, .005, 0, 1.2],
    [.656, .03, .222, .002, .003, 1.35],
  ]), wood)
  batch('Bandeaux', arms, new THREE.BoxGeometry(.075, .013, .415).translate(0, .6, 0), gilding)

  // Soft, occluded footprint on the flat auditorium floor, independent of shadow-map quality.
  const n = 40, pixels = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const u = (i % n + .5) * 2 / n - 1, v = (Math.floor(i / n) + .5) * 2 / n - 1
    pixels[4 * i + 3] = 222 * Math.max(0, 1 - u ** 4 - v ** 2) ** 2
  }
  const shadow = new THREE.DataTexture(pixels, n, n)
  shadow.magFilter = shadow.minFilter = THREE.LinearFilter
  shadow.needsUpdate = true
  batch('Ombres', chairs, new THREE.PlaneGeometry(1, .89).rotateX(-Math.PI / 2).translate(0, .006, 0),
    new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }))
  return group
}
