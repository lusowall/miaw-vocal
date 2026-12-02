// Cœur du vocal : P2P WebRTC via Trystero (signalisation sur relais Nostr publics,
// donc aucun serveur à héberger). L'audio va directement d'un PC à l'autre.
import {joinRoom} from 'trystero'

export const APP_ID = 'miaw-voice-ext.v1'

// Relais TURN publics optionnels (utile derrière des box/NAT stricts).
// Laisser vide = P2P pur.
const TURN = []

// Relais Nostr qui servent juste à se trouver (quelques secondes), testés le 2026-12-02.
// Par défaut Trystero en choisissait 5 pour notre appId, dont 2 hors ligne
// (nostr.chaima.info, nostr-pub.wellorder.net) : erreurs "WebSocket connection failed".
// Les 3 premiers sont ceux qui marchaient déjà : les versions 1.2.0 et suivantes se trouvent encore.
// Tous les membres doivent partager au moins un relais : changer cette liste avec prudence.
const RELAYS = [
  'wss://nostr.azzamo.net',
  'wss://soloco.nl',
  'wss://relay.angor.io',
  'wss://nostr.sathoarder.com',
  'wss://nostr.data.haus',
  'wss://nostr.hifish.org'
]

const TALK_LEVEL = 0.08 // au-dessus : la personne parle
const TALK_HOLD = 350 // ms gardés "parle" après la dernière syllabe
const TALK_REFRESH = 2000 // tant qu'on parle, on le redit aux autres toutes les 2 s
const TALK_EXPIRE = 3500 // sans nouvelles, on considère que l'autre ne parle plus

// Ce qu'on partage aux autres : juste l'identifiant de membre de la party
// (chaque PC retrouve localement le pseudo et la photo dans la liste de la party)
// et le pseudo, en secours.
export function cleanIdentity(v) {
  const o = v && typeof v === 'object' ? v : {}
  const name = typeof o.name === 'string' ? o.name.trim().slice(0, 40) : ''
  const memberId = typeof o.memberId === 'string' && o.memberId.length <= 80 ? o.memberId : null
  return {name: name || 'Invité', memberId}
}

/**
 * @param {{code: string, identity: {name?: string, memberId?: string}, stream: MediaStream, onChange: (state: object) => void}} opts
 */
