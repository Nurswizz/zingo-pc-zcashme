// The Kelvin sign is here because toLowerCase() turns it into a plain "k".
const LETTERS = /[\p{Script=Cyrillic}\p{Script=Greek}\uFF01-\uFF5E\u212A]/gu;
const INVISIBLE = /\p{Default_Ignorable_Code_Point}/gu;

const each = (text: string, pattern: RegExp): string[] => [...new Set(text.match(pattern))];
const codeOf = (char: string): string => `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;

/**
 * The characters that make a text read as a Zcash Name it is not: letters of other
 * alphabets that look Latin, with their codes, and the codes of invisible ones.
 */
export const lookAlikes = (text: string): { letters: string[]; invisible: string[] } => ({
  letters: each(text, LETTERS).map((char) => `${char} (${codeOf(char)})`),
  invisible: each(text, INVISIBLE).map(codeOf),
});

/** A shorter name has too many honest neighbours, such as bob and rob: there only letters that look the same count. */
const MIN_SLIP_LENGTH = 5;

/** The same text for names that read the same: mar1a and marla, rnike and mike. */
const fold = (name: string): string =>
  name
    .replace(/[1i]/g, "l")
    .replace(/0/g, "o")
    .replace(/5/g, "s")
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/cl/g, "d");

/** Whether one character added, missing or changed, or two neighbours swapped, turn `a` into `b`. */
const oneSlip = (a: string, b: string): boolean => {
  const shorter = Math.min(a.length, b.length);
  let start = 0;
  while (start < shorter && a[start] === b[start]) start++;
  let end = 0;
  while (end < shorter - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const x = a.slice(start, a.length - end);
  const y = b.slice(start, b.length - end);
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && x === y[1] + y[0]);
};

/** The known Zcash Name that `name`, not one of them, can be mistaken for. All without the suffix. */
export const similarName = (name: string, known: string[]): string | undefined => {
  if (known.includes(name)) return undefined;
  const folded = fold(name);
  return known.find((other) => {
    const otherFolded = fold(other);
    if (folded === otherFolded) return true;
    return (
      Math.min(name.length, other.length) >= MIN_SLIP_LENGTH && (oneSlip(name, other) || oneSlip(folded, otherFolded))
    );
  });
};
