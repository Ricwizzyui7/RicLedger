import { computed, ref } from 'vue';

export class PrivacyInputError extends Error {}

const pinKey = 'ricledger.pin.v1';
const attemptsKey = 'ricledger.pin.attempts';
const hideKey = 'ricledger.hide-amounts';
const storedPin = ref(localStorage.getItem(pinKey));
let lockEpoch = 0;
export const hasPin = computed(() => storedPin.value !== null);
export const locked = ref(hasPin.value);
export const amountsHidden = ref(localStorage.getItem(hideKey) === 'true');

type PinVerifier = { salt: string; value: string };
type Attempts = { count: number; retryAt: number };

function parseAttempts(): Attempts {
  try {
    const record = JSON.parse(localStorage.getItem(attemptsKey) ?? 'null') as Partial<Attempts> | null;
    if (record && Number.isSafeInteger(record.count) && Number.isSafeInteger(record.retryAt)) {
      return { count: Number(record.count), retryAt: Number(record.retryAt) };
    }
  } catch {
    // Treat invalid attempt metadata as a fresh record.
  }
  return { count: 0, retryAt: 0 };
}

function encode(data: Uint8Array): string {
  return btoa(Array.from(data, (value) => String.fromCharCode(value)).join(''));
}

function decode(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' }, key, 256);
  return new Uint8Array(bits);
}

async function verifyPin(pin: string) {
  if (!storedPin.value) return;
  const attempts = parseAttempts();
  const seconds = Math.ceil((attempts.retryAt - Date.now()) / 1000);
  if (seconds > 0) throw new PrivacyInputError(`Try again in ${seconds} seconds.`);
  const verifier: PinVerifier = JSON.parse(storedPin.value);
  const expected = decode(verifier.value);
  const actual = await derive(pin, decode(verifier.salt));
  let difference = expected.length ^ actual.length;
  for (let index = 0; index < actual.length; index++) {
    difference |= actual[index] ^ (expected[index] ?? 0);
  }
  if (difference !== 0) {
    const count = Math.min(5, attempts.count + 1);
    localStorage.setItem(attemptsKey, JSON.stringify({ count, retryAt: Date.now() + 1000 * 2 ** count }));
    throw new PrivacyInputError('Incorrect PIN.');
  }
  localStorage.removeItem(attemptsKey);
}

export async function unlockApp(pin: string): Promise<void> {
  const epoch = lockEpoch;
  await verifyPin(pin);
  if (epoch === lockEpoch) locked.value = false;
}

export function lockApp(): void {
  if (hasPin.value) {
    lockEpoch++;
    locked.value = true;
  }
}

export async function updatePin(current: string, pin: string, confirmation: string): Promise<void> {
  if (!/^\d{6}$/.test(pin)) throw new PrivacyInputError('Choose a PIN with six digits.');
  if (pin !== confirmation) throw new PrivacyInputError('The PINs do not match.');
  await verifyPin(current);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const value = encode(await derive(pin, salt));
  const verifier: PinVerifier = { salt: encode(salt), value };
  const serialized = JSON.stringify(verifier);
  localStorage.setItem(pinKey, serialized);
  storedPin.value = serialized;
}

export async function removePin(pin: string): Promise<void> {
  await verifyPin(pin);
  localStorage.removeItem(pinKey);
  storedPin.value = null;
  locked.value = false;
}

export function setAmountsHidden(value: boolean): void {
  localStorage.setItem(hideKey, String(value));
  amountsHidden.value = value;
}
