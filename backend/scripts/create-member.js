import { createInterface } from 'node:readline/promises'
import { ROLES, isValidIts, isValidPassword } from '../src/auth.js'
import { connect } from '../src/db.js'
import { hashPassword } from '../src/password.js'

const [itsArg, role, ...nameParts] = process.argv.slice(2)
const its = Number(itsArg)
const name = nameParts.join(' ')
if (!isValidIts(its) || !ROLES.includes(role) || !name) {
  console.error(`Usage: npm run create-member -- <its> <${ROLES.join('|')}> "<name>"`)
  process.exit(1)
}

const prompt = createInterface({ input: process.stdin, output: process.stdout })
const password = await prompt.question('Password: ')
prompt.close()
if (!isValidPassword(password)) {
  console.error('Password must be 1-128 characters.')
  process.exit(1)
}

const db = await connect(process.env.DATABASE_URL)
try {
  await db.beginTransaction()
  await db.execute('INSERT INTO mumin (ITS, name_en) VALUES (?, ?) ON DUPLICATE KEY UPDATE ITS = ITS', [its, name])
  await db.execute('INSERT INTO member (ITS, role, is_active, password_hash) VALUES (?, ?, 1, ?)', [its, role, await hashPassword(password)])
  await db.commit()
  console.log(`Created ${role} ${its}.`)
} catch (error) {
  console.error(error.code === 'ER_DUP_ENTRY' ? `Member ${its} already exists.` : error.message)
  process.exitCode = 1
} finally {
  await db.end()
}
