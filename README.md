# Thuis

App voor Android en de Mac om je huis te bedienen via Home Assistant: licht, tv, Xbox, Spotify, koffie, verwarming, energie, weer en automatiseringen.

## Installeren
Download de nieuwste APK bij [Releases](../../releases/latest). Daarna meldt de app zelf wanneer er een nieuwe versie is.

### Op de Mac
Download `Thuis-Mac-<versie>.zip`, pak hem uit en zet Thuis in de map Programma's. De app is niet bij Apple aangemeld. Open hem een keer, ga dan naar Systeeminstellingen, Privacy en beveiliging, en kies daar Open toch.

De Mac-versie werkt via Home Assistant. Buienradar, de tv-apps uitlezen en het overzicht op tv zitten alleen in de Android-app.

## Nieuwe versie uitbrengen
1. Verhoog het nummer in `versie.txt`, bijvoorbeeld van 1.5 naar 1.6.
2. Beschrijf de wijzigingen in `wijzigingen.txt`. Die tekst staat straks in de app.
3. Zet het op `main`. GitHub bouwt de APK en de Mac-app en maakt de release.

De sleutel waarmee de app wordt ondertekend staat niet in deze repo, maar in de geheimen `THUIS_SLEUTEL` en `THUIS_WACHTWOORD`.

## Zelf bouwen
`./build.sh` op Ubuntu 24.04. De benodigde pakketten staan bovenaan dat bestand.
