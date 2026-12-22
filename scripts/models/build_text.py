"""Packs the text models for public/models/text. Nothing is retrained.

  python build_text.py writer gemma3-qat-1b.gguf     (after requantising, see below)
  python build_text.py pairs FOLDER es fr de ...     (FOLDER holds esen/, enes/ ... )

writer: Google's gemma-3-1b-it-qat-q4_0 weights. The published file keeps its word table as
16-bit numbers (1 GB). `llama-quantize --token-embedding-type q4_0 IN OUT Q4_0` stores that
table as 4-bit numbers too, like the rest, which gives 569 MB. The tokenizer entries are taken
from the regular gemma-3-1b-it GGUF, because the QAT file does not mark its control words. Its
`gemma3.attention.sliding_window` says 1024, but this size of Gemma was trained with 512: set it
to 512 (gguf-py's gguf_set_metadata.py), or every prompt over 512 tokens gives nonsense.

pairs: Mozilla's Firefox Translations models, listed in
storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json
"""
import gzip, hashlib, json, os, sys

OUT = os.path.join(os.path.dirname(__file__), "../../public/models/text")
PART = 20_000_000
MANIFEST = os.path.join(OUT, "manifest.json")


def save(name, data, **extra):
    manifest = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {}
    parts = []
    for i in range(0, len(data), PART):
        piece = data[i : i + PART]
        digest = hashlib.sha256(piece).hexdigest()
        file = f"{name}-{i // PART}-{digest[:8]}.bin"
        open(os.path.join(OUT, file), "wb").write(piece)
        parts.append({"file": file, "bytes": len(piece), "sha256": digest})
    manifest[name] = {"bytes": len(data), "parts": parts, **extra}
    json.dump(dict(sorted(manifest.items())), open(MANIFEST, "w"), indent=1)
    print(name, len(data) // 10**6, "MB")


if sys.argv[1] == "writer":
    save("writer", open(sys.argv[2], "rb").read())
else:
    for language in sys.argv[3:]:
        for pair in (language + "en", "en" + language):
            folder = os.path.join(sys.argv[2], pair)
            files, body = [], b""
            for name in ("model", "lexicalShortlist", "vocab", "srcVocab", "trgVocab"):
                path = os.path.join(folder, name)
                if os.path.exists(path):
                    data = open(path, "rb").read()
                    files.append([name, len(body), len(data)])
                    body += data
            save(pair, gzip.compress(body, 9, mtime=0), files=files)
