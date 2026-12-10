import {draw, joint, ready, chooseTraveler, prepareCity, activateCity, showStreet} from './street.js'
import {openMemory} from './memory.js'
import {cityPlay,enterCity,leaveCity,cityFrame,cityInteract,openCityMap} from './city-play.js'
import {openGuide} from './guide.js'

const byId = id => document.getElementById(id)
const stage = document.querySelector('.stage')
const moment = byId('moment')
const ending = byId('ending')
const soundButton = byId('sound')
const bellAt = 175
const speed = 18
const start = 106
const finish = 437
const defaultLine = 'On this block, the lamp by the bell had gone out.'
const farLine = 'This time, the bell answered from the far end of the block.'
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const moves = new Map()
const keys = new Map([
  ['KeyA',[-1,0]],['ArrowLeft',[-1,0]],['KeyD',[1,0]],['ArrowRight',[1,0]],
  ['KeyW',[0,-1]],['ArrowUp',[0,-1]],['KeyS',[0,1]],['ArrowDown',[0,1]],
])
const fresh = () => ({depth:0, encountered:false, paused:false, returned:false, finished:false, cue:'unchanged', vignette:'', source:'scripted'})
let walk = fresh()
let x = start
let z = 10
let heading = 0
let exploring = false
let distance = 0
let fold = -1
let pausedTime = 0
let leftBell = false
let answered = false
let signal = 0
let messageTime = 0
let audio
let sound = false
let motion = false
let memory
let generation = 0
let mode = null
let city
const landing=byId('landing')
document.body.classList.add('at-landing')
const guide=openGuide()
cityPlay(point=>guide.approach(point,memory),()=>guide.hide())
let selected=localStorage.getItem('within-traveler')||'cream'
const choices=[...document.querySelectorAll('input[name="traveler"]')]
if(!choices.some(choice=>choice.value===selected)) selected='cream'
for(const choice of choices){
  choice.checked=choice.value===selected
  choice.onchange=()=>{
    selected=choice.value
    localStorage.setItem('within-traveler',selected)
    chooseTraveler(selected)
  }
}
let transition=0
async function selectMode(next) {
  const version=++transition
  byId('landing-status').textContent=next==='walk'?'':'Loading streets…'
  try {
    const data=next==='walk'?null:await prepareCity(next)
    if(version!==transition)return
    if(data){activateCity(next);city=data;enterCity(data)}
    else{
      city=undefined
      leaveCity()
      showStreet()
      byId('place-city').textContent='Toronto'
      byId('place-area').textContent='CN Tower'
    }
    mode=next
    sessionStorage.setItem('within-mode',mode)
    moves.clear()
    document.body.classList.toggle('in-city',Boolean(city))
    byId('city-map').hidden=!city
    byId('guide-switch').hidden=!city
    byId('sound').hidden=Boolean(city)
    landing.inert=true
    landing.classList.add('leaving')
    document.body.classList.remove('at-landing')
    setTimeout(()=>{if(version===transition) landing.hidden=true},reducedMotion.matches?0:240)
    byId('landing-status').textContent=''
    byId('home').focus({preventScroll:true})
  } catch {
    if(version===transition) byId('landing-status').textContent='Could not load those streets. Try again.'
  }
}
function home(){
  transition++
  mode=null;city=undefined
  sessionStorage.removeItem('within-mode')
  moves.clear();leaveCity();showStreet();guide.hide()
  byId('memory-panel').hidden=true
  document.body.classList.remove('in-city')
  document.body.classList.add('at-landing')
  landing.hidden=false
  landing.inert=false
  requestAnimationFrame(()=>landing.classList.remove('leaving'))
  choices.find(choice=>choice.checked)?.focus()
}
for(const button of document.querySelectorAll('[data-world]')) button.onclick=()=>selectMode(button.dataset.world)
byId('home').onclick=home

function announce(text) {
  moment.textContent = text
  messageTime = 4
}

