"""Falconix engine v0.3 - ElevenLabs TTS"""
import os, json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST, PORT = "127.0.0.1", 8765
VERSION = "0.3.0"

class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()

    def _json(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code); self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers(); self.wfile.write(data)

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {"status": "online", "version": VERSION})

    def do_POST(self):
        if self.path == "/api/save-keys":
            length = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(length))
            
            # Write the .env file automatically
            with open(".env", "w") as f:
                f.write(f"ELEVENLABS_API_KEY={data.get('api_key', '')}\n")
                f.write(f"ELEVENLABS_VOICE_ID={data.get('voice_id', '')}\n")
                f.write(f"ELEVENLABS_MODEL_ID={data.get('model_id', 'eleven_multilingual_v2')}\n")
            
            self._json(200, {"status": "saved"})

if __name__ == "__main__":
    print(f"Falconix engine v{VERSION} on http://{HOST}:{PORT}")
    ThreadingHTTPServer((HOST,PORT), Handler).serve_forever()
