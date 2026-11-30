export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

export const COST_PER_SECOND = 0.039; // observed HeyGen API cost, USD per second of video

export const CUES: { value: string; label: string }[] = [
  { value: "", label: "No cue" },
  { value: "xom_logo", label: "Show Xom logo" },
  { value: "vivez_anglais_logo", label: "Show Vivez l'Anglais (closing)" },
  ...Array.from({ length: 10 }, (_, i) => ({
    value: `xom_number_${String(i + 1).padStart(2, "0")}`,
    label: `Show number ${i + 1}`,
  })),
];

export interface SceneRow {
  id: string;
  position: number;
  title: string;
  narration: string;
  status: string; // pending | voiced | rendering | rendered | done | error
  error_message: string | null;
  videoUrl: string | null;
  mode: "avatar" | "board";
  cue: string | null;
  seconds: number;
  audioUrl: string | null;
  imageUrl: string | null;
}

export interface ProductionState {
  lesson: { id: string; title: string; description: string; target_duration: number; department: string };
  avatarConfigured: boolean;
  estimate: { words: number; minutes: number; state: "ok" | "short" | "long"; message: string };
  boardUrl: string | null;
  scenes: SceneRow[];
}
