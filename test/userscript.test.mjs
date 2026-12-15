import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const userscript = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../linuxdo-wecom.user.js"),
  "utf8"
);

describe("built userscript", () => {
  it("ships v2.0.9 without leftover left TOC copy", () => {
    assert.match(userscript, /@version\s+2\.0\.9/);
    const raw = "https://raw.githubusercontent.com/anlostsheep/linuxdo-wecom-ui/main/linuxdo-wecom.user.js";
    const header = userscript.slice(0, userscript.indexOf("// ==/UserScript=="));
    assert.ok(header.includes(`// @updateURL    ${raw}`));
    assert.ok(header.includes(`// @downloadURL  ${raw}`));
    assert.match(userscript, /wecom-doc-theme/);
    assert.match(userscript, /WECOM_BRAND_SVG/);
    assert.match(userscript, /wecom-doc-icon/);
    assert.match(userscript, /topic-navigation/);
    assert.match(userscript, /keepOpUncloaked/);
    assert.match(userscript, /watchTabDisguise/);
    assert.match(userscript, /hookTitleSetter/);
    assert.match(userscript, /\.topic-footer-presence/);
    assert.doesNotMatch(userscript, /\.disableCloaking\(\)/);
    assert.doesNotMatch(userscript, /TOC目录/);
    assert.doesNotMatch(userscript, /wecom-toc-level-3/);
    assert.doesNotMatch(userscript, /dockComments/);
    assert.doesNotMatch(userscript, /html\.wecom-doc-topic \.topic-owner,/);
  });
});


