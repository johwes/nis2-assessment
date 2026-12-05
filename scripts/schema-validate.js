#!/usr/bin/env node
// Dependency-free JSON Schema validator (NIS-003).
// Supports the subset of draft 2020-12 used by schemas/*.schema.json:
//   type (incl. ["integer","null"] unions), const, enum, required,
//   properties, patternProperties, additionalProperties,
//   items, prefixItems, min/maxItems, uniqueItems,
//   min/maxLength, pattern, format (date-time, uri),
//   minimum/maximum, exclusiveMinimum/exclusiveMaximum,
//   min/maxProperties, allOf, anyOf, oneOf, not, if/then/else,
//   $ref (local "#/..." pointers), $defs.
// Node only, zero dependencies. Used by tests/schemas.test.js and (from
// NIS-004) by CI to validate data/*.json.

"use strict";

const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.resolve(__dirname, "..");

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function deepEqual(a, b) {
  if (a === b) {
    return true;
  }
  // NaN !== NaN; JSON data has no NaN, but be safe.
  if (typeof a === "number" && typeof b === "number" && Number.isNaN(a) && Number.isNaN(b)) {
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return false;
    }
    return a.every((item, i) => deepEqual(item, b[i]));
  }
  if (isObject(a) && isObject(b)) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) {
      return false;
    }
    return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
  }
  return false;
}

function typeMatches(value, t) {
  switch (t) {
    case "object":
      return isObject(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    default:
      return false;
  }
}

function resolveRef(root, ref) {
  if (ref === "#" || ref === "#/") {
    return root;
  }
  if (!ref.startsWith("#/")) {
    throw new Error(`schema-validate: only local "#/..." refs are supported, got: ${ref}`);
  }
  const parts = ref.slice(2).split("/");
  let current = root;
  for (const raw of parts) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if ((isObject(current) || Array.isArray(current)) && Object.prototype.hasOwnProperty.call(current, key)) {
      current = current[key];
    } else {
      throw new Error(`schema-validate: unresolvable $ref: ${ref}`);
    }
  }
  return current;
}

function isValidDateTime(value) {
  // RFC 3339 date-time shape plus a real calendar date.
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/.exec(value);
  if (!m) {
    return false;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms);
}

function isValidUri(value) {
  try {
    const u = new URL(value);
    return Boolean(u.protocol && u.host !== undefined);
  } catch {
    return false;
  }
}

function checkFormat(value, format) {
  switch (format) {
    case "date-time":
      return isValidDateTime(value);
    case "uri":
    case "url":
      return isValidUri(value);
    default:
      return true; // Unknown formats are ignored (annotation only).
  }
}

