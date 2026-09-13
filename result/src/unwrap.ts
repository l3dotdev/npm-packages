import type { Ok } from "./ok";
import type { ReturnResult, UnwrapResult } from "./result.types";

export function unwrap<TResult extends ReturnResult<any, any>>(
	result: TResult
): UnwrapResult<TResult> {
	if (result.ok && result.value && typeof result.value === "object" && "ok" in result.value) {
		return unwrap(result.value);
	}
	return result as UnwrapResult<TResult>;
}

export function unwrapOrDefault<
	TResult extends ReturnResult<any, any>,
	TValue = TResult extends Ok<infer TValue> ? TValue : never
>(result: TResult, defaultValue: NoInfer<TValue>): TValue {
	const unwrapped = unwrap(result);
	return unwrapped.ok ? unwrapped.value : defaultValue;
}
