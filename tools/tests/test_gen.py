import base64
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import requests
from PIL import Image

from tools.lib import provenance

KEY = "secret-key-123"


def png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (240, 122, 41)).save(buf, "PNG")
    return buf.getvalue()


def fake_response(status=200, json_body=None, content=b""):
    r = mock.Mock()
    r.status_code = status
    r.ok = 200 <= status < 300
    r.json.return_value = json_body if json_body is not None else {}
    r.content = content
    r.text = json.dumps(json_body) if json_body is not None else ""
    r.headers = {}
    return r


def image_reply(data: bytes) -> dict:
    return {"status": "completed", "steps": [{"type": "thought"}, {"type": "model_output", "content": [{"type": "image", "mime_type": "image/png", "data": base64.b64encode(data).decode()}]}]}


class TempRoot(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "tools").mkdir()
        (self.root / "public").mkdir()
        p = mock.patch("tools.gen.net.env_key", side_effect=lambda name: KEY)
        p.start()
        self.addCleanup(p.stop)

    def tearDown(self):
        self.tmp.cleanup()

    def assertNoTrace(self, out: Path):
        self.assertFalse(out.exists(), "no output file after a failure")
        self.assertFalse(list(out.parent.glob("*.part*")), "no partial file after a failure")
        self.assertEqual(provenance.load(root=self.root), {})
        prov_file = self.root / "tools" / "provenance.json"
        if prov_file.exists():
            self.assertNotIn(KEY, prov_file.read_text(encoding="utf8"))


class GeminiImageTest(TempRoot):
    def test_image_request_shape_and_output(self):
        from tools.gen import gemini_image
        out = self.root / "public" / "c.png"
        data = png_bytes()
        with mock.patch("tools.gen.gemini.requests.post", return_value=fake_response(200, image_reply(data))) as post:
            res = gemini_image.generate("an icy floor", out, aspect="1:1", size="1K", root=self.root)
        url = post.call_args.args[0]
        kw = post.call_args.kwargs
        self.assertTrue(url.endswith("/v1beta/interactions"))
        self.assertEqual(kw["headers"]["x-goog-api-key"], KEY)
        self.assertIn("Api-Revision", kw["headers"])
        body = kw["json"]
        self.assertEqual(body["model"], gemini_image.IMAGE_MODEL)
        self.assertEqual(body["input"], [{"type": "text", "text": "an icy floor"}])
        self.assertEqual(body["response_format"]["type"], "image")
        self.assertEqual(body["response_format"]["aspect_ratio"], "1:1")
        self.assertEqual(body["response_format"]["image_size"], "1K")
        self.assertEqual(out.read_bytes(), data)
        self.assertEqual(res.path, out)
        entry = provenance.load(root=self.root)["public/c.png"]
        self.assertEqual(entry["model"], gemini_image.IMAGE_MODEL)
        self.assertEqual(entry["prompt"], "an icy floor")
        self.assertAlmostEqual(entry["cost_usd"], gemini_image.PRICE[(gemini_image.IMAGE_MODEL, "1K")])

    def test_refs_are_sent_inline(self):
        from tools.gen import gemini_image
        ref = self.root / "ref.png"
        ref.write_bytes(png_bytes())
        out = self.root / "public" / "c.png"
        with mock.patch("tools.gen.gemini.requests.post", return_value=fake_response(200, image_reply(png_bytes()))) as post:
            gemini_image.generate("same hat", out, refs=[ref], root=self.root)
        blocks = post.call_args.kwargs["json"]["input"]
        self.assertEqual(blocks[0], {"type": "image", "mime_type": "image/png", "data": base64.b64encode(ref.read_bytes()).decode()})
        self.assertEqual(blocks[-1], {"type": "text", "text": "same hat"})
        self.assertEqual(provenance.load(root=self.root)["public/c.png"]["refs"], ["ref.png"])

    def test_refs_outside_the_repo_keep_only_their_name(self):
        from tools.gen import gemini_image
        with tempfile.TemporaryDirectory() as other:
            ref = Path(other) / "avatar.png"
            ref.write_bytes(png_bytes())
            out = self.root / "public" / "c.png"
            with mock.patch("tools.gen.gemini.requests.post", return_value=fake_response(200, image_reply(png_bytes()))):
                gemini_image.generate("hat", out, refs=[ref], root=self.root)
        refs = provenance.load(root=self.root)["public/c.png"]["refs"]
        self.assertEqual(refs, ["avatar.png"])

    def test_record_false_skips_provenance(self):
        from tools.gen import gemini_image
        out = self.root / "raw.png"
        with mock.patch("tools.gen.gemini.requests.post", return_value=fake_response(200, image_reply(png_bytes()))):
            res = gemini_image.generate("x", out, record=False, root=self.root)
        self.assertTrue(out.exists())
        self.assertEqual(provenance.load(root=self.root), {})
        self.assertEqual(res.prompt, "x")

    def test_api_error_leaves_nothing(self):
        from tools.gen import gemini_image
        from tools.gen.gemini import ApiError
        out = self.root / "public" / "c.png"
        err = {"error": {"message": "Rate limit exceeded (limit: 0 on Free Tier)", "code": "too_many_requests"}}
        with mock.patch("tools.gen.gemini.requests.post", return_value=fake_response(429, err)):
            with self.assertRaises(ApiError) as cm:
                gemini_image.generate("x", out, root=self.root)
        self.assertIn("Free Tier", str(cm.exception))
        self.assertNotIn(KEY, str(cm.exception))
        self.assertNoTrace(out)

    def test_reply_without_image_leaves_nothing(self):
        from tools.gen import gemini_image
        from tools.gen.gemini import ApiError
        out = self.root / "public" / "c.png"
        reply = {"status": "completed", "steps": [{"type": "model_output", "content": [{"type": "text", "text": "I can't draw that."}]}]}
        with mock.patch("tools.gen.gemini.requests.post", return_value=fake_response(200, reply)):
            with self.assertRaises(ApiError) as cm:
                gemini_image.generate("x", out, root=self.root)
        self.assertIn("I can't draw that.", str(cm.exception))
        self.assertNoTrace(out)

    def test_timeout_leaves_nothing(self):
        from tools.gen import gemini_image
        out = self.root / "public" / "c.png"
        with mock.patch("tools.gen.gemini.requests.post", side_effect=requests.Timeout("timed out")):
            with self.assertRaises(requests.Timeout):
                gemini_image.generate("x", out, timeout_s=1, root=self.root)
        self.assertNoTrace(out)


