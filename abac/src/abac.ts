import { Action, type InferActionSubject, type ActionTag, type GenericAction } from "./Action.js";
import { ActionVisitor } from "./ActionVisitor.js";
import { Permission, type PermissionOptions } from "./Permission.js";
import { Policy } from "./Policy.js";
import { PolicyFilters } from "./PolicyFilters.js";
import { Resource, type GenericResource } from "./Resource.js";
import type { IMeta } from "./types/meta.js";
import type { ActionFromPath, ActionPaths, FilterActionPaths } from "./types/paths.js";

export type TaggedAction = {
	path: string;
	action: GenericAction;
	own: boolean;
};

type TaggedActionParent = {
	meta: IMeta;
	children: TaggedActionTreeNode[];
};

export type TaggedActionTreeNode = TaggedAction | TaggedActionParent;

export class ABAC<const Resources extends readonly [...GenericResource[]]> {
	public static Resource = Resource;
	public static Action = Action;
	public static Filter = PolicyFilters;

	private readonly policies: Policy<any>[];

	constructor(private readonly resources: Resources) {
		this.policies = resources.flatMap((resource) => resource.policies);
	}

	declare public $resources: Resources;
	declare public $actions: ActionPaths<Resources>;
	declare public $taggedActions: <TTag extends ActionTag>() => FilterActionPaths<
		Resources,
		any,
		TTag
	>;
	declare public $filterActions: <TCtx>() => FilterActionPaths<Resources, TCtx>;

	public getTaggedActions(tag: ActionTag) {
		const actions: TaggedAction[] = [];

		const visitor = new ActionVisitor(this.resources);
		visitor.traverse(({ action, resource, path }) => {
			if (!action.tags.has(tag)) {
				return;
			}

			actions.push({
				path,
				action,
				own: resource.ownable && !action.noObject
			});
		});

		return actions;
	}

	public getTaggedActionsTree(tag: ActionTag) {
		const nodeMap = new Map<string, TaggedActionParent>();
		const root = {
			children: []
		} as unknown as TaggedActionParent;
		nodeMap.set("", root);

		const visitor = new ActionVisitor(this.resources);
		visitor.traverse(({ action, resource, path, stack }) => {
			if (!action.tags.has(tag)) {
				return;
			}

			let parent = root;
			if (stack.length) {
				let stackPath = "";
				for (const item of stack) {
					stackPath = `${stackPath}.${item.name}`;
					if (!nodeMap.has(stackPath)) {
						const node = {
							meta: item,
							children: []
						};
						parent.children.push(node);
						nodeMap.set(stackPath, node);
					}

					parent = nodeMap.get(stackPath)!;
				}
			}

			parent.children.push({
				path,
				action,
				own: resource.ownable && !action.noObject
			});
		});

		return root.children;
	}

	public can<Path extends ActionPaths<Resources>>(
		subject: NoInfer<InferActionSubject<ActionFromPath<Resources, Path>>>,
		path: Path,
		options?: PermissionOptions<Path, ActionFromPath<Resources, Path>>
	) {
		const policies = this.policies.filter((policy) => policy.match({ subject }));

		const visitor = new ActionVisitor(this.resources);

		const actionPath = path.endsWith(".own") ? path.slice(0, -4) : path;
		const result = visitor.findByPath(actionPath as Path);
		if (!result) {
			throw new Error(`No action '${actionPath}' found in ABAC resource map`);
		}

		return Permission.create(subject, path, result.resource, result.action, policies, options);
	}
}
