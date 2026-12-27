const assert = require("node:assert/strict");
const test = require("node:test");
const { defineHandler, fail, ok } = require("../helpers/controller.helper.ts");

const response = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  }
});

test("defineHandler giữ nguyên handler được truyền vào", () => {
  const handler = () => "ok";
  assert.equal(defineHandler(handler), handler);
});

test("fail trả đúng mã trạng thái và payload lỗi", () => {
  const res = response();
  assert.equal(fail(res, "Không hợp lệ."), res);
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { code: "error", message: "Không hợp lệ." });
});

test("fail cho phép ghi đè mã trạng thái", () => {
  const res = response();
  fail(res, "Không có quyền.", 403);
  assert.equal(res.statusCode, 403);
});

test("ok trả payload thành công theo định dạng dùng chung", () => {
  const res = response();
  assert.equal(ok(res, { id: "tour-1" }), res);
  assert.deepEqual(res.body, { code: "success", data: { id: "tour-1" } });
});
