/** Compact brand marks for platform filter chips. */

type IconDef = {
  label: string;
  color: string;
  paths: React.ReactNode;
};

const ICONS: Record<string, IconDef> = {
  Facebook: {
    label: "Facebook",
    color: "#1877F2",
    paths: (
      <path d="M14 8.2h-1.7c-.3 0-.6.3-.6.7v1.3H14l-.3 2.2h-1.9V20h-2.4v-7.6H8v-2.2h1.4V9c0-1.9 1.2-3 3.1-3H14v2.2z" />
    ),
  },
  TikTok: {
    label: "TikTok",
    color: "#111111",
    paths: (
      <path d="M16.6 7.2c-.7-.7-1.2-1.6-1.4-2.6h-2.1v10.1c0 1.2-1 2.2-2.2 2.2s-2.2-1-2.2-2.2 1-2.2 2.2-2.2c.2 0 .5 0 .7.1V10c-.2 0-.5-.1-.7-.1-2.4 0-4.4 2-4.4 4.4S8.5 19 10.9 19s4.4-2 4.4-4.4V9.4c.9.7 2 1.1 3.2 1.2V8.4c-.7 0-1.4-.4-1.9-1.2z" />
    ),
  },
  YouTube: {
    label: "YouTube",
    color: "#FF0000",
    paths: (
      <path d="M19.6 8.2c-.2-.8-.8-1.4-1.6-1.6C16.6 6.2 12 6.2 12 6.2s-4.6 0-6 .4c-.8.2-1.4.8-1.6 1.6C4 9.6 4 12 4 12s0 2.4.4 3.8c.2.8.8 1.4 1.6 1.6 1.4.4 6 .4 6 .4s4.6 0 6-.4c.8-.2 1.4-.8 1.6-1.6.4-1.4.4-3.8.4-3.8s0-2.4-.4-3.8zM10.8 14.6V9.4L14.8 12l-4 2.6z" />
    ),
  },
  Zalo: {
    label: "Zalo",
    color: "#0068FF",
    paths: (
      <path d="M12 4.2c-4.3 0-7.8 3-7.8 6.8 0 2.1 1.1 4 2.9 5.3l-.6 2.3 2.5-1.3c.9.3 1.9.4 3 .4 4.3 0 7.8-3 7.8-6.7S16.3 4.2 12 4.2zm.9 9.7H8.8v-1.2l3.3-3.5H9v-1.3h3.9v1.2l-3.3 3.5h2.3v1.3zm3.3 0h-1.5V8h1.5v5.9z" />
    ),
  },
};

export function PlatformIcon({
  platform,
  size = 18,
}: {
  platform: string;
  size?: number;
}) {
  const icon = ICONS[platform];
  if (!icon) return <span>{platform}</span>;
  return (
    <svg
      className="platform-ico"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      focusable="false"
      style={{ color: icon.color }}
    >
      <g fill="currentColor">{icon.paths}</g>
    </svg>
  );
}

export function platformLabel(platform: string) {
  return ICONS[platform]?.label ?? platform;
}
