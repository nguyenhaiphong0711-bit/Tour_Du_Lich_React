export {};
const router = require("express").Router();
const controller = require("../../controllers/admin/departure-operations.controller");
const permission = require("../../controllers/admin/operations.controller");

router.use(permission.middleware1);
router.get("/list", controller.getList);
router.patch("/:id/checklist", controller.patchChecklist);
router.patch("/:id/status", controller.patchStatus);
router.post("/:id/incidents", controller.postIncident);
router.patch("/:id/incidents/:incidentId", controller.patchIncident);
router.post("/:id/itinerary-changes", controller.postItineraryChange);

module.exports = router;
