export {};
const {
  checkPermission
} = require("../../middlewares/admin/auth.middleware");
const router = require("express")
  .Router();
router.use(checkPermission("setting-manage"));
const settingController = require("../../controllers/admin/setting.controller");
const multer = require('multer');
const cloudinaryHelper = require("../../helpers/cloudinary.helper");
const upload = multer(cloudinaryHelper.options);

router.get('/list', settingController.list)

router.get('/branding', settingController.branding)

router.patch(
  '/branding',
  (req, res, next) => {
    upload.single('logo')(req, res, (error) => {
      if (!error) {
        return next();
      }
      const invalidFile = error instanceof multer.MulterError ||
        error.message === "Chỉ chấp nhận ảnh JPG, PNG, WebP hoặc GIF.";
      const detail = String(error.message || "");
      const networkError = /timeout|timed out|ENOTFOUND|ECONN|EAI_AGAIN|proxy|socket|network/i.test(detail);
      const authError = /invalid.*(key|signature|cloud)|must supply|unauthorized|authentication/i.test(detail) ||
        error.http_code === 401 || error.http_code === 403;
      if (!invalidFile) {
        console.error("[logo upload]", {
          category: networkError ? "network" : authError ? "credentials" : "cloudinary",
          status: error.http_code || undefined
        });
      }
      return res.status(invalidFile ? 400 : 502).json({
        code: "error",
        message: invalidFile
          ? "Logo phải là JPG, PNG, WebP hoặc GIF, tối đa 5 MB."
          : networkError
            ? "Backend không kết nối được Cloudinary. Kiểm tra mạng, DNS hoặc proxy rồi thử lại."
            : authError
              ? "Cloudinary từ chối xác thực. Kiểm tra CLOUDINARY_NAME, CLOUDINARY_API_KEY và CLOUDINARY_API_SECRET trong backend/.env."
              : "Cloudinary không tải được logo. Xem log [logo upload] của backend để kiểm tra."
      });
    });
  },
  settingController.brandingPatch
)

router.get('/website-info', settingController.websiteInfo)

router.patch(
  '/website-info',
  upload.fields([{
      name: 'logo',
      maxCount: 1
    },
    {
      name: 'favicon',
      maxCount: 1
    }
  ]),
  settingController.websiteInfoPatch
)

router.get('/account-admin/list', settingController.accountAdminList)

router.get('/account-admin/create', settingController.accountAdminCreate)

router.post(
  '/account-admin/create',
  upload.single('avatar'),
  settingController.accountAdminCreatePost
)

router.get('/account-admin/edit/:id', settingController.accountAdminEdit)

router.patch(
  '/account-admin/edit/:id',
  upload.single('avatar'),
  settingController.accountAdminEditPatch
)

router.get('/role/list', settingController.roleList)

router.get('/role/create', settingController.roleCreate)

router.post('/role/create', settingController.roleCreatePost)

router.get('/role/edit/:id', settingController.roleEdit)

router.patch('/role/edit/:id', settingController.roleEditPatch)

router.patch('/account-admin/delete/:id', settingController.accountAdminDeletePatch)
router.patch('/role/delete/:id', settingController.roleDeletePatch)
module.exports = router;
