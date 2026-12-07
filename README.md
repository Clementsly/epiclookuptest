# EpicLookup+

Interface statique prête pour **GitHub Pages** permettant de rechercher un compte Epic Games (Display Name, Account ID, Code Créateur, PSN, Xbox, Steam, Nintendo, Twitch) et d'afficher ses plateformes liées, statistiques Battle Royale et métadonnées publiques.

## Architecture

GitHub Pages héberge uniquement des fichiers statiques (HTML/CSS/JS) et les APIs Epic Games bloquent les appels directs depuis un navigateur (CORS + OAuth). Trois modes sont intégrés :

1. **Mode Démo** : actif par défaut avec des exemples pour tester l'interface immédiatement.
2. **Mode Fortnite-API** : renseigne une clé gratuite [fortnite-api.com](https://dash.fortnite-api.com) dans « Configurer API » pour interroger en direct les profils et statistiques BR.
3. **Mode Proxy Epic (complet)** : déploie `worker/cloudflare-worker.js` sur Cloudflare Workers (gratuit) avec tes variables secrètes (`EPIC_ACCOUNT_ID`, `EPIC_DEVICE_ID`, `EPIC_SECRET`) puis colle l'URL du Worker dans « Configurer API ».