function validateAt(value, schema, root, instancePath, errors) {
  if (typeof schema === "boolean") {
    if (!schema) {
      errors.push({ path: instancePath, message: "boolean schema false forbids this value" });
    }
    return;
  }
  if (!isObject(schema)) {
    throw new Error(`schema-validate: invalid schema at ${instancePath || "$"}`);
  }

  // $ref: validate against the target, then apply sibling keywords.
  let rest = schema;
  if (typeof schema.$ref === "string") {
    const target = resolveRef(root, schema.$ref);
    validateAt(value, target, root, instancePath, errors);
    rest = Object.assign({}, schema);
    delete rest.$ref;
    if (Object.keys(rest).length === 0) {
      return;
    }
  }

  if (rest.type !== undefined) {
    const types = Array.isArray(rest.type) ? rest.type : [rest.type];
    if (!types.some((t) => typeMatches(value, t))) {
      errors.push({ path: instancePath, message: `expected type ${types.join("|")}` });
      return; // Avoid cascading errors on the wrong type.
    }
  }

  if (rest.const !== undefined && !deepEqual(value, rest.const)) {
    errors.push({ path: instancePath, message: "value does not equal const" });
  }

  if (rest.enum !== undefined) {
    if (!rest.enum.some((option) => deepEqual(value, option))) {
      errors.push({ path: instancePath, message: "value is not one of the allowed enum values" });
    }
  }

  if (typeof value === "string") {
    const length = Array.from(value).length;
    if (rest.minLength !== undefined && length < rest.minLength) {
      errors.push({ path: instancePath, message: `string shorter than minLength ${rest.minLength}` });
    }
    if (rest.maxLength !== undefined && length > rest.maxLength) {
      errors.push({ path: instancePath, message: `string longer than maxLength ${rest.maxLength}` });
    }
    if (rest.pattern !== undefined) {
      let re;
      try {
        re = new RegExp(rest.pattern);
      } catch {
        throw new Error(`schema-validate: invalid pattern: ${rest.pattern}`);
      }
      if (!re.test(value)) {
        errors.push({ path: instancePath, message: `string does not match pattern ${rest.pattern}` });
      }
    }
    if (rest.format !== undefined && !checkFormat(value, rest.format)) {
      errors.push({ path: instancePath, message: `string is not a valid ${rest.format}` });
    }
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    if (rest.minimum !== undefined && value < rest.minimum) {
      errors.push({ path: instancePath, message: `number ${value} is less than minimum ${rest.minimum}` });
    }
    if (rest.maximum !== undefined && value > rest.maximum) {
      errors.push({ path: instancePath, message: `number ${value} is greater than maximum ${rest.maximum}` });
    }
    if (typeof rest.exclusiveMinimum === "number" && value <= rest.exclusiveMinimum) {
      errors.push({ path: instancePath, message: `number ${value} is not greater than exclusiveMinimum ${rest.exclusiveMinimum}` });
    }
    if (rest.exclusiveMinimum === true && rest.minimum !== undefined && value <= rest.minimum) {
      errors.push({ path: instancePath, message: `number ${value} is not greater than exclusiveMinimum ${rest.minimum}` });
    }
    if (typeof rest.exclusiveMaximum === "number" && value >= rest.exclusiveMaximum) {
      errors.push({ path: instancePath, message: `number ${value} is not less than exclusiveMaximum ${rest.exclusiveMaximum}` });
    }
    if (rest.exclusiveMaximum === true && rest.maximum !== undefined && value >= rest.maximum) {
      errors.push({ path: instancePath, message: `number ${value} is not less than exclusiveMaximum ${rest.maximum}` });
    }
  }

  if (Array.isArray(value)) {
    if (rest.minItems !== undefined && value.length < rest.minItems) {
      errors.push({ path: instancePath, message: `array has fewer than minItems ${rest.minItems} items` });
    }
    if (rest.maxItems !== undefined && value.length > rest.maxItems) {
      errors.push({ path: instancePath, message: `array has more than maxItems ${rest.maxItems} items` });
    }
    if (rest.uniqueItems === true) {
      for (let i = 0; i < value.length; i++) {
        for (let j = i + 1; j < value.length; j++) {
          if (deepEqual(value[i], value[j])) {
            errors.push({ path: instancePath, message: "array items are not unique" });
            i = value.length;
            break;
          }
        }
      }
    }
    if (Array.isArray(rest.prefixItems)) {
      rest.prefixItems.forEach((sub, i) => {
        if (i < value.length) {
          validateAt(value[i], sub, root, `${instancePath}[${i}]`, errors);
        }
      });
      if (rest.items !== undefined && value.length > rest.prefixItems.length) {
        for (let i = rest.prefixItems.length; i < value.length; i++) {
          validateAt(value[i], rest.items, root, `${instancePath}[${i}]`, errors);
        }
      }
    } else if (rest.items !== undefined) {
      if (Array.isArray(rest.items)) {
        // Draft-07 tuple form: validate positionally.
        rest.items.forEach((sub, i) => {
          if (i < value.length) {
            validateAt(value[i], sub, root, `${instancePath}[${i}]`, errors);
          }
        });
      } else {
        for (let i = 0; i < value.length; i++) {
          validateAt(value[i], rest.items, root, `${instancePath}[${i}]`, errors);
        }
      }
    }
  }

  if (isObject(value)) {
    const keys = Object.keys(value);
    if (rest.minProperties !== undefined && keys.length < rest.minProperties) {
      errors.push({ path: instancePath, message: `object has fewer than minProperties ${rest.minProperties}` });
    }
    if (rest.maxProperties !== undefined && keys.length > rest.maxProperties) {
      errors.push({ path: instancePath, message: `object has more than maxProperties ${rest.maxProperties}` });
    }
    if (Array.isArray(rest.required)) {
      for (const name of rest.required) {
        if (!Object.prototype.hasOwnProperty.call(value, name)) {
          errors.push({ path: instancePath, message: `missing required property "${name}"` });
        }
      }
    }
    const props = isObject(rest.properties) ? rest.properties : {};
    const patternProps = isObject(rest.patternProperties) ? rest.patternProperties : {};
    const patterns = Object.keys(patternProps);
    for (const key of keys) {
      const childPath = instancePath ? `${instancePath}.${key}` : `$.${key}`;
      let covered = false;
      if (Object.prototype.hasOwnProperty.call(props, key)) {
        validateAt(value[key], props[key], root, childPath, errors);
        covered = true;
      }
      let matched = false;
      for (const pattern of patterns) {
        let re;
        try {
          re = new RegExp(pattern);
        } catch {
          throw new Error(`schema-validate: invalid patternProperties pattern: ${pattern}`);
        }
        if (re.test(key)) {
          validateAt(value[key], patternProps[pattern], root, childPath, errors);
          matched = true;
        }
      }
      if (!covered && !matched && rest.additionalProperties !== undefined) {
        if (rest.additionalProperties === false) {
          errors.push({ path: childPath, message: `additional property "${key}" is not allowed` });
        } else if (isObject(rest.additionalProperties) || typeof rest.additionalProperties === "boolean") {
          validateAt(value[key], rest.additionalProperties, root, childPath, errors);
        }
      }
    }
  }

  if (Array.isArray(rest.allOf)) {
    for (const sub of rest.allOf) {
      validateAt(value, sub, root, instancePath, errors);
    }
  }

  if (Array.isArray(rest.anyOf)) {
    const ok = rest.anyOf.some((sub) => {
      const probe = [];
      validateAt(value, sub, root, instancePath, probe);
      return probe.length === 0;
    });
    if (!ok) {
      errors.push({ path: instancePath, message: "value does not match anyOf" });
    }
  }

  if (Array.isArray(rest.oneOf)) {
    const matches = rest.oneOf.filter((sub) => {
      const probe = [];
      validateAt(value, sub, root, instancePath, probe);
      return probe.length === 0;
    }).length;
    if (matches !== 1) {
      errors.push({ path: instancePath, message: `value matches ${matches} of oneOf (expected exactly 1)` });
    }
  }

  if (isObject(rest.not) || typeof rest.not === "boolean") {
    const probe = [];
    validateAt(value, rest.not, root, instancePath, probe);
    if (probe.length === 0) {
      errors.push({ path: instancePath, message: "value matches disallowed not schema" });
    }
  }

  if (isObject(rest.if) || typeof rest.if === "boolean") {
    const probe = [];
    validateAt(value, rest.if, root, instancePath, probe);
    const passed = probe.length === 0;
    if (passed && rest.then !== undefined) {
      validateAt(value, rest.then, root, instancePath, errors);
    }
    if (!passed && rest.else !== undefined) {
      validateAt(value, rest.else, root, instancePath, errors);
    }
  }
}

