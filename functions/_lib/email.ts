/** Deliberately supports ordinary mailbox addresses, without quoted local parts. */
export function validEmail(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 254 || value.length < 3) return false;
  const parts = value.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  return local.length <= 64 && /^[a-z0-9][a-z0-9.!#$%&'*+/=?^_`{|}~-]*$/i.test(local)
    && !local.endsWith('.') && !local.includes('..')
    && domain.includes('.') && domain.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}
