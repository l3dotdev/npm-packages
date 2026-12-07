import { describe, it, expect } from "vitest";

import { ABAC } from "../src";

describe("ABAC tests", () => {
	it("should return a the correct list of configurable actions", () => {
		const abac = createABAC();
		const actions = abac.getTaggedActions("configurable");

		expect(actions).toEqual([
			{
				path: "user:info",
				own: true,
				action: expect.objectContaining({
					name: "info",
					title: "Get user info"
				})
			},
			{
				path: "user:info.public",
				own: true,
				action: expect.objectContaining({
					name: "info.public",
					title: "Get public user info"
				})
			},
			{
				path: "shop:view",
				own: false,
				action: expect.objectContaining({
					name: "view",
					title: "View the shop"
				})
			},
			{
				path: "shop.product:create",
				own: false,
				action: expect.objectContaining({
					name: "create",
					title: "Create products"
				})
			},
			{
				path: "shop.product:edit",
				own: false,
				action: expect.objectContaining({
					name: "edit",
					title: "Edit products"
				})
			},
			{
				path: "shop.product:delete",
				own: false,
				action: expect.objectContaining({
					name: "delete",
					title: "Delete products"
				})
			},
			{
				path: "shop.discount:create",
				own: false,
				action: expect.objectContaining({
					name: "create",
					title: "Create discounts"
				})
			},
			{
				path: "shop.discount:delete",
				own: false,
				action: expect.objectContaining({
					name: "delete",
					title: "Delete discounts"
				})
			}
		]);
	});

	it("should return the correct configurable actions tree", () => {
		const abac = createABAC();
		const tree = abac.getTaggedActionsTree("configurable");

		expect(tree).toEqual([
			{
				meta: expect.objectContaining({
					name: "user",
					title: "Users"
				}),
				children: [
					{
						path: "user:info",
						own: true,
						action: expect.objectContaining({
							name: "info",
							title: "Get user info"
						})
					},
					{
						path: "user:info.public",
						own: true,
						action: expect.objectContaining({
							name: "info.public",
							title: "Get public user info"
						})
					}
				]
			},
			{
				meta: expect.objectContaining({
					name: "shop",
					title: "Shops"
				}),
				children: [
					{
						path: "shop:view",
						own: false,
						action: expect.objectContaining({
							name: "view",
							title: "View the shop"
						})
					},
					{
						meta: expect.objectContaining({
							name: "shop.product",
							title: "Products"
						}),
						children: [
							{
								path: "shop.product:create",
								own: false,
								action: expect.objectContaining({
									name: "create",
									title: "Create products"
								})
							},
							{
								path: "shop.product:edit",
								own: false,
								action: expect.objectContaining({
									name: "edit",
									title: "Edit products"
								})
							},
							{
								path: "shop.product:delete",
								own: false,
								action: expect.objectContaining({
									name: "delete",
									title: "Delete products"
								})
							}
						]
					},
					{
						meta: expect.objectContaining({
							name: "shop.discount",
							title: "Discounts"
						}),
						children: [
							{
								path: "shop.discount:create",
								own: false,
								action: expect.objectContaining({
									name: "create",
									title: "Create discounts"
								})
							},
							{
								path: "shop.discount:delete",
								own: false,
								action: expect.objectContaining({
									name: "delete",
									title: "Delete discounts"
								})
							}
						]
					}
				]
			}
		]);
	});

	it("should return the actions tagged as public", () => {
		const abac = createABAC();
		const actions = abac.getTaggedActions("public");

		expect(actions).toEqual([
			{
				path: "user:info.public",
				own: true,
				action: expect.objectContaining({
					name: "info.public",
					title: "Get public user info"
				})
			}
		]);
	});
});

function createABAC() {
	return new ABAC([
		new ABAC.Resource("user")
			.setTitle("Users")
			.setOwnable()
			.withActions([
				new ABAC.Action("info").setTitle("Get user info").setConfigurable(),
				new ABAC.Action("info.public")
					.setTitle("Get public user info")
					.setConfigurable()
					.addTag("public"),
				new ABAC.Action("delete").setTitle("Delete user")
			]),
		new ABAC.Resource("shop")
			.setTitle("Shops")
			.withActions([
				new ABAC.Action("view").setTitle("View the shop").setConfigurable(),
				new ABAC.Action("delete").setTitle("Delete the shop")
			]),
		new ABAC.Resource("shop.product")
			.setTitle("Products")
			.withActions([
				new ABAC.Action("create").setTitle("Create products").setConfigurable(),
				new ABAC.Action("edit").setTitle("Edit products").setConfigurable(),
				new ABAC.Action("delete").setTitle("Delete products").setConfigurable()
			]),
		new ABAC.Resource("shop.discount")
			.setTitle("Discounts")
			.withActions([
				new ABAC.Action("create").setTitle("Create discounts").setConfigurable(),
				new ABAC.Action("delete").setTitle("Delete discounts").setConfigurable()
			])
	]);
}
