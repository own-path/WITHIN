import {createCityView, loadCity} from './city-world.js'
import {createAtmosphere} from './atmosphere.js'
export {districtAt, routesAt, onRoute, walkable} from './city-world.js'
import {
  AmbientLight, BoxGeometry, CanvasTexture, Color, DirectionalLight, Fog,
  Group, InstancedMesh, LineBasicMaterial, LineSegments, BufferAttribute,
  BufferGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  NearestFilter, Object3D, OrthographicCamera, PlaneGeometry, Scene, SRGBColorSpace,
  Vector3, WebGLRenderer,
} from 'three'
import {createTraveler} from './traveler.js'
export {TRAVELERS} from './traveler.js'

export const joint = [367, 0]
const canvas = document.querySelector('#street')
const renderer = new WebGLRenderer({canvas, antialias:false, powerPreference:'high-performance'})
renderer.outputColorSpace = SRGBColorSpace
const scene = new Scene()
scene.background = new Color('#101921')
scene.fog = new Fog('#15212b',118,332)
const ambient = new AmbientLight('#a8bbd0',1.42)
scene.add(ambient)
const moon = new DirectionalLight('#c6d2dc',1.9)
moon.position.set(-45,65,48)
scene.add(moon)
const warm = new DirectionalLight('#f6c99b',.35)
warm.position.set(28,24,-42)
scene.add(warm)

const camera = new OrthographicCamera(-75,75,42,-42,.05,550)
const focus = new Vector3(46,14,-5)
const offset = new Vector3(-46,79,105)
const miniatureOrigin = new Vector3(88,-.38,1)
const miniatureScale = .15
const cameraTarget = new Vector3()
const smallFocus = focus.clone().multiplyScalar(miniatureScale).add(miniatureOrigin)
const transform = new Object3D()
const cube = new BoxGeometry()
const face = new PlaneGeometry()
const paint = new Map()
const night = matchMedia('(prefers-reduced-motion: reduce)')
let lastRender = 0
let lastWorld = {}
let elapsed = 0
let assetsReady=false
let lastHero=0
let towerFactory
let activeCity
const cityViews=new Map()
const cityCamera = new Vector3()
let cityCameraReady=false
const cityOffset=new Vector3(-28,35,73)
const cityView=new Vector3()
let cityYaw=0, cityYawTarget=0, cityZoom=1, cityZoomTarget=1
// Camera controls in the open cities: drag to orbit, wheel to zoom, Q/R to turn.
export function cameraYaw(){return cityYaw}
{
  let dragging=null
  canvas.addEventListener('pointerdown',event=>{
    if(!activeCity||event.button!==0) return
    dragging={id:event.pointerId,x:event.clientX}
    canvas.setPointerCapture(event.pointerId)
  })
  canvas.addEventListener('pointermove',event=>{
    if(!dragging||dragging.id!==event.pointerId) return
    cityYawTarget-=(event.clientX-dragging.x)*.008
    dragging.x=event.clientX
  })
  const end=event=>{if(dragging?.id===event.pointerId) dragging=null}
  canvas.addEventListener('pointerup',end)
  canvas.addEventListener('pointercancel',end)
  canvas.addEventListener('wheel',event=>{
    if(!activeCity) return
    event.preventDefault()
    cityZoomTarget=Math.min(1.9,Math.max(.55,cityZoomTarget*Math.exp(event.deltaY*.0012)))
  },{passive:false})
  addEventListener('keydown',event=>{
    if(!activeCity||event.altKey||event.metaKey||event.ctrlKey||event.target.closest?.('dialog,input,textarea')) return
    if(event.code==='KeyQ') cityYawTarget+=Math.PI/4
    else if(event.code==='KeyR') cityYawTarget-=Math.PI/4
  })
}
const cityLook=new Vector3()

function material(color, flat = false) {
  const key = color+(flat?'!':'')
  if(!paint.has(key)) paint.set(key,flat ? new MeshBasicMaterial({color}) : new MeshLambertMaterial({color}))
  return paint.get(key)
}

function block(parent,x,y,z,w,h,d,color,flat=false) {
  const mesh=new Mesh(cube,typeof color === 'string' ? material(color,flat) : color)
  mesh.position.set(x,y,z)
  mesh.scale.set(w,h,d)
  parent.add(mesh)
  return mesh
}

