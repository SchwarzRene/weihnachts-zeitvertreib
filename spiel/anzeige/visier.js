// Zeigt, wohin man zielt und wie weit der Schuss streuen kann.
export function visierMalen(buehne, ich, winkel, streuung, weite) {
  const { g } = buehne, m = (buehne.dpr ?? 1) * (buehne.zoom || 1), x = ich.x, y = ich.y - 18, anfang = 26;
  const punkt = (w, r) => [x + Math.cos(w) * r, y + Math.sin(w) * r];
  g.save();
  g.setTransform(m, 0, 0, m, -buehne.links * m, -buehne.oben * m);
  g.beginPath(); g.moveTo(...punkt(winkel - streuung, anfang)); g.arc(x, y, weite, winkel - streuung, winkel + streuung); g.lineTo(...punkt(winkel + streuung, anfang)); g.closePath();
  g.fillStyle = 'rgba(255, 242, 210, .16)'; g.fill();
  g.beginPath(); g.moveTo(...punkt(winkel, anfang)); g.lineTo(...punkt(winkel, weite));
  g.setLineDash([6, 6]); g.lineWidth = 2; g.strokeStyle = 'rgba(200, 57, 31, .85)'; g.stroke();
  g.restore();
}
