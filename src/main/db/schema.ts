import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull()
})

export const safeRoots = sqliteTable('safe_roots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  path: text('path').notNull().unique(),
  createdAt: integer('created_at').notNull()
})

export const automations = sqliteTable('automations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  definitionJson: text('definition_json').notNull(),
  isTemplate: integer('is_template').notNull().default(0),
  templateCategory: text('template_category'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull()
})

export const automationRuns = sqliteTable(
  'automation_runs',
  {
    id: text('id').primaryKey(),
    automationId: text('automation_id'),
    automationName: text('automation_name').notNull(),
    status: text('status').notNull(),
    variablesJson: text('variables_json'),
    startedAt: integer('started_at').notNull(),
    finishedAt: integer('finished_at'),
    error: text('error'),
    summaryJson: text('summary_json')
  },
  (table) => [index('idx_runs_started').on(sql`${table.startedAt} DESC`)]
)

export const automationRunSteps = sqliteTable(
  'automation_run_steps',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    runId: text('run_id')
      .notNull()
      .references(() => automationRuns.id, { onDelete: 'cascade' }),
    stepIndex: integer('step_index').notNull(),
    stepType: text('step_type').notNull(),
    status: text('status').notNull(),
    startedAt: integer('started_at'),
    finishedAt: integer('finished_at'),
    message: text('message'),
    detailsJson: text('details_json')
  },
  (table) => [index('idx_steps_run').on(table.runId)]
)

export const workProfiles = sqliteTable('work_profiles', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  definitionJson: text('definition_json').notNull(),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull()
})

export const profileLaunches = sqliteTable('profile_launches', {
  id: text('id').primaryKey(),
  profileId: text('profile_id'),
  profileName: text('profile_name').notNull(),
  launchedAt: integer('launched_at').notNull(),
  status: text('status').notNull(),
  missingAppsJson: text('missing_apps_json')
})

export const operations = sqliteTable(
  'operations',
  {
    id: text('id').primaryKey(),
    runId: text('run_id'),
    opType: text('op_type').notNull(),
    sourcePath: text('source_path'),
    targetPath: text('target_path'),
    status: text('status').notNull(),
    undoToken: text('undo_token'),
    undoPayloadJson: text('undo_payload_json'),
    undoStatus: text('undo_status'),
    undoneAt: integer('undone_at'),
    createdAt: integer('created_at').notNull(),
    message: text('message')
  },
  (table) => [index('idx_ops_run').on(table.runId)]
)
