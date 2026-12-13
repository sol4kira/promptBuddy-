import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";

describe("Stage D, E, F, G: Server Routing, UX Navigation & Visual Cleanup", () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  test("GET / returns 200 and index.html with Stage E, F, G features", async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.ok(text.includes("PromptBuddy"));
    assert.ok(text.includes('src="/script.js"'));

    // Stage G: Tagline in navbar
    assert.ok(text.includes('class="brand-tagline"'));
    assert.ok(text.includes("Generate clear, useful prompts for study, research, or coding."));

    // Stage G: Visually hidden h1
    assert.ok(text.includes('<h1 class="visually-hidden">Generate a prompt</h1>'));

    // Stage G: Absence of welcome header, ideas banner, specific banner
    assert.ok(!text.includes('class="welcome-header"'));
    assert.ok(!text.includes('class="ideas-banner"'));
    assert.ok(!text.includes('id="specificBanner"'));
    assert.ok(!text.includes('id="viewTemplatesBtn"'));

    // Stage E & G: Plain New prompt button
    assert.ok(text.includes('id="newPromptBtn"'));
    assert.ok(text.includes('class="btn-new-prompt-plain"'));
    assert.ok(text.includes("New prompt"));

    // Stage G: Sidebar headers have header-left
    assert.ok(text.includes('class="sidebar-card tips-card"'));
    assert.ok(text.includes('class="sidebar-card contact-card"'));

    // Stage F: Desktop nav on /
    assert.ok(text.includes('href="/" class="brand-logo"'));
    assert.ok(text.includes('href="/" class="nav-item" aria-current="page" id="navGenerateLink">Generate</a>'));
    assert.ok(text.includes('id="navTemplatesBtn">Templates</button>'));
    assert.ok(text.includes('href="/history.html" class="nav-item" id="navHistoryLink">History</a>'));
    assert.ok(!text.includes('id="navHomeLink"'));

    // Stage F: Mobile bottom bar on /
    assert.ok(text.includes('id="mobileGenerateTab" aria-current="page"'));
    assert.ok(text.includes('id="mobileTemplatesTab"'));
    assert.ok(text.includes('id="mobileHistoryTab"'));
    assert.ok(!text.includes('id="mobileHomeTab"'));
    assert.ok(!text.includes('id="mobileSavedTab"'));
  });

  test("GET /history.html returns 200 and history.html with Stage F nav, History naming & Stage G header", async () => {
    const res = await fetch(`${baseUrl}/history.html`);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.ok(text.includes("<title>Prompt History - PromptBuddy</title>"));
    assert.ok(text.includes('class="history-title">Prompt History</h1>'));
    assert.ok(text.includes('src="/js/history.js"'));

    // Stage G: Tagline in navbar
    assert.ok(text.includes('class="brand-tagline"'));
    assert.ok(text.includes("Generate clear, useful prompts for study, research, or coding."));

    // Stage F: Desktop nav on /history.html
    assert.ok(text.includes('href="/" class="brand-logo"'));
    assert.ok(text.includes('href="/" class="nav-item" id="navGenerateLink">Generate</a>'));
    assert.ok(text.includes('id="navTemplatesBtn">Templates</button>'));
    assert.ok(text.includes('href="/history.html" class="nav-item" aria-current="page" id="navHistoryLink">History</a>'));

    // Stage F: Mobile bottom bar on /history.html
    assert.ok(text.includes('id="mobileGenerateTab"'));
    assert.ok(text.includes('id="mobileTemplatesTab"'));
    assert.ok(text.includes('id="mobileHistoryTab" aria-current="page"'));

    // Stage F: Templates modal present on history.html
    assert.ok(text.includes('id="templatesModal"'));
  });

  test("GET /favicon.svg returns 200", async () => {
    const res = await fetch(`${baseUrl}/favicon.svg`);
    assert.equal(res.status, 200);
  });

  test("sets security headers on HTML and API responses", async () => {
    const res = await fetch(`${baseUrl}/`);
    const csp = res.headers.get("content-security-policy");

    assert.ok(csp, "expected a Content-Security-Policy header");
    assert.ok(csp.includes("default-src 'self'"));
    assert.ok(csp.includes("script-src 'self'"));
    assert.ok(csp.includes("object-src 'none'"));
    assert.ok(csp.includes("frame-ancestors 'none'"));
    assert.ok(csp.includes("base-uri 'self'"));
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(
      res.headers.get("referrer-policy"),
      "strict-origin-when-cross-origin"
    );
    assert.ok(res.headers.get("permissions-policy"));
    // HSTS must only be set on HTTPS responses, never on plain HTTP.
    assert.equal(res.headers.get("strict-transport-security"), null);

    const httpsRes = await fetch(`${baseUrl}/`, {
      headers: { "x-forwarded-proto": "https" },
    });
    assert.equal(
      httpsRes.headers.get("strict-transport-security"),
      "max-age=31536000; includeSubDomains"
    );

    const apiRes = await fetch(`${baseUrl}/api/templates`);
    assert.equal(apiRes.status, 200);
    assert.ok(apiRes.headers.get("content-security-policy"));
  });

  test("GET /nonexistent returns 404 with 404.html", async () => {
    const res = await fetch(`${baseUrl}/nonexistent`);
    assert.equal(res.status, 404);
    const text = await res.text();
    assert.ok(text.includes("404 ERROR") || text.includes("Page Not Found"));
    // The page must stay CSP-safe: external script only, no inline handlers.
    assert.ok(text.includes('src="/js/year.js"'));
    assert.ok(
      !/<script(?![^>]*\bsrc=)/i.test(text),
      "404.html must not contain inline script blocks"
    );
    assert.ok(
      !/\son[a-z]+\s*=/i.test(text),
      "404.html must not contain inline event handlers"
    );
  });
});
