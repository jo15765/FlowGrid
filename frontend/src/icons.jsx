export function I({ d, size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}

export const Home = () => <I d="M3 10.5 12 3l9 7.5V21H15v-6H9v6H3z" />
export const Bell = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M6 9a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
    <path d="M10 21h4" />
  </svg>
)
export const CheckCircle = () => <I d="M12 22a10 10 0 1 0-10-10 10 10 0 0 0 10 10z M8 12l3 3 5-6" />
export const Folder = () => <I d="M3 7h6l2 2h10v10H3z M3 7V5h6l2 2" />
export const Briefcase = () => <I d="M9 7V5h6v2 M4 7h16v12H4z" />
export const Search = () => <I d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.3-4.3" />
export const Plus = () => <I d="M12 5v14M5 12h14" />
export const Work = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <rect x="4" y="4" width="7" height="7" rx="1.5" />
    <rect x="13" y="4" width="7" height="7" rx="1.5" />
    <rect x="4" y="13" width="7" height="7" rx="1.5" />
    <rect x="13" y="13" width="7" height="7" rx="1.5" />
  </svg>
)
export const Agents = () => <I d="M12 3l2 6h6l-5 4 2 7-5-4-5 4 2-7-5-4h6z" />
export const Strategy = () => <I d="M12 3l9 6v12H3V9z" />
export const Book = () => <I d="M4 5h10a4 4 0 0 1 4 4v12H8a4 4 0 0 0-4 4V5z" />
export const People = () => <I d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75" />
export const More = () => <I d="M5 12h.01M12 12h.01M19 12h.01" />
export const Help = () => <I d="M12 22a10 10 0 1 0-10-10 10 10 0 0 0 10 10z M9.1 9a3 3 0 1 1 5.8 1c0 2-3 2-3 4 M12 17h.01" />
export const Gear = () => <I d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9c.3.6.9 1 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
export const Star = ({ on }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8">
    <path d="M12 3l2.6 6.6L22 11l-5 4.4L18.2 22 12 18.4 5.8 22 7 15.4 2 11l7.4-1.4z" />
  </svg>
)
export const Thumb = () => <I d="M7 11v10H4V11z M7 11l4-8h2a2 2 0 0 1 2 2v6h5l-2 9H7" />
export const Link = () => <I d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1 M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" />
export const Close = () => <I d="M6 6l12 12M18 6L6 18" />
export const Menu = () => <I d="M4 7h16M4 12h16M4 17h16" />
export const List = () => <I d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
export const Board = () => <I d="M4 5h6v14H4z M14 5h6v8h-6z" />
export const Cal = () => <I d="M4 7h16v13H4z M8 3v4 M16 3v4 M4 11h16" />
export const Chat = () => <I d="M4 5h16v12H8l-4 4z" />
export const Goal = () => <I d="M12 3a9 9 0 1 0 9 9 M12 7a5 5 0 1 0 5 5 M12 11a1 1 0 1 0 1 1" />
export const Page = () => <I d="M6 3h9l5 5v13H6z M15 3v5h5" />
export const Table = () => <I d="M4 5h16v14H4z M4 10h16 M10 5v14" />
export const Invite = () => <I d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M19 8v6 M22 11h-6" />
export const Filter = () => <I d="M3 5h18l-7 8v6l-4-2v-4z" />
export const Sort = () => <I d="M8 5v14M5 8l3-3 3 3 M16 19V5 M13 16l3 3 3-3" />
export const Dash = () => <I d="M4 13h6V4H4z M14 20h6v-8h-6z M14 4h6v6h-6z M4 20h6v-5H4z" />
export const Timeline = () => <I d="M4 6h10 M4 12h16 M4 18h7" />

export function ProjectGlyph({ icon, color, size = 16 }) {
  const s = { width: size, height: size, background: color }
  return (
    <span className="picon" style={s}>
      {icon === "rocket" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3c4 3 6 8 6 12l-3 3-3-1-3 1-3-3c0-4 2-9 6-12z" /></svg>
      ) : icon === "list" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>
      ) : icon === "chart" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19h16M7 16V9 M12 16V5 M17 16v-7" /></svg>
      ) : icon === "folder" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 7h6l2 2h10v10H3z" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" /></svg>
      )}
    </span>
  )
}