class RetryTest(TempRoot):
    def test_interact_retries_transient_errors(self):
        from tools.gen import gemini
        busy = fake_response(503, {"error": {"message": "high demand"}})
        good = fake_response(200, {"steps": [{"type": "model_output", "content": [{"type": "text", "text": "hi"}]}]})
        with mock.patch("tools.gen.gemini.requests.post", side_effect=[busy, good]) as post, mock.patch("tools.gen.gemini.time.sleep") as sleep:
            out = gemini.interact("m", [{"type": "text", "text": "x"}])
        self.assertEqual(out, [{"type": "text", "text": "hi"}])
        self.assertEqual(post.call_count, 2)
        sleep.assert_called()

    def test_interact_gives_up_after_retries(self):
        from tools.gen import gemini
        from tools.gen.net import ApiError
        busy = fake_response(503, {"error": {"message": "high demand"}})
        with mock.patch("tools.gen.gemini.requests.post", return_value=busy) as post, mock.patch("tools.gen.gemini.time.sleep"):
            with self.assertRaises(ApiError):
                gemini.interact("m", [{"type": "text", "text": "x"}])
        self.assertEqual(post.call_count, gemini.ATTEMPTS)

    def test_interact_waits_out_per_minute_rate_limits(self):
        from tools.gen import gemini
        slow = fake_response(429, {"error": {"message": "Rate limit exceeded (limit: 5 requests per minute on Free Tier). Please retry in 53s or upgrade."}})
        good = fake_response(200, {"steps": [{"type": "model_output", "content": [{"type": "text", "text": "ok"}]}]})
        with mock.patch("tools.gen.gemini.requests.post", side_effect=[slow, good]) as post, mock.patch("tools.gen.gemini.time.sleep") as sleep:
            out = gemini.interact("m", [{"type": "text", "text": "x"}])
        self.assertEqual(out, [{"type": "text", "text": "ok"}])
        self.assertEqual(post.call_count, 2)
        self.assertGreaterEqual(sleep.call_args[0][0], 53)

    def test_interact_does_not_wait_out_long_limits(self):
        from tools.gen import gemini
        from tools.gen.net import ApiError
        daily = fake_response(429, {"error": {"message": "Daily limit reached. Please retry in 41000s."}})
        with mock.patch("tools.gen.gemini.requests.post", return_value=daily) as post, mock.patch("tools.gen.gemini.time.sleep"):
            with self.assertRaises(ApiError):
                gemini.interact("m", [{"type": "text", "text": "x"}])
        self.assertEqual(post.call_count, 1)

    def test_interact_does_not_retry_quota_errors(self):
        from tools.gen import gemini
        from tools.gen.net import ApiError
        quota = fake_response(429, {"error": {"message": "limit: 0 on Free Tier"}})
        with mock.patch("tools.gen.gemini.requests.post", return_value=quota) as post, mock.patch("tools.gen.gemini.time.sleep"):
            with self.assertRaises(ApiError):
                gemini.interact("m", [{"type": "text", "text": "x"}])
        self.assertEqual(post.call_count, 1)


