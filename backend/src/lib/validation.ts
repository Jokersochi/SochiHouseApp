import { z } from 'zod'

export const registerSchema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().optional(),
})

export const loginSchema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string(),
})

export const projectSchema = z.object({
  name: z.string().optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
})

export const imageGenerationSchema = z.object({
  prompt: z.string().trim().min(20, 'Prompt is too short').max(1500, 'Prompt is too long'),
  params: z.record(z.string(), z.unknown()).optional(),
  project: z.record(z.string(), z.unknown()).optional(),
})

export const shareCommentSchema = z.object({
  authorName: z.string().trim().max(80, 'Name is too long').optional(),
  body: z.string().trim().min(2, 'Comment is too short').max(1000, 'Comment is too long'),
  privacyAccepted: z.literal(true),
  revisionId: z.string().trim().min(1).max(100, 'Revision id is too long').optional(),
  planPoint: z.object({
    x: z.number().min(0, 'Plan point X must be at least 0').max(100, 'Plan point X must be at most 100'),
    y: z.number().min(0, 'Plan point Y must be at least 0').max(100, 'Plan point Y must be at most 100'),
  }).strict().optional(),
})

export const shareDecisionSchema = z.object({
  decision: z.enum(['approved', 'needs_revision']),
  authorName: z.string().trim().max(80, 'Name is too long').optional(),
  note: z.string().trim().max(1000, 'Decision note is too long').optional(),
  privacyAccepted: z.literal(true),
  revisionId: z.string().trim().min(1).max(100, 'Revision id is too long').optional(),
})
