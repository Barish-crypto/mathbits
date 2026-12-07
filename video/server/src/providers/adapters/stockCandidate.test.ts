import test from "node:test";
import assert from "node:assert/strict";
import { pexelsPhotoToCandidate, pexelsSlugText } from "./pexelsAdapter.js";
import { pixabayHitToCandidate } from "./pixabayAdapter.js";
import { clampPerPage, stockCandidateId } from "./stockCandidate.js";

test("pexelsSlugText turns the photo page URL into words", () => {
  assert.equal(pexelsSlugText("https://www.pexels.com/photo/white-ceramic-mug-1234/"), "white ceramic mug");
  assert.equal(pexelsSlugText("https://www.pexels.com/photo/1234/"), "");
  assert.equal(pexelsSlugText(""), "");
});

test("pexelsPhotoToCandidate uses alt (never the photographer) and large2x", () => {
  const c = pexelsPhotoToCandidate(
    {
      id: 42,
      width: 3000,
      height: 4500,
      url: "https://www.pexels.com/photo/coffee-cup-42/",
      alt: "  Takeaway   coffee cup on desk ",
      photographer: "Jane Doe",
      photographer_url: "https://www.pexels.com/@jane",
      src: { large2x: "https://img/large2x.jpg", portrait: "https://img/portrait.jpg" },
    },
    "coffee",
    3
  );
  assert.ok(c);
  assert.equal(c.provider, "pexels");
  assert.equal(c.photoId, "42");
  assert.equal(c.metadataText, "Takeaway coffee cup on desk");
  assert.ok(!c.metadataText.includes("Jane"));
  assert.equal(c.downloadUrl, "https://img/large2x.jpg");
  assert.equal(c.author, "Jane Doe");
  assert.equal(c.licenseUrl, "https://www.pexels.com/license/");
  assert.equal(c.query, "coffee");
  assert.equal(c.rank, 3);
  assert.equal(stockCandidateId(c), "pexels:42");
});

test("pexelsPhotoToCandidate falls back to the slug when alt is empty and drops photos without src", () => {
  const base = { id: 1, width: 1, height: 1, url: "https://www.pexels.com/photo/paper-cup-1/", photographer: "x", photographer_url: "y" };
  assert.equal(pexelsPhotoToCandidate({ ...base, alt: "", src: { original: "https://o" } })?.metadataText, "paper cup");
  assert.equal(pexelsPhotoToCandidate({ ...base, src: {} }), null);
});

test("pixabayHitToCandidate uses tags and builds the author URL", () => {
  const c = pixabayHitToCandidate({
    id: 7,
    pageURL: "https://pixabay.com/photos/cup-7/",
    tags: "coffee, cup, takeaway",
    largeImageURL: "https://px/large.jpg",
    webformatURL: "https://px/web.jpg",
    imageWidth: 2000,
    imageHeight: 3000,
    user: "bob smith",
    user_id: 99,
  });
  assert.ok(c);
  assert.equal(c.metadataText, "coffee, cup, takeaway");
  assert.equal(c.downloadUrl, "https://px/large.jpg");
  assert.equal(c.authorUrl, "https://pixabay.com/users/bob%20smith-99/");
  assert.equal(c.license, "Pixabay Content License");
});

test("clampPerPage defaults to 15 and respects provider bounds", () => {
  assert.equal(clampPerPage(undefined, 1, 80), 15);
  assert.equal(clampPerPage(500, 1, 80), 80);
  assert.equal(clampPerPage(1, 3, 200), 3);
  assert.equal(clampPerPage(Number.NaN, 3, 200), 15);
});
