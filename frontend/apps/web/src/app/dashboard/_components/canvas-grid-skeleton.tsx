
export function CanvasGridSkeleton() {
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
