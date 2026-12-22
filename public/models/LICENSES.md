# AI models in this folder

Every model runs in the visitor's browser. They were made smaller with
`scripts/models/build.py` (weights stored as 8-bit numbers) and split into parts
of 20 MB. Nothing else about them was changed, except that the two Real-ESRGAN
networks combine the authors' "general" and "denoise" weights as the authors describe,
and that LaMa's Fourier transform is written as an equal matrix product.

| Files | Model | Used for | Licence | Source |
| --- | --- | --- | --- | --- |
| `cutout-*` | IS-Net general use (DIS), Xuebin Qin et al. | Background Remover | Apache-2.0 | github.com/xuebinqin/DIS, ONNX from github.com/danielgatis/rembg releases |
| `body-*` | U-2-Net human segmentation, Xuebin Qin et al. | Background Remover, photos of people | Apache-2.0 | github.com/xuebinqin/U-2-Net, ONNX from github.com/danielgatis/rembg releases |
| `people-*` | YOLOX-nano, Megvii | Background Remover, telling whether there is a person | Apache-2.0 | github.com/Megvii-BaseDetection/YOLOX releases |
| `damage-*` | Scratch detection from "Bringing Old Photos Back to Life", Microsoft | Restoration, finding cracks and spots | MIT | github.com/microsoft/Bringing-Old-Photos-Back-to-Life releases |
| `repair-*` | LaMa (big-lama), Samsung Research, Roman Suvorov et al. | Restoration, rebuilding damaged parts | Apache-2.0 | github.com/advimman/lama, weights from github.com/Sanster/models releases |
| `grain-*` | SCUNet `color_real_psnr`, Kai Zhang et al. | Restoration, reducing grain | Apache-2.0 | github.com/cszn/SCUNet, weights from github.com/cszn/KAIR releases |
| `faces-*` | YuNet, Shiqi Yu et al. | Restoration, finding faces so that they are treated with care | BSD-3-Clause | github.com/ShiqiYu/libfacedetection.train |
| `clean-*`, `upscale-*` | Real-ESRGAN `realesr-general-x4v3`, Xintao Wang et al. | Enhancer, Restoration (sharpness), Upscaler | BSD-3-Clause | github.com/xinntao/Real-ESRGAN releases |
| `eraser-*` | MI-GAN 512, Picsart AI Research | Object Remover | MIT | github.com/Picsart-AI-Research/MI-GAN |
| `speech-*` | Whisper base, OpenAI | Speech to text and translation | MIT | github.com/openai/whisper, ONNX from github.com/k2-fsa/sherpa-onnx releases |
| `voice-*` | Silero VAD, Silero Team | Finding speech and pauses | MIT | github.com/snakers4/silero-vad |
| `meaning-*` | all-MiniLM-L6-v2, sentence-transformers | Comparing sentences | Apache-2.0 | huggingface.co/sentence-transformers/all-MiniLM-L6-v2 |
| `reader-*` | DistilBERT base uncased, distilled SQuAD, Hugging Face | Finding answers in a transcript | Apache-2.0 | huggingface.co/distilbert/distilbert-base-uncased-distilled-squad |
| `words.txt` | BERT uncased vocabulary, Google | Reading text for the last two | Apache-2.0 | github.com/google-research/bert |

The runtime is ONNX Runtime Web (MIT, Microsoft). Video files are read and
written with Mediabunny (MPL-2.0, Vanilagy), used unmodified.

## Text models, in `text/`

These run with llama.cpp and Bergamot instead, and were packed with
`scripts/models/build_text.py`.

| Files | Model | Used for | Licence | Source |
| --- | --- | --- | --- | --- |
| `writer-*` | Gemma 3 1B instruction-tuned, QAT 4-bit, Google | Summarizer, Writing, Proofreading, Explain | Gemma Terms of Use, commercial use allowed | hub.docker.com/r/ai/gemma3-qat (tag 1B-Q4_K_M), originally huggingface.co/google/gemma-3-1b-it-qat-q4_0-gguf |
| `esen-*`, `enes-*` and the other pairs | Firefox Translations models, Mozilla | Translator, and other languages in Summarizer and Writing | MPL-2.0 | github.com/mozilla/translations, files from its public model storage |

Gemma is open-weight, not open source: its terms include a list of prohibited uses
that also binds the people who use or redistribute it.

- Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms.
  A copy is in `text/GEMMA_TERMS.txt`. The prohibited uses are at ai.google.dev/gemma/prohibited_use_policy.
- **Modified files:** the `writer-*` files were changed from Google's release. The word table was stored
  as 4-bit instead of 16-bit numbers, the tokenizer entries and the size of
  the attention window (512) were taken from the regular Gemma 3 1B file,
  and the result was split into parts.
- The Firefox Translations models are unmodified apart from being packed together. Their source is at the address above.

The programs that run them, all unmodified: wllama with llama.cpp (MIT, Xuan Son Nguyen and the
ggml authors), Bergamot Translator (MPL-2.0, github.com/browsermt/bergamot-translator), Harper for
the proofreading rules (Apache-2.0, Automattic, github.com/Automattic/harper) and Efficient Language
Detector (Apache-2.0, Nito T.M., github.com/nitotm/efficient-language-detector-js).

## Notices

- Real-ESRGAN: Copyright (c) 2021, Xintao Wang. All rights reserved.
- YuNet: Copyright (c) 2022-2026, Shiqi Yu. All rights reserved.
- Bringing Old Photos Back to Life: Copyright (c) Microsoft Corporation.
- Whisper: Copyright (c) 2022 OpenAI.
- MI-GAN: Copyright (c) 2024 Picsart AI Research (PAIR).
- Silero VAD: Copyright (c) 2020-present Silero Team.

### MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

### BSD 3-Clause License

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

### Apache License 2.0

https://www.apache.org/licenses/LICENSE-2.0
