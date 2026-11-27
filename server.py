"""
Optional local server for CampusFest Growth Center.
Serves static files AND provides POST /api/reload-excel to re-parse Attendee Dataset.xlsx live.
"""
import http.server
import json
import os
import socketserver
from build_data import build

PORT = 8080
BASE_DIR = os.path.dirname(os.path.abspath(__file__))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def do_POST(self):
        if self.path == '/api/reload-excel':
            try:
                dm_cnt, ppl_cnt, chk_cnt = build()
                body = json.dumps({
                    'ok': True,
                    'daily_rows': dm_cnt,
                    'ext_people': ppl_cnt,
                    'verified_checkins': chk_cnt
                }).encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except Exception as exc:
                body = json.dumps({'ok': False, 'error': str(exc)}).encode('utf-8')
                self.send_response(500)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(body)
        else:
            self.send_error(404)


if __name__ == '__main__':
    with socketserver.TCPServer(('127.0.0.1', PORT), Handler) as httpd:
        print(f'Serving CampusFest Growth Center at http://127.0.0.1:{PORT}')
        httpd.serve_forever()
