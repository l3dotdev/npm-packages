import type { Action, ActionMap, GenericAction, RuleCtx } from "../Action.js";
import type { GenericResource, Resource } from "../Resource.js";
import type { EmptyObject, Expand, MakeOptional, OptionalMarker, UnsetMarker } from "./core.js";

type ActionNames<Actions extends ActionMap, ExcludeEmptyObjects extends boolean = false> = {
	[actionName in keyof Actions]: Actions[actionName] extends Action<
		infer ActionName,
		any,
		infer Context
	>
		? Context extends EmptyObject
			? ExcludeEmptyObjects extends true
				? never
				: `:${ActionName}`
			: `:${ActionName}`
		: never;
}[keyof Actions];

export type OwnableActionPaths<Resources extends readonly [...GenericResource[]]> = {
	[i in keyof Resources]: Resources[i] extends Resource<
		infer Name,
		any,
		infer Actions extends ActionMap,
		infer _ extends true
	>
		? `${Name}${ActionNames<Actions, true>}.own`
		: never;
}[keyof Resources];

export type ActionPaths<Resources extends readonly [...GenericResource[]]> = {
	[i in keyof Resources]: Resources[i] extends Resource<
		infer Name,
		any,
		infer Actions extends ActionMap,
		infer Ownable
	>
		? | `${Name}${ActionNames<Actions>}`
			| (Ownable extends true ? `${Name}${ActionNames<Actions, true>}.own` : never)
		: never;
}[keyof Resources];

export type WildcardActionPaths<Resources extends readonly [...GenericResource[]]> = {
	[i in keyof Resources]: Resources[i] extends Resource<infer Name, any, any, infer Ownable>
		? `${Name}:*` | `${Name}.*` | (Ownable extends true ? `${Name}:*.own` : never)
		: never;
}[keyof Resources];

export type InferResourceByName<
	Resources extends readonly [...GenericResource[]],
	Name extends string
> = Extract<
	Resources[number],
	{
		name: Name;
	}
>;

type MergeRuleCtx<A extends RuleCtx, B extends RuleCtx> = {
	subject: A["subject"] extends UnsetMarker ? B["subject"] : A["subject"];
	object: A["object"] extends UnsetMarker
		? B["object"]
		: A["object"] extends OptionalMarker
			? MakeOptional<B["object"]>
			: A["object"];
} & Omit<A, "subject" | "object"> &
	Omit<B, "subject" | "object">;

type ResolveAction<ParentCtx extends RuleCtx, T extends GenericAction> =
	T extends Action<infer ActionName, infer Tags, infer Context>
		? Action<ActionName, Tags, Expand<MergeRuleCtx<Context, ParentCtx>>>
		: never;

export type ActionFromPath<
	Resources extends readonly [...GenericResource[]],
	Path extends string
> = Path extends `${infer ActualPath}.own`
	? ActionFromPath<Resources, ActualPath>
	: Path extends `${infer ResourceName extends Resources[number]["name"]}:${infer ActionName}`
		? InferResourceByName<Resources, ResourceName> extends Resource<any, infer Context, any, any>
			? ResolveAction<Context, InferResourceByName<Resources, ResourceName>["actions"][ActionName]>
			: never
		: never;

type ActionPathsWithAction<
	Resources extends readonly [...GenericResource[]],
	Paths extends string
> = {
	[path in Paths]: {
		path: path;
		action: ActionFromPath<Resources, path>;
	};
}[Paths];

export type FilterActionPaths<
	Resources extends readonly [...GenericResource[]],
	CtxPattern,
	Tag extends string = any,
	PathsAndActions = ActionPathsWithAction<Resources, ActionPaths<Resources>>
> = PathsAndActions extends {
	path: string;
	action: Action<any, infer ActionTags, infer ActionContext>;
}
	? ActionContext extends CtxPattern
		? Tag extends ActionTags
			? PathsAndActions["path"]
			: never
		: never
	: never;