class ListenTest(TempRoot):
    def test_listen_falls_back_when_a_model_hits_its_daily_cap(self):
        from tools.gen import listen
        from tools.gen.net import ApiError
        clip = self.root / "c.mp3"
        clip.write_bytes(b"ID3fake")
        good = [{"type": "text", "text": '{"heard": "a thud", "ok": true, "issues": []}'}]
        calls = []
        def fake(model, blocks, fmt=None):
            calls.append(model)
            if model == listen.LISTEN_MODELS[0]:
                raise ApiError(f"Gemini {model} 429: limit: 20 requests per day on Free Tier")
            return good
        with mock.patch("tools.gen.gemini.interact", side_effect=fake):
            v = listen.listen(clip, "a thud")
        self.assertTrue(v.ok)
        self.assertEqual(calls, listen.LISTEN_MODELS[:2])

    def test_listen_does_not_fall_back_on_other_errors(self):
        from tools.gen import listen
        from tools.gen.net import ApiError
        clip = self.root / "c.mp3"
        clip.write_bytes(b"ID3fake")
        with mock.patch("tools.gen.gemini.interact", side_effect=ApiError("Gemini m 400: bad audio")) as it:
            with self.assertRaises(ApiError):
                listen.listen(clip, "a thud")
        self.assertEqual(it.call_count, 1)

    def test_listen_parses_verdict(self):
        from tools.gen import listen
        clip = self.root / "a.mp3"
        clip.write_bytes(b"ID3fake")
        verdict = {"ok": False, "heard": "a short click, then silence", "issues": ["too quiet", "no metallic twang"]}
        reply = {"status": "completed", "steps": [{"type": "model_output", "content": [{"type": "text", "text": json.dumps(verdict)}]}]}
        with mock.patch("tools.gen.gemini.requests.post", return_value=fake_response(200, reply)) as post:
            v = listen.listen(clip, "harpoon pistol shot")
        body = post.call_args.kwargs["json"]
        self.assertEqual(body["model"], listen.LISTEN_MODELS[0])
        audio = [b for b in body["input"] if b["type"] == "audio"][0]
        self.assertEqual(audio["mime_type"], "audio/mp3")
        self.assertEqual(base64.b64decode(audio["data"]), b"ID3fake")
        self.assertIn("harpoon pistol shot", [b for b in body["input"] if b["type"] == "text"][0]["text"])
        self.assertEqual(body["response_format"]["mime_type"], "application/json")
        self.assertEqual(v, listen.Verdict(ok=False, heard="a short click, then silence", issues=["too quiet", "no metallic twang"],
                                             model=listen.LISTEN_MODELS[0]))


