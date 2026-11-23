"""Falconix local engine - starter. Standard library only."""
import ctypes
import json
import os
import platform
import shutil
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST, PORT = "127.0.0.1", 8765
VERSION = "0.1.0"
ALLOWED_HOSTS = ("localhost", "127.0.0.1")
ALLOWED_SUFFIXES = (".app.github.dev", ".netlify.app")
_cache = {}


def ram_gb():
    try:
        if os.name == "nt":
            class MS(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]
            m = MS()
            m.dwLength = ctypes.sizeof(MS)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
            return round(m.ullTotalPhys / 2**30, 1), round(m.ullAvailPhys / 2**30, 1)
        with open("/proc/meminfo") as f:
            info = {l.split(":")[0]: int(l.split()[1]) for l in f}
        return round(info["MemTotal"] / 2**20, 1), round(info["MemAvailable"] / 2**20, 1)
    except Exception:
        return None, None


def cpu_name():
    if "cpu" in _cache:
        return _cache["cpu"]
    name = platform.processor() or "unknown"
    if os.name == "nt":
        try:
            out = subprocess.run(
                ["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor).Name"],
                capture_output=True, text=True, timeout=10,
            ).stdout.strip()
            if out:
                name = out
        except Exception:
            pass
    _cache["cpu"] = name
    return name


def hardware():
    total, avail = ram_gb()
    disk = shutil.disk_usage(os.getcwd())
    cuda = shutil.which("nvidia-smi") is not None
    return {
        "os": f"{platform.system()} {platform.release()}",
        "python": platform.python_version(),
        "cpu": cpu_name(),
        "cores": os.cpu_count(),
        "ram_total_gb": total,
        "ram_available_gb": avail,
        "disk_free_gb": round(disk.free / 2**30, 1),
        "cuda_detected": cuda,
        "execution_mode": "gpu" if cuda else "cpu",
    }


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        origin = self.headers.get("Origin", "")
        host = origin.split("://")[-1].split(":")[0]
        if host in ALLOWED_HOSTS or host.endswith(ALLOWED_SUFFIXES):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {"status": "online", "version": VERSION})
        elif self.path == "/hardware":
            self._json(200, hardware())
        else:
            self._json(404, {"error": "not found"})


if __name__ == "__main__":
    print(f"Falconix engine running on http://{HOST}:{PORT}  (press Ctrl+C to stop)")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
