# Put the trained model here

From the Kaggle notebook output (`jhut_model.zip`), copy these files into this folder:

- `model.tflite` (always created) **or** `model.json` + all `*.bin` files (if the TF.js export worked)
- `labels.json`
- `metrics.json`

Push to GitHub. The site detects them on load: the top-right chip changes from "Model: demo mode" to "Model: live", and the AI & ethics page shows your real accuracy and confusion matrix.

`confusion_matrix.png` and `training_curves.png` are for the pitch deck; they don't need to be here.
