export function FacebookIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M13.5 22v-9h3l.5-3.5h-3.5V7.3c0-1 .3-1.7 1.8-1.7h1.9V2.5c-.3-.1-1.5-.2-2.8-.2-2.8 0-4.7 1.7-4.7 4.8v2.4H6.5V13h3.2v9z"
      />
    </svg>
  );
}

export function ZaloIcon() {
  return (
    <svg
      viewBox="0 0 32 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M5 2h22a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-8l-5 3v-3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <text
        x="16"
        y="14.5"
        textAnchor="middle"
        fontSize="9"
        fontWeight="700"
        fontFamily="Arial, sans-serif"
        fill="currentColor"
      >
        Zalo
      </text>
    </svg>
  );
}

export function PhoneIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M6.6 2.8c.5-.2 1.1 0 1.4.5l2.2 3.8c.3.5.2 1-.2 1.4L8.3 10c1.3 2.8 3 4.5 5.7 5.8l1.6-1.8c.4-.4.9-.5 1.4-.2l3.8 2.2c.5.3.7.9.5 1.4l-.9 2.8c-.2.6-.8 1-1.5 1C10.5 20.4 3.6 13.5 2.8 5.1c0-.7.4-1.3 1-1.5z"
      />
    </svg>
  );
}

export function ChatIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {open ? (
        <path
          d="m6 6 12 12M18 6 6 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-9l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 6h10M7 13h7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