function surface(parent,x,y,z,w,d,mat) {
  const mesh=new Mesh(face,mat)
  mesh.rotation.x=-Math.PI/2
  mesh.position.set(x,y,z)
  mesh.scale.set(w,d,1)
  parent.add(mesh)
  return mesh
}

function shadeTexture() {
  const map=document.createElement('canvas')
  map.width=64
  map.height=64
  const g=map.getContext('2d')
  const light=g.createRadialGradient(32,32,0,32,32,32)
  light.addColorStop(0,'#ecc68ea8')
  light.addColorStop(.22,'#e4bb7872')
  light.addColorStop(.58,'#dba65d30')
  light.addColorStop(1,'#c88b4200')
  g.fillStyle=light
  g.fillRect(0,0,64,64)
  const texture=new CanvasTexture(map)
  texture.colorSpace=SRGBColorSpace
  texture.magFilter=NearestFilter
  return texture
}

const poolMaterial = new MeshBasicMaterial({map:shadeTexture(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})
const shadowMaterial = new MeshBasicMaterial({color:'#111820',transparent:true,opacity:.46,depthWrite:false})

function lights(parent,x,z,on=true) {
  block(parent,x,.22,z,1.4,.45,1.4,'#555b57')
  block(parent,x,4.1,z,.36,8,.42,'#353b39')
  block(parent,x,7.97,z-1.1,.36,.31,2.32,'#464947')
  block(parent,x,7.89,z-2.25,1.08,.36,.76,'#494b48')
  const bulb=block(parent,x,7.82,z-1.91,.88,.22,.18,on?'#fff1c8':'#77746a',true)
  const glow=surface(parent,x,.043,z-2.9,34,30,poolMaterial)
  glow.visible=on
  surface(parent,x+1,.042,z+.52,3.7,.74,shadowMaterial)
  return {bulb,glow}
}

function tracks(parent,start,end,z,tip=z,y=.018) {
  for(const off of [-1.35,1.35]) {
    const angle=Math.atan2(tip-z,end-start)
    const length=Math.hypot(end-start,tip-z)
    for(const [height,width,color] of [[.17,.51,'#252a2b'],[.18,.19,'#a0957d']]) {
      const rail=block(parent,(start+end)/2,y+height/2,(z+tip)/2+off,length,height,width,color)
      rail.rotation.y=-angle
    }
  }
  if(z===tip) for(let x=start+2;x<end;x+=3.5) block(parent,x,y+.035,z,.32,.08,3.9,'#343535')
}

function seeded(seed) {
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}

function ground(parent, outer) {
  const road='#353d42', curb='#62645b', stone='#4d5556'
  if(outer) {
    block(parent,18,-1,0,131,2,31,road)
    block(parent,129,-1,0,58,2,31,road)
    block(parent,92,-1,-12,17,2,7,road)
    block(parent,92,-1,13,17,2,5,road)
    block(parent,91,-2.22,0,22,1.4,23,'#252d33')
  } else block(parent,55,-1,0,210,2,31,road)
  block(parent,56,-1.03,32,217,2,31,'#363f43')
  block(parent,55,-.46,-37,218,1.65,43,stone)
  block(parent,54,.095,-15.78,211,.33,.61,curb)
  block(parent,53,.062,16.05,214,.28,.48,'#545a57')
  for(let x=-45;x<165;x+=8) {
    block(parent,x,.361,-22, .085,.04,11,'#303c42')
    block(parent,x,.016,25,.1,.025,17,'#2d383d')
  }
  for(const z of [-22,-27,-35]) block(parent,55,.373,z,218,.033,.1,'#323e42')
  const random=seeded(8392)
  const specks=new InstancedMesh(cube,new MeshLambertMaterial(),360)
  for(let i=0;i<360;i++){
    const x=-45+random()*210
    const z=-13+random()*42
    const hidden=outer&&x>83&&x<101&&z>-8&&z<9
    transform.position.set(x,hidden?-4:.005,z)
    transform.scale.set(.23+random()*3.7,.018,.045+random()*.5)
    transform.updateMatrix()
    specks.setMatrixAt(i,transform.matrix)
    specks.setColorAt(i,new Color(i%8===0?'#827b68':i%3===0?'#2d363d':'#454e50'))
  }
  parent.add(specks)
  for(const [x,z,w,d] of [[-8,10,12,2],[21,-9,10,3],[40,19,18,5],[0,26,17,4],[66,12,17,3],[108,11,9,2],[130,7,16,3]]) {
    surface(parent,x,.04,z,w,d,material('#4a555a'))
    surface(parent,x-1,.045,z-.1,w*.58,.14,material('#8b8371'))
  }
  tracks(parent,-50,162,-8)
  tracks(parent,-50,outer?82:162,4)
  if(outer) tracks(parent,102,162,4)
}

function building(parent,x,z,w,h,d,brick) {
  block(parent,x,h/2,z,w,h,d,brick)
  block(parent,x,h,z,w+.72,.58,d+.6,'#424b4b')
  block(parent,x,h+.55,z,w-.6,.45,d-.5,'#575d56')
  for(let floor=4;floor<h-1;floor+=4) {
    block(parent,x,floor-.95,z+d/2+.055,w,.11,.15,'#5b5b52')
    for(let column=-w/2+2;column<w/2-1;column+=3.15) {
      const lit=Math.abs(Math.floor(column*19)+floor)%6===0
      block(parent,x+column,floor,z+d/2+.061,1.4,2.1,.17,lit?'#918066':'#29343a',lit)
      block(parent,x+column,floor-.98,z+d/2+.2,1.65,.22,.31,'#777466')
    }
  }
  block(parent,x,1.62,z+d/2+.13,2.1,3.1,.35,'#323b3e')
}

function trees(parent,x,z) {
  block(parent,x,1,z,4.8,2,4.3,'#555854')
  block(parent,x,2,z,4, .16,3.5,'#454742')
  block(parent,x,3.2,z,.42,2.6,.44,'#675f4d')
  for(const [dx,dy,dz,w,h] of [[0,5,0,3.3,2.9],[-1.2,4.8,0,2.4,1.7],[1.23,5.6,-.4,2.2,1.9],[0,6.38,0,2.14,1.75]]) {
    block(parent,x+dx,dy,z+dz,w,h,w*.8,dy>6?'#4e574b':'#394940')
  }
}

function makeCar() {
  const car=new Group()
  const red='#985844', ivory='#cbc09e', trim='#45494a'
  block(car,0,1.15,0,19.2,1.38,4.02,trim)
  block(car,0,2.3,0,19.9,1.65,4.1,red)
  block(car,0,3.7,0,19.7,1.34,4.07,ivory)
  block(car,0,4.48,0,19,.62,4,'#978f7c')
  block(car,0,4.93,0,17.4,.35,3.5,'#78796d')
  block(car,0,5.28,-.4,5,.37,1.3,'#4e5655')
  const pole=block(car,2,6.15,-.2,4.8,.17,.18,trim)
  pole.rotation.z=.43
  for(const side of [-1,1]) for(let x=-8;x<9;x+=2.15) {
    block(car,x,3.78,side*2.05,1.6,.92,.09,'#343c3f')
    if(x>5||x<-5) block(car,x,3.6,side*2.102,1.2,.26,.045,'#9c8d70',true)
  }
  for(const side of [-1,1]) {
    block(car,side*9.95,3.84,0,.09,1.03,2.5,'#303a3d')
    for(const z of [-1.3,1.3]) block(car,side*10,2.2,z,.12,.31,.37,side===1?'#f0d6a0':'#ba725b',true)
  }
  for(const x of [-6.8,-5.25,5.4,6.9]) for(const z of [-1.48,1.48]) block(car,x,.51,z,.94,.9,.68,'#343536')
  return car
}

function buildBlock(outer) {
  const group=new Group()
  ground(group,outer)
  const stone='#696d61'
  block(group,32,.54,-29,27,1.15,21,'#4c5654')
  block(group,32,1.15,-29,24,1.02,18,stone)
  block(group,32,1.75,-29,21,.52,15,'#858376')
  for(let i=0;i<4;i++) block(group,32,.45+i*.13,-19.1-i*.57,11,.24,1,'#797a6d')
  building(group,-21,-43,28,15,12,'#5a4d44')
  building(group,4,-50,21,25,12,'#444d50')
  building(group,86,-55,43,18,14,'#474e4f')
  building(group,123,-51,27,27,18,'#3d484d')
  block(group,78,.58,-26,28,.72,9.6,'#626d65')
  for(const x of [68,79,88]) {
    block(group,x,2.33,-26,.61,3.5,.61,'#555d59')
    block(group,x,3.95,-26,6,.3,6,'#636861')
    block(group,x,2.33,-22,.38,3.6,.38,'#62675f')
  }
  block(group,78,4.1,-24.5,28,.26,7.25,'#5e6764')
  block(group,78,1.16,-23.9,12,.37,1.15,'#877c6b')
  trees(group,-8,-26)
  trees(group,54,-31)
  trees(group,106,-27)
  for(const pos of [[12,-13],[43,-14],[71,21],[119,-13],[-26,20]]) {
    lights(group,pos[0],pos[1],outer||pos[0]!==12)
  }
  const near=lights(group,23,2,outer)
  const far=lights(group,97,22,!outer)
  for(const x of [-19,39,59,80,116,140]) {
    block(group,x,3.25,-13,.15,6.3,.2,'#4f5754')
    block(group,x,6.27,-7,.11,.11,12,'#4f5754')
  }
  for(const z of [-8,3.9]) block(group,53,6.28,z,178,.055,.055,'#5c6258')
  block(group,22,1.82,11,.17,3.64,.17,'#76766b')
  block(group,22,3.4,11,.85,.68,.16,'#cfbf99')
  block(group,22,3.68,11,.86,.14,.17,'#9e5b45')
  const car=makeCar()
  car.position.set(52,0,-8)
  group.add(car)
  return {group,near,far,car}
}

function loadPixels(path,count,width,height,sx,sy,sz) {
  return new Promise((resolve,reject)=>{
    const image=new Image()
    image.onload=()=>{
      if(image.width!==width*count||image.height!==height) {
        reject(new Error('Unexpected slice dimensions: '+path))
        return
      }
      const layer=document.createElement('canvas')
      layer.width=image.width
      layer.height=image.height
      const g=layer.getContext('2d',{willReadFrequently:true})
      g.drawImage(image,0,0)
      const pixels=g.getImageData(0,0,layer.width,height).data
      const index=(x,y,z)=>4*(y*layer.width+z*width+x)
      const solid=(x,y,z)=>x>=0&&x<width&&y>=0&&y<height&&z>=0&&z<count&&pixels[index(x,y,z)+3]>0
      const exposed=[]
      const matrix=new Matrix4()
      const rgb=new Color()
      for(let z=0;z<count;z++) for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
        if(!solid(x,y,z)) continue
        if(solid(x-1,y,z)&&solid(x+1,y,z)&&solid(x,y-1,z)&&solid(x,y+1,z)&&solid(x,y,z-1)&&solid(x,y,z+1)) continue
        exposed.push([x,y,z])
      }
      const mesh=new InstancedMesh(cube,new MeshLambertMaterial(),exposed.length)
      for(const [i,[x,y,z]] of exposed.entries()){
        const p=index(x,y,z)
        matrix.makeScale(sx,sy,sz)
        matrix.setPosition((x-(width-1)/2)*sx,(z+.5)*sy,(y-(height-1)/2)*sz)
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,rgb.setRGB(pixels[p]/255,pixels[p+1]/255,pixels[p+2]/255,SRGBColorSpace))
      }
      mesh.computeBoundingSphere()
      resolve(()=>{
        const copy=new InstancedMesh(cube,mesh.material,mesh.count)
        copy.instanceMatrix=mesh.instanceMatrix
        copy.instanceColor=mesh.instanceColor
        copy.boundingSphere=mesh.boundingSphere
        return copy
      })
    }
    image.onerror=reject
    image.src=path
  })
}

