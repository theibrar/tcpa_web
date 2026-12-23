require('dotenv').config();
const express = require('express');
const path = require('path');
const axios = require('axios');
const rateLimit = require('express-rate-limit');

const app = express();
app.set('trust proxy', 1); // we're behind nginx
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const TWO_CAPTCHA_KEY = process.env.TWO_CAPTCHA_KEY;
const SITEKEY         = process.env.TURNSTILE_SITEKEY || '0x4AAAAAAG7NjXsr3vIooC65';
const PAGE_URL        = process.env.PAGE_URL        || 'https://tcpa.tools/';
const TCPA_API_KEY    = process.env.TCPA_API_KEY    || 'cbee2905-8e42-4548-875a-392a28c0404e';
const API_URL         = 'https://tcpa-tools.azurewebsites.net/api/v2/Search/public/phone';
const PORT            = process.env.PORT || 3000;

if (!TWO_CAPTCHA_KEY) {
  console.error('FATAL: TWO_CAPTCHA_KEY is not set in .env');
  process.exit(1);
}

// Simple per-IP rate limit so nobody drains your 2Captcha balance
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30,                    // 30 searches per IP per 15 min
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, slow down.' },
});

async function solveTurnstile() {
  const inRes = await axios.post('https://2captcha.com/in.php', null, {
    params: {
      key: TWO_CAPTCHA_KEY,
      method: 'turnstile',
      sitekey: SITEKEY,
      pageurl: PAGE_URL,
      json: 1,
    },
    timeout: 30000,
  });

  const data = inRes.data;
  if (data.status !== 1) {
    throw new Error(`2Captcha in.php rejected: ${data.request}`);
  }
  const taskId = data.request;

  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const res = await axios.get('https://2captcha.com/res.php', {
      params: { key: TWO_CAPTCHA_KEY, action: 'get', id: taskId, json: 1 },
      timeout: 15000,
    });
    if (res.data.status === 1) return res.data.request;
    if (res.data.request !== 'CAPCHA_NOT_READY') {
      throw new Error(`2Captcha solve failed: ${res.data.request}`);
    }
  }
  throw new Error('2Captcha timeout after 5 minutes');
}

app.get('/healthz', (_req, res) => res.json({ ok: true }));

app.post('/api/search', limiter, async (req, res) => {
  const raw = String((req.body || {}).phone || '');
  const phone = raw.replace(/\D/g, '');
  if (phone.length !== 10) {
    return res.status(400).json({ error: 'Enter a 10-digit US phone number' });
  }

  try {
    const token = await solveTurnstile();

    const response = await axios.post(
      API_URL,
      { phoneNumber: Number(phone) },
      {
        headers: {
          apikey: TCPA_API_KEY,
          'x-captcha-token': token,
          Origin: 'https://tcpa.tools',
          Referer: 'https://tcpa.tools/',
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) ' +
            'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 ' +
            'Mobile/15E148 Safari/604.1',
        },
        timeout: 30000,
      }
    );

    return res.json(response.data);
  } catch (err) {
    const status = err.response?.status || 500;
    const detail = err.response?.data || err.message;
    return res.status(status).json({ error: 'Lookup failed', detail });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`tcpa-web listening on http://0.0.0.0:${PORT}`);
});