// Validate a document against a schema object.
// Returns an array of {path, message}; empty means valid.
function validate(document, schema) {
  const errors = [];
  validateAt(document, schema, schema, "$", errors);
  return errors;
}

function loadJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function main(argv) {
  const pairs = argv.length > 0 ? argv : [
    path.join("schemas", "assessment.schema.json"),
    path.join("data", "nis2-assessment.json"),
    path.join("schemas", "export.schema.json"),
    path.join("data", "samples", "sample-assessment.json"),
    path.join("schemas", "solutions.schema.json"),
    path.join("data", "redhat-solutions.json"),
    path.join("schemas", "claims.schema.json"),
    path.join("data", "redhat-claims.json"),
  ];
  if (pairs.length % 2 !== 0) {
    console.error("usage: node scripts/schema-validate.js [<schema> <document> ...]");
    process.exit(2);
  }
  let failed = false;
  for (let i = 0; i < pairs.length; i += 2) {
    const schemaFile = path.resolve(REPO_ROOT, pairs[i]);
    const docFile = path.resolve(REPO_ROOT, pairs[i + 1]);
    if (pairs[i + 1].includes("samples") && !fs.existsSync(docFile)) {
      console.log(`schema-validate: skip ${pairs[i + 1]} (not present yet)`);
      continue;
    }
    let schema;
    let document;
    try {
      schema = loadJson(schemaFile);
    } catch (err) {
      console.error(`schema-validate: cannot read schema ${pairs[i]}: ${err.message}`);
      failed = true;
      continue;
    }
    try {
      document = loadJson(docFile);
    } catch (err) {
      console.error(`schema-validate: cannot read document ${pairs[i + 1]}: ${err.message}`);
      failed = true;
      continue;
    }
    const errors = validate(document, schema);
    if (errors.length === 0) {
      console.log(`schema-validate: ok ${pairs[i + 1]}`);
    } else {
      failed = true;
      console.error(`schema-validate: FAIL ${pairs[i + 1]} against ${pairs[i]}`);
      for (const err of errors.slice(0, 20)) {
        console.error(`  ${err.path}: ${err.message}`);
      }
      if (errors.length > 20) {
        console.error(`  ... and ${errors.length - 20} more`);
      }
    }
  }
  if (failed) {
    process.exit(1);
  }
}

if (require.main === module) {
  main(process.argv.slice(2));
}

module.exports = { validate, loadJson, resolveRef };
