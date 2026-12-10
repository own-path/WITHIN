// Self-contained voxel traveler for WITHIN.
// Usage:
//   import {createTraveler, TRAVELERS} from './traveler.js'
//   const t = createTraveler('raincoat')   // or 'commuter', 'artist'
//   scene.add(t.group)
//   each frame: t.update({moving, time, dt})
//   swap look:  t.setLook('artist')
// Faces +x, stands on y=0, about 3.5 units tall before scaling.
import {
  BoxGeometry, CanvasTexture, Color, Group, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, PlaneGeometry, SRGBColorSpace, AdditiveBlending,
} from 'three'

export const TRAVELERS = {
  raincoat: {
    name: 'Mira', blurb: 'Yellow raincoat, red scarf',
    coat: '#e8b23a', coatDark: '#b9852a', trim: '#f4d27a', scarf: '#c8443a',
    pants: '#2f3a48', boots: '#3a2a22', skin: '#e3b08f', hair: '#2b1d17',
    hat: 'hood', pack: '#4a5a52', packStrap: '#2c3631', eye: '#1a1414',
  },
  commuter: {
    name: 'Theo', blurb: 'Rust wool coat, grey beanie',
    coat: '#b35a3f', coatDark: '#7e3b2a', trim: '#d68a63', scarf: '#e9dcc0',
    pants: '#3a4146', boots: '#22282c', skin: '#a8714f', hair: '#1c1512',
    hat: 'beanie', hatColor: '#8a9298', pack: '#55606a', packStrap: '#323a40', eye: '#120d0b',
  },
  artist: {
    name: 'Ines', blurb: 'Teal jacket, black beret',
    coat: '#2f8f8a', coatDark: '#1f625e', trim: '#7cc7bf', scarf: '#f0c24b',
    pants: '#2a2630', boots: '#5a3a2a', skin: '#f0c9a8', hair: '#7a3d22',
    hat: 'beret', hatColor: '#1d1c22', pack: '#8a5a3a', packStrap: '#5a3a26', eye: '#1a1414',
  },
}

const cube = new BoxGeometry()
const quad = new PlaneGeometry()

function haloTexture() {
  const map = document.createElement('canvas')
  map.width = map.height = 64
  const g = map.getContext('2d')
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, '#ffe2b066')
  r.addColorStop(.45, '#ffcf8a26')
  r.addColorStop(1, '#ffc07000')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  const t = new CanvasTexture(map)
  t.colorSpace = SRGBColorSpace
  return t
}

