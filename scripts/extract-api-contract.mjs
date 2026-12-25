#!/usr/bin/env node
/**
 * Reads the DevFlow backend's Spring controllers and writes the REST contract the mobile app is
 * checked against (`contracts/backend-api.json`, used by `__tests__/api-contract.test.ts`).
 * The backend publishes no OpenAPI document, so its source is the contract.
 *
 * Usage:  node scripts/extract-api-contract.mjs --backend <DevFlow repo>/backend [--check]
 *   --check  fail instead of writing when the checked-in contract differs
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUTPUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'contracts', 'backend-api.json');
const METHODS = { Get: 'GET', Post: 'POST', Put: 'PUT', Patch: 'PATCH', Delete: 'DELETE' };
const SCALARS = new Set([
  'String', 'UUID', 'Integer', 'int', 'Long', 'long', 'Boolean', 'boolean', 'Double', 'double',
  'Instant', 'LocalDate', 'BigDecimal', 'JsonNode', 'Object',
]);
/** Types whose custom deserializer reads other names than the record declares. */
const WIRE_FIELDS = {
  TaskCustomFieldValueInput: [
    { name: 'fieldId', type: 'UUID', required: true },
    { name: 'value', type: 'Object', required: false },
  ],
};

function readArguments() {
  const args = process.argv.slice(2);
  const backend = args[args.indexOf('--backend') + 1];
  if (!args.includes('--backend') || !backend) {
    throw new Error('Missing --backend <path to the DevFlow backend folder>.');
  }
  return { backend, check: args.includes('--check') };
}

function listMainJavaFiles(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.java'))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => file.replaceAll('\\', '/').includes('/src/main/java/'))
    .sort();
}

/** Drops comments, text blocks and character literals; string literals stay (they hold the paths). */
function stripComments(source) {
  return source.replace(
    /"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    (match) => {
      if (match.startsWith('"""')) return '""';
      if (match.startsWith("'")) return '0';
      return match.startsWith('"') ? match : ' ';
    },
  );
}

/** Returns the text between the bracket at `open` and its match. */
function balanced(source, open) {
  const pairs = { '(': ')', '{': '}' };
  const close = pairs[source[open]];
  let depth = 0;
  let inString = false;
  for (let i = open; i < source.length; i += 1) {
    const char = source[i];
    if (inString) {
      if (char === '\\') i += 1;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === source[open]) depth += 1;
    else if (char === close) {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  throw new Error('Unbalanced brackets in backend source.');
}

function splitTopLevel(list) {
  const parts = [];
  let depth = 0;
  let current = '';
  let inString = false;
  for (const char of list) {
    if (char === '"') inString = !inString;
    if (!inString) {
      if ('(<{['.includes(char)) depth += 1;
      if (')>}]'.includes(char)) depth -= 1;
      if (char === ',' && depth === 0) {
        parts.push(current);
        current = '';
        continue;
      }
    }
    current += char;
  }
  return [...parts, current].map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** `@NotBlank @Size(max = 3) List<Foo> names` → annotations, type and name. */
function parseDeclaration(text) {
  let rest = text;
  const annotations = [];
  for (;;) {
    const match = /^@([\w.]+)\s*/.exec(rest);
    if (!match) break;
    rest = rest.slice(match[0].length);
    let value = '';
    if (rest.startsWith('(')) {
      value = balanced(rest, 0);
      rest = rest.slice(value.length + 2).trimStart();
    }
    annotations.push({ name: match[1], value });
  }
  const match = /^(?:final )?(.+) (\w+)$/.exec(rest.trim());
  return match && { annotations, type: match[1].trim(), name: match[2] };
}

/** Indexes records and hand-written PATCH classes by simple name (`Outer.Inner` also works). */
function indexTypes(sources) {
  const types = new Map();
  const add = (name, definition) => {
    // Modules mirror each other's enums. Two *different* types with one name cannot be told apart
    // by this parser, so those stay unresolved.
    const known = types.get(name);
    const same = !known || JSON.stringify(known) === JSON.stringify(definition);
    types.set(name, same ? definition : { ambiguous: true });
  };
  for (const source of sources) {
    for (const match of source.matchAll(/^([\w \t]*?)\b(record|class|enum)\s+(\w+)/gm)) {
      const [, modifiers, kind, name] = match;
      if (/\bprivate\b/.test(modifiers)) continue;
      const after = match.index + match[0].length;
      if (kind === 'record') {
        const open = source.indexOf('(', after);
        const fields = splitTopLevel(balanced(source, open)).map((component) => {
          const { annotations, type, name: field } = parseDeclaration(component);
          const required = annotations.some(({ name: a }) => /^Not(Null|Blank|Empty)$/.test(a));
          const alias = annotations.find(({ name: a }) => a === 'JsonProperty');
          return { name: alias ? stringValue(alias.value) : field, type, required };
        });
        add(name, { fields: WIRE_FIELDS[name] ?? fields });
      } else if (kind === 'enum') {
        const body = balanced(source, source.indexOf('{', after));
        const constants = splitTopLevel(body.split(';')[0])
          .map((item) => /^(?:@\w+(?:\([^)]*\))? )*(\w+)/.exec(item)?.[1])
          .filter(Boolean);
        add(name, { enum: constants });
      } else {
        const body = balanced(source, source.indexOf('{', after));
        const setters = [...body.matchAll(/public void set(\w+)\(([\w<>.]+) \w+\)/g)].map(
          ([, field, type]) => ({ name: field[0].toLowerCase() + field.slice(1), type }),
        );
        // Immutable PATCH classes expose a `name()` accessor next to each `hasName()`.
        const accessors = [...body.matchAll(/public ([\w<>.]+) (\w+)\(\)/g)]
          .map(([, type, field]) => ({ name: field, type }))
          .filter(({ name: field }) =>
            body.includes(`public boolean has${field[0].toUpperCase()}${field.slice(1)}()`),
          );
        const found = setters.length > 0 ? setters : accessors;
        if (found.length > 0) {
          add(name, { fields: found.map((field) => ({ ...field, required: false })) });
        }
      }
    }
  }
  return types;
}

function stringValue(annotationValue) {
  return /"([^"]*)"/.exec(annotationValue)?.[1] ?? '';
}

