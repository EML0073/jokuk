# Web Downloader (Jokuk)

Interfazea: `index.html`. Laguntzaile lokala: `helper.cjs`.

## Erabiltzea
- Windows: exekutatu `start-windows.bat`.
- Linux: `chmod +x start-linux.sh && ./start-linux.sh`.
- Laguntzaileak `http://127.0.0.1:38471` helbidean bakarrik entzuten du.
- Laguntzailea martxan dagoenean, `index.html` fitxategia zuzenean ireki daiteke klik bikoitzarekin.

Lehen abioan Node.js LTS eta Playwright-en Chromium nabigatzailea instalatzen dira. Internet behar da lehen instalaziorako.

## Zer gordetzen du?
Playwright-ek irekitako orrialdearen HTTP(S) GET erantzunak biltzen ditu, HTMLa, CSSa, JSa, irudiak, iturriak eta kargatutako multimedia barne. Orria scroll egiten du lazy-load edukia pizteko. Fitxategiak ZIP batean sartzen dira, eta HTML/CSS barruko URL arrunt batzuk tokiko bideetara egokitzen dira.

## Mugak
Ez dago webgune guztien %100eko offline klon perfekturik. POST/API erantzunak, saio/autentifikazioak, service worker cacheak, DRM bidezko multimedia, canvas/WebGL edukia, JSak runtime-an sortutako eskaerak edo anti-bot babesak ezin dira beti berreraiki. Kanpoko baliabideak deskargatzeko aukerak hirugarrenen domeinuak sartzen ditu, baina ez ditu CORS/saio/eskubide-mugak saihesten. ZIPeko DOWNLOAD-REPORT.json fitxategiak huts egindako eskaeren zerrenda ematen du.

Erabili soilik gordetzeko baimena duzun edukiarekin.
