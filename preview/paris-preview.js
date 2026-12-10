import {Color, Fog, AmbientLight, DirectionalLight, OrthographicCamera, Scene, Vector3, WebGLRenderer, SRGBColorSpace} from 'three'
import {buildParis} from '../src/paris.js'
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
const camera=new OrthographicCamera(-90,90,50,-50,.05,600)
const focus=new Vector3(50,16,-8), offset=new Vector3(-46,79,105)
camera.position.copy(focus).add(offset); camera.lookAt(focus)
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
function frame(ms){
  const w=innerWidth,h=innerHeight,ratio=w/h,width=Math.max(180,ratio*95)
  renderer.setSize(w,h,false)
  camera.left=-width/2;camera.right=width/2;camera.top=width/(2*ratio);camera.bottom=-camera.top;camera.updateProjectionMatrix()
  paris.update(ms/1000,reduce.matches)
  renderer.render(scene,camera); requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
