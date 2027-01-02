#!/usr/bin/env python3
"""Speak a reply's sentences with irodori-cpu, in Muse's VM, for the space.

The space's privileged handler cannot run irodori-cpu (it starts afresh for
every call, cannot see ~/.local/bin, and cannot reach 127.0.0.1). So the agent
that writes a reply runs this script: it keeps `irodori-cpu serve` running in
the VM, speaks each sentence in the character's voice, and writes
<space>/shared/voice/turn-<id>-<n>.wav for the handler to read. Each file is
written under another name and renamed, so the page never reads half a file.

  python3 speak-reply.py --config <space>/server/src/character.json --turn 12 \\
      --seg "happy:おかえり！" --seg "neutral:今日はどうだった？"
      Speaks the sentences in order and prints a JSON report.

  python3 speak-reply.py --config <space>/server/src/character.json --setup
      Starts the server with the character's voice (or restarts it with a new
      voice) and waits until it has spoken once. Run it when installing and after
      changing the voice, so that the first reply does not wait for it.

While the server starts, <space>/shared/voice/status.json says so, and the page
reads that sentence with the spare voice instead of waiting.

Only the Python standard library is used.
"""
import argparse
import json
import os
import signal
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zlib
from pathlib import Path

try:
    import fcntl
except ImportError:  # Windows local tests; Muse VMs run Linux with fcntl
    fcntl = None  # type: ignore[assignment]

HOME = Path.home()
IRODORI = Path(os.environ.get("IRODORI_CPU", HOME / ".local" / "bin" / "irodori-cpu"))
WORK = Path(os.environ.get("MUSE_ALIVE_WORK", os.environ.get("MUSE_TALK_WORK", HOME / ".cache" / "muse-alive")))
PORT = int(os.environ.get("MUSE_TALK_PORT", "47124"))
BASE = f"http://127.0.0.1:{PORT}"
KEEP_SECONDS = 24 * 60 * 60  # voice files older than this are removed
MAX_SERVE_LOG_BYTES = 2 * 1024 * 1024
EMOTIONS = {"neutral", "happy", "laugh", "shy", "surprised", "sad", "angry", "thinking", "troubled", "sleepy",
            "seductive", "teasing", "flushed", "kiss", "bliss", "finger_lips"}


class Config:
    def __init__(self, path: Path):
        data = json.loads(path.read_text(encoding="utf-8"))
        irodori = data["voice"]["irodori"]
        self.voice_file = Path(irodori["voiceFile"]).expanduser()
        self.voice_name = self.voice_file.name.removesuffix(".voice.gguf").removesuffix(".gguf")
        self.model = irodori.get("model", "irodori-tts-v5-mf")
        self.styles: dict[str, str] = data["voice"].get("styleByEmotion", {})
        self.speed = irodori.get("speed")
        raw_seed = irodori.get("seed")
        self.seed = int(raw_seed) if isinstance(raw_seed, int) else None
        self.tuning: dict = data["voice"].get("tuning", {})
        space = Path(os.environ.get("MUSE_TALK_SPACE", data["install"]["spaceDir"])).expanduser()
        self.out = space / "shared" / "voice"


def write_atomic(path: Path, data: bytes) -> None:
    tmp = path.with_name(f".{path.name}.part")
    tmp.write_bytes(data)
    os.replace(tmp, path)


