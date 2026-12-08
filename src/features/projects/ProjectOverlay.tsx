"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Boxes,
  Dices,
  Download,
  Eye,
  EyeOff,
  FileUp,
  FolderArchive,
  FolderOpen,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import {
  EXAMPLE_PRESETS,
  importFileToTownDocument,
  isProjectFileName,
  isSpatialDocument,
  SPATIAL_STYLES,
  MinecraftVersion,
  RoofStyle,
  SeasonMode,
  SUPPORTED_MC_VERSIONS,
  TownDocument,
} from "@/engine";
import { pickAnyFile, readProjectFile, type ProjectFileHandle } from "@/platform/files/localProjectFiles";
import { defaultTownRepository } from "@/platform/persistence/townRepository";
import { useEditorStore } from "@/features/editor/store/editorStore";
import type { ProjectOverlayTab } from "@/features/editor/store/types";
import { adoptDroppedProject, adoptOpenedProject, downloadProject, useProjectFileStore } from "./projectFileStore";
import { showInEditor } from "./projectFileEditorActions";
import { listProjectStyles } from "@/features/editor/styleOptions";

const TABS: Array<{ id: ProjectOverlayTab; label: string }> = [
  { id: "new", label: "新建" },
  { id: "open", label: "開啟" },
  { id: "recent", label: "最近" },
  { id: "settings", label: "專案設定" },
];

const ROOF_STYLES: Array<{ id: RoofStyle | "auto"; label: string }> = [
  { id: "auto", label: "自動" },
  { id: "gable", label: "雙坡" },
  { id: "hipped", label: "廡殿" },
  { id: "stepped_gable", label: "階梯" },
  { id: "spire", label: "尖頂" },
  { id: "flat_parapet", label: "平頂" },
  { id: "east_asian_upturned", label: "飛簷" },
  { id: "dome", label: "穹頂" },
];

const SEASONS: Array<{ id: SeasonMode; label: string }> = [
  { id: "spring", label: "春" },
  { id: "summer", label: "夏" },
  { id: "autumn", label: "秋" },
  { id: "winter", label: "冬" },
];

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "剛剛";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分鐘前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小時前`;
  return new Date(ts).toLocaleDateString();
}

const chip = (active: boolean) =>
  `rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
    active ? "bg-[#3b7a42] text-white" : "bg-black/[0.05] text-[#1f2937] hover:bg-black/[0.09]"
  }`;

/** Saves a document the editor has just created and shows it (URL ?town=id). */
async function adoptCurrentDoc(): Promise<void> {
  const doc = useEditorStore.getState().doc;
  await defaultTownRepository.saveTown(doc);
  showInEditor(doc);
}

interface ProjectOverlayProps {
  tab: ProjectOverlayTab;
  onChangeTab: (tab: ProjectOverlayTab) => void;
  onClose: () => void;
  onUploadResourcePack: (bytes: Uint8Array) => void;
}

/**
 * Project management as a translucent overlay on top of the editor
 * (replaces the old separate project page): new, open, recent, settings.
 */
export function ProjectOverlay({ tab, onChangeTab, onClose, onUploadResourcePack }: ProjectOverlayProps) {
  const doc = useEditorStore((s) => s.doc);
  const initEditor = useEditorStore((s) => s.initEditor);

  const run = useCallback(
    async (fn: () => Promise<void>) => {
      await fn();
      onClose();
    },
    [onClose]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div
      className="absolute inset-0 z-[70] flex items-center justify-center bg-white/25 p-4 backdrop-blur-[2px]"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="專案"
        className="vs-glass flex max-h-[min(640px,90%)] w-full max-w-2xl flex-col overflow-hidden !bg-white/80"
      >
        <div className="flex items-center justify-between border-b border-black/10 px-4 pt-3">
          <div className="flex gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={`border-b-2 px-3 pb-2.5 pt-1 text-sm font-bold cursor-pointer ${
                  tab === t.id
                    ? "border-[#3b7a42] text-[#111827]"
                    : "border-transparent text-[#6b7280] hover:text-[#111827]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            title="關閉 (Esc)"
            onClick={onClose}
            className="mb-2 rounded-md p-1 text-[#6b7280] hover:bg-black/[0.06] hover:text-[#111827] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 text-sm">
          {tab === "new" && (
            <NewTab
              onBlank={(mc) => void run(async () => {
                await initEditor({ mcVersion: mc });
                await adoptCurrentDoc();
              })}
              onTemplate={(slug, mc) => void run(async () => {
                await initEditor({ exampleSlug: slug, mcVersion: mc });
                await adoptCurrentDoc();
              })}
            />
          )}
          {tab === "open" && <OpenTab onOpened={onClose} />}
          {tab === "recent" && <RecentTab currentId={doc.id} onOpened={onClose} />}
          {tab === "settings" && <SettingsTab onUploadResourcePack={onUploadResourcePack} />}
        </div>
      </div>
    </div>
  );
}

