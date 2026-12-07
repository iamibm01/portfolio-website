// The chat's in-page height. Shared by ChatPanel and the placeholder in Contact.tsx, which shows
// before the chat bundle loads; kept out of ChatPanel so Contact can import it without that bundle.
export const CHAT_HEIGHT = 'clamp(320px, calc(100svh - 240px), 520px)'

// Below this the chat goes full screen while the visitor types (Tailwind's md breakpoint)
export const FULL_SCREEN_QUERY = '(max-width: 767px)'
