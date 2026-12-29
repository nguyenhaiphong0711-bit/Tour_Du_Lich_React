import TicketLookup from "@/components/ticket-lookup";

export default async function TicketPage({
  params
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <TicketLookup token={token} />;
}
