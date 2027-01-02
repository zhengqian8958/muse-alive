import importlib.util
import struct
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SPEAK_REPLY_PATH = ROOT / "scripts" / "speak-reply.py"
CHARACTER_JSON = ROOT / "server" / "src" / "character.json"

spec = importlib.util.spec_from_file_location("speak_reply", SPEAK_REPLY_PATH)
assert spec is not None and spec.loader is not None
speak_reply = importlib.util.module_from_spec(spec)
spec.loader.exec_module(speak_reply)


class SpeakReplyTests(unittest.TestCase):
    def test_config_loads_character_json(self) -> None:
        cfg = speak_reply.Config(CHARACTER_JSON)
        self.assertEqual(cfg.voice_name, "mio")
        self.assertIsNone(cfg.seed)
        self.assertTrue(cfg.tuning.get("enabled"))

    def test_wav_bytes_writes_valid_mono_16bit_header(self) -> None:
        pcm = b"\x00\x00" * 100
        wav = speak_reply.wav_bytes(pcm, 24000)
        self.assertEqual(wav[:4], b"RIFF")
        self.assertEqual(wav[8:12], b"WAVE")
        channels, sample_rate = struct.unpack("<HI", wav[22:28])
        self.assertEqual(channels, 1)
        self.assertEqual(sample_rate, 24000)
        self.assertEqual(len(wav), 44 + len(pcm))

    def test_ir_filename_reflects_reverb_and_sample_rate(self) -> None:
        self.assertEqual(speak_reply.ir_filename(0.45, 24000), "tune-ir-0.45s-24000hz.wav")
        self.assertNotEqual(
            speak_reply.ir_filename(0.45, 24000),
            speak_reply.ir_filename(0.60, 24000),
        )
        self.assertNotEqual(
            speak_reply.ir_filename(0.45, 24000),
            speak_reply.ir_filename(0.45, 48000),
        )

    def test_derive_seed_is_reproducible_and_varied(self) -> None:
        cfg = speak_reply.Config(CHARACTER_JSON)
        s1 = speak_reply.derive_seed(cfg, "おはよう", "happy", turn=1, index=1)
        s2 = speak_reply.derive_seed(cfg, "おはよう", "happy", turn=1, index=1)
        s3 = speak_reply.derive_seed(cfg, "おはよう", "happy", turn=2, index=1)
        self.assertEqual(s1, s2)
        self.assertNotEqual(s1, s3)
        self.assertGreaterEqual(s1, 1)

        cfg.seed = 42
        self.assertEqual(speak_reply.derive_seed(cfg, "おはよう", "happy", turn=9, index=2), 42)

    def test_rotate_log_if_large(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            log = Path(tmp) / "serve.log"
            log.write_bytes(b"x" * 128)
            speak_reply.rotate_log_if_large(log, max_bytes=64)
            self.assertFalse(log.exists())
            self.assertTrue((Path(tmp) / "serve.log.prev").exists())


if __name__ == "__main__":
    unittest.main()
