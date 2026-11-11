import type {
	GenericAction,
	InferActionAdditionalContext,
	InferActionObject,
	InferActionRuleCtx,
	InferActionSubject,
	RuleCtx
} from "./Action.js";
import { Specitivity, type Policy, type Rule } from "./Policy.js";
import type { GenericResource, Resource } from "./Resource.js";
import type {
	EmptyObject,
	Expand,
	HasOnlyObject,
	IsOnlyEmptyObject,
	OptionalUndefinedFields
} from "./types/core.js";
import type { ActionFromPath } from "./types/paths.js";

type PermissionTestResult = {
	granted: boolean;
	specitivity: Specitivity;
	policy: Policy<any> | null;
	rule: Rule | null;
};

type Granted<
	T extends GenericAction,
	Context extends Omit<InferActionRuleCtx<T>, "subject"> = Omit<InferActionRuleCtx<T>, "subject">
> =
	IsOnlyEmptyObject<Context> extends true
		? {
				granted(): boolean;
				test(): PermissionTestResult;
			}
		: Context extends { object: infer TObject }
			? HasOnlyObject<Context> extends true
				? {
						granted(object: TObject): boolean;
						test(object: TObject): PermissionTestResult;
					}
				: {
						granted(
							object: TObject,
							additionalContext: OptionalUndefinedFields<Omit<Context, "object">>
						): boolean;
						test(
							object: TObject,
							additionalContext: OptionalUndefinedFields<Omit<Context, "object">>
						): PermissionTestResult;
					}
			: never;

type Filter<
	T extends GenericAction,
	Objects extends InferActionObject<T>[] = InferActionObject<T>[]
> =
	InferActionRuleCtx<T> extends EmptyObject
		? {}
		: InferActionAdditionalContext<T> extends {}
			? {
					filter(objects: Objects): Objects;
				}
			: {
					filter(
						objects: Objects,
						additionalContext: OptionalUndefinedFields<InferActionAdditionalContext<T>>
					): Objects;
				};

type ResolvedPermission<Path extends string, T extends GenericAction> = Granted<T> &
	Filter<T> &
	Omit<Permission<Path, T>, "granted" | "filter">;

export type PermissionCtx<
	T extends GenericAction,
	Context extends RuleCtx = InferActionRuleCtx<T>
> = Context extends EmptyObject ? Expand<Omit<Context, "object">> : Expand<Context>;

export type GrantedPermissionsResolver<Path extends string, T extends GenericAction> = (
	object: InferActionObject<T>,
	permission: ResolvedPermission<Path, T>
) => string[] | Set<string>;

export type PermissionOptions<Path extends string, T extends GenericAction> = {
	grantedPermissions?: "all" | string[] | Set<string> | GrantedPermissionsResolver<Path, T>;
	checkOwnership?: (ctx: InferActionRuleCtx<T>) => boolean;
};

const VoidObjectCacheKey = Symbol("void-object");

export class Permission<Path extends string, T extends GenericAction> {
	private _subject: InferActionSubject<T>;
	private _path: Path;
	private _resource: Resource<any, any>;
	private _action: T;
	private _policies: Policy<any>[];
	private _options: PermissionOptions<Path, T>;

	private _grantedPermissionsCache: Map<any, Set<string>> = new Map();

	constructor(
		subject: InferActionSubject<T>,
		path: Path,
		resource: Resource<any, any>,
		action: T,
		policies: Policy<any>[],
		options?: PermissionOptions<Path, T>
	) {
		this._subject = subject;
		this._path = path;
		this._resource = resource;
		this._action = action;
		this._policies = policies;

		this._options = options ?? {};
	}

	public get path() {
		return this._path;
	}

	public get resource() {
		return this._resource;
	}

	public get action() {
		return this._action;
	}

	public get policies() {
		return this._policies;
	}