function describeType(declared, types, seen = []) {
  // `@Valid Foo` and `@NotNull(message = "…") UUID` appear as generic arguments.
  const type = parseDeclaration(`${declared} value`)?.type ?? declared;
  const list = /^(?:java\.util\.)?(?:List|Set|Collection)<(.+)>$/.exec(type);
  if (list) return { items: describeType(list[1], types, seen) };
  const name = type.split('.').at(-1);
  if (SCALARS.has(name) || type.startsWith('Map<')) return { type: name.replace(/<.*/, '') };
  const known = types.get(name);
  if (!known || known.ambiguous || seen.includes(name)) return { type: name, unresolved: true };
  if (known.enum) return { type: name, enum: known.enum };
  return {
    type: name,
    fields: Object.fromEntries(
      known.fields.map((field) => [
        field.name,
        {
          ...(field.required ? { required: true } : {}),
          ...describeType(field.type, types, [...seen, name]),
        },
      ]),
    ),
  };
}

function readController(source, types) {
  const classIndex = source.search(/\bclass \w+/);
  const base = stringValue(
    /@RequestMapping\(([^)]*)\)/.exec(source.slice(0, classIndex))?.[1] ?? '',
  );
  const endpoints = [];
  for (const match of source.matchAll(/@(Get|Post|Put|Patch|Delete)Mapping\b/g)) {
    let cursor = match.index + match[0].length;
    let paths = [''];
    if (source[cursor] === '(') {
      const value = balanced(source, cursor);
      cursor += value.length + 2;
      const mapping = splitTopLevel(value).find((part) => !/^(?:produces|consumes)\b/.test(part));
      paths = [...(mapping ?? '').matchAll(/"([^"]*)"/g)].map(([, path]) => path);
      if (paths.length === 0) paths = [''];
    }
    // Skip the other annotations, then the return type and name, to reach the parameters.
    const signature = /^(?:\s|@\w+(?:\((?:[^()"]|"[^"]*")*\))?)*(?:public )?[\w<>?,.\s[\]]+?\w+\(/.exec(
      source.slice(cursor),
    );
    if (!signature) throw new Error(`Cannot read the handler of ${match[0]} ${base}${paths[0]}`);
    const parameters = splitTopLevel(balanced(source, cursor + signature[0].length - 1))
      .map(parseDeclaration)
      .filter(Boolean);

    const query = {};
    const headers = {};
    let body;
    for (const { annotations, type, name } of parameters) {
      for (const annotation of annotations) {
        const optional = /required\s*=\s*false|defaultValue/.test(annotation.value);
        const label = /(?:name|value)\s*=\s*"([^"]+)"|^"([^"]+)"/.exec(annotation.value);
        if (annotation.name === 'RequestParam') {
          query[label?.[1] ?? label?.[2] ?? name] = { required: !optional };
        }
        if (annotation.name === 'RequestHeader' && label) {
          headers[label[1] ?? label[2]] = { required: !optional };
        }
        if (annotation.name === 'RequestBody') {
          body = { required: !optional, ...describeType(type, types) };
          // A raw JSON body is checked by the controller against its own list of field names.
          const allowed = /ALLOWED_PATCH_FIELDS = Set\.of\(([^)]*)\)/.exec(source);
          if (type === 'String' && allowed) {
            const names = [...allowed[1].matchAll(/"([^"]+)"/g)].map(([, field]) => field);
            body.fields = Object.fromEntries(names.map((field) => [field, { type: 'Object' }]));
          }
        }
      }
    }
    for (const path of paths) {
      endpoints.push({
        method: METHODS[match[1]],
        path: `${base}${path}`,
        ...(Object.keys(query).length > 0 ? { query } : {}),
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
        ...(body ? { body } : {}),
      });
    }
  }
  return endpoints;
}

function main() {
  const { backend, check } = readArguments();
  const files = listMainJavaFiles(backend).map((file) => ({
    file,
    source: stripComments(readFileSync(file, 'utf8')),
  }));
  const types = indexTypes(files.map(({ source }) => source));
  const endpoints = files
    .filter(({ source }) => /@RestController\b/.test(source))
    .flatMap(({ source }) => readController(source, types))
    .filter(({ path }) => path.startsWith('/api/v1'))
    .sort((a, b) => `${a.path} ${a.method}`.localeCompare(`${b.path} ${b.method}`, 'en'));
  const text = `${JSON.stringify({ endpoints }, null, 2)}\n`;

  if (check) {
    const current = readFileSync(OUTPUT, 'utf8').replaceAll('\r\n', '\n');
    if (current !== text) {
      throw new Error('contracts/backend-api.json is out of date; run this script without --check.');
    }
    process.stdout.write(`Contract matches the backend (${endpoints.length} endpoints).\n`);
    return;
  }
  writeFileSync(OUTPUT, text);
  process.stdout.write(`Wrote ${endpoints.length} endpoints to contracts/backend-api.json\n`);
}

main();
