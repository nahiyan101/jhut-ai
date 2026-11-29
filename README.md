# Jhut AI

Camera + AI that sorts garment waste (ঝুট) by fabric and colour, so the same waste sells for up to 2.5× more and stays in local recycling.
Team Phantom Troupe · International AI Builders Congress 2026 · ClimateSphere AI (Circular Future).

## Pages
| Tab | What it shows | Rubric |
|---|---|---|
| Home | Problem, price gap, how it works, ecosystem | Innovation, Impact |
| Scan station | Live camera, scrap detection box, colour + fabric model, bin in Bangla, low-confidence check, one-tap correction | Technical |
| Batch | Ledger, daily Bangla summary, Batch Passport with a working QR code | Business, Impact |
| Marketplace | Passport lots with AI suggested price | Business |
| Impact | CO₂ / water / income, one-yard-one-year and national calculator | Impact |
| Business | Pricing, yard ROI calculator, competitors, go-to-market, team + NRB, the ask | Business, Scalability |
| AI & ethics | Architecture, accuracy + confusion matrix from `model/metrics.json`, dataset, Responsible AI | Technical, Ethics |

## Deploy on GitHub Pages (5 minutes)
1. Create a new public repo, e.g. `jhut-ai`.
2. Upload everything in this folder (keep the folder structure, include `.nojekyll`).
3. Repo **Settings → Pages → Source: Deploy from a branch → main / root → Save**.
4. After a minute the site is live at `https://<username>.github.io/jhut-ai/`.

The live camera needs HTTPS, which GitHub Pages gives you. Opening `index.html` straight from your computer works too, but the camera and model loading need a server (`python -m http.server` in this folder, then open `http://localhost:8000`).

## Add the trained model
See `model/README.md`. Until then the site runs in demo mode and says so.

## Before the pitch: things to replace
- `js/engine.js` → `J.CO2_PER_KG`, `J.WATER_L_PER_KG`: placeholder climate factors. Put sourced figures in and set `J.FACTORS_SOURCED = true`.
- `js/engine.js` → `J.BINS[..].p` and `J.MIXED_PRICE`: indicative prices; update with prices from trader visits.
- `index.html` → Business tab: NRB collaborator name, pricing after validation, the ask.
- Marketplace listings and the price trend are clearly marked as samples.

## Tech
Plain HTML/CSS/JS, no build step. TensorFlow.js / tfjs-tflite load from a CDN only when model files exist. QR codes: qrcodejs. Data stays in the browser (localStorage); the passport carries its data inside its link.
