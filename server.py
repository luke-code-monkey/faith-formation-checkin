"""
Local development server with built-in /api/roster SharePoint proxy.
Run:  python server.py
Open: http://localhost:8000
"""
import http.server
import json
import urllib.request
import urllib.error

PORT = 8000
SHAREPOINT_DOWNLOAD_URL = "https://resec-my.sharepoint.com/:x:/g/personal/kkleintank_res-ec_org/IQD1Axg4WHU7TKHDLpIFXBhVAZJ23bZM4LWXYJawHRU3g-E?download=1"


class CheckInHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?")[0] == "/api/roster":
            self.proxy_sharepoint()
        else:
            super().do_GET()

    def proxy_sharepoint(self):
        req = urllib.request.Request(
            SHAREPOINT_DOWNLOAD_URL,
            headers={"User-Agent": "Mozilla/5.0 (compatible; FaithFormationCheckIn/1.0)"},
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                content_type = (resp.headers.get("Content-Type") or "").lower()
                data = resp.read()

                if "text/html" in content_type:
                    self.send_json(
                        403,
                        "SharePoint returned a sign-in page. Make sure the link is set to 'Anyone with the link can view'.",
                    )
                    return

                self.send_response(200)
                self.send_header(
                    "Content-Type",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                )
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
        except urllib.error.HTTPError as e:
            self.send_json(e.code, f"SharePoint returned HTTP {e.code}.")
        except Exception as e:
            self.send_json(502, f"Failed to reach SharePoint: {e}")

    def send_json(self, status, message):
        payload = json.dumps({"error": message}).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


if __name__ == "__main__":
    print(f"Serving Faith Formation Check-In at http://localhost:{PORT}")
    http.server.ThreadingHTTPServer(("", PORT), CheckInHandler).serve_forever()
