export {};

const uploadController = require("../../controllers/admin/upload.controller");
const multer = require('multer');
const cloudinaryHelper = require("../../helpers/cloudinary.helper");
const upload = multer(cloudinaryHelper.options);

const defineHandler = (handler: (req: TourRequest, res: TourResponse, next: any) => any) => handler;

module.exports.middleware1 = defineHandler((req: TourRequest, res: TourResponse, next: TourNext) => req.permissions.some(item => ['tour-create', 'tour-edit', 'category-create',
    'category-edit', 'setting-manage'
  ].includes(item)) ? next() : res.status(403)
  .json({
    code: 'error',
    message: 'Không có quyền tải ảnh.'
  }));
module.exports.upload = upload;
module.exports.uploadController = uploadController;
