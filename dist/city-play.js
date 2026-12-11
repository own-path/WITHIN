import {districtAt,routesAt,onRoute,walkable,cameraYaw} from './street.js'

const element=id=>document.getElementById(id)
const atlas=element('atlas'), transit=element('transit')
const menu=element('city-actions'), interact=element('city-action'), notice=element('city-notice')
let city, ride, guide, leaveGuide, target, activeLandmark, nearby=[]
let x=0,z=0,heading=0,step=0,refresh=0
let paintMap

export function cityPlay(onLandmark,onLeave) { guide=onLandmark;leaveGuide=onLeave }

export function enterCity(data) {
  city=data
  ;[x,z]=city.spawn
  heading=0
  ride=undefined
  activeLandmark=null
  target=null
  refresh=0
  nearby=[]
  paintMap=null
  element('place-city').textContent=city.name
  menu.hidden=false
  sync()
}

export function leaveCity() {
  if(atlas.open) atlas.close()
  if(transit.open) transit.close()
  city=undefined
  ride=undefined
  menu.hidden=true
}

function nearestTransit() {
  let best
  for(const route of city.routes) for(const stop of route.stops.slice(0,-1)) {
    const gap=Math.hypot(stop.x-x,stop.z-z)
    if(!best||gap<best.gap) best={...stop,gap}
  }
  return best
}

function arrowTo(point) {
  const dx=point.x-x,dz=point.z-z
  const horizontal=.934*dx+.357*dz, vertical=-.357*dx+.934*dz
  const step=Math.round(Math.atan2(vertical,horizontal)/(Math.PI/4))
  return ['→','↘','↓','↙','←','↖','↑','↗'][(step+8)%8]
}

function sync() {
  if(!city) return
  element('place-area').textContent=districtAt(city,x,z)||city.name
  nearby=routesAt(city,x,z)
  const stop=ride?.route.stops[ride.to]
  if(ride) {
    const where=ride.dwell?'At '+stop.name:'Next stop · '+stop.name
    notice.textContent=ride.route.number+' '+ride.route.name+' · '+where
    interact.textContent=ride.dwell?'Get off':'Get off at next stop'
    interact.disabled=ride.exit&&!ride.dwell
  } else {
    interact.disabled=false
    interact.textContent='Board transit'
    if(nearby.length) notice.textContent=nearby[0].stop.name
    else {
      const point=target||(city.routes.length?nearestTransit():null)
      notice.textContent=point?arrowTo(point)+' '+point.name+' · '+Math.round(Math.hypot(x-point.x,z-point.z)*8)+' m':''
    }
  }
  interact.hidden=!ride&&!nearby.length
  const nearest=city.landmarks.find(point=>Math.hypot(x-point.x,z-point.z)<13)
  const next=ride?undefined:nearest?.id
  if(next!==activeLandmark) {
    if(activeLandmark) leaveGuide?.()
    activeLandmark=next
    if(next)guide?.(nearest)
  }
}

function disembark() {
  const stop=ride.route.stops[ride.to]
  x=stop.x
  z=stop.z
  ride=undefined
  sync()
}

function board(connection) {
  const {route,index,stop}=connection
  ride={route,distance:stop.at,to:index+1,dwell:0,exit:false}
  ;[x,z,heading]=onRoute(ride)
  transit.close()
  sync()
}

export function cityInteract() {
  if(!city) return
  if(ride) {
    if(ride.dwell>0) disembark()
    else {ride.exit=true;sync()}
    return
  }
  if(!nearby.length||transit.open) return
  const list=element('transit-options')
  list.replaceChildren(...nearby.map(connection=>{
    const {route}=connection
    const option=document.createElement('button')
    option.type='button'
    option.textContent=route.number+' '+route.name+' · '+route.mode+' to '+route.destination
    option.onclick=()=>board(connection)
    return option
  }))
  transit.showModal()
}

interact.onclick=cityInteract
element('transit-close').onclick=()=>transit.close()
element('atlas-close').onclick=()=>atlas.close()

