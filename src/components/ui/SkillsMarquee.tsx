import { skills } from '../../data/skills'

// Fades the names in and out at both ends of the band
const EDGE_FADE =
  'motion-safe:[mask-image:linear-gradient(to_right,transparent,#000_10%,#000_90%,transparent)]'

function SkillList({ hidden = false }: { hidden?: boolean }) {
  return (
    <ul
      aria-hidden={hidden || undefined}
      className={`flex shrink-0 items-center motion-reduce:shrink motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:gap-y-3 ${hidden ? 'motion-reduce:hidden' : ''}`}
    >
      {skills.map(function (skill) {
        return (
          // Every name carries the dot after it, including the last, so the two copies join with
          // the same spacing as everywhere else at the -50% loop point
          <li
            key={skill}
            className="inline-flex items-center whitespace-nowrap text-[0.8125rem] font-medium uppercase tracking-[0.16em] leading-none text-muted after:content-[''] after:block after:w-1 after:h-1 after:mx-7 md:after:mx-10 after:rounded-full after:bg-accent"
          >
            {/* Letter-spacing trails the last letter too; pulling it back centres the dot */}
            <span className="-mr-[0.16em]">{skill}</span>
          </li>
        )
      })}
    </ul>
  )
}

// A full-width band between two hairlines, solid so the dotted page background stays out of the
// text. Two copies of the list slide left by half their
// width, so the loop never shows a seam. Hover pauses it. Under reduced motion it is a static,
// wrapped list.
function SkillsMarquee() {
  return (
    <div className="relative border-y border-ink/10 bg-ground py-5">
      <h3 className="sr-only">What I work with</h3>

      <div className={`overflow-hidden py-1 ${EDGE_FADE}`}>
        <div className="flex motion-safe:w-max motion-safe:animate-marquee hover:[animation-play-state:paused] motion-reduce:max-w-7xl motion-reduce:mx-auto motion-reduce:px-6">
          <SkillList />
          <SkillList hidden />
        </div>
      </div>
    </div>
  )
}

export default SkillsMarquee
