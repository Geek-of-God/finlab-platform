# README-ORAL — Module A : Wallet numérique

## Notes d'architecture & choix techniques
| Choix | Alternative écartée | Pourquoi |
|---|---|---|
| `package.json` indépendant par service | `npm workspaces` | Builds Docker et déploiements Render indépendants, zéro conflit de dépendances |
| Séparation `app.js` / `server.js` | Tout dans `index.js` | Permet à Supertest d'importer `app` sans ouvrir de port TCP |
| Deux bases (`finlab_wallet` / `finlab_wallet_test`) | Base unique partagée | Évite d'effacer les données de dev lors des tests automatisés |

# Conflit Resolu 
conflit sur le port 5432 avec un PostgreSQL Windows local, résolu en mappant Docker sur 5433:5432