// Fausse API chrome pour tester content.js sur la fausse party, avec le vrai cœur vocal
// (vraie connexion P2P) et un son synthétique qui "parle" 1 s sur 2 à la place du micro.
import {startVoice} from '../src/voice-core.js'

const q = new URLSearchParams(location.search)
const hz = Number(q.get('hz') || 440)

let voice = null
let state = null
const listeners = []
const storage = {autoJoin: true, name: ''}
const storageListeners = []

function fakeMic() {
  const ctx = new AudioContext()
  const osc = ctx.createOscillator()
  osc.frequency.value = hz
  const gain = ctx.createGain()
  gain.gain.value = 0
  const dest = ctx.createMediaStreamDestination()
  osc.connect(gain).connect(dest)
  osc.start()
  let on = false
  setInterval(() => {
    on = !on
    gain.gain.value = on ? 0.3 : 0
  }, 1000)
  return dest.stream
}

const emit = s => {
  state = s
  for (const l of listeners) l({type: 'state', state: s})
}

const handlers = {
  async join({code, identity}) {
    if (voice) await voice.leave()
    voice = startVoice({code, identity, stream: fakeMic(), onChange: emit})
    return {ok: true}
  },
  async leave() {
    await voice?.leave()
    voice = null
    state = null
    return {ok: true}
  },
  async mute({muted}) {
    voice?.setMuted(muted)
    return {ok: true}
  },
  async volume({id, volume}) {
    voice?.setVolume(id, volume)
    return {ok: true}
  },
  async identity({identity}) {
    voice?.setIdentity(identity)
    return {ok: true}
  },
  async getState() {
    return {state: null, activeCode: null}
  }
}

window.__sent = []
window.__voiceState = () => state
const localStore = {updateStatus: null}
window.chrome = {
  runtime: {
    id: 'test-extension',
    getManifest: () => ({name: 'Miaw Vocal', version: '1.2.0'}),
    sendMessage: async msg => {
      window.__sent.push(msg)
      return handlers[msg.type]?.(msg)
    },
    onMessage: {addListener: f => listeners.push(f)}
  },
  storage: {
    local: {
      get: async defaults => ({...defaults, ...localStore}),
      set: async patch => Object.assign(localStore, patch)
    },
    sync: {
      get: async defaults => ({...defaults, ...storage}),
      set: async patch => {
        Object.assign(storage, patch)
        const changes = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, {newValue: v}]))
        for (const f of storageListeners) f(changes, 'sync')
      }
    },
    onChanged: {addListener: f => storageListeners.push(f)}
  }
}
