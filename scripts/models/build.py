"""Rebuilds public/models from the original open-source releases.

Nobody needs this to run the site: the finished files are in the repository.
It documents where they come from and how they were made smaller.

  python3 -m venv venv && venv/bin/pip install torch==2.6.0 transformers==4.49.0 onnx==1.19.0 onnxruntime==1.22.0 numpy
  venv/bin/python scripts/models/build.py SOURCES_FOLDER public/models

SOURCES_FOLDER must hold the files listed in public/models/LICENSES.md.
"""
import hashlib, json, os, sys
import numpy as np, onnx, torch
from onnx import helper as h, numpy_helper as nh, TensorProto as T
from onnxruntime.quantization import QuantType, quantize_dynamic
from torch import nn

SRC, OUT = sys.argv[1:3]
TMP = os.path.join(OUT, "tmp"); os.makedirs(TMP, exist_ok=True)
PART = 20_000_000  # Several hosts refuse single files above 25 MB.
src = lambda name: os.path.join(SRC, name)
tmp = lambda name: os.path.join(TMP, name)


def store_weights_as_int8(model, minimum=4096):
    """8-bit weights on disk, unpacked to floats inside the graph. A quarter of the size, float accuracy in use."""
    graph = model.graph
    weights = {t.name: t for t in graph.initializer}
    uses = {}
    for node in graph.node:
        for position, name in enumerate(node.input): uses.setdefault(name, []).append((node.op_type, position))
    added = []
    for name, tensor in list(weights.items()):
        if tensor.data_type != T.FLOAT or np.prod(tensor.dims) < minimum: continue
        if not all(op in ("Conv", "ConvTranspose", "MatMul", "Gemm") and position == 1 for op, position in uses.get(name, [("", 0)])): continue
        op = uses[name][0][0]
        value = nh.to_array(tensor); axis = {"Conv": 0, "ConvTranspose": 1}.get(op, value.ndim - 1)
        others = tuple(i for i in range(value.ndim) if i != axis)
        scale = np.maximum(np.abs(value).max(axis=others), 1e-8).astype(np.float32) / 127
        packed = np.clip(np.round(value / scale.reshape([-1 if i == axis else 1 for i in range(value.ndim)])), -127, 127).astype(np.int8)
        graph.initializer.remove(tensor)
        graph.initializer.extend([nh.from_array(packed, name + "_i8"), nh.from_array(scale, name + "_s"), nh.from_array(np.zeros(len(scale), np.int8), name + "_z")])
        added.append(h.make_node("DequantizeLinear", [name + "_i8", name + "_s", name + "_z"], [name], axis=axis))
    for node in reversed(added): graph.node.insert(0, node)
    return model


def cutout():  # IS-Net: finds the main subject
    model = onnx.load(src("isnet-general-use.onnx"))
    del model.graph.output[1:]  # The other outputs only help training.
    onnx.save(store_weights_as_int8(model), tmp("cutout.onnx"))


def packed_upgrade(source, target):  # Older files need a newer format before their weights can be packed.
    from onnx import version_converter
    model = onnx.load(src(source)); del model.graph.output[1:]
    known = {t.name for t in model.graph.initializer}
    inputs = [i for i in model.graph.input if i.name not in known]; del model.graph.input[:]; model.graph.input.extend(inputs)
    onnx.save(store_weights_as_int8(version_converter.convert_version(model, 17)), tmp(target + ".onnx"))


def people():
    packed_upgrade("u2net_human_seg.onnx", "body")  # U2-Net trained on people: which pixels are a person, clothes and shoes included
    packed_upgrade("yolox_nano.onnx", "people")  # YOLOX-nano: whether there is a person at all


