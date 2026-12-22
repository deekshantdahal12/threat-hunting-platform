"""Public lists of risky networks, downloaded once a day.

Only the lists are downloaded. No address from this computer is sent anywhere.
"""

import ipaddress
import urllib.request

FEEDS = {
    "Spamhaus DROP": "https://www.spamhaus.org/drop/drop.txt",
    "Tor exit nodes": "https://check.torproject.org/torbulkexitlist",
}


def parse_feed(text: str) -> list:
    networks = []
    for line in text.splitlines():
        value = line.split(";")[0].split("#")[0].strip()
        try:
            networks.append(ipaddress.ip_network(value))
        except ValueError:
            continue
    return networks


class WatchList:
    def __init__(self):
        self.networks = {}
        self.errors = {}

    def refresh(self):
        for name, url in FEEDS.items():
            try:
                request = urllib.request.Request(url, headers={"User-Agent": "threat-hunting-platform"})
                with urllib.request.urlopen(request, timeout=15) as response:
                    networks = parse_feed(response.read().decode("utf-8", "replace"))
                if not networks:
                    raise ValueError("the list was empty")
                self.networks[name] = networks
                self.errors.pop(name, None)
            except (OSError, ValueError) as exc:
                self.errors[name] = str(exc)
                print(f"[Feeds] {name}: {exc}")

    def match(self, value: str):
        """Name of the list that contains an address, or None."""
        try:
            address = ipaddress.ip_address(value or "")
        except ValueError:
            return None
        for name, networks in self.networks.items():
            if any(address in network for network in networks):
                return name
        return None

    def status(self) -> list:
        return [{"name": name, "ok": name in self.networks, "entries": len(self.networks.get(name, [])),
                 "error": self.errors.get(name)} for name in FEEDS]


watch_list = WatchList()
