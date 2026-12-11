// Genera docs/REQUIREMENTS_TRACEABILITY.md desde docs/requirements.json y falla si falta un ID de la especificación.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const spec = readFileSync('docs/SMART_FITNESS_V4_MASTER_PROMPT_COMPLETO.md', 'utf8')
const reqs = JSON.parse(readFileSync('docs/requirements.json', 'utf8'))
const ESTADOS = ['no iniciado', 'existente por verificar', 'en desarrollo', 'verificado local', 'verificado integrado', 'bloqueado', 'futuro nativo aprobado']
const errors = []

const ids = new Set(reqs.map((r) => r.id))
if (ids.size !== reqs.length) errors.push('hay IDs repetidos')
const inSpec = [
  ...[...spec.matchAll(/^\| ([NGA]-\d{2}) \|/gm)].map((m) => `V2-${m[1]}`),
  ...[...spec.matchAll(/^\| ([NGASPC]\d) \|/gm)].map((m) => `V2-${m[1]}`),
  ...[...spec.matchAll(/^([NGA]\d)\. /gm)].map((m) => `V3-${m[1]}`),
]
for (const id of inSpec) if (!ids.has(id)) errors.push(`falta ${id}`)
for (const r of reqs) {
  if (!ESTADOS.includes(r.estado)) errors.push(`${r.id}: estado «${r.estado}»`)
  if (r.estado === 'bloqueado' && !r.dependencia) errors.push(`${r.id}: bloqueado sin causa`)
  if (r.estado.startsWith('verificado') && !r.prueba) errors.push(`${r.id}: verificado sin prueba`)
  for (const f of r.codigo ? r.codigo.split(', ') : []) if (!existsSync(f)) errors.push(`${r.id}: no existe ${f}`)
}
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}

const count = (rs) => ESTADOS.map((e) => rs.filter((r) => r.estado === e).length)
const doms = [...new Set(reqs.map((r) => r.dominio))]
const cell = (s) => (s || '—').replaceAll('|', '\\|')
writeFileSync(
  'docs/REQUIREMENTS_TRACEABILITY.md',
  `# Matriz de requisitos

> Generado con \`node scripts/requirements.mjs\` desde \`docs/requirements.json\`. No editar a mano.

Los IDs llevan su versión porque se repiten: \`V2-N-01\` es el catálogo funcional, \`V2-N1\` un caso de prueba y \`V3-N1\` un bloque de V3. «En desarrollo» significa que una parte funciona; la columna «Falta» dice qué no.

| Área | ${ESTADOS.join(' | ')} | Total |
|---|${ESTADOS.map(() => '--:|').join('')}--:|
${doms.map((d) => { const rs = reqs.filter((r) => r.dominio === d); return `| ${d} | ${count(rs).join(' | ')} | ${rs.length} |` }).join('\n')}
| **Total** | ${count(reqs).join(' | ')} | ${reqs.length} |

${doms.map((d) => `## ${d}\n\n| ID | Requisito | Estado | Código | Prueba | Falta | Depende de | Relacionado |\n|---|---|---|---|---|---|---|---|\n${reqs.filter((r) => r.dominio === d).map((r) => `| ${r.id} | ${[r.texto, r.estado, r.codigo, r.prueba, r.falta, r.dependencia, r.relacionado].map(cell).join(' | ')} |`).join('\n')}`).join('\n\n')}
`,
)
console.log(`${reqs.length} requisitos, ${inSpec.length} IDs de la especificación cubiertos`)