class Restorer(nn.Module):  # Real-ESRGAN's compact network
    def __init__(self):
        super().__init__()
        self.body = nn.ModuleList([nn.Conv2d(3, 64, 3, 1, 1), nn.PReLU(64)] + [m for _ in range(32) for m in (nn.Conv2d(64, 64, 3, 1, 1), nn.PReLU(64))] + [nn.Conv2d(64, 48, 3, 1, 1)])
    def forward(self, x):
        y = x
        for layer in self.body: y = layer(y)
        y = nn.functional.pixel_shuffle(y, 4)
        y = (y + nn.functional.interpolate(x, scale_factor=4, mode="nearest")).clamp(0, 1)
        return y, nn.functional.avg_pool2d(y, 2), nn.functional.avg_pool2d(y, 4)


def restorer(name, strength):
    a, b = (torch.load(src(f), map_location="cpu")["params"] for f in ("realesr-general-x4v3.pth", "realesr-general-wdn-x4v3.pth"))
    net = Restorer(); net.load_state_dict({k: strength * a[k] + (1 - strength) * b[k] for k in a}); net.eval()
    axes = {n: {2: "h" + n, 3: "w" + n} for n in ("image", "x4", "x2", "x1")}
    torch.onnx.export(net, torch.rand(1, 3, 64, 64), tmp(name + ".onnx"), input_names=["image"], output_names=["x4", "x2", "x1"], dynamic_axes=axes, opset_version=17, dynamo=False)


def eraser():  # MI-GAN: fills a hole from its surroundings
    net = torch.jit.load(src("migan_traced.pt"), map_location="cpu").eval()
    torch.onnx.export(net, torch.rand(1, 4, 512, 512), tmp("eraser-f.onnx"), input_names=["input"], output_names=["output"], opset_version=17, dynamo=False)
    onnx.save(store_weights_as_int8(onnx.load(tmp("eraser-f.onnx"))), tmp("eraser.onnx"))


def speech():  # Whisper base
    folder = "sherpa-onnx-whisper-base/"
    encoder = onnx.load(src(folder + "base-encoder.int8.onnx"))
    onnx.save(store_weights_as_int8(encoder), tmp("speech-encoder.onnx"))
    model = onnx.load(src(folder + "base-decoder.int8.onnx")); g = model.graph
    # The word table is the one large part the release leaves at 106 MB. Pack it to 8 bits, one scale per word,
    # and use the same copy both for reading words in and for scoring words out.
    table = next(t for t in g.initializer if t.name == "textDecoder.token_embedding.weight")
    value = nh.to_array(table); scale = (np.abs(value).max(axis=1) / 127).astype(np.float32)
    packed = np.clip(np.round(value / scale[:, None]), -127, 127).astype(np.int8).T
    g.initializer.extend([nh.from_array(packed, "table_i8"), nh.from_array(scale, "table_scale")])
    def replace(node, *new):
        index = list(g.node).index(node); g.node.remove(node)
        for item in reversed(new): g.node.insert(index, item)
    gather = next(n for n in g.node if n.op_type == "Gather" and n.input[0] == table.name)
    replace(gather,
        h.make_node("Gather", ["table_i8", "tokens"], ["in_q"], axis=1), h.make_node("Transpose", ["in_q"], ["in_t"], perm=[1, 2, 0]),
        h.make_node("Cast", ["in_t"], ["in_f"], to=T.FLOAT), h.make_node("Gather", ["table_scale", "tokens"], ["in_s"], axis=0),
        h.make_node("Constant", [], ["last"], value=nh.from_array(np.array([-1]))), h.make_node("Unsqueeze", ["in_s", "last"], ["in_s1"]),
        h.make_node("Mul", ["in_f", "in_s1"], [gather.output[0]]))
    alias = next(n for n in g.node if n.op_type == "Identity" and n.input[0] == table.name)
    # Scores are computed sideways: table x transposed state, then transposed back. Do it the direct way.
    score = next(n for n in g.node if n.op_type == "MatMul" and n.input[0] == alias.output[0])
    before = next(n for n in g.node if n.output[0] == score.input[1]); after = next(n for n in g.node if score.output[0] in n.input)
    assert before.op_type == after.op_type == "Transpose"
    replace(score,
        h.make_node("DynamicQuantizeLinear", [before.input[0]], ["out_q", "out_s", "out_z"]),
        h.make_node("MatMulInteger", ["out_q", "table_i8", "out_z"], ["out_i"]), h.make_node("Cast", ["out_i"], ["out_f"], to=T.FLOAT),
        h.make_node("Mul", ["out_f", "out_s"], ["out_g"]), h.make_node("Mul", ["out_g", "table_scale"], [after.output[0]]))
    for node in (alias, before, after): g.node.remove(node)
    g.initializer.remove(table)
    onnx.save(model, tmp("speech-decoder.onnx"))
    info = {p.key: p.value for p in encoder.metadata_props}
    tokens = [""] * 50257
    for line in open(src(folder + "base-tokens.txt")):
        text, _, number = line.rstrip("\n").rpartition(" ")
        if int(number) < 50257: tokens[int(number)] = text.strip()
    json.dump({"tokens": tokens, "languages": dict(zip(info["all_language_codes"].split(","), map(int, info["all_language_tokens"].split(",")))),
               "suppress": [int(x) for x in info["non_speech_tokens"].split(",")]}, open(os.path.join(OUT, "speech.json"), "w"), separators=(",", ":"))