function ring(far) {
  signal = 1
  if (!sound || !audio || audio.state!=='running') return
  const startTime=audio.currentTime
  for (const [interval,pitch,volume] of [[0,690,.13],[.013,1230,.045],[.23,690,.09]]) {
    const note=audio.createOscillator()
    const gain=audio.createGain()
    const t=startTime+interval
    note.type='sine'
    note.frequency.value=pitch
    gain.gain.setValueAtTime(.0001,t)
    gain.gain.exponentialRampToValueAtTime(volume*(far?.34:1),t+.02)
    gain.gain.exponentialRampToValueAtTime(.0001,t+(far?1.5:.84))
    note.connect(gain).connect(audio.destination)
    note.start(t)
    note.stop(t+1.55)
  }
}

soundButton.addEventListener('click', async () => {
  if (!sound) {
    if (!window.AudioContext) {
      soundButton.textContent = 'Sound unavailable'
      soundButton.disabled = true
      return
    }
    try {
      audio ||= new AudioContext()
      await audio.resume()
    } catch {
      soundButton.textContent = 'Sound unavailable'
      soundButton.disabled = true
      return
    }
  }
  sound = !sound
  soundButton.textContent = sound ? 'Sound on' : 'Sound off'
  soundButton.setAttribute('aria-pressed',String(sound))
})

function checkpoint(storyEvent = false) {
  memory?.save(structuredClone(walk),storyEvent,generation)
}

function startOver() {
  generation++
  walk=fresh()
  x=start
  distance=0
  fold=-1
  leftBell=false
  pausedTime=0
  answered=false
  signal=0
  z=10
  heading=0
  exploring=false
  moves.clear()
  stage.classList.remove('walking')
  moment.textContent=''
  ending.hidden=true
  byId('layer').textContent='STREET LEVEL'
}

function localCue() {
  if(walk.source==='agent') return
  walk.cue=walk.returned?'bell_farther':'unchanged'
  walk.vignette=walk.returned?farLine:defaultLine
}

function complete() {
  walk.finished=true
  localCue()
  ending.hidden=false
  byId('last-line').textContent=walk.vignette
  checkpoint()
}

byId('again').addEventListener('click', async () => {
  if(memory && !await memory.clearWalk()) return
  startOver()
  byId('right').focus()
})

byId('explore').addEventListener('click',()=>{
  exploring=true
  ending.hidden=true
  byId('right').focus()
})

function permitInput(event) {
  return mode && !event.altKey && !event.metaKey && !event.ctrlKey && !event.target.closest?.('#memory-panel,dialog')
}
window.addEventListener('keydown',event=>{
  if(!permitInput(event)) return
  if(city&&!event.repeat&&(event.code==='KeyE'||event.code==='KeyM')) {
    event.preventDefault()
    if(event.code==='KeyE') cityInteract()
    else openCityMap()
    return
  }
  if(!keys.has(event.code))return
  event.preventDefault()
  moves.set(event.code,keys.get(event.code))
})
window.addEventListener('keyup', event=>moves.delete(event.code))
window.addEventListener('blur',()=>moves.clear())
document.addEventListener('visibilitychange',()=>{if(document.hidden) moves.clear()})

for(const [id,direction] of [['left',[-1,0]],['right',[1,0]],['up',[0,-1]],['down',[0,1]]]) {
  const button=byId(id)
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0) return
    event.preventDefault()
    button.setPointerCapture(event.pointerId)
    moves.set(event.pointerId,direction)
    button.dataset.held=''
  })
  function release(event) {
    moves.delete(event.pointerId)
    delete button.dataset.held
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(event,release)
  for(const key of ['Space','Enter']) {
    button.addEventListener('keydown',event=>{
      if(event.code!==key) return
      event.preventDefault()
      moves.set(key,direction)
    })
    button.addEventListener('keyup',event=>{if(event.code===key) moves.delete(key)})
  }
}

function checkBell(direction,dt) {
  const delta=Math.hypot(x-bellAt,(z-10)*2.6)
  if(delta<7 && !walk.encountered) {
    walk.encountered=true
    ring(false)
    announce('A streetcar bell. Hold still to listen.')
    checkpoint()
  }
  if (walk.paused && delta>=19) leftBell=true
  if(delta<9 && !direction && walk.encountered) {
    pausedTime+=dt
    if(pausedTime<.85) return
    if(!walk.paused) {
      walk.paused=true
      announce('The bell falls quiet.')
      checkpoint()
    } else if(leftBell && !walk.returned) {
      walk.returned=true
      localCue()
      announce('The bell keeps its place.')
      checkpoint()
    }
  } else pausedTime=0
}

