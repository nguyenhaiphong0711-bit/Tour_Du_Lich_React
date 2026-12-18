const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanHtml } = require('../helpers/data.helper');

test('TinyMCE giữ font, căn lề, màu và cấu trúc bảng khi lưu', () => {
  const html = cleanHtml('<p style="text-align: justify; font-family: Times New Roman; font-size: 13pt; line-height: 1.5; color: #123456"><u>Giới thiệu</u></p><table style="width: 100%; border-collapse: collapse"><tbody><tr><td colspan="2" style="border: 1px solid #000; width: 50%">Nội dung</td></tr></tbody></table>');
  assert.match(html, /text-align:justify/);
  assert.match(html, /font-family:Times New Roman/);
  assert.match(html, /font-size:13pt/);
  assert.match(html, /line-height:1.5/);
  assert.match(html, /color:#123456/);
  assert.match(html, /<u>Giới thiệu<\/u>/);
  assert.match(html, /colspan="2"/);
  assert.match(html, /border:1px solid #000/);
});

test('Nội dung TinyMCE vẫn chặn script, thuộc tính sự kiện và CSS không được phép', () => {
  const html = cleanHtml('<script>alert(1)</script><p onclick="alert(1)" style="position: fixed; background-image: url(https://evil.test/x); font-size: expression(alert(1)); color: red">An toàn</p><img src="javascript:alert(1)" onerror="alert(1)"><a href="javascript:alert(1)">Link</a>');
  assert.doesNotMatch(html, /script|onclick|onerror|javascript|position|background-image|expression/);
  assert.match(html, /color:red/);
});