export function createTraveler(look = 'raincoat') {
  const mats = new Map()
  // Slight self-glow keeps the figure readable against the night street.
  const mat = (color, glow = .14) => {
    const key = color + glow
    if (!mats.has(key)) {
      const c = new Color(color)
      mats.set(key, new MeshLambertMaterial({color: c, emissive: c.clone().multiplyScalar(glow)}))
    }
    return mats.get(key)
  }
  const parts = []
  const box = (parent, x, y, z, w, h, d, role) => {
    const m = new Mesh(cube)
    m.position.set(x, y, z)
    m.scale.set(w, h, d)
    m.userData.role = role
    parent.add(m)
    parts.push(m)
    return m
  }

  const group = new Group()
  const body = new Group()      // bobs while walking / breathing
  group.add(body)

  const halo = new Mesh(quad, new MeshBasicMaterial({map: haloTexture(), transparent: true, depthWrite: false, blending: AdditiveBlending}))
  halo.rotation.x = -Math.PI / 2
  halo.position.y = .04
  halo.scale.set(3.4, 3.4, 1)
  halo.renderOrder = 1
  group.add(halo)

  // Legs pivot at the hip so they swing instead of sliding.
  const legs = [-1, 1].map(side => {
    const hip = new Group()
    hip.position.set(0, 1.28, side * .2)
    box(hip, 0, -.52, 0, .28, 1.04, .28, 'pants')
    box(hip, .08, -1.16, 0, .46, .24, .34, 'boots')
    box(hip, .2, -1.25, 0, .2, .06, .34, 'boots')   // toe cap
    group.add(hip)
    return hip
  })

  // Coat: skirt, torso, front placket, belt, collar.
  box(body, 0, 1.42, 0, .74, .46, .82, 'coatDark')
  box(body, 0, 2.02, 0, .7, .9, .78, 'coat')
  box(body, .36, 1.95, 0, .04, .95, .14, 'trim')
  box(body, .36, 2.2, .2, .03, .1, .1, 'trim')
  box(body, 0, 1.62, 0, .76, .1, .84, 'coatDark')
  // Scarf with a tail that trails behind.
  box(body, 0, 2.52, 0, .66, .16, .74, 'scarf')
  const tail = box(body, -.34, 2.24, .2, .1, .5, .18, 'scarf')

  // Backpack
  box(body, -.5, 2.04, 0, .3, .76, .58, 'pack')
  box(body, -.62, 1.86, 0, .08, .3, .44, 'packStrap')
  box(body, 0, 2.08, .3, .74, .07, .07, 'packStrap')
  box(body, 0, 2.08, -.3, .74, .07, .07, 'packStrap')

  // Arms pivot at the shoulder.
  const arms = [-1, 1].map(side => {
    const shoulder = new Group()
    shoulder.position.set(0, 2.38, side * .5)
    box(shoulder, 0, -.38, 0, .24, .8, .24, 'coat')
    box(shoulder, 0, -.72, 0, .26, .1, .26, 'coatDark')
    box(shoulder, 0, -.86, 0, .2, .18, .2, 'skin')
    body.add(shoulder)
    return shoulder
  })

  // Head
  const head = new Group()
  head.position.set(0, 2.6, 0)
  body.add(head)
  box(head, 0, .34, 0, .6, .62, .6, 'skin')
  box(head, .31, .38, .13, .03, .1, .08, 'eye')
  box(head, .31, .38, -.13, .03, .1, .08, 'eye')
  box(head, .32, .26, 0, .05, .08, .08, 'skin')          // nose
  box(head, .31, .2, .2, .02, .06, .1, 'cheek')
  box(head, .31, .2, -.2, .02, .06, .1, 'cheek')
  const hair = [
    box(head, -.04, .68, 0, .64, .14, .64, 'hair'),
    box(head, -.26, .4, 0, .14, .5, .64, 'hair'),
    box(head, .24, .58, .12, .12, .1, .36, 'hair'),       // fringe
  ]
  const hats = {
    hood: [
      box(head, -.06, .72, 0, .72, .16, .72, 'coat'),
      box(head, -.34, .38, 0, .14, .72, .72, 'coat'),
      box(head, -.04, .38, .34, .62, .72, .06, 'coat'),
      box(head, -.04, .38, -.34, .62, .72, .06, 'coat'),
      box(head, .3, .7, 0, .08, .08, .72, 'trim'),
    ],
    beanie: [
      box(head, 0, .72, 0, .66, .2, .66, 'hat'),
      box(head, 0, .62, 0, .68, .08, .68, 'hatDark'),
      box(head, 0, .88, 0, .16, .12, .16, 'hat'),
    ],
    beret: [
      box(head, -.06, .7, 0, .74, .12, .7, 'hat'),
      box(head, 0, .8, 0, .06, .08, .06, 'hat'),
    ],
  }

  let current
  let phase = 0
  let swing = 0
  function setLook(name) {
    const p = TRAVELERS[name] || TRAVELERS.raincoat
    current = name in TRAVELERS ? name : 'raincoat'
    const hat = new Color(p.hatColor || p.coat)
    const colors = {
      ...p,
      hat: '#' + hat.getHexString(),
      hatDark: '#' + hat.clone().multiplyScalar(.7).getHexString(),
      cheek: '#' + new Color(p.skin).lerp(new Color('#d0605a'), .35).getHexString(),
    }
    for (const m of parts) {
      const role = m.userData.role
      m.material = mat(colors[role], role === 'eye' ? 0 : role === 'skin' || role === 'cheek' ? .2 : .14)
    }
    for (const [kind, meshes] of Object.entries(hats)) for (const m of meshes) m.visible = kind === p.hat
    hair[0].visible = p.hat !== 'hood'
    hair[2].visible = p.hat !== 'beanie'
  }
  setLook(look)

  // moving: is the player walking. time: seconds. dt: seconds since last frame.
  function update({moving = false, time = 0, dt = 1 / 60} = {}) {
    dt = Math.min(.05, Math.max(0, dt))
    swing += ((moving ? 1 : 0) - swing) * Math.min(1, dt * 10)
    if (moving) phase += dt * 10
    const s = Math.sin(phase) * swing
    legs[0].rotation.z = s * .6
    legs[1].rotation.z = -s * .6
    arms[0].rotation.z = -s * .55
    arms[1].rotation.z = s * .55
    arms[0].rotation.x = -.06
    arms[1].rotation.x = .06
    const breathe = Math.sin(time * 2.2) * .02 * (1 - swing)
    body.position.y = Math.abs(Math.cos(phase)) * .1 * swing + breathe
    body.rotation.z = -.06 * swing                          // lean into the walk
    head.rotation.z = Math.sin(phase * 2) * .03 * swing
    head.rotation.y = Math.sin(time * .5) * .12 * (1 - swing)  // idle look-around
    tail.rotation.z = -.25 * swing + Math.sin(phase * 2 + 1) * .12 * swing
    halo.material.opacity = .85 + Math.sin(time * 1.5) * .1
  }

  return {group, update, setLook, get look() { return current }, looks: Object.keys(TRAVELERS)}
}
