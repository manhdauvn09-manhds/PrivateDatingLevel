// Zod schemas + shared enums for the 3-step profile setup wizard.
// Backend canonical shapes live in `profile-svc/internal/model/profile.go`.
import { z } from "zod";

import { containsPii } from "./pii";

export const GENDER_OPTIONS = ["female", "male", "non_binary", "prefer_not_say"] as const;
export const AGE_BUCKETS = ["18-24", "25-30", "31-35", "36-40", "41-45", "46+"] as const;
export const GOALS = ["serious", "casual", "friendship", "exploring"] as const;
export const LOOKING_FOR_GENDERS = ["female", "male", "any"] as const;

const nicknameSchema = z
  .string()
  .min(3, "nickname.tooShort")
  .max(32, "nickname.tooLong")
  .regex(/^[\p{L}\p{N}_\-. ]+$/u, "nickname.invalidChars")
  .refine((v) => !containsPii(v), "nickname.containsPii");

export const step1Schema = z.object({
  nickname: nicknameSchema,
  genderIdentity: z.enum(GENDER_OPTIONS),
  ageBucket: z.enum(AGE_BUCKETS),
  goal: z.enum(GOALS),
  bio: z
    .string()
    .max(280, "bio.tooLong")
    .refine((v) => !containsPii(v), "bio.containsPii")
    .optional()
    .or(z.literal("")),
});
export type Step1Values = z.infer<typeof step1Schema>;

export const step2Schema = z.object({
  interestIds: z
    .array(z.number().int().positive())
    .min(3, "interests.minThree")
    .max(10, "interests.maxTen"),
});
export type Step2Values = z.infer<typeof step2Schema>;

export const step3Schema = z.object({
  lookingForGender: z.enum(LOOKING_FOR_GENDERS),
  lookingForAgeMin: z.enum(AGE_BUCKETS),
  lookingForAgeMax: z.enum(AGE_BUCKETS),
  values: z.array(z.string().max(40)).max(8),
  dealBreakers: z.array(z.string().max(40)).max(8),
});
export type Step3Values = z.infer<typeof step3Schema>;

export interface ProfileDraft {
  step1: Partial<Step1Values>;
  step2: Partial<Step2Values>;
  step3: Partial<Step3Values>;
}

export const EMPTY_DRAFT: ProfileDraft = { step1: {}, step2: {}, step3: {} };
