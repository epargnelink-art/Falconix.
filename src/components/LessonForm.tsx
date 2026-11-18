type Dept = { id: string; name: string };
type Lesson = {
  id?: string; department_id?: string; title?: string; description?: string; audience?: string;
  category?: string; level?: string; language?: string; target_duration?: number; status?: string;
};
const input = "mt-1 w-full rounded-lg border border-slate-300 p-2 text-slate-900";

export default function LessonForm({ action, departments, lesson }: {
  action: (fd: FormData) => Promise<void>; departments: Dept[]; lesson?: Lesson;
}) {
  return (
    <form action={action} className="max-w-2xl space-y-4 rounded-xl bg-white p-6 shadow-sm">
      {lesson?.id && <input type="hidden" name="id" value={lesson.id} />}
      <label className="block text-sm text-slate-600">Department
        <select name="department_id" defaultValue={lesson?.department_id} required className={input}>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <label className="block text-sm text-slate-600">Lesson title
        <input name="title" defaultValue={lesson?.title} required minLength={2} className={input} />
      </label>
      <label className="block text-sm text-slate-600">Description
        <textarea name="description" defaultValue={lesson?.description} rows={3} className={input} />
      </label>
      <label className="block text-sm text-slate-600">Target audience
        <input name="audience" defaultValue={lesson?.audience} className={input} />
      </label>
      <label className="block text-sm text-slate-600">Category
        <input name="category" defaultValue={lesson?.category} className={input} />
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm text-slate-600">Level
          <select name="level" defaultValue={lesson?.level ?? "beginner"} className={input}>
            {["beginner", "elementary", "intermediate", "upper-intermediate", "advanced"].map((l) =>
              <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label className="block text-sm text-slate-600">Language
          <select name="language" defaultValue={lesson?.language ?? "bilingual"} className={input}>
            <option value="english">English</option>
            <option value="french">French</option>
            <option value="bilingual">Bilingual FR/EN</option>
          </select>
        </label>
        <label className="block text-sm text-slate-600">Duration (min)
          <input type="number" name="target_duration" min={1} max={60}
            defaultValue={lesson?.target_duration ?? 10} className={input} />
        </label>
      </div>
      <label className="block text-sm text-slate-600">Status
        <select name="status" defaultValue={lesson?.status ?? "draft"} className={input}>
          {["draft", "ready", "processing", "completed", "failed"].map((s) =>
            <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <button className="rounded-lg bg-slate-900 px-4 py-2 font-medium text-white">
        {lesson?.id ? "Save changes" : "Create lesson"}
      </button>
    </form>
  );
}
