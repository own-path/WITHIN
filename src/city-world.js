import { AdditiveBlending, BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Object3D, PlaneGeometry, Shape, ShapeGeometry, Vector3 } from 'three'

const cube = new BoxGeometry(), groundPlane = new PlaneGeometry(), transform = new Object3D()
const solid = new MeshLambertMaterial()
const coneGeometry = new CylinderGeometry(.18,2.6,2.7,10,1,true)
coneGeometry.translate(0,-1.35,0)
const coneMaterial = new MeshBasicMaterial({color:'#f2c98a',transparent:true,opacity:.075,blending:AdditiveBlending,depthWrite:false})
const tint = new Color()
const dataCache = new Map()
const cityConfig = {
  toronto: {name:'Toronto', spawn:[8,-6], water:'#172b36', land:'#364344', homes:['#61635d','#675f57','#4b575a','#7d7465','#78685e']},
  paris: {name:'Paris', spawn:[9,4], water:'#26303a', land:'#494347', homes:['#877669','#a3947a','#7a7170','#958878','#756a6a']},
}

export const landmarks = {
  toronto: [
    {id:'cn-tower',name:'CN Tower',x:0,z:0},
    {id:'union-station',name:'Union Station',x:66,z:-38},
    {id:'city-hall',name:'Toronto City Hall',x:38,z:-151},
    {id:'high-park',name:'High Park',x:-792,z:-58},
    {id:'fort-york',name:'Fort York',x:-164,z:38},
    {id:'scarborough-bluffs',name:'Scarborough Bluffs',x:1541,z:-861},
  ],
  paris: [
    {id:'eiffel-tower',name:'Eiffel Tower',x:0,z:0},
    {id:'arc-de-triomphe',name:'Arc de Triomphe',x:5,z:-214},
    {id:'louvre',name:'Louvre',x:395,z:-31},
    {id:'notre-dame',name:'Notre-Dame',x:507,z:75},
  ],
}

const clamp = (v,min,max) => Math.min(max,Math.max(min,v))
const distance = (x,z,point) => Math.hypot(x-point.x,z-point.z)
const tileKey = (x,z,size) => Math.floor(x/size)+','+Math.floor(z/size)

function polygonContains(ring,x,z) {
  let hit=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [a,b]=ring[i], [c,d]=ring[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a) hit=!hit
  }
  return hit
}

function routeDistances(route) {
  const path=route.shape
  const progress=[0]
  for(let i=1;i<path.length;i++) progress.push(progress[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
  let previous=0
  for(const stop of route.stops) {
    let best=Infinity, at=previous
    for(let i=1;i<path.length;i++) {
      if(progress[i]+.5<previous) continue
      const [ax,az]=path[i-1],[bx,bz]=path[i]
      const dx=bx-ax,dz=bz-az,L=progress[i]-progress[i-1]
      if(L<.001) continue
      const t=clamp(((stop.x-ax)*dx+(stop.z-az)*dz)/(L*L),0,1)
      const atDistance=progress[i-1]+L*t
      const error=Math.hypot(stop.x-ax-dx*t,stop.z-az-dz*t)
      if(atDistance+.5>=previous&&error<best) { at=atDistance;best=error }
    }
    stop.at=at
    previous=at
  }
  route.progress=progress
}

export function loadCity(id) {
  if(!dataCache.has(id)) {
    dataCache.set(id,Promise.all([
      fetch('./assets/'+id+'/city.json').then(r=>{if(!r.ok)throw Error('City data unavailable');return r.json()}),
      fetch('./assets/'+id+'/streets.bin').then(r=>{if(!r.ok)throw Error('Streets unavailable');return r.arrayBuffer()}),
    ]).then(([data,buffer])=>{
      const roads=new Map()
      const view=new DataView(buffer)
      const all=[]
      for(let o=0;o+9<view.byteLength;o+=10) {
        const item=[0,2,4,6].map(p=>view.getInt16(o+p,true))
        item.push(view.getUint8(o+8))
        all.push(item)
        const [a,b,c,d]=item
        // A segment is drawn once, in the tile containing its midpoint.
        const key=tileKey((a+c)/2,(b+d)/2,data.size)
        if(!roads.has(key)) roads.set(key,[])
        roads.get(key).push(item)
      }
      for(const district of data.districts) district.boxes=district.rings.map(ring=>[
        Math.min(...ring.map(p=>p[0])),Math.min(...ring.map(p=>p[1])),
        Math.max(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[1]))
      ])
      for(const route of data.routes) routeDistances(route)
      return {...data,all,roads,id,...cityConfig[id],landmarks:landmarks[id]}
    }).catch(error=>{dataCache.delete(id);throw error}))
  }
  return dataCache.get(id)
}

export function districtAt(city,x,z) {
  return city.districts.find(({rings,boxes})=>rings.some((ring,i)=>{
    const [a,b,c,d]=boxes[i]
    return x>=a&&z>=b&&x<=c&&z<=d&&polygonContains(ring,x,z)
  }))?.name
}

export function localRoads(city,x,z) {
  const tx=Math.floor(x/city.size),tz=Math.floor(z/city.size)
  const roads=[]
  for(let dx=-1;dx<=1;dx++) for(let dz=-1;dz<=1;dz++) {
    const found=city.roads.get((tx+dx)+','+(tz+dz))
    if(found) roads.push(...found)
  }
  return roads
}

function distanceToSegment(x,z,[a,b,c,d]) {
  const dx=c-a,dz=d-b
  const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz),0,1)
  return Math.hypot(x-a-t*dx,z-b-t*dz)
}

