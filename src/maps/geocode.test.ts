import { describe, expect, it } from "vitest";
import { parseCoordinates } from "./geocode";

describe("coordinates pasted in a place", () => {
  it("reads plain pairs and map links", () => {
    expect(parseCoordinates("45.6495, 13.7768")).toEqual({ lat: 45.6495, lng: 13.7768 });
    expect(parseCoordinates("45.6495 13.7768")).toEqual({ lat: 45.6495, lng: 13.7768 });
    expect(parseCoordinates("-33.8568, 151.2153")).toEqual({ lat: -33.8568, lng: 151.2153 });
    expect(parseCoordinates("https://www.google.com/maps/@45.6495,13.7768,17z")).toEqual({ lat: 45.6495, lng: 13.7768 });
    expect(parseCoordinates("https://maps.google.com/?q=45.6495,13.7768")).toEqual({ lat: 45.6495, lng: 13.7768 });
    expect(parseCoordinates("https://www.openstreetmap.org/#map=17/45.64950/13.77680")).toEqual({ lat: 45.6495, lng: 13.7768 });
  });
  it("leaves addresses to the search", () => {
    expect(parseCoordinates("Molo Audace, Trieste")).toBeNull();
    expect(parseCoordinates("Via Roma 12")).toBeNull();
    expect(parseCoordinates("95, 200")).toBeNull();
  });
});
