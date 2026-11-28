# DPO E-Paper — Nativní Android aplikace

Nativní Android aplikace (Kotlin + Jetpack Compose), která komunikuje přímo s `https://dashboard.dpo.cz/api/server` (nepotřebuje vlastní backend).

## Funkce
- Autentický e-paper vzhled (`#E4E4E4` / `#353535`)
- Živý odpočet na sekundu přesně + přesný čas odjezdu
- EČV a model vozu, typ linky (`TRAM` / `BUS` / `TROL`), obsazenost a počet lidí
- Aktuální poloha spoje (`Teď: <zastávka> · <vzdálenost>`)
- Zadání vlastní adresy + odhad chůze na zastávku + indikátor **Stihneš / Tak tak / Nestihneš**
- Kliknutí na libovolný spoj naplánuje systémové upozornění před odchodem (s 90s rezervou)

## Jak získat `.apk` k instalaci na telefon
1. **Přes GitHub Actions (bez instalace Android Studia):**
   - Nahraj složku `dpo-epaper-android` do nového repozitáře na GitHubu.
   - Workflow `.github/workflows/build-apk.yml` automaticky sestaví `app-debug.apk`.
   - V záložce **Actions → Build Android APK → Artifacts** si stáhneš `dpo-epaper-debug-apk` a nainstaluješ do mobilu.
2. **Lokálně v Android Studiu:**
   - Otevři složku `C:\Users\honzi\.gemini\antigravity\scratch\dpo-epaper-android` v Android Studiu a zvol **Build → Build APK(s)**.
