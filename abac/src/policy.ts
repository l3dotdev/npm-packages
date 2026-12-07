import type { Action, RuleCtx, InferActionRuleCtx } from "./Action.js";
import { PolicyFilters } from "./PolicyFilters.js";
import type { GenericResource } from "./Resource.js";
import type {
	ActionFromPath,
	ActionPaths,
	OwnableActionPaths,
	WildcardActionPaths
} from "./types/paths.js";

export type MatchCtx = {
	subject: any;
};

export type PolicyMatchPredicate = (ctx: MatchCtx) => boolean;

type InferRulePredicateReturn<T> =
	T extends Action<any, infer Tags, any>
		? "configurable" extends Tags
			? "ifgranted" | boolean
			: boolean
		: boolean;

type SimplifyPredicate<T> = T extends (ctx: infer TCtx) => infer TReturn
	? (ctx: TCtx) => TReturn
	: T;

export type RulePredicate<
	Resources extends readonly [...GenericResource[]],
	Path extends string
> = (
	ctx: InferActionRuleCtx<ActionFromPath<Resources, Path>>,
	action: ActionFromPath<Resources, Path>
) => InferRulePredicateReturn<ActionFromPath<Resources, Path>>;

type AnyRulePredicate = (ctx: RuleCtx, action: Action<any, any>) => boolean | "ifgranted";

export type OwnershipPredicate<
	Resources extends readonly [...GenericResource[]],
	Path extends string
> = (ctx: InferActionRuleCtx<ActionFromPath<Resources, Path>>) => boolean;

export enum Specitivity {
	Any = -1,
	ActionsAndNested,
	ActionsOnly,
	OwnedActionsOnly,
	Exact
}

export type Rule = {
	action: string;
	predicate: AnyRulePredicate;
	specitivity?: Specitivity;
};

export class Policy<Resources extends [...GenericResource[]]> {
	private _name: string | null = null;
	private _match: PolicyMatchPredicate = PolicyFilters.allow();
	private _rules: Rule[] = [];

	constructor() {}

	public get name() {
		return this._name;
	}

	public setName(name: string) {
		this._name = name;
		return this;
	}

	public get match() {
		return this._match;
	}

	public setMatch(predicate: PolicyMatchPredicate) {
		this._match = predicate;
		return this;
	}

	public get rules() {
		return this._rules;
	}

	public allowAll({ force = false }: { force?: boolean } = {}) {
		this.pushRule("*", PolicyFilters.allow(), force ? Specitivity.Exact : undefined);
		return this;
	}

	public denyAll({ force = false }: { force?: boolean } = {}) {
		this.pushRule("*", PolicyFilters.deny(), force ? Specitivity.Exact : undefined);
		return this;
	}

	public allow<Path extends WildcardActionPaths<Resources>>(
		path: Path,
		predicate?: AnyRulePredicate,
		options?: { specitivity?: Specitivity }
	): this;
	public allow<Path extends ActionPaths<Resources>>(
		path: Path,
		predicate: SimplifyPredicate<RulePredicate<Resources, Path>>,
		options?: { specitivity?: Specitivity }
	): this;
	public allow(path: string, predicate?: any, { specitivity }: { specitivity?: Specitivity } = {}) {
		this.pushRule(path, predicate ?? PolicyFilters.allow(), specitivity);
		return this;
	}

	public allowOwn<Path extends OwnableActionPaths<Resources>>(
		ownPath: Path,
		checkOwnership: SimplifyPredicate<OwnershipPredicate<Resources, Path>>,
		predicate?: SimplifyPredicate<RulePredicate<Resources, Path>>,
		{ specitivity }: { specitivity?: Specitivity } = {}
	) {
		const path = ownPath.endsWith(".own") ? ownPath.slice(0, -4) : ownPath;

		this.pushRule(`${path}.own`, PolicyFilters.allow(), specitivity);
		this.pushRule(
			path,
			(ctx: any, action: any) => {
				if (!checkOwnership(ctx)) {
					return false;
				}

				return (predicate ?? PolicyFilters.allow())(ctx, action);
			},
			specitivity
		);
		return this;
	}

	public deny<Path extends WildcardActionPaths<Resources>>(
		path: Path,
		options?: { specitivity?: Specitivity }
	): this;
	public deny<Path extends ActionPaths<Resources>>(
		path: Path,
		options?: { specitivity?: Specitivity }
	): this;
	public deny(path: string, { specitivity }: { specitivity?: Specitivity } = {}) {
		this.pushRule(path, PolicyFilters.deny(), specitivity);
		return this;
	}

	public denyOwn<Path extends OwnableActionPaths<Resources>>(
		ownPath: Path,
		checkOwnership: SimplifyPredicate<OwnershipPredicate<Resources, Path>>,
		otherPredicate?: SimplifyPredicate<RulePredicate<Resources, Path>>,
		{ specitivity }: { specitivity?: Specitivity } = {}
	) {
		const path = ownPath.endsWith(".own") ? ownPath.slice(0, -4) : ownPath;

		this.pushRule(`${path}.own`, PolicyFilters.deny(), specitivity);
		this.pushRule(
			path,
			(ctx: any, action: any) => {
				if (checkOwnership(ctx)) {
					return false;
				}

				return (otherPredicate ?? PolicyFilters.allow())(ctx, action);
			},
			specitivity
		);
		return this;
	}

	private pushRule(path: string, predicate: AnyRulePredicate, specitivity?: Specitivity) {
		this._rules.push({ action: path, predicate, specitivity });
	}
}
