# AyuSphere for Android

The Android app opens the AyuSphere web service on its published HTTPS origin. The native **Phone & contacts** panel works offline and before sign-in. It offers India's 112 emergency dialer shortcut and private local contact shortcuts. Every call opens the device dialer for the user to confirm. The app never automatically places a call or dispatches an ambulance.

Offline contacts can be added, edited, removed and cleared on-device. Their names and phone numbers stay in the application's private storage, are excluded from backup, and are separate from the user's server account. Clearing Android app storage or uninstalling removes them. The app never reads the system contacts, tracks location in the background or requests permission to place calls. Foreground location is requested only when the published web origin asks for it; users can allow approximate location or decline.

## Build and test

Use a JDK compatible with Gradle 8.14.3 (Java 17 or 21 are suitable), Android SDK Platform 36 and Build Tools 36.0.0. Set `ANDROID_HOME` to the SDK directory or set `sdk.dir` in a local, untracked `local.properties`. From this directory run:

```sh
./gradlew testDebugUnitTest lintRelease assembleDebug bundleRelease
```

The installable test APK is `app/build/outputs/apk/debug/app-debug.apk`. Use `adb install -r app/build/outputs/apk/debug/app-debug.apk` on a test device. The release AAB is `app/build/outputs/bundle/release/app-release.aab`. The default command deliberately builds the release bundle unsigned. For the upload, open this project in Android Studio, choose **Build → Generate Signed Bundle / APK → Android App Bundle**, and sign the release with the publisher's securely backed-up upload key. Keep keys and passwords outside the repository.

The application ID is `io.github.ayush13harsh.ayusphere`. Confirm it is available for your own Play Console listing before the first upload. The first release uses version code 1; increment it for every subsequent Play upload. The app requires Android 8.0 or newer and targets Android 16 (API 36). Web features require a compatible, updated Android System WebView and internet connectivity. Changes to the native app, publisher origin, permissions or offline functionality require a new signed Play release. Server-side and web updates continue on the same origin.

## Play Console handoff

Use the publisher's verified Play developer account. Check the [account type requirements](https://support.google.com/googleplay/android-developer/answer/13634885) for health apps before creating the listing. Enroll in [Play App Signing](https://developer.android.com/studio/publish/app-signing), upload the signed AAB to internal testing, and run the pre-launch report on the exact store candidate. Supply the reviewer with a working disposable account and a documented OTP/access path without any real personal health data.

Complete the Health apps declaration, Data safety, content rating, target audience, store screenshots, listing and review-access forms using the actual production behavior and configured providers. List the public [privacy policy](https://ayu-sphere-jade.vercel.app/privacy) and [account deletion resource](https://ayu-sphere-jade.vercel.app/delete-account). Verify web sign-in, deletion, optional integrations and the offline dialer before promoting a build. Include required medical functionality disclosures that accurately describe the product; this app is not a substitute for professional care or emergency response. Confirm any testing requirement shown in the publisher's Play Console.

- [Health content and services policy](https://support.google.com/googleplay/android-developer/answer/16679511)
- [Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291)
- [Google Play target SDK requirements](https://developer.android.com/google/play/requirements/target-sdk)
