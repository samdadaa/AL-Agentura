import { NUMBERING_MODES, PRIORITIES, STATUSES, TICKET_SCHEMA_VERSION, TicketData } from './model';
import { L } from '../locale';

/** The subset of JSON Schema the ticket needs. The object below is the schema and drives the validation. */
export interface Schema {
  readonly type: 'object' | 'array' | 'string' | 'integer' | 'boolean' | readonly ('string' | 'null')[];
  readonly const?: number; readonly enum?: readonly string[]; readonly minLength?: number; readonly maxLength?: number; readonly pattern?: string;
  readonly minItems?: number; readonly maxItems?: number; readonly items?: Schema;
  readonly properties?: Readonly<Record<string, Schema>>; readonly required?: readonly string[]; readonly additionalProperties?: false;
}

const date: Schema = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };
const text: Schema = { type: 'string', maxLength: 60000 };
const checklist = (minItems = 0): Schema => ({ type: 'array', minItems, maxItems: 500, items: { type: 'object', additionalProperties: false,
  required: ['text', 'completed'], properties: { text: { type: 'string', minLength: 1, maxLength: 4000, pattern: '^[^\\r\\n]*$' }, completed: { type: 'boolean' } } } });

export const TICKET_ID_PATTERN = '^[A-Za-z][A-Za-z0-9]*-\\d{1,12}$';
export const TICKET_SCHEMA: Schema = {
  type: 'object', additionalProperties: false,
  required: ['schemaVersion', 'id', 'numberingMode', 'externalId', 'title', 'status', 'priority', 'createdAt', 'updatedAt', 'context', 'requirements',
    'acceptanceCriteria', 'dependencies', 'tests', 'approval'],
  properties: {
    schemaVersion: { type: 'integer', const: TICKET_SCHEMA_VERSION }, id: { type: 'string', pattern: TICKET_ID_PATTERN },
    numberingMode: { type: 'string', enum: NUMBERING_MODES }, externalId: { type: ['string', 'null'] },
    title: { type: 'string', minLength: 1, maxLength: 200, pattern: '^[^\\r\\n]*$' },
    status: { type: 'string', enum: STATUSES }, priority: { type: 'string', enum: PRIORITIES }, createdAt: date, updatedAt: date,
    context: text, requirements: checklist(1), acceptanceCriteria: checklist(), dependencies: text, tests: checklist(), approval: checklist()
  }
};

function check(value: unknown, schema: Schema, path: string, errors: string[]): void {
  const types = typeof schema.type === 'string' ? [schema.type] : schema.type;
  const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value;
  if (!(types as readonly string[]).includes(actual)) { errors.push(L(`${path}: Typ ${actual}`, `${path}: type ${actual}`)); return; }
  if (schema.const !== undefined && value !== schema.const) errors.push(L(`${path}: Wert`, `${path}: value`));
  if (typeof value === 'string') {
    if (schema.enum && !schema.enum.includes(value)) errors.push(L(`${path}: unzulässiger Wert`, `${path}: invalid value`));
    if (value.length < (schema.minLength ?? 0)) errors.push(L(`${path}: leer`, `${path}: empty`));
    if (value.length > (schema.maxLength ?? Infinity)) errors.push(L(`${path}: zu lang`, `${path}: too long`));
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: Format`);
  } else if (Array.isArray(value)) {
    if (value.length < (schema.minItems ?? 0)) errors.push(L(`${path}: leer`, `${path}: empty`));
    if (value.length > (schema.maxItems ?? Infinity)) errors.push(L(`${path}: zu viele Einträge`, `${path}: too many entries`));
    value.forEach((item, index) => check(item, schema.items!, `${path}[${index}]`, errors));
  } else if (actual === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of schema.required ?? []) if (!(key in record)) errors.push(L(`${path}.${key}: fehlt`, `${path}.${key}: missing`));
    for (const key of Object.keys(record)) {
      if (schema.properties?.[key]) check(record[key], schema.properties[key], `${path}.${key}`, errors);
      else if (schema.additionalProperties === false) errors.push(L(`${path}.${key}: unbekannt`, `${path}.${key}: unknown`));
    }
  }
}

export function validateTicket(value: unknown): readonly string[] {
  const errors: string[] = [];
  check(value, TICKET_SCHEMA, 'ticket', errors);
  return errors;
}
export function assertTicket(value: TicketData): TicketData {
  const errors = validateTicket(value);
  if (errors.length) throw new Error(L(`Ungültiges Ticket: ${errors.join(', ')}`, `Invalid ticket: ${errors.join(', ')}`));
  return value;
}
