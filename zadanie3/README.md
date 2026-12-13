# Sklep Internetowy REST API

Backend sklepu internetowego oparty na Node.js, Express, Prisma i PostgreSQL.

## Wymagania

- Node.js 20 lub nowszy
- Docker Desktop z Docker Compose

## Konfiguracja i uruchomienie

W katalogu `zadanie3`:

1. Skopiuj `.env.example` do `.env`. Ustaw własne `POSTGRES_PASSWORD` i
   zaktualizuj hasło w `DATABASE_URL`, aby było identyczne.
2. Ustaw własny, losowy `JWT_SECRET` (minimum 32 znaki) oraz hasła
   `DEMO_CLIENT_PASSWORD` i `DEMO_STAFF_PASSWORD`.
3. Ustaw `GROQ_API_KEY`, aby włączyć generowanie opisów SEO. Bez klucza
   pozostałe API działa, a endpoint SEO zwraca `503`.
4. Zainstaluj zależności: `npm ci`.
5. Uruchom bazę: `npm run db:up`. Docker utworzy bazę `sklep`; przy pierwszym
   uruchomieniu `bazaDanych.sql` tworzy tabele i dane słownikowe.
6. Wygeneruj klienta Prisma: `npm run db:generate`.
7. Zainicjalizuj konta demo: `npm run db:seed`.
   Opcjonalnie dodaj przykładowe produkty do demonstracji:
   `npm run db:seed:demo-products`. Nie uruchamiaj tego polecenia przed użyciem
   `POST /init`, bo endpoint importu działa tylko w pustym katalogu produktów.
8. Uruchom powtarzalne testy API: `npm test`. Runner tworzy tymczasową bazę
   PostgreSQL, inicjalizuje schemat i słowniki, uruchamia testy API, a następnie
   usuwa tę bazę. Konto z `DATABASE_URL` musi mieć uprawnienie `CREATEDB`.
   Testy nie wymagają `GROQ_API_KEY` ani połączenia z zewnętrznym dostawcą.
   Opcjonalny test integracyjny SEO, który wykonuje rzeczywiste zapytanie do
   Groq i wymaga `GROQ_API_KEY`, można uruchomić poleceniem
   `npm run test:seo:live`; również korzysta z tymczasowej bazy.
10. Uruchom API: `npm start`.

API będzie dostępne pod `http://localhost:3000`.

Konta demo mają loginy `klient` i `pracownik`; ich hasła ustawiasz w `.env`.
Hasła są zapisywane w bazie wyłącznie w postaci hashy.

`npm run db:down` zatrzymuje kontener, ale zachowuje dane bazy. Przy istniejącej
bazie aktualizację schematu można zastosować poleceniem:
`docker exec interprety-zadanie3-db psql -v ON_ERROR_STOP=1 -U postgres -d sklep -f /docker-entrypoint-initdb.d/001-schema.sql`.
