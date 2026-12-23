import type { ReactNode, SVGProps } from 'react';

export type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Ico({ size = 18, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconGrid = (p: IconProps) => (
  <Ico {...p}>
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <rect x="14" y="14" width="7" height="7" rx="1.5" />
  </Ico>
);

export const IconBox = (p: IconProps) => (
  <Ico {...p}>
    <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5v-7Z" />
    <path d="m3.3 8.2 8.7 5 8.7-5" />
    <path d="M12 21v-7.8" />
  </Ico>
);

export const IconOrders = (p: IconProps) => (
  <Ico {...p}>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
    <path d="M9 8h6" />
    <path d="M9 12h6" />
    <path d="M9 16h4" />
  </Ico>
);

export const IconUsers = (p: IconProps) => (
  <Ico {...p}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </Ico>
);

export const IconPlus = (p: IconProps) => (
  <Ico {...p}>
    <path d="M12 5v14M5 12h14" />
  </Ico>
);

export const IconSearch = (p: IconProps) => (
  <Ico {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Ico>
);

export const IconX = (p: IconProps) => (
  <Ico {...p}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Ico>
);

export const IconRefresh = (p: IconProps) => (
  <Ico {...p}>
    <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
    <path d="M3 21v-5h5" />
    <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
    <path d="M21 3v5h-5" />
  </Ico>
);

export const IconChevronRight = (p: IconProps) => (
  <Ico {...p}>
    <path d="m9 18 6-6-6-6" />
  </Ico>
);

export const IconArrowUpRight = (p: IconProps) => (
  <Ico {...p}>
    <path d="M7 17 17 7" />
    <path d="M7 7h10v10" />
  </Ico>
);

export const IconArrowUp = (p: IconProps) => (
  <Ico {...p}>
    <path d="M12 19V5" />
    <path d="m5 12 7-7 7 7" />
  </Ico>
);

export const IconArrowDown = (p: IconProps) => (
  <Ico {...p}>
    <path d="M12 5v14" />
    <path d="m19 12-7 7-7-7" />
  </Ico>
);

export const IconWallet = (p: IconProps) => (
  <Ico {...p}>
    <path d="M20 7V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-1" />
    <path d="M21 12h-5a2 2 0 0 0 0 4h5v-4Z" />
    <path d="M3 7h15" />
  </Ico>
);

export const IconCalendar = (p: IconProps) => (
  <Ico {...p}>
    <rect x="3" y="5" width="18" height="16" rx="2.5" />
    <path d="M16 3v4M8 3v4M3 10h18" />
  </Ico>
);

export const IconCard = (p: IconProps) => (
  <Ico {...p}>
    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
    <path d="M2.5 10h19" />
    <path d="M6.5 15h4" />
  </Ico>
);

export const IconEdit = (p: IconProps) => (
  <Ico {...p}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
  </Ico>
);

export const IconTrash = (p: IconProps) => (
  <Ico {...p}>
    <path d="M3 6h18" />
    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
  </Ico>
);

export const IconDownload = (p: IconProps) => (
  <Ico {...p}>
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 21h14" />
  </Ico>
);

export const IconMenu = (p: IconProps) => (
  <Ico {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Ico>
);

export const IconAlert = (p: IconProps) => (
  <Ico {...p}>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </Ico>
);

export const IconCheck = (p: IconProps) => (
  <Ico {...p}>
    <path d="m20 6-11 11-5-5" />
  </Ico>
);

export const IconGlobe = (p: IconProps) => (
  <Ico {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path d="M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z" />
  </Ico>
);

export const IconCopy = (p: IconProps) => (
  <Ico {...p}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </Ico>
);

export const IconKey = (p: IconProps) => (
  <Ico {...p}>
    <circle cx="7.5" cy="15.5" r="4.5" />
    <path d="m10.7 12.3 8.8-8.8" />
    <path d="m16 7 3 3" />
    <path d="m18.5 4.5 3 3" />
  </Ico>
);

export const IconClock = (p: IconProps) => (
  <Ico {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </Ico>
);

export const IconBank = (p: IconProps) => (
  <Ico {...p}>
    <path d="M3 9.5 12 4l9 5.5" />
    <path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" />
    <path d="M3 20.5h18" />
  </Ico>
);

export const IconWebhook = (p: IconProps) => (
  <Ico {...p}>
    <circle cx="6" cy="17" r="2.4" />
    <circle cx="18" cy="17" r="2.4" />
    <circle cx="12" cy="5.5" r="2.4" />
    <path d="M10.6 7.7 7.3 14.7M13.4 7.7l3.3 7M8.4 17h7.2" />
  </Ico>
);

export const IconSettings = (p: IconProps) => (
  <Ico {...p}>
    <path d="M4 6h9M19 6h1M4 12h2M12 12h8M4 18h6M16 18h4" />
    <circle cx="16" cy="6" r="2.2" />
    <circle cx="9" cy="12" r="2.2" />
    <circle cx="13" cy="18" r="2.2" />
  </Ico>
);

export const IconChat = (p: IconProps) => (
  <Ico {...p}>
    <path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z" />
    <path d="M8.5 11h.01M12 11h.01M15.5 11h.01" />
  </Ico>
);

export const IconSend = (p: IconProps) => (
  <Ico {...p}>
    <path d="M21 3 10.5 13.5" />
    <path d="m21 3-6.8 18-3.7-7.5L3 9.8 21 3Z" />
  </Ico>
);
