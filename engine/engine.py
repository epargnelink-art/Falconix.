"""Falconix local engine v0.2 - standard library only (no pip installs)."""
import ctypes
import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HOST, PORT = "127.0.0.1", 8765
VERSION = "0.2.0"
BASE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(BASE, "data")
CONFIG = os.path.join(BASE, "config.json")
INDEX = os.path.join(DATA, "assets.json")
USAGE = os.path.join(DATA, "usage.json")
LOG = os.path.join(BASE, "engine.log")
MAX_UPLOAD = 4 * 1024 ** 3
MAX_TEST_CHARS = 600
LOCK = threading.Lock()

KINDS = {
    "voice": {".wav", ".mp3", ".m4a", ".aac", ".ogg", ".opus", ".flac", ".mp4", ".mov", ".mkv"},
    "video": {".mp4", ".mov", ".mkv", ".webm", ".avi"},
    "image": {".png", ".jpg", ".jpeg", ".webp"},
}
ALLOWED_HOSTS = {"127.0.0.1:8765", "localhost:8765"}
DEFAULT_ORIGINS = {
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://falconixxom.netlify.app",
}
ORIGIN_PATTERNS = [re.compile(r"^https://shiny-goggles-[a-z0-9]+-3000\.app\.github\.dev$")]

os.makedirs(DATA, exist_ok=True)
_cache = {}


class BadRequest(Exception):
    pass


def log(msg):
    try:
        if os.path.exists(LOG) and os.path.getsize(LOG) > 1000000:
            os.replace(LOG, LOG + ".old")
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + str(msg) + "\n")
    except OSError:
        pass


def load_json(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=2)
    os.replace(tmp, path)


def run(cmd, timeout=120):
    flags = 0x08000000 if os.name == "nt" else 0
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, creationflags=flags)


def origin_allowed(origin):
    if not origin:
        return False
    extra = set(load_json(CONFIG, {}).get("allowed_origins", []))
    if origin in DEFAULT_ORIGINS or origin in extra:
        return True
    return any(p.match(origin) for p in ORIGIN_PATTERNS)


def ram_gb():
    try:
        if os.name == "nt":
            class MS(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]
            m = MS()
            m.dwLength = ctypes.sizeof(MS)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
            return round(m.ullTotalPhys / 2 ** 30, 1), round(m.ullAvailPhys / 2 ** 30, 1)
        with open("/proc/meminfo") as f:
            info = {l.split(":")[0]: int(l.split()[1]) for l in f}
        return round(info["MemTotal"] / 2 ** 20, 1), round(info["MemAvailable"] / 2 ** 20, 1)
    except Exception:
        return None, None


def cpu_name():
    if "cpu" in _cache:
        return _cache["cpu"]
    name = platform.processor() or "unknown"
    if os.name == "nt":
        try:
            out = run(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor).Name"], 15).stdout.strip()
            if out:
                name = out
        except Exception:
            pass
    _cache["cpu"] = name
    return name


def hardware():
    total, avail = ram_gb()
    cuda = shutil.which("nvidia-smi") is not None
    return {
        "os": "%s %s" % (platform.system(), platform.release()),
        "python": platform.python_version(),
        "cpu": cpu_name(),
        "cores": os.cpu_count(),
        "ram_total_gb": total,
        "ram_available_gb": avail,
        "disk_free_gb": round(shutil.disk_usage(BASE).free / 2 ** 30, 1),
        "cuda_detected": cuda,
        "execution_mode": "gpu" if cuda else "cpu",
        "ffmpeg": shutil.which("ffmpeg") is not None,
    }


def month_key():
    return time.strftime("%Y-%m")


def public_settings():
    cfg = load_json(CONFIG, {})
    return {
        "has_key": bool(cfg.get("elevenlabs_api_key")),
        "voice_id": cfg.get("voice_id", ""),
        "model_id": cfg.get("model_id", "eleven_multilingual_v2"),
        "chars_this_month": load_json(USAGE, {}).get(month_key(), 0),
        "version": VERSION,
    }


