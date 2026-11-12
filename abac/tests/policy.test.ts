import { describe, expect, it } from "vitest";

import { ABAC } from "../src";

type User = { id: number; username: string; email: string; role: "admin" | "user" };

type Shop = { id: number; name: string };

type Product = { id: number; name: string; price: number; shopId: number };

describe("Policy tests", () => {
	const user: User = { id: 1, username: "User", email: "user@example.com", role: "user" };

	it("should deny permission if no policy matches", () => {
		const abac = createABAC();

		const permission = abac.can(user, "user:info.public");

		expect(permission.granted(user)).toBeFalsy();
	});

	it("should allow the user to edit a product in the same shop", () => {
		const abac = createABAC();

		const shop: Shop = { id: 1, name: "Shop" };
		const product: Product = { id: 1, name: "Product", price: 10, shopId: 1 };

		const permission = abac.can(user, "shop.product:edit");

		expect(permission.policies.length).toBeGreaterThanOrEqual(1);
		expect(
			permission.granted(product, {
				shop
			})
		).toBeTruthy();
	});

	it("should deny the user from editing a product in a different shop", () => {
		const abac = createABAC();

		const shop: Shop = { id: 1, name: "Shop" };
		const product: Product = { id: 1, name: "Product", price: 10, shopId: 12 };

		const permission = abac.can(user, "shop.product:edit");

		expect(permission.policies.length).toBeGreaterThanOrEqual(1);
		expect(
			permission.granted(product, {
				shop
			})
		).toBeFalsy();
	});
});

function createABAC() {
	const ShopResource = new ABAC.Resource("shop")
		.withSubject<User>()
		.withObject<Shop>()
		.setOwnable()
		.setTitle("Shops")
		.withActions([
			new ABAC.Action("view").setTitle("View the shop").setConfigurable(),
			new ABAC.Action("delete").setTitle("Delete the shop")
		]);

	return new ABAC([
		new ABAC.Resource("user")
			.withSubject<User>()
			.withObject<User>()
			.setOwnable()
			.setTitle("Users")
			.withActions([
				new ABAC.Action("info").setTitle("Get user info").setConfigurable(),
				new ABAC.Action("info.public").setTitle("Get public user info").setConfigurable(),
				new ABAC.Action("delete").setTitle("Delete user")
			]),
		ShopResource,
		ShopResource.child("product")
			.withObject<Product>()
			.setTitle("Products")
			.withActions([
				new ABAC.Action("create").setTitle("Create products").setConfigurable(),
				new ABAC.Action("edit")
					.withAdditionalContext<{ shop: Shop }>()
					.setTitle("Edit products")
					.setConfigurable(),
				new ABAC.Action("delete").setTitle("Delete products").setConfigurable()
			])
			.attachPolicy((policy) =>
				policy.allow("shop.product:edit", (ctx) => ctx.object.shopId === ctx.shop.id)
			)
	]);
}
