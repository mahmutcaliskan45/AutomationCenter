import { z } from 'zod'

const nonEmptyString = z.string().trim().min(1)

const httpUrlSchema = z
  .string()
  .trim()
  .url('Geçerli bir URL girin')
  .refine((value) => {
    try {
      const protocol = new URL(value).protocol
      return protocol === 'http:' || protocol === 'https:'
    } catch {
      return false
    }
  }, 'Yalnızca http:// ve https:// adresleri açılabilir')

export const profileActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('launchApp'),
    name: nonEmptyString,
    path: nonEmptyString.optional(),
    args: z.array(z.string()).optional()
  }),
  z.object({ type: z.literal('openFolder'), path: nonEmptyString }),
  z.object({ type: z.literal('openDocument'), path: nonEmptyString }),
  z.object({ type: z.literal('openUrl'), url: httpUrlSchema }),
  z.object({ type: z.literal('openTerminal'), cwd: nonEmptyString.optional() })
])

export const profileActionsSchema = z.array(profileActionSchema)

export const workProfileInputSchema = z.object({
  name: nonEmptyString,
  description: z.string().trim().optional(),
  actions: profileActionsSchema
})

export const workProfileSchema = workProfileInputSchema.extend({ id: nonEmptyString })

export const profileIdSchema = nonEmptyString

export const profileCheckInputSchema = z.object({
  id: nonEmptyString,
  name: nonEmptyString,
  description: z.string().optional(),
  actions: z.array(z.unknown())
})

export const profileUpdateRequestSchema = z.object({
  id: profileIdSchema,
  profile: workProfileInputSchema
})

export const profileRunOptionsSchema = z.object({ skipMissing: z.boolean().optional() }).optional()

export const profileCheckResultSchema = z.object({
  ok: z.boolean(),
  missingApps: z.array(z.object({ name: nonEmptyString, path: nonEmptyString.optional() })),
  invalidActions: z.array(z.string())
})

export const profileRunDetailSchema = z.object({
  index: z.number().int().nonnegative(),
  type: z.string(),
  status: z.enum(['started', 'failed', 'skipped']),
  message: z.string()
})

export const profileRunResultSchema = z.object({
  ok: z.boolean(),
  started: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  missingApps: profileCheckResultSchema.shape.missingApps,
  details: z.array(profileRunDetailSchema)
})

export type ProfileAction = z.infer<typeof profileActionSchema>
export type WorkProfileInput = z.infer<typeof workProfileInputSchema>
export type WorkProfile = z.infer<typeof workProfileSchema>
export type ProfileCheckResult = z.infer<typeof profileCheckResultSchema>
export type ProfileRunDetail = z.infer<typeof profileRunDetailSchema>
export type ProfileRunResult = z.infer<typeof profileRunResultSchema>
export type ProfileRunOptions = NonNullable<z.infer<typeof profileRunOptionsSchema>>
export type ProfileLaunchRecord = {
  id: string
  profileId: string | null
  profileName: string
  launchedAt: number
  status: string
  missingAppsJson: string | null
}
