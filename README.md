# tcpa-web

Small Express app that exposes a phone-search UI backed by the tcpa.tools public API.
Each lookup solves one Cloudflare Turnstile challenge via 2Captcha and calls the API.

## Requirements

- Node.js 18+
- A 2Captcha API key (https://2captcha.com/enterpage)

## Local setup

```bash
git clone <repo>
cd tcpa-web
npm install
cp .env.example .env
# edit .env and set TWO_CAPTCHA_KEY
npm start
# open http://localhost:3000