// Roads only: the traveler keeps to streets, paths and their sidewalks, plus landmark plazas.
const walkWidths=[.68,1.9,2.7,3.5,4.7]
export function walkable(city,x,z) {
  if(city.landmarks.some(point=>distance(x,z,point)<9)) return true
  return localRoads(city,x,z).some(road=>road[4]<5&&distanceToSegment(x,z,road)<walkWidths[road[4]]*.5+1.35)
}

export function routesAt(city,x,z,radius=15) {
  return city.routes.map(route=>{
    let closest=null
    for(let index=0;index<route.stops.length-1;index++) {
      const stop=route.stops[index],gap=distance(x,z,stop)
      if(gap<=radius&&(!closest||gap<closest.gap)) closest={route,index,stop,gap}
    }
    return closest
  }).filter(Boolean).sort((a,b)=>a.gap-b.gap)
}

export function onRoute(ride) {
  const points=ride.route.shape, progress=ride.route.progress
  let i=ride.segment??1
  while(i<progress.length-1&&progress[i]<ride.distance) i++
  while(i>1&&progress[i-1]>ride.distance) i--
  ride.segment=i
  const [ax,az]=points[i-1], [bx,bz]=points[i]
  const t=clamp((ride.distance-progress[i-1])/Math.max(.001,progress[i]-progress[i-1]),0,1)
  return [ax+t*(bx-ax),az+t*(bz-az),Math.atan2(az-bz,bx-ax)]
}

function batch(parent,parts,flat=false) {
  if(!parts.length) return
  const mesh=new InstancedMesh(cube,flat?new MeshBasicMaterial():solid,parts.length)
  parts.forEach(([x,y,z,w,h,d,color,angle=0],i)=>{
    transform.position.set(x,y,z)
    transform.scale.set(w,h,d)
    transform.rotation.set(0,angle,0)
    transform.updateMatrix()
    mesh.setMatrixAt(i,transform.matrix)
    mesh.setColorAt(i,tint.set(color))
  })
  mesh.computeBoundingSphere()
  parent.add(mesh)
}

function shapeMesh(ring,color,y=0) {
  const shape=new Shape()
  ring.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z))
  const mesh=new Mesh(new ShapeGeometry(shape),new MeshLambertMaterial({color,polygonOffset:true,polygonOffsetFactor:1}))
  mesh.rotation.x=-Math.PI/2
  mesh.position.y=y
  return mesh
}

function randomFrom(seed) {
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}

