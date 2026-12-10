// Paris street for WITHIN, built in the same blocky night style as street.js.
// Standalone: it only builds a Group, so the game can add it to its own scene.
//
//   import {buildParis} from './paris.js'
//   const paris = buildParis()
//   scene.add(paris.group)
//   // each frame: paris.update(elapsedSeconds, reducedMotion)
//
// Coordinates follow the Toronto block: street runs along x (-50..162),
// tram rails at z=-8 and z=4, buildings behind (negative z), the Seine in front.
import {
  BoxGeometry, CanvasTexture, Color, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace,
} from 'three'

const cube = new BoxGeometry()
const face = new PlaneGeometry()
const paint = new Map()

function material(color, flat = false) {
  const key = color + (flat ? '!' : '')
  if (!paint.has(key)) paint.set(key, flat ? new MeshBasicMaterial({color}) : new MeshLambertMaterial({color}))
  return paint.get(key)
}

function block(parent, x, y, z, w, h, d, color, flat = false) {
  const mesh = new Mesh(cube, typeof color === 'string' ? material(color, flat) : color)
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  parent.add(mesh)
  return mesh
}

function surface(parent, x, y, z, w, d, mat) {
  const mesh = new Mesh(face, mat)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(x, y, z)
  mesh.scale.set(w, d, 1)
  parent.add(mesh)
  return mesh
}

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function poolTexture() {
  const map = document.createElement('canvas')
  map.width = map.height = 64
  const g = map.getContext('2d')
  const light = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  light.addColorStop(0, '#f0c98aa8')
  light.addColorStop(.25, '#e6b97272')
  light.addColorStop(.6, '#d9a25a30')
  light.addColorStop(1, '#c88b4200')
  g.fillStyle = light
  g.fillRect(0, 0, 64, 64)
  const texture = new CanvasTexture(map)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = NearestFilter
  return texture
}

let poolMaterial
const shadowMaterial = new MeshBasicMaterial({color: '#111820', transparent: true, opacity: .46, depthWrite: false})

// Ornate Paris lamp: dark green post, lantern head.
function lamp(parent, x, z, on = true) {
  block(parent, x, .3, z, 1.2, .6, 1.2, '#2c3a33')
  block(parent, x, 3.6, z, .34, 6.6, .34, '#24302a')
  block(parent, x, 6.9, z, .8, .2, .8, '#2c3a33')
  const bulb = block(parent, x, 7.5, z, .62, .9, .62, on ? '#ffe7b5' : '#6f6b60', true)
  block(parent, x, 8.1, z, .9, .25, .9, '#24302a')
  const glow = surface(parent, x, .043, z, 30, 26, poolMaterial)
  glow.visible = on
  return {bulb, glow}
}

function rails(parent, start, end, z, y = .018) {
  for (const off of [-1.35, 1.35]) {
    for (const [h, w, color] of [[.17, .51, '#252a2b'], [.18, .19, '#a0957d']]) {
      block(parent, (start + end) / 2, y + h / 2, z + off, end - start, h, w, color)
    }
  }
  for (let x = start + 2; x < end; x += 3.5) block(parent, x, y + .035, z, .32, .08, 3.9, '#343535')
}

function ground(parent) {
  // Cobbled road, pavement, quay and river.
  block(parent, 55, -1, 0, 214, 2, 31, '#3a3d40')
  block(parent, 55, -.46, -37, 218, 1.65, 43, '#575652')
  block(parent, 54, .095, -15.78, 211, .33, .61, '#7a776c')
  block(parent, 55, -.6, 19.5, 218, 1.4, 8, '#5d5a52')
  block(parent, 55, .2, 16, 214, .5, .5, '#77725f')
  block(parent, 55, -3.2, 34, 220, 1, 22, '#13232c')
  surface(parent, 55, -2.6, 34, 220, 22, material('#1a3340'))
  const random = seeded(7341)
  const cobbles = new InstancedMesh(cube, new MeshLambertMaterial(), 420)
  const m = new Matrix4()
  for (let i = 0; i < 420; i++) {
    m.makeScale(.5 + random() * 2.4, .02, .4 + random() * .6)
    m.setPosition(-45 + random() * 205, .006, -13 + random() * 27)
    cobbles.setMatrixAt(i, m)
    cobbles.setColorAt(i, new Color(i % 5 === 0 ? '#57544b' : i % 2 ? '#323538' : '#46474a'))
  }
  parent.add(cobbles)
  // Wavelets on the Seine catching lamp light.
  const waves = new InstancedMesh(cube, new MeshBasicMaterial({color: '#c9a86a', transparent: true, opacity: .35}), 70)
  for (let i = 0; i < 70; i++) {
    m.makeScale(1 + random() * 3, .02, .15)
    m.setPosition(-45 + random() * 205, -2.55, 26 + random() * 16)
    waves.setMatrixAt(i, m)
  }
  parent.add(waves)
  rails(parent, -50, 162, -8)
  rails(parent, -50, 162, 4)
}

