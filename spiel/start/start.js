// Name eingeben, Spielart wählen, Spiel starten.
import { Netz } from './netz.js';
import { Spiel } from './spiel.js';
import { anleitungZeigen } from './anleitung.js';

const $ = (id) => document.getElementById(id);
const adresse = new URL(location.href);
let raum = (adresse.searchParams.get('raum') ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
// ?relay=ws://localhost:8787 benutzt ein Relay auf dem eigenen Computer
let spiel = null;
const relay = adresse.searchParams.get('relay') ?? undefined;

$('name').value = localStorage.name ?? '';
$('freunde').textContent = raum ? `Raum „${raum}“ beitreten` : 'Mit Freunden spielen';
$('freunde').type = 'submit';
$('freunde').onclick = null;
$('freunde').disabled = $('alleine').disabled = false;

$('start').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('name').value.trim().toLowerCase(); // „Anna“ und „anna“ sind derselbe Spieler
  localStorage.name = name;

  const alleine = e.submitter?.id === 'alleine';
  if (!alleine) {
    // Jeder Link hat einen eigenen Raum: ?raum=abc123. Ohne Angabe entsteht ein neuer.
    raum ||= crypto.randomUUID().slice(0, 8);
    adresse.searchParams.set('raum', raum);
    history.replaceState(null, '', adresse);
  }
  $('einladen').hidden = alleine;
  $('start').hidden = true;
  $('spielbereich').hidden = false;

  const netz = new Netz(name, alleine ? undefined : raum, relay);
  netz.beiStatus = (text) => { $('status').textContent = text; };
  spiel = new Spiel(netz, alleine ? null : raum);
});

$('anleitung').onclick = anleitungZeigen;

// ----- Neue Version: GitHub Pages ändert die Kennung von index.html bei jeder Veröffentlichung -----

async function kennung() {
  try {
    const a = await fetch(new URL('index.html', document.baseURI), { method: 'HEAD', cache: 'no-store' });
    return a.ok ? a.headers.get('last-modified') ?? a.headers.get('etag')?.replace(/^W\//, '') ?? null : null;
  } catch { return null; }
}

const geladen = kennung();
async function versionPruefen() {
  const alt = await geladen, neu = alt && await kennung();
  if (neu && neu !== alt) $('neuversion').hidden = false;
}
setInterval(versionPruefen, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) versionPruefen(); });

$('neuversion').firstElementChild.onclick = async (e) => {
  const knopf = e.currentTarget;
  if (spiel?.imperium) {
    // Erst speichern. Ohne Verbindung ginge der Stand verloren, dann lieber noch warten.
    if (!spiel.netz.bereit) { knopf.textContent = 'Keine Verbindung, gleich nochmal'; return; }
    knopf.disabled = true;
    knopf.textContent = 'Speichert …';
    spiel.speichern();
    // Der Stand ist sicher, sobald das Relay danach noch antwortet
    await Promise.race([spiel.netz.holen(spiel.platz).catch(() => {}), new Promise((ok) => setTimeout(ok, 4000))]);
    sessionStorage.weiter = spiel.raum ? 'freunde' : 'alleine';
  }
  location.reload();
};

// Nach dem Neuladen geht es ohne Startseite weiter
const weiter = sessionStorage.weiter;
delete sessionStorage.weiter;
if (['freunde', 'alleine'].includes(weiter) && $('name').value) $('start').requestSubmit($(weiter));

$('einladen').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('status').textContent = 'Link kopiert';
    setTimeout(() => { if ($('status').textContent === 'Link kopiert') $('status').textContent = ''; }, 2000);
  } catch {
    prompt('Diesen Link an Freunde schicken:', location.href);
  }
});
