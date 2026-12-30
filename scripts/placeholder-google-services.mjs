// Writes a stand-in google-services.json when the real one isn't in the repository, so the Android app
// still compiles (spec §6.2). An app built with it can't sign in.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = "google-services.json";
if (existsSync(file)) {
  console.log("real");
} else {
  const { package: packageName } = JSON.parse(readFileSync("app.json", "utf8")).expo.android;
  writeFileSync(
    file,
    JSON.stringify({
      project_info: { project_number: "000000000000", project_id: "stand-in" },
      client: [
        {
          client_info: {
            mobilesdk_app_id: "1:000000000000:android:0000000000000000",
            android_client_info: { package_name: packageName },
          },
          oauth_client: [],
          api_key: [{ current_key: "stand-in" }],
          services: { appinvite_service: { other_platform_oauth_client: [] } },
        },
      ],
      configuration_version: "1",
    }),
  );
  console.log("stand-in");
}