def set_status(cfg: Config, state: str, message: str = "") -> None:
    cfg.out.mkdir(parents=True, exist_ok=True)
    body = {"state": state, "message": message, "at": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
    write_atomic(cfg.out / "status.json", json.dumps(body, ensure_ascii=False).encode())


def healthy() -> bool:
    try:
        with urllib.request.urlopen(f"{BASE}/health", timeout=2) as res:
            return res.status == 200
    except (urllib.error.URLError, OSError):
        return False


def running_voice() -> str | None:
    """The voice file the running server was started with, as this script recorded it."""
    try:
        return json.loads((WORK / "serve.json").read_text())["voiceFile"]
    except (OSError, ValueError, KeyError):
        return None


def stop_server() -> None:
    """Stop the server on our port: the one this script started, or one
    started some other way, which this script has no record of."""
    try:
        pid = json.loads((WORK / "serve.json").read_text())["pid"]
        os.kill(pid, signal.SIGTERM)
    except (OSError, ValueError, KeyError):
        subprocess.run(["pkill", "-f", f"irodori-cpu serve .*--port {PORT}"], check=False)
    for _ in range(50):
        if not healthy():
            return
        time.sleep(0.2)


def rotate_log_if_large(log_path: Path, max_bytes: int = MAX_SERVE_LOG_BYTES) -> None:
    try:
        if log_path.exists() and log_path.stat().st_size > max_bytes:
            os.replace(log_path, log_path.with_name(f"{log_path.name}.prev"))
    except OSError:
        pass


def ensure_server(cfg: Config) -> dict:
    """Make sure the server runs with the character's voice. Returns what it did."""
    WORK.mkdir(parents=True, exist_ok=True)
    with open(WORK / "serve.lock", "w") as lock:
        if fcntl is not None:
            fcntl.flock(lock, fcntl.LOCK_EX)  # two replies at once start one server
        if healthy() and running_voice() == str(cfg.voice_file):
            # An earlier run may have been cut off while the server started,
            # leaving "starting" behind, which sends the page to the spare voice.
            set_status(cfg, "ready")
            return {"started": False, "startSec": 0.0}
        if not IRODORI.exists():
            set_status(cfg, "error", f"{IRODORI} がない")
            sys.exit(f"{IRODORI} がありません。irodori-cpu を入れてください。")
        if not cfg.voice_file.exists():
            set_status(cfg, "error", f"{cfg.voice_file} がない")
            sys.exit(f"{cfg.voice_file} がありません。キャラクターの声を作ってください。")
        set_status(cfg, "starting", "irodori-cpu serve を起動している")
        if healthy():
            stop_server()  # running with another voice
        started = time.monotonic()
        log_path = WORK / "serve.log"
        rotate_log_if_large(log_path)
        with open(log_path, "ab") as log:
            proc = subprocess.Popen(
                [str(IRODORI), "serve", cfg.model, "--threads", "2", "--port", str(PORT),
                 "--add-voice", f"{cfg.voice_name}={cfg.voice_file}"],
                stdout=log, stderr=log, stdin=subprocess.DEVNULL, start_new_session=True,
            )
        (WORK / "serve.json").write_text(json.dumps({"pid": proc.pid, "voiceFile": str(cfg.voice_file)}))
        while time.monotonic() - started < 180:
            if healthy():
                set_status(cfg, "ready")
                return {"started": True, "startSec": round(time.monotonic() - started, 2)}
            if proc.poll() is not None:
                break
            time.sleep(0.5)
        set_status(cfg, "error", "irodori-cpu serve が起動しなかった")
        sys.exit(f"irodori-cpu serve が起動しませんでした。{WORK / 'serve.log'} を見てください。")


def wav_bytes(pcm: bytes, rate: int) -> bytes:
    header = b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVE"
    header += b"fmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16)
    header += b"data" + struct.pack("<I", len(pcm))
    return header + pcm


def derive_seed(cfg: Config, text: str, emotion: str, turn: int = 0, index: int = 0) -> int:
    """Use an explicit config seed if pinned; otherwise derive a reproducible
    per-sentence seed so repeated short phrases don't sound mechanically identical."""
    if cfg.seed is not None:
        return cfg.seed
    raw = f"{turn}:{index}:{emotion}:{text}".encode("utf-8")
    return 1 + (zlib.crc32(raw) % 2_147_483_646)


def ir_filename(reverb_sec: float, sample_rate: int) -> str:
    """Key cached impulse response by duration and sample rate so config edits take effect."""
    sec_tag = f"{float(reverb_sec):.3f}".rstrip("0").rstrip(".")
    return f"tune-ir-{sec_tag}s-{int(sample_rate)}hz.wav"


def speak(cfg: Config, text: str, emotion: str, turn: int = 0, index: int = 0) -> tuple[bytes, int]:
    body = {
        "input": text,
        "voice": cfg.voice_name,
        "seed": derive_seed(cfg, text, emotion, turn=turn, index=index),
        "response_format": "pcm",
        "codec_decoder": "fast-24k",
    }
    style = cfg.styles.get(emotion)
    if style:
        body["instructions"] = style
    if cfg.speed:
        body["speed"] = cfg.speed
    req = urllib.request.Request(
        f"{BASE}/v1/audio/speech",
        data=json.dumps(body, ensure_ascii=False).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=120) as res:
        return res.read(), int(res.headers.get("X-Sample-Rate", "24000"))


def tune(cfg: Config, wav: bytes, sample_rate: int = 24000) -> bytes:
    """Post-process one sentence so it sounds close and warm, not dry:
    gentle EQ, de-essing, light compression, a touch of small-room reverb,
    loudness normalised. Keeps the native sample rate (24 kHz for fast-24k)
    so WAV & Base64 RPC payloads stay half the size of 48 kHz. Any failure
    returns the raw wav — tuning must never block a reply."""
    t = cfg.tuning
    if not t.get("enabled", False):
        return wav
    try:
        out_rate = int(t.get("outputSampleRate", sample_rate))
        reverb_sec = float(t.get("reverbSec", 0.45))
        WORK.mkdir(parents=True, exist_ok=True)
        ir_path = WORK / ir_filename(reverb_sec, out_rate)
        if not ir_path.exists():
            tmp_ir = ir_path.with_name(f".{ir_path.name}.part")
            subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-f", "lavfi",
                 "-i", f"anoisesrc=color=pink:duration={reverb_sec}:sample_rate={out_rate}:amplitude=0.5",
                 "-af", f"afade=t=out:st=0:d={reverb_sec}:curve=exp,highpass=f=300,lowpass=f=6000",
                 "-ac", "1", "-f", "wav", str(tmp_ir)],
                capture_output=True, timeout=10, check=True)
            os.replace(tmp_ir, ir_path)
        chain = (
            f"highpass=f={t.get('highpassHz', 70)},"
            f"equalizer=f=180:t=q:w=1:g={t.get('warmthDb', 2.5)},"
            f"equalizer=f=3200:t=q:w=1:g={t.get('presenceDb', -1.2)},"
            f"equalizer=f=8500:t=q:w=1:g={t.get('airDb', -2.5)},"
            f"deesser=i={t.get('deesser', 0.35)},"
            f"acompressor=threshold={t.get('compThresholdDb', -20)}dB:ratio={t.get('compRatio', 3)}:attack=8:release=140"
        )
        graph = (f"[0:a]{chain}[dry];[dry]asplit[a][b];[b][1:a]afir=dry=0:wet=1[wet];"
                 f"[a][wet]amix=inputs=2:weights='1 {t.get('reverbWet', 0.13)}':normalize=0,"
                 f"loudnorm=I={t.get('targetLufs', -17.5)}:TP={t.get('truePeakDb', -1.5)}:LRA=11[out]")
        proc = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", "pipe:0", "-i", str(ir_path),
             "-filter_complex", graph, "-map", "[out]",
             "-ar", str(out_rate), "-ac", "1", "-f", "wav", "pipe:1"],
            input=wav, capture_output=True, timeout=30)
        if proc.returncode != 0 or len(proc.stdout) < 1000:
            return wav
        return proc.stdout
    except Exception:
        return wav


