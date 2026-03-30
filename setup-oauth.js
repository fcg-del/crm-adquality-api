#!/usr/bin/env node
/**
 * setup-oauth.js — Génère les tokens OAuth2 Google pour .env
 *
 * Prérequis :
 *   1. console.cloud.google.com → ton projet
 *   2. Activer Google Sheets API
 *   3. Identifiants → Créer → ID client OAuth 2.0 → Application de bureau
 *   4. Télécharger le JSON → sauvegarder comme oauth_client.json ici
 *   5. node setup-oauth.js
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { google } = require('googleapis');

const CLIENT_PATH = path.join(__dirname, 'oauth_client.json');
const ENV_PATH = path.join(__dirname, '.env');
const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

async function main() {
  console.log('═══════════════════════════════════════');
  console.log('  Setup OAuth2 — Google Sheets API');
  console.log('═══════════════════════════════════════\n');

  // Check for oauth_client.json
  if (!fs.existsSync(CLIENT_PATH)) {
    console.log('❌ oauth_client.json introuvable.\n');
    console.log('📋 Pour le créer :');
    console.log('   1. console.cloud.google.com → ton projet');
    console.log('   2. APIs & Services → Identifiants');
    console.log('   3. Créer → ID client OAuth 2.0 → Application de bureau');
    console.log('   4. Télécharger le JSON');
    console.log(`   5. Sauvegarder ici : ${CLIENT_PATH}\n`);
    process.exit(1);
  }

  const creds = JSON.parse(fs.readFileSync(CLIENT_PATH, 'utf8'));
  const { client_id, client_secret, redirect_uris } = creds.installed || creds.web || {};
  if (!client_id) { console.log('❌ Format oauth_client.json invalide.'); process.exit(1); }

  const redirectUri = redirect_uris?.[0] || 'urn:ietf:wg:oauth:2.0:oob';
  const oauth2 = new google.auth.OAuth2(client_id, client_secret, redirectUri);
  const url = oauth2.generateAuthUrl({ access_type: 'offline', scope: SCOPES, prompt: 'consent' });

  console.log('🔗 Ouvre cette URL dans ton navigateur :\n');
  console.log(`   ${url}\n`);

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const code = await new Promise(resolve => rl.question('Colle le code ici : ', resolve));
  rl.close();

  try {
    const { tokens } = await oauth2.getToken(code.trim());

    // Write to .env
    let envContent = '';
    if (fs.existsSync(ENV_PATH)) {
      envContent = fs.readFileSync(ENV_PATH, 'utf8');
    }

    // Update or add each key
    const updates = {
      GOOGLE_CLIENT_ID: client_id,
      GOOGLE_CLIENT_SECRET: client_secret,
      GOOGLE_REFRESH_TOKEN: tokens.refresh_token || '',
    };

    for (const [key, val] of Object.entries(updates)) {
      const regex = new RegExp(`^${key}=.*$`, 'm');
      if (regex.test(envContent)) {
        envContent = envContent.replace(regex, `${key}=${val}`);
      } else {
        envContent += `\n${key}=${val}`;
      }
    }

    // Ensure GOOGLE_SHEETS_ID placeholder exists
    if (!envContent.includes('GOOGLE_SHEETS_ID')) {
      envContent += '\nGOOGLE_SHEETS_ID=REMPLACER_PAR_TON_SHEET_ID';
    }

    fs.writeFileSync(ENV_PATH, envContent.trim() + '\n');

    console.log(`\n✅ Tokens sauvegardés dans .env`);
    console.log(`   GOOGLE_CLIENT_ID=${client_id.slice(0, 20)}...`);
    console.log(`   GOOGLE_CLIENT_SECRET=***`);
    console.log(`   GOOGLE_REFRESH_TOKEN=${(tokens.refresh_token || '').slice(0, 20)}...`);
    console.log(`\n📋 Prochaine étape :`);
    console.log(`   1. Ouvre le Google Sheet "CRM AdQuality"`);
    console.log(`   2. Copie l'ID depuis l'URL (entre /d/ et /edit)`);
    console.log(`   3. Mets-le dans .env : GOOGLE_SHEETS_ID=ton_id`);
    console.log(`   4. Lance : npm start\n`);
  } catch (e) {
    console.error('\n❌ Erreur :', e.message);
    process.exit(1);
  }
}

main();
