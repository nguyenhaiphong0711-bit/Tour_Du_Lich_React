export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/setting-route.controller");
router.use(controller.checkPermission("setting-manage"));
router.get('/list', controller.settingController.list);
router.get('/branding', controller.settingController.branding);
router.patch('/branding', controller.middleware1, controller.settingController.brandingPatch);
router.get('/contact-links', require('../../controllers/admin/contact-links.controller').get);
router.patch('/contact-links', require('../../controllers/admin/contact-links.controller').patch);
router.get('/website-info', controller.settingController.websiteInfo);
router.patch('/website-info', controller.upload.fields([{
      name: 'logo',
      maxCount: 1
    },
    {
      name: 'favicon',
      maxCount: 1
    }
  ]), controller.settingController.websiteInfoPatch);
router.get('/account-admin/list', controller.settingController.accountAdminList);
router.get('/account-admin/create', controller.settingController.accountAdminCreate);
router.post('/account-admin/create', controller.upload.single('avatar'), controller.settingController.accountAdminCreatePost);
router.get('/account-admin/edit/:id', controller.settingController.accountAdminEdit);
router.patch('/account-admin/edit/:id', controller.upload.single('avatar'), controller.settingController.accountAdminEditPatch);
router.get('/role/list', controller.settingController.roleList);
router.get('/role/create', controller.settingController.roleCreate);
router.post('/role/create', controller.settingController.roleCreatePost);
router.post('/role/accountant-template', controller.settingController.createAccountantRole);
router.get('/role/edit/:id', controller.settingController.roleEdit);
router.patch('/role/edit/:id', controller.settingController.roleEditPatch);
router.patch('/account-admin/delete/:id', controller.settingController.accountAdminDeletePatch);
router.patch('/role/delete/:id', controller.settingController.roleDeletePatch);
module.exports = router;
