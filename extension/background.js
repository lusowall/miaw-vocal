// Service worker : relie l'onglet miaw.tv (widget) au document offscreen (audio).
importScripts('update-lib.js')

const OFFSCREEN_URL = 'offscreen.html'
const UPDATE_ALARM = 'miaw-update'
const UPDATE_EVERY_MIN = 360

let lastState = null
let creating = null

async function getSession() {
  return chrome.storage.session.get({activeTabId: null, activeCode: null, pending: null})
}

async function fallbackName() {
  const {name} = await chrome.storage.sync.get({name: ''})
  if (name) return name
  const generated = `Invité-${Math.floor(1000 + Math.random() * 9000)}`
  await chrome.storage.sync.set({name: generated})
  return generated
}

async function hasOffscreen() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)]
  })
  return contexts.length > 0
}

async function ensureOffscreen() {
  if (await hasOffscreen()) return
  if (!creating) {
    creating = chrome.offscreen
      .createDocument({
        url: OFFSCREEN_URL,
        reasons: ['USER_MEDIA', 'WEB_RTC', 'AUDIO_PLAYBACK'],
        justification: 'Vocal peer-to-peer pendant les watch parties miaw.tv'
      })
      .finally(() => (creating = null))
  }
  await creating
}

function toOffscreen(msg) {
  return chrome.runtime.sendMessage({target: 'offscreen', ...msg})
}

function toTab(tabId, msg) {
  if (tabId == null) return
  chrome.tabs.sendMessage(tabId, msg).catch(() => {})
}

async function join(tabId, code, identity) {
  const {activeTabId} = await getSession()
  if (activeTabId != null && activeTabId !== tabId) {
    toTab(activeTabId, {type: 'state', state: {status: 'elsewhere'}})
  }
  await chrome.storage.session.set({activeTabId: tabId, activeCode: code})
  const id = {...(identity || {})}
  if (!id.name) id.name = await fallbackName()
  await ensureOffscreen()
  const res = await toOffscreen({type: 'join', code, identity: id})
  if (res?.ok) return {ok: true}

  if (res?.error === 'NotAllowedError' || res?.error === 'SecurityError') {
    // Le micro n'a jamais été autorisé pour l'extension : on ouvre une page pour le demander.
    await chrome.storage.session.set({pending: {tabId, code, identity: id}})
    chrome.tabs.create({url: chrome.runtime.getURL('permission.html'), active: true})
    return {ok: false, reason: 'permission'}
  }
  return {ok: false, reason: res?.error || 'unknown'}
}

async function leave() {
  await chrome.storage.session.set({activeTabId: null, activeCode: null})
  lastState = null
  if (await hasOffscreen()) {
    await toOffscreen({type: 'leave'}).catch(() => {})
    await chrome.offscreen.closeDocument().catch(() => {})
  }
  // Une mise à jour installée pendant un vocal : on redémarre maintenant qu'il est fini.
  const {pendingReload} = await chrome.storage.session.get({pendingReload: false})
  if (pendingReload) {
    await chrome.storage.session.set({pendingReload: false})
    chrome.runtime.reload()
  }
}

// ---------- mises à jour automatiques (désactivées par défaut) ----------
function scheduleUpdates() {
  chrome.alarms.create(UPDATE_ALARM, {delayInMinutes: 1, periodInMinutes: UPDATE_EVERY_MIN})
}

async function openUpdatePage(query, active) {
  const base = chrome.runtime.getURL('update.html')
  const open = (await chrome.tabs.query({})).filter(t => t.url?.startsWith(base))
  if (open.length) {
    await chrome.tabs.update(open[0].id, {url: `${base}?${query}`, active: active || open[0].active})
    return
  }
  await chrome.tabs.create({url: `${base}?${query}`, active})
}

async function checkForUpdate(manual = false) {
  const {autoUpdate} = await chrome.storage.sync.get({autoUpdate: false})
  if (!autoUpdate && !manual) return {state: 'off'}
  const {activeTabId} = await getSession()
  if (activeTabId != null && !manual) return {state: 'busy'} // jamais pendant un vocal
  let status
  try {
    const info = await MiawUpdate.check()
    status = {state: info.available ? 'available' : 'uptodate', remote: info.remote, at: Date.now()}
  } catch (err) {
    status = {state: 'error', error: err.message, at: Date.now()}
  }
  await chrome.storage.local.set({updateStatus: status})
  chrome.action.setBadgeText({text: status.state === 'available' ? '1' : ''})
  chrome.action.setBadgeBackgroundColor({color: '#c9e39a'})
  // La page d'installation écrit les fichiers (seule une page peut utiliser le dossier choisi).
  if (status.state === 'available' && (autoUpdate || manual)) await openUpdatePage('auto=1', manual)
  return status
}

