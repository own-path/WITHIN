const el=id=>document.getElementById(id)

export function openGuide() {
  const catalog=fetch('./assets/voice/landmarks.json').then(r=>r.json()).catch(()=>({}))
  const switcher=el('guide-switch'), card=el('guide-card'), replay=el('guide-replay')
  const visits=new Map()
  let selected, serial=0
  const audio=new Audio()
  let voice=false
  function speak() {
    if(!selected) return
    audio.pause()
    if('speechSynthesis' in window) window.speechSynthesis.cancel()
    const {key,index,text}=selected
    audio.src='./assets/voice/'+key+'-'+index+'.mp3'
    audio.play().catch(()=>{
      if(selected?.key!==key||!voice||!('speechSynthesis' in window)) return
      const utterance=new SpeechSynthesisUtterance(text)
      utterance.lang='en-CA'
      utterance.rate=.89
      window.speechSynthesis.speak(utterance)
    })
  }
  function stop(){
    audio.pause()
    if('speechSynthesis' in window) window.speechSynthesis.cancel()
  }
  switcher.onclick=()=>{
    voice=!voice
    switcher.textContent=voice?'Voice on':'Voice off'
    switcher.setAttribute('aria-pressed',String(voice))
    if(voice) speak()
    else stop()
  }
  replay.onclick=()=>{
    voice=true
    switcher.textContent='Voice on'
    switcher.setAttribute('aria-pressed','true')
    speak()
  }
  return {
    async approach(point,memory) {
      if(selected?.key===point.id&&!card.hidden) return
      const event=++serial
      const landmark=(await catalog)[point.id]
      if(!landmark||event!==serial)return
      const count=visits.get(point.id)||0
      visits.set(point.id,count+1)
      const result=await memory?.landmark?.(point.id)
      if(event!==serial)return
      const index=result?.index??Math.min(count,landmark.facts.length-1)
      const text=landmark.facts[index]
      if(!text)return
      selected={key:point.id,index,text}
      el('guide-landmark').textContent=landmark.name
      el('guide-source').textContent=result?.source==='agent'?'Deep Agent':'Recorded guide'
      el('guide-line').textContent=text
      card.hidden=false
      if(voice)speak()
    },
    hide() {serial++;selected=undefined;stop();card.hidden=true},
    reset() {visits.clear();this.hide()},
  }
}
