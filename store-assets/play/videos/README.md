# Declaration videos

Screen recordings that Google Play requires for the **Sensitive app permissions**
declarations. Both must be uploaded to YouTube and linked from the two
declaration forms in Play Console.

- **Visibility: Unlisted.** They must be reachable by the reviewer, but they are
  not marketing material.
- **Do not delete or replace** a video while its declaration is active — the
  link is what the reviewer opens, and a dead link fails the review.
- The MP4s are gitignored; this README is the record of what they are and what
  was uploaded.

---

## 1. `video-a-background-location.mp4` (24s)

**Uploads to:** App content → Sensitive app permissions → Location permissions →
Video instructions.

**YouTube title**

```
SafePass — live journey monitoring with background location
```

**YouTube description**

```
Demonstrates how the SafePass Android app uses background location, for the
Google Play location permissions declaration.

The recording shows, in order:
1. A journey being registered in the app.
2. The in-app disclosure that appears before any system permission prompt,
   explaining that precise location is shared with the SafePass officer
   watching the journey and that reporting continues in the background until
   the traveller confirms safe arrival.
3. The Android location permission screen, granting "Allow all the time".
4. The journey starting, and the app being sent to the background.
5. The notification shade, showing SafePass's ongoing "Journey Active —
   Monitoring your journey…" foreground-service notification.

Location is used only while a monitored journey is active. Background
reporting stops when the traveller confirms safe arrival or monitoring ends.

SafePass Technologies Ltd
https://safepass-tech.com
```

---

## 2. `video-b-microphone.mp4` (28s)

**Uploads to:** App content → Sensitive app permissions → Foreground service
permissions → Microphone → *Background audio input* → Video link.

**YouTube title**

```
SafePass — emergency audio recording that continues in the background
```

**YouTube description**

```
Demonstrates how the SafePass Android app uses the microphone foreground
service, for the Google Play foreground-service permissions declaration.

The recording shows, in order:
1. An active, monitored journey.
2. The emergency control being held (a deliberate long press, with a visible
   countdown and a Cancel button, so it cannot fire by accident).
3. The emergency triggering, with the in-app alert stating that officers have
   been alerted.
4. The app being sent to the background while the emergency is running.
5. The notification shade, showing both the emergency notification and
   SafePass's ongoing foreground-service notification — evidence that the
   service and its audio capture survive without the app on screen.
6. Returning to the app with the emergency still active.

Audio recording starts only after the traveller triggers the panic control, and
the app describes it and asks for consent during profile setup.

SafePass Technologies Ltd
https://safepass-tech.com
```

---

## Re-capturing

Both are real screen recordings of a release build against the production API on
a 1080×1920 emulator, captured with `adb shell screenrecord`. Re-record rather
than editing if any on-screen copy changes — the reviewer reads that copy.

Recapture Video B whenever the emergency wording changes; Video A whenever the
disclosure or the foreground-service notification text changes.
