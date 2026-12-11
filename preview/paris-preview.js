// Free-roam preview of the Paris map: WASD / arrows to walk, camera follows.
import {Color, Fog, AmbientLight, DirectionalLight, OrthographicCamera, Scene, Vector3, WebGLRenderer, SRGBColorSpace, Group, Mesh, BoxGeometry, MeshLambertMaterial} from 'three'
import {buildParis} from '../src/paris.js'
import {createAtmosphere} from '../src/atmosphere.js'
const canvas=document.querySelector('#street')
const renderer=new WebGLRenderer({canvas,antialias:false})
renderer.outputColorSpace=SRGBColorSpace
const paris=buildParis()
const scene=new Scene()
scene.background=new Color(paris.background)
scene.fog=new Fog(paris.fog,140,360)
scene.add(new AmbientLight('#a8bbd0',1.42))
const moon=new DirectionalLight('#c6d2dc',1.9); moon.position.set(-45,65,48); scene.add(moon)
scene.add(paris.group)
const air=createAtmosphere(scene,canvas)
air.setBeacons([{x:60,y:68,z:-60}])
const box=new BoxGeometry()
const traveler=new Group()
for(const [y,h,c] of [[.7,1.4,'#3e4448'],[2.1,1.4,'#aa5d46'],[3.2,.8,'#d9b48f']]){const m=new Mesh(box,new MeshLambertMaterial({color:c}));m.position.y=y;m.scale.set(.9,h,.9);traveler.add(m)}
traveler.scale.setScalar(1.3)
scene.add(traveler)
const pos={...paris.spawn}
const keys=new Set()
addEventListener('keydown',e=>keys.add(e.key.toLowerCase()))
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
const camera=new OrthographicCamera(-90,90,50,-50,.05,600)
const offset=new Vector3(-46,79,105), focus=new Vector3()
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
let last=0
function frame(ms){
  const dt=Math.min(.05,(ms-last)/1000); last=ms
  let dx=0,dz=0
  if(keys.has('w')||keys.has('arrowup')) dz-=1
  if(keys.has('s')||keys.has('arrowdown')) dz+=1
  if(keys.has('a')||keys.has('arrowleft')) dx-=1
  if(keys.has('d')||keys.has('arrowright')) dx+=1
  if(dx||dz){
    const l=Math.hypot(dx,dz), sp=26*dt
    const nx=pos.x+dx/l*sp, nz=pos.z+dz/l*sp
    if(paris.walkable(nx,pos.z)) pos.x=nx
    if(paris.walkable(pos.x,nz)) pos.z=nz
    traveler.rotation.y=Math.atan2(dx,dz)
  }
  traveler.position.set(pos.x,0,pos.z)
  focus.lerp(new Vector3(pos.x,8,pos.z),.12)
  const w=innerWidth,h=innerHeight,ratio=w/h,width=Math.max(150,ratio*80)
  renderer.setSize(w,h,false)
  camera.position.copy(focus).add(offset); camera.lookAt(focus)
  camera.left=-width/2;camera.right=width/2;camera.top=width/(2*ratio);camera.bottom=-camera.top;camera.updateProjectionMatrix()
  paris.update(ms/1000,reduce.matches)
  air.update(pos.x,pos.z,ms/1000,reduce.matches)
  renderer.render(scene,camera); requestAnimationFrame(frame)
}
window.__paris={pos,paris}
requestAnimationFrame(frame)
