import mongoose from "mongoose";
import type { Request, Response } from "express";

interface BrandingImageData {
  content: Buffer;
  contentType: string;
}

const schema = new mongoose.Schema<BrandingImageData>({
  content: { type: Buffer, required: true },
  contentType: { type: String, required: true }
}, { timestamps: true });

const BrandingImage = (mongoose.models.BrandingImage as mongoose.Model<BrandingImageData> | undefined) ||
  mongoose.model<BrandingImageData>("BrandingImage", schema, "branding-images");

export async function saveBrandingImage(content: Buffer, contentType: string) {
  const matches = contentType === "image/png" && content.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
    contentType === "image/jpeg" && content.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")) ||
    contentType === "image/gif" && ["GIF87a", "GIF89a"].includes(content.toString("ascii", 0, 6)) ||
    contentType === "image/webp" && content.toString("ascii", 0, 4) === "RIFF" &&
      content.toString("ascii", 8, 12) === "WEBP";
  if (!matches) {
    return null;
  }
  const image = await BrandingImage.create({ content, contentType });
  return `/api/v1/branding/logo/${image.id}`;
}

export async function readBrandingImage(id: string) {
  if (!/^[a-f0-9]{24}$/i.test(String(id || ""))) return null;
  const image = await BrandingImage.findById(id).select("content contentType");
  return image ? { content: image.content, contentType: image.contentType } : null;
}

export async function getBrandingImage(req: Request, res: Response) {
  if (!/^[a-f0-9]{24}$/i.test(String(req.params.id))) {
    return res.sendStatus(404);
  }
  const image = await BrandingImage.findById(req.params.id);
  if (!image) {
    return res.sendStatus(404);
  }
  res.set("Cache-Control", "public, max-age=31536000, immutable");
  return res.type(image.contentType).send(image.content);
}
