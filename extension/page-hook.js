// Tourne dans la page miaw.tv (monde "MAIN") avant le site.
// Le site reçoit la liste des membres de la party par un flux SSE
// (/api/party/CODE/events). On écoute ce flux sans en ouvrir un second,
// et on transmet au script de l'extension : qui je suis + les membres
// (pseudo, userId, version de la photo). Rien d'autre n'est lu.
;(() => {
  const Native = window.EventSource
  if (!Native || Native.__miawVoice) return

  const PATH_RE = /^\/api\/party\/([^/]+)\/events$/
  let last = null

  const pickMember = m => ({
    id: String(m?.id ?? ''),
    name: String(m?.name ?? ''),
    userId: m?.userId ? String(m.userId) : null,
    avatarVersion: Number(m?.avatarVersion) || 0,
    guest: !!m?.guest,
    online: m?.online !== false,
    role: typeof m?.role === 'string' ? m.role : 'member'
  })

  const post = data => window.postMessage({__miawVoice: true, ...data}, location.origin)

  class HookedEventSource extends Native {
    constructor(url, init) {
      super(url, init)
      let code = null
      try {
        const m = new URL(url, location.href).pathname.match(PATH_RE)
        if (m) code = decodeURIComponent(m[1]).toUpperCase()
      } catch {}
      if (!code) return

      this.addEventListener('message', ev => {
        let d
        try {
          d = JSON.parse(ev.data)
        } catch {
          return
        }
        if (d?.type === 'snapshot' && d.snapshot) {
          const s = d.snapshot
          last = {
            code,
            partyCode: String(s.code || code).toUpperCase(),
            meId: s.me?.memberId ? String(s.me.memberId) : null,
            members: (s.members || []).map(pickMember)
          }
          post({type: 'party', ...last})
        } else if (d?.type === 'members' && last) {
          last = {...last, members: (d.members || []).map(pickMember)}
          post({type: 'party', ...last})
        } else if (d?.type === 'kicked' || d?.type === 'ended') {
          post({type: d.type, code: last?.code || code})
          last = null
        }
      })
    }
  }
  Object.defineProperty(HookedEventSource, '__miawVoice', {value: true})
  window.EventSource = HookedEventSource

  // Le script de l'extension peut arriver après le premier "snapshot" : il redemande.
  window.addEventListener('message', e => {
    if (e.source === window && e.data?.__miawVoiceRequest && last) post({type: 'party', ...last})
  })
})()