def synthesize(text):
    cfg = load_json(CONFIG, {})
    key, vid = cfg.get("elevenlabs_api_key"), cfg.get("voice_id")
    model = cfg.get("model_id") or "eleven_multilingual_v2"
    if not key or not vid:
        raise BadRequest("Save your ElevenLabs API key and voice ID first")
    digest = hashlib.sha256(("%s|%s|%s" % (vid, model, text)).encode("utf-8")).hexdigest()
    cache_dir = os.path.join(DATA, "audio_cache")
    os.makedirs(cache_dir, exist_ok=True)
    path = os.path.join(cache_dir, digest + ".mp3")
    if os.path.exists(path):
        with open(path, "rb") as f:
            return f.read(), True
    url = "https://api.elevenlabs.io/v1/text-to-speech/%s?output_format=mp3_44100_128" % vid
    body = json.dumps({"text": text, "model_id": model}).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "xi-api-key": key, "Content-Type": "application/json",
        "Accept": "audio/mpeg", "User-Agent": "Falconix/" + VERSION})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            audio = r.read()
    except urllib.error.HTTPError as e:
        raise BadRequest("ElevenLabs error %s: %s" % (e.code, e.read().decode("utf-8", "replace")[:300]))
    except urllib.error.URLError as e:
        raise BadRequest("Cannot reach ElevenLabs: %s" % e.reason)
    with open(path, "wb") as f:
        f.write(audio)
    with LOCK:
        usage = load_json(USAGE, {})
        usage[month_key()] = usage.get(month_key(), 0) + len(text)
        save_json(USAGE, usage)
    return audio, False


def safe_name(raw):
    base = os.path.basename(raw.replace("\\", "/"))
    base = re.sub(r"[^A-Za-z0-9._ -]", "_", base).strip(" .")
    return base[:120] or "file"


def audio_check(path, seconds):
    try:
        err = run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-vn", "-af", "volumedetect", "-f", "null", "-"], 900).stderr
        mean = re.search(r"mean_volume:\s*(-?[\d.]+) dB", err)
        peak = re.search(r"max_volume:\s*(-?[\d.]+) dB", err)
        notes = []
        if seconds is not None and seconds < 30:
            notes.append("very short (under 30 s)")
        if mean and float(mean.group(1)) < -32:
            notes.append("quiet recording")
        if peak and float(peak.group(1)) > -0.5:
            notes.append("possible clipping")
        return "OK" if not notes else "; ".join(notes)
    except Exception:
        return "check failed"


def describe(kind, path, name):
    info = {"kind": kind, "name": name, "size_mb": round(os.path.getsize(path) / 1048576, 1),
            "seconds": None, "check": "", "added": time.strftime("%Y-%m-%d %H:%M")}
    if shutil.which("ffprobe"):
        try:
            out = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], 60).stdout.strip()
            info["seconds"] = round(float(out))
        except Exception:
            pass
    if kind == "voice" and shutil.which("ffmpeg") and (info["seconds"] or 0) < 1800:
        info["check"] = audio_check(path, info["seconds"])
    return info


def index_add(info):
    with LOCK:
        items = [a for a in load_json(INDEX, []) if not (a["kind"] == info["kind"] and a["name"] == info["name"])]
        items.append(info)
        save_json(INDEX, items)


