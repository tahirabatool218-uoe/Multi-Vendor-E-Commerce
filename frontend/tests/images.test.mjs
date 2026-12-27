// Needs Node 22.18+ (imports the TypeScript source directly).
import { URL } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import { responsiveImage } from "../src/utils/images.ts";

const stored = "https://res.cloudinary.com/demo/image/upload/v1712/ecommerce-products/abc.jpg";

test("Cloudinary uploads get format, quality and width, keeping the version", () => {
  const card = responsiveImage(stored, "card");
  assert.equal(card.src, "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_480/v1712/ecommerce-products/abc.jpg");
  assert.equal(card.srcSet.split(", ").length, 4);
  assert.match(responsiveImage(stored, "detail").src, /q_auto:best,c_limit,w_1200\/v1712/);
  assert.match(responsiveImage(stored, "thumb").srcSet, /w_96\/.* 96w/);
});

test("Unsplash sample images are resized without losing other parameters", () => {
  const src = new URL(responsiveImage("https://images.unsplash.com/photo-1?auto=format&fit=crop&w=900&q=85", "card").src);
  assert.equal(src.searchParams.get("w"), "480");
  assert.equal(src.searchParams.get("fit"), "crop");
});

test("signed, private, unknown and local URLs are left unchanged", () => {
  for (const url of [
    "https://res.cloudinary.com/demo/image/upload/s--abcd1234--/v1/a.jpg",
    "https://res.cloudinary.com/demo/image/authenticated/v1/a.jpg",
    "https://res.cloudinary.com/demo/image/private/v1/a.jpg",
    "https://example.com/a.jpg",
    "blob:http://localhost/123",
  ]) {
    assert.deepEqual(responsiveImage(url, "card"), { src: url });
  }
});
