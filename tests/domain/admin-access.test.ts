import { describe, expect, it } from "vitest";
import { isAdminFromMetadata } from "@/domain/services/admin-access";

describe("isAdminFromMetadata", () => {
  it("returns false for guest or regular player", () => {
    expect(isAdminFromMetadata(null, null)).toBe(false);
    expect(isAdminFromMetadata(undefined, undefined)).toBe(false);
    expect(isAdminFromMetadata({}, "player")).toBe(false);
    expect(isAdminFromMetadata({ role: "player", is_admin: false }, "player")).toBe(false);
  });

  it("returns true when profileRole is admin", () => {
    expect(isAdminFromMetadata(null, "admin")).toBe(true);
    expect(isAdminFromMetadata({ role: "player" }, "admin")).toBe(true);
  });

  it("returns true when app_metadata grants admin privileges", () => {
    expect(isAdminFromMetadata({ role: "admin" }, "player")).toBe(true);
    expect(isAdminFromMetadata({ is_admin: true }, null)).toBe(true);
  });

  it("rejects truthy non-admin or spoofed string values", () => {
    expect(isAdminFromMetadata({ role: "ADMIN" }, null)).toBe(false);
    expect(isAdminFromMetadata({ is_admin: "true" }, null)).toBe(false);
    expect(isAdminFromMetadata({ is_admin: 1 }, "superadmin")).toBe(false);
  });
});

