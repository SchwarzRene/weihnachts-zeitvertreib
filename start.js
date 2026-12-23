// Anmeldung, Menü und Start des Spiels.
import { Konto } from './konto.js';
import { Netz } from './netz.js';
import { Spiel } from './spiel.js';

const $ = (id) => document.getElementById(id);
const adresse = new URL(location.href);
let raum = (adresse.searchParams.get('raum') ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
// ?relay=http://localhost:8787 benutzt ein Relay auf dem eigenen Computer
const eigenesRelay = adresse.searchParams.get('relay');
const konto = new Konto(/^http:\/\/localhost(:\d+)?$/.test(eigenesRelay) ? eigenesRelay : undefined);

function zeigen(bereich) {
  for (const id of ['anmeldung', 'menue', 'spielbereich']) $(id).hidden = id !== bereich;
}

function menue() {
  $('hallo').textContent = `Hallo ${konto.name}!`;
  $('freunde').textContent = raum ? `Raum „${raum}“ beitreten` : 'Mit Freunden spielen';
  zeigen(konto.angemeldet ? 'menue' : 'anmeldung');
}

function spielen(mitRaum) {
  const netz = new Netz(konto, mitRaum);
  netz.beiStatus = (text) => { $('status').textContent = text; };
  netz.beiAbgemeldet = () => { konto.vergessen(); location.reload(); };
  $('einladen').hidden = !mitRaum;
  zeigen('spielbereich');
  new Spiel($('feld'), netz);
}

$('anmeldung').addEventListener('submit', async (e) => {
  e.preventDefault();
  const aktion = e.submitter?.value === 'registrieren' ? 'registrieren' : 'anmelden';
  const knoepfe = $('anmeldung').querySelectorAll('button');
  $('fehler').textContent = '';
  for (const k of knoepfe) k.disabled = true;
  try {
    await konto[aktion]($('name').value, $('passwort').value);
    $('passwort').value = '';
    menue();
  } catch (fehler) {
    $('fehler').textContent = fehler.message;
  }
  for (const k of knoepfe) k.disabled = false;
});

$('alleine').addEventListener('click', () => spielen());
$('freunde').addEventListener('click', () => {
  // Jeder Link hat einen eigenen Raum: ?raum=abc123. Ohne Angabe entsteht ein neuer.
  raum ||= crypto.randomUUID().slice(0, 8);
  adresse.searchParams.set('raum', raum);
  history.replaceState(null, '', adresse);
  spielen(raum);
});
$('abmelden').addEventListener('click', () => { konto.abmelden(); menue(); });

$('einladen').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('status').textContent = 'Link kopiert';
    setTimeout(() => { if ($('status').textContent === 'Link kopiert') $('status').textContent = ''; }, 2000);
  } catch {
    prompt('Diesen Link an Freunde schicken:', location.href);
  }
});

menue();