// Après une mise à jour, les onglets miaw déjà ouverts ont l'ancien script : on remet le nouveau.
async function reinjectContent() {
  const tabs = await chrome.tabs.query({url: 'https://miaw.tv/*'})
  for (const t of tabs) {
    chrome.scripting.executeScript({target: {tabId: t.id}, files: ['page-hook.js'], world: 'MAIN'}).catch(() => {})
    chrome.scripting.executeScript({target: {tabId: t.id}, files: ['content.js']}).catch(() => {})
  }
}

chrome.runtime.onInstalled.addListener(({reason}) => {
  scheduleUpdates()
  if (reason === 'update') {
    chrome.action.setBadgeText({text: ''})
    chrome.storage.local.set({updateStatus: {state: 'uptodate', remote: chrome.runtime.getManifest().version, at: Date.now()}})
    reinjectContent()
  }
})
chrome.runtime.onStartup.addListener(scheduleUpdates)
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === UPDATE_ALARM) checkForUpdate(false)
})

async function isActiveTab(tabId) {
  const {activeTabId} = await getSession()
  return tabId != null && tabId === activeTabId
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.target === 'offscreen') return

  // État envoyé par le document offscreen → on relaie à l'onglet actif.
  if (msg?.target === 'background' && msg.type === 'state') {
    lastState = msg.state
    getSession().then(({activeTabId}) => toTab(activeTabId, {type: 'state', state: msg.state}))
    return
  }

  const tabId = sender.tab?.id
  ;(async () => {
    switch (msg?.type) {
      case 'join':
        return join(tabId, msg.code, msg.identity)
      case 'leave': {
        if (msg.force || (await isActiveTab(tabId))) await leave()
        return {ok: true}
      }
      case 'mute':
        // Depuis le widget de l'onglet actif, ou depuis la popup de l'extension.
        if ((tabId == null || (await isActiveTab(tabId))) && (await hasOffscreen())) {
          await toOffscreen({type: 'mute', muted: msg.muted})
        }
        return {ok: true}
      case 'volume':
        if ((await isActiveTab(tabId)) && (await hasOffscreen())) {
          await toOffscreen({type: 'volume', id: msg.id, volume: msg.volume})
        }
        return {ok: true}
      case 'identity':
        if ((await isActiveTab(tabId)) && (await hasOffscreen())) {
          await toOffscreen({type: 'identity', identity: msg.identity})
        }
        return {ok: true}
      case 'getState': {
        const {activeTabId, activeCode} = await getSession()
        if (!(await hasOffscreen())) return {state: null, activeCode: null}
        const state = lastState || (await toOffscreen({type: 'getState'}))
        const mine = tabId == null || tabId === activeTabId
        return {state: mine ? state : null, activeCode, activeTabId}
      }
      case 'update-setup':
        await openUpdatePage('setup=1', true)
        return {ok: true}
      case 'update-disable':
        await chrome.storage.sync.set({autoUpdate: false})
        await MiawUpdate.forgetFolder().catch(() => {})
        return {ok: true}
      case 'update-check':
        return checkForUpdate(true)
      case 'update-status':
        await chrome.storage.local.set({updateStatus: msg.status})
        chrome.action.setBadgeText({text: msg.status?.state === 'available' ? '1' : ''})
        return {ok: true}
      case 'update-installed': {
        const {activeTabId} = await getSession()
        if (activeTabId != null) {
          await chrome.storage.session.set({pendingReload: true}) // on attend la fin du vocal
        } else {
          setTimeout(() => chrome.runtime.reload(), 500)
        }
        return {ok: true}
      }
      case 'mic-granted': {
        const {pending} = await getSession()
        await chrome.storage.session.set({pending: null})
        if (sender.tab?.id) chrome.tabs.remove(sender.tab.id).catch(() => {})
        if (pending) {
          chrome.tabs.update(pending.tabId, {active: true}).catch(() => {})
          return join(pending.tabId, pending.code, pending.identity)
        }
        return {ok: true}
      }
    }
  })().then(sendResponse, err => sendResponse({ok: false, reason: String(err)}))
  return true
})

// Onglet fermé ou parti de la party → on quitte le vocal.
chrome.tabs.onRemoved.addListener(async tabId => {
  if (await isActiveTab(tabId)) await leave()
})

chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (!info.url || !(await isActiveTab(tabId))) return
  if (!/^https:\/\/miaw\.tv\/watch-party\/[A-Za-z0-9]{6}\/?(\?|#|$)/.test(info.url)) await leave()
})

chrome.commands.onCommand.addListener(async command => {
  if (command !== 'toggle-mute' || !(await hasOffscreen())) return
  const muted = !(lastState?.selfMuted ?? false)
  await toOffscreen({type: 'mute', muted})
})
