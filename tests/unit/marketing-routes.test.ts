import assert from "node:assert/strict";
import test from "node:test";
import { isPublicRoutePath } from "../../lib/auth-route-policy";
import {
  isMarketingPath,
  LEGAL_ROUTE_PATHS,
  MARKETING_ROUTE_PATHS,
} from "../../lib/marketing-routes";

test("every marketing subtree is public, so anonymous visitors reach its 404", () => {
  for (const path of [...MARKETING_ROUTE_PATHS, ...LEGAL_ROUTE_PATHS]) {
    assert.equal(isPublicRoutePath(path), true, path);
    assert.equal(isPublicRoutePath(`${path}/does-not-exist`), true, path);
  }
});

test("isMarketingPath matches the page and its children, never siblings or auth routes", () => {
  assert.equal(isMarketingPath("/pricing"), true);
  assert.equal(isMarketingPath("/pricing/anything"), true);
  assert.equal(isMarketingPath("/how-it-works/deep/path"), true);
  assert.equal(isMarketingPath("/pricingx"), false);
  assert.equal(isMarketingPath("/"), false);
  assert.equal(isMarketingPath("/login/anything"), false);
  assert.equal(isMarketingPath("/privacy/anything"), true);
  assert.equal(isMarketingPath("/terms"), true);
  assert.equal(isMarketingPath("/conductor"), false);
  assert.equal(isMarketingPath("/acme/this/path/does/not/exist"), false);
});
