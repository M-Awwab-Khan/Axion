import { redirect } from "next/navigation";
import CanvasWorkspace from "@/components/canvas-workspace";

export const metadata = {
  title: "Canvas | Axion",
};

type Props = {
  searchParams: Promise<{ id?: string }>;
};

export default async function CanvasPage({ searchParams }: Props) {
  const { id } = await searchParams;
  if (!id) redirect("/dashboard");
  return <CanvasWorkspace canvasId={id} />;
}
