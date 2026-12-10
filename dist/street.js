const W = 480
const H = 270
const backdrop = '#18232a'
const cream = '#dbc69f'
const rust = '#a45e48'
const canvas = document.querySelector('#street')
const ctx = canvas.getContext('2d')
ctx.imageSmoothingEnabled = false

function polygon(g, color, points) {
  g.fillStyle = color
  g.beginPath()
  points.forEach(([x, y], i) => i ? g.lineTo(Math.round(x), Math.round(y)) : g.moveTo(Math.round(x), Math.round(y)))
  g.closePath()
  g.fill()
}

function line(g, color, x, y, a, b, width = 1) {
  g.strokeStyle = color
  g.lineWidth = width
  g.beginPath()
  g.moveTo(Math.round(x) + .5, Math.round(y) + .5)
  g.lineTo(Math.round(a) + .5, Math.round(b) + .5)
  g.stroke()
}

function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Height slices are projected one pixel apart to keep the building faces solid.
function stack(g, footprint, height, light, shade, roof) {
  const slice = z => footprint.map(([x, y]) => [x, y - z])
  for (let z = 0; z < height; z += 1) polygon(g, shade, slice(z))
  const [a,b,c,d] = footprint
  polygon(g, light, [d,c,[c[0],c[1]-height],[d[0],d[1]-height]])
  polygon(g, shade, [b,c,[c[0],c[1]-height],[b[0],b[1]-height]])
  polygon(g, roof, slice(height))
}

export function feet(x) { return [x, 225 - .246 * x] }
export const joint = [367, 135]
const child = { x: 338, y: 82, scale: .14 }

function tower(g) {
  const x = 291
  const y = 126
  stack(g, [[252,133],[294,123],[323,135],[279,147]], 7, '#595f59','#393f3f','#686d62')
  stack(g, [[259,129],[291,121],[313,130],[279,139]], 5, '#777a67','#545b56','#8a8974')
  polygon(g,'#9b9880',[[x-19,y+7],[x-9,96],[x-5,53],[x-4,-17],[x+5,-17],[x+7,93],[x+17,y+3],[x+7,y+10]])
  polygon(g,'#c2b496',[[x-19,y+7],[x-9,95],[x-5,53],[x-4,-17],[x,-17],[x-1,87],[x-7,y+9]])
  polygon(g,'#535b56',[[x+3,-17],[x+7,-17],[x+9,90],[x+17,y+3],[x+7,y+10],[x+3,102]])
  polygon(g,'#343e40',[[x-27,8],[x-20,0],[x+19,0],[x+25,8],[x+18,18],[x+9,22],[x-13,21],[x-22,17]])
  polygon(g,'#92917d',[[x-27,7],[x-20,0],[x+19,0],[x+25,7],[x+17,11],[x-18,11]])
  polygon(g,'#b1a88d',[[x-24,8],[x+22,8],[x+18,13],[x-20,13]])
  for(let i=-19;i<20;i+=4) line(g, i % 3 ? '#c2ae84' : '#69736c', x+i,9,x+i,11)
  line(g,'#b1a78a',x-5,24,x-10,114)
  g.fillStyle='#353f3e'
  g.fillRect(276,125,5,6)
}

function lamp(g,x,y,lit) {
  line(g,'#171f23',x+1,y,x+37,y-9,2)
  line(g,'#222c30',x,y,x,y-37,2)
  line(g,'#7e8070',x-1,y-2,x-1,y-35)
  line(g,'#222c30',x,y-36,x+8,y-38,2)
  g.fillStyle=lit ? cream : '#6d7568'
  g.fillRect(x+6,y-37,6,2)
  if(lit) {
    line(g,'#a08e71',x-3,y+4,x+15,y,1)
    line(g,'#766e5f',x-5,y+7,x+22,y+1)
  }
}

