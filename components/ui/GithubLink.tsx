import { Github } from 'lucide-react'

export function GithubLink() {
  return (
    <div
      className="intro-panel pointer-events-none fixed bottom-8 left-6 z-50 hidden md:block"
      style={{ '--intro-delay': '0.55s', '--intro-y': '8px' } as React.CSSProperties}
    >
      <a
        href="https://github.com/marcoshaber99/seafloor"
        target="_blank"
        rel="noopener noreferrer"
        className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-white/[0.1] hover:text-white/70"
        aria-label="View source on GitHub"
      >
        <Github size={16} strokeWidth={1.75} />
      </a>
    </div>
  )
}
