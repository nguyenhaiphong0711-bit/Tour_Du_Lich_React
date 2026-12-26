export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/upload-route.controller");
router.post('/image', controller.middleware1, controller.upload.single('file'), controller.uploadController.imagePost);
module.exports = router;
