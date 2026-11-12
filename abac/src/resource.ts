import type { Action, ActionMap, ToActionMap, RuleCtx, UnsetRuleCtx } from "./Action.js";
import { Policy } from "./Policy.js";
import type { Expand, UnsetMarker } from "./types/core.js";
import type { IMeta } from "./types/meta.js";

export type GenericResource = Resource<any, any, any, any>;

export class Resource<
	Name extends string,
	Context extends RuleCtx = UnsetRuleCtx,
	Actions extends ActionMap | UnsetMarker = UnsetMarker,
	Ownable extends boolean = false
> implements IMeta {
	private _title: string | null = null;
	private _description: string | null = null;
	private _actions: Actions = {} as Actions;
	private _ownable: Ownable = false as Ownable;
	private _policies: Policy<[this]>[] = [];

	constructor(public readonly name: Name) {}

	public child<ChildName extends string>(name: ChildName) {
		return new Resource<
			`${Name}.${ChildName}`,
			{ subject: Context["subject"]; object: UnsetMarker }
		>(`${this.name}.${name}`);
	}

	public get title(): string | null {
		return this._title;
	}

	public get description(): string | null {
		return this._description;
	}

	public get ownable(): Ownable {
		return this._ownable;
	}

	get actions(): Actions {
		return this._actions;
	}

	get policies(): Policy<[this]>[] {
		return this._policies;
	}

	public setTitle(title: string) {
		this._title = title;
		return this;
	}

	public setDescription(description: string) {
		this._description = description;
		return this;
	}

	public setOwnable(): Resource<Name, Context, Actions, true>;
	public setOwnable(ownable: true): Resource<Name, Context, Actions, true>;
	public setOwnable(ownable: false): Resource<Name, Context, Actions, false>;
	public setOwnable(ownable = true) {
		const resource = this as unknown as Resource<Name, Context, Actions, boolean>;
		resource._ownable = ownable;
		return resource;
	}

	public withSubject<TSubject>() {
		return this as unknown as Resource<
			Name,
			Expand<
				Omit<Context, "subject"> & {
					subject: TSubject;
				}
			>,
			Actions,
			Ownable
		>;
	}

	public withObject<TObject>() {
		return this as unknown as Resource<
			Name,
			Expand<
				Omit<Context, "object"> & {
					object: TObject;
				}
			>,
			Actions,
			Ownable
		>;
	}

	public withAdditionalContext<T extends object>() {
		return this as unknown as Resource<Name, Expand<Context & T>, Actions, Ownable>;
	}

	public withActions<T extends Action<any, any>>(actions: T[]) {
		const resource = this as unknown as Resource<Name, Context, Expand<ToActionMap<T>>, Ownable>;
		resource._actions = actions.reduce(
			(acc, action) => ({
				...acc,
				[action.name]: action
			}),
			{} as Expand<ToActionMap<T>>
		);
		return resource;
	}

	public attachPolicy(fn: (policy: Policy<[this]>) => Policy<[this]>) {
		this._policies.push(fn(new Policy<[this]>()));
		return this;
	}
}
