const $ = id => document.getElementById(id)
const q = new URLSearchParams(location.search)
const auto = q.get('auto') === '1'
const setup = q.get('setup') === '1'

$('repo').textContent = MiawUpdate.REPO

const say = (text, kind = '') => {
  $('msg').textContent = text
  $('msg').className = kind
}

const report = status => chrome.runtime.sendMessage({type: 'update-status', status: {...status, at: Date.now()}}).catch(() => {})

const ERRORS = {
  'not-found': `Dépôt ${MiawUpdate.REPO} introuvable (ou privé). Il doit être public.`,
  'wrong-folder': 'Ce n’est pas le dossier de Miaw Vocal : choisis le dossier qui contient son manifest.json.',
  'bad-files-json': 'Le dépôt ne contient pas de files.json valide.',
  'bad-path': 'Le dépôt contient un chemin de fichier refusé.'
}
const explain = err => ERRORS[err?.message] || `Erreur : ${err?.message || err}`

async function linkFolder() {
  const dir = await window.showDirectoryPicker({id: 'miaw-vocal', mode: 'readwrite'})
  let manifest = null
  try {
    manifest = JSON.parse(await (await (await dir.getFileHandle('manifest.json')).getFile()).text())
  } catch {}
  if (manifest?.name !== chrome.runtime.getManifest().name) throw new Error('wrong-folder')
  if ((await dir.requestPermission({mode: 'readwrite'})) !== 'granted') throw new Error('Autorisation refusée.')
  await MiawUpdate.saveFolder(dir)
  await chrome.storage.sync.set({autoUpdate: true})
  $('setup').hidden = true
  $('link').hidden = true
  $('disable').hidden = false
}

async function run(interactive) {
  $('install').hidden = true
  say('Vérification du dépôt…')
  let info
  try {
    info = await MiawUpdate.check()
  } catch (err) {
    report({state: 'error', error: err.message})
    return say(explain(err), 'err')
  }
  $('versions').textContent = `Installée : ${info.local} · Sur le dépôt : ${info.remote}`
  if (!info.available) {
    report({state: 'uptodate', remote: info.remote})
    say('Tu as déjà la dernière version.', 'ok')
    if (auto) setTimeout(() => window.close(), 2000)
    return
  }
  report({state: 'available', remote: info.remote})

  const dir = await MiawUpdate.loadFolder()
  if (!dir) {
    say(`La version ${info.remote} est disponible. Choisis d’abord le dossier de l’extension.`)
    $('setup').hidden = false
    $('link').hidden = false
    return
  }
  let perm = await dir.queryPermission({mode: 'readwrite'})
  if (perm !== 'granted' && interactive) perm = await dir.requestPermission({mode: 'readwrite'})
  if (perm !== 'granted') {
    say(`La version ${info.remote} est prête : clique pour l’installer.`)
    $('install').hidden = false
    return
  }

  say(`Installation de la version ${info.remote}…`)
  try {
    await MiawUpdate.install(dir, info)
  } catch (err) {
    report({state: 'error', error: err.message})
    say(`Installation impossible : ${err.message}`, 'err')
    $('install').hidden = false
    return
  }
  report({state: 'installed', remote: info.remote})
  say(`Version ${info.remote} installée. L’extension redémarre…`, 'ok')
  chrome.runtime.sendMessage({type: 'update-installed', version: info.remote}).catch(() => {})
}

$('link').addEventListener('click', async () => {
  try {
    await linkFolder()
    say('Dossier enregistré. Mises à jour automatiques activées.', 'ok')
    await run(true)
  } catch (err) {
    if (err?.name !== 'AbortError') say(explain(err), 'err')
  }
})
$('install').addEventListener('click', () => run(true))
$('disable').addEventListener('click', async () => {
  await chrome.storage.sync.set({autoUpdate: false})
  await MiawUpdate.forgetFolder()
  say('Mises à jour automatiques désactivées.', 'ok')
  $('disable').hidden = true
})

;(async () => {
  const linked = await MiawUpdate.loadFolder().catch(() => null)
  const {autoUpdate} = await chrome.storage.sync.get({autoUpdate: false})
  $('disable').hidden = !(linked && autoUpdate)
  if (setup && !(linked && autoUpdate)) {
    $('setup').hidden = false
    $('link').hidden = false
    say('')
    return
  }
  run(false)
})()
