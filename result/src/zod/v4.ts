import * as z from "zod";

import type { Err } from "../err.js";
import type { Ok } from "../ok.js";

export const OkSchema = z.object({
	ok: z.literal(true),
	value: z.unknown()
} satisfies Record<keyof Ok<any>, z.ZodType>);

export const ErrSchema = z.object({
	ok: z.literal(false),
	type: z.unknown(),
	context: z.unknown()
} satisfies Record<keyof Err<any, any>, z.ZodType>);

export const ReturnResultSchema = z.union([OkSchema, ErrSchema]);
