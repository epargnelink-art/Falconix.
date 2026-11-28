export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

export interface SceneRow {
  id: string;
  position: number;
  title: string;
  narration: string;
  status: string; // pending | voiced | rendering | rendered | done | error
  error_message: string | null;
  videoUrl: string | null;
}

export interface ProductionState {
  lesson: { id: string; title: string; description: string; target_duration: number; department: string };
  avatarConfigured: boolean;
  estimate: { words: number; minutes: number; state: "ok" | "short" | "long"; message: string };
  scenes: SceneRow[];
}
