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
