import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createXuekeSignature } from "../lib/xueke/sign";

// 固定测试夹具只用于验证签名规范，绝不能替换为真实 App ID 或 App Secret。
const fixture = {
  appId: "test-app-id",
  appSecret: "test-secret-not-for-production",
};

test("creates a stable knowledge-tree GET signature", () => {
  assert.equal(createXuekeSignature({
    ...fixture,
    nonce: "11e7bd52ee7b45328630fe39d7f295ad",
    timestamp: "1682603681",
    path: "/xopqbm/courses/knowledge-points",
    query: { course_id: 1 },
  }), "aa8c427d8bc6cef55ce82c975463c1f283873dc6");
});

test("creates a stable question POST signature", () => {
  assert.equal(createXuekeSignature({
    ...fixture,
    nonce: "13e7bd52ee7b45328630fe39d7f295ad",
    timestamp: "1682431607",
    path: "/xopqbm/questions",
    bodyText: '{"kpoint_ids":[39],"count":10}',
  }), "91391ad6049987a25816ca9ed0fc8cfd9c92e911");
});

test("signs sorted query keys with the unescaped comma value", () => {
  assert.equal(createXuekeSignature({
    ...fixture,
    nonce: "12e7bd52ee7b45328630fe39d7f295ad",
    timestamp: "1683101316",
    path: "/xopqbm/textbooks/catalog-kpoint-map",
    query: { catalog_ids: "1,2", textbook_id: 1, version_id: 1 },
  }), "ea82b16b46bcacb9dc096863bf4ff5ddc5fc56ce");
});
