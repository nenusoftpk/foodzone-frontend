export const ENV = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "Restaurant POS",
  mode: process.env.NEXT_PUBLIC_DATA_MODE || "local",
  enableDemo: process.env.NEXT_PUBLIC_ENABLE_DEMO !== "false",
  enableOffline: process.env.NEXT_PUBLIC_ENABLE_OFFLINE !== "false",
  apiUrl: process.env.NEXT_PUBLIC_API_URL || "",
  demoVideoUrl: process.env.NEXT_PUBLIC_DEMO_VIDEO_URL || "",
};
