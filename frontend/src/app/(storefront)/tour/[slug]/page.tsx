import { notFound, redirect } from "next/navigation";
import { serverApi } from "@/lib/api-server";
import { money } from "@/components/tours";
import Breadcrumbs from "@/components/breadcrumbs";
import TourGallery from "@/components/tour-gallery";
import TourInformation from "@/components/tour-information";
import TourActions from "@/components/tour-actions";
import TourMap from "@/components/tour-map";
import BookingForm from "@/components/booking-form";
import CustomerReviews from "@/components/customer-reviews";
import VerifiedTourReviews from "@/components/verified-tour-reviews";

export default async function TourDetail({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const result = await serverApi(`/tour/detail/${encodeURIComponent(slug)}`);
  if (result.redirect) {
    redirect(result.redirect);
  }
  const tour = result.data?.tourDetail;
  if (!tour) {
    notFound();
  }
  return (
    <main>
      <Breadcrumbs items={result.data?.breadcrumb} />
      <div className="section-10">
        <div className="container">
          <div className="inner-wrap">
            <section className="inner-left">
              <TourGallery
                name={tour.name}
                images={tour.images?.length ? tour.images : [tour.avatar || ""]}
              />
              <TourActions
                id={tour.id}
                recordView
              />
              <TourInformation html={tour.information || ""} />
              <TourMap stops={tour.stops || []} />
              <div className="box-tour-schedule">
                <div className="inner-title-main">Lịch Trình Tour</div>
                <div className="inner-list">
                  {tour.schedules?.map((schedule, index) => (
                    <div
                      className="inner-item"
                      key={index}
                    >
                      <div className="inner-title">{schedule.title}</div>
                      <div
                        className="inner-content html"
                        dangerouslySetInnerHTML={{
                          __html: schedule.description
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
              <VerifiedTourReviews slug={slug} />
              <CustomerReviews
                type="tour"
                slug={slug}
              />
            </section>
            <aside className="inner-right">
              <BookingForm tour={tour} />
            </aside>
          </div>
        </div>
      </div>
    </main>
  );
}
