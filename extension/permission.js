const msg = document.getElementById('msg')

async function ask() {
  msg.textContent = ''
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio: true})
    for (const t of stream.getTracks()) t.stop()
    msg.className = 'ok'
    msg.textContent = 'C’est bon ! Retour à la party…'
    chrome.runtime.sendMessage({type: 'mic-granted'})
  } catch (err) {
    msg.className = 'err'
    msg.textContent =
      err?.name === 'NotAllowedError'
        ? 'Micro refusé. Clique sur l’icône 🔒 / caméra dans la barre d’adresse pour l’autoriser, puis réessaie.'
        : `Impossible d’accéder au micro (${err?.name || err}).`
  }
}

document.getElementById('go').addEventListener('click', ask)
ask()
