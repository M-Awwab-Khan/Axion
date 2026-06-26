export function Chip({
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
