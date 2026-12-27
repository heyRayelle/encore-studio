import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const { PI, sin, cos, exp, abs, pow } = Math
const tau = PI * 2
const V = T.Vector3
type Sample = [p: T.Vector3, occlusion: number]
type Surface = (u: number, v: number) => Sample
type Batch = T.BufferGeometry[]

/** A cloth patch parametrized by its cut edges. The vertex colours carry
 * only local occlusion and pile variation, leaving illumination to the scene. */
function patch(batch: Batch, nu: number, nv: number, point: Surface, reverse = false) {
  const geometry = new T.PlaneGeometry(1, 1, nu, nv)
  const positions = geometry.getAttribute('position')
  const colors = new Float32Array(positions.count * 3)
  for (let j = 0; j <= nv; ++j) {
    for (let i = 0; i <= nu; ++i) {
      const k = j * (nu + 1) + i
      const [p, ao] = point(i / nu, 1 - j / nv)
      positions.setXYZ(k, p.x, p.y, p.z)
      colors.fill(ao, k * 3, k * 3 + 3)
    }
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  if (reverse) geometry.index!.array.reverse()
  geometry.computeVertexNormals()
  batch.push(geometry)
}

function cord(batch: Batch, path: (t: number) => T.Vector3, steps: number,
              radius: number, closed = false, shade = 1) {
  const knots = Array.from({length: steps + (closed ? 0 : 1)}, (_, i) => path(i / steps))
  const geo = new T.TubeGeometry(new T.CatmullRomCurve3(knots, closed), steps, radius, 5, closed)
  geo.setAttribute('color', new T.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3).fill(shade), 3))
  batch.push(geo)
}

function tassel(metal: Batch, anchor: T.Vector3, scale: number) {
  // Turned finial, wire-bound collar and a separate fluted silk skirt.
  const profile = [
    [0, .012, .5], [.04, .09, 1], [.13, .132, .95], [.19, .112, .76],
    [.228, .072, .34], [.25, .111, 1], [.28, .117, .72], [.31, .096, .45],
    [.36, .14, .85], [.39, .13, .35],
  ]
  patch(metal, 14, profile.length - 1, (u, v) => {
    const [y, r, shade] = profile[Math.round(v * (profile.length - 1))]
    return [new V(r * cos(u * tau), -y, r * sin(u * tau)).multiplyScalar(scale).add(anchor), shade]
  })
  patch(metal, 36, 4, (u, v) => {
    const a = tau * u + .2 * v
    const twill = cos(tau * u * 18)
    const r = .111 + .075 * v * v + .019 * twill
    const h = .385 + v * (.57 + .023 * sin(5 * a) + .02 * twill)
    return [new V(r * cos(a), -h, r * sin(a)).multiplyScalar(scale).add(anchor),
      (.61 + .32 * twill) * (.68 + .32 * sin(v * PI))]
  })
}