class ElevenTest(TempRoot):
    def _normalize_stub(self, src, out, kind):
        Path(out).parent.mkdir(parents=True, exist_ok=True)  # like the real normalize
        Path(out).write_bytes(b"normalized:" + Path(src).read_bytes())
        return Path(out)

    def test_sfx_request_shape_and_credits(self):
        from tools.gen import eleven
        out = self.root / "public" / "assets" / "audio" / "sfx" / "hornet_1.mp3"
        subs = [fake_response(200, {"character_count": 1000, "character_limit": 55000}), fake_response(200, {"character_count": 1040, "character_limit": 55000})]
        with mock.patch("tools.gen.eleven.requests.get", side_effect=subs), \
             mock.patch("tools.gen.eleven.requests.post", return_value=fake_response(200, content=b"MP3DATA")) as post, \
             mock.patch("tools.gen.eleven.audio_post.normalize", side_effect=self._normalize_stub) as norm:
            eleven.sfx("harpoon pistol shot", out, seconds=0.8, root=self.root)
        url = post.call_args.args[0]
        kw = post.call_args.kwargs
        self.assertTrue(url.startswith("https://api.elevenlabs.io/v1/sound-generation"))
        self.assertEqual(kw["params"]["output_format"], "mp3_44100_128")
        self.assertEqual(kw["headers"]["xi-api-key"], KEY)
        self.assertEqual(kw["json"], {"text": "harpoon pistol shot", "duration_seconds": 0.8, "prompt_influence": 0.5, "loop": False, "model_id": eleven.SFX_MODEL})
        self.assertEqual(norm.call_args.args[2], "sfx")
        self.assertEqual(out.read_bytes(), b"normalized:MP3DATA")
        entry = provenance.load(root=self.root)["public/assets/audio/sfx/hornet_1.mp3"]
        self.assertEqual(entry["credits"], 40)
        self.assertEqual(entry["model"], eleven.SFX_MODEL)

    def test_credits_wait_for_the_lagging_counter(self):
        from tools.gen import eleven
        out = self.root / "public" / "s.mp3"
        sub = lambda n: fake_response(200, {"character_count": n, "character_limit": 1})
        with mock.patch("tools.gen.eleven.requests.get", side_effect=[sub(100), sub(100), sub(100), sub(130)]),              mock.patch("tools.gen.eleven.requests.post", return_value=fake_response(200, content=b"A")),              mock.patch("tools.gen.eleven.audio_post.normalize", side_effect=self._normalize_stub),              mock.patch("tools.gen.eleven.time.sleep") as sleep:
            eleven.sfx("x", out, root=self.root)
        self.assertEqual(provenance.load(root=self.root)["public/s.mp3"]["credits"], 30)
        self.assertEqual(sleep.call_count, 2)

    def test_credit_poll_failure_still_records_the_asset(self):
        from tools.gen import eleven
        out = self.root / "public" / "s.mp3"
        before = fake_response(200, {"character_count": 100, "character_limit": 1})
        with mock.patch("tools.gen.eleven.requests.get", side_effect=[before, requests.ConnectionError("offline")]),              mock.patch("tools.gen.eleven.requests.post", return_value=fake_response(200, content=b"A")),              mock.patch("tools.gen.eleven.audio_post.normalize", side_effect=self._normalize_stub),              mock.patch("tools.gen.eleven.time.sleep"):
            eleven.sfx("x", out, root=self.root)
        entry = provenance.load(root=self.root)["public/s.mp3"]
        self.assertNotIn("credits", entry)
        self.assertIn("credits unknown", entry.get("notes", ""))

    def test_balance_read_failure_does_not_stop_generation(self):
        from tools.gen import eleven
        out = self.root / "public" / "s.mp3"
        busy = fake_response(429, {"detail": {"message": "You have made too many requests."}})
        with mock.patch("tools.gen.eleven.requests.get", return_value=busy) as get, \
             mock.patch("tools.gen.eleven.requests.post", return_value=fake_response(200, content=b"A")) as post, \
             mock.patch("tools.gen.eleven.audio_post.normalize", side_effect=self._normalize_stub), \
             mock.patch("tools.gen.eleven.time.sleep"):
            eleven.sfx("x", out, root=self.root)
        post.assert_called_once()
        self.assertEqual(get.call_count, 1)  # no polling once the balance is unknown
        self.assertIn("credits unknown", provenance.load(root=self.root)["public/s.mp3"].get("notes", ""))

    def test_credits_from_cost_header_when_present(self):
        from tools.gen import eleven
        out = self.root / "public" / "s.mp3"
        resp = fake_response(200, content=b"A")
        resp.headers = {"character-cost": "42"}
        with mock.patch("tools.gen.eleven.requests.get", return_value=fake_response(200, {"character_count": 5, "character_limit": 1})),              mock.patch("tools.gen.eleven.requests.post", return_value=resp),              mock.patch("tools.gen.eleven.audio_post.normalize", side_effect=self._normalize_stub),              mock.patch("tools.gen.eleven.time.sleep") as sleep:
            eleven.sfx("x", out, root=self.root)
        self.assertEqual(provenance.load(root=self.root)["public/s.mp3"]["credits"], 42)
        sleep.assert_not_called()

    def test_music_request_shape(self):
        from tools.gen import eleven
        out = self.root / "m.mp3"
        subs = [fake_response(200, {"character_count": 0, "character_limit": 1}), fake_response(200, {"character_count": 450, "character_limit": 1})]
        with mock.patch("tools.gen.eleven.requests.get", side_effect=subs), \
             mock.patch("tools.gen.eleven.requests.post", return_value=fake_response(200, content=b"M")) as post, \
             mock.patch("tools.gen.eleven.audio_post.normalize", side_effect=self._normalize_stub) as norm:
            eleven.music("icy koto over synth pads", out, ms=30000, root=self.root, record=False)
        self.assertTrue(post.call_args.args[0].endswith("/v1/music"))
        self.assertEqual(post.call_args.kwargs["json"], {"prompt": "icy koto over synth pads", "music_length_ms": 30000, "model_id": eleven.MUSIC_MODEL, "force_instrumental": True})
        self.assertEqual(norm.call_args.args[2], "music")

    def test_speech_request_shape(self):
        from tools.gen import eleven
        out = self.root / "v.mp3"
        subs = [fake_response(200, {"character_count": 0, "character_limit": 1}), fake_response(200, {"character_count": 20, "character_limit": 1})]
        with mock.patch("tools.gen.eleven.requests.get", side_effect=subs), \
             mock.patch("tools.gen.eleven.requests.post", return_value=fake_response(200, content=b"V")) as post, \
             mock.patch("tools.gen.eleven.audio_post.normalize", side_effect=self._normalize_stub) as norm:
            eleven.speech("Signal's clean.", out, voice_id="abc", root=self.root, record=False)
        self.assertTrue(post.call_args.args[0].endswith("/v1/text-to-speech/abc"))
        self.assertEqual(post.call_args.kwargs["json"]["text"], "Signal's clean.")
        self.assertEqual(post.call_args.kwargs["json"]["model_id"], eleven.TTS_MODEL)
        self.assertEqual(norm.call_args.args[2], "voice")

    def test_eleven_error_leaves_nothing(self):
        from tools.gen import eleven
        from tools.gen.net import ApiError
        out = self.root / "public" / "s.mp3"
        with mock.patch("tools.gen.eleven.requests.get", return_value=fake_response(200, {"character_count": 0, "character_limit": 1})), \
             mock.patch("tools.gen.eleven.requests.post", return_value=fake_response(401, {"detail": {"message": "invalid api key"}})):
            with self.assertRaises(ApiError) as cm:
                eleven.sfx("x", out, root=self.root)
        self.assertNotIn(KEY, str(cm.exception))
        self.assertNoTrace(out)


