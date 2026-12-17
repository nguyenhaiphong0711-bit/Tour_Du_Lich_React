import { notFound, redirect } from "next/navigation";
import { serverApi } from "@/lib/api-server";
import { money } from "@/components/tours";
import Breadcrumbs from "@/components/breadcrumbs";
import TourGallery from "@/components/tour-gallery";
import BookingForm from "@/components/booking-form";

export default async function TourDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await serverApi(`/tour/detail/${encodeURIComponent(slug)}`);
  if(result.redirect) {
    redirect(result.redirect);
  }
  const tour = result.data?.tourDetail;
  if(!tour) {
    notFound();
  }
  return <><Breadcrumbs items={result.data?.breadcrumb} /><h1>{tour.name}</h1><div className="detail"><section>
    <TourGallery name={tour.name} images={tour.images?.length ? tour.images : [tour.avatar || ""]} />
    <div className="panel"><p className="price">{money(tour.priceNewAdult)} <small>/ người lớn</small></p>
      <p>Khởi hành: {tour.departureDateFormat}</p><p>{tour.time} · {tour.vehicle}</p>
      <h2>Thông tin hành trình</h2><div className="html" dangerouslySetInnerHTML={{ __html: tour.information || "" }} />
      <h2>Lịch trình</h2>{tour.schedules?.map((schedule, index) => <details key={index} open={index === 0}><summary>{schedule.title}</summary><div className="html" dangerouslySetInnerHTML={{ __html: schedule.description }} /></details>)}
    </div></section><aside><BookingForm tour={tour} /></aside></div></>;
}