function cityTile(city,key,poolMaterial) {
  const group=new Group(), ground=[], vertical=[], lit=[], pools=[]
  const roads=city.roads.get(key)||[]
  const [tx,tz]=key.split(',').map(Number)
  const random=randomFrom(Math.imul(tx,8123)^Math.imul(tz,61583))
  const candidates=localRoads(city,tx*city.size,tz*city.size)
  const buildings=new Set()
  const widths=[.68,1.9,2.7,3.5,4.7,1.4,5,.65]
  for(const [a,b,c,d,kind] of roads) {
    const dx=c-a,dz=d-b,length=Math.hypot(dx,dz)
    if(length<.1) continue
    const roadColor=['#61675d','#30393e','#333a3c','#3b4243','#353c43','#514d48','#21333a','#938c78'][kind]
    const angle=-Math.atan2(dz,dx), width=widths[kind]
    ground.push([(a+c)/2,.05+kind*.006,(b+d)/2,length+.25,.075,width,roadColor,angle])
    if(kind>=1&&kind<=4) {
      ground.push([(a+c)/2,.045,(b+d)/2,length+.6,.07,width+1.25,'#636760',angle])
      if(kind>=2&&length>4) ground.push([(a+c)/2,.133,(b+d)/2,length*.66,.015,.07,'#a0967a',angle])
    }
    if(kind<1||kind>3||length<4) continue
    const count=Math.min(12,Math.max(1,Math.floor(length/5.4)))
    for(let i=0;i<count;i++) for(const side of [-1,1]) {
      const t=(i+.5)/count, seed=random()
      if(seed<.21) continue
      const setback=width*.5+2.4+random()*2
      const x=a+dx*t-side*dz/length*setback,z=b+dz*t+side*dx/length*setback
      const key=Math.round(x/3)+','+Math.round(z/3)
      if(buildings.has(key)||city.landmarks.some(point=>distance(x,z,point)<8)) continue
      if(candidates.some(road=>road[4]>0&&road[4]<7&&distanceToSegment(x,z,road)<widths[road[4]]*.55+1.2)) continue
      buildings.add(key)
      const h=city.id==='paris'?2.1+random()*3.4:1.5+random()*4.6+(Math.hypot(x,z)<140&&seed>.64?6:0)
      const w=2.7+random()*2.8, dep=2.4+random()*2
      const color=city.homes[Math.floor(random()*city.homes.length)]
      vertical.push([x,h/2,z,w,h,dep,color,angle])
      vertical.push([x,h+.14,z,w+.19,.29,dep+.19,city.id==='paris'?'#646377':'#484f52',angle])
      if(h>3) {
        const along=Math.cos(angle),across=-Math.sin(angle), near=dep/2+.04
        for(const sign of [-1,1]) for(const offset of [-.68,.68]) {
          lit.push([x+along*offset-across*near*sign,h*.68,z+across*offset+along*near*sign,.46,.63,.1,seed>.57?'#b3976c':'#354348',angle])
        }
      }
    }
    if(kind>=1&&kind<=3&&length>7) {
      // Street life: parked cars, benches, bollards and pedestrians along the curb.
      const along=Math.cos(angle),across=-Math.sin(angle)
      const props=Math.min(5,Math.floor(length/7))
      for(let i=0;i<props;i++){
        const t=(i+.3+random()*.4)/props, side=random()>.5?1:-1, roll=random()
        const curb=width*.5+.75
        const px=a+dx*t-side*dz/length*curb, pz=b+dz*t+side*dx/length*curb
        if(city.landmarks.some(point=>distance(px,pz,point)<8)) continue
        if(roll<.45){
          const body=['#6c3a33','#3c4f5c','#8a8576','#2f3437','#5b6a4c','#a08a5a'][Math.floor(random()*6)]
          vertical.push([px,.36,pz,1.9,.5,.92,body,angle])
          vertical.push([px-along*.1,.74,pz-across*.1,1.05,.36,.84,'#2b3438',angle])
          lit.push([px+along*.97,.38,pz+across*.97,.05,.12,.7,'#f3dfae',angle])
          lit.push([px-along*.97,.38,pz-across*.97,.05,.12,.7,'#c2483b',angle])
        } else if(roll<.62){
          vertical.push([px,.32,pz,1.5,.12,.46,'#5c4636',angle])
          vertical.push([px+side*across*.2,.55,pz-side*along*.2,1.5,.42,.08,'#5c4636',angle])
        } else if(roll<.8){
          for(const o of [-.9,0,.9]) vertical.push([px+along*o,.3,pz+across*o,.18,.6,.18,'#4a4f4f'])
        } else {
          const coat=['#7a4a3a','#3f5160','#6b6650','#4b3f55'][Math.floor(random()*4)]
          vertical.push([px,.32,pz,.26,.64,.26,'#2c3236'])
          vertical.push([px,.86,pz,.36,.5,.3,coat])
          vertical.push([px,1.24,pz,.24,.24,.24,'#c79f82'])
        }
      }
    }
    if(kind>=2&&length>11) {
      const x=(a+c)/2+(dz/length)*(width*.65),z=(b+d)/2-(dx/length)*(width*.65)
      vertical.push([x,1.4,z,.13,2.8,.12,'#4d5352'])
      lit.push([x,2.74,z,.38,.14,.28,'#e2c096'])
      if(pools.length<18&&(kind>=3||pools.length<6)) pools.push([x,z])
    }
  }
  for(const route of city.routes) {
    for(const stop of route.stops) {
      if(tileKey(stop.x,stop.z,city.size)!==key) continue
      const mark=stop.x+','+stop.z
      if(buildings.has(mark)) continue
      buildings.add(mark)
      vertical.push([stop.x,1.1,stop.z,.16,2.2,.16,'#626867'])
      lit.push([stop.x,2.1,stop.z,.63,.5,.23,route.mode==='subway'?'#e0bd83':'#b3755d'])
    }
  }
  batch(group,ground)
  batch(group,vertical)
  batch(group,lit,true)
  const lightPools=new InstancedMesh(groundPlane,poolMaterial,pools.length)
  pools.forEach(([x,z],i)=>{
    transform.position.set(x,.145,z)
    transform.rotation.set(-Math.PI/2,0,0)
    transform.scale.set(7,6,1)
    transform.updateMatrix()
    lightPools.setMatrixAt(i,transform.matrix)
  })
  lightPools.computeBoundingSphere()
  group.add(lightPools)
  // Visible light cones under each lamp, like the spotlight beams in sprite-stacked night scenes.
  const cones=new InstancedMesh(coneGeometry,coneMaterial,pools.length)
  pools.forEach(([x,z],i)=>{
    transform.position.set(x,2.7,z)
    transform.rotation.set(0,0,0)
    transform.scale.set(1,1,1)
    transform.updateMatrix()
    cones.setMatrixAt(i,transform.matrix)
  })
  cones.computeBoundingSphere()
  group.add(cones)
  return group
}

