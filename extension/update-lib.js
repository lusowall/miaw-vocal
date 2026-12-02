// Mise à jour automatique depuis le dépôt GitHub (désactivée par défaut).
// Chrome ne laisse pas une extension "non empaquetée" se mettre à jour seule :
// on demande UNE fois le dossier de l'extension (File System Access), puis on y
// réécrit les nouveaux fichiers et on recharge l'extension.
// Utilisé par background.js (importScripts) et update.html.
self.MiawUpdate = (() => {
  const REPO = 'lusowall/miaw-vocal'
  const BRANCH = 'main'
  const DIR = 'extension'
  const DEFAULT_BASE = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${DIR}/`
  const SAFE_PATH = /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*$/

  const isNewer = (a, b) => {
    const pa = String(a).split('.').map(n => parseInt(n, 10) || 0)
    const pb = String(b).split('.').map(n => parseInt(n, 10) || 0)
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0)
      if (d) return d > 0
    }
    return false
  }

  async function get(base, path, as) {
    const res = await fetch(`${base}${path}?t=${Date.now()}`, {cache: 'no-store'})
    if (!res.ok) throw new Error(res.status === 404 ? 'not-found' : `http-${res.status}`)
    return as === 'json' ? res.json() : res.arrayBuffer()
  }

  // Compare la version locale avec files.json du dépôt.
  async function check({base = DEFAULT_BASE, localVersion = chrome.runtime.getManifest().version} = {}) {
    const remote = await get(base, 'files.json', 'json')
    const files = Array.isArray(remote?.files) ? remote.files.map(String) : []
    if (!remote?.version || !files.includes('manifest.json')) throw new Error('bad-files-json')
    for (const f of files) if (!SAFE_PATH.test(f) || f.split('/').includes('..')) throw new Error('bad-path')
    return {local: localVersion, remote: String(remote.version), files, available: isNewer(remote.version, localVersion), raw: remote}
  }

  // Télécharge TOUT d'abord, puis écrit (manifest.json en dernier).
  async function install(dir, info, {base = DEFAULT_BASE} = {}) {
    const downloaded = []
    for (const path of info.files) downloaded.push([path, await get(base, path, 'buffer')])
    downloaded.push(['files.json', new TextEncoder().encode(JSON.stringify(info.raw, null, 2))])
    downloaded.sort((a, b) => (a[0] === 'manifest.json') - (b[0] === 'manifest.json'))
    for (const [path, data] of downloaded) {
      const parts = path.split('/')
      let d = dir
      for (const part of parts.slice(0, -1)) d = await d.getDirectoryHandle(part, {create: true})
      const file = await d.getFileHandle(parts[parts.length - 1], {create: true})
      const w = await file.createWritable()
      await w.write(data)
      await w.close()
    }
    return downloaded.length
  }

  // Le dossier choisi est gardé dans IndexedDB.
  const db = () =>
    new Promise((resolve, reject) => {
      const req = indexedDB.open('miaw-vocal-update', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('kv')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  const tx = async (mode, fn) => {
    const d = await db()
    return new Promise((resolve, reject) => {
      const t = d.transaction('kv', mode)
      const r = fn(t.objectStore('kv'))
      t.oncomplete = () => resolve(r?.result)
      t.onerror = () => reject(t.error)
    })
  }
  const saveFolder = handle => tx('readwrite', s => s.put(handle, 'folder'))
  const loadFolder = () => tx('readonly', s => s.get('folder'))
  const forgetFolder = () => tx('readwrite', s => s.delete('folder'))

  return {REPO, BRANCH, DIR, isNewer, check, install, saveFolder, loadFolder, forgetFolder}
})()