export function createCurtains(): T.Group {
  const drapes = new T.Group()
  drapes.name = 'Grande draperie'
  const velvet = new T.MeshPhysicalMaterial({
    color: 0xb10721, roughness: .93, vertexColors: true, side: T.DoubleSide,
    sheen: .78, sheenColor: 0x98283b, sheenRoughness: .72,
  })
  const braid = new T.MeshStandardMaterial({
    color: 0xf4bc55, roughness: .37, metalness: .56, vertexColors: true, side: T.DoubleSide,
  })
  function sew(name: string, fabric: Batch, trim: Batch) {
    for (const [pieces, material, suffix] of [[fabric, velvet, 'velours'], [trim, braid, 'galon']] as const) {
      const mesh = new T.Mesh(mergeGeometries(pieces), material)
      mesh.name = name + ' · ' + suffix
      drapes.add(mesh)
    }
  }

  // The two closed rear drops touch at centre stage. Their folds gradually
  // wander and change depth as the fabric loosens towards the polished floor.
  for (const side of [-1, 1]) {
    const cloth: Batch = [], trim: Batch = []
    const backdrop: Surface = (u, v) => {
      const x = u * 11.08
      const bottom = exp(-v * 22)
      const a = tau * (19 * u + .122 * sin(23 * u + side) + .06 * sin(47 * u + v * 7)
        + .122 * sin(u * 10 + v * 4) * (1 - v) + bottom * .066 * sin(x * 4))
      const wave = .79 * cos(a) - .18 * cos(2 * a + .45) + .085 * sin(3 * a + x)
      const ripple = .034 * sin(7 * x + v * 38) * bottom
      const fullness = .22 + .037 * cos(41 * u + 5 * v) + .03 * bottom
      const z = 15.74 - fullness * wave - .044 * cos(x * 1.9 + v * 4) + ripple
      const y = -.035 + 15.79 * v + ripple
      const occlusion = (.065 + .82 * pow(.5 + .5 * cos(a), .94))
        * (.76 + .16 * sin(x * 3 + v) + .08 * sin(31 * u + side))
        * (1 - .62 * bottom - .36 * pow(v, 9))
      return [new V(side * x, y, z), occlusion]
    }
    patch(cloth, 266, 25, backdrop, side > 0)
    for (const [h, width] of [[.21, .043], [.304, .013]]) {
      patch(trim, 266, 1, (u, v) => {
        const [p, ao] = backdrop(u, (h + v * width) / 15.79)
        p.z -= .009
        return [p, .22 + .77 * ao]
      }, side > 0)
    }
    cord(trim, t => backdrop(.001, t)[0].add(new V(0, 0, -.018)), 28, .016, false, .63)
    sew('Fond ' + side, cloth, trim)
  }

  // A continuous section around each tied wing lets the player view both
  // faces from the stage, the aisle or the orchestra without a flat edge.
  const waist = 4.62
  for (const side of [-1, 1]) {
    const cloth: Batch = [], trim: Batch = []
    const wing: Surface = (u, v) => {
      const a = tau * u
      const y = -.045 + 15.78 * v
      const dy = y - waist
      const gather = .65 * exp(-dy * dy / 4.1) + .35 * exp(-dy * dy / .23)
      const fan = pow(Math.max(0, dy / 11), 1.74)
      const inner = 7.35 + .75 * gather - 2.62 * fan - .18 * pow(Math.max(0, -dy / waist), 2)
      const outer = 10.36 - .56 * gather + .29 * fan
      const phase = 16 * a + .45 * sin(5 * a + side) + .29 * sin(3 * a + v * 8) +
        .86 * sin(2 * a) * (1 - gather) + .13 * sin(7 * a + v * 20)
      const ridge = .86 * cos(phase) - .2 * cos(2 * phase + .3) + .05 * sin(3 * phase)
      const amplitude = (.16 - .109 * gather) * (1 + .16 * cos(3 * a + 10 * v))
      const w = .5 * (outer - inner), depth = .47 - .24 * gather
      const x = inner + w - (w + ridge * amplitude) * cos(a)
      const z = 6.45 + (depth + amplitude * ridge) * sin(a)
      const shade = (.055 + .97 * pow(.5 + .5 * cos(phase), .87))
        * (.86 + .13 * cos(5 * a + 8 * v))
        * (1 - .47 * pow(gather, 3) - .69 * exp(-v * 37) - .51 * pow(v, 5))
      return [new V(side * x, y, z), shade]
    }
    patch(cloth, 176, 42, wing, side < 0)
    for (const u of [0, .018, .982]) {
      cord(trim, v => wing(u, v)[0].add(new V(-side * .009, 0, .012 * sin(u * tau))),
        52, u === 0 ? .028 : .011, false, u === 0 ? 1 : .79)
    }
    for (const h of [.19, .268]) {
      cord(trim, t => wing(t, h / 15.78)[0], 176, h < .2 ? .024 : .013, true, .79)
    }
    // The ties stay a little loose below the gathered waist.
    for (let i = 0; i < 3; ++i) {
      cord(trim, t => {
        const a = tau * t
        return new V(side * (8.95 - (.985 + .035 * i) * cos(a)),
          waist + .105 * (i - 1) + (.13 - .06 * i) * cos(a) - .11 * sin(a) ** 2,
          6.45 + (.35 + .025 * i) * sin(a))
      }, 48, i === 1 ? .069 : .046, true, i === 1 ? .8 : 1)
    }
    for (const face of [-1, 1]) {
      const origin = new V(side * 8, waist + .08, 6.45 + .105 * face)
      for (let i = 0; i < 2; ++i) {
        const end = new V(side * (7.49 + .323 * i), waist - .54 - .42 * i, 6.45 + face * (.36 + .21 * i))
        cord(trim, t => new V(
          origin.x + (end.x - origin.x) * sin(t * PI / 2),
          origin.y + (end.y - origin.y) * t * t,
          origin.z + (end.z - origin.z) * sin(t * PI / 2)), 14, .033)
        tassel(trim, end, i === 0 ? 1.03 : .83)
      }
    }
    sew('Rideau ' + side, cloth, trim)
  }

  // Five hanging swags with a deeper central festoon. The cloth curves and
  // pleats on both sides converge into the same scalloped lower seam.
  const pelmet: Batch = [], lace: Batch = []
  const anchors = [-7.95, -5.64, -2.22, 2.22, 5.64, 7.95]
  for (let i = 0; i < anchors.length - 1; ++i) {
    const x0 = anchors[i], width = anchors[i + 1] - x0
    const sag = [1.83, 2.04, 2.39, 2.04, 1.83][i]
    function lower(u: number) {
      return 14.52 - sag * pow(Math.max(0, sin(PI * u)), .76)
    }
    for (const face of [-1, 1]) {
      const swag: Surface = (u, v) => {
        const belly = sin(PI * u)
        const a = tau * (v * 4.33 + .081 * sin(PI * v) * cos(9 * u) + .028 * sin(6 * u))
        const wave = sin(a) - .18 * cos(2 * a)
        const h = lower(u)
        // Tuck the outer pleats inside the side curtains.
        const tuck = 1 - .94 * T.MathUtils.smoothstep(abs(x0 + u * width), 5.6, 6.48)
        const depth = tuck * (.15 + .12 * wave) * (.56 + .44 * belly) * (1 - exp(-v * 25))
        return [new V(x0 + u * width, h + (15.76 - h) * v, 6.45 + face * depth),
          (.15 + .76 * (.5 + .5 * sin(a))) * (.67 + .33 * belly) * (1 - .67 * v ** 5)]
      }
      patch(pelmet, 34, 36, swag, face < 0)
      patch(lace, 34, 1, (u, v) => {
        const [p] = swag(u, .052 + .014 * v)
        p.z += face * .01
        return [p, .83]
      }, face < 0)
    }
    cord(lace, u => new V(x0 + width * u, lower(u), 6.45), 34, .046)
    // Hanging bullion fringe, with longer drops at the gathered seams.
    const count = Math.round(width * 11)
    for (let k = 0; k < count; ++k) {
      const u = (k + .5) / count
      const x = x0 + u * width, y = lower(u)
      const length = .136 + .035 * cos(u * tau * 5) + .026 * (k % 2)
      patch(lace, 5, 2, (angle, v) => {
        const r = v === .5 ? .023 : .015
        return [new V(x + r * cos(tau * angle), y - length * v, 6.45 + r * sin(tau * angle)), .98 - .41 * v]
      })
    }
    if (i) {
      for (const face of [-1, 1]) {
        tassel(lace, new V(x0, 14.56, 6.45 + .155 * face), .84)
      }
    }
  }
  sew('Lambrequin', pelmet, lace)
  return drapes
}
