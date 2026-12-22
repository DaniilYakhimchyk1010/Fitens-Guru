/** Единый набор иконок: мягкий stroke + лёгкая заливка */

const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

function Svg({ children, size = 22, ...rest }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export function IconHome({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <path
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.18 : 0}
        d="M4 10.2 12 3.5l8 6.7V20a1.2 1.2 0 0 1-1.2 1.2H5.2A1.2 1.2 0 0 1 4 20V10.2Z"
      />
      <path {...base} d="M9.5 21.2V13.8h5v7.4" />
    </Svg>
  );
}

export function IconGoal({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <path
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.15 : 0}
        d="M4.5 16.5c2.2-3.8 5.2-5.7 7.5-5.7s5.3 1.9 7.5 5.7"
      />
      <path {...base} d="M12 4.5v6.3" />
      <circle cx="12" cy="16.8" r="2.2" fill="currentColor" stroke="none" />
      <path {...base} d="M7.2 8.2 12 10.8l4.8-2.6" />
    </Svg>
  );
}

/** Карточка тренера: визитка с фото и строками текста. */
export function IconIdCard({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <rect
        x="3"
        y="5"
        width="18"
        height="14"
        rx="2.5"
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.15 : 0}
      />
      <circle cx="8.5" cy="10.6" r="1.9" {...base} />
      <path {...base} d="M5.6 16c.6-1.4 1.6-2.1 2.9-2.1s2.3.7 2.9 2.1" />
      <path {...base} d="M14 10h4M14 13.5h3" />
    </Svg>
  );
}

export function IconCalendar({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <rect
        x="3.5"
        y="5"
        width="17"
        height="15.5"
        rx="2.2"
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.14 : 0}
      />
      <path {...base} d="M8 3.5v3.5M16 3.5v3.5M3.5 10h17" />
    </Svg>
  );
}

export function IconBell({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <path
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.16 : 0}
        d="M6.2 9.2a5.8 5.8 0 0 1 11.6 0c0 6.4 2.4 7.4 2.4 8.8H3.8c0-1.4 2.4-2.4 2.4-8.8Z"
      />
      <path {...base} d="M10 20.2a2 2 0 0 0 4 0" />
    </Svg>
  );
}

export function IconProfile({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <circle
        cx="12"
        cy="8"
        r="3.4"
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.18 : 0}
      />
      <path
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.12 : 0}
        d="M5 19.2c1.4-3.2 3.8-4.8 7-4.8s5.6 1.6 7 4.8"
      />
    </Svg>
  );
}

export function IconStats({ size = 22 }) {
  return (
    <Svg size={size}>
      <path {...base} d="M4 19.5h16" />
      <rect x="5.2" y="11" width="3.2" height="6.2" rx="1" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.5" />
      <rect x="10.4" y="7" width="3.2" height="10.2" rx="1" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.5" />
      <rect x="15.6" y="9.5" width="3.2" height="7.7" rx="1" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.5" />
    </Svg>
  );
}

export function IconSettings({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <path
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.15 : 0}
        d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z"
      />
      <circle cx="12" cy="12" r="3" {...base} />
    </Svg>
  );
}

/** Питание: вилка и нож */
export function IconUtensils({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <path {...base} d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20" />
      <path
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.15 : 0}
        d="M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3Z"
      />
      <path {...base} d="M21 15v7" />
    </Svg>
  );
}

/** Заметки: блокнот */
export function IconNotes({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <path
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.14 : 0}
        d="M7 3.5h8.5A2 2 0 0 1 17.5 5.5v13a2 2 0 0 1-2 2H7A2 2 0 0 1 5 18.5v-13A2 2 0 0 1 7 3.5Z"
      />
      <path {...base} d="M9 3.5v17" />
      <path {...base} d="M11.5 8.5h3.5M11.5 12h3.5M11.5 15.5H14" />
    </Svg>
  );
}

/** Управление: ползунки / настройки операций */
export function IconManage({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <path {...base} d="M4 7h16" />
      <path {...base} d="M4 12h16" />
      <path {...base} d="M4 17h16" />
      <circle
        cx="9"
        cy="7"
        r="2.2"
        fill="currentColor"
        fillOpacity={active ? 0.35 : 0.18}
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle
        cx="15"
        cy="12"
        r="2.2"
        fill="currentColor"
        fillOpacity={active ? 0.35 : 0.18}
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle
        cx="11"
        cy="17"
        r="2.2"
        fill="currentColor"
        fillOpacity={active ? 0.35 : 0.18}
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </Svg>
  );
}

export function IconDumbbell({ size = 22 }) {
  return (
    <Svg size={size}>
      <path {...base} d="M7 9.5v5M17 9.5v5M9.5 12h5" />
      <rect x="3.5" y="8" width="3.2" height="8" rx="1" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.5" />
      <rect x="17.3" y="8" width="3.2" height="8" rx="1" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.5" />
      <rect x="6.2" y="9.5" width="2" height="5" rx="0.6" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.4" />
      <rect x="15.8" y="9.5" width="2" height="5" rx="0.6" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.4" />
    </Svg>
  );
}

export function IconSearch({ size = 20 }) {
  return (
    <Svg size={size}>
      <circle cx="11" cy="11" r="6.2" {...base} />
      <path {...base} d="m16.2 16.2 3.3 3.3" />
    </Svg>
  );
}

export function IconEye({ size = 20 }) {
  return (
    <Svg size={size}>
      <path {...base} d="M2.8 12S6.2 6.5 12 6.5 21.2 12 21.2 12 17.8 17.5 12 17.5 2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="2.6" {...base} fill="currentColor" fillOpacity="0.2" />
    </Svg>
  );
}

export function IconLogout({ size = 22 }) {
  return (
    <Svg size={size}>
      <path {...base} d="M10 4.5H6.5A2 2 0 0 0 4.5 6.5v11a2 2 0 0 0 2 2H10" />
      <path {...base} d="M14.5 8.5 19 12l-4.5 3.5" />
      <path {...base} d="M19 12H9.5" />
    </Svg>
  );
}

export function IconChat({ size = 22, active = false }) {
  return (
    <Svg size={size}>
      <path
        {...base}
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.14 : 0}
        d="M5.5 4.5h13a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H11l-4.5 3.5V17h-1a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2Z"
      />
    </Svg>
  );
}
