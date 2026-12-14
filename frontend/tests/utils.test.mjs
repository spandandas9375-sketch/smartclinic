import assert from "node:assert/strict";
import test from "node:test";
import { dataUrlToBlob, escapeHtml } from "../src/utils/html.js";

test("escapeHtml escapes dangerous HTML characters", () => {
  assert.equal(
    escapeHtml(`<img src=x onerror="alert('xss')"> & test`),
    "&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt; &amp; test"
  );
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(42), "42");
});

test("dataUrlToBlob accepts valid PNG and PDF data URLs", () => {
  const png = dataUrlToBlob(
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/j0sAAAAASUVORK5CYII="
  );
  assert.equal(png.mime, "image/png");
  assert.equal(png.ext, "png");
  assert.ok(png.blob.size > 0);

  const pdf = dataUrlToBlob(`data:application/pdf;base64,${btoa("%PDF-1.4\n")}`);
  assert.equal(pdf.mime, "application/pdf");
  assert.equal(pdf.ext, "pdf");
});

test("dataUrlToBlob rejects SVG, HTML, and malformed URLs", () => {
  assert.throws(() => dataUrlToBlob("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="));
  assert.throws(() => dataUrlToBlob("data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4="));
  assert.throws(() => dataUrlToBlob("javascript:alert(1)"));
});
