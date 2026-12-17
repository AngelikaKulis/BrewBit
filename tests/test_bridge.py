"""Testy BrewBit. Uruchom z katalogu projektu przez python tests/test_bridge.py."""
import importlib.util
import io
import sqlite3
import sys
import tempfile
import unittest
from contextlib import closing, redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('brew_tested', ROOT/'main.py')
brew = importlib.util.module_from_spec(spec)
spec.loader.exec_module(brew)


class BridgeTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        (self.folder/'docs').mkdir()
        (self.folder/'docs/api.txt').write_text('https://test.supabase.co/functions/v1/brewbit')
        self.http = Mock()
        self.clock = 0

    def usb(self, *messages, home=False):
        from unittest.mock import MagicMock
        port = MagicMock()
        lines = iter(messages)
        def receive():
            self.clock += 6
            try:
                return (next(lines)+'\r\n').encode('ascii')
            except StopIteration:
                raise KeyboardInterrupt
        port.__enter__.return_value = port
        port.readline.side_effect = receive
        serial = SimpleNamespace(Serial=Mock(return_value=port))
        with patch.dict(sys.modules, {'serial':serial}), patch.object(brew,'ROOT',self.folder), \
             patch.object(brew,'api',self.http), patch.object(brew,'time',SimpleNamespace(monotonic=lambda:self.clock)), \
             patch.object(brew,'urlopen',side_effect=AssertionError('Sieć wyłączona')), redirect_stdout(io.StringIO()):
            brew.bridge('SIM',home,'test' if home else '')
        serial.Serial.assert_called_once_with('SIM',115200,timeout=0.25)
        return [call.args[0] for call in port.write.call_args_list]

    def pending(self):
        with closing(sqlite3.connect(self.folder/'queue.sqlite')) as db:
            return db.execute('select uid from pending').fetchall()

    def test_01_format(self):
        self.assertEqual(brew.parse('001|-5'),{'id':'001','score':-5})
        self.assertEqual(brew.parse('1'*16+'|42')['score'],42)
        for msg in ('1'*17+'|42','|20','x|1|2','x|4.5','ą|2'):
            with self.assertRaises(ValueError):
                brew.parse(msg)

    def test_02_zajecia_bez_zapisu(self):
        self.usb('S:001|42')
        self.http.assert_not_called()
        self.assertEqual(self.pending(),[])

    def test_03_podium(self):
        self.http.return_value = [dict(player=p,score=s) for p,s in
                                  [('TEST04',150),('TEST02',120),('TEST03',110),('TEST01',95)]]
        self.assertEqual(self.usb('TOP'),[b'1. TEST04 150  2. TEST02 120  3. TEST03 110\n'])
        self.http.assert_called_once_with()

    def test_04_pusty_ranking(self):
        self.http.return_value = []
        self.assertEqual(self.usb('TOP'),[b'BRAK\n'])

    def test_05_awaria_odczytu(self):
        self.http.side_effect = TimeoutError()
        self.assertEqual(self.usb('TOP'),[b'API?\n'])

    def test_06_dom(self):
        self.http.return_value = {'ok':True}
        self.usb('S:001|-5',home=True)
        self.assertEqual(self.http.call_count,1)
        data,token = self.http.call_args.args
        self.assertEqual((data['id'],data['score'],token),('001',-5,'test'))
        self.assertEqual(self.pending(),[])

    def test_07_bledna_wiadomosc(self):
        self.usb('S:001|abc',home=True)
        self.http.assert_not_called()
        self.assertEqual(self.pending(),[])

    def test_08_ponowienie_po_restarcie(self):
        # Symulujemy serwer, który zapisał wynik, ale pierwsza odpowiedź zaginęła.
        records = {}
        def save(data,token):
            records.setdefault(data['game_id'],data.copy())
            if self.http.call_count == 1:
                raise TimeoutError()
            return {'ok':True}
        self.http.side_effect = save
        self.usb('S:001|42',home=True)
        self.assertEqual(self.pending(),[(next(iter(records)),)])
        self.usb('S:002|60')  # ZAJECIA nie opróżniają kolejki DOM
        self.assertEqual(self.http.call_count,1)
        self.usb('','',home=True)
        self.assertEqual(self.http.call_count,2)
        self.assertEqual(self.http.call_args_list[0],self.http.call_args_list[1])
        self.assertEqual(len(records),1)
        self.assertEqual(self.pending(),[])


if __name__ == '__main__':
    unittest.main(verbosity=2)
