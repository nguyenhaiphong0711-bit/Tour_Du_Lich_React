export {};
const responseHelper = require("../../helpers/response.helper");
const {
  cleanHtml
} = require("../../helpers/data.helper");
const tourHelper = require("../../helpers/tour.helper");
const Category = require("../../models/category.model");
const categoryHelper = require("../../helpers/category.helper");
const moment = require("moment");
const Tour = require("../../models/tour.model");

module.exports.list = async (req: TourRequest, res: TourResponse) => {
  const slug = req.params.slug;

  // Thông tin chi tiết danh mục
  const categoryDetail = await Category
    .findOne({
      deleted: false,
      status: "active",
      slug: slug
    })

  if(!categoryDetail || !(await categoryHelper.visibleIds())
    .includes(categoryDetail.id)) {
    responseHelper.redirect(req, res, "/");
    return;
  }
  categoryDetail.description = cleanHtml(categoryDetail.description);
  // Hết Thông tin chi tiết danh mục

  // Breadcrumb
  const breadcrumb: any[] = [];

  if(categoryDetail.parent) {
    const categoryParentList = await categoryHelper.getCategoryParent(categoryDetail.parent);
    for(const item of categoryParentList) {
      breadcrumb.push(item);
    }
  }

  breadcrumb.push({
    id: categoryDetail.id,
    name: categoryDetail.name,
    avatar: categoryDetail.avatar,
    slug: categoryDetail.slug,
  });
  // Hết Breadcrumb

  // Danh sách tour
  const categoryId = categoryDetail.id;
  const categoryChild = await categoryHelper.getCategoryChild(categoryId);
  const categoryChildId = categoryChild.map(item => item.id);

  const tourList = await Tour
    .find({
      ...await tourHelper.visibleFilter(),
      category: {
        $in: [
          categoryId,
          ...categoryChildId
        ]
      },
      deleted: false,
      status: "active"
    })
    .sort({
      position: "desc"
    })

  for(const item of tourList) {
    item.discount = item.priceAdult > 0 ? Math.max(0, Math.floor(((item.priceAdult - item
      .priceNewAdult) / item.priceAdult) * 100)) : 0;

    if(item.departureDate) {
      item.departureDateFormat = moment(item.departureDate)
        .format("DD/MM/YYYY");
    }
  }
  // Hết Danh sách tour

  responseHelper.page(req, res, "client/pages/tour-list", {
    pageTitle: "Danh sách tour",
    categoryDetail: categoryDetail,
    breadcrumb: breadcrumb,
    tourList: tourList
  });
}
