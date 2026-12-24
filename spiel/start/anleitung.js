// „So geht’s“: sechs Bilder zum Wischen, je ein Satz. Von der Startseite und aus der Hilfe im Spiel.
const finger = matchMedia('(pointer: coarse)').matches;
const BILDER = [
  ['laufen', 'Laufen', finger ? 'Zieh den Kreis unten links, oder tippe dorthin, wo du hinwillst.' : 'Lauf mit W A S D, oder klick dorthin, wo du hinwillst.'],
  ['kaufen', 'Einkaufen', 'Am Hafen verkauft dir jemand Ware gegen Bargeld.'],
  ['verkaufen', 'Verkaufen', 'Tippe Leute auf der Straße an und biete ihnen etwas an.'],
  ['leute', 'Leute anheuern', 'Dealer verkaufen, Läufer liefern, Beschützer passen auf.'],
  ['bank', 'Bank', 'Die Bank macht Bargeld sauber, nur damit kaufst du Häuser und Autos.'],
  ['gefahr', 'Gefahr', finger ? 'Mit Waffe: roten Knopf zum Gegner ziehen und loslassen. Ohne: weglaufen.' : 'Mit Waffe: mit der Maus zielen, mit der Leertaste schießen. Ohne: weglaufen.'],
];

export function anleitungZeigen() {
  if (document.querySelector('.anleitung')) return;
  const neu = (tag, klasse, text = '') => { const e = document.createElement(tag); e.className = klasse; e.textContent = text; return e; };
  const d = neu('dialog', 'anleitung'), lauf = neu('div', 'anleitung-lauf'), punkte = neu('div', 'anleitung-punkte'), weiter = neu('button', 'anleitung-weiter', 'Weiter'), zu = neu('button', 'anleitung-zu', '×');
  d.setAttribute('aria-label', 'So geht’s');
  zu.setAttribute('aria-label', 'Schließen');
  zu.type = weiter.type = 'button';
  lauf.tabIndex = 0;
  for (const [bild, titel, satz] of BILDER) {
    const seite = neu('figure', ''), img = neu('img', ''), text = neu('figcaption', '');
    img.src = `bilder/anleitung/${bild}.webp`; img.alt = ''; img.width = 640; img.height = 400;
    text.append(neu('b', '', titel), neu('span', '', satz));
    seite.append(img, text);
    lauf.append(seite);
    punkte.append(neu('i', ''));
  }
  const wo = () => Math.round(lauf.scrollLeft / Math.max(1, lauf.clientWidth));
  const zeigen = () => { const n = wo(); [...punkte.children].forEach((p, i) => p.classList.toggle('an', i === n)); weiter.textContent = n === BILDER.length - 1 ? 'Fertig' : 'Weiter'; };
  const los = (n) => lauf.scrollTo({ left: n * lauf.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  weiter.onclick = () => (wo() >= BILDER.length - 1 ? d.close() : los(wo() + 1));
  zu.onclick = () => d.close();
  lauf.onscroll = zeigen;
  d.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); los(wo() + (e.key === 'ArrowRight' ? 1 : -1)); } };
  d.onclick = (e) => { if (e.target === d) d.close(); };
  d.onclose = () => d.remove();
  const fuss = neu('div', 'anleitung-fuss');
  fuss.append(punkte, weiter);
  d.append(lauf, zu, fuss);
  document.body.append(d);
  d.showModal();
  zeigen();
}