class Handler(BaseHTTPRequestHandler):
    server_version = "FalconixEngine/" + VERSION

    def log_message(self, fmt, *args):
        log("%s %s" % (self.address_string(), fmt % args))

    def _origin(self):
        return self.headers.get("Origin", "")

    def _cors(self):
        origin = self._origin()
        if origin and origin_allowed(origin):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Expose-Headers", "X-Cache")

    def _send(self, code, body, ctype="application/json", extra=None):
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, code, obj):
        self._send(code, json.dumps(obj).encode("utf-8"))

    def _guard(self, public=False):
        if self.headers.get("Host", "") not in ALLOWED_HOSTS:
            self._json(403, {"error": "bad host"})
            return False
        origin = self._origin()
        if origin:
            if not origin_allowed(origin):
                self._json(403, {"error": "origin not allowed"})
                return False
            return True
        if public:
            return True
        self._json(403, {"error": "origin required"})
        return False

    def _read_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > 1000000:
            raise BadRequest("bad request size")
        return json.loads(self.rfile.read(n).decode("utf-8"))

    def do_OPTIONS(self):
        if self.headers.get("Host", "") not in ALLOWED_HOSTS or not origin_allowed(self._origin()):
            self.send_response(403)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/health":
            if self._guard(public=True):
                self._json(200, {"status": "online", "version": VERSION})
        elif path == "/hardware":
            if self._guard(public=True):
                self._json(200, hardware())
        elif path == "/settings":
            if self._guard():
                self._json(200, public_settings())
        elif path == "/assets":
            if self._guard():
                self._json(200, {"assets": load_json(INDEX, [])})
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self):
        url = urlparse(self.path)
        if not self._guard():
            return
        try:
            if url.path == "/settings":
                self.post_settings()
            elif url.path == "/voice/test":
                self.post_voice_test()
            elif url.path == "/upload":
                self.post_upload(parse_qs(url.query))
            elif url.path == "/delete":
                self.post_delete()
            else:
                self._json(404, {"error": "not found"})
        except BadRequest as e:
            self._json(400, {"error": str(e)})
        except Exception as e:
            log("ERROR %s: %s" % (url.path, e))
            self._json(500, {"error": str(e)[:300]})

    def post_settings(self):
        d = self._read_json()
        cfg = load_json(CONFIG, {})
        key = str(d.get("api_key", "")).strip()
        if key:
            if not re.fullmatch(r"[A-Za-z0-9_-]{20,200}", key):
                raise BadRequest("That does not look like an ElevenLabs API key")
            cfg["elevenlabs_api_key"] = key
        vid = str(d.get("voice_id", cfg.get("voice_id", ""))).strip()
        if vid and not re.fullmatch(r"[A-Za-z0-9]{10,40}", vid):
            raise BadRequest("Voice ID looks invalid")
        cfg["voice_id"] = vid
        mid = str(d.get("model_id", cfg.get("model_id", ""))).strip() or "eleven_multilingual_v2"
        if not re.fullmatch(r"[A-Za-z0-9_.-]{3,60}", mid):
            raise BadRequest("Model ID looks invalid")
        cfg["model_id"] = mid
        with LOCK:
            save_json(CONFIG, cfg)
        self._json(200, public_settings())

    def post_voice_test(self):
        text = str(self._read_json().get("text", "")).strip()
        if not text:
            raise BadRequest("Text is empty")
        if len(text) > MAX_TEST_CHARS:
            raise BadRequest("Test text is limited to %d characters" % MAX_TEST_CHARS)
        audio, hit = synthesize(text)
        self._send(200, audio, "audio/mpeg", {"X-Cache": "HIT" if hit else "MISS"})

    def post_upload(self, q):
        kind = (q.get("kind") or [""])[0]
        if kind not in KINDS:
            raise BadRequest("Unknown upload type")
        name = safe_name((q.get("name") or [""])[0])
        ext = os.path.splitext(name)[1].lower()
        if ext not in KINDS[kind]:
            raise BadRequest("File type %s is not accepted for %s" % (ext or "(none)", kind))
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            raise BadRequest("Empty upload")
        if length > MAX_UPLOAD:
            raise BadRequest("File is larger than 4 GB")
        folder = os.path.join(DATA, "uploads", kind)
        os.makedirs(folder, exist_ok=True)
        if os.path.exists(os.path.join(folder, name)):
            stem, e = os.path.splitext(name)
            name = "%s_%d%s" % (stem, int(time.time()), e)
        path = os.path.join(folder, name)
        left = length
        with open(path, "wb") as f:
            while left > 0:
                chunk = self.rfile.read(min(1 << 20, left))
                if not chunk:
                    break
                f.write(chunk)
                left -= len(chunk)
        if left > 0:
            os.remove(path)
            raise BadRequest("Upload was interrupted")
        info = describe(kind, path, name)
        index_add(info)
        self._json(200, info)

    def post_delete(self):
        d = self._read_json()
        kind, name = str(d.get("kind", "")), str(d.get("name", ""))
        with LOCK:
            items = load_json(INDEX, [])
            hit = [a for a in items if a["kind"] == kind and a["name"] == name]
            if not hit or os.path.basename(name) != name:
                raise BadRequest("Asset not found")
            path = os.path.join(DATA, "uploads", kind, name)
            if os.path.exists(path):
                os.remove(path)
            save_json(INDEX, [a for a in items if a not in hit])
        self._json(200, {"deleted": name})


if __name__ == "__main__":
    log("Engine %s starting on %s:%d" % (VERSION, HOST, PORT))
    print("Falconix engine %s running on http://%s:%d (press Ctrl+C to stop)" % (VERSION, HOST, PORT))
    try:
        ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
    except OSError as e:
        log("Cannot start: %s" % e)
        print("Cannot start:", e)