const outer=buildBlock(true)
const roadCover=block(outer.group,92,-.31,1.5,17,.62,19.8,'#353d42')
const coveredRail=new Group()
tracks(coveredRail,83.5,100.5,4)
outer.group.add(coveredRail)
const inner=buildBlock(false)
inner.group.position.copy(miniatureOrigin)
inner.group.scale.setScalar(miniatureScale)
scene.add(outer.group,inner.group)
const switchGroup=new Group()
tracks(switchGroup,56,87,4,11,.055)
outer.group.add(switchGroup)
const params=new URLSearchParams(location.search)
const hero=createTraveler(params.get('traveler')||localStorage.getItem('within-traveler')||'cream')
const traveler=hero.group
export const setTraveler=name=>hero.setLook(name)
scene.add(traveler)
const playerShadow=surface(scene,0,.058,0,3.3,1.8,shadowMaterial)

export const ready=Promise.all([
  loadPixels('./assets/cn-tower.png',60,25,25,.71,1.06,.71),
]).then(([tower])=>{

  towerFactory=tower
  for(const block of [outer,inner]) {
    const mesh=tower()
    mesh.position.set(32,1.96,-29)
    block.group.add(mesh)
  }
  assetsReady=true
})

const rainGeometry=new BufferGeometry()
const rainPoints=new Float32Array(165*6)
rainGeometry.setAttribute('position',new BufferAttribute(rainPoints,3))
const rain=new LineSegments(rainGeometry,new LineBasicMaterial({color:'#99a7ad',transparent:true,opacity:.23,depthWrite:false,fog:false}))
rain.frustumCulled=false
scene.add(rain)
const rainRandom=seeded(1158)
const drops=Array.from({length:165},()=>[rainRandom(),rainRandom(),rainRandom()])
let viewportWidth=0,viewportHeight=0
const air=createAtmosphere(scene,canvas)
air.root.visible=false

