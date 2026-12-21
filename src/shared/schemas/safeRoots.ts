import { z } from 'zod'

export const safeRootsPathSchema = z
  .string()
  .trim()
  .min(1, 'Yol boş olamaz')
  .max(4096, 'Yol çok uzun')

export const safeRootsIdSchema = z.number().int().positive('Kimlik pozitif tam sayı olmalı')
