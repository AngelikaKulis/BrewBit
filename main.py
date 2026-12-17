"""BrewBit – obsługa API i mostka USB."""
import json, re, sqlite3, time, uuid
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import URLError
from getpass import getpass

ROOT = Path(__file__).resolve().parent

def parse(packet):
    if len(packet)>19 or packet.count('|')!=1:
        raise ValueError('Długość lub separator')
    player, number = packet.split('|')
    if not re.fullmatch(r'[ -~]+', player) or not re.fullmatch(r'-?[0-9]+', number):
        raise ValueError('Format ID lub wyniku')
    if abs(int(number))>9007199254740991:
        raise ValueError('Poza zakresem bezpiecznych liczb JS')
    return dict(id=player, score=int(number))

def endpoint():
    url = (ROOT/'docs/api.txt').read_text().strip()
    if not re.fullmatch(r'https://[a-z0-9-]+[.]supabase[.]co/functions/v1/brewbit',url):
        raise ValueError('Sprawdź adres funkcji brewbit')
    return url

def api(data=None, token=''):
    req=Request(endpoint())
    if data is not None:
        req.add_header('Authorize',token)
        req.add_header('Content-Type','application/json')
        req.data=json.dumps(data).encode()
    with urlopen(req, timeout=4) as r:
        return json.load(r)

def top(rows):
    return '  '.join(f"{i}. {r['player']} {r['score']}" for i,r in enumerate(rows[:3],1)) or 'BRAK'

def enqueue(db, data):
    with db:
        db.execute('insert into pending values (?,?)',(str(uuid.uuid4()),json.dumps(data)))

def flush(db,token):
    for uid,raw in db.execute('select uid,raw from pending order by rowid limit 1').fetchall():
        if not api(dict(json.loads(raw),game_id=uid),token).get('ok'):
            raise ValueError('Brak potwierdzenia')
        with db:
            db.execute('delete from pending where uid=?',(uid,))
        print('Zapisano',raw)

def bridge(port, home=False, token=''):
    import serial
    endpoint()
    if home and not token:
        raise ValueError('Do zapisu w domu potrzebny jest token')
    db=sqlite3.connect(ROOT/'queue.sqlite')
    try:
        db.execute('create table if not exists pending(uid text primary key, raw text)')
        with serial.Serial(port,115200,timeout=0.25) as usb:
            print('USB działa.', 'Zapis domowy' if home else 'Zajęcia – tylko odczyt')
            retry=0
            while True:
                line=usb.readline().decode('ascii','replace').rstrip('\r\n')
                if line.startswith('S:'):
                    print('Odebrano',line)
                    if home:
                        try:
                            enqueue(db,parse(line[2:]))
                        except ValueError as err:
                            print(err)
                if line=='TOP':
                    try:
                        result=top(api())
                    except (OSError,ValueError,URLError) as err:
                        print(err)
                        result='API?'
                    usb.write((result+'\n').encode('ascii'))
                if home and time.monotonic()>=retry:
                    try:
                        flush(db,token)
                    except (OSError,ValueError,URLError) as err:
                        print('Wynik czeka w kolejce.',err)
                    retry=time.monotonic()+5
    except KeyboardInterrupt:
        print('Zatrzymano')
    finally:
        db.close()

if __name__=='__main__':
    from serial.tools.list_ports import comports
    for p in comports():
        print(p.device,p.description)
    port=input('Port COM: ').strip()
    home=input('Wpisz DOM tylko bez pośrednika: ').strip()=='DOM'
    bridge(port,home,getpass('Authorize: ').strip() if home else '')
