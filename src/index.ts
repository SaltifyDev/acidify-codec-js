import koffi from "koffi";
import { promisify } from 'node:util';

const os = process.platform;
const arch = process.arch;

const prefixForOs = os === "win32" ? "" : "lib";
const extForOs = os === "win32" ? ".dll" : os === "darwin" ? ".dylib" : ".so";

const importUriToPath = (importUri: string): string => {
  if (os === "win32") {
    // remove file:/// header
    return importUri.substring(8);
  } else {
    // remove file:// header
    return importUri.substring(7);
  }
};

const lib = koffi.load(
  importUriToPath(import.meta.resolve(`../lib/${os}-${arch}/${prefixForOs}LagrangeCodec${extForOs}`)),
);

const CbCodec = koffi.proto("cb_codec", "void", ["void *", "uint8_t *", "int"]);
const VideoInfo = koffi.struct("VideoInfo", {
  width: "int32_t",
  height: "int32_t",
  duration: "int64_t",
});

const audioToPcmNative = lib.func("audio_to_pcm", "int", ["uint8_t *", "int", koffi.pointer(CbCodec), "void *"]);
const silkDecodeNative = lib.func("silk_decode", "int", ["uint8_t *", "int", koffi.pointer(CbCodec), "void *"]);
const silkEncodeNative = lib.func("silk_encode", "int", ["uint8_t *", "int", koffi.pointer(CbCodec), "void *"]);
const videoFirstFrameNative = lib.func("video_first_frame", "int", [
  "uint8_t *",
  "int",
  koffi.out(koffi.pointer("uint8_t", 2)),
  koffi.out(koffi.pointer("int32_t")),
]);
const videoGetSizeNative = lib.func("video_get_size", "int", ["uint8_t *", "int", koffi.out(koffi.pointer(VideoInfo))]);
// const avFree = lib.func("void av_free(void *ptr)");

async function collectByCallback(
  invoke: (cb: (userdata: unknown, p: unknown, len: number) => void) => Promise<number>,
  apiName: string,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const ret = await invoke((_userdata, p, len) => {
    if (!p || len <= 0) {
      return;
    }
    const chunk = koffi.decode(p, "uint8_t", len) as Uint8Array;
    chunks.push(Buffer.from(chunk));
  });

  if (ret !== 0) {
    throw new Error(`${apiName} failed with code ${ret}`);
  }

  return chunks.length === 0 ? Buffer.alloc(0) : Buffer.concat(chunks);
}

export async function audioToPcm(audio: Buffer): Promise<Buffer> {
  return collectByCallback((cb) => (promisify(audioToPcmNative.async))(audio, audio.length, cb, null), "audio_to_pcm");
}

export async function silkDecode(silk: Buffer): Promise<Buffer> {
  return collectByCallback((cb) => (promisify(silkDecodeNative.async))(silk, silk.length, cb, null), "silk_decode");
}

export async function silkEncode(pcm: Buffer): Promise<Buffer> {
  return collectByCallback((cb) => (promisify(silkEncodeNative.async))(pcm, pcm.length, cb, null), "silk_encode");
}

export async function videoFirstFrame(video: Buffer): Promise<Buffer> {
  const out: [unknown] = [null];
  const outLen: [number] = [0];
  const ret = await promisify(videoFirstFrameNative.async)(video, video.length, out, outLen);

  if (ret !== 0) {
    throw new Error(`video_first_frame failed with code ${ret}`);
  }
  if (!out[0] || outLen[0] <= 0) {
    return Buffer.alloc(0);
  }

  const data = koffi.decode(out[0], "uint8_t", outLen[0]) as Uint8Array;
  return Buffer.from(data);
}

export async function videoGetSize(video: Buffer): Promise<{ width: number; height: number; duration: number }> {
  const info: { width?: number; height?: number; duration?: number | bigint } = {};
  const ret = await promisify(videoGetSizeNative.async)(video, video.length, info);

  if (ret !== 0) {
    throw new Error(`video_get_size failed with code ${ret}`);
  }

  return {
    width: info.width ?? 0,
    height: info.height ?? 0,
    duration: Number(info.duration ?? 0),
  };
}
