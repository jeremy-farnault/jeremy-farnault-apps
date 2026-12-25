import { describe, expect, it } from "vitest";
import { photoUrl } from "./photo-url";

describe("photoUrl", () => {
  it("shrinks a Wikimedia thumbnail to the width asked", () => {
    expect(
      photoUrl(
        "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/Scarlett_Johansson-8588.jpg/1280px-Scarlett_Johansson-8588.jpg",
        500
      )
    ).toBe(
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/Scarlett_Johansson-8588.jpg/500px-Scarlett_Johansson-8588.jpg"
    );
  });

  it("turns a Wikimedia original into a thumbnail", () => {
    expect(
      photoUrl(
        "https://upload.wikimedia.org/wikipedia/commons/c/c4/Ana_de_Armas_%2854462619561%29_%28cropped_3%29.jpg",
        250
      )
    ).toBe(
      "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c4/Ana_de_Armas_%2854462619561%29_%28cropped_3%29.jpg/250px-Ana_de_Armas_%2854462619561%29_%28cropped_3%29.jpg"
    );
  });

  it("gives an SVG's thumbnail as a PNG", () => {
    expect(photoUrl("https://upload.wikimedia.org/wikipedia/commons/1/1a/Face.svg", 500)).toBe(
      "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/Face.svg/500px-Face.svg.png"
    );
  });

  it("leaves uploads and other sites alone", () => {
    const upload = "https://bucket.s3.eu-north-1.amazonaws.com/voter/u1/abc.jpg";
    expect(photoUrl(upload, 500)).toBe(upload);
    expect(photoUrl("https://example.com/1.jpg", 250)).toBe("https://example.com/1.jpg");
  });
});
