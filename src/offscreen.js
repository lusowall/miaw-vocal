// Document offscreen : tourne avec l'origine de l'extension, donc hors de la CSP
// de miaw.tv. C'est ici que vivent le micro, WebRTC et la lecture audio.
import {startVoice} from './voice-core.js'

let voice = null
let stream = null
let currentCode = null
let lastState = null

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'offscreen') return
  switch (msg.type) {
    case 'join':
      join(msg.code, msg.identity).then(
        () => sendResponse({ok: true}),
        err => sendResponse({ok: false, error: err?.name || String(err)})
      )
      return true
    case 'leave':
      leave().then(() => sendResponse({ok: true}))
      return true
    case 'mute':
      voice?.setMuted(msg.muted)
      break
    case 'identity':
      voice?.setIdentity(msg.identity)
      break
    case 'volume':
      voice?.setVolume(msg.id, msg.volume)
      break
    case 'getState':
      sendResponse(lastState)
      break
  }
})

async function join(code, identity) {
  if (voice && currentCode === code) {
    voice.setIdentity(identity)
    publish(voice.snapshot())
    return
  }
  await leave()
  stream = await navigator.mediaDevices.getUserMedia({
    audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}
  })
  currentCode = code
  voice = startVoice({code, identity, stream, onChange: publish})
}

async function leave() {
  const v = voice
  voice = null
  currentCode = null
  lastState = null
  if (v) await v.leave()
  if (stream) for (const t of stream.getTracks()) t.stop()
  stream = null
}

function publish(state) {
  lastState = state
  chrome.runtime.sendMessage({target: 'background', type: 'state', state}).catch(() => {})
}
