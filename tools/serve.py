#!/usr/bin/env python3
"""Static file server for the game that tells the browser not to cache.

`python3 -m http.server` lets Chrome keep old copies of the JS modules, so a code
change can look like it did nothing until a hard reload (Cmd+Shift+R).
"""
import http.server
import os
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    try:
        httpd = http.server.ThreadingHTTPServer(("", PORT), NoCacheHandler)
    except OSError as err:
        if err.errno == 48 or "in use" in str(err):
            print(f"Le port {PORT} est déjà pris (sans doute un ancien serveur du jeu).")
            print(f"Pour l'arrêter :  kill $(lsof -t -iTCP:{PORT} -sTCP:LISTEN)")
            print("Puis relance :     npm start")
            sys.exit(1)
        raise
    with httpd:
        print(f"Sonic Retro Adventure : http://localhost:{PORT}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
