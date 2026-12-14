# Jhut AI

**AI-powered sorting, grading and traceability for garment cutting waste (jhut), running on a phone camera.**

🔗 **Live demo:** https://nahiyan101.github.io/jhut-ai/

---

## Overview

Garment factories in Bangladesh produce a large stream of cutting waste, known locally as **jhut**: offcuts, edges and strips left after fabric is cut into pattern pieces. Most of it is sold mixed at a low price (around $235/tonne), while cleanly sorted grades such as white cotton sell for much more (around $600/tonne). Manual sorting is inconsistent and leaves no record of what a batch contains.

Jhut AI turns an ordinary phone into a sorting and grading station:

1. **Sort:** the camera detects each scrap, reads its colour and identifies the fabric type, then shows a one-line instruction in Bangla (e.g. *Bin 1 → RFD · White · Grade A*).
2. **Grade:** fabric, colour and colour purity are converted into a standard grade (A/B/C) and one of six bins. Low-confidence results (under 60%) are flagged for manual checking.
3. **Certify:** each batch gets a **Batch Passport** with a QR code showing its composition, grades and human corrections.
4. **Trade:** graded lots can be listed on a marketplace with a suggested price.

## Features

- Live camera scanning with automatic scrap detection and scan-when-still
- On-device fabric classification (no server, works offline once loaded)
- Colour analysis with purity-based grading and print detection
- Explainable decisions: top-3 predictions, confidence bars and a plain-language reason
- One-tap correction by the worker, logged as future training data
- Batch ledger, weight by bin and a daily summary in Bangla
- Batch Passport with a scannable QR code and a public passport page
- Marketplace view, impact estimates and an ROI calculator

## AI model

| | |
|---|---|
| Architecture | EfficientNetB0 (ImageNet pre-trained), fine-tuned |
| Format | TensorFlow Lite, dynamic-range quantised, 4.6 MB, input `1×224×224×3` (raw 0–255 RGB) |
| Runtime | [LiteRT.js](https://www.npmjs.com/package/@litertjs/core) (WebAssembly), in the browser, ~0.2 s per image |
| Dataset | [Kaggle: fabric classification](https://www.kaggle.com/datasets/fabricclassbd/fabric-classification) (Mobile-Captured Fabric Dataset, 3,354 factory phone photos) |
| Classes | canvas, corduroy, denim, fleece, RFD (ready for dyeing), twill |
| Data cleaning | 106 exact/near-duplicate images removed before splitting |
| Split | 2,389 train / 512 validation / 513 test (stratified) |
| Training | Head training, then fine-tuning of the top layers; flips, rotation, zoom, brightness and contrast augmentation; class weights |

### Results (513 held-out test images)

| Metric | Value |
|---|---|
| **Accuracy** | **97.66%** |
| Macro F1 | 97.73% |

| Class | Precision | Recall | F1 |
|---|---|---|---|
| Canvas | 95.6% | 100.0% | 97.7% |
| Corduroy | 100.0% | 97.6% | 98.8% |
| Denim | 100.0% | 97.1% | 98.6% |
| Fleece | 100.0% | 95.5% | 97.7% |
| RFD | 92.9% | 100.0% | 96.3% |
| Twill | 98.9% | 95.8% | 97.3% |

The confusion matrix and training curves are in `pitch-assets/`, and the full metrics in `model/metrics.json`.

### Limitations

- Test images come from the same factory dataset; accuracy on real, smaller and dirtier waste scraps is expected to be lower.
- Most errors are other fabrics predicted as RFD. The colour check and the low-confidence threshold reduce their impact.
- Knit fabrics (e.g. T-shirt jersey) are not in the training data.
- A camera identifies fabric structure and colour, not fibre composition; blends cannot be confirmed without spectral sensing.
- The dataset licence is listed as unknown, so the current model is intended for research and prototyping.

## Bins and grading

| Bin | Group | Example price (Tk/kg) |
|---|---|---|
| 1 | White and undyed cotton (incl. RFD) | 73 |
| 2 | Dark cotton | 46 |
| 3 | Denim | 48 |
| 4 | Coloured cotton | 52 |
| 5 | Fleece / synthetic | 26 |
| 6 | Mixed / print | 22 |

Grade A: colour purity ≥ 85% · Grade B: ≥ 62% · Grade C: mixed or printed. Prices are indicative examples (mixed jhut ≈ Tk 29/kg) and can be changed in `js/engine.js`.

## Tech stack

- Plain HTML, CSS and JavaScript (no framework, no build step)
- LiteRT.js for on-device inference
- Canvas-based colour analysis and scrap detection
- [qrcodejs](https://github.com/davidshimjs/qrcodejs) for passport QR codes
- Browser `localStorage` for the ledger; each passport carries its data inside its link
- Hosted on GitHub Pages

## Project structure

```
index.html            App pages: Home, Scan station, Batch, Marketplace, Impact, Business, AI & ethics
passport.html         Public Batch Passport page (opened from the QR code)
css/style.css         Styles
js/engine.js          Colour analysis, scrap detection, bins, grading, prices, impact factors
js/model.js           Model loading and inference (LiteRT.js)
js/app.js             Scan station, camera, ledger, passport, marketplace, calculators
model/                model.tflite, labels.json, metrics.json
notebook/             Training notebook (Kaggle)
pitch-assets/         confusion_matrix.png, training_curves.png
```

## Getting started

**Online:** open https://nahiyan101.github.io/jhut-ai/ in Chrome or Edge. The badge in the top-right corner shows **"Model: live (LiteRT)"** once the model has loaded.

**Locally:**

```bash
git clone https://github.com/nahiyan101/jhut-ai.git
cd jhut-ai
python -m http.server 8000
```

Then open `http://localhost:8000`. Opening `index.html` directly from the file system will not load the model or the camera; the live camera also requires HTTPS or `localhost`.

## Training your own model

1. On Kaggle, create a new notebook and import `notebook/jhut_ai_fabric_training.ipynb`.
2. Add the [fabric classification dataset](https://www.kaggle.com/datasets/fabricclassbd/fabric-classification) as input.
3. Set the accelerator to **GPU T4 ×2** and turn **Internet on**.
4. Run all cells (about 30 minutes) and download `jhut_model.zip` from the output.
5. Replace `model/model.tflite`, `model/labels.json` and `model/metrics.json`.

The notebook exports the model with a fixed batch size of one, which the browser runtime requires.

## Configuration

In `js/engine.js`:

- `BINS[..].p`, `MIXED_PRICE`: prices per bin and for mixed waste
- `CO2_PER_KG`, `WATER_L_PER_KG`: impact factors (currently placeholders; set `FACTORS_SOURCED = true` once replaced with sourced values)
- `LOW_CONF`: confidence threshold for manual checking (default `0.6`)

## Privacy

Images are processed on the device and are never uploaded. The camera is meant to frame fabric only. No accounts or server are involved; scan history stays in the browser.

## Roadmap

- Validation on real jhut-yard scraps and a self-collected dataset
- Knit fabric class
- Low-cost near-infrared sensing for fibre composition
- Multi-scrap (whole-table) scanning
- Verifiable passports and a live price index from completed trades

## Notes

This is a working prototype: prices are indicative, the scale weight is simulated, marketplace listings are sample data, and impact factors are placeholders.

## Contributors

Ayat Hossain Mridha · Nahiyan Noor · Rahat Hossain · Sazid Islam · Bashar
