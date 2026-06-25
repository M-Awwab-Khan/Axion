import CanvasWorkspace from "@/components/canvas-workspace";

export const metadata = {
  title: "Canvas | Axion",
};

type Props = {
  searchParams: Promise<{ id?: string }>;
};

export default async function CanvasPage({ searchParams }: Props) {
  const { id } = await searchParams;
  return <CanvasWorkspace canvasId={id} />;
}
