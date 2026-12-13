import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  buildPromptText,
  STYLE_DIRECTIVES,
  AUDIENCE_DIRECTIVES,
  LENGTH_DIRECTIVES,
} from "../public/js/promptBuilder.js";
import { getAllTemplates } from "../src/services/templateService.js";

const FIXTURE_TEMPLATE = {
  role: "You are a senior reviewer.",
  format: "1) Findings\n2) Fixes",
  constraints: "Rank findings by severity.\n- Prefer small diffs.",
};

function sectionIndex(text, heading) {
  return text.indexOf(heading);
}

describe("buildPromptText: section order", () => {
  test("emits sections in a stable order", () => {
    const text = buildPromptText({
      goal: "Review the code below.",
      context: "Code under review:\nfunction add(a, b) { return a - b; }",
      style: "detail",
      audience: "advanced",
      length: "long",
      template: FIXTURE_TEMPLATE,
    });

    const headings = [
      "## Role",
      "## Task",
      "## Context",
      "## Output format",
      "## Requirements",
      "## If information is missing",
    ];

    let previous = -1;
    for (const heading of headings) {
      const index = sectionIndex(text, heading);
      assert.ok(index > -1, `expected section ${heading}`);
      assert.ok(index > previous, `section ${heading} is out of order`);
      previous = index;
    }
  });

  test("omits optional sections that have no content", () => {
    const text = buildPromptText({ goal: "Explain recursion" });

    assert.ok(text.startsWith("## Task"));
    assert.ok(!text.includes("## Role"));
    assert.ok(!text.includes("## Context"));
    assert.ok(!text.includes("## Output format"));
    assert.ok(!text.includes("## Example"));
  });

  test("renders the example section only when one is supplied", () => {
    const withExample = buildPromptText({
      goal: "Rewrite this",
      template: { example: "Before: a\nAfter: b" },
    });

    assert.ok(withExample.includes("## Example"));
    assert.ok(withExample.includes("Before: a"));
  });
});

describe("buildPromptText: directives", () => {
  test("turns each select value into an actionable instruction", () => {
    const text = buildPromptText({
      goal: "Anything",
      style: "academic",
      audience: "expert",
      length: "medium",
    });

    assert.ok(text.includes(STYLE_DIRECTIVES.academic));
    assert.ok(text.includes(AUDIENCE_DIRECTIVES.expert));
    assert.ok(text.includes(LENGTH_DIRECTIVES.medium));
  });

  test("falls back to the most conservative option for unknown values", () => {
    const text = buildPromptText({
      goal: "Anything",
      style: "nonsense",
      audience: "nonsense",
      length: "nonsense",
    });

    assert.ok(text.includes(STYLE_DIRECTIVES.concise));
    assert.ok(text.includes(AUDIENCE_DIRECTIVES.beginner));
    assert.ok(text.includes(LENGTH_DIRECTIVES.short));
  });

  test("uses a generic task when the goal is empty", () => {
    const text = buildPromptText({ goal: "   ", style: "concise" });

    assert.ok(text.includes("## Task\nProvide a helpful and comprehensive response."));
  });

  test("turns template constraints into a bullet list", () => {
    const text = buildPromptText({ goal: "Review", template: FIXTURE_TEMPLATE });

    assert.ok(text.includes("- Rank findings by severity."));
    // A constraint already written as a bullet must not gain a second dash.
    assert.ok(text.includes("- Prefer small diffs."));
    assert.ok(!text.includes("- - "));
  });
});

describe("buildPromptText: output hygiene", () => {
  test("contains no trailing whitespace, double blank lines, or stray spaces", () => {
    const text = buildPromptText({
      goal: "  Review this  ",
      context: "  some code  ",
      template: FIXTURE_TEMPLATE,
    });

    assert.equal(text, text.trim());
    assert.ok(!/[ \t]+\n/.test(text), "no trailing spaces on any line");
    assert.ok(!/\n{3,}/.test(text), "no runs of blank lines");
    assert.ok(!text.endsWith("\n"));
  });

  test("closes with the missing-information rule instead of a blanket question", () => {
    const text = buildPromptText({ goal: "Anything" });
    const lastSection = text.slice(text.lastIndexOf("## If information is missing"));

    assert.ok(lastSection.includes("state the assumption"));
    assert.ok(!/ask a (targeted )?clarifying question before answering/i.test(text));
  });
});

describe("shipped templates", () => {
  test("each template carries everything the prompt builder uses", async () => {
    const templates = await getAllTemplates();

    assert.ok(templates.length >= 8, "expected a broad template set");

    const ids = new Set();
    const requiredText = [
      "category",
      "title",
      "description",
      "role",
      "goal",
      "context",
      "format",
      "constraints",
    ];

    for (const template of templates) {
      assert.match(template.id, /^[a-z0-9-]+$/);
      assert.ok(!ids.has(template.id), `duplicate template id: ${template.id}`);
      ids.add(template.id);

      for (const field of requiredText) {
        assert.equal(typeof template[field], "string", `${template.id}.${field}`);
        assert.ok(template[field].trim(), `${template.id}.${field} is empty`);
      }

      assert.ok(
        Object.hasOwn(STYLE_DIRECTIVES, template.style),
        `${template.id} has an unknown style: ${template.style}`
      );
      assert.ok(
        Object.hasOwn(AUDIENCE_DIRECTIVES, template.audience),
        `${template.id} has an unknown audience: ${template.audience}`
      );
      assert.ok(
        Object.hasOwn(LENGTH_DIRECTIVES, template.length),
        `${template.id} has an unknown length: ${template.length}`
      );

      // Every template must give the user somewhere to put the thing being worked
      // on, otherwise it ships a prompt that says "review this" with no "this".
      assert.ok(
        template.context.includes(":"),
        `${template.id}.context needs a labelled slot for user material`
      );

      // Style and length must not pull in opposite directions: "show every step"
      // cannot fit in 150 words, and "no filler" cannot fill 600+.
      const incompatible =
        (template.style === "detail" && template.length === "short") ||
        (template.style === "concise" && template.length === "long");
      assert.ok(
        !incompatible,
        `${template.id} combines ${template.style} with ${template.length}`
      );
    }
  });

  test("every template assembles a complete prompt", async () => {
    const templates = await getAllTemplates();

    for (const template of templates) {
      const text = buildPromptText({
        goal: template.goal,
        context: template.context,
        style: template.style,
        audience: template.audience,
        length: template.length,
        template,
      });

      for (const heading of [
        "## Role",
        "## Task",
        "## Context",
        "## Output format",
        "## Requirements",
        "## If information is missing",
      ]) {
        assert.ok(text.includes(heading), `${template.id} is missing ${heading}`);
      }
      assert.ok(!/\n{3,}/.test(text), `${template.id} emits blank-line runs`);
    }
  });
});