def remove_old(cfg: Config) -> None:
    now = time.time()
    for path in cfg.out.glob("turn-*.wav"):
        try:
            if now - path.stat().st_mtime > KEEP_SECONDS:
                path.unlink()
        except OSError:
            pass


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--config", required=True, help="the space's server/src/character.json")
    parser.add_argument("--setup", action="store_true", help="only start the server and wait for it")
    parser.add_argument("--turn", type=int)
    parser.add_argument("--seg", action="append", default=[], help='"emotion:sentence", once per sentence, in order')
    args = parser.parse_args()
    cfg = Config(Path(args.config).expanduser())
    os.umask(0o022)
    began = time.monotonic()
    server = ensure_server(cfg)
    if args.setup:
        # The first sentence after a start takes seconds longer; spend them now.
        speak(cfg, "準備できたよ。", "neutral")
        print(json.dumps({"server": server}, ensure_ascii=False))
        return
    if args.turn is None or not args.seg:
        sys.exit("--turn と --seg を指定してください")
    cfg.out.mkdir(parents=True, exist_ok=True)
    files = []
    for i, seg in enumerate(args.seg, start=1):
        # "emotion:sentence"; a sentence with a colon of its own (10:30) and no
        # known emotion in front is read whole.
        emotion, sep, text = seg.partition(":")
        if not sep or emotion.strip() not in EMOTIONS or not text.strip():
            emotion, text = "neutral", seg
        t = time.monotonic()
        pcm, rate = speak(cfg, text.strip(), emotion.strip(), turn=args.turn, index=i)
        name = f"turn-{args.turn}-{i}.wav"
        write_atomic(cfg.out / name, tune(cfg, wav_bytes(pcm, rate), sample_rate=rate))
        files.append({"name": name, "sec": round(time.monotonic() - t, 2), "audioSec": round(len(pcm) / 2 / rate, 2)})
    remove_old(cfg)
    print(json.dumps({"server": server, "totalSec": round(time.monotonic() - began, 2), "files": files}, ensure_ascii=False))


if __name__ == "__main__":
    main()
