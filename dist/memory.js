export function openMemory() {
  const button=document.querySelector('#memory')
  const panel=document.querySelector('#memory-panel')
  const status=document.querySelector('#save-status')
  document.querySelector('#memory-action').disabled=true
  status.textContent='Story memory is unavailable. This walk uses a scripted vignette.'
  button.onclick=()=>{panel.hidden=!panel.hidden}
  document.querySelector('#memory-close').onclick=()=>{panel.hidden=true;button.focus()}
}
