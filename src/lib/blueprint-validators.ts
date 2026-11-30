import blueprint from '../../firebase-blueprint.json';

type BlueprintProperties = Record<
  string,
  {
    type?: string;
    maxLength?: number;
    minLength?: number;
    pattern?: string;
    enum?: unknown[];
  }
>;

const entities = blueprint.entities as Record<
  string,
  { properties: BlueprintProperties; required?: string[] }
>;

export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'ahlakuliah@gmail.com',
  'faisolindra74@gmail.com',
] as const;

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return BOOTSTRAPPED_ADMIN_EMAILS.includes(email.trim().toLowerCase() as any);
}

export function getEntityMaxLength(
  entityName: keyof typeof blueprint.entities,
  field: string,
  fallback = 1000
): number {
  const prop = entities[entityName]?.properties?.[field];
  return typeof prop?.maxLength === 'number' ? prop.maxLength : fallback;
}

export function clampString(
  value: unknown,
  entityName: keyof typeof blueprint.entities,
  field: string,
  fallbackMax = 1000
): string {
  const maxLen = getEntityMaxLength(entityName, field, fallbackMax);
  const str = String(value ?? '').trim();
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

export function clampNonEmpty(
  value: unknown,
  defaultVal: string,
  entityName: keyof typeof blueprint.entities,
  field: string,
  fallbackMax = 1000
): string {
  const clamped = clampString(value, entityName, field, fallbackMax);
  return clamped.length > 0 ? clamped : defaultVal;
}

export function validateBlueprintPattern(
  value: string,
  entityName: keyof typeof blueprint.entities,
  field: string
): boolean {
  const patternStr = entities[entityName]?.properties?.[field]?.pattern;
  if (!patternStr) return true;
  return new RegExp(patternStr).test(value);
}

export function sanitizeHexColor(value: unknown, fallback = '#047857'): string {
  const raw = String(value ?? '').trim();
  return validateBlueprintPattern(raw, 'WebsiteSettings', 'primaryColor') ? raw : fallback;
}

export function isValidDocId(id: string): boolean {
  return validateBlueprintPattern(id, 'AdminRecord', 'uid') && id.length >= 1 && id.length <= 128;
}
