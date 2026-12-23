import "server-only";

export const getApiBase = () => {
  if(process.env.BACKEND_SERVICE_URL) {
    return process.env.BACKEND_SERVICE_URL.replace(/\/$/, "") + "/api/v1";
  }
  return (process.env.API_INTERNAL_URL || "http://localhost:5000/api/v1").replace(/\/$/, "");
};
