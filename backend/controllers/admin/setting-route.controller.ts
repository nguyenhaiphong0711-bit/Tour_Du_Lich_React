export {};
const { defineHandler } = require("../../helpers/controller.helper");
const {
  checkPermission
} = require("../../middlewares/admin/auth.middleware");

const settingController = {
  ...require("../../controllers/admin/setting.controller"),
  ...require("../../controllers/admin/setting-account-admin.controller"),
  ...require("../../controllers/admin/setting-role.controller")
};
const multer = require('multer');
const cloudinaryHelper = require("../../helpers/cloudinary.helper");
const upload = multer(cloudinaryHelper.options);
const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: cloudinaryHelper.options.fileFilter
});

module.exports.middleware1 = defineHandler((req, res, next) => {
    logoUpload.single('logo')(req, res, (error) => {
      if (!error) {
        return next();
      }
      const invalidFile = error instanceof multer.MulterError ||
        error.message === "Chỉ chấp nhận ảnh JPG, PNG, WebP hoặc GIF.";
      return res.status(invalidFile ? 400 : 502).json({
        code: "error",
        message: invalidFile
          ? "Logo phải là JPG, PNG, WebP hoặc GIF, tối đa 5 MB."
          : "Không thể nhận ảnh logo. Vui lòng thử lại."
      });
    });
  });
module.exports.checkPermission = checkPermission;
module.exports.settingController = settingController;
module.exports.upload = upload;
