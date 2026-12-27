import * as T from 'three'

const { sin, cos, PI, exp } = Math
const span = 2 * PI / 13
const vault = (r: number) => 17.5 - .0139 * r * r
const polar = (r: number, a: number, raised = 0) =>
  new T.Vector3(r * cos(a), vault(r) - raised, r * sin(a))
type Vertex = [T.Vector3, T.Color]

// All the carpentry, paint and gilt relief of one sector. The polar grid
// follows the real slope of the dome, including the mouldings on the ribs.
class Sector {
  vertices: number[] = []
  colors: number[] = []
  indices: number[] = []
  grid(nx: number, ny: number, sample: (u: number, v: number) => Vertex) {
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const [p, c] = sample(i / nx, j / ny)
      const k = this.vertices.length / 3
      this.vertices.push(p.x, p.y, p.z)
      this.colors.push(c.r, c.g, c.b)
      if (i && j) this.indices.push(k - ny - 2, k - 1, k, k - ny - 2, k, k - ny - 1)
    }
  }
  mesh(name: string, material: T.Material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const m = new T.InstancedMesh(g, material, 13)
    for (let i = 0; i < 13; i++) m.setMatrixAt(i, new T.Matrix4().makeRotationY(i * span))
    material.name = m.name = name
    return m
  }
}

