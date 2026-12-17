import path from "node:path";
import dotenv from "dotenv";
import Joi from "joi";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

export const readEnvironment = () => {
  const schema = Joi.object({
    PORT: Joi.number().port().default(5000),
    NODE_ENV: Joi.string().valid("development", "test", "production").default("development"),
    JWT_SECRET: Joi.string().min(32).required(),
    DATABASE: Joi.string().required(),
    FRONTEND_URL: Joi.string().uri({ scheme: ["http", "https"] }).default("http://localhost:3000"),
    BACKEND_URL: Joi.string().uri({ scheme: ["http", "https"] }).default("http://localhost:5000"),
    CORS_ORIGINS: Joi.string().default("http://localhost:3000")
  }).unknown(true);
  const result = schema.validate(process.env);
  if(result.error) {
    throw new Error(`Cấu hình môi trường không hợp lệ: ${result.error.message}`);
  }
  return result.value as {
    PORT: number;
    NODE_ENV: "development" | "test" | "production";
    JWT_SECRET: string;
    DATABASE: string;
    FRONTEND_URL: string;
    BACKEND_URL: string;
    CORS_ORIGINS: string;
  };
};
