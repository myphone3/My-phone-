How Coco was recorded (voice 2 in taste.py, chosen by the owner). Working folder: /tmp/ph.
1. Clone github.com/thewh1teagle/phonikud, copy its `phonikud` package next to these scripts in /tmp/ph/run2; pip: phonikud-onnx piper-onnx soundfile colorlog num2words faster-whisper.
2. From huggingface.co/Phonikud: phonikud-tts-checkpoints (michael.onnx, shaul.onnx, model.config.json) and phonikud-onnx (phonikud-1.0.int8.onnx) into /tmp/ph.
3. `node list.js` lists every line, `final.py` records them all and spot-checks them with a Hebrew transcriber.
Wrong pronunciation: fix it in fixph.py. After re-recording, raise the number in `.mp3?3` in index.html, or TVs keep the old file for a day.
