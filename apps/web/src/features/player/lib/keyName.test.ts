import { describe, expect, it } from "vitest";
import type { KeySection } from "../../../audio/keyDetection";
import { describeKeys, keyAt, keyName } from "./keyName";

const keys: KeySection[] = [
  { start: 0, key: { tonic: 4, mode: "major" } },
  { start: 155, key: { tonic: 6, mode: "major" } },
];

describe("key names", () => {
  it("names a key after transposing, wrapping around the octave", () => {
    expect(keyName({ tonic: 7, mode: "minor" })).toBe("Gm");
    expect(keyName({ tonic: 7, mode: "minor" }, 2)).toBe("Am");
    expect(keyName({ tonic: 11, mode: "major" }, 1)).toBe("C");
    expect(keyName({ tonic: 0, mode: "major" }, -12)).toBe("C");
    expect(keyName({ tonic: 0, mode: "major" }, -1)).toBe("B");
  });

  it("finds the key at a point in the song", () => {
    expect(keyAt(keys, 0)?.tonic).toBe(4);
    expect(keyAt(keys, 154.9)?.tonic).toBe(4);
    expect(keyAt(keys, 155)?.tonic).toBe(6);
    expect(keyAt([], 10)).toBeNull();
  });

  it("describes key changes", () => {
    expect(describeKeys(keys)).toBe("E, then F# from 2:35");
  });
});
