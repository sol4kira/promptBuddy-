import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  getAllTemplates,
  getTemplateById,
} from "../src/services/templateService.js";

describe("Template service caching", () => {
  test("reads and parses templates once and serves frozen data", async () => {
    const first = await getAllTemplates();
    const second = await getAllTemplates();

    assert.equal(first, second, "expected the same cached array reference");
    assert.ok(first.length > 0, "expected at least one template");
    assert.ok(Object.isFrozen(first), "template list should be frozen");
    assert.ok(
      first.every((template) => Object.isFrozen(template)),
      "each template should be frozen"
    );
  });

  test("filters by category and finds by id", async () => {
    const coding = await getAllTemplates("coding");

    assert.ok(coding.length > 0);
    assert.ok(
      coding.every((template) => template.category.toLowerCase() === "coding")
    );
    assert.ok(
      Object.isFrozen(coding),
      "filtered results should be frozen before being handed out"
    );

    const template = await getTemplateById(coding[0].id);
    assert.equal(template.id, coding[0].id);
    assert.equal(await getTemplateById("does-not-exist"), null);
  });

  test("deep-freezes template data so cached objects cannot be mutated", async () => {
    const [template] = await getAllTemplates();

    assert.throws(() => {
      template.goal = "mutated";
    }, TypeError);
  });
});
