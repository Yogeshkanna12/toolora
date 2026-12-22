"""Rebuilds public/models from the original open-source releases.

Nobody needs this to run the site: the finished files are in the repository.
It documents where they come from and how they were made smaller.

  python3 -m venv venv && venv/bin/pip install torch==2.6.0 transformers==4.49.0 onnx==1.19.0 onnxruntime==1.22.0 numpy timm==1.0.32 torchvision==0.21.0 einops
  venv/bin/python scripts/models/build.py SOURCES_FOLDER public/models

SOURCES_FOLDER must hold the files listed in public/models/LICENSES.md.
"""
import hashlib, json, os, sys
import numpy as np, onnx, torch
from onnx import helper as h, numpy_helper as nh, TensorProto as T
from onnxruntime.quantization import QuantType, quantize_dynamic
from torch import nn
import onnxruntime as ort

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


def tidy(path):  # Works out in advance everything that never changes, and stores repeated tables once.
    options = ort.SessionOptions(); options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC; options.optimized_model_filepath = path; options.log_severity_level = 3
    ort.InferenceSession(path, options, providers=["CPUExecutionProvider"])
    model = onnx.load(path); graph = model.graph; first, same = {}, {}
    for tensor in list(graph.initializer):
        key = (tensor.data_type, tuple(tensor.dims), nh.to_array(tensor).tobytes())
        if key in first: same[tensor.name] = first[key]; graph.initializer.remove(tensor)
        else: first[key] = tensor.name
    for node in graph.node:
        for i, name in enumerate(node.input): node.input[i] = same.get(name, name)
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


SHARED = {}


class Fourier(nn.Module):
    """LaMa's step over the whole picture. Browsers have no fast Fourier transform for it, so this
    multiplies by the same numbers written out as tables. Exact, and quick at this small size."""
    def __init__(self, size=64):
        super().__init__(); half = size // 2 + 1; n, k = torch.arange(size).double(), torch.arange(half).double()
        self.conv_layer = nn.Conv2d(384, 384, 1, bias=False); self.bn = nn.BatchNorm2d(384)
        turn = lambda a, b, f: (f(2 * torch.pi * torch.outer(a, b) / size) / size ** 0.5).float()
        twice = torch.full((half, 1), 2.0); twice[0] = twice[-1] = 1  # The other half of the spectrum mirrors this one.
        for name, table in {"cw": turn(n, k, torch.cos), "sw": turn(n, k, torch.sin), "ch": turn(n, n, torch.cos), "sh": turn(n, n, torch.sin),
                            "bc": turn(k, n, torch.cos) * twice, "bs": turn(k, n, torch.sin) * twice}.items(): self.register_buffer(name, SHARED.setdefault(name, table), persistent=False)
    def forward(self, x):
        re, im = x @ self.cw, -(x @ self.sw)
        re, im = self.ch @ re + self.sh @ im, self.ch @ im - self.sh @ re
        b, c, h, w = re.shape
        y = torch.relu(self.bn(self.conv_layer(torch.stack([re, im], 2).reshape(b, c * 2, h, w)))).reshape(b, c, 2, h, w)
        re, im = y[:, :, 0], y[:, :, 1]
        re, im = self.ch @ re - self.sh @ im, self.ch @ im + self.sh @ re
        return re @ self.bc - im @ self.bs


class Spectral(nn.Module):
    def __init__(self):
        super().__init__(); self.conv1 = nn.Sequential(nn.Conv2d(384, 192, 1, bias=False), nn.BatchNorm2d(192), nn.ReLU()); self.fu = Fourier(); self.conv2 = nn.Conv2d(192, 384, 1, bias=False)
    def forward(self, x): y = self.conv1(x); return self.conv2(y + self.fu(y))


