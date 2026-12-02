# Miaw Vocal

> **Extension non officielle : elle n'est ni créée ni soutenue par miaw.tv.**

### [Télécharger l'extension (zip)](https://github.com/lusowall/miaw-vocal/releases/latest/download/miaw-vocal.zip)

Toujours la dernière version, en un clic. Ensuite : voir [Installer](#installer).

Extension Chrome : quand tu entres dans une watch party sur `https://miaw.tv/watch-party/XXXXXX`,
un vocal démarre tout seul avec les autres membres de la party qui ont aussi l'extension.

- **Pas de serveur à héberger.** La mise en relation passe par des relais Nostr publics
  (via [Trystero](https://github.com/dmotz/trystero)), puis l'audio va **directement** de PC à PC (WebRTC).
- **Un salon par party.** Le code de la party sert de nom de salon et de mot de passe :
  les offres de connexion sont chiffrées, seuls ceux qui ont le code se retrouvent.

## La pastille en haut de la page

- Petite pastille au centre, sous l'en-tête : ton micro, les photos des gens en vocal
  (rond **vert** autour de celui qui parle) et leur nombre.
- **Survol** : elle s'ouvre. **Clic** : elle reste ouverte. Re-clic sur la pastille (ou Échap) : elle se ferme.
- **Photos et pseudos** : les mêmes que dans la party. Ils sont lus dans la liste des membres que
  la page miaw a déjà sur ton PC, avec le même lien d'image que le site. Rien n'est téléchargé en plus.
- **Clic sur une photo** :
  - la tienne → couper / réactiver ton micro ;
  - quelqu'un d'autre → couper son son chez toi, et régler son volume de 0 à 200 %.
- Bouton **vert « Rejoindre le vocal »** / **rouge « Quitter le vocal »**.
- **Roue ⚙** : activer ou non « Rejoindre automatiquement » et les mises à jour automatiques.
  En bas, en rouge : le vocal marche à coup sûr jusqu'à 6 personnes, au-delà la qualité n'est plus garantie.
- **Rond vert** : chaque PC détecte quand **son** propriétaire parle et le dit aux autres par le canal
  P2P ; en plus, chacun mesure le son reçu (Web Audio + niveau mesuré par WebRTC).
- En dessous : les membres de la party qui ne sont pas dans le vocal.
- **Plein écran du lecteur miaw** : la pastille reste en haut de la vidéo et s'efface quand la souris
  ne bouge plus (elle revient dès qu'on la bouge).
- Raccourci **Alt+Shift+M** pour couper ou réactiver le micro.

## Installer

1. [Télécharge le zip](https://github.com/lusowall/miaw-vocal/releases/latest/download/miaw-vocal.zip)
   et extrais-le (clic droit → Extraire tout)
2. `chrome://extensions` → activer **Mode développeur**
3. **Charger l'extension non empaquetée** → choisir le dossier `miaw-vocal` extrait
4. La première fois, un onglet s'ouvre pour autoriser le micro (une seule fois)

Le zip est fabriqué tout seul par GitHub à chaque nouvelle version publiée sur `main`
(onglet *Releases* du dépôt).

## Mises à jour automatiques (désactivées par défaut)

Chrome ne laisse pas une extension « non empaquetée » se mettre à jour seule. Quand tu actives
l'interrupteur (roue ⚙ de la pastille, ou popup de l'extension) :

1. une page s'ouvre : tu choisis **une seule fois** le dossier `miaw-vocal` chargé dans Chrome ;
2. toutes les 6 heures, l'extension lit `extension/files.json` sur le dépôt public
   [`lusowall/miaw-vocal`](https://github.com/lusowall/miaw-vocal) (branche `main`) ;
3. si la version est plus récente, elle télécharge les fichiers, les écrit dans le dossier et se
   recharge. **Jamais pendant un vocal** : elle attend que tu le quittes.

Si Chrome redemande l'autorisation du dossier (après un redémarrage), la page de mise à jour
reste ouverte avec un bouton « Installer la mise à jour ».

**Publier une nouvelle version** : sur `dev`, augmenter `version` dans `extension/manifest.json`,
lancer `node build.mjs` (régénère `extension/files.json`), puis fusionner `dev` dans `main`
(pull request « Create a merge commit »). Le dépôt doit rester **public**.

## Contribuer

Les propositions de modification se font par pull request vers la branche **`dev`** ; le
propriétaire du dépôt les accepte ou les refuse. `main` (la version publiée, lue par les mises
à jour automatiques) ne reçoit que `dev`. Tout est expliqué dans [CONTRIBUTING.md](CONTRIBUTING.md).

## Comment ça marche

```
miaw.tv
  page-hook.js   ── lit le flux de la party déjà reçu par la page : qui je suis + membres (pseudo, photo)
  content.js     ── pastille en haut, détecte /watch-party/CODE, démarre quand tu es dans la party
        │ messages
background.js    ── relie l'onglet et l'audio, quitte si l'onglet se ferme
        │
offscreen.html/js ── micro + WebRTC + lecture audio (hors de la CSP de miaw.tv)
        │  signalisation : relais Nostr publics (quelques secondes)
        ▼
   les autres membres, en direct (P2P). On ne partage que son identifiant de membre de la party.
```

L'audio ne tourne pas dans la page miaw.tv : sa CSP bloque les connexions externes et
sa Permissions-Policy interdit de déléguer le micro à une iframe. Il tourne donc dans un
document *offscreen* de l'extension.

## Relais de mise en relation

La liste est dans `RELAYS` (`src/voice-core.js`) : 6 relais Nostr publics, testés le 2026-12-02.
Si l'un tombe, `chrome://extensions` affiche des erreurs « WebSocket connection to 'wss://…'
failed » qui pointent sur `offscreen.js` : c'est sans gravité tant que les autres répondent.
Pour vérifier lesquels marchent : `npx esbuild test/relay-test.js --bundle --outfile=test/relay-test.bundle.js`,
puis ouvrir `/test/relay-test.html` dans deux onglets (chaque relais doit afficher `OK`).
Tous les membres doivent partager au moins un relais : garder des relais en commun quand on change la liste.

## Limites

- Peer-to-peer en maillage : à coup sûr jusqu'à 6 personnes ; au-delà chacun envoie son
  flux à tous et la qualité n'est plus garantie.
- Certains réseaux stricts (NAT symétrique, réseaux d'entreprise/école) bloquent le P2P
  direct. Dans ce cas il faut un relais TURN : à ajouter dans `TURN` dans `src/voice-core.js`.
- Lecteurs externes (fxpy, uqload, vidzy…) : ce sont des iframes d'autres sites. Si tu passes
  en plein écran avec **leur** bouton, rien de la page miaw ne peut s'afficher par-dessus,
  donc la pastille n'est pas visible (le vocal continue).
- Mets un casque si tu peux : l'annulation d'écho de Chrome aide, mais le son du film
  peut quand même repartir dans ton micro avec des haut-parleurs.

## Développer

```
npm install
node build.mjs        # génère extension/offscreen.js et test/fake-ext.bundle.js
```

Test sans compte ni vraie party : `node test/server.mjs`, puis ouvrir dans deux onglets
`http://localhost:5178/watch-party/AB3K9X?me=m_luso&hz=300` et
`http://localhost:5178/watch-party/AB3K9X?me=m_sarah&hz=600`.
Le serveur imite le flux des membres de miaw (LusoWall, Sarah, Yanis, Léa, Inès) ; chaque
onglet envoie un son synthétique qui « parle » une seconde sur deux, en vraie connexion P2P.
