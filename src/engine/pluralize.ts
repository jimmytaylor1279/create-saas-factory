/**
 * Proper English pluralization with irregular support.
 */

const IRREGULARS: Record<string, string> = {
  person: 'people',
  child: 'children',
  man: 'men',
  woman: 'women',
  mouse: 'mice',
  goose: 'geese',
  tooth: 'teeth',
  foot: 'feet',
  ox: 'oxen',
  leaf: 'leaves',
  life: 'lives',
  knife: 'knives',
  wife: 'wives',
  half: 'halves',
  shelf: 'shelves',
  wolf: 'wolves',
  calf: 'calves',
  loaf: 'loaves',
  self: 'selves',
};

/**
 * Return the English plural of a singular noun.
 * Handles irregulars, consonant+y→ies, sibilant endings (s/x/z/ch/sh)→es,
 * f/fe→ves, and fallback +s.
 */
export function pluralize(word: string): string {
  if (!word) return word;

  const lower = word.toLowerCase();

  // Check irregulars (case-insensitive lookup)
  if (IRREGULARS[lower]) {
    const plural = IRREGULARS[lower];
    // Preserve original casing of first letter
    if (word[0] === word[0].toUpperCase()) {
      return plural.charAt(0).toUpperCase() + plural.slice(1);
    }
    return plural;
  }

  // Consonant + y → ies
  if (/[^aeiou]y$/i.test(word)) {
    return word.slice(0, -1) + 'ies';
  }

  // Sibilant endings: s, x, z, ch, sh → +es
  if (/(?:s|x|z|ch|sh)$/i.test(word)) {
    return word + 'es';
  }

  // f → ves (not already caught by irregulars)
  if (/[^f]f$/i.test(word)) {
    return word.slice(0, -1) + 'ves';
  }

  // fe → ves
  if (/fe$/i.test(word)) {
    return word.slice(0, -2) + 'ves';
  }

  // Default: +s
  return word + 's';
}
