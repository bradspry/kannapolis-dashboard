"""The server's systemd units keep their hardening: gas_prices.py runs code downloaded from main. Offline."""
import configparser
import unittest
from pathlib import Path

TIMER = Path(__file__).resolve().parents[1] / "timer"


class TimerUnitsTest(unittest.TestCase):
    def test_services_are_hardened(self):
        for unit in ("kdash-gas.service", "kdash-refresh.service"):
            cfg = configparser.ConfigParser(interpolation=None)
            cfg.read(TIMER / unit)
            service = cfg["Service"]
            with self.subTest(unit=unit):
                self.assertEqual(service.get("NoNewPrivileges"), "yes")
                self.assertEqual(service.get("PrivateTmp"), "yes")
                self.assertEqual(service.get("ProtectSystem"), "full")


if __name__ == "__main__":
    unittest.main()
