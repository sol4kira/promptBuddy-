import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataPath = path.resolve(__dirname, "../data/templates.json");

// Freeze nested values too, so an optional template field (such as a nested
// object or array) cannot be mutated by a caller that receives the cached data.
function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

// Templates are static seed data, so read and parse the file once per process.
// A rejected read is not cached, letting a later request retry.
let templatesPromise = null;

function readTemplatesData() {
  if (!templatesPromise) {
    templatesPromise = fs
      .readFile(dataPath, "utf-8")
      .then((content) => deepFreeze(JSON.parse(content)))
      .catch((err) => {
        templatesPromise = null;
        throw err;
      });
  }
  return templatesPromise;
}

export async function getAllTemplates(category) {
  const templates = await readTemplatesData();
  if (!category) {
    return templates;
  }
  const targetCategory = category.trim().toLowerCase();
  // The filter result is fresh on every call, so freeze it before handing it out.
  return Object.freeze(
    templates.filter(
      (t) => t.category && t.category.toLowerCase() === targetCategory
    )
  );
}

export async function getTemplateById(id) {
  const templates = await readTemplatesData();
  const template = templates.find((t) => t.id === id);
  return template || null;
}
