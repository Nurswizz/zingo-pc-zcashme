import { lookAlikes } from "./lookAlikes";

const NONE = { letters: [], invisible: [] };

describe("lookAlikes", () => {
  it("Tests that plain names, addresses and accented Latin letters hold none", () => {
    for (const text of ["", "zechariah", "maria.zec", "u1abc09", "josé", "Zechariah"]) {
      expect(lookAlikes(text)).toEqual(NONE);
    }
  });

  it("Tests that Cyrillic, Greek, full-width letters and the Kelvin sign are named, each once", () => {
    expect(lookAlikes("z\u0435ch\u0430riah\u0435")).toEqual({
      letters: ["\u0435 (U+0435)", "\u0430 (U+0430)"],
      invisible: [],
    });
    expect(lookAlikes("z\u03bfe").letters).toEqual(["\u03bf (U+03BF)"]);
    expect(lookAlikes("\uff4daria\uff0ezec").letters).toEqual(["\uff4d (U+FF4D)", "\uff0e (U+FF0E)"]);
    expect(lookAlikes("\u212aate").letters).toEqual(["\u212a (U+212A)"]);
  });

  it("Tests that zero width characters, a byte order mark and bidi controls are found anywhere", () => {
    for (const [char, code] of [
      ["\u200b", "U+200B"],
      ["\u200d", "U+200D"],
      ["\u2060", "U+2060"],
      ["\ufeff", "U+FEFF"],
      ["\u202e", "U+202E"],
      ["\u2066", "U+2066"],
    ]) {
      expect(lookAlikes(`ma${char}ria`)).toEqual({ letters: [], invisible: [code] });
      expect(lookAlikes(`${char}maria`)).toEqual({ letters: [], invisible: [code] });
    }
  });
});