class Mixed(nn.Module):  # Convolutions that look nearby, and ones that see the whole picture
    def __init__(self, near, far, near_out, far_out, size=3, stride=1):
        super().__init__(); conv = lambda a, b: nn.Conv2d(a, b, size, stride, size // 2 if size == 3 else 0, bias=False, padding_mode="reflect" if size == 3 else "zeros")
        self.ffc = nn.Module(); self.ffc.convl2l = conv(near, near_out); self.bn_l = nn.BatchNorm2d(near_out); self.far, self.far_out = far, far_out
        if far_out: self.ffc.convl2g = conv(near, far_out); self.bn_g = nn.BatchNorm2d(far_out)
        if far: self.ffc.convg2l = conv(far, near_out); self.ffc.convg2g = Spectral()
    def forward(self, x):
        l, g = x if isinstance(x, tuple) else (x, None); c = self.ffc
        near = c.convl2l(l) + (c.convg2l(g) if self.far else 0)
        if not self.far_out: return torch.relu(self.bn_l(near))
        return torch.relu(self.bn_l(near)), torch.relu(self.bn_g(c.convl2g(l) + (c.convg2g(g) if self.far else 0)))


class MixedBlock(nn.Module):
    def __init__(self): super().__init__(); self.conv1 = Mixed(128, 384, 128, 384); self.conv2 = Mixed(128, 384, 128, 384)
    def forward(self, x): y = self.conv2(self.conv1(x)); return x[0] + y[0], x[1] + y[1]


class Join(nn.Module):
    def forward(self, x): return torch.cat(x, 1)


class Lama(nn.Module):
    def __init__(self):
        super().__init__(); up = lambda a, b: [nn.ConvTranspose2d(a, b, 3, 2, 1, 1), nn.BatchNorm2d(b), nn.ReLU()]
        self.model = nn.Sequential(nn.ReflectionPad2d(3), Mixed(4, 0, 64, 0, 7), Mixed(64, 0, 128, 0, stride=2), Mixed(128, 0, 256, 0, stride=2), Mixed(256, 0, 128, 384, stride=2),
            *[MixedBlock() for _ in range(18)], Join(), *up(512, 256), *up(256, 128), *up(128, 64), nn.ReflectionPad2d(3), nn.Conv2d(64, 3, 7), nn.Sigmoid())
    def forward(self, image, hole): return self.model(torch.cat([image * (1 - hole), hole], 1))


def repair():  # LaMa: rebuilds cracks and missing pieces, using the whole picture around them
    weights = torch.jit.load(src("big-lama.pt"), map_location="cpu").state_dict()
    net = Lama(); net.load_state_dict({k.removeprefix("generator."): v for k, v in weights.items()}); net.eval()
    torch.onnx.export(net, (torch.rand(1, 3, 512, 512), torch.zeros(1, 1, 512, 512)), tmp("repair-f.onnx"), input_names=["image", "hole"], output_names=["output"], opset_version=17, dynamo=False)
    onnx.save(store_weights_as_int8(tidy(tmp("repair-f.onnx"))), tmp("repair.onnx"))


def damage():  # Microsoft's scratch detector: where an old print is cracked, torn or spotted
    import types
    sys.modules["detection_models.sync_batchnorm"] = types.SimpleNamespace(DataParallelWithCallback=None)  # Only used for training
    sys.path.insert(0, src("Bringing-Old-Photos-Back-to-Life/Global"))
    from detection_models.networks import UNet
    net = UNet(in_channels=1, out_channels=1, depth=4, conv_num=2, wf=6, padding=True, batch_norm=True, up_mode="upsample", with_tanh=False, sync_bn=False, antialiasing=True)
    net.load_state_dict(torch.load(src("FT_Epoch_latest.pt"), map_location="cpu", weights_only=False)["model_state"]); net.eval()
    class Found(nn.Module):
        def forward(self, x): return torch.sigmoid(net(x * 2 - 1))
    found = Found(); found.net = net; axes = {"image": {2: "h", 3: "w"}, "mask": {2: "h", 3: "w"}}
    torch.onnx.export(found, torch.rand(1, 1, 256, 256), tmp("damage-f.onnx"), input_names=["image"], output_names=["mask"], dynamic_axes=axes, opset_version=17, dynamo=False)
    onnx.save(store_weights_as_int8(tidy(tmp("damage-f.onnx"))), tmp("damage.onnx"))


def grain():  # SCUNet: takes out grain, noise and JPEG blocks. The version trained for accuracy, not for looks.
    import types
    sys.modules.setdefault("thop", types.SimpleNamespace(profile=None))  # Only used to count operations
    sys.path.insert(0, src("SCUNet/models"))
    from network_scunet import SCUNet
    net = SCUNet(in_nc=3, config=[4] * 7, dim=64, input_resolution=256); net.load_state_dict(torch.load(src("scunet_color_real_psnr.pth"), map_location="cpu")); net.eval()
    torch.onnx.export(net, torch.rand(1, 3, 256, 256), tmp("grain-f.onnx"), input_names=["image"], output_names=["output"], opset_version=17, dynamo=False)
    onnx.save(store_weights_as_int8(tidy(tmp("grain-f.onnx"))), tmp("grain.onnx"))


def faces():  # YuNet: where faces, eyes and mouths are. Nothing about who it is.
    model = onnx.load(src("yunet_n_640_640.onnx")); graph = model.graph; sizes = (8, 16, 32)
    graph.node.extend([h.make_node("Concat", [f"{part}_{size}" for part in ("cls", "obj", "bbox", "kps")], [f"found_{size}"], axis=2) for size in sizes] + [h.make_node("Concat", [f"found_{size}" for size in sizes], ["found"], axis=1)])
    del graph.output[:]; graph.output.append(h.make_tensor_value_info("found", T.FLOAT, [1, 8400, 16]))
    onnx.save(model, tmp("faces.onnx"))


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
    steps = {"cutout": cutout, "people": people, "repair": repair, "damage": damage, "grain": grain, "faces": faces, "clean": lambda: restorer("clean", 1.0), "upscale": lambda: restorer("upscale", 0.5), "eraser": eraser, "speech": speech, "reader": reader, "meaning": meaning, "voice": lambda: onnx.save(onnx.load(src("silero_vad.onnx")), tmp("voice.onnx"))}
    for name in sys.argv[3:] or steps: steps[name]()
    split(["cutout", "body", "people", "repair", "damage", "grain", "faces", "clean", "upscale", "eraser", "speech-encoder", "speech-decoder", "reader", "meaning", "voice"])
