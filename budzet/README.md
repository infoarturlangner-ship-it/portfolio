# Budżet domowy

Aplikacja w przeglądarce (telefon + Mac), dane w Firebase (Google). Bez instalowania, bez budowania – zwykłe pliki statyczne.

## Podgląd bez konfiguracji
Dopóki `firebase-config.js` jest puste, działa **tryb podglądu** (przykładowe dane w przeglądarce).
Uruchomienie lokalne: `python3 -m http.server` w tym folderze → http://localhost:8000

## Uruchomienie na prawdziwych danych
1. https://console.firebase.google.com → **Dodaj projekt** (Analytics niepotrzebne).
2. **Build → Authentication → Rozpocznij** → włącz **E-mail/hasło** oraz **Google**.
3. **Build → Firestore Database → Utwórz bazę** (tryb produkcyjny, region `eur3` lub `europe-central2`).
4. Zakładka **Reguły** w Firestore → wklej zawartość `firestore.rules` → **Opublikuj**.
5. **Ustawienia projektu → Twoje aplikacje → Web (</>)** → skopiuj `apiKey`, `authDomain`, `projectId`, `appId` do `firebase-config.js`.
6. **Hosting**: `npm i -g firebase-tools && firebase login && firebase init hosting` (public: `.`) → `firebase deploy`.
   W **Authentication → Ustawienia → Autoryzowane domeny** upewnij się, że jest adres `*.web.app`.
7. Wejdź na adres, załóż konto, utwórz rodzinę, w Ustawieniach dodaj e-mail żony. Żona loguje się tym e-mailem.

## Dodanie do ekranu głównego
- iPhone: Safari → Udostępnij → *Dodaj do ekranu początkowego*.
- Android: Chrome → ⋮ → *Zainstaluj aplikację*.

## Zasady
- Każdy widzi dane obu osób, ale edytuje i usuwa tylko własne wpisy (wymuszone w `firestore.rules`).
- Dostęp mają tylko e-maile z listy rodziny.
- Miesiąc budżetowy od wspólnego dnia rozliczeniowego (domyślnie 10.).
