import { z } from 'zod';
import { nonBlankString } from '../network/response-validation';
import type { AuthUser, LoginResult, SessionTokens } from '../network/types';

export const sessionTokensSchema = z.object({
  accessToken: nonBlankString,
  refreshToken: nonBlankString,
}) satisfies z.ZodType<SessionTokens>;

export const authUserSchema = z.object({
  id: nonBlankString,
  username: nonBlankString,
  displayName: z.string(),
}) satisfies z.ZodType<AuthUser>;

export const loginResultSchema = z.object({
  tokens: sessionTokensSchema,
  user: authUserSchema,
}) satisfies z.ZodType<LoginResult>;