export function chooseTraveler(id) {
  hero.setLook(id)
}

export async function prepareCity(id) {
  const [data]=await Promise.all([loadCity(id),ready])
  if(!cityViews.has(id)) {
    const view=createCityView(scene,data,towerFactory,poolMaterial)
    view.root.visible=false
    cityViews.set(id,view)
  }
  return data
}

export function activateCity(id) {
  if(activeCity) activeCity.root.visible=false
  activeCity=cityViews.get(id)
  activeCity.root.visible=true
  cityCameraReady=false
}

export function showStreet() {
  if(activeCity) activeCity.root.visible=false
  activeCity=undefined
}

function drawCity(data,ratio) {
  const {city,x,z,ride,heading,frame,clock}=data
  const ease=night.matches?1:.14
  cityYaw+=(cityYawTarget-cityYaw)*ease
  cityZoom+=(cityZoomTarget-cityZoom)*ease
  const width=Math.max(104,ratio*62)*cityZoom
  activeCity.root.visible=true
  outer.group.visible=false
  inner.group.visible=false
  rain.visible=!night.matches
  if(rain.visible) {
    for(const [i,[a,b,c]] of drops.entries()){
      const k=i*6
      rainPoints[k]=x+(a-.5)*113
      rainPoints[k+1]=((b-clock*.51)%1+1)%1*37
      rainPoints[k+2]=z+(c-.48)*91
      rainPoints[k+3]=rainPoints[k]-.17
      rainPoints[k+4]=rainPoints[k+1]-.72
      rainPoints[k+5]=rainPoints[k+2]+.2
    }
    rainGeometry.attributes.position.needsUpdate=true
  }
  scene.background.set(city.water)
  scene.fog.color.set(city.water)
  scene.fog.near=65
  scene.fog.far=170
  cityLook.set(x,3,z)
  if(!cityCameraReady||night.matches) cityCamera.copy(cityLook)
  else cityCamera.lerp(cityLook,ride?.23:.19)
  cityCameraReady=true
  cityView.copy(cityOffset).applyAxisAngle(camera.up,cityYaw)
  camera.position.copy(cityView).add(cityCamera)
  camera.lookAt(cityCamera)
  camera.left=-width/2
  camera.right=width/2
  camera.top=width/(2*ratio)
  camera.bottom=-camera.top
  camera.near=.055
  camera.far=290
  camera.updateProjectionMatrix()
  traveler.visible=!ride
  traveler.position.set(x,.02,z)
  traveler.rotation.y=heading
  traveler.scale.setScalar(.94)
  animateTraveler(data.clock||0)
  playerShadow.visible=!ride
  playerShadow.position.set(x,.076,z)
  playerShadow.scale.set(2.3,1.15,1)
  activeCity.present(x,z,ride,heading)
  air.root.visible=true
  air.update(x,z,clock||0,night.matches)
  renderer.render(scene,camera)
}

