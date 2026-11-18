"use client";
import { useState } from "react";
import { uploadMedia, deleteMedia } from "@/app/(app)/media/actions";
import { Upload, Trash2, Loader2, ImageIcon, Music, Video, File } from "lucide-react";

type Media = {
  id: string;
  file_name: string;
  file_type: string;
  storage_path: string;
  file_size: number;
  created_at: string;
};

export default function MediaLibrary({ initialAssets }: { initialAssets: Media[] }) {
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      await uploadMedia(fd);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setUploading(false);
      e.target.value = ""; // Reset input
    }
  }

  async function handleDelete(id: string, path: string) {
    if (!confirm("Delete this file? It will break any scenes using it.")) return;
    setDeleting(id);
    try {
      await deleteMedia(id, path);
    } catch (err: any) {
      alert(err.message);
      setDeleting(null);
    }
  }

  function formatSize(bytes: number) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  function getIcon(type: string) {
    if (type === 'image') return <ImageIcon className="text-blue-500" size={24} />;
    if (type === 'audio') return <Music className="text-green-500" size={24} />;
    if (type === 'video') return <Video className="text-purple-500" size={24} />;
    return <File className="text-slate-500" size={24} />;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white p-8 text-center transition-colors hover:bg-slate-50">
        <input
          type="file"
          id="file-upload"
          className="hidden"
          onChange={handleUpload}
          disabled={uploading}
          accept="image/*,audio/*,video/*"
        />
        <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center gap-2">
          {uploading ? <Loader2 className="animate-spin text-slate-400" size={32} /> : <Upload className="text-slate-400" size={32} />}
          <span className="text-sm font-medium text-slate-700">
            {uploading ? "Uploading..." : "Click to upload media (Max 50MB)"}
          </span>
          <span className="text-xs text-slate-500">Images, Audio, or Video</span>
        </label>
      </div>

      {initialAssets.length === 0 ? (
        <div className="text-center text-slate-500 py-12">No media uploaded yet.</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {initialAssets.map((asset) => (
            <div key={asset.id} className="group relative flex flex-col items-center rounded-xl bg-white p-4 shadow-sm border border-slate-200">
              <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-slate-50">
                {getIcon(asset.file_type)}
              </div>
              <div className="w-full text-center">
                <div className="truncate text-sm font-medium text-slate-800" title={asset.file_name}>
                  {asset.file_name}
                </div>
                <div className="text-xs text-slate-500">{formatSize(asset.file_size)}</div>
              </div>
              <button
                onClick={() => handleDelete(asset.id, asset.storage_path)}
                disabled={deleting === asset.id}
                className="absolute right-2 top-2 rounded-md bg-white/80 p-1.5 text-slate-400 opacity-0 shadow-sm transition-opacity hover:text-red-600 group-hover:opacity-100"
              >
                {deleting === asset.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
