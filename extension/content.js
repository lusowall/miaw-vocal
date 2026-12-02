// Script injecté sur miaw.tv : pastille vocale en haut de la page pendant une watch party.
// L'audio ne tourne PAS ici (la CSP du site bloquerait les connexions) : il tourne dans le
// document offscreen de l'extension.
// Pseudos et photos : on les lit dans la liste des membres de la party que la page a déjà
// (voir page-hook.js), avec le même lien d'image que le site. Rien n'est téléchargé en plus.
;(() => {
  if (window.__miawVoice) return
  window.__miawVoice = true
  // Après une mise à jour, l'ancienne pastille (script orphelin) peut rester : on la retire.
  document.getElementById('miaw-voice-host')?.remove()

  const SITE = 'https://miaw.tv'
  const PARTY_RE = /^\/watch-party\/([A-Za-z0-9]{6})\/?$/
  const NOT_FOUND_TEXT = 'Aucune party avec ce code'
  const TALK_LEVEL = 0.08 // secours si l'offscreen ne dit pas qui parle
  const MAX_SURE = 6 // au-delà, maillage P2P : qualité plus garantie
  const FADE_AFTER = 2500 // plein écran : la pastille s'efface si la souris ne bouge plus
  const FALLBACK_SHOW = 15000 // si la liste des membres n'arrive jamais
  // Mêmes règles que le site pour les photos de profil.
  const DEFAULT_AVATARS = ['cat', 'dog', 'rabbit', 'bun', 'cloud', 'hedgehog', 'pig']
  const GUEST_COLORS = ['#f97316', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#eab308', '#ef4444']
  const ROLE_LABEL = {host: 'Hôte', cohost: 'Co-hôte'}

  const svg = d =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
  const ICONS = {
    mic: svg('<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>'),
    micOff: svg('<path d="m2 2 20 20"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><path d="M12 19v3"/>'),
    gear: svg('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
    back: svg('<path d="m15 18-6-6 6-6"/>'),
    chevron: svg('<path d="m6 9 6 6 6-6"/>'),
    phone: svg('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>'),
    phoneOff: svg('<path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><path d="M22 2 2 22"/>'),
    volume: svg('<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/>'),
    volumeOff: svg('<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>')
  }

  // ---------- état ----------
  let code = null // code de la party affichée
  let party = null // {code, partyCode, meId, members: Map} : données locales de la page
  let partyLive = false // on est dans la party (la pastille est affichée)
  let voice = null // dernier état du vocal (offscreen)
  let phase = 'idle' // idle | joining | permission | live | elsewhere | error
  let errorText = ''
  let wantVoice = false
  let autoTriedFor = null
  let sentIdentity = ''
  let checkToken = 0
  let settings = {autoJoin: true, name: '', autoUpdate: false}
  let updateStatus = null
  let dead = false
  let lastModel = {live: false, inVoice: [], outside: []}
  let lastPointer = performance.now()
  let closeTimer = null
  const prefs = new Map() // réglages locaux des autres : memberId -> {volume, muted}
  const sentVolume = new Map()
  const ui = {open: false, pinned: false, view: 'main', selected: null}

  const safe = fn => {
    try {
      return fn()
    } catch {
      return undefined
    }
  }

  safe(() => {
    chrome.storage.sync.get({autoJoin: true, name: '', autoUpdate: false}).then(s => {
      settings = {autoJoin: s.autoJoin !== false, name: s.name || '', autoUpdate: !!s.autoUpdate}
      render()
    })
    chrome.storage.local?.get({updateStatus: null}).then(s => {
      updateStatus = s.updateStatus
      render()
    })
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch.updateStatus) updateStatus = ch.updateStatus.newValue || null
      if (area === 'sync') {
        if (ch.autoJoin) settings.autoJoin = ch.autoJoin.newValue !== false
        if (ch.name) settings.name = ch.name.newValue || ''
        if (ch.autoUpdate) settings.autoUpdate = !!ch.autoUpdate.newValue
      }
      render()
    })
  })

  // ---------- interface (shadow DOM : le CSS du site ne la touche pas) ----------
  const host = document.createElement('div')
  host.id = 'miaw-voice-host'
  host.style.cssText = 'all: initial; position: fixed; z-index: 315; top: 72px; left: 50%; transform: translateX(-50%);'
  const root = host.attachShadow({mode: 'open'})
  root.innerHTML = `
<style>
  :host { all: initial; }
  *, *::before, *::after { box-sizing: border-box; }
  .wrap {
    --bg: #05080a; --surface: #0c1012; --elevated: #171c1e; --line: #22282b; --line-strong: #343b3e;
    --fg: #fafbfb; --fg-soft: #cfd2d3; --muted: #9a9ea0; --faint: #6c7174;
    --accent: #c9e39a; --danger: #f05d5e; --success: #8fdc6a;
    position: relative; display: flex; flex-direction: column; align-items: center;
    font-family: var(--mv-font, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif);
    font-size: 14px; line-height: 1.4; color: var(--fg); -webkit-font-smoothing: antialiased;
    transition: opacity .35s ease, transform .35s ease;
  }
  .wrap.faded { opacity: 0; transform: translateY(-8px); pointer-events: none; }
  button { font: inherit; color: inherit; }
  svg { display: block; }

  /* Pastille */
  .pill {
    all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px;
    height: 40px; padding: 0 10px 0 6px; border-radius: 9999px; cursor: pointer;
    border: 1px solid var(--line); background: rgba(23, 28, 30, .95);
    backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 10px 25px -5px rgba(0, 0, 0, .55);
    color: var(--fg-soft); font-size: 13px; font-weight: 500; white-space: nowrap;
    transition: border-color .15s ease;
  }
  .pill:hover, .wrap.open .pill { border-color: var(--line-strong); }
  .pill:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .pico {
    width: 28px; height: 28px; border-radius: 9999px; display: grid; place-items: center; flex: none;
    background: rgba(250, 251, 251, .06); color: var(--muted);
  }
  .pico svg { width: 15px; height: 15px; }
  .pico.on { background: rgba(201, 227, 154, .14); color: var(--accent); }
  .pico.off { background: rgba(240, 93, 94, .14); color: var(--danger); }
  .spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(250,251,251,.2); border-top-color: var(--fg-soft); animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .stack { display: flex; align-items: center; }
  .stack:empty { display: none; }
  .stack .av { width: 26px; height: 26px; margin-left: -7px; font-size: 11px; box-shadow: 0 0 0 2px var(--elevated); }
  .stack .av:first-child { margin-left: 0; }
  .stack .av.talk { box-shadow: 0 0 0 2px var(--success), 0 0 10px 1px rgba(143, 220, 106, .55); z-index: 1; }
  .more { margin-left: -7px; height: 26px; min-width: 26px; padding: 0 6px; border-radius: 9999px; display: grid; place-items: center;
    background: var(--line-strong); color: var(--fg); font-size: 11px; font-weight: 600; box-shadow: 0 0 0 2px var(--elevated); }
  .ptext { font-variant-numeric: tabular-nums; }
  .ptext .go { color: var(--success); margin-left: 6px; }
  .chev { width: 16px; height: 16px; color: var(--muted); transition: transform .2s ease; }
  .chev svg { width: 16px; height: 16px; }
  .wrap.open .chev { transform: rotate(180deg); }

  /* Panneau */
  .zone { position: absolute; top: 100%; left: 50%; transform: translateX(-50%); padding-top: 8px; display: none; }
  .wrap.open .zone { display: block; }
  .panel {
    width: 320px; max-width: calc(100vw - 24px); max-height: min(72vh, 560px); overflow: auto; overscroll-behavior: contain;
    padding: 14px; border-radius: 20px; border: 1px solid var(--line); background: var(--elevated);
    box-shadow: 0 24px 60px -12px rgba(0, 0, 0, .7); animation: rise .16s ease-out;
  }
  @keyframes rise { from { opacity: 0; transform: translateY(-4px); } }
  .view-settings { display: none; }
  .panel.settings .view-main { display: none; }
  .panel.settings .view-settings { display: block; }
  .ph { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
  .ph-text { flex: 1; min-width: 0; }
  .ph-title { font-size: 15px; font-weight: 600; }
  .ph-sub { font-size: 12.5px; color: var(--muted); }
  .ibtn { all: unset; width: 32px; height: 32px; border-radius: 9999px; display: grid; place-items: center; flex: none; cursor: pointer; color: var(--fg-soft); }
  .ibtn:hover { background: rgba(250, 251, 251, .08); color: var(--fg); }
  .ibtn:focus-visible { outline: 2px solid var(--accent); }
  .ibtn svg { width: 18px; height: 18px; }
  .status { margin: 0 0 10px; font-size: 12.5px; color: var(--muted); }
  .status.err { color: var(--danger); }
  .status:empty { display: none; }

  .people { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .head { all: unset; box-sizing: border-box; width: 100%; display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 14px; cursor: pointer; }
  .head:hover, .person.sel .head { background: rgba(250, 251, 251, .05); }
  .head:focus-visible { outline: 2px solid var(--accent); }
  .avw { position: relative; flex: none; }
  .av {
    width: 36px; height: 36px; border-radius: 9999px; overflow: hidden; display: grid; place-items: center; flex: none;
    background: var(--surface); color: #fff; font-weight: 600; font-size: 15px; text-transform: uppercase;
    box-shadow: 0 0 0 1px rgba(250, 251, 251, .1); transition: box-shadow .12s ease;
  }
  .av img { width: 100%; height: 100%; object-fit: cover; }
  .person .av.talk { box-shadow: 0 0 0 2px var(--elevated), 0 0 0 4px var(--success), 0 0 14px 3px rgba(143, 220, 106, .45); }
  .badge { position: absolute; right: -3px; bottom: -3px; width: 17px; height: 17px; border-radius: 9999px; display: none; place-items: center;
    background: var(--danger); color: #fff; box-shadow: 0 0 0 2px var(--elevated); }
  .badge.show { display: grid; }
  .badge.local { background: #5b6266; }
  .badge svg { width: 10px; height: 10px; }
  .who { flex: 1; min-width: 0; text-align: left; }
  .nm, .meta { display: block; }
  .nm { font-size: 14px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .you { margin-left: 5px; font-size: 12px; font-weight: 400; color: var(--faint); }
  .you:empty { display: none; }
  .meta { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta:empty { display: none; }
  .ctrl { display: none; flex-direction: column; gap: 10px; margin: 4px 8px 10px 54px; }
  .person.sel .ctrl { display: flex; }
  .cbtn { all: unset; box-sizing: border-box; align-self: flex-start; height: 32px; padding: 0 12px; border-radius: 9999px; cursor: pointer;
    display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 500; background: rgba(250, 251, 251, .1); color: var(--fg); }
  .cbtn:hover { background: rgba(250, 251, 251, .16); }
  .cbtn:focus-visible { outline: 2px solid var(--accent); }
  .cbtn.danger { background: rgba(240, 93, 94, .12); color: var(--danger); box-shadow: inset 0 0 0 1px rgba(240, 93, 94, .3); }
  .cbtn svg { width: 15px; height: 15px; }
  .vol { display: flex; align-items: center; gap: 8px; color: var(--muted); }
  .vol .vi svg { width: 16px; height: 16px; }
  .vol input { flex: 1; min-width: 0; margin: 0; accent-color: var(--accent); cursor: pointer; }
  .vol .pct { width: 44px; text-align: right; font-size: 12px; color: var(--fg-soft); font-variant-numeric: tabular-nums; }

  .others { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--line); }
  .others[hidden] { display: none; }
  .sec { margin: 0 0 8px; font-size: 12px; color: var(--muted); }
  .chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { display: flex; align-items: center; gap: 6px; max-width: 100%; padding: 3px 10px 3px 3px; border-radius: 9999px;
    background: rgba(250, 251, 251, .06); font-size: 12.5px; color: var(--fg-soft); }
  .chip .av { width: 22px; height: 22px; font-size: 10px; box-shadow: none; }
  .chip .n { max-width: 120px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .actions { display: flex; gap: 8px; margin-top: 12px; }
  .round { all: unset; box-sizing: border-box; width: 40px; height: 40px; flex: none; border-radius: 9999px; display: grid; place-items: center; cursor: pointer;
    background: rgba(250, 251, 251, .1); color: var(--fg); }
  .round:hover { background: rgba(250, 251, 251, .16); }
  .round.off { background: rgba(240, 93, 94, .14); color: var(--danger); box-shadow: inset 0 0 0 1px rgba(240, 93, 94, .3); }
  .round[hidden] { display: none; }
  .round:focus-visible, .cta:focus-visible { outline: 2px solid var(--fg); outline-offset: 2px; }
  .round svg, .cta svg { width: 18px; height: 18px; }
  .cta { all: unset; box-sizing: border-box; flex: 1; height: 40px; border-radius: 9999px; cursor: pointer;
    display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 14px; font-weight: 600; transition: background-color .15s ease; }
  .cta.join { background: var(--success); color: #0b1a05; }
  .cta.join:hover { background: #a3e683; }
  .cta.leave { background: var(--danger); color: #fff; }
  .cta.leave:hover { background: #f37677; }

  .setting { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 14px; background: rgba(250, 251, 251, .04); }
  .setting > div { flex: 1; min-width: 0; }
  .setting + .setting { margin-top: 8px; }
  .s-sub.upd { color: var(--fg-soft); }
  .s-sub.upd:empty { display: none; }
  .s-sub.upd.new { color: var(--success); }
  .s-sub.upd.err { color: var(--danger); }
  .s-title { font-size: 14px; font-weight: 500; }
  .s-sub { margin-top: 2px; font-size: 12.5px; color: var(--muted); }
  .switch { all: unset; box-sizing: border-box; flex: none; display: flex; width: 40px; height: 24px; padding: 2px; border-radius: 9999px; cursor: pointer;
    background: rgba(250, 251, 251, .15); transition: background-color .15s ease; }
  .switch span { width: 20px; height: 20px; border-radius: 9999px; background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, .4); transition: transform .15s ease; }
  .switch[aria-checked="true"] { background: var(--accent); }
  .switch[aria-checked="true"] span { transform: translateX(16px); }
  .switch:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .hint { margin: 12px 2px 0; font-size: 12px; color: var(--muted); }
  .warn { margin: 14px 2px 0; padding-top: 12px; border-top: 1px solid var(--line); font-size: 12px; color: var(--danger); }
  .unofficial { margin: 8px 2px 0; font-size: 12.5px; font-weight: 700; color: var(--danger); }
  kbd { font: inherit; font-size: 11px; padding: 1px 5px; border-radius: 4px; border: 1px solid var(--line-strong); color: var(--fg-soft); }
</style>
<div class="wrap">
  <button class="pill" type="button" data-act="pill" aria-haspopup="dialog" aria-expanded="false">
    <span class="pico"></span>
    <span class="stack"></span>
    <span class="ptext"></span>
    <span class="chev">${ICONS.chevron}</span>
  </button>
  <div class="zone">
    <div class="panel" role="dialog" aria-label="Vocal de la party">
      <section class="view-main">
        <header class="ph">
          <div class="ph-text"><div class="ph-title">Vocal</div><div class="ph-sub"></div></div>
          <button class="ibtn" type="button" data-act="settings" title="Réglages" aria-label="Réglages">${ICONS.gear}</button>
        </header>
        <p class="status"></p>
        <ul class="people"></ul>
        <div class="others" hidden><p class="sec"></p><ul class="chips"></ul></div>
        <footer class="actions">
          <button class="round" type="button" data-act="mute" hidden></button>
          <button class="cta" type="button" data-act="toggle"></button>
        </footer>
      </section>
      <section class="view-settings">
        <header class="ph">
          <button class="ibtn" type="button" data-act="back" title="Retour" aria-label="Retour">${ICONS.back}</button>
          <div class="ph-text"><div class="ph-title">Réglages</div></div>
        </header>
        <div class="setting">
          <div>
            <div class="s-title">Rejoindre automatiquement</div>
            <div class="s-sub">Le vocal démarre dès que tu entres dans une party.</div>
          </div>
          <button class="switch" type="button" role="switch" data-act="autojoin" aria-label="Rejoindre automatiquement"><span></span></button>
        </div>
        <div class="setting">
          <div>
            <div class="s-title">Mises à jour automatiques</div>
            <div class="s-sub">Vérifie le dépôt et s’installe toute seule, jamais pendant un vocal.</div>
            <div class="s-sub upd"></div>
          </div>
          <button class="switch upd-switch" type="button" role="switch" data-act="autoupdate" aria-label="Mises à jour automatiques"><span></span></button>
        </div>
        <p class="hint">Couper ou réactiver ton micro : <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd></p>
        <p class="warn">Le vocal marche à coup sûr jusqu’à ${MAX_SURE} personnes. Au-delà, la qualité n’est plus garantie.</p>
        <p class="unofficial">Extension non officielle : elle n’est ni créée ni soutenue par miaw.tv.</p>
      </section>
    </div>
  </div>
</div>`

  const $ = sel => root.querySelector(sel)
  const wrap = $('.wrap')
  const pill = $('.pill')
  const pico = $('.pico')
  const stackEl = $('.stack')
  const ptext = $('.ptext')
  const panel = $('.panel')
  const subEl = $('.ph-sub')
  const statusEl = $('.status')
  const peopleEl = $('.people')
  const othersEl = $('.others')
  const secEl = $('.sec')
  const chipsEl = $('.chips')
  const muteBtn = $('.round')
  const ctaBtn = $('.cta')
  const switchBtn = $('.switch')
  const updSwitch = $('.upd-switch')
  const updEl = $('.s-sub.upd')

  // ---------- petites aides DOM ----------
  const setText = (el, t) => {
    if (el.textContent !== t) el.textContent = t
  }
  // Uniquement pour du HTML fixe (icônes + textes à nous), jamais pour un pseudo.
  const setHTML = (el, key, html) => {
    if (el.dataset.k === key) return
    el.dataset.k = key
    el.innerHTML = html
  }

  function syncKeyed(container, items, create, update) {
    const existing = new Map()
    for (const el of container.children) existing.set(el.dataset.key, el)
    let prev = null
    for (const item of items) {
      let el = existing.get(item.key)
      if (el) existing.delete(item.key)
      else {
        el = create(item)
        el.dataset.key = item.key
      }
      update(el, item)
      const want = prev ? prev.nextSibling : container.firstChild
      if (el !== want) container.insertBefore(el, want)
      prev = el
    }
    for (const el of existing.values()) el.remove()
  }

  // ---------- qui est qui (données locales de la party) ----------
  const partyMatches = () => !!party && !!code && (party.code === code || party.partyCode === code)
  const memberById = id => (id && partyMatches() ? party.members.get(id) || null : null)

  function resolve(ident, key) {
    const m = memberById(ident?.memberId)
    if (m) {
      return {key, memberId: m.id, name: m.name || ident?.name || 'Invité', userId: m.userId, av: m.avatarVersion, colorKey: m.id, role: m.role}
    }
    const name = ident?.name || 'Invité'
    return {key, memberId: ident?.memberId || null, name, userId: null, av: 0, colorKey: ident?.memberId || name, role: null}
  }

  function myIdentity() {
    const m = partyMatches() ? memberById(party.meId) : null
    return m ? {name: m.name, memberId: m.id} : {name: settings.name || '', memberId: null}
  }

  function defaultAnimal(userId) {
    let h = 0
    for (const c of String(userId)) h = (31 * h + c.charCodeAt(0)) >>> 0
    return DEFAULT_AVATARS[h % DEFAULT_AVATARS.length]
  }

  // Même lien que la photo affichée par miaw.tv dans la party.
  function avatarSpec(p) {
    if (p.userId) {
      const animal = `${SITE}/avatars/defaults/${defaultAnimal(p.userId)}.svg`
      const v = Number(p.av) || 0
      if (v > 0) return {img: `${SITE}/media/avatar/${encodeURIComponent(p.userId)}.webp?v=${v}`, fallback: animal}
      return {img: animal}
    }
    const sum = [...String(p.colorKey)].reduce((a, c) => a + c.charCodeAt(0), 0)
    return {color: GUEST_COLORS[sum % GUEST_COLORS.length], letter: String(p.name || '?').slice(0, 1)}
  }

  function setAvatar(el, p) {
    const spec = avatarSpec(p)
    const sig = spec.img ? `i:${spec.img}` : `l:${spec.color}:${spec.letter}`
    if (el.dataset.sig === sig) return
    el.dataset.sig = sig
    el.textContent = ''
    el.style.background = ''
    if (spec.img) {
      const img = document.createElement('img')
      img.alt = ''
      img.decoding = 'async'
      img.draggable = false
      img.onerror = () => {
        if (spec.fallback && img.src !== spec.fallback) img.src = spec.fallback
      }
      img.src = spec.img
      el.append(img)
    } else {
      el.textContent = spec.letter
      el.style.background = spec.color
    }
  }

  // ---------- réglages locaux des autres (couper / volume) ----------
  const prefKey = p => p.memberId || `nom:${p.name}`
  const prefOf = p => prefs.get(prefKey(p)) || {volume: 1, muted: false}
  const setPref = (p, patch) => prefs.set(prefKey(p), {...prefOf(p), ...patch})

  function pushVolumes() {
    if (phase !== 'live' || !voice) return
    const now = performance.now()
    for (const peer of voice.peers || []) {
      const pref = prefOf(resolve(peer, peer.id))
      const want = pref.muted ? 0 : pref.volume
      if (Math.abs((peer.volume ?? 1) - want) < 0.005) {
        sentVolume.delete(peer.id)
        continue
      }
      const last = sentVolume.get(peer.id)
      if (last && last.v === want && now - last.t < 1000) continue
      sentVolume.set(peer.id, {v: want, t: now})
      send({type: 'volume', id: peer.id, volume: want})
    }
  }

  // "Qui parle" est décidé par l'offscreen (chacun prévient les autres quand il parle,
  // + niveau mesuré localement). Le niveau ici n'est qu'un secours.
  const isTalking = (flag, level, silent) => !silent && (typeof flag === 'boolean' ? flag : level > TALK_LEVEL)

  // ---------- rendu ----------
  function model() {
    const live = phase === 'live' && !!voice && voice.code === code
    const inVoice = []
    if (live) {
      const me = resolve(voice.self, 'self')
      const selfMuted = !!voice.selfMuted
      inVoice.push({
        ...me,
        self: true,
        micOff: selfMuted,
        talking: isTalking(voice.selfTalking, voice.selfLevel || 0, selfMuted),
        hasAudio: true
      })
      const others = (voice.peers || []).map(p => ({
        ...resolve(p, p.id),
        self: false,
        micOff: !!p.muted,
        talking: isTalking(p.talking, p.level || 0, !!p.muted),
        hasAudio: !!p.hasAudio
      }))
      others.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      inVoice.push(...others)
    }
    const inVoiceIds = new Set(inVoice.map(p => p.memberId).filter(Boolean))
    const meId = partyMatches() ? party.meId : null
    const outside = partyMatches()
      ? [...party.members.values()]
          .filter(m => m.online && m.id !== meId && !inVoiceIds.has(m.id))
          .map(m => resolve({memberId: m.id, name: m.name}, `m:${m.id}`))
      : []
    return {live, inVoice, outside}
  }

  function render() {
    if (!host.isConnected) return
    const m = (lastModel = model())
    renderPill(m)
    if (ui.open) renderPanel(m)
  }

  function renderPill(m) {
    let ico = 'off'
    let icoKind = ''
    let text = ''
    let go = ''
    if (m.live) {
      const me = m.inVoice[0]
      ico = me.micOff ? 'micOff' : 'mic'
      icoKind = me.micOff ? 'off' : 'on'
      text = String(m.inVoice.length)
    } else if (phase === 'joining') {
      ico = 'spin'
      text = 'Connexion…'
    } else if (phase === 'permission') {
      text = 'Micro à autoriser'
    } else if (phase === 'elsewhere') {
      text = 'Vocal ouvert ailleurs'
    } else if (phase === 'error') {
      icoKind = 'off'
      text = 'Vocal indisponible'
    } else {
      text = 'Vocal'
      go = 'Rejoindre'
    }
    pico.className = `pico ${icoKind}`
    setHTML(pico, ico, ico === 'spin' ? '<span class="spin"></span>' : ico === 'mic' ? ICONS.mic : ICONS.micOff)

    const shown = m.inVoice.slice(0, 4)
    const extra = m.inVoice.length - shown.length
    syncKeyed(
      stackEl,
      [...shown, ...(extra > 0 ? [{key: '+more', more: extra}] : [])],
      item => {
        const el = document.createElement('span')
        el.className = item.more ? 'more' : 'av'
        return el
      },
      (el, item) => {
        if (item.more) return setText(el, `+${item.more}`)
        setAvatar(el, item)
        el.classList.toggle('talk', item.talking)
        el.title = item.self ? `${item.name} (toi)` : item.name
      }
    )

    const label = go ? `${text}|${go}` : text
    if (ptext.dataset.k !== label) {
      ptext.dataset.k = label
      ptext.textContent = text
      if (go) {
        const g = document.createElement('span')
        g.className = 'go'
        g.textContent = go
        ptext.append(g)
      }
    }
    pill.title = m.live ? 'Vocal de la party' : 'Vocal de la party : clique pour ouvrir'
  }

  function renderPanel(m) {
    panel.classList.toggle('settings', ui.view === 'settings')
    switchBtn.setAttribute('aria-checked', String(settings.autoJoin))
    updSwitch.setAttribute('aria-checked', String(settings.autoUpdate))
    const version = safe(() => chrome.runtime.getManifest().version) || '?'
    const st = updateStatus?.state
    let updText = settings.autoUpdate ? `Version ${version}` : ''
    let updKind = ''
    if (settings.autoUpdate && st === 'available') {
      updText = `Version ${updateStatus.remote} disponible, installation à la fin du vocal.`
      updKind = 'new'
    } else if (settings.autoUpdate && st === 'error') {
      updText = updateStatus.error === 'not-found' ? 'Dépôt vide ou introuvable pour l’instant.' : 'Vérification impossible pour l’instant.'
      updKind = 'err'
    } else if (settings.autoUpdate && st === 'uptodate') updText = `Version ${version} · à jour`
    setText(updEl, updText)
    updEl.className = `s-sub upd ${updKind}`

    setText(subEl, m.live ? `Party ${code} · ${m.inVoice.length} en vocal` : `Party ${code}`)

    let status = ''
    let err = false
    if (m.live) {
      if (voice.error) {
        status = voice.error
        err = true
      } else if (voice.status !== 'ready') status = 'Recherche des autres membres…'
      else if (m.inVoice.length === 1) status = 'Personne d’autre dans le vocal pour l’instant.'
    } else if (phase === 'joining') status = 'Connexion au vocal…'
    else if (phase === 'permission') status = 'Autorise le micro dans l’onglet qui vient de s’ouvrir.'
    else if (phase === 'elsewhere') status = 'Le vocal est ouvert dans un autre onglet.'
    else if (phase === 'error') {
      status = errorText || 'Impossible de lancer le vocal.'
      err = true
    } else status = 'Tu n’es pas dans le vocal.'
    setText(statusEl, status)
    statusEl.classList.toggle('err', err)

    if (ui.selected && !m.inVoice.some(p => p.key === ui.selected)) ui.selected = null
    syncKeyed(peopleEl, m.inVoice, createPerson, updatePerson)

    othersEl.hidden = m.outside.length === 0
    setText(secEl, m.live ? 'Dans la party, pas en vocal' : 'Dans la party')
    syncKeyed(
      chipsEl,
      m.outside,
      () => {
        const li = document.createElement('li')
        li.className = 'chip'
        li.innerHTML = '<span class="av"></span><span class="n"></span>'
        return li
      },
      (li, p) => {
        setAvatar(li.querySelector('.av'), p)
        setText(li.querySelector('.n'), p.name)
        li.title = p.name
      }
    )

    const me = m.live ? m.inVoice[0] : null
    muteBtn.hidden = !me
    if (me) {
      muteBtn.classList.toggle('off', me.micOff)
      setHTML(muteBtn, me.micOff ? 'off' : 'on', me.micOff ? ICONS.micOff : ICONS.mic)
      muteBtn.title = me.micOff ? 'Réactiver ton micro' : 'Couper ton micro'
      muteBtn.setAttribute('aria-label', muteBtn.title)
    }
    const leaving = wantVoice
    ctaBtn.className = `cta ${leaving ? 'leave' : 'join'}`
    setHTML(
      ctaBtn,
      leaving ? 'leave' : phase === 'elsewhere' ? 'here' : 'join',
      leaving
        ? `${ICONS.phoneOff}<span>Quitter le vocal</span>`
        : `${ICONS.phone}<span>${phase === 'elsewhere' ? 'Rejoindre ici' : 'Rejoindre le vocal'}</span>`
    )
  }

  function createPerson() {
    const li = document.createElement('li')
    li.className = 'person'
    li.innerHTML = `
      <button class="head" type="button" data-act="person">
        <span class="avw"><span class="av"></span><span class="badge"></span></span>
        <span class="who"><span class="nm"><span class="name"></span><span class="you"></span></span><span class="meta"></span></span>
      </button>
      <div class="ctrl"></div>`
    return li
  }

  function updatePerson(li, p) {
    const pref = p.self ? null : prefOf(p)
    li.classList.toggle('sel', ui.selected === p.key)
    const av = li.querySelector('.av')
    setAvatar(av, p)
    av.classList.toggle('talk', p.talking)

    const badge = li.querySelector('.badge')
    const kind = p.micOff ? 'mic' : pref?.muted ? 'local' : ''
    badge.className = `badge${kind ? ' show' : ''}${kind === 'local' ? ' local' : ''}`
    setHTML(badge, kind || 'none', kind === 'mic' ? ICONS.micOff : kind === 'local' ? ICONS.volumeOff : '')

    setText(li.querySelector('.name'), p.name)
    setText(li.querySelector('.you'), p.self ? '(toi)' : '')
    const meta = [ROLE_LABEL[p.role]]
    if (!p.self && !p.hasAudio) meta.push('Connexion…')
    if (p.micOff) meta.push(p.self ? 'Ton micro est coupé' : 'Micro coupé')
    if (pref?.muted) meta.push('Coupé pour toi')
    else if (pref && Math.round(pref.volume * 100) !== 100) meta.push(`Volume ${Math.round(pref.volume * 100)} %`)
    setText(li.querySelector('.meta'), meta.filter(Boolean).join(' · '))
    const head = li.querySelector('.head')
    head.title = p.self ? 'Ton micro' : `Son de ${p.name}`
    head.setAttribute('aria-expanded', String(ui.selected === p.key))

    const ctrl = li.querySelector('.ctrl')
    if (p.self) {
      setHTML(ctrl, 'self', '<button class="cbtn" type="button" data-act="mute"></button>')
      const b = ctrl.querySelector('.cbtn')
      b.classList.toggle('danger', !p.micOff)
      setHTML(b, p.micOff ? 'on' : 'off', p.micOff ? `${ICONS.mic}<span>Réactiver mon micro</span>` : `${ICONS.micOff}<span>Couper mon micro</span>`)
      return
    }
    setHTML(
      ctrl,
      'peer',
      `<button class="cbtn" type="button" data-act="peer-mute"></button>
       <label class="vol"><span class="vi"></span><input type="range" min="0" max="200" step="5"><span class="pct"></span></label>`
    )
    const b = ctrl.querySelector('.cbtn')
    b.classList.toggle('danger', !pref.muted)
    setHTML(b, pref.muted ? 'on' : 'off', pref.muted ? `${ICONS.volume}<span>Réactiver le son</span>` : `${ICONS.volumeOff}<span>Couper le son</span>`)
    const input = ctrl.querySelector('input')
    const pct = Math.round(pref.volume * 100)
    if (root.activeElement !== input && Number(input.value) !== pct) input.value = String(pct)
    input.setAttribute('aria-label', `Volume de ${p.name}`)
    setText(ctrl.querySelector('.pct'), pref.muted ? 'Coupé' : `${pct} %`)
    const quiet = pref.muted || pct === 0
    setHTML(ctrl.querySelector('.vi'), quiet ? 'off' : 'on', quiet ? ICONS.volumeOff : ICONS.volume)
  }

  // ---------- ouverture : au survol, et reste ouvert si on clique ----------
  function setOpen(open) {
    clearTimeout(closeTimer)
    ui.open = open
    if (!open) {
      ui.pinned = false
      ui.view = 'main'
      ui.selected = null
    }
    wrap.classList.toggle('open', open)
    pill.setAttribute('aria-expanded', String(open))
    render()
    updateFade()
  }

  wrap.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return
    clearTimeout(closeTimer)
    if (!ui.open) setOpen(true)
  })
  wrap.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'mouse' || ui.pinned) return
    clearTimeout(closeTimer)
    closeTimer = setTimeout(() => {
      if (!ui.pinned) setOpen(false)
    }, 250)
  })
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape' && ui.open) setOpen(false)
  })

  root.addEventListener('click', e => {
    const actEl = e.target.closest('[data-act]')
    const act = actEl?.dataset.act
    if (act === 'pill') {
      if (ui.open && ui.pinned) setOpen(false)
      else {
        ui.pinned = true
        setOpen(true)
      }
      return
    }
    if (e.target.closest('.panel')) ui.pinned = true // un clic dans le panneau le garde ouvert
    if (!act) return
    const key = actEl.closest('.person')?.dataset.key
    const person = key ? lastModel.inVoice.find(p => p.key === key) : null
    switch (act) {
      case 'settings':
        ui.view = 'settings'
        break
      case 'back':
        ui.view = 'main'
        break
      case 'autojoin':
        settings.autoJoin = !settings.autoJoin
        safe(() => chrome.storage.sync.set({autoJoin: settings.autoJoin}))
        break
      case 'autoupdate':
        // Activer ouvre la page qui demande le dossier de l'extension (une seule fois).
        if (settings.autoUpdate) {
          settings.autoUpdate = false
          send({type: 'update-disable'})
        } else send({type: 'update-setup'})
        break
      case 'toggle':
        if (wantVoice) leaveVoice()
        else joinVoice()
        return
      case 'mute':
        if (voice) send({type: 'mute', muted: !voice.selfMuted})
        break
      case 'person':
        ui.selected = ui.selected === key ? null : key
        break
      case 'peer-mute':
        if (person && !person.self) {
          const pref = prefOf(person)
          setPref(person, pref.muted ? {muted: false, volume: pref.volume || 1} : {muted: true})
          pushVolumes()
        }
        break
    }
    render()
  })

  root.addEventListener('input', e => {
    const input = e.target
    if (!input.matches?.('.vol input')) return
    const person = lastModel.inVoice.find(p => p.key === input.closest('.person')?.dataset.key)
    if (!person || person.self) return
    const volume = Number(input.value) / 100
    setPref(person, {volume, muted: false})
    pushVolumes()
    render()
  })

  // ---------- placement : en haut, sous l'en-tête ; dans le lecteur en plein écran ----------
  const pseudoFullscreen = () => document.querySelector('[class*="inset-0"][class*="z-[300]"]')
  const inFullscreen = () => !!document.fullscreenElement || !!pseudoFullscreen()

  function placeHost() {
    if (!partyLive) return
    const fs = document.fullscreenElement
    const target = fs && !['IFRAME', 'VIDEO'].includes(fs.tagName) ? fs : document.documentElement
    if (host.parentNode !== target) target.appendChild(host)
    positionHost()
  }

  function positionHost() {
    let top = 12
    if (!inFullscreen()) {
      const header = document.querySelector('header')
      if (header) {
        const r = header.getBoundingClientRect()
        const pos = getComputedStyle(header).position
        if ((pos === 'fixed' || pos === 'sticky') && r.bottom > 0 && r.bottom < 200) top = Math.round(r.bottom) + 8
      }
    }
    const v = `${top}px`
    if (host.style.top !== v) host.style.top = v
  }

  function updateFade() {
    const faded = partyLive && inFullscreen() && !ui.open && performance.now() - lastPointer > FADE_AFTER
    wrap.classList.toggle('faded', faded)
  }

  document.addEventListener('fullscreenchange', () => {
    lastPointer = performance.now()
    placeHost()
    updateFade()
  })
  document.addEventListener(
    'pointermove',
    () => {
      lastPointer = performance.now()
      if (wrap.classList.contains('faded')) updateFade()
    },
    {capture: true, passive: true}
  )
  addEventListener('resize', positionHost)

  function show() {
    partyLive = true
    wrap.style.setProperty('--mv-font', getComputedStyle(document.body).fontFamily)
    placeHost()
    render()
  }

  function hide() {
    partyLive = false
    setOpen(false)
    host.remove()
  }

  // ---------- messagerie avec l'extension ----------
  function send(msg) {
    try {
      return chrome.runtime.sendMessage(msg).catch(() => null)
    } catch {
      return Promise.resolve(null) // extension rechargée : ce script est orphelin
    }
  }

  safe(() =>
    chrome.runtime.onMessage.addListener(msg => {
      if (msg?.type !== 'state' || !code) return
      if (msg.state?.status === 'elsewhere') {
        wantVoice = false
        voice = null
        phase = 'elsewhere'
        render()
        return
      }
      if (!wantVoice || msg.state?.code !== code) return
      voice = msg.state
      phase = 'live'
      pushVolumes()
      render()
    })
  )

  async function joinVoice() {
    if (!code) return
    wantVoice = true
    phase = 'joining'
    errorText = ''
    const identity = myIdentity()
    sentIdentity = JSON.stringify(identity)
    render()
    const res = await send({type: 'join', code, identity})
    if (!wantVoice) return
    if (res?.ok) return // l'état "live" arrive avec le premier message de l'offscreen
    if (res?.reason === 'permission') phase = 'permission'
    else {
      phase = 'error'
      errorText = res?.reason ? `Impossible de lancer le vocal (${res.reason}).` : 'Impossible de lancer le vocal.'
    }
    render()
  }

  function leaveVoice() {
    wantVoice = false
    voice = null
    phase = 'idle'
    ui.selected = null
    sentVolume.clear()
    send({type: 'leave'})
    render()
  }

  function syncIdentity() {
    if (!wantVoice) return
    const identity = myIdentity()
    const s = JSON.stringify(identity)
    if (s === sentIdentity) return
    sentIdentity = s
    send({type: 'identity', identity})
  }

  // ---------- la party : données envoyées par page-hook.js ----------
  window.addEventListener('message', e => {
    if (e.source !== window || e.data?.__miawVoice !== true) return
    const d = e.data
    if (d.type === 'party' && Array.isArray(d.members)) {
      party = {
        code: String(d.code || '').toUpperCase(),
        partyCode: String(d.partyCode || '').toUpperCase(),
        meId: d.meId ? String(d.meId) : null,
        members: new Map(d.members.filter(m => m && m.id).map(m => [String(m.id), m]))
      }
      if (partyMatches()) {
        enterParty()
        syncIdentity()
      }
      render()
    } else if ((d.type === 'kicked' || d.type === 'ended') && String(d.code || '').toUpperCase() === code) {
      party = null
      if (wantVoice) leaveVoice()
      hide()
    }
  })

  function enterParty(allowAuto = true) {
    if (!partyLive) show()
    if (allowAuto && settings.autoJoin && !wantVoice && autoTriedFor !== code && phase !== 'elsewhere') {
      autoTriedFor = code
      joinVoice()
    }
  }

  // ---------- détection de la page (site en SPA : l'URL change sans rechargement) ----------
  async function onCodeChange(newCode) {
    const token = ++checkToken
    if (wantVoice) leaveVoice()
    code = newCode
    voice = null
    phase = 'idle'
    autoTriedFor = null
    prefs.clear()
    if (partyLive) hide()
    if (!code) return

    if (partyMatches()) enterParty()
    window.postMessage({__miawVoiceRequest: true}, location.origin) // le hook renvoie la liste s'il l'a déjà

    // Rechargement de la page alors que le vocal tournait : on se raccroche.
    const cur = await send({type: 'getState'})
    if (token !== checkToken) return
    if (cur?.activeCode === code && cur?.state) {
      autoTriedFor = code
      if (!partyLive) show()
      joinVoice()
      return
    }

    // Secours si la liste des membres n'arrive jamais : on affiche la pastille, sans rejoindre seul.
    setTimeout(() => {
      if (token !== checkToken || partyLive) return
      if (document.body?.innerText.includes(NOT_FOUND_TEXT)) return
      enterParty(false)
    }, FALLBACK_SHOW)
  }

  function check() {
    const m = location.pathname.match(PARTY_RE)
    const c = m ? m[1].toUpperCase() : null
    if (c !== code) onCodeChange(c)
  }

  // Extension rechargée ou mise à jour : ce script devient orphelin, il s'efface
  // (le nouveau script, réinjecté par l'extension, prend le relais).
  function teardown() {
    dead = true
    clearInterval(loop)
    host.remove()
  }

  const loop = setInterval(() => {
    if (dead) return
    if (!safe(() => chrome.runtime?.id)) return teardown()
    check()
    if (partyLive) {
      positionHost()
      updateFade()
      if (ui.open && !voice) render()
    }
  }, 600)
  addEventListener('popstate', check)
  check()
})()
