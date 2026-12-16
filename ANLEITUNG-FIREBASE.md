# Familienplaner – Anleitung (Firebase, Backup, Migration)

## 1. Firestore-Regeln einsetzen (wichtig!)

Damit nur euer angemeldetes Familienkonto an eure Daten kommt:

1. [Firebase-Konsole](https://console.firebase.google.com/) öffnen, Projekt **familienplaner-e763c** wählen.
2. Links **Firestore Database** → Reiter **Regeln**.
3. Den kompletten Inhalt von `firestore.rules` (liegt neben dieser Datei) einfügen.
4. **Veröffentlichen**.

Die Regeln erlauben Lesen/Schreiben nur unter `families/{eure-uid}/…`
(Sammlungen `events`, `meals`, `done`, `shop`, `meta`) und nur, wenn man
mit genau diesem Konto angemeldet ist. Alles andere ist verboten.
Die `apiKey` im Code ist kein Geheimnis – der Schutz sind diese Regeln.

Prüfen: App öffnen, anmelden, eine Aufgabe abhaken. Kommt „Keine
Berechtigung – bitte Firestore-Regeln prüfen“, sind die Regeln noch nicht
veröffentlicht oder das Konto ist ein anderes.

## 2. Anmeldung & „Passwort vergessen“

- Firebase-Konsole → **Authentication** → **Sign-in method**:
  **E-Mail/Passwort** muss aktiviert sein.
- In der App steht jetzt **„Passwort vergessen?“** unter dem Anmelden-Knopf:
  Familien-E-Mail eintragen, tippen, dann kommt eine E-Mail mit Link zum
  Zurücksetzen (auch Spam-Ordner schauen). Den Text der E-Mail kann man in
  der Konsole unter Authentication → **Templates** anpassen (Deutsch).

## 3. Einmalig nach dem Update: Handball-Spielplan importieren

Der Spielplan steht **nicht mehr fest im öffentlichen Code**, sondern soll
als normale Termine in euren Daten liegen. Er wird bewusst **nicht
automatisch** angelegt (sonst gäbe es Doppelungen, falls Spiele schon von
Hand eingetragen sind).

1. Datei `migration-handball.json` aufs Handy/Tablet bringen
   (**privat – nicht mit hochladen/veröffentlichen**).
2. App mit dem Familienkonto öffnen (erst dann kennt die App die Namen
   aus euren Daten).
3. **Mehr → „Backup / Termine aus Datei laden“** → Datei wählen →
   **„Zusammenführen“**. Es werden 12 Spiele angelegt; bereits vorhandene
   (gleiches Datum + Titel + Zeit) werden übersprungen – zweimal laden
   schadet also nicht.
4. Danach sind die Spiele normale Termine: antippbar, änderbar, löschbar.
   Die Treffpunktzeit bleibt als „Treff“ gekennzeichnet.

Bis zum Import fehlen die Spiele in der Ansicht – sie sind aber nicht weg,
sie stehen in der Import-Datei.

## 4. Eltern-PIN

- Der **Eltern-Bereich** (unter **Mehr**) und das Einlösen/Verwalten von
  Belohnungen brauchen eine PIN (4–12 Ziffern). Beim ersten Mal führt die
  App freundlich durchs Festlegen.
- Eine schon vorhandene PIN wird automatisch übernommen und ab dann nur
  noch als **Hash** (SHA-256 + Salz) gespeichert, nie im Klartext.
- Nach dem Entsperren bleibt der Eltern-Bereich 3 Minuten offen
  („Sperren“ im Eltern-Bereich beendet das sofort).
- **PIN vergessen?** Firebase-Konsole → Firestore → `families` → eure UID →
  `meta` → Dokument `rewards` → Felder `pinHash` und `pinSalt` löschen.
  Dann in der App eine neue PIN festlegen. (Im Testmodus ohne Konto:
  Browser-Daten der Seite löschen würde auch die Daten löschen – vorher
  Backup speichern geht dann nicht mehr, also PIN merken.)

## 5. Backup als Datei

- **Mehr → „Backup als Datei speichern“** (PIN nötig): lädt eine
  JSON-Datei mit allen Daten herunter (ohne Push-Passwort und Geräte-Tokens).
- **Mehr → „Backup / Termine aus Datei laden“**:
  - **Zusammenführen**: nichts wird gelöscht, doppelte Termine werden
    übersprungen. Gut für den Spielplan-Import und zum Übertragen.
  - **Alles ersetzen**: löscht vorher alles (Push-Einrichtung bleibt
    erhalten). Nur mit frischem Backup machen.
- Tipp: Vor größeren Änderungen und alle paar Monate ein Backup speichern
  und z. B. in der Cloud/Ablage der Eltern aufbewahren.

## 6. Aufgabenplan & Familie pflegen

**Mehr → Eltern-Bereich → „Aufgabenplan & Familie“**: Kindernamen und
Symbole, Aufgaben mit Wochentagen, wer dran ist (Beide / Dienst /
Rotation Woche A-B / nur ein Kind), Rotation an/aus und Anker-Montag.
Umbenennen ist sicher – Abhaken und Sterne bleiben. Achtung:
Planänderungen wirken auch rückwirkend auf die Sterne-Zählung.

## 7. Offline

- **Ohne Konto (Testmodus)** startet die App komplett ohne Internet.
- **Mit Konto**: Nach dem ersten Start mit Internet liegen App und
  Firebase-SDK im Cache; danach startet sie auch offline und synchronisiert
  später nach. Der allererste Start mit Konto braucht einmal Internet.
- Wetter, Rezeptsuche und Push brauchen Internet.

## 8. Termin-Erinnerungen & Push

Push ist bereits eingebaut (FCM über das Google-Apps-Skript,
Push-Event im Service Worker):

- **Erinnerungen** (Mehr → „Termin-Erinnerungen“, je Termin einstellbar)
  meldet die App auf dem Gerät, solange sie geöffnet ist bzw. im
  Hintergrund läuft. Mitteilungen dafür erlauben.
- **„Familie erinnern“** am Termin und die Einkaufsliste senden sofort
  eine Push-Nachricht an alle Geräte des Familienkontos.
- **Automatisch bei geschlossener App:** Einmalig das Snippet aus
  `apps-script-erinnerungen.gs` in das vorhandene Google-Skript
  einbauen und den Zeit-Trigger installieren (Anleitung steht im
  Snippet und in `ANLEITUNG-KALENDER.md`). Danach in der App unter
  Mehr → Termin-Erinnerungen „Automatisch per Push“ aktivieren – die App
  übergibt den Zeitplan ans Skript, der Trigger sendet zur fälligen Zeit.
- Für Push muss jedes Gerät einmal mit dem Familienkonto angemeldet sein
  und Mitteilungen erlaubt haben. Das Push-Passwort (`PUSH_SECRET` aus dem
  Google-Skript) wird beim ersten Senden abgefragt und in euren Daten
  gespeichert – es steht nicht im öffentlichen Code und nicht im Backup.
