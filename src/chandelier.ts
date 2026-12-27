import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Profile = [radius: number, drop: number][]
const turn = Math.PI * 2
const point = (r: number, d: number, a: number) => new THREE.Vector3(r * Math.cos(a), -d, r * Math.sin(a))

// The ceiling fixing is the origin. The profiles use metres *down* from it.
export function createChandelier(): THREE.Group {
  const fixture = new THREE.Group()
  fixture.name = 'Lustre impérial'
  let seed = 912401
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  const bronze: THREE.BufferGeometry[] = []
  const wick: THREE.BufferGeometry[] = []
  const flame: THREE.BufferGeometry[] = []
  const beads: THREE.Matrix4[] = []
  const drops: THREE.Matrix4[] = []
  const up = new THREE.Vector3(0, 1, 0)

  function lathe(to: THREE.BufferGeometry[], profile: Profile, segments = 64, origin = new THREE.Vector3()) {
    const path = profile.map(([r, d]) => new THREE.Vector2(r, -d)).reverse()
    to.push(new THREE.LatheGeometry(path, segments).translate(origin.x, origin.y, origin.z))
  }
  function scroll(a: number, path: Profile, width: number, segments: number) {
    const curve = new THREE.CatmullRomCurve3(path.map(([r, d]) => point(r, d, a)))
    bronze.push(new THREE.TubeGeometry(curve, segments, width, 6))
  }
  function chain(n: number, radius: number, sample: (t: number) => THREE.Vector3) {
    let prev = sample(0)
    for (let i = 1; i <= n; i++) {
      const next = sample(i / n)
      const size = radius * (i % 2 ? 0.86 : 1.06)
      const axis = next.clone().sub(prev)
      const scale = new THREE.Vector3(size, axis.length() * 0.55, size)
      const q = new THREE.Quaternion().setFromUnitVectors(up, axis.normalize())
      q.multiply(new THREE.Quaternion().setFromAxisAngle(up, turn * random()))
      beads.push(new THREE.Matrix4().compose(prev.lerp(next, 0.5), q, scale))
      prev = next
    }
  }
  function pear(r: number, d: number, a: number, size: number) {
    const q = new THREE.Quaternion().setFromAxisAngle(up, turn * random())
    drops.push(new THREE.Matrix4().compose(point(r, d, a), q, new THREE.Vector3(size, size, size)))
  }

  // Cast crown, stem, pierced galleries and lower basket. The thin section
  // between turned brass mouldings stays open for light from the inner lamps.
  lathe(bronze, [[0, 0], [.48, 0], [.48, .055], [.36, .08], [.29, .15],
    [.13, .2], [.095, .28], [.12, .38], [.34, .52], [.58, .56], [.63, .62],
    [.62, .67], [.44, .69], [.27, .73], [.14, .87], [.09, .89], [.065, 1.24],
    [.15, 1.39], [.125, 1.47], [.23, 1.58], [.3, 1.65], [.26, 1.9], [.13, 2.04],
    [.075, 2.18], [.085, 2.59], [.22, 2.76], [.31, 2.81], [.3, 3.01], [.12, 3.2],
    [.055, 3.4], [.055, 4.28], [.28, 4.32], [.35, 4.4], [.31, 4.46], [.18, 4.5],
    [.12, 4.61], [.055, 4.65], [0, 4.65]], 48)
  const bands: [number, number, number][] = [
    [.77, 1.74, .045], [.77, 1.87, .036], [1.62, 2.86, .05], [1.62, 3.035, .045],
    [1.29, 3.79, .032], [.87, 4.155, .031], [.48, 4.36, .03],
  ]
  for (const [r, d, s] of bands) {
    lathe(bronze, [[r - s, d - s], [r + s, d - s], [r + 1.25 * s, d],
      [r + .7 * s, d + s], [r - s, d + s], [r - s, d - s]], 84)
  }
  pear(0, 4.63, 0, .37)

  for (let i = 0; i < 24; i++) {
    const a = turn * i / 24
    if (i % 2 === 0) {
      scroll(a, [[.13, .28], [.29, .39], [.57, .38], [.69, .48], [.62, .61]], .024, 10)
      scroll(a, [[.2, 1.7], [.46, 1.78], [.77, 1.8]], .023, 4)
      scroll(a, [[.24, 2.81], [.65, 3.01], [1.19, 3.09], [1.59, 2.95]], .03, 8)
      scroll(a, [[1.61, 3], [1.29, 3.79], [.87, 4.15], [.36, 4.4]], .014, 12)
    }
    // Alternating long and short strands form a double tent.
    chain(31, .037, t => point(.6 + 1.02 * t ** 2.38, .665 + 2.2 * t, a))
    chain(17, .034, t => point(.79 + .83 * t * t, 1.84 + 1.03 * t, a + turn / 48))
    pear(.60, .655, a, .155)
    // Each meridian crosses the bands at their real depths, even on the underside.
    for (let j = 0; j < 3; j++) {
      const ang = a + turn * (j + .5) / 72
      const rib = new THREE.CatmullRomCurve3([[1.61, 3.055], [1.29, 3.79], [.87, 4.155],
        [.48, 4.36], [.27, 4.415]].map(([r, d]) => point(r, d, ang)))
      chain(24, .047, t => rib.getPointAt(t))
    }
    pear(1.29, 3.79, a, i % 2 === 0 ? .195 : .142)
    pear(.87, 4.16, a, .127)
  }

  // Two rows of S-brackets, wax sleeves, flame-shaped bulbs, and hanging swags.
  for (const upper of [true, false]) {
    const count = upper ? 12 : 24
    const base = upper ? .77 : 1.62
    const depth = upper ? 1.8 : 2.95
    const scale = upper ? .81 : 1
    const arm = base + .585 * scale
    const step = turn / count
    for (let i = 0; i < count; i++) {
      const a = step * (i + (upper ? .25 : 0))
      const bracket = (points: Profile, width: number, n: number) =>
        scroll(a, points.map(([r, d]) => [base + scale * r, depth + scale * d]), width * scale, n)
      bracket([[-.03, .07], [.082, -.025], [.19, -.018], [.36, .174],
        [.5, .165], [.59, .09], [.585, -.018]], .027, 16)
      bracket([[.175, .026], [.19, -.13], [.292, -.23], [.405, -.203],
        [.41, -.12], [.35, -.102], [.333, -.142]], .017, 13)
      bracket([[.34, .155], [.22, .209], [.116, .173], [.116, .1], [.16, .1]], .014, 9)
      lathe(bronze, [[0, -.095], [.056, -.095], [.058, -.063], [.11, -.042],
        [.097, -.009], [.048, .01], [.02, .056], [0, .057]], 12, point(arm, depth, a))
      lathe(wick, [[0, -.283], [.034, -.283], [.04, -.075]], 10, point(arm, depth, a))
      lathe(flame, [[0, -.454], [.041, -.382], [.05, -.342], [.037, -.306],
        [0, -.277]], 12, point(arm, depth, a))
      pear(arm - .127 * scale, depth + .166 * scale, a, .23 * scale)
      pear(base + .23 * scale, depth + .197 * scale, a, .125 * scale)
      for (let j = 0; j < 2; j++) {
        chain(10, .027, t => point(base + .037, depth + .08 * Math.sin(turn * t),
          a + (t + j) * step / 2))
        chain(12, .034 - .008 * j, t => point(arm - .025, depth - .014 +
          (.245 - j * .123) * Math.sin(Math.PI * t), a + t * step))
      }
      pear(arm - .025, depth + .23, a + step / 2, .147)
      chain(17, .037, t => point(base + .066, depth + .03 + .36 * Math.sin(Math.PI * t), a + t * step * 2))
    }
  }

  // Staggered electric lamps illuminate the interior of the glass basket.
  for (const [r, d, n] of [[.45, 1.63, 6], [1.12, 2.91, 14], [1.13, 3.65, 18], [.68, 4.05, 12], [.26, 4.29, 6]]) {
    for (let i = 0; i < n; i++) {
      lathe(flame, [[0, -.12], [.059, -.062], [.068, .015], [.042, .084], [0, .107]],
        8, point(r, d, (i + .5) * turn / n))
    }
  }

  function batch(name: string, parts: THREE.BufferGeometry[], material: THREE.Material) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material)
    mesh.name = material.name = name
    fixture.add(mesh)
    for (const part of parts) part.dispose()
  }
  batch('Ormolu', bronze, new THREE.MeshStandardMaterial({
    color: 0xf8b45a, metalness: .74, roughness: .245, emissive: 0x260e01,
  }))
  batch('Ivory', wick, new THREE.MeshStandardMaterial({ color: 0xffe7bd, emissive: 0x96552a }))
  batch('Candlelight', flame, new THREE.MeshBasicMaterial({ color: new THREE.Color(13, 6.4, 1.9) }))

  // A cut has separate planar faces for hard moving glints. Tinting individual
  // facets suggests internal reflections without a transparent depth-sorting pass.
  function crystal(name: string, geometry: THREE.BufferGeometry, matrices: THREE.Matrix4[]) {
    const colors: number[] = []
    for (let i = 0; i < geometry.attributes.position.count; i += 3) {
      const lum = .075 + random() ** 2.2 * 2.1
      const tint = random() > .69 ? [.77, .91, 1.12] : [1.07, .86, .56]
      for (let j = 0; j < 3; j++) colors.push(lum * tint[0], lum * tint[1], lum * tint[2])
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true, flatShading: true, metalness: .37, roughness: .106, emissive: 0x271a10,
    })
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length)
    mesh.name = material.name = name
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, new THREE.Color().setScalar(.38 + random() ** 4 * 3.7))
    })
    fixture.add(mesh)
  }
  crystal('Octagon chains', new THREE.OctahedronGeometry(1), beads)
  const facets = new THREE.LatheGeometry([
    new THREE.Vector2(0, -1), new THREE.Vector2(.28, -.79), new THREE.Vector2(.30, -.62),
    new THREE.Vector2(.09, -.09), new THREE.Vector2(0, 0),
  ], 8)
  crystal('Pendants', facets.toNonIndexed(), drops)
  return fixture
}