class RunListenTest(TempRoot):
    def test_listen_failure_does_not_stop_later_jobs(self):
        from tools.gen import run
        from tools.gen.net import ApiError
        jobs = self.root / "jobs.json"
        outs = [self.root / "public" / f"s{i}.mp3" for i in range(2)]
        jobs.write_text(json.dumps([{"type": "sfx", "out": str(o), "prompt": "x", "listen": "y"} for o in outs]), encoding="utf8")
        with mock.patch("tools.gen.eleven.sfx") as sfx, mock.patch("tools.gen.listen.listen", side_effect=ApiError("busy")):
            run.run_jobs(jobs)
        self.assertEqual(sfx.call_count, 2)


class RunAdvisoryTest(TempRoot):
    def test_any_listen_error_does_not_stop_later_jobs(self):
        from tools.gen import run
        jobs = self.root / "jobs.json"
        outs = [self.root / "public" / f"s{i}.mp3" for i in range(2)]
        jobs.write_text(json.dumps([{"type": "sfx", "out": str(o), "prompt": "x", "listen": "y"} for o in outs]), encoding="utf8")
        with mock.patch("tools.gen.eleven.sfx") as sfx, mock.patch("tools.gen.listen.listen", side_effect=json.JSONDecodeError("bad", "", 0)):
            run.run_jobs(jobs)
        self.assertEqual(sfx.call_count, 2)

    def test_listen_only_checks_existing_outputs_without_generating(self):
        from tools.gen import run
        from tools.gen.listen import Verdict
        made, missing = self.root / "public" / "made.mp3", self.root / "public" / "missing.mp3"
        made.parent.mkdir(parents=True, exist_ok=True)
        made.write_bytes(b"x")
        jobs = self.root / "jobs.json"
        jobs.write_text(json.dumps([{"type": "sfx", "out": str(o), "prompt": "x", "listen": "y"} for o in (made, missing)]), encoding="utf8")
        buf = io.StringIO()
        with mock.patch("tools.gen.eleven.sfx") as sfx, mock.patch("sys.stdout", buf),              mock.patch("tools.gen.listen.listen", return_value=Verdict(False, "a thud", ["too quiet"])) as heard:
            run.run_jobs(jobs, listen_only=True)
        sfx.assert_not_called()
        heard.assert_called_once()
        self.assertIn("RETAKE", buf.getvalue())
        self.assertIn("too quiet", buf.getvalue())

    def test_existing_output_without_provenance_is_flagged(self):
        from tools.gen import run
        out = self.root / "public" / "orphan.mp3"
        out.write_bytes(b"x")
        jobs = self.root / "jobs.json"
        jobs.write_text(json.dumps([{"type": "sfx", "out": str(out), "prompt": "x"}]), encoding="utf8")
        buf = io.StringIO()
        with mock.patch("tools.gen.eleven.sfx") as sfx, mock.patch("tools.gen.run.provenance.REPO", self.root), mock.patch("sys.stdout", buf):
            run.run_jobs(jobs)
        sfx.assert_not_called()
        self.assertIn("no provenance", buf.getvalue())


