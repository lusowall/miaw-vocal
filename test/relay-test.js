// Teste quels relais Nostr permettent vraiment à deux pages de se trouver via Trystero.
// Ouvrir test/relay-test.html dans deux onglets : chaque relais a sa propre salle.
import {joinRoom} from 'trystero'

const RELAYS = [
  'wss://nostr.azzamo.net',
  'wss://soloco.nl',
  'wss://relay.angor.io',
  'wss://nostr.sathoarder.com',
  'wss://nostr.data.haus',
  'wss://nostr.hifish.org',
  'wss://fanfares.nostr1.com',
  'wss://nostrelay.circum.space',
  'wss://nostr-01.yakihonne.com',
  'wss://no.str.cr',
  'wss://nostr.overmind.lol',
  'wss://bucket.coracle.social',
  'wss://relay.primal.net',
  'wss://relay.snort.social',
  'wss://nos.lol',
  'wss://nostr.mom'
]

const tag = new URLSearchParams(location.search).get('t') || 'x'
window.relayResults = {}
RELAYS.forEach((url, i) => {
  const room = joinRoom(
    {appId: `miaw-relay-test-${i}`, identity: 'none', relayConfig: {urls: [url], warnOnRelayFailure: false}},
    `room-${tag}`
  )
  window.relayResults[url] = {found: false, at: null}
  const t0 = performance.now()
  room.onPeerJoin(() => {
    window.relayResults[url] = {found: true, at: Math.round(performance.now() - t0)}
  })
})