export function startVoice({code, identity, stream, onChange}) {
  const room = joinRoom(
    {
      appId: APP_ID,
      // Le code de la party sert aussi de mot de passe : les offres SDP sont chiffrées,
      // seuls ceux qui ont le code peuvent se connecter.
      password: `miaw:${code}`,
      identity: 'none',
      relayConfig: {urls: RELAYS, warnOnRelayFailure: false},
      ...(TURN.length ? {turnConfig: TURN} : {})
    },
    `wp-${code}`
  )

  const ctx = new AudioContext()
  // Une fiche par connexion (peerId) : c'est le seul identifiant toujours connu,
  // même quand l'audio arrive avant la fin de la poignée de main.
  const peers = new Map()
  const userToPeer = new Map() // userId Trystero -> peerId
  const pendingProfiles = new Map() // profils reçus avant de connaître la connexion
  const state = {code, status: 'connecting', error: null, selfMuted: false, selfLevel: 0, selfTalking: false}
  let me = cleanIdentity(identity)
  let closed = false
  let selfTalkAt = -Infinity
  let talkSentAt = -Infinity

  const profile = room.makeUserState('profile', {...me, muted: false})
  profile.set({...me, muted: false}).catch(() => {})
  // Chacun dit aux autres quand il parle : sa propre détection est la plus fiable.
  const talk = room.makeAction('talk')

  const selfAnalyser = makeAnalyser(ctx, safeSource(ctx, stream))

  const ensurePeer = peerId => {
    let p = peers.get(peerId)
    if (!p) {
      p = {
        name: 'Connexion…',
        memberId: null,
        muted: false,
        audio: null,
        source: null,
        gain: null,
        analyser: null,
        level: 0,
        volume: 1,
        hasAudio: false,
        remoteTalking: false,
        remoteTalkAt: -Infinity,
        localTalkAt: -Infinity,
        talking: false
      }
      peers.set(peerId, p)
    }
    return p
  }

  const detachAudio = p => {
    if (p.audio) {
      p.audio.srcObject = null
      p.audio.remove()
    }
    try {
      p.source?.disconnect()
      p.gain?.disconnect()
    } catch {}
    p.audio = p.source = p.gain = p.analyser = null
  }

  const dropPeer = peerId => {
    const p = peers.get(peerId)
    if (!p) return
    detachAudio(p)
    peers.delete(peerId)
    for (const [uid, pid] of userToPeer) if (pid === peerId) userToPeer.delete(uid)
  }

  const applyProfile = (peerId, value) => {
    const p = ensurePeer(peerId)
    Object.assign(p, cleanIdentity(value))
    p.muted = !!value?.muted
  }

  room.ready
    .then(() => {
      state.status = 'ready'
      emit()
    })
    .catch(err => {
      state.status = 'error'
      state.error = String(err?.message || err)
      emit()
    })

  room.addStream(stream).catch(() => {})
  room.onUserJoin(({userId}) => {
    room.addStream(stream, {target: userId}).catch(() => {})
  })

  room.onPeerJoin(({peerId, userId}) => {
    ensurePeer(peerId)
    if (userId) {
      userToPeer.set(userId, peerId)
      const pending = pendingProfiles.get(userId)
      if (pending) {
        pendingProfiles.delete(userId)
        applyProfile(peerId, pending)
      }
    }
    emit()
  })
  room.onPeerLeave(({peerId}) => {
    dropPeer(peerId)
    emit()
  })

  // Lecture : flux distant → gain (0 à 200 %) → haut-parleurs.
  // Chrome ne fait circuler un flux WebRTC distant dans Web Audio que s'il est
  // aussi attaché à un élément média : on l'attache, en muet.
  // Si le contexte audio ne démarre pas, on retombe sur l'élément (volume max 100 %).
  const applyVolume = p => {
    if (!p.audio) return
    if (p.gain && ctx.state === 'running') {
      p.audio.muted = true
      p.gain.gain.value = p.volume
    } else {
      if (p.gain) p.gain.gain.value = 0
      p.audio.muted = false
      p.audio.volume = Math.min(1, p.volume)
    }
  }
  ctx.onstatechange = () => peers.forEach(applyVolume)

  room.onPeerStream((remote, {peerId}) => {
    const p = ensurePeer(peerId)
    detachAudio(p)
    const audio = new Audio()
    audio.autoplay = true
    audio.srcObject = remote
    document.body.appendChild(audio)
    try {
      p.source = ctx.createMediaStreamSource(remote)
      p.gain = ctx.createGain()
      p.source.connect(p.gain).connect(ctx.destination)
    } catch {
      p.source = null
      p.gain = null
    }
    p.audio = audio
    p.analyser = makeAnalyser(ctx, p.source)
    p.hasAudio = true
    applyVolume(p)
    audio.play().catch(() => {})
    emit()
  })

  profile.onChange(
    (value, {userId, self, removed}) => {
      if (self || removed || !value) return
      const peerId = userToPeer.get(userId)
      if (peerId) applyProfile(peerId, value)
      else pendingProfiles.set(userId, value)
      emit()
    },
    {replay: true}
  )

  talk.onMessage((data, {peerId, userId}) => {
    const id = peerId || userToPeer.get(userId)
    if (!id) return
    const p = ensurePeer(id)
    p.remoteTalking = data === 1
    p.remoteTalkAt = performance.now()
  })

  room.onError(err => {
    if (err.code === 'peer-connect-failed') {
      state.error = 'Connexion directe impossible avec un participant (réseau trop strict).'
    } else if (err.code === 'relay-failed') {
      state.error = 'Relais de connexion injoignables.'
    }
    emit()
  })

  // Niveau sonore reçu, mesuré par WebRTC lui-même (indépendant de Web Audio).
  const rtpLevel = peerId => {
    try {
      const pc = room.getPeers()[peerId]?.connection
      if (!pc) return 0
      let level = 0
      for (const r of pc.getReceivers()) {
        if (r.track?.kind !== 'audio') continue
        for (const s of r.getSynchronizationSources?.() || []) level = Math.max(level, s.audioLevel || 0)
      }
      return Math.min(1, level * 6)
    } catch {
      return 0
    }
  }

  // Toutes les 150 ms : niveaux sonores et "qui parle".
  const timer = setInterval(() => {
    if (closed) return
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    const now = performance.now()

    state.selfLevel = state.selfMuted ? 0 : readLevel(selfAnalyser)
    if (!state.selfMuted && state.selfLevel > TALK_LEVEL) selfTalkAt = now
    const talkingNow = now - selfTalkAt < TALK_HOLD
    if (talkingNow !== state.selfTalking || (talkingNow && now - talkSentAt > TALK_REFRESH)) {
      state.selfTalking = talkingNow
      talkSentAt = now
      talk.send(talkingNow ? 1 : 0).catch(() => {})
    }

    for (const [peerId, p] of peers) {
      p.level = Math.max(p.analyser ? readLevel(p.analyser) : 0, rtpLevel(peerId))
      if (p.level > TALK_LEVEL) p.localTalkAt = now
      const saysTalking = p.remoteTalking && now - p.remoteTalkAt < TALK_EXPIRE
      p.talking = !p.muted && (saysTalking || now - p.localTalkAt < TALK_HOLD)
    }
    emit()
  }, 150)

  const publishProfile = () => profile.set({...me, muted: state.selfMuted}).catch(() => {})

  function snapshot() {
    return {
      ...state,
      selfLevel: round(state.selfLevel),
      self: {...me},
      peers: [...peers.entries()].map(([id, p]) => ({
        id,
        name: p.name,
        memberId: p.memberId,
        muted: p.muted,
        level: round(p.level),
        talking: p.talking,
        remoteTalking: p.remoteTalking,
        volume: p.volume,
        hasAudio: p.hasAudio
      }))
    }
  }

  function emit() {
    if (!closed) onChange(snapshot())
  }

  return {
    snapshot,
    setMuted(muted) {
      state.selfMuted = !!muted
      for (const t of stream.getAudioTracks()) t.enabled = !muted
      if (muted) selfTalkAt = -Infinity
      publishProfile()
      emit()
    },
    setIdentity(identity) {
      const next = cleanIdentity(identity)
      if (next.name === me.name && next.memberId === me.memberId) return
      me = next
      publishProfile()
      emit()
    },
    // volume : 0 = coupé chez moi, 1 = normal, jusqu'à 2 = 200 %.
    setVolume(peerId, volume) {
      const p = peers.get(peerId)
      if (!p) return
      p.volume = Math.max(0, Math.min(2, Number(volume) || 0))
      applyVolume(p)
      emit()
    },
    async leave() {
      closed = true
      clearInterval(timer)
      for (const id of [...peers.keys()]) dropPeer(id)
      await room.leave().catch(() => {})
      ctx.close().catch(() => {})
    }
  }
}

function safeSource(ctx, stream) {
  try {
    return ctx.createMediaStreamSource(stream)
  } catch {
    return null
  }
}

function makeAnalyser(ctx, src) {
  if (!src) return null
  try {
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 512
    src.connect(analyser)
    return {analyser, buf: new Float32Array(analyser.fftSize)}
  } catch {
    return null
  }
}

function readLevel(a) {
  if (!a) return 0
  a.analyser.getFloatTimeDomainData(a.buf)
  let sum = 0
  for (const v of a.buf) sum += v * v
  const rms = Math.sqrt(sum / a.buf.length)
  return Math.min(1, rms * 6)
}

const round = n => Math.round(n * 100) / 100