function enterFold() {
  fold=0
  walk.depth=1
  localCue()
  checkpoint(true)
}

function update(dt) {
  signal=Math.max(0,signal-dt)
  messageTime-=dt
  if(messageTime<0 && moment.textContent) moment.textContent=''
  if(fold>=0) {
    fold+=reducedMotion.matches?1:dt/2.45
    if(fold>=1) {
      fold=-1
      x=start
      z=10
      byId('layer').textContent='ONE LEVEL WITHIN'
    }
    return
  }
  motion=false
  if(walk.finished&&!exploring) return
  const [mx,mz]=[...moves.values()].reduce(([a,b],[dx,dz])=>[a+dx,b+dz],[0,0]).map(Math.sign)
  const direction=Math.hypot(mx,mz)
  const pace=direction?dt*speed/direction:0
  let next=Math.max(35,Math.min(491,x+mx*pace))
  let nextZ=Math.max(-37,Math.min(34,z+mz*pace*.32))
  if (insidePlinth(next,nextZ)) {
    if (!insidePlinth(next,z)) nextZ=z
    else next=x
  }
  motion=x!==next||z!==nextZ
  if(motion) {
    stage.classList.add('walking')
    heading=Math.atan2(-mz,mx)
    distance+=Math.hypot(next-x,(nextZ-z)/.32)
    x=next
    z=nextZ
  }
  if(!walk.depth) {
    checkBell(direction,dt)
    if(x>=joint[0]&&x<421&&z>=-6&&z<=12) enterFold()
    return
  }
  if(!answered && x>=(walk.cue==='bell_farther'?400:bellAt)) {
    answered=true
    ring(walk.cue==='bell_farther')
    announce(walk.cue==='bell_farther'?'A bell farther down the block.':'A bell beside the dark lamp.')
  }
  if(!walk.finished&&x>=finish&&z>-8&&z<16) complete()
}

function insidePlinth(x,z) {
  const px=(x-start)*.32
  return px>18&&px<46&&z>-40&&z<-18
}

let last=performance.now()
function loop(now) {
  const dt=Math.min(.05,(now-last)/1000)
  last=now
  if(city){
    const [mx,mz]=[...moves.values()].reduce(([a,b],[dx,dz])=>[a+dx,b+dz],[0,0]).map(Math.sign)
    draw(cityFrame(dt,mx,mz,now/1000))
    requestAnimationFrame(loop)
    return
  }
  if(mode==='walk')update(dt)
  const frame=motion?1+Math.floor(distance/2.5)%4:0
  draw({x,z,depth:walk.depth,heading,frame,fold,signal,cue:walk.cue,clock:now/1000})
  requestAnimationFrame(loop)
}
ready.then(()=>{
  document.body.classList.add('ready')
  chooseTraveler(selected)
  requestAnimationFrame(loop)
  const from=sessionStorage.getItem('within-mode')
  if(['walk','toronto','paris'].includes(from))selectMode(from)
}).catch(()=>{
  document.querySelector('#loading').textContent='The street could not load. Reload to try again.'
})

memory=openMemory({
  readWalk:()=>structuredClone(walk),
  generation:()=>generation,
  restore(saved) {
    walk={...fresh(),...saved}
    fold=-1
    x=start
    z=10
    leftBell=walk.paused
    if(walk.depth||walk.encountered) {
      if(walk.depth) byId('layer').textContent='ONE LEVEL WITHIN'
      else x=bellAt
      stage.classList.add('walking')
    }
    if(walk.finished) {
      x=finish
      localCue()
      ending.hidden=false
      byId('last-line').textContent=walk.vignette
    }
    return true
  },
  applyStory(story) {
    // A late reply can still supply the line, but the cue cannot move a bell that already rang.
    if(!answered) walk.cue=story.cue
    walk.vignette=story.vignette
    walk.source='agent'
    if(walk.finished) byId('last-line').textContent=walk.vignette
    checkpoint()
  },
  reset(){startOver();guide.reset();if(city)enterCity(city)},
})
