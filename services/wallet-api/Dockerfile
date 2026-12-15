# Image officielle Node.js 24 basée sur Alpine Linux (légère et rapide à télécharger)
FROM node:24-alpine

# Dossier de travail dans le conteneur
WORKDIR /app

# 1. On copie d'abord uniquement package.json et package-lock.json :
# Docker met en cache la couche `npm ci`. Tant que les dépendances ne changent pas,
# Docker ne réinstallera pas node_modules quand on modifiera notre code dans src/.
COPY package*.json ./

# npm ci installe les versions exactes du package-lock.json sans les devDependencies (Mocha/Supertest)
RUN npm ci --omit=dev

# 2. On copie ensuite le code source applicatif
COPY src ./src

# Sécurité DevOps : on exécute l'API avec l'utilisateur non-root "node" intégré à l'image
USER node

ENV NODE_ENV=production
EXPOSE 4000

CMD ["node", "src/server.js"]