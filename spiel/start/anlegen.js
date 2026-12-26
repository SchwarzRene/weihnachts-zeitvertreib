// Die Seite vor einem neuen Spiel: Lage, Schwierigkeit, Dauer. Danach ist alles fest.
import { DAUERN, LAGEN, SCHWEREN } from '../regeln/partie.js';
import { TAKT } from '../regeln/raumzeit.js';

const PARTIE = 'reich:partie';
const warten = (ms) => new Promise((ok) => setTimeout(ok, ms));
const unbewohnt = (netz) => ![...netz.welt.keys()].some((k) => k.startsWith('reich:') && k !== TAKT);

/** Fragt nur, wenn es den Raum noch nicht gibt. Ist schon jemand da, wählt der, und wir warten. */
export async function partieAnlegen(netz, uhr, status) {
  while (unbewohnt(netz) || !netz.bereit) {
    if (!netz.bereit) { await warten(300); continue; }
    if (netz.namen.size) { status(`${[...netz.namen.values()][0]} legt das Spiel gerade an …`); await warten(400); continue; }
    status('');
    const wahl = await fragen();
    while (!netz.bereit) await warten(300);
    if (unbewohnt(netz)) netz.speichern(PARTIE, { start: Math.round(uhr.jetzt()), ...wahl });
  }
  status('');
}

function fragen() {
  return new Promise((ok) => {
    const neu = (tag, klasse, text = '') => { const e = document.createElement(tag); e.className = klasse; e.textContent = text; return e; };
    const wahl = { lage: 'zufall', schwere: 'normal', dauer: '0' }, seite = neu('form', 'anlegen'), zettel = neu('div', 'anlegen-zettel'), lauf = neu('div', 'anlegen-lauf');
    const gruppe = (key, titel, liste) => {
      const feld = neu('fieldset', `anlegen-gruppe ${key}`), satz = neu('p', 'anlegen-satz');
      satz.setAttribute('aria-live', 'polite');
      feld.append(neu('legend', '', titel));
      const reihe = neu('div', 'anlegen-reihe');
      for (const [id, name, text] of liste) {
        const l = neu('label', ''), i = neu('input', '');
        Object.assign(i, { type: 'radio', name: key, value: id, checked: wahl[key] === id });
        i.onchange = () => { wahl[key] = id; satz.textContent = text; };
        if (i.checked) satz.textContent = text;
        l.append(i, neu('span', '', name));
        reihe.append(l);
      }
      feld.append(reihe, satz);
      lauf.append(feld);
    };
    const eintraege = (o) => Object.entries(o).map(([id, x]) => [id, x.name, x.satz]);
    gruppe('lage', 'Was ist los in der Stadt?', [['zufall', 'Überraschung', 'Du erfährst es, wenn es losgeht.'], ...eintraege(LAGEN)]);
    gruppe('schwere', 'Wie schwer?', eintraege(SCHWEREN));
    gruppe('dauer', 'Wie lange?', Object.entries(DAUERN).map(([id, name]) => [id, name, id === '0' ? 'Ihr spielt, solange ihr wollt.' : 'Danach kommt eine Rangliste. Pausen zählen nicht, und weiterspielen geht trotzdem.']));
    const los = neu('button', 'anlegen-los', 'Los');
    zettel.append(neu('h2', '', 'Neues Spiel'), lauf, los);
    seite.append(zettel);
    seite.setAttribute('aria-label', 'Neues Spiel');
    seite.onsubmit = (e) => {
      e.preventDefault();
      seite.remove();
      const alle = Object.keys(LAGEN), lage = wahl.lage === 'zufall' ? alle[Math.floor(Math.random() * alle.length)] : wahl.lage;
      ok({ lage, schwere: wahl.schwere, ...(wahl.dauer !== '0' && { dauer: Number(wahl.dauer) }) });
    };
    document.getElementById('spielbereich').append(seite);
    los.focus({ preventScroll: true });
  });
}
