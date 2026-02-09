import * as codec from "../dist/index.mjs";
import fs from "node:fs";

const os = process.platform;
const importUriToPath = (importUri: string): string => {
  if (os === "win32") {
    // remove file:/// header
    return importUri.substring(8);
  } else {
    // remove file:// header
    return importUri.substring(7);
  }
};

const audioFile = fs.readFileSync(importUriToPath(import.meta.resolve("./resources/audio/test.mp3")));
const pcm = await codec.audioToPcm(audioFile);
console.log("Size of PCM:", pcm.length);
const silk = await codec.silkEncode(pcm);
console.log("Size of SILK:", silk.length);

const videoFile = fs.readFileSync(importUriToPath(import.meta.resolve("./resources/video/test.mp4")));
const videoInfo = await codec.videoGetSize(videoFile);
console.log("Video Info:", videoInfo);
const videoFirstFrame = await codec.videoFirstFrame(videoFile);
console.log("Size of Video First Frame:", videoFirstFrame.length);
