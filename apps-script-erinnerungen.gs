/**
 * Familienplaner: automatische Termin-Erinnerungen per Push
 * ----------------------------------------------------------
 * Dieses Snippet ergänzt das vorhandene Google-Apps-Skript, das schon
 * Einkaufslisten- und Termin-Push per FCM sendet.
 *
 * EINRICHTUNG (einmalig, ca. 3 Minuten):
 * 1. Dieses Snippet ans Ende des vorhandenen Apps Scripts kopieren.
 * 2. In der vorhandenen doPost-Funktion direkt nach dem Parsen der
 *    JSON-Daten diese Zeilen einfügen (Variablennamen ggf. anpassen):
 *
 *      if (data.action === 'scheduleReminders') {
 *        return handleFamilienplanerSchedule_(data);
 *      }
 *
 *    Erwartet wird, dass `data` das geparste JSON ist und die vorhandene
 *    Konstante PUSH_SECRET das Push-Passwort enthält.
 * 3. Die Funktion sendFamilienplanerPush_ unten an die vorhandene
 *    FCM-Sendefunktion des Skripts anschließen (siehe Kommentar dort).
 * 4. Funktion installFamilienplanerReminderTrigger einmal ausführen
 *    und die Berechtigungen bestätigen. Sie legt einen Zeit-Trigger an,
 *    der alle 5 Minuten fällige Erinnerungen sendet.
 * 5. Web-App neu bereitstellen (Bereitstellen -> Bereitstellungen
 *    verwalten -> Bearbeiten -> Neue Version), damit die Änderung live geht.
 * 6. In der App: Mehr -> Termin-Erinnerungen ->
 *    „Automatisch per Push“ auf An stellen und speichern.
 *
 * Danach läuft es automatisch: Die App übergibt bei Änderungen den
 * Zeitplan der nächsten 30 Tage an dieses Skript, der Trigger sendet
 * zur fälligen Zeit per FCM an alle Geräte – auch bei geschlossener App.
 */

var FP_REMINDER_PROP = 'FP_REMINDER_JOBS';

/** Zeitplan von der App entgegennehmen und speichern. */
function handleFamilienplanerSchedule_(data) {
  if (!data || data.secret !== PUSH_SECRET) {
    return fpJson_({ ok: false, error: 'secret' });
  }
  var jobs = Array.isArray(data.jobs) ? data.jobs : [];
  var tokens = data.tokens || {};
  var now = Date.now();
  var clean = jobs
    .filter(function (j) { return j && j.id && j.at > now && j.title; })
    .slice(0, 200)
    .map(function (j) {
      return {
        id: String(j.id),
        at: Number(j.at),
        title: String(j.title),
        body: String(j.body || ''),
        tokens: tokens,
        sent: false
      };
    });
  PropertiesService.getScriptProperties()
    .setProperty(FP_REMINDER_PROP, JSON.stringify(clean));
  return fpJson_({ ok: true, scheduled: clean.length });
}

/** Alle 5 Minuten per Zeit-Trigger: fällige Erinnerungen senden. */
function checkFamilienplanerReminders() {
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty(FP_REMINDER_PROP);
  if (!raw) return;
  var jobs;
  try { jobs = JSON.parse(raw); } catch (e) { return; }
  var now = Date.now();
  var changed = false;
  jobs.forEach(function (job) {
    if (job.sent || job.at > now) return;
    // Zu alte Erinnerungen (über 2 Stunden) nicht mehr hinterherschicken.
    if (now - job.at <= 2 * 60 * 60 * 1000) {
      sendFamilienplanerPush_(job.tokens, job.title, job.body);
    }
    job.sent = true;
    changed = true;
  });
  // Erledigte und alte Jobs aufräumen.
  var keep = jobs.filter(function (job) {
    return !job.sent && job.at > now - 24 * 60 * 60 * 1000;
  });
  if (changed || keep.length !== jobs.length) {
    props.setProperty(FP_REMINDER_PROP, JSON.stringify(keep));
  }
}

/** Einmal ausführen: Zeit-Trigger alle 5 Minuten anlegen. */
function installFamilienplanerReminderTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'checkFamilienplanerReminders') {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger('checkFamilienplanerReminders')
    .timeBased()
    .everyMinutes(5)
    .create();
}

/**
 * Anschluss an die vorhandene FCM-Sendefunktion des Skripts.
 * Das vorhandene Skript sendet bereits Push (Einkaufsliste / Familie
 * erinnern) – diese Funktion einfach auf denselben Code zeigen lassen,
 * z. B.:
 *
 *   function sendFamilienplanerPush_(tokens, title, body) {
 *     return sendPush_(tokens, title, body); // <- vorhandene Funktion
 *   }
 *
 * tokens ist ein Objekt { geraeteId: fcmToken, ... } wie beim
 * bisherigen Push. Rückgabewert wird nicht ausgewertet.
 */
function sendFamilienplanerPush_(tokens, title, body) {
  if (typeof sendPush_ === 'function') return sendPush_(tokens, title, body);
  if (typeof sendFcm_ === 'function') return sendFcm_(tokens, title, body);
  if (typeof pushToTokens_ === 'function') return pushToTokens_(tokens, title, body);
  throw new Error(
    'Bitte sendFamilienplanerPush_ an die vorhandene FCM-Sendefunktion anschließen.'
  );
}

function fpJson_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