function NewTab({
  onBlank,
  onTemplate,
}: {
  onBlank: (mc: MinecraftVersion) => void;
  onTemplate: (slug: string, mc: MinecraftVersion) => void;
}) {
  const [mc, setMc] = useState<MinecraftVersion>("1.21.4");
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 text-xs font-bold text-[#6b7280]">Minecraft 版本</div>
        <div className="flex flex-wrap gap-1.5">
          {SUPPORTED_MC_VERSIONS.map((v) => (
            <button key={v} type="button" onClick={() => setMc(v)} className={chip(mc === v)}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => onBlank(mc)}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3b7a42] py-2.5 font-bold text-white hover:bg-[#316837] cursor-pointer"
      >
        <Boxes className="h-4 w-4" /> 空白專案
      </button>
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-[#6b7280]">
          <span>從範本開始</span>
          <Link href="/examples" className="font-semibold text-[#2f6b36] hover:underline">
            瀏覽範例 →
          </Link>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {EXAMPLE_PRESETS.map((ex) => (
            <button
              key={ex.slug}
              type="button"
              onClick={() => onTemplate(ex.slug, mc)}
              className="rounded-xl border border-black/10 bg-white/60 p-3 text-left hover:border-[#3b7a42] hover:bg-white cursor-pointer"
            >
              <div className="text-[10px] font-bold text-[#2f6b36]">{ex.styleLabel}</div>
              <div className="mt-0.5 font-bold text-[#111827]">{ex.title}</div>
              <div className="mt-0.5 line-clamp-2 text-[11px] text-[#6b7280]">{ex.subtitle}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function OpenTab({ onOpened }: { onOpened: () => void }) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileBusy = useProjectFileStore((s) => s.busy);

  const openFile = async (file: File, handle: ProjectFileHandle | null) => {
    setError(null);
    setImporting(true);
    try {
      let doc: TownDocument;
      if (isProjectFileName(file.name)) {
        doc = await adoptOpenedProject(await readProjectFile(file, handle));
      } else {
        doc = importFileToTownDocument(file.name, new Uint8Array(await file.arrayBuffer()));
        await defaultTownRepository.saveTown(doc);
      }
      showInEditor(doc);
      onOpened();
    } catch (err) {
      setError(err instanceof Error ? err.message : "無法開啟這個檔案。");
    } finally {
      setImporting(false);
    }
  };

  const pick = async () => {
    try {
      const picked = await pickAnyFile(
        {
          "application/x-voxelsmith-project": [".voxelsmith"],
          "application/octet-stream": [".schem", ".litematic", ".nbt"],
          "application/json": [".json"],
        },
        ".voxelsmith,.json,.schem,.litematic,.nbt"
      );
      if (picked) await openFile(picked.file, picked.handle);
    } catch (err) {
      setError(err instanceof Error ? err.message : "無法開啟這個檔案。");
    }
  };

  const drop = async (dt: DataTransfer) => {
    const first = dt.files?.[0];
    if (!first) return;
    if (isProjectFileName(first.name)) {
      const doc = await adoptDroppedProject(dt);
      if (doc) {
        showInEditor(doc);
        onOpened();
      }
      return;
    }
    await openFile(first, null);
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={fileBusy || importing}
        onClick={() => void pick()}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragging(false);
          void drop(e.dataTransfer);
        }}
        className={`flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center cursor-pointer disabled:opacity-60 ${
          dragging ? "border-[#3b7a42] bg-[#3b7a42]/10" : "border-black/15 bg-white/50 hover:border-[#3b7a42]"
        }`}
      >
        <FileUp className="mb-2 h-7 w-7 text-[#2f6b36]" />
        <span className="font-bold text-[#111827]">{importing ? "開啟中…" : "拖放檔案到這裡，或點擊選擇"}</span>
        <span className="mt-1 text-xs text-[#6b7280]">
          .voxelsmith 專案檔，或匯入 .schem／.litematic／.nbt
        </span>
      </button>
      <p className="text-xs text-[#6b7280]">
        <FolderOpen className="mr-1 inline h-3.5 w-3.5" />
        也可以直接把 .voxelsmith 檔拖到編輯器任何位置開啟。
      </p>
      {error && (
        <div className="rounded-lg border border-[#ef4444]/40 bg-[#fee2e2] px-3 py-2 text-xs font-semibold text-[#991b1b]">
          {error}
        </div>
      )}
    </div>
  );
}

function RecentTab({ currentId, onOpened }: { currentId: string; onOpened: () => void }) {
  const [towns, setTowns] = useState<TownDocument[] | null>(null);
  const confirmRef = useRef<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const list = await defaultTownRepository.listTowns();
    setTowns([...list].sort((a, b) => b.updatedAt - a.updatedAt));
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const open = async (id: string) => {
    const doc = await defaultTownRepository.loadTown(id);
    if (!doc) return;
    showInEditor(doc);
    onOpened();
  };

  const remove = async (id: string) => {
    if (confirmRef.current !== id) {
      confirmRef.current = id;
      setConfirmId(id);
      return;
    }
    confirmRef.current = null;
    setConfirmId(null);
    await defaultTownRepository.deleteTown(id);
    await refresh();
  };

  if (!towns) return <p className="text-xs text-[#6b7280]">讀取中…</p>;
  if (towns.length === 0)
    return <p className="py-6 text-center text-xs text-[#6b7280]">還沒有儲存的專案。到「新建」開始一個吧。</p>;

  return (
    <ul className="space-y-1.5">
      {towns.map((t) => {
        const current = t.id === currentId;
        return (
          <li
            key={t.id}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
              current ? "border-[#3b7a42]/50 bg-[#3b7a42]/10" : "border-black/10 bg-white/60"
            }`}
          >
            <button
              type="button"
              onClick={() => void open(t.id)}
              className="min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="truncate font-bold text-[#111827]">
                {t.name}
                {current && <span className="ml-1.5 text-[10px] font-semibold text-[#2f6b36]">目前</span>}
              </div>
              <div className="text-[11px] text-[#6b7280]">
                {Object.keys(t.cells).length} 格 · MC {t.minecraftVersion ?? "1.21.4"} · {formatRelativeTime(t.updatedAt)}
              </div>
            </button>
            <button
              type="button"
              title="下載 .voxelsmith 專案檔"
              onClick={() => void downloadProject(t)}
              className="rounded-md p-1.5 text-[#6b7280] hover:bg-black/[0.06] hover:text-[#111827] cursor-pointer"
            >
              <Download className="h-4 w-4" />
            </button>
            {!current && (
              <button
                type="button"
                title={confirmId === t.id ? "再按一次確認刪除" : "刪除"}
                onClick={() => void remove(t.id)}
                className={`rounded-md p-1.5 text-xs font-semibold cursor-pointer ${
                  confirmId === t.id
                    ? "bg-[#fee2e2] text-[#b91c1c]"
                    : "text-[#6b7280] hover:bg-[#fee2e2] hover:text-[#b91c1c]"
                }`}
              >
                {confirmId === t.id ? "確認刪除" : <Trash2 className="h-4 w-4" />}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function SettingsTab({ onUploadResourcePack }: { onUploadResourcePack: (bytes: Uint8Array) => void }) {
  const doc = useEditorStore((s) => s.doc);
  const layers = useEditorStore((s) => s.layers);
  const resourcePackStatus = useEditorStore((s) => s.resourcePackStatus);
  const { setMinecraftVersion, setRoofStyle, setSeason, rerollSeed, toggleLayer, renameTown, setProjectStyle } =
    useEditorStore.getState();
  const zipRef = useRef<HTMLInputElement>(null);
  const mc = doc.minecraftVersion ?? "1.21.4";
  const spatial = isSpatialDocument(doc);
  const spatialStyleIds = SPATIAL_STYLES.map((st) => st.id);
  // Spatial documents read "none" / unknown ids as the default massing model (first entry).
  const currentStyle = spatial
    ? spatialStyleIds.includes(doc.styleId) ? doc.styleId : spatialStyleIds[0]
    : doc.styleId ?? "none";

  const texLabel = resourcePackStatus.loading
    ? "讀取材質中…"
    : resourcePackStatus.source === "zip"
    ? `自訂材質包（${resourcePackStatus.loadedCount}）`
    : resourcePackStatus.source === "cdn"
    ? `原版材質（${resourcePackStatus.loadedCount}）`
    : "內建材質";

  const row = "grid grid-cols-[96px_1fr] items-start gap-3";
  const label = "pt-1.5 text-xs font-bold text-[#6b7280]";

  return (
    <div className="space-y-4">
      <div className={row}>
        <span className={label}>名稱</span>
        <input
          type="text"
          value={doc.name}
          onChange={(e) => renameTown(e.target.value)}
          className="rounded-lg border border-black/10 bg-white/70 px-2.5 py-1.5 font-semibold text-[#111827] outline-none focus:border-[#3b7a42]"
        />
      </div>
      <div className={row}>
        <span className={label}>MC 版本</span>
        <div className="flex flex-wrap gap-1.5">
          {SUPPORTED_MC_VERSIONS.map((v) => (
            <button key={v} type="button" onClick={() => setMinecraftVersion(v)} className={chip(mc === v)}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className={row}>
        <span className={label}>材質包</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#1f2937]">{texLabel}</span>
          <input
            ref={zipRef}
            type="file"
            accept=".zip,.jar"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              onUploadResourcePack(new Uint8Array(await file.arrayBuffer()));
              e.target.value = "";
            }}
          />
          <button type="button" onClick={() => zipRef.current?.click()} className={`${chip(false)} flex items-center gap-1`}>
            <FolderArchive className="h-3.5 w-3.5" /> 上傳 .zip
          </button>
        </div>
      </div>
      <div className={row}>
        <span className={label}>種子</span>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-[#111827]">{doc.seed}</span>
          <button type="button" title="重骰種子 (K)" onClick={rerollSeed} className={`${chip(false)} flex items-center gap-1`}>
            <Dices className="h-3.5 w-3.5" /> 重骰
          </button>
        </div>
      </div>
      <div className={row}>
        <span className={label}>風格</span>
        <div className="flex flex-wrap gap-1.5">
          {listProjectStyles(spatial).map((st) => (
            <button
              key={st.id}
              type="button"
              title={`${st.title}（套用到全部建築）`}
              onClick={() => setProjectStyle(st.id)}
              className={chip(currentStyle === st.id)}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>
      <div className={row}>
        <span className={label}>屋頂</span>
        <div className="flex flex-wrap gap-1.5">
          {ROOF_STYLES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRoofStyle(r.id as RoofStyle)}
              className={chip((doc.roofStyle ?? "auto") === r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div className={row}>
        <span className={label}>季節</span>
        <div className="flex flex-wrap gap-1.5">
          {SEASONS.map((s) => (
            <button key={s.id} type="button" onClick={() => setSeason(s.id)} className={chip(doc.season === s.id)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className={row}>
        <span className={label}>顯示</span>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "structures", label: `結構（${Object.keys(doc.cells).length}）` },
              { key: "elements", label: `自訂物件（${doc.elements.length}）` },
            ] as const
          ).map((l) => (
            <button
              key={l.key}
              type="button"
              onClick={() => toggleLayer(l.key)}
              className={`${chip(false)} flex items-center gap-1 ${layers[l.key] ? "" : "opacity-60"}`}
            >
              {layers[l.key] ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />} {l.label}
            </button>
          ))}
        </div>
      </div>
      <p className="flex items-center gap-1 pt-1 text-[11px] text-[#6b7280]">
        <Settings2 className="h-3.5 w-3.5" /> 操作方式與快捷鍵：頂端列的滑鼠圖示。
      </p>
    </div>
  );
}
