import { asc, desc, eq } from 'drizzle-orm'
import type { WorkProfile, WorkProfileInput } from '../../shared/schemas/workProfiles'
import type { AppDb } from '../db/client'
import { profileLaunches, workProfiles } from '../db/schema'

export interface ProfileLaunchInput {
  id: string
  profileId: string | null
  profileName: string
  launchedAt: number
  status: string
  missingAppsJson: string | null
}

export interface WorkProfilesRepo {
  list: () => WorkProfile[]
  getById: (id: string) => WorkProfile | undefined
  create: (profile: WorkProfile) => void
  update: (id: string, profile: WorkProfileInput, updatedAt: number) => void
  delete: (id: string) => void
  recordLaunch: (launch: ProfileLaunchInput) => void
  listLaunches: (limit?: number) => ProfileLaunchInput[]
}

function parseProfile(
  id: string,
  name: string,
  description: string | null,
  definitionJson: string
): WorkProfile {
  const definition: unknown = JSON.parse(definitionJson)
  return {
    id,
    name,
    ...(description === null ? {} : { description }),
    actions: Array.isArray(definition) ? definition : []
  }
}

export function createWorkProfilesRepo(db: AppDb): WorkProfilesRepo {
  function list(): WorkProfile[] {
    return db
      .select()
      .from(workProfiles)
      .orderBy(asc(workProfiles.name))
      .all()
      .map((row) => parseProfile(row.id, row.name, row.description, row.definitionJson))
  }

  function getById(id: string): WorkProfile | undefined {
    const row = db.select().from(workProfiles).where(eq(workProfiles.id, id)).get()
    return row ? parseProfile(row.id, row.name, row.description, row.definitionJson) : undefined
  }

  function create(profile: WorkProfile): void {
    const definitionJson = JSON.stringify(profile.actions)
    if (definitionJson === undefined)
      throw new TypeError('Profil adımları JSON olarak serileştirilemedi')
    const now = Date.now()
    db.insert(workProfiles)
      .values({
        id: profile.id,
        name: profile.name,
        description: profile.description ?? null,
        definitionJson,
        createdAt: now,
        updatedAt: now
      })
      .run()
  }

  function update(id: string, profile: WorkProfileInput, updatedAt: number): void {
    const definitionJson = JSON.stringify(profile.actions)
    if (definitionJson === undefined)
      throw new TypeError('Profil adımları JSON olarak serileştirilemedi')
    db.update(workProfiles)
      .set({
        name: profile.name,
        description: profile.description ?? null,
        definitionJson,
        updatedAt
      })
      .where(eq(workProfiles.id, id))
      .run()
  }

  function remove(id: string): void {
    db.delete(workProfiles).where(eq(workProfiles.id, id)).run()
  }

  function recordLaunch(launch: ProfileLaunchInput): void {
    db.insert(profileLaunches).values(launch).run()
  }

  function listLaunches(limit = 50): ProfileLaunchInput[] {
    return db
      .select()
      .from(profileLaunches)
      .orderBy(desc(profileLaunches.launchedAt))
      .limit(Math.max(0, Math.min(500, Math.floor(limit))))
      .all()
  }

  return { list, getById, create, update, delete: remove, recordLaunch, listLaunches }
}
