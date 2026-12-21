# Shadow Box

A boxing game you play with your whole body through a webcam, or with the keyboard and touch buttons. Fight a computer boxer over 3 rounds of 60 seconds; the mirror box in the bottom-right corner shows a red zone where each punch will land.

The whole game is one file, `index.html`, with no build step. Open it in Chrome or Edge, or host it on any https site (camera access needs https). Body tracking uses MediaPipe Pose Landmarker (lite, tasks-vision 0.10.14), downloaded from cdn.jsdelivr.net and storage.googleapis.com on first launch; video never leaves the player's computer.

## Deploy

This folder deploys to Vercel as a static site: `vercel.json` only adds headers that allow the camera and full screen.

## Controls

| Move | Camera | Keyboard |
| --- | --- | --- |
| Jab / Cross | Punch straight with left / right hand | J / K |
| Hook | Swing a hand sideways | U |
| Uppercut | Punch upward from below your chin | I |
| Body shot | Duck, then punch | Hold ↓, then punch |
| Block | Both hands up at your face | Space (hold) |
| Slip | Lean your head left or right | ← / → |
| Duck | Drop your head quickly | ↓ |
| Lean back | Step back from the camera | ↑ |
| Move around the ring | Step left or right | A / D |
| Pause | | P or Esc |
