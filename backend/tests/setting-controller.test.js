const assert = require("node:assert/strict");
const test = require("node:test");
const settingRoute = require("../controllers/admin/setting-route.controller");

const handlerGroups = {
  website: ["list", "websiteInfo", "websiteInfoPatch", "branding", "brandingPatch"],
  account: [
    "accountAdminList",
    "accountAdminCreate",
    "accountAdminCreatePost",
    "accountAdminEdit",
    "accountAdminEditPatch",
    "accountAdminDeletePatch"
  ],
  role: [
    "roleList",
    "roleCreate",
    "roleCreatePost",
    "roleEdit",
    "roleEditPatch",
    "roleDeletePatch"
  ]
};

test("bộ điều khiển sau khi tách vẫn cung cấp đủ handler cho route cũ", () => {
  for (const [group, methods] of Object.entries(handlerGroups)) {
    for (const method of methods) {
      assert.equal(typeof settingRoute.settingController[method], "function", group + "." + method);
    }
  }
});
