require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { google } = require('googleapis');

const app = express();
app.use(cors());
app.use(express.json());

// ================================================================
// CONFIG
// ================================================================
const PORT = process.env.PORT || 3000;
const SHEET_ID = process.env.GOOGLE_SHEETS_ID;
const TAB = 'prospects_crm';

const COLS = [
  'id', 'nom', 'entreprise', 'email', 'tel', 'service', 'leviers',
  'valeur', 'etape', 'temperature', 'commercial', 'source',
  'ia_score', 'ia_notes', 'dateContact', 'dateRelance',
  'notes', 'perdu', 'cree', 'modifie'
];

// ================================================================
// AUTH — Service Account
// ================================================================
function getSheets() {
  if (!SHEET_ID || SHEET_ID === 'REMPLACER_PAR_TON_SHEET_ID') {
    throw new Error('GOOGLE_SHEETS_ID manquant dans .env');
  }

  // Option 1: Service Account JSON file (local)
  const saPath = require('path').join(__dirname, 'service-account.json');
  if (require('fs').existsSync(saPath)) {
    const auth = new google.auth.GoogleAuth({
      keyFile: saPath,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    return google.sheets({ version: 'v4', auth });
  }

  // Option 2: Full Service Account JSON in env var (Railway/Render)
  const { GOOGLE_SERVICE_ACCOUNT_JSON } = process.env;
  if (GOOGLE_SERVICE_ACCOUNT_JSON) {
    const creds = JSON.parse(GOOGLE_SERVICE_ACCOUNT_JSON);
    const auth = new google.auth.JWT(
      creds.client_email,
      null,
      creds.private_key,
      ['https://www.googleapis.com/auth/spreadsheets']
    );
    return google.sheets({ version: 'v4', auth });
  }

  // Option 3: Service Account email + key in env vars
  const { GOOGLE_SA_EMAIL, GOOGLE_SA_PRIVATE_KEY } = process.env;
  if (GOOGLE_SA_EMAIL && GOOGLE_SA_PRIVATE_KEY) {
    const auth = new google.auth.JWT(
      GOOGLE_SA_EMAIL,
      null,
      GOOGLE_SA_PRIVATE_KEY.replace(/\\n/g, '\n'),
      ['https://www.googleapis.com/auth/spreadsheets']
    );
    return google.sheets({ version: 'v4', auth });
  }

  // Option 3: API Key (read-only)
  const { GOOGLE_API_KEY } = process.env;
  if (GOOGLE_API_KEY) {
    return google.sheets({ version: 'v4', auth: GOOGLE_API_KEY });
  }

  throw new Error(
    'Auth manquante. Choisis une option :\n' +
    '  A) Placer service-account.json dans crm-api/\n' +
    '  B) Ajouter GOOGLE_SA_EMAIL + GOOGLE_SA_PRIVATE_KEY dans .env\n' +
    '  C) Ajouter GOOGLE_API_KEY dans .env (lecture seule)'
  );
}

let sheets;
try {
  sheets = getSheets();
  console.log('✅ Auth Google Sheets OK');
} catch (e) {
  console.error(`\n❌ ${e.message}\n`);
  process.exit(1);
}

// ================================================================
// HELPERS
// ================================================================
async function readAll() {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A:T`,
  });
  const rows = res.data.values || [];
  if (rows.length < 2) return [];

  const headers = rows[0];
  return rows.slice(1).map((row, idx) => {
    const obj = { _row: idx + 2 };
    headers.forEach((h, i) => { obj[h] = row[i] || ''; });
    return obj;
  });
}

async function appendRow(data) {
  const row = COLS.map(c => data[c] != null ? String(data[c]) : '');
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A:T`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [row] },
  });
  return data;
}

async function updateRow(id, updates) {
  const all = await readAll();
  const match = all.find(r => r.id === id);
  if (!match) return null;

  const merged = {};
  COLS.forEach(c => { merged[c] = updates[c] !== undefined ? String(updates[c]) : match[c] || ''; });
  merged.modifie = new Date().toISOString().slice(0, 10);

  const row = COLS.map(c => merged[c]);
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A${match._row}:T${match._row}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [row] },
  });
  return merged;
}

// ================================================================
// ROUTES
// ================================================================
app.get('/health', (req, res) => {
  res.json({ status: 'ok', sheet: SHEET_ID, tab: TAB, uptime: process.uptime() });
});

app.get('/prospects', async (req, res) => {
  try {
    const prospects = await readAll();
    console.log(`📤 GET /prospects → ${prospects.length}`);
    res.json({ status: 'ok', count: prospects.length, prospects });
  } catch (e) {
    console.error('❌ GET /prospects :', e.message);
    res.status(500).json({ status: 'error', message: e.message });
  }
});

app.post('/prospects', async (req, res) => {
  try {
    const data = req.body;
    if (!data.id) data.id = 'crm-' + Date.now().toString(36);
    if (!data.cree) data.cree = new Date().toISOString().slice(0, 10);
    if (!data.modifie) data.modifie = data.cree;
    const result = await appendRow(data);
    console.log(`📥 POST /prospects → ${result.nom} (${result.entreprise})`);
    res.status(201).json({ status: 'ok', prospect: result });
  } catch (e) {
    console.error('❌ POST /prospects :', e.message);
    res.status(500).json({ status: 'error', message: e.message });
  }
});

app.put('/prospects/:id', async (req, res) => {
  try {
    const result = await updateRow(req.params.id, req.body);
    if (!result) {
      return res.status(404).json({ status: 'error', message: `Prospect ${req.params.id} introuvable` });
    }
    console.log(`📝 PUT /prospects/${req.params.id}`);
    res.json({ status: 'ok', prospect: result });
  } catch (e) {
    console.error(`❌ PUT /prospects/${req.params.id} :`, e.message);
    res.status(500).json({ status: 'error', message: e.message });
  }
});

// ================================================================
// START
// ================================================================
app.listen(PORT, () => {
  console.log('═══════════════════════════════════════');
  console.log('  CRM AdQuality API — Google Sheets');
  console.log('═══════════════════════════════════════');
  console.log(`\n  🚀 http://localhost:${PORT}`);
  console.log(`  📊 Sheet : ${SHEET_ID}`);
  console.log(`\n  GET  /prospects      → lire`);
  console.log(`  POST /prospects      → ajouter`);
  console.log(`  PUT  /prospects/:id  → modifier`);
  console.log(`  GET  /health         → status\n`);
});
