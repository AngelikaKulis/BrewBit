# BrewBit • zręcznościowa gra w kawiarnię

BrewBit to gra zręcznościowa na micro:bit. Przycisk A rozpoczyna grę, a B w menu wyświetla podium przez USB.

## Uruchomienie
1. Wgraj plik HEX z katalogu microbit na płytkę. Jeśli zmieniasz ID w main.ts, pobierz ponownie HEX w MakeCode.
2. W środowisku Python 3.11 uruchom w katalogu projektu `python -m pip install -r requirements.txt`, a potem `python main.py`. Wybierz port płytki. Podczas zajęć z pośrednikiem pozostaw pole trybu puste. Tryb DOM zapisuje wyniki przez USB i wymaga prywatnego tokenu.
3. Uruchom stronę poleceniem `python -m http.server 8000 --bind 127.0.0.1 --directory docs` w osobnym terminalu. Otwórz http://127.0.0.1:8000/. Uruchomienie HTML dwuklikiem włącza demo.
4. Strona i mostek korzystają z publicznego adresu funkcji w docs/api.txt. Przy własnym wdrożeniu uruchom database/schema.sql w Supabase, ustaw sekret BREW_TOKEN i wdróż funkcję z supabase/functions/brewbit/index.ts jako brewbit. Wyłącz sprawdzanie JWT tylko dla niej. GET zwraca ranking, GET z ?view=history zwraca historię. POST wymaga nagłówka Authorize. Używaj pseudonimów, bo odczyt jest publiczny.

## C4 • kontekst
```mermaid
C4Context
Person(p,"Gracz","Przygotowuje kawę i sprawdza podium")
System(b,"BrewBit","Gra, zapis i prezentacja wyników")
System_Ext(g,"Pośrednik prowadzącego","Odbiera pakiet radiowy")
Person(v,"Widz","Ogląda ranking")
Rel(p,b,"Gra i odczytuje TOP 3")
Rel(b,g,"Wysyła ID i wynik","Radio 67")
Rel(g,b,"Przekazuje wynik","HTTPS POST")
Rel(v,b,"Otwiera ranking","HTTPS")
```

## C4 • kontenery
```mermaid
C4Container
Person(p,"Gracz")
System_Ext(g,"Pośrednik prowadzącego")
System_Boundary(b,"BrewBit") {
Container(m,"Gra","MakeCode","Sterowanie, punkty i LED")
Container(u,"Mostek na PC","Python i PySerial","TOP 3 i domowa kolejka")
Container(a,"API","Supabase Edge Function","Sprawdza i zapisuje wyniki")
ContainerDb(d,"Historia i ranking","PostgreSQL","Wyniki gier i rekordy")
Container(w,"Strona","GitHub Pages i JS","Wyświetla TOP 100")
}
Rel(p,m,"Gra")
Rel(m,g,"ID i wynik","Radio 67")
Rel(g,a,"Wynik","HTTPS POST")
Rel(m,u,"TOP i kopia wyniku","USB")
Rel(u,m,"Podium","USB")
Rel(u,a,"GET oraz POST tylko w domu","HTTPS")
Rel(a,d,"Zapis i odczyt","Data API")
Rel(w,a,"Pobiera ranking","HTTPS GET")
Rel(p,w,"Otwiera stronę")
```

## C4 • komponenty mostka
```mermaid
C4Component
Container(m,"Gra","MakeCode")
Container(a,"API","Supabase")
Container_Boundary(u,"Mostek Python") {
Component(s,"bridge","PySerial","Obsługa USB")
Component(q,"parse, enqueue, flush","Python i SQLite","Walidacja i ponawianie w domu")
Component(h,"api","urllib","Wymiana JSON")
Component(t,"top","Python","Formatowanie podium")
}
Rel(m,s,"Przekazuje polecenia")
Rel(s,q,"Zleca zapis domowy")
Rel(q,h,"POST z UUID")
Rel(s,h,"Zleca GET")
Rel(h,a,"Wysyła żądanie","HTTPS")
Rel(s,t,"Przekazuje wyniki")
Rel(s,m,"Odsyła tekst podium")
```

## Przebieg na zajęciach
```mermaid
sequenceDiagram
participant M as Microbit
participant G as Pośrednik
participant A as API
participant D as Baza
participant U as Python
M->>G: Jeden pakiet 001|42
G->>A: POST JSON
A->>D: INSERT
D-->>A: Zapisano
A-->>G: 200
M->>U: B / TOP
U->>A: GET
A->>D: SELECT
D-->>A: Rekordy
A-->>U: JSON
U-->>M: TOP 3 przez USB
```

Pliki źródłowe diagramów są w tym README. Tryb DOM działa bez pośrednika. Nie uruchamiaj go w zasięgu aktywnego pośrednika. Unikatowy game_id zapobiega powieleniu tej samej próby z kolejki. Pakiety z zajęć bez game_id liczą się jako osobne gry. W projekcie demonstracyjnym ID jest pseudonimem, a radio nie uwierzytelnia gracza.
