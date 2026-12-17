import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module
import { scan } from "../scripts/leakcheck.mjs";

describe("white-label leak gate", () => {
  it("finds no original brand terms in source, tests, public files, package.json, README or the build", () => {
    expect(scan(".")).toEqual([]);
  });
});
