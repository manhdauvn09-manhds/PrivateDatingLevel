import { describe, expect, it } from "vitest";

import { toQueryParams } from "./discovery-filter-store";

describe("toQueryParams", () => {
  it("serialises only set fields", () => {
    expect(toQueryParams({})).toEqual({});
    expect(toQueryParams({ gender: "female" })).toEqual({ gender: "female" });
    expect(
      toQueryParams({ gender: "any", ageMin: "25-30", ageMax: "36-40" }),
    ).toEqual({ gender: "any", age_min: "25-30", age_max: "36-40" });
  });
});
