import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const base = (process.env.API_INTERNAL_URL || "http://localhost:5000/api/v1").replace(/\/$/, "");
  const destination = `${base}/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;
  const headers = new Headers(request.headers);
  for(const name of ["host", "connection", "content-length", "transfer-encoding", "forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-port", "x-forwarded-proto"]) {
    headers.delete(name);
  }
  try {
    const options: RequestInit & { duplex?: "half" } = {
      method: request.method,
      headers,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)])
    };
    if(!["GET", "HEAD"].includes(request.method)) {
      options.body = request.body;
      options.duplex = "half";
    }
    const upstream = await fetch(destination, options);
    const responseHeaders = new Headers(upstream.headers);
    for(const name of ["connection", "content-length", "content-encoding", "transfer-encoding"]) {
      responseHeaders.delete(name);
    }
    responseHeaders.set("Cache-Control", "no-store");
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({
      code: "error",
      message: "Không kết nối được backend. Kiểm tra terminal BE, backend/.env và API_INTERNAL_URL trong frontend/.env.local. Backend cần chạy ở cổng 5000."
    }, { status: 502 });
  }
}
export { proxy as GET, proxy as POST, proxy as PATCH, proxy as PUT, proxy as DELETE, proxy as OPTIONS, proxy as HEAD };
