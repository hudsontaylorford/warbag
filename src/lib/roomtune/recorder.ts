/**
 * Records the phone's own mic on Room Tuner's page, in the browser. Asks
 * Safari to turn off voice processing and reports what it actually did.
 * Samples stay in memory on the device: only the analysis is saved.
 *
 * This is a convenience (no Voice Memos, no AirDrop), not an accuracy
 * upgrade: a web page can't pick iOS's measurement mode, so the iPhone
 * mic's own bass filter still applies (docs/ROOMTUNE.md).
 */
import { audioContext } from "./recordings";

export const PROCESSING = ["echoCancellation", "noiseSuppression", "autoGainControl"] as const;
type Processing = (typeof PROCESSING)[number];
const NAMES: Record<Processing, string> = { echoCancellation: "echo cancellation", noiseSuppression: "noise suppression", autoGainControl: "auto gain" };

/** What the browser says it did with each kind of voice processing we asked it to turn off. */
export function processingReport(settings: Partial<Record<Processing, unknown>>): { on: string[]; unknown: string[] } {
  const on: string[] = [];
  const unknown: string[] = [];
  for (const k of PROCESSING) {
    if (settings[k] === true) on.push(NAMES[k]);
    else if (settings[k] !== false) unknown.push(NAMES[k]);
  }
  return { on, unknown };
}

/** Joins captured blocks into one buffer. */
export function joinBlocks(blocks: Float32Array[]): Float32Array {
  const out = new Float32Array(blocks.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of blocks) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}

export class MicError extends Error {
  constructor(public code: "blocked" | "no-mic" | "unsupported" | "failed") {
    super(code);
  }
}

const BLOCK = 4096;
const WORKLET = `class C extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(${BLOCK});this.n=0}process(i){const c=i[0]&&i[0][0];if(c){for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===${BLOCK}){this.port.postMessage(this.b,[this.b.buffer]);this.b=new Float32Array(${BLOCK});this.n=0}}}return true}}registerProcessor("roomtune-capture",C)`;
let workletReady: Promise<void> | null = null;

/**
 * An open mic. Blocks arrive from the moment it opens, but are kept only
 * between `start()` and `stop()`, so a countdown doesn't end up in the take.
 */
export class BrowserMic {
  private blocks: Float32Array[] | null = null;
  private lastDb = -120;
  private constructor(
    private stream: MediaStream,
    private nodes: AudioNode[],
    readonly sampleRate: number,
    readonly settings: MediaTrackSettings,
  ) {}

  /** Call from a tap: it also wakes the audio context. */
  static async open(): Promise<BrowserMic> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) throw new MicError("unsupported");
    const c = audioContext();
    const resumed = c.resume().catch(() => {});
    try {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "play-and-record";
    } catch {}
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      });
    } catch (err) {
      const name = (err as { name?: string })?.name;
      throw new MicError(name === "NotAllowedError" || name === "SecurityError" ? "blocked" : name === "NotFoundError" ? "no-mic" : "failed");
    }
    await resumed;
    const track = stream.getAudioTracks()[0];
    const settings = track?.getSettings?.() ?? {};
    const src = c.createMediaStreamSource(stream);
    const mute = c.createGain();
    mute.gain.value = 0;
    mute.connect(c.destination);
    let mic: BrowserMic;
    try {
      if (c.audioWorklet) {
        if (!workletReady) {
          const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
          workletReady = c.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
          workletReady.catch(() => (workletReady = null));
        }
        await workletReady;
        const node = new AudioWorkletNode(c, "roomtune-capture", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit" });
        mic = new BrowserMic(stream, [src, node, mute], c.sampleRate, settings);
        node.port.onmessage = (e: MessageEvent<Float32Array>) => mic.take(e.data);
        src.connect(node).connect(mute);
      } else {
        // Older browsers without AudioWorklet.
        const node = c.createScriptProcessor(BLOCK, 1, 1);
        mic = new BrowserMic(stream, [src, node, mute], c.sampleRate, settings);
        node.onaudioprocess = (e) => mic.take(new Float32Array(e.inputBuffer.getChannelData(0)));
        src.connect(node).connect(mute);
      }
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      throw new MicError("failed");
    }
    return mic;
  }

  private take(block: Float32Array) {
    let s = 0;
    for (let i = 0; i < block.length; i++) s += block[i] * block[i];
    this.lastDb = 10 * Math.log10(s / block.length + 1e-12);
    this.blocks?.push(block);
  }

  /** Level of the latest block, in dBFS. */
  get level(): number {
    return this.lastDb;
  }

  /** Seconds kept since `start()`. */
  get seconds(): number {
    return this.blocks ? (this.blocks.length * BLOCK) / this.sampleRate : 0;
  }

  start() {
    this.blocks = [];
  }

  stop(): Float32Array {
    const x = joinBlocks(this.blocks ?? []);
    this.blocks = null;
    return x;
  }

  /** Releases the mic (the browser's recording indicator goes away). */
  close() {
    this.blocks = null;
    for (const n of this.nodes) {
      try {
        n.disconnect();
      } catch {}
    }
    this.stream.getTracks().forEach((t) => t.stop());
  }
}
