import { PrismaClient } from '@prisma/client'
import { Client as PgClient } from 'pg'

function urlComBypass(base: string): string {
  const [semQuery, query = ''] = base.split('?')
  const params = new URLSearchParams(query)
  params.delete('options')
  const partes = [...params].map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
  partes.push(`options=${encodeURIComponent('-c app.rls_bypass=on')}`)
  return `${semQuery}?${partes.join('&')}`
}

const OLD_DATABASE_URL = process.env.OLD_DATABASE_URL
const OLD_TENANT_ID = Number(process.env.OLD_TENANT_ID)
const NEW_TENANT_SLUG = process.env.SEED_TENANT_SLUG || 'pro4ce'

if (!OLD_DATABASE_URL) throw new Error('OLD_DATABASE_URL não definida')
if (!OLD_TENANT_ID) throw new Error('OLD_TENANT_ID não definida')
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL não definida')

const origem = new PgClient({ connectionString: urlComBypass(OLD_DATABASE_URL), ssl: true })
const destino = new PrismaClient({ datasources: { db: { url: urlComBypass(process.env.DATABASE_URL) } } })

async function main() {
  await origem.connect()

  const tenant = await destino.tenant.findUnique({ where: { slug: NEW_TENANT_SLUG } })
  if (!tenant) throw new Error(`Tenant de destino "${NEW_TENANT_SLUG}" não encontrado. Rode o seed primeiro.`)
  const novoTenantId = tenant.id

  const motoristas = await origem.query('SELECT id, nome FROM "Motorista" WHERE "tenantId" = $1', [OLD_TENANT_ID])
  const mapaMotoristas = new Map<number, number>()
  for (const m of motoristas.rows) {
    const criado = await destino.motorista.create({ data: { nome: m.nome, tenantId: novoTenantId } })
    mapaMotoristas.set(m.id, criado.id)
  }
  console.log(`Motoristas migrados: ${motoristas.rows.length}`)

  const veiculos = await origem.query('SELECT id, modelo, placa FROM "Veiculo" WHERE "tenantId" = $1', [OLD_TENANT_ID])
  const mapaVeiculos = new Map<number, number>()
  for (const v of veiculos.rows) {
    const criado = await destino.veiculo.upsert({
      where: { tenantId_placa: { tenantId: novoTenantId, placa: v.placa } },
      update: {},
      create: { modelo: v.modelo, placa: v.placa, tenantId: novoTenantId },
    })
    mapaVeiculos.set(v.id, criado.id)
  }
  console.log(`Veículos migrados: ${veiculos.rows.length}`)

  const mascaras = await origem.query('SELECT sku, mascara FROM "MascaraSku" WHERE "tenantId" = $1', [OLD_TENANT_ID])
  for (const m of mascaras.rows) {
    await destino.mascaraSku.upsert({
      where: { tenantId_sku: { tenantId: novoTenantId, sku: m.sku } },
      update: { mascara: m.mascara },
      create: { sku: m.sku, mascara: m.mascara, tenantId: novoTenantId },
    })
  }
  console.log(`Máscaras migradas: ${mascaras.rows.length}`)

  const inbounds = await origem.query(
    'SELECT id, "numeroFrete", "nomePallet", status, "motoristaId", "veiculoId", "createdAt", "updatedAt" FROM "InboundFull" WHERE "tenantId" = $1',
    [OLD_TENANT_ID]
  )
  let totalSkus = 0
  for (const inb of inbounds.rows) {
    const criado = await destino.inboundFull.create({
      data: {
        numeroFrete: inb.numeroFrete,
        nomePallet: inb.nomePallet,
        status: inb.status,
        motoristaId: inb.motoristaId ? mapaMotoristas.get(inb.motoristaId) ?? null : null,
        veiculoId: inb.veiculoId ? mapaVeiculos.get(inb.veiculoId) ?? null : null,
        createdAt: inb.createdAt,
        updatedAt: inb.updatedAt,
        tenantId: novoTenantId,
      },
    })

    const skus = await origem.query(
      'SELECT sku, descricao, "quantidadeTotal", "quantidadeBipada", status, variacoes, leituras, bloqueado, "createdAt", "updatedAt" FROM "InboundSku" WHERE "inboundId" = $1',
      [inb.id]
    )
    for (const s of skus.rows) {
      await destino.inboundSku.create({
        data: {
          inboundId: criado.id,
          sku: s.sku,
          descricao: s.descricao,
          quantidadeTotal: s.quantidadeTotal,
          quantidadeBipada: s.quantidadeBipada,
          status: s.status,
          variacoes: s.variacoes,
          leituras: s.leituras,
          bloqueado: s.bloqueado,
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
          tenantId: novoTenantId,
        },
      })
      totalSkus++
    }
  }
  console.log(`Envios migrados: ${inbounds.rows.length} (${totalSkus} SKUs)`)

  console.log('\nMigração concluída.')
}

main()
  .catch((e) => {
    console.error('Erro ao migrar os dados:', e)
    process.exit(1)
  })
  .finally(async () => {
    await origem.end()
    await destino.$disconnect()
  })
