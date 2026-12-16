# Kalender, Google Kalender und Erinnerungen

Stand: Familienplaner 2.8.0

## Was jetzt ohne Zusatz-Einrichtung geht

Die App kann Termine als **ICS-Datei** laden und speichern:

- In der App: **Mehr → Kalender & Google Kalender**
- Import und Export sind durch die Eltern-PIN geschützt.
- Beim Import werden doppelte Termine übersprungen.
- Wöchentliche Termine, Ausnahmen, Ort und Erinnerung werden übernommen, soweit die App sie abbilden kann.
- Wiederholungen, die die App nicht nativ kennt (täglich, monatlich, jährlich oder wöchentlich mit Enddatum), werden beim Import als einzelne Termine angelegt.

### Von Google Kalender in den Familienplaner

1. Google Kalender am Computer öffnen.
2. Zahnrad → **Einstellungen** → **Importieren & Exportieren**.
3. **Exportieren** anklicken und die ZIP-Datei entpacken.
4. Im Familienplaner **Mehr → Kalender & Google Kalender → Kalender-Datei laden (.ics)** öffnen und die gewünschte `.ics`-Datei wählen.
5. Vorschau prüfen und **Termine übernehmen** antippen.

### Vom Familienplaner zu Google Kalender

1. Im Familienplaner **Mehr → Kalender & Google Kalender → Termine als .ics speichern** antippen.
2. Google Kalender am Computer öffnen.
3. Zahnrad → **Einstellungen** → **Importieren & Exportieren**.
4. Datei auswählen, Zielkalender wählen und importieren.

Wichtig: Das ist ein Datei-Austausch, keine Live-Synchronisation. Änderungen müssen danach erneut exportiert/importiert werden. Beim Import in die App schützt die Dubletten-Prüfung vor doppelten Terminen; Google Kalender kann beim wiederholten Import derselben Datei trotzdem Duplikate erzeugen.

## Was für eine echte Google-Kalender-Anbindung nötig wäre

Eine automatische Zwei-Wege-Synchronisation kann nicht allein in dieser statischen PWA sicher eingerichtet werden. Dafür müsste Alexander selbst Folgendes anlegen bzw. freigeben:

1. Ein **Google-Cloud-Projekt**.
2. Darin die **Google Calendar API** aktivieren.
3. Einen **OAuth-Zustimmungsbildschirm** einrichten.
4. Eine **OAuth-Client-ID für Webanwendungen** erstellen.
5. Die genaue Herkunft der App (Domain/URL) als autorisierte JavaScript-Herkunft eintragen.
6. Entscheiden, welcher Google-Kalender gelesen/geschrieben werden darf und mit welchen Berechtigungen (nur lesen oder lesen und schreiben).

Zusätzlich braucht eine robuste Lösung einen kleinen Server oder eine Cloud Function für:

- sichere Aufbewahrung und Erneuerung von Zugriffstokens,
- Abgleich von Änderungen und Löschungen,
- Vermeidung von Duplikaten und Endlosschleifen,
- Fehlerbehandlung, wenn Google nicht erreichbar ist.

Ein API-Schlüssel allein reicht für private Familienkalender nicht; dafür ist OAuth mit Anmeldung des Kontoinhabers nötig. Zugangsdaten oder Tokens gehören nicht in das öffentliche Repository.

## Erinnerungen und Push

Push-Benachrichtigungen sind bereits eingebaut: FCM über das vorhandene
Google-Apps-Skript, Push-Event im Service Worker. Einkaufsliste und
„Familie erinnern“ am Termin nutzen diesen Weg schon.

### Was automatisch läuft

- **App geöffnet oder im Hintergrund:** Die App prüft alle Termine der
  nächsten 14 Tage, auch ganztägige, und erinnert zum eingestellten
  Zeitpunkt (Standard 60 Minuten vorher, je Termin änderbar).
- **„Familie erinnern“ am Termin:** Sendet sofort eine Push-Nachricht an
  alle eingerichteten Geräte.

### Automatisch bei geschlossener App: Zeit-Trigger im Apps Script

Dafür muss einmalig ein Zeit-Trigger in das vorhandene Google-Skript.
Die App-Seite ist vorbereitet: Sie übergibt den Erinnerungs-Zeitplan der
nächsten 30 Tage an das Skript, sobald die Funktion in den
Erinnerungs-Einstellungen aktiviert wird.

1. Datei `apps-script-erinnerungen.gs` öffnen und das Snippet ans Ende
   des vorhandenen Apps Scripts kopieren.
2. In der vorhandenen `doPost`-Funktion nach dem Parsen der JSON-Daten
   einfügen:

   ```js
   if (data.action === 'scheduleReminders') {
     return handleFamilienplanerSchedule_(data);
   }
   ```

3. `sendFamilienplanerPush_` im Snippet an die vorhandene
   FCM-Sendefunktion anschließen (Kommentar im Snippet).
4. Funktion `installFamilienplanerReminderTrigger` einmal ausführen und
   Berechtigungen bestätigen. Sie legt einen Trigger an, der alle
   5 Minuten fällige Erinnerungen per FCM sendet.
5. Web-App neu bereitstellen (neue Version), damit die Änderung live geht.
6. In der App: **Mehr → Termin-Erinnerungen → Automatisch per Push** auf
   „An“ stellen und speichern. Die App meldet dann, wie viele
   Erinnerungen ans Skript übergeben wurden.

Danach aktualisiert die App den Zeitplan bei Termin-Änderungen
automatisch. Ehrlich getrennt: Ohne diesen einmaligen Trigger kann das
Skript nur senden, wenn die App es anstößt; mit Trigger sendet es auch
bei komplett geschlossener App.
