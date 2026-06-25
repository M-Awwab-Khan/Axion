"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Plus, LogOut, LayoutGrid } from "lucide-react";

import {
  listCanvases,
  createCanvas,
  renameCanvas,
  deleteCanvas,
  type Canvas,
} from "@/lib/canvas-list-store";
import { authClient } from "@/lib/auth-client";
import CanvasCard from "@/components/dashboard/canvas-card";
import NewCanvasCard from "@/components/dashboard/new-canvas-card";
import EmptyState from "@/components/dashboard/empty-state";
import NewCanvasModal from "@/components/dashboard/new-canvas-modal";

type Props = {
  userName: string;
  userEmail: string;
};

function greeting(name: string) {
  const hour = new Date().getHours();
  const time = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const first = name.split(" ")[0] ?? name;
  return `Good ${time}, ${first}.`;
}

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export default function Dashboard({ userName, userEmail }: Props) {
  const router = useRouter();
  const [canvases, setCanvases] = useState<Canvas[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    listCanvases().then((list) => {
      setCanvases(list);
      setLoading(false);
    });
  }, []);

  const handleCreate = async (name: string) => {
    setModalOpen(false);
    const canvas = await createCanvas(name);
    setCanvases((prev) => [canvas, ...prev]);
  };

  const handleRename = async (id: string, name: string) => {
    await renameCanvas(id, name);
    setCanvases((prev) =>
      prev.map((c) => (c.id === id ? { ...c, name } : c)),
    );
  };

  const handleDelete = async (id: string) => {
    await deleteCanvas(id);
    setCanvases((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSignOut = () => {
    authClient.signOut({ fetchOptions: { onSuccess: () => router.push("/") } });
  };

  const totalBlocks = canvases.reduce((sum, c) => sum + c.block_count, 0);

  return (
    <main className="min-h-svh bg-[#fff7df] text-[#25211b] selection:bg-[#ff8bb3]/40">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_8%_6%,#ffb4d1_0_12rem,transparent_24rem),radial-gradient(circle_at_88%_10%,#8ce8ff_0_10rem,transparent_23rem),radial-gradient(circle_at_50%_94%,#b5f7a8_0_12rem,transparent_28rem)] opacity-70" />

      {/* Nav */}
      <nav className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-full bg-white/80 px-3 py-2 text-sm font-black shadow-[0_5px_0_#25211b] ring-2 ring-[#25211b] transition hover:-translate-y-0.5"
        >
          <span className="grid size-8 place-items-center rounded-full bg-[#7c5cff] font-black text-white">
            A
          </span>
          Axion
        </Link>

        <div className="flex items-center gap-2 rounded-full bg-white/80 px-2 py-1.5 shadow-[0_4px_0_#25211b] ring-2 ring-[#25211b]">
          <div className="grid size-8 place-items-center rounded-full bg-[#ffe38a] text-xs font-black text-[#25211b] ring-2 ring-[#25211b]">
            {initials(userName)}
          </div>
          <span className="hidden pr-1 text-sm font-bold text-[#25211b] sm:block">
            {userName.split(" ")[0]}
          </span>
          <button
            onClick={handleSignOut}
            className="grid size-7 place-items-center rounded-full text-[#7a6b5c] transition hover:bg-[#ffc4df] hover:text-[#25211b]"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="size-3.5" />
          </button>
        </div>
      </nav>

      <div className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
        {/* Greeting */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="mb-8 mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <h1 className="font-display text-4xl font-black leading-tight tracking-tight text-[#25211b] sm:text-5xl">
              {greeting(userName)}
            </h1>
            {!loading && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Chip color="bg-[#ffe38a]">
                  <LayoutGrid className="size-3" />
                  {canvases.length} {canvases.length === 1 ? "canvas" : "canvases"}
                </Chip>
                <Chip color="bg-[#b8f7d4]">
                  {totalBlocks} {totalBlocks === 1 ? "block" : "blocks"} total
                </Chip>
              </div>
            )}
          </div>

          <button
            onClick={() => setModalOpen(true)}
            className="flex shrink-0 items-center gap-2 self-start rounded-full bg-[#7c5cff] px-5 py-2.5 font-sans text-sm font-black text-white shadow-[0_5px_0_#25211b] transition hover:-translate-y-0.5 hover:bg-[#674bf2] sm:self-auto"
          >
            <Plus className="size-4" /> New canvas
          </button>
        </motion.div>

        {/* Grid or empty state */}
        {loading ? (
          <CanvasGridSkeleton />
        ) : canvases.length === 0 ? (
          <EmptyState onCreateNew={() => setModalOpen(true)} />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {canvases.map((canvas, i) => (
              <CanvasCard
                key={canvas.id}
                canvas={canvas}
                index={i}
                onRename={handleRename}
                onDelete={handleDelete}
              />
            ))}
            <NewCanvasCard
              index={canvases.length}
              onClick={() => setModalOpen(true)}
            />
          </div>
        )}
      </div>

      {modalOpen && (
        <NewCanvasModal
          onClose={() => setModalOpen(false)}
          onConfirm={handleCreate}
        />
      )}
    </main>
  );
}

function Chip({
  children,
  color,
}: {
  children: React.ReactNode;
  color: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full ${color} px-3 py-1 text-xs font-black text-[#25211b] ring-2 ring-[#25211b]`}
    >
      {children}
    </span>
  );
}

function CanvasGridSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="h-[17rem] animate-pulse rounded-[2rem] bg-[#25211b]/8 ring-2 ring-[#25211b]/10"
        />
      ))}
    </div>
  );
}
