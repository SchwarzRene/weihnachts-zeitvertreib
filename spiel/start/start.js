// Name eingeben, Spielart wählen, Spiel starten.
import { Netz } from './netz.js';
import { Spiel } from './spiel.js';

const $ = (id) => document.getElementById(id);
const adresse = new URL(location.href);
let raum = (adresse.searchParams.get('raum') ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
// ?relay=ws://localhost:8787 benutzt ein Relay auf dem eigenen Computer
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
  new Spiel(netz, alleine ? null : raum);
});

$('einladen').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('status').textContent = 'Link kopiert';
    setTimeout(() => { if ($('status').textContent === 'Link kopiert') $('status').textContent = ''; }, 2000);
  } catch {
    prompt('Diesen Link an Freunde schicken:', location.href);
  }
});