function environment(deep) {
  const layer = document.createElement('canvas')
  layer.width = W
  layer.height = H
  const g = layer.getContext('2d')
  const random = rng(220)
  const sky = ['#303e48','#35444d','#3b4a52','#415058','#46545a']
  for (let i=0;i<sky.length;i++) {
    g.fillStyle=sky[i]
    g.fillRect(0,i*20,W,20)
  }
  for(let i=0;i<110;i++) {
    const x=random()*W
    const y=random()*100
    g.fillStyle=i%2?'#ffffff09':'#0e181f18'
    g.fillRect(Math.floor(x),Math.floor(y),2+random()*44,1)
  }
  for(let x=-5;x<490;) {
    const w=8+random()*21
    const h=10+random()*36
    g.fillStyle=x%2<1?'#35434a':'#38474e'
    g.fillRect(Math.floor(x),Math.floor(109-h),Math.ceil(w),Math.ceil(h+12))
    g.fillRect(Math.floor(x+w*.26),Math.floor(105-h),2,5)
    x+=w+2+random()*6
  }
  polygon(g,'#303b40',[[0,117],[480,57],[480,270],[0,270]])
  polygon(g,'#434c4d',[[0,173],[480,65],[480,211],[234,270],[0,270]])
  polygon(g,'#353f43',[[0,205],[480,79],[480,160],[50,270],[0,270]])
  polygon(g,'#535956',[[0,185],[480,73],[480,80],[0,200]])
  polygon(g,'#292f31',[[0,197],[480,79],[480,82],[0,201]])
  polygon(g,'#585e58',[[52,270],[480,158],[480,165],[71,270]])
  polygon(g,'#383f41',[[68,270],[480,165],[480,169],[81,270]])
  for(let i=0;i<1700;i++) {
    const x=Math.floor(random()*480)
    const y=Math.floor(random()*176+94)
    if(y<174-x*.234) continue
    g.fillStyle=['#99aaa016','#141e252f','#90938a25','#c1b19218'][i%4]
    g.fillRect(x,y,Math.floor(1+random()*12),1)
  }
  for(let i=0;i<72;i++) {
    const x=random()*480
    const y=random()*150+123
    if(y<207-x*.245) continue
    line(g,i%4===0?'#747466':'#4d5757',x,y,x+4+random()*21,y-(i%3+1))
  }
  for(let x=-100;x<610;x+=47) {
    line(g,'#252f34',x,184-x*.234,x+18,195-x*.234)
    line(g,'#323d40',x,281-x*.247,x+62,310-x*.247)
  }
  for(let i=0;i<2;i++) {
    const y=238+33*i
    line(g,'#20292c',-28,y+7,505,y-135,5)
    line(g,'#747d73',-28,y+5,505,y-137,2)
    line(g,'#bbb49a',-28,y+4,505,y-138)
    line(g,'#475252',-28,y+8,505,y-134)
  }
  for(let x=3;x<480;x+=24) {
    line(g,'#8e9280',x,234-x*.266,x+9,232-x*.266)
    line(g,'#777d71',x+5,267-(x+5)*.266,x+11,266-(x+5)*.266)
  }
  // Old block faces, with repeated inset window slices and reflected light.
  for(const [x,y,w,h] of [[-27,168,54,61],[22,157,49,43],[72,146,45,57],[120,135,36,37],[163,124,35,48],[340,90,36,29],[381,85,43,44],[430,75,53,29]]) {
    stack(g,[[x,y-19],[x+w,y-27],[x+w+16,y-13],[x+8,y]],h,'#374247','#252f36','#56605d')
    line(g,'#66706a',x+8,y-h,x+w+16,y-13-h)
    for(let wx=x+16;wx<x+w+2;wx+=10) {
      for(let k=1;k<=Math.floor(h/13);k++) {
        const wy=Math.round(y-(wx-x)*.235-k*12)
        g.fillStyle='#263239'
        g.fillRect(wx,wy,6,7)
        if(random()>.55) {
          g.fillStyle=random()>.55?'#ae9b76':'#707767'
          g.fillRect(wx+1,wy+1,4,4)
        }
        line(g,'#657068',wx,wy+7,wx+6,wy+6)
      }
    }
    for(let i=0;i<6;i++) {
      const wx=x+16+random()*w
      const wy=Math.round(y+2-(wx-x)*.23+random()*8)
      line(g,'#8c866948',wx,wy,wx+7,wy-1)
    }
  }
  tower(g)
  lamp(g,111,173,true)
  lamp(g,200,151,!deep)
  lamp(g,312,123,true)
  lamp(g,422,94,deep)
  line(g,'#323b3d',-10,141,490,27)
  line(g,'#84837570',-10,142,490,28)
  line(g,'#313a3d',111,137,132,112)
  line(g,'#313a3d',200,115,219,93)
  g.fillStyle='#242f32'
  g.fillRect(172,147,2,17)
  g.fillStyle=cream
  g.fillRect(170,145,6,4)
  g.fillStyle=rust
  g.fillRect(170,145,6,1)
  line(g,'#253137',173,164,185,161)
  stack(g,[[423,173],[455,165],[471,171],[439,180]],3,'#7c7f70','#343d40','#96917d')
  return layer
}