function animateTraveler(clock) {
  hero.update({moving:lastWorld.frame>0,time:clock,dt:clock-lastHero})
  lastHero=clock
}

export function draw(world) {
  lastWorld=world
  if(!assetsReady) return
  const {x,z=10,depth,frame,heading=0,fold,signal,cue,clock=0}=world
  const stageWidth=canvas.clientWidth, stageHeight=canvas.clientHeight
  if(!stageWidth||!stageHeight) return
  if(stageWidth!==viewportWidth||stageHeight!==viewportHeight) {
    viewportWidth=stageWidth
    viewportHeight=stageHeight
    const size=Math.min(920,Math.max(480,Math.floor(stageWidth*.74)))
    renderer.setSize(size,Math.round(size*stageHeight/stageWidth),false)
  }
  if(world.city&&activeCity) {
    drawCity(world,stageWidth/stageHeight)
    return
  }
  air.root.visible=false
  scene.background.set('#101921')
  scene.fog.color.set('#15212b')
  traveler.visible=true
  playerShadow.visible=true
  const t=fold<0?depth:fold*fold*(3-2*fold)
  if(clock!==lastRender) elapsed+=Math.min(.045,Math.max(0,clock-lastRender))
  lastRender=clock
  const zoom=Math.pow(miniatureScale,t)
  cameraTarget.copy(focus).lerp(smallFocus,t)
  camera.position.copy(offset).multiplyScalar(zoom).add(cameraTarget)
  camera.lookAt(cameraTarget)
  const ratio=stageWidth/stageHeight
  const width=Math.max(156,ratio*82)*zoom
  camera.left=-width/2
  camera.right=width/2
  camera.top=width/(2*ratio)
  camera.bottom=-camera.top
  camera.near=.055*zoom
  camera.far=495*zoom
  camera.updateProjectionMatrix()
  scene.fog.near=104*zoom
  scene.fog.far=300*zoom

  outer.group.visible=t<.89
  const reveal=t>0?1:Math.max(0,Math.min(1,(x-303)/35))
  roadCover.position.y=-.31-reveal*2.4
  coveredRail.position.y=-reveal*2.4
  roadCover.visible=reveal<.98
  coveredRail.visible=reveal<.98
  inner.group.visible=reveal>.32||t>0
  switchGroup.visible=x>210||t>0
  inner.car.position.x=depth?81:52
  if(!night.matches) outer.car.position.x=52+Math.max(0,Math.min(50,elapsed*2.8-8))
  const nearRang=depth===0&&signal>0
  const farRang=depth===1&&cue==='bell_farther'&&signal>0
  outer.near.bulb.scale.y=nearRang?.35:.22
  inner.far.bulb.scale.y=farRang?.35:.22

  const onInner=depth===1&&fold<0
  const localX=(x-106)*.32
  const playerStart=new Vector3((367-106)*.32,0,z)
  const playerEnd=new Vector3(0,0,10).multiplyScalar(miniatureScale).add(miniatureOrigin)
  if(fold>=0) traveler.position.copy(playerStart).lerp(playerEnd,t)
  else if(onInner) traveler.position.set(localX*miniatureScale+miniatureOrigin.x,miniatureOrigin.y,z*miniatureScale+miniatureOrigin.z)
  else traveler.position.set(localX,0,z)
  traveler.scale.setScalar(1.32*(onInner?miniatureScale:zoom))
  traveler.rotation.y=heading
  animateTraveler(clock)
  playerShadow.position.copy(traveler.position)
  playerShadow.position.y+=.064*zoom
  playerShadow.scale.set(3.3*zoom,1.8*zoom,1)
  playerShadow.rotation.z=heading
  rain.visible=!night.matches
  if(rain.visible) {
    for(const [i,[a,b,c]] of drops.entries()){
      const px=(a-.14)*165
      const py=((b-elapsed*.75)%1+1)%1*61
      const pz=(c-.45)*85
      const k=i*6
      rainPoints[k]=px*zoom+(cameraTarget.x-focus.x*zoom)
      rainPoints[k+1]=py*zoom+cameraTarget.y-focus.y*zoom
      rainPoints[k+2]=pz*zoom+cameraTarget.z-focus.z*zoom
      rainPoints[k+3]=rainPoints[k]-.24*zoom
      rainPoints[k+4]=rainPoints[k+1]-.88*zoom
      rainPoints[k+5]=rainPoints[k+2]+.25*zoom
    }
    rainGeometry.attributes.position.needsUpdate=true
  }
  renderer.render(scene,camera)
}

new ResizeObserver(()=>{if(lastWorld.x!==undefined) draw(lastWorld)}).observe(canvas)
