import json
import sys
import threading
import unittest
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from local_server import LocalHandler, SITE_DIRECTORY


class LocalServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(
            ("127.0.0.1", 0), partial(LocalHandler, directory=str(SITE_DIRECTORY))
        )
        cls.thread = threading.Thread(target=cls.server.serve_forever)
        cls.thread.start()
        cls.base_url = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.thread.join()
        cls.server.server_close()

    def get_json(self, path):
        with urlopen(self.base_url + path) as response:
            return json.load(response)

    def test_site_config_and_related_sample_data(self):
        with urlopen(self.base_url + "/") as response:
            self.assertIn(b"BBC Outreach Hub", response.read())
        with urlopen(self.base_url + "/config.js") as response:
            config = response.read().decode()
        self.assertIn('window.OUTREACH_API_URL = new URL("/api/events"', config)
        self.assertIn('window.EVENT_RESOURCES_API_URL = new URL("/api/resources"', config)

        champions = self.get_json("/api/champions")
        events = self.get_json("/api/events")
        self.assertTrue(events)
        self.assertIn(events[0]["People"][0], [champion["id"] for champion in champions])
        objectives = self.get_json("/api/objectives")
        results = self.get_json("/api/key-results")
        self.assertEqual(results[0]["ObjectiveID"], objectives[0]["id"])
        self.assertEqual(self.get_json("/api/resources?prefix=event-1/"), {"objects": []})

    def test_mutations_are_rejected(self):
        for method in ("POST", "PUT", "DELETE"):
            with self.subTest(method=method):
                request = Request(self.base_url + "/api/events", method=method)
                with self.assertRaises(HTTPError) as error:
                    urlopen(request)
                self.assertEqual(error.exception.code, 405)
                error.exception.close()


if __name__ == "__main__":
    unittest.main()
