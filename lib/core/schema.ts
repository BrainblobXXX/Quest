import gameSchema from '../../engine_docs/schemas/game.schema.json';
import storySchema from '../../engine_docs/schemas/story.schema.json';

type Schema = Record<string, unknown>;

export type SchemaIssue = { path: string; message: string };

function join(path: string, key: string | number): string {
  return `${path}/${String(key)}`;
}

function typeOf(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function matchesType(value: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) return expected.some((type) => matchesType(value, type));
  switch (expected) {
    case 'object': return value !== null && typeof value === 'object' && !Array.isArray(value);
    case 'array': return Array.isArray(value);
    case 'string': return typeof value === 'string';
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'integer': return Number.isInteger(value);
    case 'boolean': return typeof value === 'boolean';
    case 'null': return value === null;
    default: return true;
  }
}

function resolveRef(root: Schema, ref: unknown): Schema | undefined {
  if (typeof ref !== 'string' || !ref.startsWith('#/')) return undefined;
  let node: unknown = root;
  for (const part of ref.slice(2).split('/')) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Schema)[part];
  }
  return node && typeof node === 'object' ? (node as Schema) : undefined;
}

function validate(value: unknown, schema: Schema, root: Schema, path: string, issues: SchemaIssue[]): void {
  if (schema.$ref) {
    const target = resolveRef(root, schema.$ref);
    if (target) validate(value, target, root, path, issues);
    return;
  }

  if (schema.type !== undefined && !matchesType(value, schema.type)) {
    issues.push({ path, message: `expected ${JSON.stringify(schema.type)}, got ${typeOf(value)}` });
    return;
  }
  if (schema.const !== undefined && value !== schema.const) {
    issues.push({ path, message: `must equal ${JSON.stringify(schema.const)}` });
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    issues.push({ path, message: `must be one of ${schema.enum.map(String).join(', ')}` });
  }

  if (typeof value === 'string') {
    if (typeof schema.minLength === 'number' && value.length < schema.minLength) {
      issues.push({ path, message: `must have at least ${schema.minLength} characters` });
    }
    if (typeof schema.pattern === 'string' && !new RegExp(schema.pattern).test(value)) {
      issues.push({ path, message: `does not match ${schema.pattern}` });
    }
  }

  if (typeof value === 'number') {
    if (typeof schema.minimum === 'number' && value < schema.minimum) {
      issues.push({ path, message: `must be >= ${schema.minimum}` });
    }
    if (typeof schema.maximum === 'number' && value > schema.maximum) {
      issues.push({ path, message: `must be <= ${schema.maximum}` });
    }
  }

  if (Array.isArray(value)) {
    if (Array.isArray(schema.items)) {
      schema.items.forEach((item, index) => validate(value[index], item as Schema, root, join(path, index), issues));
    } else if (schema.items && typeof schema.items === 'object') {
      value.forEach((item, index) => validate(item, schema.items as Schema, root, join(path, index), issues));
    }
    if (typeof schema.minItems === 'number' && value.length < schema.minItems) {
      issues.push({ path, message: `must have at least ${schema.minItems} items` });
    }
    return;
  }

  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    const properties = (schema.properties ?? {}) as Record<string, Schema>;
    const required = (schema.required ?? []) as string[];
    for (const key of required) {
      if (!(key in object)) issues.push({ path: join(path, key), message: 'is required' });
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(object)) {
        if (!(key in properties)) issues.push({ path: join(path, key), message: 'is not allowed' });
      }
    } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
      for (const key of Object.keys(object)) {
        if (!(key in properties)) {
          validate(object[key], schema.additionalProperties as Schema, root, join(path, key), issues);
        }
      }
    }
    for (const [key, child] of Object.entries(properties)) {
      if (key in object) validate(object[key], child, root, join(path, key), issues);
    }
    if (typeof schema.minProperties === 'number' && Object.keys(object).length < schema.minProperties) {
      issues.push({ path, message: `must have at least ${schema.minProperties} properties` });
    }
    return;
  }

  if (Array.isArray(schema.oneOf)) {
    const matches = schema.oneOf.filter((variant) => {
      const local: SchemaIssue[] = [];
      validate(value, variant as Schema, root, path, local);
      return local.length === 0;
    }).length;
    if (matches !== 1) issues.push({ path, message: `must match exactly one variant (matched ${matches})` });
  }
}

export function validateSchema(value: unknown, schema: Schema): SchemaIssue[] {
  const issues: SchemaIssue[] = [];
  validate(value, schema, schema, '', issues);
  return issues;
}

export function validateGameSchema(raw: unknown): SchemaIssue[] {
  return validateSchema(raw, gameSchema as Schema).map((issue) => ({ ...issue, path: `game.yaml${issue.path}` }));
}

export function validateStorySchema(raw: unknown): SchemaIssue[] {
  return validateSchema(raw, storySchema as Schema).map((issue) => ({ ...issue, path: `story.yaml${issue.path}` }));
}

export function validatePackageSchema(gameRaw: unknown, storyRaw: unknown): string[] {
  return [
    ...validateGameSchema(gameRaw).map((issue) => `${issue.path}: ${issue.message}`),
    ...validateStorySchema(storyRaw).map((issue) => `${issue.path}: ${issue.message}`),
  ];
}
