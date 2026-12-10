import {supabaseUrl,supabaseKey} from './config.js'

const authKey='within-guest:'+supabaseUrl
const walks='/rest/v1/within_walks'
const columns='session_id,depth,encountered,paused,returned,finished,cue,vignette,source'

export function openMemory(game) {
  const button=document.querySelector('#memory')
  const panel=document.querySelector('#memory-panel')
  const action=document.querySelector('#memory-action')
  const status=document.querySelector('#save-status')
  let session
  try { session=JSON.parse(localStorage.getItem(authKey)) } catch {}
  let enabled=Boolean(session)
  let row
  let pending=Promise.resolve()
  let busy=false
  let attempted
  let revision=0

  button.onclick=()=>{panel.hidden=!panel.hidden}
  document.querySelector('#memory-close').onclick=()=>{panel.hidden=true;button.focus()}

  function show(text) {
    button.setAttribute('aria-pressed',String(enabled))
    button.textContent=enabled?'Story memory on':'Story memory off'
    action.textContent=enabled?'Erase memory and turn off':'Enable story memory'
    action.disabled=!supabaseKey||busy
    status.textContent=text || (enabled
      ? 'This browser can resume the walk. Story: '+(row?.source==='agent'?'live Deep Agent.':'scripted vignette.')
      : 'Save this walk in Supabase and let the story respond to the encounters you save.')
  }

  async function request(path,settings={},token) {
    const headers={apikey:supabaseKey,'Content-Type':'application/json',...settings.headers}
    if(token) headers.Authorization='Bearer '+token
    const response=await fetch(supabaseUrl+path,{...settings,headers,signal:settings.signal||AbortSignal.timeout(9000)})
    if(!response.ok) throw new Error('Supabase returned '+response.status)
    if(response.status!==204) {
      const body=await response.text()
      return body?JSON.parse(body):null
    }
  }

  async function auth(create=false) {
    if(session?.expires_at>Date.now()/1000+45) return session.access_token
    const path=session?'/token?grant_type=refresh_token':'/signup'
    if(!session&&!create) throw new Error('No saved session')
    const body=session?{refresh_token:session.refresh_token}:{data:{}}
    session=await request('/auth/v1'+path,{method:'POST',body:JSON.stringify(body)})
    localStorage.setItem(authKey,JSON.stringify(session))
    return session.access_token
  }

  function takeRow(next) {
    row=next
    show()
  }

  async function story(saved, generation, version) {
    if(!saved?.depth || saved.source==='agent' || attempted===saved.session_id) return
    attempted=saved.session_id
    try {
      const token=await auth()
      const result=await request('/functions/v1/within-story',{
        method:'POST',
        body:JSON.stringify({session_id:saved.session_id}),
        signal:AbortSignal.timeout(16000)
      },token)
      if(version!==revision||generation!==game.generation()||!enabled||row?.session_id!==saved.session_id) return
      if(result?.source==='agent' && ['unchanged','bell_farther'].includes(result.cue) &&
        typeof result.vignette==='string' && result.vignette.length<=140) {
        takeRow({...row,...result})
        game.applyStory(result)
      }
    } catch {
      // The scripted cue is already saved with the crossing.
    }
  }

  async function put(walk,token) {
    const {depth,encountered,paused,returned,finished}=walk
    const path=walks+'?select='+columns+(row?'&session_id=eq.'+row.session_id:'')
    const records=await request(path,{
      method:row?'PATCH':'POST',
      headers:{Prefer:'return=representation'},
      body:JSON.stringify({depth,encountered,paused,returned,finished})
    },token)
    if(!records?.[0]) throw new Error('The saved walk has changed')
    takeRow(records[0])
  }

  function save(walk,storyEvent,generation) {
    if(!enabled) return
    const version=revision
    pending=pending.then(async()=>{
      if(!enabled||version!==revision||generation!==game.generation()) return
      await put(walk,await auth())
      if(storyEvent) void story(row,generation,version)
    }).catch(()=>show('Save could not sync. Story: scripted vignette.'))
  }

  async function clearWalk(disable=false) {
    if(!enabled) return true
    if(busy) return false
    busy=true
    revision++
    show('Erasing saved walk…')
    try {
      await pending
      const token=await auth()
      const [saved]=await request(walks+'?select=session_id',{cache:'no-store'},token)
      if(saved) await request(walks+'?session_id=eq.'+saved.session_id,{method:'DELETE'},token)
      row=undefined
      if(disable) {
        localStorage.removeItem(authKey)
        session=undefined
        enabled=false
      }
      return true
    } catch {
      show('Could not erase the saved walk. Try again.')
      return false
    } finally {
      busy=false
      action.disabled=false
      if(!row) show()
    }
  }

  action.onclick=async()=>{
    if(busy) return
    if(enabled) {
      if(await clearWalk(true)) game.reset()
      return
    }
    busy=true
    show('Connecting to Supabase…')
    try {
      const token=await auth(true)
      await put(game.readWalk(),token)
      enabled=true
      void story(row,game.generation(),revision)
      show()
    } catch {
      localStorage.removeItem(authKey)
      session=undefined
      show('Story memory could not connect. Story: scripted vignette.')
    } finally {
      busy=false
      action.disabled=false
    }
  }

  show(supabaseKey?'':'Story memory is unavailable. This walk uses a scripted vignette.')
  if(enabled&&supabaseKey) {
    const version=revision
    pending=(async()=>{
      const token=await auth()
      const [saved]=await request(walks+'?select='+columns,{cache:'no-store'},token)
      if(version!==revision||!saved) return
      revision++
      takeRow(saved)
      game.restore(saved)
      void story(saved,game.generation(),revision)
    })().catch(()=>show('Could not restore the saved walk. Story: scripted vignette.'))
  }
  async function landmark(id) {
    if(!enabled||busy) return null
    const version=revision
    try {
      await pending
      if(!enabled||version!==revision)return null
      const token=await auth()
      if(!row) await put(game.readWalk(),token)
      const cue=await request('/functions/v1/within-story',{
        method:'POST',body:JSON.stringify({session_id:row.session_id,landmark_id:id}),
        signal:AbortSignal.timeout(6500),
      },token)
      if(version===revision&&Number.isInteger(cue?.index))return cue
    } catch {
      return null
    }
    return null
  }
  return {save,clearWalk,landmark}
}