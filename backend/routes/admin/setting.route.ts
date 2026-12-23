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
      return res.status(invalidFile ? 400 : 502).json({
        code: "error",
        message: invalidFile
          ? "Logo phải là JPG, PNG, WebP hoặc GIF, tối đa 5 MB."
          : "Không tải được logo lên Cloudinary. Vui lòng kiểm tra cấu hình Cloudinary của backend."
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