function beam(parent,a,b,width,col) {
  const vector=new Vector3().subVectors(b,a)
  const mesh=new Mesh(cube,new MeshLambertMaterial({color:col}))
  mesh.position.copy(a).addScaledVector(vector,.5)
  mesh.scale.set(width,vector.length(),width)
  mesh.quaternion.setFromUnitVectors(new Vector3(0,1,0),vector.normalize())
  parent.add(mesh)
}

function landmarkGroup(city,tower) {
  const group=new Group(), shapes=[]
  for(const point of city.landmarks) {
    const {id,x,z}=point
    if(id==='cn-tower') {
      if(tower){const mesh=tower();mesh.position.set(x,.6,z);mesh.scale.setScalar(.54);group.add(mesh)}
      shapes.push([x,.25,z,13,.5,12,'#8a8676'])
    } else if(id==='eiffel-tower') {
      const steel='#8e7960', bronze='#a58762'
      for(const sx of [-1,1]) for(const sz of [-1,1]) {
        let previous=new Vector3(x+sx*7,0,z+sz*7)
        for(const [level,spread] of [[8,4.5],[18,2.4],[29,1.2],[38,.3]]) {
          const next=new Vector3(x+sx*spread,level,z+sz*spread)
          beam(group,previous,next,level<20?.78:.45,steel)
          for(const axis of [0,1]){
            const opposite=next.clone()
            if(axis===0) opposite.x=x-sx*spread
            else opposite.z=z-sz*spread
            beam(group,previous,opposite,.28,bronze)
          }
          previous=next
        }
      }
      for(const [y,w,h] of [[8,11,1],[18,6,.75],[37.5,2.65,1.4],[41,.4,5]]) shapes.push([x,y,z,w,h,w,'#a58a64'])
    } else if(id==='union-station'||id==='louvre') {
      shapes.push([x,2,z,22,4,9,'#9b8b71'],[x,4.15,z,23,.55,9.45,'#b1a085'],[x,4.75,z,18,.7,7.5,'#686461'])
      for(let i=-9;i<=9;i+=2) shapes.push([x+i,2.2,z+4.7,.46,4.2,.48,'#b9a588'])
    } else if(id==='city-hall') {
      for(const side of [-1,1]) for(let i=-3;i<=3;i++){
        shapes.push([x+side*(5.1+i*i*.15),side===1?6:4.9,z+i*1.1,1.45,side===1?12:9.8,1.4,'#8f8f82'])
      }
      shapes.push([x,.63,z,15,1.24,11,'#abb0a5'])
    } else if(id==='arc-de-triomphe') {
      shapes.push([x-3.3,3.6,z,2.55,7.2,3.7,'#a89a81'],[x+3.3,3.6,z,2.55,7.2,3.7,'#a89a81'],[x,7.5,z,9.8,2.2,4,'#b6a88b'])
    } else if(id==='notre-dame') {
      shapes.push([x,2.45,z,8,4.9,12,'#968a74'],[x-2.75,4.7,z+5,2.4,9.4,2.5,'#a79b83'],[x+2.75,4.7,z+5,2.4,9.4,2.5,'#a79b83'],[x,5,z-1,1.4,10,1.4,'#6e6664'])
    } else {
      shapes.push([x,.28,z,12,.54,10,'#777b62'])
      for(let i=-3;i<=3;i++) shapes.push([x+i*1.7,1.25,z+Math.abs(i)*.7,1.3,2.5,1.3,'#53604e'])
    }
  }
  batch(group,shapes)
  return group
}

