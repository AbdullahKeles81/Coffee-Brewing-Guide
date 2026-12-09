export const VAULT_KEY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const VAULT_KEY_LENGTH = 25;
const VAULT_KEY_BODY_REGEX = new RegExp(`^[${VAULT_KEY_ALPHABET}]{${VAULT_KEY_LENGTH}}$`);
const VAULT_HASH_DOMAIN = 'drip-and-ratio:vault:v1:';

/**
 * Normalizes a user-provided Vault Key into canonical `DRIP-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX`
 * format, or returns `null` if it does not match the 125-bit Crockford Base32 format.
 */
export function normalizeVaultKey(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  if (cleaned.startsWith('DRIP')) {
    cleaned = cleaned.slice(4);
  }
  if (!VAULT_KEY_BODY_REGEX.test(cleaned)) {
    return null;
  }
  const groups: string[] = [];
  for (let i = 0; i < VAULT_KEY_LENGTH; i += 5) {
    groups.push(cleaned.slice(i, i + 5));
  }
  return `DRIP-${groups.join('-')}`;
}

/**
 * Computes a deterministic SHA-256 hex digest of a normalized Vault Key.
 * Plaintext keys are never stored in D1.
 */
export async function hashVaultKey(normalizedKey: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${VAULT_HASH_DOMAIN}${normalizedKey}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