const street = [environment(false),environment(true)]

function siding(g, force) {
  g.globalAlpha=force
  line(g,'#1e272b',221,187,481,116,5)
  line(g,'#c5b692',221,186,481,115)
  line(g,'#7b7d6e',221,188,481,117)
  line(g,'#a79172',290,179,481,125)
  line(g,'#585e57',290,181,481,127)
  for(let x=285;x<465;x+=15) {
    const y=186-(x-221)*.273
    line(g,'#6c7062',x,y+1,x+5,y+5)
  }
  g.globalAlpha=1
}

function nested(g, opacity, approach) {
  g.save()
  g.globalAlpha=opacity
  g.translate(child.x, child.y)
  g.scale(child.scale, child.scale)
  g.drawImage(street[1],0,0)
  g.restore()
  if(approach<1) {
    g.save()
    g.globalAlpha=opacity*(1-approach)*.7
    line(g,'#aba185',child.x,child.y+H*child.scale,child.x+W*child.scale,child.y+H*child.scale)
    g.restore()
  }
}

const sprite = [
  '....hhh....','...hhhhh...','...hsssh...','....sssc...',
  '....cCCc...','...cCCCCr..','...cCCCCrr.','...cCCCCrR.',
  '...cCCCCrR.','...cCCCCrr.','...ccCCc...','....dd.d...'
]
const colors = {h:'#252827',s:'#a78369',c:'#ac9878',C:'#eee0bd',r:rust,R:'#c88360',d:'#343b40'}

function traveler(g,x,y,frame,facing) {
  g.fillStyle='#15232a91'
  g.fillRect(x-8,y-1,17,2)
  g.fillStyle='#968d694d'
  g.fillRect(x-4,y+2,8,1)
  g.save()
  g.translate(Math.round(x),Math.round(y))
  g.scale(facing,1)
  const bob=frame===2||frame===4?1:0
  for(const [row, pixels] of sprite.entries()) {
    for(const [col, pixel] of [...pixels].entries()) {
      if(pixel==='.') continue
      g.fillStyle=colors[pixel]
      g.fillRect((col-5)*2,row*2-29+bob,2,2)
    }
  }
  const stride=[0,3,5,-3,-5][frame]
  const strideY=frame===2||frame===4?1:0
  line(g,'#282e34',-2,-7,-3-stride,-2-strideY*2,2)
  line(g,'#484745',3,-7,3+stride,-2,2)
  g.fillStyle='#20282d'
  g.fillRect(-4-stride,-2-strideY*2,4,2)
  g.fillRect(2+stride,-2,4,2)
  g.restore()
}

export function draw(world) {
  const {x,depth,frame,facing,fold,signal} = world
  ctx.fillStyle=backdrop
  ctx.fillRect(0,0,W,H)
  if(fold>=0) {
    const t=fold*fold*(3-2*fold)
    const zoom=Math.pow(1/child.scale,t)
    // Zoom to the very rectangle where the next block has already been drawn.
    const blend=(zoom-1)/(1/child.scale-1)
    ctx.save()
    ctx.translate(-child.x/child.scale*blend,-child.y/child.scale*blend)
    ctx.scale(zoom,zoom)
    ctx.drawImage(street[0],0,0)
    siding(ctx,1)
    nested(ctx,1,fold)
    ctx.restore()
    const [sx,sy]=feet(joint[0])
    const [tx,ty]=feet(106)
    traveler(ctx,sx+(tx-sx)*t,sy+(ty-sy)*t,0,facing)
    return
  }
  ctx.drawImage(street[depth],0,0)
  if(depth===0 && x>202) {
    const opacity=Math.min(1,(x-202)/97)
    siding(ctx,opacity)
    if(x>315) nested(ctx,Math.min(1,(x-315)/39),0)
  }
  if(signal>0) {
    const [lx,ly]=depth ? [422,94] : [200,151]
    ctx.globalAlpha=signal
    ctx.fillStyle='#e7c894'
    ctx.fillRect(lx+6,ly-37,6,2)
    ctx.globalAlpha=1
  }
  const [sx,sy]=feet(x)
  traveler(ctx,sx,sy,frame,facing)
}
