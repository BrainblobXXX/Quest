import Ajv2020 from 'ajv/dist/2020';
import type { ErrorObject, ValidateFunction } from 'ajv';
import gameSchema from '../../engine_docs/schemas/game.schema.json';
import storySchema from '../../engine_docs/schemas/story.schema.json';

type Schema = Record<string, unknown>;

export type SchemaIssue = { path: string; message: string };

const ajv = new Ajv2020({ allErrors: true, strictSchema: true, allowUnionTypes: true });
const cache = new Map<Schema, ValidateFunction>();

function compile(schema: Schema): ValidateFunction {
  let validate = cache.get(schema);
  if (!validate) {
    // ajv бросает при нерезолвимом `$ref` и неизвестном ключевом слове
    // (strictSchema), поэтому битые схемы не проходят «молча».
    validate = ajv.compile(schema);
    cache.set(schema, validate);
  }
  return validate;
}

function issueFromError(error: ErrorObject): SchemaIssue {
  let path = error.instancePath || '';
  let message = error.message ?? error.keyword;
  const params = error.params as { missingProperty?: string } | undefined;
  if (error.keyword === 'required' && params?.missingProperty) {
    path = `${path}/${params.missingProperty}`;
    message = 'is required';
  }
  return { path, message };
}

export function validateSchema(value: unknown, schema: Schema): SchemaIssue[] {
  const validate = compile(schema);
  if (validate(value)) return [];
  return (validate.errors ?? []).map(issueFromError);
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
