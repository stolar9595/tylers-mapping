import { expect, test } from "bun:test";
import { oauthReturnPath } from "../lib/oauth-return-path";

  test("preserves local consent query and fragment", () => {
    expect(oauthReturnPath("/.lovable/oauth/consent?authorization_id=abc#review")).toBe("/.lovable/oauth/consent?authorization_id=abc#review");
  });
  test("rejects external and network redirects", () => {
    for (const path of ["https://outside.invalid", "//outside.invalid", "/\\outside.invalid", "/\n/evil", "///evil", undefined]) expect(oauthReturnPath(path)).toBe("/");
  });