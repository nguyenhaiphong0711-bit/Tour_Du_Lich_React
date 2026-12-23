// Các thuộc tính trình bày được gán trực tiếp trên document cần được giữ lại.
// Dữ liệu nhạy cảm được loại trước khi chuyển qua ranh giới API.
const privateFields = new Set([
  "password", "otp", "token", "resetToken", "tokenVersion", "ownerHash", "__v"
]);

type DocumentValue = {
  toObject: (options: { virtuals: boolean }) => Record<string, unknown>;
};

export const publicData = (value: unknown): unknown => {
  if(value === null || value === undefined) {
    return value;
  }
  if(value instanceof Date) {
    return value.toISOString();
  }
  if(Array.isArray(value)) {
    return value.map(item => publicData(item));
  }
  if(typeof value !== "object") {
    return value;
  }
  const object = value as Record<string, unknown>;
  if(typeof object.toHexString === "function") {
    return (object.toHexString as () => string)();
  }
  let source = object;
  if(typeof object.toObject === "function") {
    source = { ...(value as DocumentValue).toObject({ virtuals: true }) };
    for(const key of Object.keys(object)) {
      if(!key.startsWith("$") && !key.startsWith("_")) {
        source[key] = object[key];
      }
    }
  }
  const result: Record<string, unknown> = {};
  for(const [key, item] of Object.entries(source)) {
    if(privateFields.has(key) || key.startsWith("$") || typeof item === "function") {
      continue;
    }
    result[key] = publicData(item);
  }
  return result;
};
