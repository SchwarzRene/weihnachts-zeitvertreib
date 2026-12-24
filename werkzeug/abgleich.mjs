// Wer baut gerade was? Vergleicht den eigenen Zweig mit denen der anderen.
//   node werkzeug/abgleich.mjs          ausführlich
// Endet mit 1, wenn es etwas zu klären gibt. Ändert keine Dateien.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const TAGE = 14;

/** Liest eine Datei aus ziele/: Felder "Wer:", "Baut:", "Stand:" und die Liste unter "Dateien:". */
export function zielLesen(text) {
  const feld = (n) => text.match(new RegExp(`^${n}:[ \\t]*(.+)$`, 'mi'))?.[1].trim() ?? '';
  const liste = text.match(/^Dateien:[ \t]*\r?\n((?:[ \t]*-[^\n]*(?:\n|$))+)/mi)?.[1] ?? '';
  return { wer: feld('Wer'), baut: feld('Baut'), stand: feld('Stand'), dateien: [...liste.matchAll(/-[ \t]*`?([^\s`]+)/g)].map((m) => m[1]) };
}

/** Eine Angabe wie "spiel/geld/" meint den ganzen Ordner. */
export const trifft = (a, b) => a === b || (a.endsWith('/') && b.startsWith(a)) || (b.endsWith('/') && a.startsWith(b));

export const gemeinsam = (meine, andere) => [...new Set(andere.flatMap((b) => meine.filter((a) => trifft(a, b)).map((a) => (a.length > b.length ? a : b))))].sort();

function los() {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const still = (...a) => { try { return git(...a); } catch { return ''; } };
  const zeilen = (t) => t.split('\n').filter(Boolean);
  try { git('fetch', '--prune', 'origin'); } catch { console.log('Achtung: GitHub nicht erreichbar, der Vergleich kann veraltet sein.\n'); }

  const ich = git('rev-parse', '--abbrev-ref', 'HEAD');
  if (!still('rev-parse', '--verify', 'origin/main')) { console.log('origin/main fehlt.'); return 1; }
  const geaendert = (ref) => { const basis = still('merge-base', 'origin/main', ref); return basis ? zeilen(git('diff', '--name-only', basis, ref)) : []; };
  const datei = (zweig) => `ziele/${zweig.replaceAll('/', '-')}.md`;
  let ziel; try { ziel = zielLesen(readFileSync(datei(ich), 'utf8')); } catch { ziel = zielLesen(''); }
  const offen = [...zeilen(still('diff', '--name-only', 'HEAD')), ...zeilen(still('ls-files', '--others', '--exclude-standard'))];
  const nurEigen = (d) => !d.startsWith('ziele/');
  const meine = [...new Set([...ziel.dateien, ...geaendert('HEAD'), ...offen])].filter(nurEigen);
  let fragen = 0;

  console.log(`Du bist auf "${ich}": ${ziel.baut || `noch kein Ziel, bitte ${datei(ich)} anlegen`}`);
  if (ich === 'main') { console.log('  Bitte nicht auf main arbeiten, sondern auf einem eigenen Zweig.'); fragen++; }
  const hinten = Number(still('rev-list', '--count', 'HEAD..origin/main') || 0);
  if (hinten) console.log(`  main ist ${hinten} Schritt(e) weiter: erst "git merge origin/main".`);

  const grenze = Date.now() / 1000 - TAGE * 86400;
  const zweige = zeilen(git('for-each-ref', '--format=%(refname:short) %(committerdate:unix)', 'refs/remotes/origin'))
    .map((z) => z.split(' ')).filter(([r, t]) => r.startsWith('origin/') && !['origin/main', 'origin/HEAD', `origin/${ich}`].includes(r) && Number(t) > grenze);
  for (const [ref] of zweige) {
    const dateien = geaendert(ref);
    if (!dateien.length) continue; // alles schon in main
    const z = zielLesen(still('show', `${ref}:${datei(ref.slice(7))}`)), alle = [...new Set([...z.dateien, ...dateien])].filter(nurEigen);
    console.log(`\n${ref.slice(7)}${z.wer ? ` (${z.wer})` : ''}: ${z.baut || 'kein Ziel angegeben'}${z.stand ? `, ${z.stand}` : ''}`);
    const treffer = gemeinsam(meine, alle);
    if (!treffer.length) { console.log('  Kein Überschneiden.'); continue; }
    fragen++;
    console.log(`  Ihr arbeitet beide an: ${treffer.join(', ')}`);
    let konflikt = '';
    try { git('merge-tree', '--write-tree', '--name-only', 'HEAD', ref); } catch (e) { if (e.status === 1) konflikt = zeilen(String(e.stdout)).slice(1).filter((d) => nurEigen(d) && dateien.includes(d)).join(', '); }
    console.log(konflikt ? `  Dieselben Stellen geändert, das passt nicht zusammen: ${konflikt}` : '  Bisher lässt es sich zusammenführen. Sprecht euch trotzdem ab.');
  }
  console.log(fragen ? '\nBitte klären, bevor weitergebaut wird.' : '\nFreie Bahn.');
  return fragen ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = los();
