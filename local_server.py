"""Serve the outreach hub with read-only sample data for local development."""

import json
from datetime import date, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


SITE_DIRECTORY = Path(__file__).resolve().parent / "outreach-hub"
TODAY = date.today()
MOCK_DATA = {
    "/api/events": [
        {
            "id": "event-1",
            "Name": "Creative careers workshop",
            "Location": "Manchester",
            "Date": (TODAY + timedelta(days=30)).isoformat(),
            "People": ["champion-1"],
        },
        {
            "id": "event-2",
            "Name": "Student studio tour",
            "Location": "Salford",
            "Date": (TODAY - timedelta(days=30)).isoformat(),
            "People": ["champion-2"],
        },
    ],
    "/api/champions": [
        {"id": "champion-1", "Name": "Alex Taylor", "Location": "Manchester",
         "Role": "Producer", "Email": "alex@example.com"},
        {"id": "champion-2", "Name": "Sam Morgan", "Location": "Salford",
         "Role": "Engineer", "Email": "sam@example.com"},
    ],
    "/api/objectives": [
        {"id": "objective-1", "Objective": "Introduce students to creative careers"}
    ],
    "/api/key-results": [
        {"id": "result-1", "ObjectiveID": "objective-1",
         "Result": "Run four student workshops", "Progress": 50,
         "Notes": "Two workshops completed."}
    ],
    "/api/resources": {"objects": []},
}
API_PATHS = {
    "OUTREACH_API_URL": "/api/events",
    "ADD_OUTREACH_EVENT_API_URL": "/api/events",
    "REMOVE_OUTREACH_EVENT_API_URL": "/api/events",
    "UPDATE_OUTREACH_EVENT_API_URL": "/api/events",
    "OUTREACH_CHAMPIONS_API_URL": "/api/champions",
    "ADD_OUTREACH_CHAMPION_API_URL": "/api/champions",
    "UPDATE_OUTREACH_CHAMPION_API_URL": "/api/champions",
    "GET_OBJECTIVES_API_URL": "/api/objectives",
    "GET_KEY_RESULTS_API_URL": "/api/key-results",
    "SET_KEY_RESULTS_API_URL": "/api/key-results",
    "EVENT_RESOURCES_API_URL": "/api/resources",
    "UPLOAD_RESOURCE_API_URL": "/api/resources",
}


class LocalHandler(SimpleHTTPRequestHandler):
    def send_content(self, content, content_type, status=200):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/config.js":
            config = "\n".join(
                f"window.{name} = new URL({json.dumps(value)}, window.location.origin).href;"
                for name, value in API_PATHS.items()
            )
            self.send_content(config.encode(), "application/javascript; charset=utf-8")
        elif path in MOCK_DATA:
            self.send_content(json.dumps(MOCK_DATA[path]).encode(), "application/json")
        elif path.startswith("/api/"):
            self.send_error(404, "Unknown mock API endpoint")
        else:
            super().do_GET()

    def reject_write(self):
        self.send_error(405, "The local mock API is read-only")

    do_POST = reject_write
    do_PUT = reject_write
    do_DELETE = reject_write


if __name__ == "__main__":
    handler = partial(LocalHandler, directory=str(SITE_DIRECTORY))
    with ThreadingHTTPServer(("127.0.0.1", 8000), handler) as server:
        print("Serving the outreach hub at http://127.0.0.1:8000", flush=True)
        server.serve_forever()
