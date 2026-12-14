# Jhut AI

**A phone-camera grading and certification system for Bangladesh's garment waste (jhut).**

Team Phantom Troupe · International AI Builders Congress 2026 · ClimateSphere AI, challenge: *Circular Future*

🔗 **Live demo:** https://nahiyan101.github.io/jhut-ai/

---

## What it does

Bangladesh's garment factories produce a large stream of cutting waste called **jhut**. Most of it is sold mixed at around **$235/tonne**, while sorted white cotton sells for around **$600/tonne**. Hand sorting cannot make grades consistent and leaves no record, so most jhut still sells at the lowest price.

Jhut AI turns a phone into a grading station:

1. **Sort:** the camera finds each scrap, reads its colour and identifies the fabric, then gives a one-line instruction in Bangla (e.g. *Bin 1 → RFD · White · Grade A*).
2. **Grade:** fabric, colour and colour purity become a standard grade (A/B/C) and one of six bins. Unsure scraps (under 60% confidence) go to a person.
3. **Certify:** every batch gets a **Batch Passport** with a QR code: composition, grades, human corrections, climate estimate.
4. **Trade:** graded lots are listed on a marketplace with an AI-suggested price.

## AI model

| | |
|---|---|
| Model | EfficientNetB0 (ImageNet), fine-tuned, exported to TFLite (4.6 MB) |
| Runtime | Runs in the browser with LiteRT.js, offline, ~0.2 s per scrap |
| Dataset | [Kaggle: fabric classification](https://www.kaggle.com/datasets/fabricclassbd/fabric-classification) (3,354 factory phone photos) |
| Classes | canvas, corduroy, denim, fleece, RFD (ready for dyeing), twill |
| Cleaning | 106 duplicates removed before the train/val/test split (2,389 / 512 / 513) |
| **Test accuracy** | **97.66%** (macro F1 97.73%) on 513 unseen images |

Per-class results, the confusion matrix and training curves are in `model/metrics.json` and `pitch-assets/`. The full training pipeline is in `notebook/jhut_ai_fabric_training.ipynb`.

**Known limits:** test images come from the same factory dataset, so accuracy on real yard scraps will be lower (validation is next); knit fabrics are not covered yet; a camera cannot confirm fibre blends (near-infrared planned for phase 2).

## Website pages

| Page | What it shows |
|---|---|
| Home | Problem, price gap, how it works, factory-to-brand ecosystem |
| Scan station | Live camera, scrap detection, fabric + colour, Bangla bin instruction, confidence, one-tap correction |
| Batch | Ledger, weight by bin, extra income vs mixed, daily Bangla summary, Batch Passport with QR |
| Marketplace | Graded lots with AI-suggested price (sample listings) |
| Impact | CO₂ and water estimates, yard and national calculators |
| Business | Pricing, ROI calculator, competitors, go-to-market, team, the ask |
| AI & ethics | Architecture, accuracy, confusion matrix, dataset, Responsible AI |

## Business model

- **Station subscription:** Tk 4,000 per station per month (free 4-week pilot first)
- **Batch Passport:** Tk 50 per passport, paid by recyclers, factories, exporters
- **Marketplace:** 2% commission on graded lots

Example: a yard sorting 300 kg/day that moves 35% of it from Tk 29/kg (mixed) to ~Tk 55/kg (sorted) earns about **Tk 68,000 more per month**, against a Tk 4,000 fee. *Prices and uplift are indicative and will be validated in pilots.*

## Repository structure

```
index.html            Main website (all pages)
passport.html         Public passport page opened by the QR code
css/style.css         Design
js/engine.js          Colour analysis, scrap detection, bins, grades, prices, climate factors
js/model.js           Loads and runs the model in the browser (LiteRT.js)
js/app.js             Scan station, camera, ledger, passport, marketplace, calculators
model/                model.tflite, labels.json, metrics.json
notebook/             Kaggle training notebook
pitch-assets/         confusion_matrix.png, training_curves.png
```

## Run it

- **Online:** open https://nahiyan101.github.io/jhut-ai/ (Chrome or Edge). The top-right badge shows **"Model: live (LiteRT)"** when the model is loaded.
- **Locally:** in this folder run `python -m http.server 8000`, then open `http://localhost:8000`. Opening `index.html` directly will not load the model or the camera.

## Retrain the model

1. Kaggle → New Notebook → Import `notebook/jhut_ai_fabric_training.ipynb`
2. Add the dataset above as input; Accelerator **GPU T4 ×2**, Internet **On**
3. Run All (~30 min) and download `jhut_model.zip`
4. Replace `model/model.tflite`, `labels.json` and `metrics.json`, then push

## Before the final pitch

- Replace placeholder climate factors in `js/engine.js` (`CO2_PER_KG`, `WATER_L_PER_KG`) with sourced figures and set `FACTORS_SOURCED = true`
- Update indicative prices (`BINS`, `MIXED_PRICE`) with prices from trader visits

## Team

Ayat Hossain Mridha · Nahiyan Noor · Rahat Hossain · Sazid Islam · NRB collaborator: Bashar

## Notes

Prototype: prices are indicative, the scale weight is simulated, marketplace listings are samples, and climate factors are placeholders until sourced. No server is used; data stays in the browser, and each passport carries its data inside its link. The dataset licence is listed as unknown on Kaggle, so the current model is for research and prototype use.
