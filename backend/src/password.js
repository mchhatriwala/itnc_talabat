const ITERATIONS = 100_000
const DUMMY_HASH = `pbkdf2$${ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`

const toBase64 = bytes => btoa(String.fromCharCode(...bytes))
const fromBase64 = text => Uint8Array.from(atob(text), char => char.charCodeAt(0))

async function deriveKey(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return new Uint8Array(bits)
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `pbkdf2$${ITERATIONS}$${toBase64(salt)}$${toBase64(await deriveKey(password, salt, ITERATIONS))}`
}

export async function verifyPassword(password, passwordHash) {
  const [, iterations, salt, hash] = (passwordHash ?? DUMMY_HASH).split('$')
  const expected = fromBase64(hash)
  const actual = await deriveKey(password, fromBase64(salt), Number(iterations))
  const matches = expected.length === actual.length && actual.reduce((diff, byte, i) => diff | (byte ^ expected[i]), 0) === 0
  return Boolean(passwordHash) && matches
}
