import { randomUUID } from 'crypto'
import { and, asc, count, eq, notLike } from 'drizzle-orm'
import type { AutomationDefinition } from '../../shared/schemas/automation'
import type { AppDb } from '../db/client'
import { automations } from '../db/schema'

export interface AutomationRepo {
  list: () => AutomationDefinition[]
  get: (id: string) => AutomationDefinition | undefined
  create: (definition: AutomationDefinition) => AutomationDefinition
  update: (id: string, definition: AutomationDefinition) => AutomationDefinition | undefined
  delete: (id: string) => boolean
  seedTemplates: (
    templates: Array<{
      key: string
      name: string
      category: string
      description: string
      definition: AutomationDefinition
    }>
  ) => number
  /**
   * Kullanıcı otomasyonlarının sayısı: şablonlar (is_template = 1) ve
   * "template:" önekli kimlikler sayılmaz.
   */
  countUserAutomations: () => number
}

function parseDefinition(row: typeof automations.$inferSelect): AutomationDefinition {
  const parsed: unknown = JSON.parse(row.definitionJson)
  return {
    ...(parsed && typeof parsed === 'object' ? parsed : {}),
    id: row.id,
    name: row.name,
    ...(row.description === null ? {} : { description: row.description })
  } as AutomationDefinition
}

export function createAutomationRepo(db: AppDb, now: () => number = Date.now): AutomationRepo {
  function list(): AutomationDefinition[] {
    return db.select().from(automations).orderBy(asc(automations.name)).all().map(parseDefinition)
  }
  function get(id: string): AutomationDefinition | undefined {
    const row = db.select().from(automations).where(eq(automations.id, id)).get()
    return row ? parseDefinition(row) : undefined
  }
  function create(definition: AutomationDefinition): AutomationDefinition {
    const id = definition.id ?? randomUUID()
    const value = { ...definition, id }
    db.insert(automations)
      .values({
        id,
        name: definition.name,
        description: definition.description ?? null,
        definitionJson: JSON.stringify(value),
        isTemplate: 0,
        templateCategory: null,
        createdAt: now(),
        updatedAt: now()
      })
      .run()
    return value
  }
  function update(id: string, definition: AutomationDefinition): AutomationDefinition | undefined {
    const value = { ...definition, id }
    const result = db
      .update(automations)
      .set({
        name: definition.name,
        description: definition.description ?? null,
        definitionJson: JSON.stringify(value),
        updatedAt: now()
      })
      .where(eq(automations.id, id))
      .run()
    return result.changes ? value : undefined
  }
  function remove(id: string): boolean {
    return db.delete(automations).where(eq(automations.id, id)).run().changes > 0
  }
  function seedTemplates(
    templates: Array<{
      key: string
      name: string
      category: string
      description: string
      definition: AutomationDefinition
    }>
  ): number {
    let inserted = 0
    for (const template of templates) {
      const id = `template:${template.key}`
      const existing = db
        .select({ id: automations.id })
        .from(automations)
        .where(eq(automations.id, id))
        .get()
      if (existing) continue
      const value = { ...template.definition, id }
      db.insert(automations)
        .values({
          id,
          name: template.name,
          description: template.description,
          definitionJson: JSON.stringify(value),
          isTemplate: 1,
          templateCategory: template.category,
          createdAt: now(),
          updatedAt: now()
        })
        .run()
      inserted += 1
    }
    return inserted
  }
  function countUserAutomations(): number {
    return (
      db
        .select({ value: count() })
        .from(automations)
        .where(and(eq(automations.isTemplate, 0), notLike(automations.id, 'template:%')))
        .get()?.value ?? 0
    )
  }
  return { list, get, create, update, delete: remove, seedTemplates, countUserAutomations }
}
