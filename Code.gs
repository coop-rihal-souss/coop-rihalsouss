const CLE = 'CHANGEZ-CETTE-CLE'; // votre mot de passe secret (long)

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const q = JSON.parse(e.postData.contents);
    if (CLE === 'CHANGEZ-CETTE-CLE' || q.cle !== CLE) throw new Error('Clé refusée (modifiez CLE dans Code.gs)');
    lock.waitLock(20000);
    const ss = SpreadsheetApp.getActiveSpreadsheet(), props = PropertiesService.getScriptProperties();
    let rev = Number(props.getProperty('rev') || 0);
    if (q.action === 'save') {
      if (q.rev !== rev) throw new Error('Données modifiées ailleurs : actualisez puis recommencez');
      for (const nom in q.tables) {
        const t = q.tables[nom], sh = ss.getSheetByName(nom) || ss.insertSheet(nom);
        const v = [t.cols].concat(t.rows.map(r => t.cols.map(c => {
          const s = String(r[c] == null ? '' : r[c]);
          return /^[=+]/.test(s) ? "'" + s : s;
        })));
        sh.clearContents();
        sh.getRange(1, 1, v.length, t.cols.length).setNumberFormat('@').setValues(v);
      }
      props.setProperty('rev', String(++rev));
    }
    const data = {};
    ss.getSheets().forEach(sh => {
      const v = sh.getDataRange().getDisplayValues(), h = v.shift();
      data[sh.getName()] = v.map(l => Object.fromEntries(h.map((c, i) => [c, l[i]])));
    });
    return out({ ok: true, rev, data });
  } catch (err) {
    return out({ ok: false, erreur: err.message });
  } finally {
    lock.releaseLock();
  }
}
const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
