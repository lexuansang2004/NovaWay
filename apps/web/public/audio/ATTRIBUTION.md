# NovaWay fixed bilingual greeting

Synthetic speech generated locally from the exact two public greeting sentences in `journey-welcome.json`. No user recording, voice cloning or cloud synthesis was used.

- Piper 1.8.0 by the Open Home Foundation / Michael Hansen and contributors (GPL-3.0 engine, used only as an external authoring tool; no engine/model is included in this app): https://github.com/OHF-Voice/piper1-gpl
- Voice repository by Michael Hansen and contributors, repository label MIT: https://huggingface.co/rhasspy/piper-voices
- Vietnamese vais1000 medium model: https://huggingface.co/rhasspy/piper-voices/blob/main/vi/vi_VN/vais1000/medium/MODEL_CARD . Card lists VAIS-1000 Vietnamese Speech Synthesis Corpus, dataset CC BY 4.0: https://creativecommons.org/licenses/by/4.0/ . Model fine-tuned from the lessac medium voice.
- English ljspeech medium model: https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD . Card lists the public-domain LJ Speech dataset by Keith Ito and Linda Johnson: https://keithito.com/LJ-Speech-Dataset/ . Trained model contributed through the Piper voices repository.

Only the combined PCM WAV and this provenance are shipped. The English sentence follows the Vietnamese sentence with a 0.5-second silence. See JSON for the pinned model revision and segment checksums. Asset processing: local model inference and concatenation; the runtime only plays the resulting file. These attributions describe the source records, not a legal conclusion about every upstream right.

Nano v13 · Vietnamese synthetic voice (HoaiMyNeural). The welcome and farewell use the NovaWay demonstration recordings. The backend distributes a fixed vocabulary for local playback.