class EnvKeyTest(unittest.TestCase):
    def test_missing_key_names_the_variable(self):
        from tools.gen import net
        with mock.patch.dict("os.environ", {}, clear=True), mock.patch("tools.gen.net._user_env", return_value=None):
            with self.assertRaises(net.MissingKey) as cm:
                net.env_key("GEMINI_API_KEY")
        self.assertIn("GEMINI_API_KEY", str(cm.exception))

    def test_key_whitespace_is_stripped(self):
        from tools.gen import net
        with mock.patch.dict("os.environ", {"GEMINI_API_KEY": "  abc123\r\n"}, clear=True):
            self.assertEqual(net.env_key("GEMINI_API_KEY"), "abc123")

    def test_blank_key_counts_as_missing(self):
        from tools.gen import net
        with mock.patch.dict("os.environ", {"GEMINI_API_KEY": " \n"}, clear=True), mock.patch("tools.gen.net._user_env", return_value=None):
            with self.assertRaises(net.MissingKey):
                net.env_key("GEMINI_API_KEY")

    def test_reads_user_scope_when_process_env_is_stale(self):
        from tools.gen import net
        with mock.patch.dict("os.environ", {}, clear=True), mock.patch("tools.gen.net._user_env", return_value="from-registry"):
            self.assertEqual(net.env_key("GEMINI_API_KEY"), "from-registry")


class RunTest(TempRoot):
    def test_run_skips_existing(self):
        from tools.gen import run
        out = self.root / "public" / "exists.mp3"
        out.write_bytes(b"x")
        jobs = self.root / "jobs.json"
        jobs.write_text(json.dumps([{"type": "sfx", "out": str(out), "prompt": "x"}]), encoding="utf8")
        with mock.patch("tools.gen.eleven.sfx") as sfx:
            run.run_jobs(jobs, force=False)
        sfx.assert_not_called()