// Haussmann block: cream stone, iron balconies, zinc mansard roof.
function haussmann(parent, x, z, w, floors, d, stone = '#b9ab8c') {
  const h = floors * 3.6 + 2
  block(parent, x, h / 2, z, w, h, d, stone)
  block(parent, x, 2, z + d / 2 + .1, w, 4, .2, '#8f8670')
  block(parent, x, h + .25, z, w + .6, .5, d + .6, '#9a8e72')
  block(parent, x, h + 2, z - .4, w - .4, 3, d - 1.6, '#5c6a72')
  block(parent, x, h + 3.7, z - .4, w - 2.2, .5, d - 3, '#4b575e')
  for (let c = -w / 2 + 2; c < w / 2 - 1; c += 3) {
    block(parent, x + c, h + 2, z + d / 2 - 1.15, 1.1, 1.3, .5, '#7c8a90')
    block(parent, x + c, h + 4.4, z - 3, .7, 1.5, .7, '#9a6b55')
  }
  for (let f = 0; f < floors; f++) {
    const y = 5 + f * 3.6
    if (f === 1 || f === floors - 1) block(parent, x, y - 1.2, z + d / 2 + .5, w - .4, .14, .9, '#1d2124')
    for (let c = -w / 2 + 2; c < w / 2 - 1; c += 3) {
      const lit = Math.abs(Math.floor(c * 13) + f * 7 + Math.floor(x)) % 5 === 0
      block(parent, x + c, y, z + d / 2 + .06, 1.3, 2.3, .17, lit ? '#e2b877' : '#2b3439', lit)
      block(parent, x + c, y + 1.3, z + d / 2 + .15, 1.6, .25, .3, '#cbbf9f')
    }
  }
}

// Café with striped awning and tables on the pavement.
function cafe(parent, x, z) {
  block(parent, x, 2.2, z, 14, .2, 3.5, '#8e3b33')
  for (let i = -6; i <= 6; i += 2) block(parent, x + i, 2.1, z + 1.76, 1, .5, .1, i % 4 ? '#e8dcc4' : '#8e3b33')
  block(parent, x, 1.6, z - 1.6, 13, 2.6, .2, '#e0b26e', true)
  for (const dx of [-4.5, 0, 4.5]) {
    block(parent, x + dx, .9, z + 4, .2, 1.8, .2, '#2a2a2a')
    block(parent, x + dx, 1.85, z + 4, 1.6, .12, 1.6, '#c9c2ae')
    for (const s of [-1.2, 1.2]) block(parent, x + dx + s, .5, z + 4, .8, 1, .8, '#6b4a33')
  }
}

// Art nouveau metro entrance: green arch and amber sign.
function metro(parent, x, z) {
  for (const s of [-2.2, 2.2]) {
    block(parent, x + s, 2.5, z, .35, 5, .35, '#3f6b4f')
    block(parent, x + s * .7, 5.1, z, 1.8, .3, .3, '#3f6b4f')
  }
  block(parent, x, 5.4, z, 3, .7, .25, '#e7b45a', true)
  block(parent, x, 1.2, z - 2, 4.6, .3, 3.5, '#4e5a52')
  for (const s of [-2.2, 2.2]) block(parent, x + s, 1, z - 2, .2, 2, 3.5, '#3f6b4f')
}

function planeTree(parent, x, z) {
  block(parent, x, .2, z, 2.4, .4, 2.4, '#3d3a33')
  block(parent, x, 3, z, .5, 5.6, .5, '#8a8170')
  for (const [dx, dy, dz, w] of [[0, 6.4, 0, 4.6], [-1.6, 5.9, .6, 3], [1.5, 6.9, -.5, 3.1], [0, 8, 0, 3]]) {
    block(parent, x + dx, dy, z + dz, w, w * .7, w * .85, dy > 7 ? '#4e5d45' : '#3a4b3b')
  }
}

