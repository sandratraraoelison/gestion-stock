/**
 * Code 128B (jeu ASCII 32 à 126) : encode une référence produit (SKU) en barres
 * lisibles par un lecteur de codes-barres. Aucune dépendance externe.
 * Chaque motif fait 11 modules (13 pour le caractère d'arrêt) : 1 = barre, 0 = espace.
 */
const PATTERNS: string[] = [
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100',
  '10001001100', '10011001000', '10011000100', '10001100100', '11001001000',
  '11001000100', '11000100100', '10110011100', '10011011100', '10011001110',
  '10111001100', '10011101100', '10011100110', '11001110010', '11001011100',
  '11001001110', '11011100100', '11001110100', '11101101110', '11101001100',
  '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
  '11011011000', '11011000110', '11000110110', '10100011000', '10001011000',
  '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
  '11000101000', '11000100010', '10110111000', '10110001110', '10001101110',
  '10111011000', '10111000110', '10001110110', '11101110110', '11010001110',
  '11000101110', '11011101000', '11011100010', '11011101110', '11101011000',
  '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
  '11101111010', '11001000010', '11110001010', '10100110000', '10100001100',
  '10010110000', '10010000110', '10000101100', '10000100110', '10110010000',
  '10110000100', '10011010000', '10011000010', '10000110100', '10000110010',
  '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
  '10100111100', '10010111100', '10010011110', '10111100100', '10011110100',
  '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
  '11011110110', '11110110110', '10101111000', '10100011110', '10001011110',
  '10111101000', '10001110100', '11110101000', '11110100010', '10111011110',
  '10111101110', '11101011110', '11110101110',
  '11010000100', '11010010000', '11010011100',
  '1100011101011',
];

const START_B = 104;
const STOP = 106;

/** Ne garde que les caractères imprimables ASCII (les accents sont retirés). */
export function sanitizeBarcodeValue(raw: string): string {
  const ascii = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '')
    .trim();
  return ascii.length > 0 ? ascii : '0';
}

/** Suite de modules (1 = barre, 0 = espace) pour la valeur donnée. */
export function code128b(raw: string): string {
  const value = sanitizeBarcodeValue(raw);
  const codes: number[] = [START_B];
  for (let i = 0; i < value.length; i += 1) {
    codes.push(value.charCodeAt(i) - 32);
  }
  let sum = START_B;
  for (let i = 1; i < codes.length; i += 1) sum += i * codes[i];
  codes.push(sum % 103);
  codes.push(STOP);
  return codes.map((code) => PATTERNS[code]).join('');
}

export interface BarcodeBar {
  x: number;
  width: number;
}

/** Barres noires (position et largeur en modules) prêtes à dessiner. */
export function barcodeBars(raw: string): { bars: BarcodeBar[]; modules: number } {
  const bits = code128b(raw);
  const bars: BarcodeBar[] = [];
  let start = -1;
  for (let i = 0; i < bits.length; i += 1) {
    if (bits[i] === '1' && start === -1) start = i;
    if (bits[i] !== '1' && start !== -1) {
      bars.push({ x: start, width: i - start });
      start = -1;
    }
  }
  if (start !== -1) bars.push({ x: start, width: bits.length - start });
  return { bars, modules: bits.length };
}

/** SVG autonome (chaîne) pour la page d'impression des étiquettes. */
export function barcodeSvgMarkup(raw: string, height = 34, moduleWidth = 1.4): string {
  const { bars, modules } = barcodeBars(raw);
  const width = modules * moduleWidth;
  const rects = bars
    .map(
      (bar) =>
        `<rect x="${(bar.x * moduleWidth).toFixed(2)}" y="0" width="${(bar.width * moduleWidth).toFixed(2)}" height="${height}" fill="#000"/>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width.toFixed(1)}" height="${height}" viewBox="0 0 ${width.toFixed(1)} ${height}" preserveAspectRatio="none">${rects}</svg>`;
}