def speech_reply(**over) -> list:
    d = {"transcript": "Kites. Manta drones. Don't stand still.", "gender": "male", "accent": "General American",
         "pace": "natural", "heard": "a man on a radio", "ok": True, "issues": []}
    d.update(over)
    return [{"type": "text", "text": json.dumps(d)}]


class SpeechListenTest(TempRoot):
    TEXT = "Kites. Manta drones. Don't stand still."

    def _listen(self, reply, **kw):
        from tools.gen import listen
        clip = self.root / "v.mp3"
        clip.write_bytes(b"ID3fake")
        with mock.patch("tools.gen.gemini.interact", return_value=reply) as it:
            v = listen.listen_speech(clip, self.TEXT, gender="male", brief="a calm operator", **kw)
        return v, it

    def test_a_clean_native_take_passes_and_names_its_judge(self):
        from tools.gen import listen
        v, it = self._listen(speech_reply())
        self.assertTrue(v.ok, v.issues)
        self.assertEqual(v.model, listen.LISTEN_MODELS[0])
        prompt = it.call_args.args[1][0]["text"]
        self.assertIn(self.TEXT, prompt)
        self.assertIn("a calm operator", prompt)

    def test_an_accented_take_fails_even_when_gemini_calls_it_ok(self):
        v, _ = self._listen(speech_reply(accent="Japanese-accented English"))
        self.assertFalse(v.ok)
        self.assertTrue(any("accent" in i for i in v.issues), v.issues)

    def test_a_slow_take_fails(self):
        v, _ = self._listen(speech_reply(pace="slow"))
        self.assertFalse(v.ok)
        self.assertTrue(any("slow" in i for i in v.issues), v.issues)

    def test_the_wrong_gender_fails(self):
        v, _ = self._listen(speech_reply(gender="female"))
        self.assertFalse(v.ok)
        self.assertTrue(any("female" in i for i in v.issues), v.issues)

    def test_missing_words_fail_and_are_named(self):
        v, _ = self._listen(speech_reply(transcript="Kites. Drones. Stand."))
        self.assertFalse(v.ok)
        self.assertTrue(any("manta" in i and "still" in i for i in v.issues), v.issues)

    def test_spelling_variants_of_the_same_words_are_not_missing(self):
        from tools.gen import listen
        self.assertEqual(listen.missing_words("You're on B1. Don't stop.", "you’re on B-1, don't stop"), [])


class RunSpeechTest(TempRoot):
    def test_a_speech_job_is_measured_and_heard_as_its_speaker(self):
        from tools.gen import run, speech_check
        from tools.gen.listen import Verdict
        voices = self.root / "voices.json"
        voices.write_text(json.dumps({"OPERATOR": {"voice_id": "v1", "gender": "male", "f0": [80, 172]}}), encoding="utf8")
        out = self.root / "public" / "line.mp3"
        jobs = self.root / "jobs.json"
        jobs.write_text(json.dumps([{"type": "speech", "out": str(out), "text": "one two three four five six seven eight",
                                     "voice_id": "v1", "speaker": "OPERATOR", "pace_min": 1.0, "listen": "a calm operator"}]),
                        encoding="utf8")
        buf = io.StringIO()
        slow = speech_check.Speech(seconds=6.0, longest_pause=0.3, f0=120)
        with mock.patch.object(run, "VOICES", voices), mock.patch("sys.stdout", buf), \
                mock.patch("tools.gen.eleven.speech") as make, \
                mock.patch("tools.gen.speech_check.measure", return_value=slow), \
                mock.patch("tools.gen.listen.listen_speech", return_value=Verdict(True, "a man", [], "gemini-x")) as heard:
            run.run_jobs(jobs)
        self.assertNotIn("speaker", make.call_args.kwargs)
        self.assertNotIn("pace_min", make.call_args.kwargs)
        self.assertEqual(heard.call_args.kwargs["gender"], "male")
        text = buf.getvalue()
        self.assertIn("1.3 words/s", text)
        self.assertNotIn("slow", text)  # pace_min 1.0 lets this line breathe
        self.assertIn("gemini-x", text)


if __name__ == "__main__":
    unittest.main()
