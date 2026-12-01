"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { AnalysisError, analyze } from "@/lib/roomtune/dsp";
import { BrowserMic, MicError, processingReport } from "@/lib/roomtune/recorder";
import { checkRecording } from "@/lib/roomtune/recordings";
import type { RoundFile } from "@/lib/roomtune/setup";

export const SPOTS = 3;
const SECONDS = 30;
const COUNT_IN = 3;

type Phase = { at: "idle" } | { at: "opening" } | { at: "count"; left: number } | { at: "rec"; secs: number; db: number } | { at: "analyzing" };

const MIC_ERRORS: Record<MicError["code"], string> = {
  blocked: "Microphone access is blocked for this site. In Safari, tap aA › Website Settings › Microphone › Allow, then try again.",
  "no-mic": "This device has no microphone Room Tuner can use.",
  unsupported: "This browser can't record here. Use Voice Memos and upload in step 3.",
  failed: "The microphone didn't start. Close other apps using it and try again, or use Voice Memos.",
};

/**
 * Records the spots of one round on this phone. Each take is analyzed
 * right away and kept (as numbers only) until it's saved as a round in step 3.
 */
export function Recorder({ takes, onTakes }: { takes: (RoundFile | null)[]; onTakes: (t: (RoundFile | null)[]) => void }) {
  const [phase, setPhase] = useState<Phase>({ at: "idle" });
  const [spot, setSpot] = useState(0);
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState<{ on: string[]; unknown: string[] } | null>(null);
  const live = useRef<{ mic: BrowserMic; tick: number; lock: WakeLockSentinel | null } | null>(null);

  const nextSpot = Array.from({ length: SPOTS }, (_, i) => i).find((i) => !takes[i]) ?? null;
  const busy = phase.at !== "idle";

  function release() {
    const l = live.current;
    if (!l) return;
    clearInterval(l.tick);
    l.lock?.release().catch(() => {});
    l.mic.close();
    live.current = null;
  }

  useEffect(() => release, []);

  async function record(i: number) {
    setError("");
    setNotes([]);
    setSpot(i);
    setPhase({ at: "opening" });
    let mic: BrowserMic;
    try {
      mic = await BrowserMic.open();
    } catch (err) {
      setError(MIC_ERRORS[err instanceof MicError ? err.code : "failed"]);
      setPhase({ at: "idle" });
      return;
    }
    setProcessing(processingReport(mic.settings));
    let lock: WakeLockSentinel | null = null;
    try {
      lock = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {}
    const startedAt = Date.now();
    let recording = false;
    const tick = window.setInterval(() => {
      const passed = (Date.now() - startedAt) / 1000;
      if (passed < COUNT_IN) return setPhase({ at: "count", left: Math.ceil(COUNT_IN - passed) });
      if (!recording) {
        recording = true;
        mic.start();
      }
      setPhase({ at: "rec", secs: Math.min(SECONDS, Math.floor(mic.seconds)), db: mic.level });
      if (mic.seconds >= SECONDS) finish(i);
    }, 200);
    live.current = { mic, tick, lock };
    setPhase({ at: "count", left: COUNT_IN });
  }

  function cancel() {
    release();
    setPhase({ at: "idle" });
  }

  function finish(i: number) {
    const l = live.current;
    if (!l) return;
    const x = l.mic.stop();
    const sr = l.mic.sampleRate;
    release();
    setPhase({ at: "analyzing" });
    const name = `Spot ${i + 1}`;
    setTimeout(() => {
      try {
        const { file, notes: n } = checkRecording(name, analyze(x, sr), "Recorded here");
        setNotes(n);
        if (file) onTakes(Array.from({ length: SPOTS }, (_, j) => (j === i ? file : (takes[j] ?? null))));
      } catch (err) {
        const code = err instanceof AnalysisError ? err.code : "";
        setNotes([
          code === "silent"
            ? `${name} is nearly silent. Check the speaker was playing and nothing covers the bottom of the phone.`
            : code === "too_short"
              ? `${name} stopped too soon to analyze. Record about 30 seconds.`
              : `${name} couldn't be analyzed. Record it again.`,
        ]);
      }
      setPhase({ at: "idle" });
    }, 30);
  }

  const recorded = takes.filter(Boolean).length;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="rt-record-here">
      <h3 id="rt-record-here" className="text-lg font-semibold">
        Record on this phone
      </h3>
      <p className="text-sm text-soft">
        Instead of Voice Memos, open this setup on Phone B and record each spot here. It saves the upload. It isn&apos;t more accurate: the iPhone mic still hears less deep bass than is really
        there.
      </p>

      <ol className="flex flex-col divide-y divide-line border-y border-line" aria-label="Spots recorded here">
        {Array.from({ length: SPOTS }, (_, i) => {
          const t = takes[i];
          return (
            <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <b>Spot {i + 1}</b> <span className="text-sm text-soft">{t ? `${t.seconds} s · ${t.keptPct}% used` : i === 0 ? "center" : i === 1 ? "left" : "right"}</span>
              </span>
              {t && (
                <button type="button" disabled={busy} onClick={() => record(i)} className="min-h-11 text-button focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50">
                  Record again
                </button>
              )}
            </li>
          );
        })}
      </ol>

      {phase.at === "idle" && nextSpot != null && (
        <div className="max-w-sm">
          <Button onClick={() => record(nextSpot)}>Record spot {nextSpot + 1}</Button>
        </div>
      )}
      {phase.at === "opening" && <p role="status">Starting the microphone…</p>}
      {(phase.at === "count" || phase.at === "rec") && (
        <div className="flex flex-col gap-2">
          <p role="status" aria-live="polite" className="text-lg tabular-nums">
            {phase.at === "count" ? `Step back. Recording spot ${spot + 1} in ${phase.left}…` : `Recording spot ${spot + 1}: ${phase.secs} of ${SECONDS} s`}
          </p>
          {phase.at === "rec" && (
            <p className="text-sm text-soft tabular-nums">
              Level {Math.round(phase.db)} dB
              {phase.db < -70 ? " · very quiet, is the noise playing?" : phase.db > -6 ? " · very loud, turn the speaker down" : ""}
            </p>
          )}
          <div className="max-w-sm">
            {phase.at === "rec" && phase.secs >= 10 ? (
              <Button variant="quiet" onClick={() => finish(spot)}>
                Stop and keep {phase.secs} s
              </Button>
            ) : (
              <Button variant="quiet" onClick={cancel}>
                Cancel
              </Button>
            )}
          </div>
        </div>
      )}
      {phase.at === "analyzing" && <p role="status">Analyzing spot {spot + 1}…</p>}

      {recorded > 0 && phase.at === "idle" && (
        <p role="status" className="text-sm">
          {recorded} of {SPOTS} spots recorded. {nextSpot == null ? "Save them as a round in step 3." : "Move the phone to the next spot, or save what you have in step 3."}
        </p>
      )}

      {processing && processing.on.length > 0 && (
        <Alert tone="info">
          <b>Safari kept {processing.on.join(" and ")} on.</b> That changes the recording, so results may be off. Use Voice Memos for this round if you can.
        </Alert>
      )}
      {processing && !processing.on.length && processing.unknown.length > 0 && (
        <p className="text-sm text-soft">Safari didn&apos;t confirm that {processing.unknown.join(", ")} {processing.unknown.length > 1 ? "are" : "is"} off.</p>
      )}
      {error && (
        <div role="alert" className="rounded-[var(--radius-control)] bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}
      {notes.length > 0 && (
        <div role="alert" className="flex flex-col gap-1 rounded-[var(--radius-control)] bg-red-50 px-4 py-3 text-sm text-red-800">
          {notes.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
    </section>
  );
}