	public test(
		object?: InferActionObject<T>,
		additionalContext?: OptionalUndefinedFields<InferActionAdditionalContext<T>>
	): PermissionTestResult {
		const ctx = {
			object,
			subject: this._subject,
			...additionalContext
		} as unknown as InferActionRuleCtx<T>;

		let granted = false;
		let specitivity = -1;
		let grantPolicy: Policy<any> | null = null;
		let grantRule: Rule | null = null;

		let isGranted = !this._action.tags.has("configurable");
		if (!this._path.endsWith(".own")) {
			isGranted ||= this.isGranted(this._path, ctx.object);
		}

		const ownsObject = this.checkOwnership(ctx);
		if (ownsObject) {
			isGranted ||= this.isGranted(
				this._path + (this._path.endsWith(".own") ? "" : ".own"),
				ctx.object
			);
		}

		for (const policy of this._policies) {
			for (const rule of policy.rules) {
				const match = Permission.matchPathPattern(this._path, rule.action);
				if (!match.matches || specitivity > match.specitivity) {
					continue;
				}

				const result = rule.predicate(ctx, this._action);
				granted = result === "ifgranted" ? isGranted : result;
				specitivity = rule.specitivity ?? match.specitivity;
				grantPolicy = policy;
				grantRule = rule;

				if (specitivity === Specitivity.Exact) {
					// This rule is an exact match, so we can stop and return early
					break;
				}
			}

			if (specitivity === Specitivity.Exact) break;
		}

		return {
			granted,
			specitivity,
			policy: grantPolicy,
			rule: grantRule
		};
	}

	public granted(
		object?: InferActionObject<T>,
		additionalContext?: OptionalUndefinedFields<InferActionAdditionalContext<T>>
	) {
		const { granted } = this.test(object, additionalContext);
		return granted;
	}

	public filter(
		objects: InferActionObject<T>[],
		additionalContext?: OptionalUndefinedFields<InferActionAdditionalContext<T>>
	) {
		return objects
			.map((object) => ({
				object,
				granted: this.granted(object, additionalContext)
			}))
			.filter(({ granted }) => granted)
			.map(({ object }) => object);
	}

	private isGranted(path: string, object: InferActionObject<T>) {
		if (this._options.grantedPermissions === "all") {
			return true;
		}

		const cacheKey: any = object ? object : VoidObjectCacheKey;
		let grantedPermissions: Set<string>;
		if (this._grantedPermissionsCache.has(cacheKey)) {
			grantedPermissions = this._grantedPermissionsCache.get(cacheKey)!;
		} else {
			if (typeof this._options.grantedPermissions === "function") {
				grantedPermissions = new Set(
					this._options.grantedPermissions(object, this as unknown as ResolvedPermission<Path, T>)
				);
			} else {
				grantedPermissions = new Set(this._options.grantedPermissions ?? []);
			}

			this._grantedPermissionsCache.set(cacheKey, grantedPermissions);
		}

		return grantedPermissions.has(path);
	}

	private checkOwnership(ctx: InferActionRuleCtx<T>) {
		if (!this._resource.ownable) {
			return false;
		}

		if (typeof this._options.checkOwnership === "function") {
			return this._options.checkOwnership(ctx);
		}

		return false;
	}

	private static matchPathPattern(path: string, pattern: string) {
		if (pattern === "*") {
			// Any action
			return {
				matches: true,
				specitivity: Specitivity.Any
			};
		}

		if (pattern.endsWith(".*")) {
			// Any action, sub-resource or action group on this resource
			return {
				matches: path.startsWith(pattern.slice(0, -2)),
				specitivity: Specitivity.ActionsAndNested
			};
		}

		if (pattern.endsWith(":*")) {
			// Any action on this resource (excluding action groups)
			return {
				matches: path.startsWith(pattern.slice(0, -1)),
				specitivity: Specitivity.ActionsOnly
			};
		}

		if (pattern.endsWith(":*.own")) {
			return {
				matches: path.startsWith(pattern.slice(0, -6)) && path.endsWith(".own"),
				specitivity: Specitivity.OwnedActionsOnly
			};
		}

		// Specific action
		return {
			matches: path === pattern,
			specitivity: Specitivity.Exact
		};
	}

	public static create<
		Resources extends [...GenericResource[]],
		Path extends string,
		T extends GenericAction = ActionFromPath<Resources, Path>
	>(
		subject: InferActionSubject<T>,
		path: Path,
		resource: Resource<any, any>,
		action: T,
		policies: Policy<Resources>[],
		options?: PermissionOptions<Path, T>
	) {
		return new Permission(
			subject,
			path,
			resource,
			action,
			policies,
			options
		) as unknown as ResolvedPermission<Path, T>;
	}
}
