import type { ActionMap, GenericAction } from "./Action.js";
import type { GenericResource } from "./Resource.js";
import type { ActionFromPath, ActionPaths } from "./types/paths.js";

type TraverseContext = { stack: readonly [...GenericResource[]]; path: string };

type VisitContext = Readonly<TraverseContext> & {
	action: GenericAction;
	resource: GenericResource;
};

type Callback = (ctx: VisitContext) => any;

type Predicate = (ctx: VisitContext) => boolean;

type Visit = (ctx: VisitContext) => void;

export class ActionVisitor<Resources extends readonly [...GenericResource[]]> {
	private callback: Callback = () => {};
	private lastVisited: VisitContext | null = null;
	private stop: boolean = false;

	constructor(private resources: Resources) {}

	public find(predicate: Predicate) {
		this.start(predicate);

		return this.stop ? this.lastVisited : null;
	}

	public findByPath<TActionPath extends ActionPaths<Resources>>(path: TActionPath) {
		const ctx = this.find(({ path: ctxPath }) => path === ctxPath);
		if (!ctx) {
			return null;
		}

		return {
			resource: ctx.resource,
			action: ctx.action as ActionFromPath<Resources, TActionPath>
		};
	}

	public traverse(visit: Visit) {
		this.start(visit);
	}

	private start(callback: Callback) {
		this.stop = false;
		this.callback = callback;

		const resourceByName = new Map<string, GenericResource>(
			this.resources.map((resource) => [resource.name, resource])
		);
		const stackCache = new Map<string, [...GenericResource[]]>();

		for (const resource of this.resources) {
			if (this.stop) {
				break;
			}

			const path = (resource.name as string).split(".");
			let stack: [...GenericResource[]] = [];
			for (let i = path.length - 1; i > 0; i--) {
				const cacheKey = path.slice(0, i).join(".");
				if (stackCache.has(cacheKey)) {
					stack = [...stackCache.get(cacheKey)!];
					break;
				}
			}

			for (let i = stack.length + 1; i <= path.length; i++) {
				const missingResourceName = path.slice(0, i).join(".");
				const missingResource = resourceByName.get(missingResourceName);
				if (missingResource) {
					stack.push(missingResource);
					stackCache.set(missingResourceName, [...stack]);
				}
			}

			for (const [name, action] of Object.entries(resource.actions as ActionMap)) {
				if (this.stop) {
					break;
				}

				const visited = { action, resource, path: `${resource.name}:${name}`, stack };
				this.lastVisited = visited;

				const stop = this.callback(visited);
				if (stop) {
					this.stop = true;
					break;
				}
			}
		}
	}
}
