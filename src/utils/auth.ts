/**
 * Lightweight local password hashing helper using SHA-256 (with synchronous deterministic fallback
 * for non-HTTPS LAN origins where crypto.subtle is unavailable).
 * Note: Once a backend (Spring Boot / Supabase) is connected, authentication MUST happen server-side
 * with bcrypt/Argon2.
 */
export function hashPasswordSync(password: string): string {
  const input = `ssm_v1:${password}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `lh_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  return hashPasswordSync(password) === storedHash;
}