export function createCeiling(): T.Group {
  const ceiling = new T.Group()
  ceiling.name = 'Voûte céleste'
  ceiling.position.z = -2
  const wood = new Sector(), gilt = new Sector(), lights = new Sector()
  const midnight = new T.Color(0x090e21), blue = new T.Color(0x213059)
  const umber = new T.Color(0x331a22), dark = new T.Color(0x180c12)
  const gold = new T.Color(0xb37536), bronze = new T.Color(0x674023), bright = new T.Color(0xe2ae63)

  // Dark ultramarine paint with ochre light around the little perimeter lamps.
  wood.grid(32, 24, (u, v) => {
    const r = .34 + 11.56 * u, a = v * span
    const pigment = .35 + .19 * sin(9 * r + 32 * a) + .13 * sin(4 * r - 68 * a)
    const c = midnight.clone().lerp(blue, pigment)
    const halo = exp(-1.95 * ((r - 10.66) ** 2 + ((v % .5 - .25) * 5.18) ** 2))
    c.add(new T.Color(0.48, .148, .026).multiplyScalar(.75 * halo))
    return [polar(r, a), c]
  })

  // radius, projection from the plaster and local pigment
  type Moulding = [number, number, T.Color][]
  function ring(dest: Sector, profile: Moulding) {
    const n = profile.length - 1
    dest.grid(n, 16, (u, v) => {
      const [r, y, color] = profile[Math.round(n * u)]
      return [polar(r, span * v, y), color]
    })
  }
  // The turned pendant steps down to the chandelier mounting plate at 15.96 m.
  ring(gilt, [[.001, 1.54, bronze], [.58, 1.535, gold], [.68, 1.46, bright],
    [.68, 1.39, bronze], [.49, 1.28, bronze], [.43, 1.11, gold],
    [.52, .85, bronze], [.9, .62, gold], [1.05, .56, bright],
    [1.1, .45, bronze], [1.07, .33, bronze], [1.27, .25, gold], [1.31, 0, bronze]])
  for (const [r, width, height] of [[1.37, .15, .24], [3.55, .22, .21], [9.68, .24, .21],
    [11.55, .34, .18]]) {
    ring(wood, [[r - width, 0, dark], [r - width * .8, height, dark],
      [r - width * .3, height, umber], [r, height + .04, umber],
      [r + width * .7, height, umber], [r + width, 0, dark]])
    for (const p of [-.68, .63]) {
      const x = r + width * p
      ring(gilt, [[x - .043, height - .03, bronze], [x - .03, height + .05, gold],
        [x, height + .069, bright], [x + .036, height + .045, gold], [x + .046, height - .04, bronze]])
    }
  }
  ring(wood, [[11.82, .07, dark], [11.89, .215, umber], [11.90, -.025, dark]])

  function spoke(r1: number, r2: number, a: number, scale: number) {
    const section: Moulding = [[-.147, 0, dark], [-.13, .081, bronze], [-.103, .088, gold],
      [-.093, .12, dark], [-.051, .167, umber], [0, .185, umber],
      [.051, .167, umber], [.093, .12, dark], [.103, .088, gold], [.13, .081, bronze], [.147, 0, dark]]
    wood.grid(7, section.length - 1, (u, v) => {
      const [w, h, color] = section[Math.round(v * (section.length - 1))]
      const r = r1 + (r2 - r1) * u
      return [polar(r, a + w * scale / r, h), color]
    })
    gilt.grid(7, 2, (u, v) => {
      const r = r1 + (r2 - r1) * u
      return [polar(r, a + (v - .5) * .064 * scale / r, v === .5 ? .22 : .169), v === .5 ? gold : bronze]
    })
  }
  spoke(1.38, 11.55, 0, 1)
  spoke(9.68, 11.55, span / 2, .8)
  spoke(1.36, 3.55, span / 2, .61)

  // Raised leaf or wire with a central fold. The paths are in the tangent
  // plane of each panel, so the scrolls can be mirrored without skewing.
  function leaf(a: number, path: (u: number) => [number, number], width: number,
    lift: number, n = 7, wire = false, hue = gold) {
    gilt.grid(n, 2, (u, v) => {
      const [r, x] = path(u), [r2, x2] = path(u + .001)
      const side = (2 * v - 1) * width * (wire ? 1 : .03 + sin(u * PI) ** .8)
      const f = side / (Math.hypot(r2 - r, x2 - x) || 1)
      const rr = r - (x2 - x) * f, xx = x + (r2 - r) * f
      return [polar(rr, a + xx / rr, lift + (v === .5 ? width * .65 : 0)), v === .5 ? hue : bronze]
    })
  }
  // Recessed lunettes and symmetrical acanthus on the principal coffers.
  const mid = span / 2
  for (const sign of [-1, 1]) {
    leaf(mid, t => [3.91 + 5.42 * t, sign * (3.91 + 5.42 * t) *
      (.174 + .032 * sin(t * PI) - .173 * (2 * t - 1) ** 12)], .032, .04, 34, true, bronze)
    for (const end of [0, 1]) {
      const start = end ? 9.35 : 3.92, dir = end ? -1 : 1, s = end ? 1 : .72
      leaf(mid, t => [start + dir * s * (.88 + (.88 - .84 * t) * -cos(2.7 * PI * t)),
        sign * s * (.62 - .62 * cos(2 * PI * t) + .29 * t)], .037, .075, 24, true)
      for (let j = 1; j < 5; j++) {
        leaf(mid, t => [start + dir * s * (.14 * j + t * (.22 + .13 * j)),
          sign * s * (.32 - .058 * j + (.29 - .035 * j) * sin(PI * t * .74))], .066, .057)
      }
    }
  }
  // Small gilt fans and fluted sunbursts. The light is confined to the
  // glass cabochon, leaving the rest of the dome in shadow.
  for (const a of [span / 4, span * 3 / 4]) {
    for (let j = -2; j <= 2; j++) {
      leaf(a, t => [1.49 + (1.81 - .22 * Math.abs(j)) * t,
        j * .137 * sin(PI * t * .76)], .079, .08, 9)
    }
    for (let i = 0; i < 16; i++) {
      const b = i * PI / 8
      const len = .44 + .14 * (i % 2) + .28 * Math.abs(sin(b))
      leaf(a, t => [10.62 + len * cos(b) * t, len * sin(b) * t], .082, .09, 5)
    }
    gilt.grid(4, 20, (u, v) => {
      const r = 10.62 + (.105 + .19 * u) * cos(v * 2 * PI)
      const x = (.105 + .19 * u) * sin(v * 2 * PI)
      return [polar(r, a + x / r, .064 + .177 * sin(PI * u)), u === .5 ? bright : bronze]
    })
    lights.grid(3, 12, (u, v) => {
      const r = 10.62 + .155 * u * cos(2 * PI * v)
      return [polar(r, a + .155 * u * sin(2 * PI * v) / r, .165 + .12 * cos(PI * u / 2)),
        new T.Color(2.1, .89, .29).multiplyScalar(1 - u * u * .72)]
    })
  }
  const options = { vertexColors: true, side: T.DoubleSide } as const
  ceiling.add(
    wood.mesh('Bleu de minuit', new T.MeshStandardMaterial({ ...options, roughness: .93 })),
    gilt.mesh('Feuille d’or', new T.MeshStandardMaterial({ ...options, roughness: .44, metalness: .64 })),
    lights.mesh('Ambre', new T.MeshBasicMaterial(options)),
  )
  return ceiling
}
