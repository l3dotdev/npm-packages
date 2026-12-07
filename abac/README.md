# @l3dev/abac

Type-safe attribute-based access control (ABAC) for TypeScript. Define resources and
actions once, attach policies to the resources they govern, then evaluate permissions
with typed subjects, objects, and optional context.

## Installation

```bash
npm install @l3dev/abac
```

```bash
pnpm add @l3dev/abac
```

## Quick Start

```ts
import { ABAC } from "@l3dev/abac";

type User = { id: string; role: "admin" | "member" };
type Document = { id: string; ownerId: string; published: boolean };

const documents = new ABAC.Resource("document")
	.setTitle("Documents")
	.setOwnable()
	.withSubject<User>()
	.withObject<Document>()
	.withActions([
		new ABAC.Action("read"),
		new ABAC.Action("edit").setConfigurable(),
		new ABAC.Action("create").withoutObject()
	])
	.attachPolicy((policy) =>
		policy
			.setName("Administrators")
			.setMatch(({ subject }) => subject.role === "admin")
			.allowAll()
	)
	.attachPolicy((policy) =>
		policy
			.setName("Document owners")
			.allow("document:read", ({ object }) => object.published)
			.allowOwn(
				"document:edit.own",
				({ subject, object }) => subject.id === object.ownerId,
				ABAC.Filter.ifgranted()
			)
	);

export const abac = new ABAC([documents]);
```

`withSubject` and `withObject` define the context inherited by each action. Actions
can override either with `withSubject`, `withObject`, `optionalObject`, or
`withoutObject`, and can add fields required by rules with `withAdditionalContext`.

## Checking Permissions

`can` returns a permission object. Call `granted` for a boolean, `test` for the
decision and matching policy/rule, or `filter` to retain only permitted objects.

```ts
const member: User = { id: "user-1", role: "member" };
const document: Document = {
	id: "document-1",
	ownerId: "user-1",
	published: false
};

const ownership = ({ subject, object }: { subject: User; object: Document }) =>
	subject.id === object.ownerId;

abac
	.can(member, "document:edit", {
		checkOwnership: ownership,
		grantedPermissions: ["document:edit"]
	})
	.granted(document); // true

abac.can(member, "document:read").filter([document]); // []
abac.can(member, "document:create").granted(); // false
```

`grantedPermissions` controls configurable actions used with `ABAC.Filter.ifgranted()`.
Pass an array, a `Set`, `"all"`, or a resolver function. `checkOwnership` is used for
resources marked with `setOwnable()`.

## Policies

Policies are attached with `resource.attachPolicy`. A policy may have a `setMatch`
predicate that decides whether it applies to a subject. Rules are evaluated by
specificity: `*`, `resource.*`, `resource:*`, `resource:*.own`, then an exact action.
For equally specific matches, the later rule wins.

```ts
documents.attachPolicy((policy) =>
	policy
		.allowAll()
		.deny("document:*")
		.allow("document:read", ({ object }) => object.published)
);
```

Available rule methods are:

- `allow(path, predicate)` for exact actions, or `allow(wildcardPath)` for wildcard paths. Use `deny(path)` to deny either kind.
- `allowOwn(path, owns, predicate?)` and `denyOwn(path, owns, predicate?)` for ownable actions. Use an `.own` action path.
- `allowAll()` and `denyAll()` for all actions. Pass `{ force: true }` to make the rule final.

`ABAC.Filter.allow()`, `ABAC.Filter.deny()`, and `ABAC.Filter.ifgranted()` provide
reusable predicates. `ifgranted` checks the `grantedPermissions` passed to `can`.

## Action Metadata and Discovery

Use titles, descriptions, and tags to expose permissions in administration UIs.
`setConfigurable()` adds the built-in `configurable` tag; `addTag` adds custom tags.

```ts
const action = new ABAC.Action("publish")
	.setTitle("Publish document")
	.setDescription("Makes a document visible to everyone")
	.setConfigurable()
	.addTag("editorial");

abac.getTaggedActions("configurable");
abac.getTaggedActionsTree("editorial");
```

`getTaggedActions` returns flat entries with `path`, `action`, and `own`. The tree
variant groups tagged actions by dot-separated resource names. Create a related
resource name with `resource.child("comment")`, which produces `resource.comment`.