// Voxel Eiffel tower: four tapering legs, two platforms, spire, warm sparkle.
function eiffel(parent, x, z) {
  const tower = new Group()
  const iron = '#6e5f4c', dark = '#4a3f33'
  const levels = 46
  for (let i = 0; i < levels; i++) {
    const y = i * 1.3
    const k = i / levels
    const spread = 13 * Math.pow(1 - k, 2.1) + 1
    const beam = Math.max(.5, 2.2 * (1 - k))
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      block(tower, sx * spread, y + .65, sz * spread, beam, 1.35, beam, i % 3 ? iron : dark)
    }
    if (i % 4 === 2 && spread > 2) {
      for (const s of [-1, 1]) {
        block(tower, 0, y, s * spread, spread * 2, .25, .3, dark)
        block(tower, s * spread, y, 0, .3, .25, spread * 2, dark)
      }
    }
  }
  // Arch between the legs.
  for (let a = 0; a <= 8; a++) {
    const t = a / 8
    const y = 6 + Math.sin(t * Math.PI) * 4
    const p = -9 + t * 18
    for (const s of [-1, 1]) {
      block(tower, p, y, s * 9.5, 2.4, .5, .4, iron)
      block(tower, s * 9.5, y, p, .4, .5, 2.4, iron)
    }
  }
  const deck = (y, size) => {
    block(tower, 0, y, 0, size, 1, size, '#5d5040')
    block(tower, 0, y + .9, 0, size + .8, .4, size + .8, '#7f6e57')
  }
  deck(11.6, 21)
  deck(26.5, 11)
  deck(51, 4.5)
  block(tower, 0, levels * 1.3 + 3, 0, .5, 7, .5, iron)
  block(tower, 0, levels * 1.3 + 7, 0, .3, 1.5, .3, '#ffe7b5', true)
  const sparkles = []
  const random = seeded(4242)
  for (let i = 0; i < 46; i++) {
    const level = random() * levels * .95
    const spread = 13 * Math.pow(1 - level / levels, 2.1) + 1.2
    const sx = random() > .5 ? 1 : -1, sz = random() > .5 ? 1 : -1
    sparkles.push(block(tower, sx * spread, level * 1.3, sz * spread, .45, .45, .45, '#fff3cf', true))
  }
  block(tower, 0, .3, 0, 30, .6, 30, '#4f5a4d')
  tower.position.set(x, 1, z)
  parent.add(tower)
  return {tower, sparkles}
}

// Paris tram: white body, green stripe, rounded nose blocks.
function makeTram() {
  const tram = new Group()
  block(tram, 0, 1.1, 0, 22, 1.3, 3.9, '#3a3f42')
  block(tram, 0, 2.6, 0, 22.4, 2.4, 4, '#dfe0d8')
  block(tram, 0, 1.75, 0, 22.5, .35, 4.05, '#4f8a5b')
  block(tram, 0, 4, 0, 21.6, .5, 3.8, '#c7c9c1')
  for (const s of [-1, 1]) {
    for (let x = -9; x <= 9; x += 2.4) block(tram, x, 3, s * 2.03, 1.8, 1.1, .08, '#e9c98f', true)
    block(tram, s * 11.4, 2.8, 0, .6, 2, 3.4, '#2f3b40')
    for (const z of [-1.2, 1.2]) block(tram, s * 11.7, 1.6, z, .15, .3, .4, s > 0 ? '#f6e3b0' : '#c0644e', true)
  }
  block(tram, 0, 5, 0, 4, .3, 1, '#4e5655')
  return tram
}

export function buildParis() {
  poolMaterial ??= new MeshBasicMaterial({map: poolTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2})
  const group = new Group()
  ground(group)
  haussmann(group, -24, -46, 26, 5, 14)
  haussmann(group, 4, -47, 24, 6, 13, '#c4b597')
  haussmann(group, 90, -47, 26, 5, 14, '#b3a585')
  haussmann(group, 120, -47, 28, 6, 14, '#c0b293')
  haussmann(group, 148, -46, 22, 4, 13)
  const landmark = eiffel(group, 46, -40)
  cafe(group, -18, -21)
  cafe(group, 116, -21)
  metro(group, 78, -20)
  for (const x of [-34, -4, 16, 72, 98, 136, 158]) planeTree(group, x, -19)
  const lamps = []
  for (const [x, z] of [[-26, -14], [8, -14], [34, -14], [62, -14], [92, -14], [128, -14], [-10, 14], [30, 14], [70, 14], [110, 14], [150, 14]]) {
    lamps.push(lamp(group, x, z))
  }
  for (const x of [-19, 39, 59, 80, 116, 140]) {
    block(group, x, 3.25, -13, .15, 6.3, .2, '#3f4a44')
    block(group, x, 6.27, -2, .11, .11, 22, '#3f4a44')
  }
  for (const z of [-8, 4]) block(group, 53, 6.28, z, 210, .055, .055, '#5c6258')
  const tram = makeTram()
  tram.position.set(20, 0, -8)
  group.add(tram)
  const spawn = {x: -30, z: 10}
  const bounds = {minX: -45, maxX: 160, minZ: -13, maxZ: 14}

  function update(seconds, reducedMotion = false) {
    if (!reducedMotion) tram.position.x = -40 + ((seconds * 4) % 220)
    // Hourly-style sparkle on the tower, softened for reduced motion.
    for (const [i, s] of landmark.sparkles.entries()) {
      s.visible = reducedMotion ? true : Math.sin(seconds * 9 + i * 2.3) > .2
    }
  }
  return {group, landmark, lamps, tram, spawn, bounds, update, fog: '#1a2129', background: '#121a22'}
}
