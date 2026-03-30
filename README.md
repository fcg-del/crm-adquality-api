# CRM AdQuality API

Proxy REST qui synchronise le CRM HTML avec Google Sheets.

## Setup avec Service Account (recommandé)

```bash
# 1. Créer un Service Account
#    → console.cloud.google.com → ton projet
#    → IAM & Admin → Service Accounts → Create
#    → Nom : "crm-adquality"
#    → Rôle : aucun (on partage le Sheet directement)
#    → Créer une clé → JSON → Télécharger

# 2. Placer le fichier JSON
cp ~/Downloads/crm-adquality-xxxx.json crm-api/service-account.json

# 3. Partager le Google Sheet avec le Service Account
#    → Ouvrir le Sheet "CRM AdQuality"
#    → Partager → coller l'email du Service Account
#    → (ex: crm-adquality@monprojet.iam.gserviceaccount.com)
#    → Rôle : Éditeur

# 4. Installer + lancer
cd crm-api
npm install
npm start
```

## Variables d'environnement

```env
# Obligatoire
GOOGLE_SHEETS_ID=1lvMqQlnKgg0CS36wuLbCplDTTd6N-HtbiSabGdb2wTY

# Option A : fichier service-account.json (recommandé local)
# Placer service-account.json dans le dossier crm-api/

# Option B : credentials en env vars (recommandé deploy)
GOOGLE_SA_EMAIL=crm@monprojet.iam.gserviceaccount.com
GOOGLE_SA_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEv..."

# Option C : API Key (lecture seule)
GOOGLE_API_KEY=AIzaSy...
```

## Déploiement Railway

```bash
npm i -g @railway/cli
railway login
railway init
railway variables set GOOGLE_SHEETS_ID=1lvMqQlnKgg0CS36wuLbCplDTTd6N-HtbiSabGdb2wTY
railway variables set GOOGLE_SA_EMAIL=crm@monprojet.iam.gserviceaccount.com
railway variables set GOOGLE_SA_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n..."
railway up
```

## Endpoints

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | /health | Status |
| GET | /prospects | Tous les prospects |
| POST | /prospects | Ajouter un prospect |
| PUT | /prospects/:id | Modifier un prospect |