export function createCityView(scene,city,tower,poolMaterial) {
  const root=new Group(), layers=new Map()
  const [minX,minZ,maxX,maxZ]=city.bounds
  const waters=new Mesh(new PlaneGeometry(maxX-minX+500,maxZ-minZ+500),new MeshBasicMaterial({color:city.water}))
  waters.rotation.x=-Math.PI/2
  waters.position.set((minX+maxX)/2,-.2,(minZ+maxZ)/2)
  root.add(waters)
  for(const district of city.districts) for(const ring of district.rings) root.add(shapeMesh(ring,city.land))
  if(city.river) {
    const wet=[]
    for(let i=1;i<city.river.length;i++) {
      const [a,b]=city.river[i-1], [c,d]=city.river[i]
      wet.push([(a+c)/2,.014,(b+d)/2,Math.hypot(c-a,d-b)+1,.018,10,city.water,-Math.atan2(d-b,c-a)])
    }
    batch(root,wet,true)
  }
  root.add(landmarkGroup(city,tower))
  const vehicles={}
  for(const mode of ['bus','streetcar','subway']){
    const vehicle=new Group()
    const band=mode==='subway'?'#8b979e':'#a2604d'
    const top=mode==='subway'?'#a3a6a3':'#dfcfad'
    const length=mode==='subway'?10:mode==='streetcar'?7.8:5.7
    const parts=[
      [0,.37,0,length,.72,1.29,'#30343a'],[0,1.02,0,length+.15,.82,1.34,band],
      [0,1.62,0,length+.12,.62,1.33,top],[0,1.97,0,length,.2,1.26,'#959187'],
      [length/2+.071,1.65,0,.03,.48,.88,'#34424a']
    ]
    for(const side of [-1,1]) for(let i=-length/2+.62;i<length/2-.35;i+=.79) {
      parts.push([i,1.66,side*.676,.56,.37,.033,'#34434f'])
    }
    if(mode==='streetcar'){
      parts.push([0,2.26,0,.78,.42,.42,'#555c5d'])
      const a=new Vector3(-.45,2.15,0),b=new Vector3(-1.8,3.05,0)
      beam(vehicle,a,b,.095,'#77786c')
    }
    if(mode==='bus')for(const lx of [-1.6,1.45])for(const zz of [-.7,.7]){
      parts.push([lx,.36,zz,.69,.69,.24,'#21292c'])
    }
    batch(vehicle,parts)
    batch(vehicle,[[length/2+.083,.92,-.45,.04,.16,.16,'#eedcaf'],[length/2+.083,.92,.45,.04,.16,.16,'#eedcaf']],true)
    root.add(vehicle)
    vehicles[mode]=vehicle
  }
  scene.add(root)
  let current=''
  function present(x,z,ride,heading) {
    const key=tileKey(x,z,city.size)
    if(key!==current) {
      current=key
      const [tx,tz]=key.split(',').map(Number)
      for(let a=tx-1;a<=tx+1;a++) for(let b=tz-1;b<=tz+1;b++) {
        const partKey=a+','+b
        if(!layers.has(partKey)){const mesh=cityTile(city,partKey,poolMaterial);layers.set(partKey,mesh);root.add(mesh)}
      }
      for(const [id,mesh] of layers) {
        const [a,b]=id.split(',').map(Number)
        if(Math.abs(a-tx)>1||Math.abs(b-tz)>1){
          root.remove(mesh)
          mesh.traverse(obj=>{if(obj.isInstancedMesh){obj.dispose();if(obj.material!==solid&&obj.material!==poolMaterial)obj.material.dispose()}})
          layers.delete(id)
        }
      }
    }
    for(const [mode,vehicle] of Object.entries(vehicles)){
      vehicle.visible=mode===ride?.route.mode
      if(vehicle.visible){
        vehicle.position.set(x,0,z)
        vehicle.rotation.y=heading
      }
    }
  }
  return {root,present}
}
