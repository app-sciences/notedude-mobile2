// Where the sign-in page sends the person back (spec §3.5). The sign-in sheet usually catches the
// address before it gets here; on Android and the web preview the app opens it, so close the
// sign-in window (web) and go home.
import { Redirect } from "expo-router";
import * as WebBrowser from "expo-web-browser";

WebBrowser.maybeCompleteAuthSession();

export default function SignInReturn() {
  return <Redirect href="/" />;
}
