const autoEl = document.getElementById('auto')
const updSwitch = document.getElementById('autoupd')
const updEl = document.getElementById('upd')
const statusEl = document.getElementById('status')
const leaveEl = document.getElementById('leave')
const version = chrome.runtime.getManifest().version

let autoJoin = true
let autoUpdate = false

async function loadSettings() {
  const s = await chrome.storage.sync.get({autoJoin: true, autoUpdate: false})
  const {updateStatus} = await chrome.storage.local.get({updateStatus: null})
  autoJoin = s.autoJoin !== false
  autoUpdate = !!s.autoUpdate
  autoEl.setAttribute('aria-checked', String(autoJoin))
  updSwitch.setAttribute('aria-checked', String(autoUpdate))
  let text = autoUpdate ? `Activées · version ${version}` : `Désactivées · version ${version}`
  if (updateStatus?.state === 'available') text = `Version ${updateStatus.remote} disponible`
  else if (autoUpdate && updateStatus?.state === 'error') text = `Dépôt vide ou introuvable · version ${version}`
  updEl.textContent = text
}
loadSettings()
chrome.storage.onChanged.addListener(loadSettings)

autoEl.addEventListener('click', () => {
  autoJoin = !autoJoin
  autoEl.setAttribute('aria-checked', String(autoJoin))
  chrome.storage.sync.set({autoJoin})
})
updSwitch.addEventListener('click', async () => {
  if (autoUpdate) await chrome.runtime.sendMessage({type: 'update-disable'})
  else await chrome.runtime.sendMessage({type: 'update-setup'})
  loadSettings()
})
document.getElementById('check').addEventListener('click', async () => {
  updEl.textContent = 'Vérification…'
  await chrome.runtime.sendMessage({type: 'update-check'})
  loadSettings()
})

leaveEl.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({type: 'leave', force: true})
  refresh()
})
// Toujours la dernière version publiée (release GitHub fabriquée à chaque version sur main).
document.getElementById('zip').addEventListener('click', () =>
  chrome.tabs.create({url: 'https://github.com/lusowall/miaw-vocal/releases/latest/download/miaw-vocal.zip'})
)
document.getElementById('mic').addEventListener('click', () =>
  chrome.tabs.create({url: chrome.runtime.getURL('permission.html')})
)

async function refresh() {
  const res = await chrome.runtime.sendMessage({type: 'getState'}).catch(() => null)
  const s = res?.state
  if (!res?.activeCode || !s) {
    statusEl.textContent = 'Pas en vocal. Ouvre une watch party sur miaw.tv pour démarrer.'
    leaveEl.hidden = true
    return
  }
  const n = (s.peers?.length || 0) + 1
  statusEl.textContent = `En vocal · party ${res.activeCode} · ${n} personne${n > 1 ? 's' : ''}${s.selfMuted ? ' · micro coupé' : ''}`
  leaveEl.hidden = false
}
refresh()
setInterval(refresh, 1000)