export function cityFrame(dt,mx,mz,clock) {
  if(!city) return
  const browsing=atlas.open||transit.open
  let moved=false
  if(ride) {
    if(ride.dwell>0) {
      ride.dwell=Math.max(0,ride.dwell-dt)
      if(!ride.dwell) {
        if(ride.to>=ride.route.stops.length-1) disembark()
        else ride.to++
      }
    } else {
      const stop=ride.route.stops[ride.to]
      const speed=ride.route.mode==='subway'?59:ride.route.mode==='streetcar'?47:43
      ride.distance=Math.min(stop.at,ride.distance+speed*dt)
      ;[x,z,heading]=onRoute(ride)
      if(ride.distance>=stop.at) {
        ride.dwell=3.1
        if(ride.exit) disembark()
      }
    }
  } else if(!browsing&&(mx||mz)) {
    const length=Math.hypot(mx,mz)
    // Movement follows the screen axes of the fixed oblique camera.
    const bx=(mx*.934+mz*-.357)*dt*13/length
    const bz=(mx*.357+mz*.934)*dt*13/length
    const yaw=cameraYaw(), cy=Math.cos(yaw), sy=Math.sin(yaw)
    const dx=bx*cy+bz*sy, dz=-bx*sy+bz*cy
    const stranded=!walkable(city,x,z)
    if(stranded||walkable(city,x+dx,z+dz)){x+=dx;z+=dz;moved=true}
    else if(walkable(city,x+dx,z)){x+=dx;moved=true}
    else if(walkable(city,x,z+dz)){z+=dz;moved=true}
    if(moved) {heading=Math.atan2(-dz,dx);step+=Math.hypot(dx,dz)}
  }
  refresh-=dt
  if(refresh<=0){refresh=.18;sync()}
  if(atlas.open&&paintMap) paintMap()
  return {city,x,z,ride,heading,frame:moved?1+Math.floor(step/.6)%4:0,clock}
}

export function openCityMap() {
  if(!city||atlas.open) return
  const canvas=element('atlas-canvas'), g=canvas.getContext('2d')
  const w=canvas.width,h=canvas.height
  const [left,top,right,bottom]=city.bounds
  const scale=Math.min((w-30)/(right-left),(h-28)/(bottom-top))
  const px=v=>(v-(left+right)/2)*scale+w/2
  const pz=v=>(v-(top+bottom)/2)*scale+h/2
  const map=document.createElement('canvas')
  map.width=w;map.height=h
  const c=map.getContext('2d')
  c.fillStyle='#142733';c.fillRect(0,0,w,h)
  const path=(points)=>points.forEach(([a,b],i)=>i?c.lineTo(px(a),pz(b)):c.moveTo(px(a),pz(b)))
  c.fillStyle='#2b383b'
  for(const {rings} of city.districts) for(const ring of rings){c.beginPath();path(ring);c.fill()}
  for(const kind of [1,2,3,4]) {
    c.beginPath()
    for(const [a,b,d,e,k] of city.all) if(k===kind){c.moveTo(px(a),pz(b));c.lineTo(px(d),pz(e))}
    c.strokeStyle=kind>=3?'#80908868':'#87918a25';c.lineWidth=kind>=3?.72:.55;c.stroke()
  }
  for(const route of city.routes) {
    if(!route.id.endsWith('-0')) continue
    c.beginPath();path(route.shape)
    c.strokeStyle=route.mode==='subway'?'#edb973':route.mode==='streetcar'?'#c98069':'#a0bdb4'
    c.lineWidth=route.mode==='subway'?1.7:1.02;c.stroke()
  }
  c.font='12px system-ui'
  for(const point of city.landmarks) {
    c.fillStyle='#e2c79e'
    c.fillRect(px(point.x)-2,pz(point.z)-2,5,5)
    if(city.id==='paris'||['cn-tower','high-park','scarborough-bluffs'].includes(point.id)){
      c.strokeStyle='#10212a';c.lineWidth=3
      c.strokeText(point.name,px(point.x)+5,pz(point.z)-3)
      c.fillText(point.name,px(point.x)+5,pz(point.z)-3)
    }
  }
  canvas.onclick=event=>{
    const box=canvas.getBoundingClientRect()
    const cx=(event.clientX-box.left)*w/box.width,cz=(event.clientY-box.top)*h/box.height
    const point=city.landmarks.find(p=>Math.hypot(px(p.x)-cx,pz(p.z)-cz)<18)
    if(point){target=point;atlas.close();sync()}
  }
  paintMap=()=>{
    g.drawImage(map,0,0)
    g.beginPath();g.arc(px(x),pz(z),6,0,Math.PI*2);g.fillStyle='#fff0cb';g.fill()
    g.strokeStyle='#252c32';g.lineWidth=2;g.stroke()
  }
  element('atlas-title').textContent=city.name
  element('atlas-legend').textContent=city.id==='toronto'?'Gold subway · Rust streetcar · Sage bus · City of Toronto Open Data':'Cream dot: you · Landmarks: squares · © Ville de Paris, ODbL'
  paintMap()
  atlas.showModal()
}

element('city-map').onclick=openCityMap
