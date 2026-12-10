import {draw, joint} from './street.js'
import {openMemory} from './memory.js'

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
const keys = new Map([['KeyA',-1],['ArrowLeft',-1],['KeyD',1],['ArrowRight',1]])
const fresh = () => ({depth:0, encountered:false, paused:false, returned:false, finished:false, cue:'unchanged', vignette:'', source:'scripted'})
let walk = fresh()
let x = start
let facing = 1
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
let hasMoved = false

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
  facing=1
  hasMoved=false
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
  await memory?.clearWalk()
  startOver()
  byId('right').focus()
})

function permitInput(event) {
  return !event.altKey && !event.metaKey && !event.ctrlKey && !event.target.closest('#memory-panel')
}
window.addEventListener('keydown',event=>{
  if(!keys.has(event.code)||!permitInput(event)) return
  event.preventDefault()
  moves.set(event.code,keys.get(event.code))
})
window.addEventListener('keyup', event=>moves.delete(event.code))
window.addEventListener('blur',()=>moves.clear())
document.addEventListener('visibilitychange',()=>{if(document.hidden) moves.clear()})

for(const [id,direction] of [['left',-1],['right',1]]) {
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
  const delta=Math.abs(x-bellAt)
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
      byId('layer').textContent='ONE LEVEL WITHIN'
    }
    return
  }
  if(walk.finished) return
  const direction=Math.sign([...moves.values()].reduce((a,b)=>a+b,0))
  const next=Math.max(35,Math.min(finish,x+direction*dt*speed))
  motion=x!==next
  if(motion) {
    hasMoved=true
    stage.classList.add('walking')
    facing=direction
    distance+=Math.abs(next-x)
    x=next
  }
  if(!walk.depth) {
    checkBell(direction,dt)
    if(x>=joint[0]) enterFold()
    return
  }
  if(!answered && x>=(walk.cue==='bell_farther'?400:bellAt)) {
    answered=true
    ring(walk.cue==='bell_farther')
    announce(walk.cue==='bell_farther'?'A bell farther down the block.':'A bell beside the dark lamp.')
  }
  if(x>=finish) complete()
}

let last=performance.now()
function loop(now) {
  const dt=Math.min(.05,(now-last)/1000)
  last=now
  update(dt)
  const frame=motion?1+Math.floor(distance/2.5)%4:0
  draw({x,depth:walk.depth,facing,frame,fold,signal})
  requestAnimationFrame(loop)
}
draw({x,depth:0,frame:0,facing:1,fold:-1,signal:0})
requestAnimationFrame(loop)

memory=openMemory({
  readWalk:()=>structuredClone(walk),
  generation:()=>generation,
  restore(saved) {
    if(hasMoved) return false
    walk={...fresh(),...saved}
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
  reset:startOver,
})
