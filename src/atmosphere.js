// Night atmosphere layer for the city view, inspired by dense sprite-stacked night scenes:
// glowing motes, drifting ground mist, a warm light pool that follows the traveler,
// blinking red aviation beacons on tall landmarks, and a vignette + grain overlay.
//
//   import {createAtmosphere} from './atmosphere.js'
//   const air = createAtmosphere(scene, canvas)
//   air.setBeacons([{x:0, y:110, z:0}])        // optional, per city
//   // each city frame, before render:
//   air.update(x, z, clock, night.matches)
//   air.setVisible(false)                       // when leaving the city view
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Group, Mesh,
  MeshBasicMaterial, PlaneGeometry, Points, PointsMaterial, SRGBColorSpace, SphereGeometry,
} from 'three'

function radial(stops, size = 64) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [at, color] of stops) grad.addColorStop(at, color)
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function overlay(canvas) {
  const host = canvas?.parentElement
  if (!host || host.querySelector('.within-atmosphere')) return null
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
  const el = document.createElement('div')
  el.className = 'within-atmosphere'
  el.setAttribute('aria-hidden', 'true')
  const noise = document.createElement('canvas')
  noise.width = noise.height = 96
  const g = noise.getContext('2d'), img = g.createImageData(96, 96), r = seeded(77)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r() > .5 ? 235 : 10
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 7
  }
  g.putImageData(img, 0, 0)
  Object.assign(el.style, {
    position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '1',
    background: `radial-gradient(ellipse at 50% 55%, transparent 52%, rgba(6,10,16,.55) 100%), url(${noise.toDataURL()})`,
    mixBlendMode: 'normal', imageRendering: 'pixelated',
  })
  host.appendChild(el)
  return el
}

export function createAtmosphere(scene, canvas) {
  const root = new Group()
  scene.add(root)
  const random = seeded(2311)

  // Glowing motes: warm embers near lamps and a few cool cyan sparks, drifting upward.
  const MOTES = 140, RANGE_X = 120, RANGE_Z = 95
  const seeds = Array.from({length: MOTES}, () => [random(), random(), random(), random()])
  const motePos = new Float32Array(MOTES * 3), moteColor = new Float32Array(MOTES * 3)
  for (const [i, s] of seeds.entries()) {
    const cool = s[3] > .82
    moteColor.set(cool ? [.45, .85, 1] : [1, .72, .38], i * 3)
  }
  const moteGeo = new BufferGeometry()
  moteGeo.setAttribute('position', new BufferAttribute(motePos, 3))
  moteGeo.setAttribute('color', new BufferAttribute(moteColor, 3))
  const dot = radial([[0, '#ffffffff'], [.35, '#ffffffaa'], [1, '#ffffff00']], 32)
  const motes = new Points(moteGeo, new PointsMaterial({
    size: 1.7, map: dot, vertexColors: true, transparent: true, opacity: .8,
    blending: AdditiveBlending, depthWrite: false, fog: false,
  }))
  motes.frustumCulled = false
  root.add(motes)

  // Ground mist: a few large soft patches that drift slowly across the street.
  const mistTex = radial([[0, '#9fb3c214'], [.5, '#8fa3b20a'], [1, '#8fa3b200']], 128)
  const mistMat = new MeshBasicMaterial({map: mistTex, transparent: true, depthWrite: false, fog: false})
  const plane = new PlaneGeometry()
  const mist = Array.from({length: 9}, () => {
    const m = new Mesh(plane, mistMat)
    m.rotation.x = -Math.PI / 2
    m.userData = {u: random(), v: random(), s: 28 + random() * 34, speed: .6 + random() * .9}
    m.scale.set(m.userData.s, m.userData.s * .7, 1)
    root.add(m)
    return m
  })

  // Warm light pool that follows the traveler, like a street spotlight.
  const pool = new Mesh(plane, new MeshBasicMaterial({
    map: radial([[0, '#ffd9a055'], [.4, '#f0b86a26'], [1, '#e0a05000']], 128),
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
  }))
  pool.rotation.x = -Math.PI / 2
  pool.scale.set(16, 16, 1)
  root.add(pool)

  // Blinking red beacons for tall landmarks.
  const beaconGeo = new SphereGeometry(.55, 6, 4)
  const beaconMat = new MeshBasicMaterial({color: '#ff3b2f', fog: false})
  const haloMat = new MeshBasicMaterial({
    map: radial([[0, '#ff4a3a99'], [1, '#ff4a3a00']], 64),
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
  })
  let beacons = []
  function setBeacons(list = []) {
    for (const b of beacons) root.remove(b)
    beacons = list.map(({x, y, z}) => {
      const g = new Group()
      g.add(new Mesh(beaconGeo, beaconMat))
      const halo = new Mesh(plane, haloMat)
      halo.scale.set(6, 6, 1)
      g.add(halo)
      g.position.set(x, y, z)
      root.add(g)
      return g
    })
  }

  const screen = overlay(canvas)

  function update(x, z, clock = 0, reduced = false) {
    const t = reduced ? 0 : clock
    for (const [i, [a, b, c, d]] of seeds.entries()) {
      const rise = ((b + t * (.025 + d * .03)) % 1)
      motePos[i * 3] = x + (a - .5) * RANGE_X + Math.sin(t * .7 + i) * 1.2
      motePos[i * 3 + 1] = .5 + rise * 14
      motePos[i * 3 + 2] = z + (c - .5) * RANGE_Z + Math.cos(t * .5 + i * 1.7) * 1.2
    }
    moteGeo.attributes.position.needsUpdate = true
    for (const m of mist) {
      const {u, v, speed} = m.userData
      const px = ((u * 160 + t * speed) % 160) - 80
      m.position.set(x + px, .09, z + (v - .5) * 90)
    }
    pool.position.set(x, .085, z)
    const on = reduced || Math.sin(clock * 3.1) > .55
    for (const b of beacons) {
      b.visible = on
      b.children[1].quaternion.copy(scene.userData.cameraQuaternion || b.children[1].quaternion)
    }
  }

  function setVisible(visible) {
    root.visible = visible
    if (screen) screen.style.display = visible ? '' : 'none'
  }

  return {root, update, setBeacons, setVisible}
}
