/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'http-sem-banco',
      comment: 'src/http/ não importa o Prisma nem src/repositories/.',
      severity: 'error',
      from: { path: '^src/http/' },
      to: { path: ['^src/repositories/', '(^|/)node_modules/(@prisma/client|\\.prisma)(/|$)'] },
    },
    {
      name: 'services-sem-http',
      comment: 'src/services/ não importa o Express nem src/http/.',
      severity: 'error',
      from: { path: '^src/services/' },
      to: { path: ['^src/http/', '(^|/)node_modules/(@types/)?express(/|$)'] },
    },
    {
      name: 'domain-isolado',
      comment: 'src/domain/ não importa as outras camadas.',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { path: '^src/(config|http|jobs|repositories|services)/' },
    },
    {
      name: 'sem-ciclo',
      comment: 'Nenhum import circular.',
      severity: 'error',
      from: { path: '^src/' },
      to: { circular: true },
    },
  ],
  options: {
    // Enxerga também os imports só de tipo.
    tsPreCompilationDeps: true,
    doNotFollow: { path: '(^|/)node_modules/' },
    tsConfig: { fileName: 'tsconfig.json' },
  },
}
