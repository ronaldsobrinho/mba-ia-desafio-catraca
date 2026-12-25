// Executado dentro do container dos gates. Roda tudo em paralelo e mostra todas as falhas.
import { spawn } from 'node:child_process'

const CHECKS = [
  ['tipos', 'npm run --silent check:types'],
  ['lint', 'npm run --silent check:lint'],
  ['camadas', 'npm run --silent check:layers'],
  ['testes unitários', 'npm run --silent test:unit'],
  ['testes de integração', 'npx prisma migrate deploy && npm run --silent test:integration'],
]

function run([name, command]) {
  return new Promise((resolve) => {
    const start = Date.now()
    let output = ''
    const child = spawn('sh', ['-c', command])
    child.stdout.on('data', (chunk) => (output += chunk))
    child.stderr.on('data', (chunk) => (output += chunk))
    child.on('close', (code) => {
      const seconds = ((Date.now() - start) / 1000).toFixed(1)
      console.log(`\n[${code === 0 ? 'ok' : 'FALHOU'}] ${name} (${seconds}s)\n${output.trim()}`)
      resolve({ name, ok: code === 0 })
    })
  })
}

const failed = (await Promise.all(CHECKS.map(run))).filter((check) => !check.ok)
if (failed.length) {
  console.error(`\nGates falharam: ${failed.map((check) => check.name).join(', ')}.`)
  process.exit(1)
}
console.log('\nGates passaram.')
