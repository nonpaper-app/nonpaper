import { describe, expect, it } from "vitest";
import { embedUrl, videoSite } from "./video";

describe("video links", () => {
  it("plays YouTube, Vimeo and Google Drive links inside the app", () => {
    expect(embedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=42");
    expect(embedUrl("https://youtu.be/dQw4w9WgXcQ?t=1m5s")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=65");
    expect(embedUrl("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embedUrl("https://vimeo.com/76979871")).toBe("https://player.vimeo.com/video/76979871");
    expect(embedUrl("https://drive.google.com/file/d/1AbC_dEf/view?usp=sharing")).toBe("https://drive.google.com/file/d/1AbC_dEf/preview");
    expect(embedUrl("https://drive.google.com/open?id=1AbC_dEf")).toBe("https://drive.google.com/file/d/1AbC_dEf/preview");
  });
  it("leaves other links and words alone", () => {
    expect(embedUrl("https://example.org/film.mp4")).toBeNull();
    expect(embedUrl("non è un link")).toBeNull();
    expect(videoSite("https://youtu.be/x")).toBe("YouTube");
  });
});
