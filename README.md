# Offline intent detection for Indian languages

A 48.3 MB model that sorts a typed command into one of 60 intents, in English, Hindi, Tamil, Telugu, Kannada,
Malayalam, Bengali and Urdu. It also handles Hindi typed in English letters. It runs entirely in the browser and
keeps working in flight mode after the first visit.

An independent experiment, prompted by the future-work section of the
[SLM360 paper](https://www.360labs.ai/research/slm360-paper). Not affiliated with 360 Labs. Built with Claude Code.

## Results

MASSIVE test split, 2,974 sentences per language, measured on the shipped int8 model:

| Language | Accuracy |
|---|---|
| English | 88.0% |
| Malayalam | 86.4% |
| Hindi | 86.3% |
| Bengali | 85.2% |
| Urdu | 84.9% |
| Telugu | 84.4% |
| Kannada | 84.3% |
| Tamil | 84.2% |
| **Average** | **85.5%** |

The test split was scored twice: once for a first version, and once for this one after Hinglish and "not a command"
were added. The first version averaged 85.8%. The choice between versions did not use these scores.

Small hand-written checks, not benchmarks and not reviewed by native speakers: Hinglish 40 of 41, Gujarati (not in the
training data) 28 of 30, unrelated text answered with "not a command" or "not sure" 24 of 42.

## Size

| Part | MB |
|---|---|
| Model, int8 ONNX | 45.7 |
| Tokenizer | 2.6 |
| Browser runtime and page | 15 |
| **First visit** | **63.1** |

## How it works

1. Start from [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small).
2. Trim its vocabulary from 250,002 to 60,984 pieces, keeping English and Indian scripts. Most of the original size is
   the embedding table, so this is where the saving comes from.
3. Fine-tune all 12 layers on MASSIVE, with the embeddings frozen, plus Hinglish and "not a command" text.
4. Quantise to int8 and run with ONNX Runtime Web in a Web Worker. A service worker saves everything for offline use.

Hinglish training text was made by converting the Hindi sentences to English letters with varied spellings
(`training/hinglish.py`).

## Known limits

- About one command in seven is classified wrongly.
- Everyday statements in Indian languages are often labelled "Small talk" instead of "Not a command".
- It returns the intent only. It does not extract details such as times or names.
- It has been tested in desktop Chrome and Firefox, not yet on a physical phone.

## Run it

The built page is in `docs/`. To rebuild it: `cd web && npm install && npm run build`.
Training ran on a free Kaggle T4: `training/train_kernel.py`.

## Credits

- [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small) (MIT)
- [MASSIVE](https://github.com/alexa/massive) by Amazon (CC BY 4.0)
- [CLINC150](https://github.com/clinc/oos-eval) (CC BY 3.0) and Wikipedia sentences (CC BY-SA), for "not a command"
