// Pont entre « Ma vie » et ton compte Google. Il ne sait faire que les actions ci-dessous :
// lire ton agenda, tes mails et la liste de tes fichiers, gérer SES agendas (rappels, à faire)
// et SON fichier de synchronisation. Il n'envoie aucun mail et ne supprime rien d'autre.
// Le premier appareil qui se connecte fixe la clé. Pour recommencer : exécuter oublierCle().
const PROPS = PropertiesService.getScriptProperties();
const NOM_RAPPELS = 'Ma vie · rappels';
const NOM_AFAIRE = 'Ma vie · à faire';
const NOM_SYNCHRO = 'Ma vie · synchronisation.json';

const ACTIONS = {
  jumeler: () => true,

  agenda: ({ debut, fin }) => {
    const agendas = (Calendar.CalendarList.list({ maxResults: 50 }).items || []).filter((c) => c.selected && [NOM_RAPPELS, NOM_AFAIRE].indexOf(c.summaryOverride || c.summary) < 0).slice(0, 10);
    const tout = [];
    agendas.forEach((c) => {
      let evts = [];
      try { evts = Calendar.Events.list(c.id, { timeMin: debut, timeMax: fin, singleEvents: true, orderBy: 'startTime', maxResults: 250 }).items || []; } catch (e) { return; }
      evts.filter((e) => e.status !== 'cancelled').forEach((e) => tout.push({
        summary: e.summary || '(sans titre)', location: e.location || '',
        start: { dateTime: e.start.dateTime, date: e.start.date }, end: { dateTime: e.end.dateTime, date: e.end.date },
        libre: e.transparency === 'transparent', repete: !!e.recurringEventId, agenda: c.primary ? '' : (c.summaryOverride || c.summary), couleur: c.backgroundColor,
      }));
    });
    return tout.sort((a, b) => new Date(a.start.dateTime || a.start.date) - new Date(b.start.dateTime || b.start.date));
  },

  mails: ({ recherche, max }) => (Gmail.Users.Messages.list('me', { q: recherche || 'in:inbox is:unread newer_than:2d', maxResults: Math.min(max || 15, 25) }).messages || []).map(({ id }) => {
    const m = Gmail.Users.Messages.get('me', id, { format: 'metadata', metadataHeaders: ['From', 'Subject'] });
    const h = {};
    (m.payload.headers || []).forEach((x) => { h[x.name.toLowerCase()] = x.value; });
    return { de: h.from || '', sujet: h.subject || '', extrait: m.snippet || '', fil: m.threadId, cat: (m.labelIds || []).find((l) => l.indexOf('CATEGORY_') === 0) || 'CATEGORY_PERSONAL' };
  }),

  drive: ({ mots }) => {
    const q = "trashed = false and mimeType != 'application/vnd.google-apps.folder'" + (mots ? " and name contains '" + String(mots).replace(/['\\]/g, ' ') + "'" : '');
    return (Drive.Files.list({ q, orderBy: 'viewedByMeTime desc', pageSize: 8, fields: 'files(name,webViewLink,modifiedTime,mimeType)' }).files || [])
      .filter((f) => f.name !== NOM_SYNCHRO).map((f) => ({ nom: f.name, lien: f.webViewLink, modifie: f.modifiedTime, type: f.mimeType }));
  },

  // Remplace tous les rappels de l'agenda « Ma vie · rappels » (créé par ce script).
  rappels: ({ evenements }) => {
    const verrou = LockService.getScriptLock(); verrou.waitLock(30000);
    try {
      let id = PROPS.getProperty('AGENDA');
      if (id) { try { Calendar.Calendars.get(id); } catch (e) { id = null; } }
      if (!id) { id = Calendar.Calendars.insert({ summary: NOM_RAPPELS, description: 'Créé par Ma vie. Tu peux le supprimer à tout moment.', timeZone: 'Europe/Brussels' }).id; PROPS.setProperty('AGENDA', id); }
      (Calendar.Events.list(id, { maxResults: 250 }).items || []).forEach((e) => { try { Calendar.Events.remove(id, e.id); } catch (x) { } });
      evenements.slice(0, 40).forEach((e) => Calendar.Events.insert(e, id));
      return evenements.length;
    } finally { verrou.releaseLock(); }
  },

  // Une chose à faire, posée dans l'agenda « Ma vie · à faire » (créé par ce script). ancien : l'événement à remplacer.
  poser: ({ evenement, ancien }) => {
    const verrou = LockService.getScriptLock(); verrou.waitLock(30000);
    try {
      let id = PROPS.getProperty('AFAIRE');
      if (id) { try { Calendar.Calendars.get(id); } catch (e) { id = null; } }
      if (!id && !evenement) return null;
      if (!id) { id = Calendar.Calendars.insert({ summary: NOM_AFAIRE, description: 'Créé par Ma vie. Tu peux le supprimer à tout moment.', timeZone: 'Europe/Brussels' }).id; PROPS.setProperty('AFAIRE', id); }
      if (ancien) { try { Calendar.Events.remove(id, String(ancien)); } catch (x) { } }
      return evenement ? Calendar.Events.insert(evenement, id).id : null;
    } finally { verrou.releaseLock(); }
  },

  lireSynchro: () => {
    const id = fichierSynchro();
    if (!id) return null;
    const r = drive('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media');
    return r.getContentText();
  },
  ecrireSynchro: ({ contenu }) => {
    let id = fichierSynchro();
    if (!id) { id = Drive.Files.create({ name: NOM_SYNCHRO, mimeType: 'application/json' }).id; PROPS.setProperty('SYNCHRO', id); }
    drive('https://www.googleapis.com/upload/drive/v3/files/' + id + '?uploadType=media', { method: 'patch', contentType: 'application/json', payload: contenu });
    return true;
  },
};

function fichierSynchro() {
  const id = PROPS.getProperty('SYNCHRO');
  if (!id) return null;
  try { return Drive.Files.get(id, { fields: 'id,trashed' }).trashed ? null : id; } catch (e) { return null; }
}
function drive(url, options) {
  const r = UrlFetchApp.fetch(url, Object.assign({ headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true }, options));
  if (r.getResponseCode() >= 300) throw new Error('Drive a répondu ' + r.getResponseCode());
  return r;
}

function doPost(e) {
  let reponse;
  try {
    const { cle, action, args } = JSON.parse(e.postData.contents);
    if (!PROPS.getProperty('CLE') && action === 'jumeler' && /^[0-9a-f]{64}$/.test(cle)) PROPS.setProperty('CLE', cle);
    if (!cle || cle !== PROPS.getProperty('CLE') || !Object.prototype.hasOwnProperty.call(ACTIONS, action)) throw new Error('refusé');
    reponse = { ok: true, resultat: ACTIONS[action](args || {}) };
  } catch (err) { reponse = { ok: false, erreur: err.message }; }
  return ContentService.createTextOutput(JSON.stringify(reponse)).setMimeType(ContentService.MimeType.JSON);
}

// À exécuter une fois dans l'éditeur si Google n'a pas demandé les autorisations au déploiement.
function autoriser() { console.log(ACTIONS.mails({ max: 1 }).length + ' mail lu, ' + ACTIONS.drive({}).length + ' fichiers vus. Tout est prêt.'); }
function oublierCle() { PROPS.deleteProperty('CLE'); }
