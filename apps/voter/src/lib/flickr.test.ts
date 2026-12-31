import { describe, expect, it } from "vitest";
import { FLICKR_LICENCES, fromFlickrPhoto } from "./flickr";
import { allowedLicence } from "./photo-rank";

const photo = {
  id: "5361",
  owner: "12345@N00",
  title: " Anna at Cannes ",
  license: "12",
  ownername: "Jo Photographer",
  datetaken: "2024-05-18 20:31:04",
  datetakenunknown: "0",
  url_o: "https://live.staticflickr.com/1/5361_o.jpg",
  width_o: 4000,
  height_o: 6000,
  url_h: "https://live.staticflickr.com/1/5361_h.jpg",
  width_h: 1067,
  height_h: 1600,
  url_z: "https://live.staticflickr.com/1/5361_z.jpg",
  width_z: 427,
  height_z: 640,
};

describe("Flickr photos", () => {
  it("become candidates credited to their owner, with their licence and page", () => {
    expect(fromFlickrPhoto(photo)).toEqual({
      source: "flickr",
      sourceId: "5361",
      url: "https://www.flickr.com/photos/12345@N00/5361",
      imageUrl: "https://live.staticflickr.com/1/5361_h.jpg",
      previewUrl: "https://live.staticflickr.com/1/5361_z.jpg",
      width: 4000,
      height: 6000,
      takenAt: "2024-05-18",
      title: "Anna at Cannes",
      author: "Jo Photographer",
      licence: { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
      pageUrl: "https://www.flickr.com/photos/12345@N00/5361",
    });
  });

  it("leave out other licences, and the date when Flickr doesn't know it", () => {
    expect(fromFlickrPhoto({ ...photo, license: "2" })).toBeNull();
    expect(fromFlickrPhoto({ ...photo, license: "7" })).toBeNull();
    expect(fromFlickrPhoto({ ...photo, datetakenunknown: "1" })?.takenAt).toBeNull();
  });

  it("only ever name licences Voter allows", () => {
    for (const { name } of Object.values(FLICKR_LICENCES))
      expect(allowedLicence(name), name).toBe(true);
  });
});
