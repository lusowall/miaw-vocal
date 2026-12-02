# Contribuer à Miaw Vocal

## Les deux branches

| Branche | À quoi elle sert |
| --- | --- |
| `dev` | Les propositions de modification arrivent ici. Le propriétaire du dépôt les accepte ou les refuse. |
| `main` | La version publiée. Les extensions avec les mises à jour automatiques lisent **uniquement** `main`. Elle ne reçoit que `dev`, quand le propriétaire le décide. |

Personne d'autre que le propriétaire ne peut fusionner dans `dev` ou dans `main`.

## Proposer une modification

1. **Fork** le dépôt (bouton *Fork* sur GitHub).
2. Crée une branche **depuis `dev`** : `git checkout -b ma-modif origin/dev`.
3. Modifie le code. Ce qui compte :
   - `src/` : le vocal (Trystero, WebRTC). Il est compilé dans `extension/offscreen.js`.
   - `extension/` : le reste de l'extension (pastille `content.js`, `background.js`, pages…).
4. Compile : `npm install` puis `node build.mjs`. Commite aussi `extension/offscreen.js` et `extension/files.json`.
5. Teste : `node test/server.mjs`, puis ouvre dans deux onglets
   `http://localhost:5178/watch-party/AB3K9X?me=m_luso&hz=300` et
   `http://localhost:5178/watch-party/AB3K9X?me=m_sarah&hz=600`.
   Si tu peux, teste aussi l'extension sur une vraie party miaw.tv.
6. Ouvre une **pull request vers `dev`** (pas vers `main`) et explique ce que ça change.

Vérifié automatiquement sur chaque pull request :
- le code compilé correspond aux sources (sinon : relance `node build.mjs` et commite) ;
- la syntaxe des scripts et la version du manifeste ;
- une pull request vers `main` doit venir de la branche `dev` de ce dépôt.

### À éviter
- Changer la liste `RELAYS` sans garder des relais en commun avec l'ancienne : sinon les
  anciennes et nouvelles versions ne se trouvent plus.
- Ajouter une permission Chrome sans en expliquer la raison.
- Charger du code depuis Internet (`eval`, scripts distants) : interdit dans une extension Manifest V3.

## Publier une version (propriétaire)

1. Sur `dev`, augmente `version` dans `extension/manifest.json` (ex. `1.2.1` → `1.2.2`).
2. `node build.mjs` (met à jour `extension/files.json`), puis commit et push sur `dev`.
3. Ouvre une pull request **`dev` → `main`** et fusionne-la avec **« Create a merge commit »**.
4. GitHub fabrique tout seul `miaw-vocal.zip` et publie la release `vX.Y.Z` : le lien
   [releases/latest/download/miaw-vocal.zip](https://github.com/lusowall/miaw-vocal/releases/latest/download/miaw-vocal.zip)
   donne toujours la dernière version, en un clic.
5. Les extensions avec les mises à jour automatiques s'installent la nouvelle version dans les 6 heures
   (jamais pendant un vocal). Les autres : télécharger le zip et le recharger dans Chrome.

Sans changement de version, les mises à jour automatiques ne voient rien : pense à l'étape 1.