def reader():  # DistilBERT trained on SQuAD: finds the answer to a question in a passage
    from transformers import DistilBertConfig, DistilBertForQuestionAnswering
    net = DistilBertForQuestionAnswering(DistilBertConfig(attn_implementation="eager"))
    print(net.load_state_dict(torch.load(src("distilbert-base-uncased-distilled-squad-pytorch_model.bin"), map_location="cpu"), strict=False)); net.eval()
    class Both(nn.Module):
        def forward(self, input_ids, attention_mask):
            r = net(input_ids=input_ids, attention_mask=attention_mask); return r.start_logits, r.end_logits
    wrapped = Both(); wrapped.net = net; ids = torch.ones(2, 16, dtype=torch.int64); axes = {n: {0: "batch", 1: "length"} for n in ("input_ids", "attention_mask", "start", "end")}
    torch.onnx.export(wrapped, (ids, ids), tmp("reader-f.onnx"), input_names=["input_ids", "attention_mask"], output_names=["start", "end"], dynamic_axes=axes, opset_version=17, dynamo=False)
    quantize_dynamic(tmp("reader-f.onnx"), tmp("reader.onnx"), weight_type=QuantType.QInt8)


def meaning():  # MiniLM: turns a sentence into numbers that can be compared
    quantize_dynamic(src("onnx/model.onnx"), tmp("meaning.onnx"), weight_type=QuantType.QInt8)
    words = open(src("onnx/vocab.txt"), encoding="utf-8").read().rstrip("\n")
    open(os.path.join(OUT, "words.txt"), "w", encoding="utf-8").write(words + "\n")


def split(names):
    manifest = {}
    for name in names:
        data = open(tmp(name + ".onnx"), "rb").read(); digest = hashlib.sha256(data).hexdigest()
        parts = []
        for index, start in enumerate(range(0, len(data), PART)):
            file = f"{name}-{digest[:8]}-{index}.bin"; parts.append(file)
            open(os.path.join(OUT, file), "wb").write(data[start:start + PART])
        manifest[name] = {"bytes": len(data), "sha256": digest, "parts": parts}; print(name, round(len(data) / 1e6, 1), "MB")
    json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w"), indent=2)


if __name__ == "__main__":
    steps = {"cutout": cutout, "people": people, "clean": lambda: restorer("clean", 1.0), "upscale": lambda: restorer("upscale", 0.5), "eraser": eraser, "speech": speech, "reader": reader, "meaning": meaning, "voice": lambda: onnx.save(onnx.load(src("silero_vad.onnx")), tmp("voice.onnx"))}
    for name in sys.argv[3:] or steps: steps[name]()
    split(["cutout", "body", "people", "clean", "upscale", "eraser", "speech-encoder", "speech-decoder", "reader", "meaning", "voice"])
