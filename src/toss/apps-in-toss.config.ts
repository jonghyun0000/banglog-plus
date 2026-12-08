import { defineConfig } from "@apps-in-toss/web-framework/config";

export default defineConfig({
  appName: "banglog-plus",
  webBundleDir: "dist",
  permissions: [
    { name: "clipboard", access: "write" },
    ...(process.env.BANGLOG_TOSS_VARIANT === "connected"
      ? ([
          { name: "photos", access: "read" },
          { name: "camera", access: "access" },
        ] as const)
      : []),
  ],
  navigationBar: {
    withBackButton: true,
    withHomeButton: false,
    theme: "light",
  },
  webView: {
    allowsBackForwardNavigationGestures: false,
    pullToRefreshEnabled: false,
  },
});
