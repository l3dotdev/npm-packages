import type { Expand, MakeOptional, UnionToIntersection, UnsetMarker } from "./types/core.js";
import type { IMeta } from "./types/meta.js";

export type RuleCtx = {
	subject: any;
	object: any;
};

export type UnsetRuleCtx = {
	subject: UnsetMarker;
	object: UnsetMarker;
};

export type InferActionRuleCtx<T> = T extends Action<any, any, infer U> ? U : never;

export type InferActionSubject<T> = Pick<InferActionRuleCtx<T>, "subject">["subject"];

export type InferActionObject<T> = Exclude<
	Pick<InferActionRuleCtx<T>, "object">["object"],
	void | undefined
>;

export type InferActionAdditionalContext<TAction> = Omit<
	InferActionRuleCtx<TAction>,
	"subject" | "object"
>;

export type ActionTag = "configurable" | (string & {});

export type GenericAction = Action<any, any, any>;

export type ActionMap = Record<string, GenericAction>;

export type ToActionMap<TActions extends GenericAction> = UnionToIntersection<
	TActions extends Action<infer TName, any>
		? {
				[name in TName]: TActions;
			}
		: never,
	ActionMap
>;

export class Action<
	Name extends string,
	Tags extends ActionTag | UnsetMarker = UnsetMarker,
	Context extends RuleCtx = UnsetRuleCtx
> implements IMeta {
	private _name: Name;
	private _title: string | null = null;
	private _description: string | null = null;
	private _tags: Set<Tags> = new Set();
	private _noObject: boolean = false;

	constructor(name: Name) {
		this._name = name;
	}

	public get name(): Name {
		return this._name;
	}

	public get title(): string | null {
		return this._title;
	}

	public setTitle(title: string) {
		this._title = title;
		return this;
	}

	public get description(): string | null {
		return this._description;
	}

	public setDescription(description: string) {
		this._description = description;
		return this;
	}

	public get tags(): Set<Tags> {
		return this._tags;
	}

	public addTag<Tag extends ActionTag>(tag: Tag) {
		const action = this as Action<Name, Tags | Tag, Context>;
		action._tags.add(tag);
		return action as Action<Name, Tags extends UnsetMarker ? Tag : Tags | Tag, Context>;
	}

	public setConfigurable(): Action<
		Name,
		Tags extends UnsetMarker ? "configurable" : Tags | "configurable",
		Context
	>;
	public setConfigurable(
		configurable: true
	): Action<Name, Tags extends UnsetMarker ? "configurable" : Tags | "configurable", Context>;
	public setConfigurable(
		configurable: false
	): Action<Name, Tags extends UnsetMarker ? Tags : Exclude<Tags, "configurable">, Context>;
	public setConfigurable(configurable = true) {
		const action = this as Action<Name, Tags | "configurable", Context>;
		if (configurable) {
			action._tags.add("configurable");
		} else {
			action._tags.delete("configurable");
		}
		return action;
	}

	public withSubject<OverrideSubject>() {
		return this as Action<
			Name,
			Tags,
			{
				subject: OverrideSubject;
				object: Context["object"];
			}
		>;
	}

	public withObject<OverrideObject>() {
		return this as Action<
			Name,
			Tags,
			{
				subject: Context["subject"];
				object: OverrideObject;
			}
		>;
	}

	public get noObject() {
		return this._noObject;
	}

	public withoutObject() {
		this._noObject = true;
		return this.withObject<void>();
	}

	public optionalObject() {
		return this.withObject<MakeOptional<Context["object"]>>();
	}

	public withAdditionalContext<AdditionalContext extends object>() {
		return this as unknown as Action<Name, Tags, Expand<Context & AdditionalContext>>;
	}
}
