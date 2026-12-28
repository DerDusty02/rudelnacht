// Eigene Grafiken als SVG. Der Wald wird aus einem festen Muster gezeichnet.

function tannen(grundlinie, hoehe, breite, versatz, farbe) {
  let pfad = '';
  let i = 0;
  for (let x = -20 + versatz; x < 420; x += breite * (0.62 + 0.3 * Math.abs(Math.sin(i * 2.1)))) {
    const h = hoehe * (0.65 + 0.45 * Math.abs(Math.sin(i * 1.7 + versatz)));
    const b = breite / 2;
    const y = grundlinie;
    pfad += `M${x} ${y - h}L${x + b * 0.45} ${y - h * 0.62}L${x + b * 0.25} ${y - h * 0.62}L${x + b * 0.75} ${y - h * 0.3}`
      + `L${x + b * 0.45} ${y - h * 0.3}L${x + b} ${y}L${x - b} ${y}L${x - b * 0.45} ${y - h * 0.3}L${x - b * 0.75} ${y - h * 0.3}`
      + `L${x - b * 0.25} ${y - h * 0.62}L${x - b * 0.45} ${y - h * 0.62}Z`;
    i += 1;
  }
  return `<path fill="${farbe}" d="${pfad}M0 ${grundlinie - 1}H400V900H0Z"/>`;
}

const augen = (x, y, g = 1) => `<g fill="#f0cf7a" transform="translate(${x} ${y}) scale(${g})"><path d="M0 0L11 4L3 8Z"/><path d="M30 0L19 4L27 8Z"/></g>`;

// Startbild: Mond, drei Reihen Tannen, und zwischen den Stämmen sieht jemand zurück.
export const wald = () => `<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <circle cx="268" cy="296" r="66" fill="#f0cf7a"/>
  <circle cx="246" cy="276" r="10" fill="#dcb75f"/><circle cx="290" cy="316" r="15" fill="#dcb75f"/><circle cx="256" cy="328" r="7" fill="#dcb75f"/>
  ${tannen(590, 170, 58, 0, '#25483d')}
  ${tannen(690, 190, 72, 24, '#193529')}
  ${tannen(800, 190, 88, 50, '#0c1a16')}
  <g class="blinzeln">${augen(66, 668, 0.9)}</g>
  <g class="blinzeln spaet">${augen(268, 690, 0.7)}</g>
</svg>`;

export const sonne = () => `<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <circle class="aufgang" cx="195" cy="380" r="84" fill="#d9822b"/>
  ${tannen(620, 170, 58, 0, '#a9bbab')}
  ${tannen(720, 190, 72, 24, '#6f8b7b')}
  ${tannen(830, 190, 88, 50, '#3f5f52')}
</svg>`;
// Sonnenlauf für die Diskussion: anteil 0 = Morgen, 1 = die Sonne geht unter.
export function sonnenlauf() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 320 150');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<path d="M20 140A140 130 0 0 1 300 140" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/>
    <path d="M0 140H320" stroke="currentColor" stroke-opacity=".5" stroke-width="2"/>
    <circle r="15" fill="var(--akzent)"/>`;
  const punkt = svg.querySelector('circle');
  return {
    svg,
    setze(anteil) {
      const w = Math.PI * (1 - Math.min(1, Math.max(0, anteil)));
      punkt.setAttribute('cx', 160 + 140 * Math.cos(w));
      punkt.setAttribute('cy', 140 - 130 * Math.sin(w));
    },
  };
}

export const drehpfeil = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.6-5.4M19 3v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
