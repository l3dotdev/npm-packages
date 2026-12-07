import { describe, expect, it, vi } from "vitest";

import { ABAC, Specitivity } from "../src";

type User = {
	id: string;
	role: "admin" | "member" | "guest";
};

type Document = {
	id: string;
	ownerId: string;
	published: boolean;
};

const owner: User = { id: "owner", role: "member" };
const otherUser: User = { id: "other", role: "member" };
const document: Document = { id: "document", ownerId: owner.id, published: false };

function createDocumentResource() {
	return new ABAC.Resource("document")
		.setTitle("Documents")
		.setDescription("Documents that can be read and edited")
		.setOwnable()
		.withSubject<User>()
		.withObject<Document>()
		.withActions([
			new ABAC.Action("read"),
			new ABAC.Action("edit").setConfigurable(),
			new ABAC.Action("publish").setConfigurable().withAdditionalContext<{ reviewed: boolean }>(),
			new ABAC.Action("create").withoutObject()
		]);
}

describe("action and resource configuration", () => {
	it("stores action metadata, tags, and object configuration", () => {
		const action = new ABAC.Action("edit")
			.setTitle("Edit document")
			.setDescription("Changes a document")
			.addTag("editor")
			.setConfigurable()
			.setConfigurable(false)
			.optionalObject();

		expect(action.name).toBe("edit");
		expect(action.title).toBe("Edit document");
		expect(action.description).toBe("Changes a document");
		expect(action.tags).toEqual(new Set(["editor"]));
		expect(action.noObject).toBe(false);
		expect(new ABAC.Action("create").withoutObject().noObject).toBe(true);
	});

	it("inherits a parent subject when creating child resources", () => {
		const project = new ABAC.Resource("project").withSubject<User>();
		const task = project.child("task").withObject<{ projectId: string }>();

		expect(task.name).toBe("project.task");
		expect(task.ownable).toBe(false);
		expect(task.title).toBeNull();
		expect(task.description).toBeNull();
	});

	it("replaces actions and toggles ownability", () => {
		const resource = new ABAC.Resource("document")
			.setOwnable()
			.setOwnable(false)
			.withActions([new ABAC.Action("read")])
			.withActions([new ABAC.Action("edit")]);

		expect(resource.ownable).toBe(false);
		expect(Object.keys(resource.actions)).toEqual(["edit"]);
	});
});

describe("permission evaluation", () => {
	it("only includes policies whose match predicate accepts the subject", () => {
		const resource = createDocumentResource().attachPolicy((policy) =>
			policy
				.setName("Administrators")
				.setMatch(({ subject }) => subject.role === "admin")
				.allowAll()
		);
		const abac = new ABAC([resource]);

		expect(abac.can(owner, "document:read").granted(document)).toBe(false);
		expect(abac.can({ ...owner, role: "admin" }, "document:read").granted(document)).toBe(true);
		expect(abac.can(owner, "document:read").test(document)).toMatchObject({
			policy: null,
			rule: null,
			specitivity: Specitivity.Any
		});
	});

	it("uses the most specific matching rule and exposes its decision", () => {
		const resource = createDocumentResource().attachPolicy((policy) =>
			policy
				.setName("Document rules")
				.allowAll()
				.deny("document:*")
				.allow("document:read", ABAC.Filter.allow())
		);
		const abac = new ABAC([resource]);

		const read = abac.can(owner, "document:read").test(document);
		const edit = abac.can(owner, "document:edit").test(document);

		expect(read).toMatchObject({
			granted: true,
			specitivity: Specitivity.Exact,
			policy: { name: "Document rules" },
			rule: { action: "document:read" }
		});
		expect(edit).toMatchObject({ granted: false, specitivity: Specitivity.ActionsOnly });
	});

	it("allows an exact forced rule to stop later policies", () => {
		const resource = createDocumentResource()
			.attachPolicy((policy) => policy.denyAll({ force: true }))
			.attachPolicy((policy) => policy.allowAll());
		const abac = new ABAC([resource]);

		expect(abac.can(owner, "document:read").test(document)).toMatchObject({
			granted: false,
			specitivity: Specitivity.Exact,
			rule: { action: "*" }
		});
	});

	it("supports ownership-aware allow and deny rules", () => {
		const resource = createDocumentResource()
			.attachPolicy((policy) =>
				policy.allowOwn(
					"document:edit.own",
					({ subject, object }) => subject.id === object.ownerId,
					ABAC.Filter.ifgranted()
				)
			)
			.attachPolicy((policy) =>
				policy.denyOwn("document:read.own", ({ subject, object }) => subject.id === object.ownerId)
			);
		const abac = new ABAC([resource]);
		const ownership = ({ subject, object }: { subject: User; object: Document }) =>
			subject.id === object.ownerId;

		expect(
			abac
				.can(owner, "document:edit", {
					grantedPermissions: ["document:edit"],
					checkOwnership: ownership
				})
				.granted(document)
		).toBe(true);
		expect(
			abac
				.can(otherUser, "document:edit", {
					grantedPermissions: ["document:edit"],
					checkOwnership: ownership
				})
				.granted(document)
		).toBe(false);
		expect(
			abac.can(owner, "document:edit.own", { checkOwnership: ownership }).granted(document)
		).toBe(true);
		expect(abac.can(owner, "document:read", { checkOwnership: ownership }).granted(document)).toBe(
			false
		);
		expect(
			abac.can(otherUser, "document:read", { checkOwnership: ownership }).granted(document)
		).toBe(true);
	});

	it("evaluates configurable permissions from granted permissions and caches resolver results", () => {
		const resource = createDocumentResource().attachPolicy((policy) =>
			policy.allow("document:edit", ABAC.Filter.ifgranted())
		);
		const abac = new ABAC([resource]);
		const resolvePermissions = vi.fn(() => new Set(["document:edit"]));
		const permission = abac.can(owner, "document:edit", {
			grantedPermissions: resolvePermissions
		});

		expect(permission.granted(document)).toBe(true);
		expect(permission.granted(document)).toBe(true);
		expect(resolvePermissions).toHaveBeenCalledTimes(1);
		expect(abac.can(owner, "document:edit", { grantedPermissions: "all" }).granted(document)).toBe(
			true
		);
		expect(abac.can(owner, "document:edit").granted(document)).toBe(false);
	});

	it("filters objects and forwards additional action context to rules", () => {
		const resource = createDocumentResource().attachPolicy((policy) =>
			policy
				.allow("document:read", ({ object }) => object.published)
				.allow(
					"document:publish",
					({ object, reviewed }) => object.ownerId === owner.id && reviewed
				)
		);
		const abac = new ABAC([resource]);
		const published = { ...document, id: "published", published: true };

		expect(abac.can(owner, "document:read").filter([document, published])).toEqual([published]);
		expect(abac.can(owner, "document:publish").granted(document, { reviewed: true })).toBe(true);
		expect(abac.can(owner, "document:publish").granted(document, { reviewed: false })).toBe(false);
	});

	it("supports actions without an object and rejects unknown action paths", () => {
		const resource = createDocumentResource().attachPolicy((policy) =>
			policy.allow("document:create", ABAC.Filter.allow())
		);
		const abac = new ABAC([resource]);

		expect(abac.can(owner, "document:create").granted()).toBe(true);
		expect(() => (abac as any).can(owner, "document:missing")).toThrow(
			"No action 'document:missing' found in ABAC resource map"
		);
	});
});
