import { lookAlikes, similarName } from "./lookAlikes";

const NONE = { letters: [], invisible: [] };

const NAMES = `
  james mary robert patricia john jennifer michael linda david elizabeth william barbara richard susan joseph
  jessica thomas sarah christopher karen charles lisa daniel nancy matthew betty anthony margaret mark sandra
  donald ashley steven kimberly paul emily andrew donna joshua michelle kenneth carol kevin amanda brian dorothy
  george melissa timothy deborah ronald stephanie edward rebecca jason sharon jeffrey laura ryan cynthia jacob
  kathleen gary amy nicholas angela eric shirley jonathan anna stephen brenda larry pamela justin emma scott
  nicole brandon helen benjamin samantha samuel katherine gregory christine alexander debra frank rachel patrick
  carolyn raymond janet jack catherine dennis maria jerry heather tyler diane aaron ruth jose julie adam olivia
  nathan joyce henry virginia zachary victoria douglas kelly peter lauren kyle christina noah joan ethan evelyn
  jeremy judith walter megan christian andrea keith cheryl roger hannah terry jacqueline austin martha sean
  gloria gerald teresa carl ann harold sara dylan madison arthur frances lawrence kathryn jordan janice jesse
  jean bryan abigail billy alice bruce julia gabriel judy joe sophia logan grace alan denise juan amber albert
  doris willie marilyn elijah danielle wayne beverly randy isabella vincent theresa mason diana roy natalie
  ralph brittany bobby charlotte russell marie bradley kayla philip alexis eugene lori bob rob tom tim max ben
  sam leo eva ivan oleg igor anton dmitry sergey pavel nikita olga elena irina natasha svetlana tatiana marina
  daria polina ksenia aidar dana nurlan aigerim timur ruslan marat azamat carlos luis miguel pedro diego pablo
  sofia lucia carmen mateo santiago valentina camila joao ana rafael bruno mehmet mustafa ahmet ali fatma ayse
  emre can deniz wei ming ling hiro yuki kenji sakura omar fatima hassan layla ahmed priya raj arjun anita
  satoshi alicia zooko hal vitalik nick wendy mallory trent oscar carla paula claudia martin marco luca giulia
  chiara lorenzo felix lukas jonas lena mia noor zoe ella lily chloe
`
  .trim()
  .split(/\s+/);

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

describe("similarName", () => {
  it.each([
    ["mar1a", "maria"],
    ["marla", "maria"],
    ["b0b", "bob"],
    ["ian", "lan"],
    ["rnike", "mike"],
    ["vvendy", "wendy"],
    ["ciaire", "claire"],
    ["dark", "clark"],
    ["5am", "sam"],
    ["mariaa", "maria"],
    ["santigo", "santiago"],
    ["marta", "maria"],
    ["maira", "maria"],
    ["benrard", "bernard"],
  ])("Tests that %s is taken for %s, and the other way round", (a, b) => {
    expect(similarName(a, ["somebody", b])).toBe(b);
    expect(similarName(b, [a])).toBe(a);
  });

  it.each([
    ["bob", "rob"],
    ["mark", "mary"],
    ["tom", "tim"],
    ["maria", "mar"],
    ["maria", "mirai"],
    ["alice", "bob"],
  ])("Tests that %s is not taken for %s", (a, b) => {
    expect(similarName(a, [b])).toBeUndefined();
  });

  it("Tests that a known name is never taken for another known one", () => {
    expect(similarName("marie", ["maria", "marie"])).toBeUndefined();
    expect(similarName("maria", [])).toBeUndefined();
  });

  it("Tests that among 306 common names fewer than 1 pair in 2000 warns", () => {
    const pairs = NAMES.flatMap((a, i) => NAMES.slice(i + 1).filter((b) => similarName(a, [b])));
    expect(NAMES).toHaveLength(306);
    expect(pairs).toHaveLength(21);
  });
});
