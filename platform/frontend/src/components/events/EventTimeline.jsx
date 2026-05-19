import { Link } from 'react-router-dom';

const TIMELINE_DATA = [
  { day: 'DAY 1', title: 'Expert Talk', date: 'June 22', time: '10:00 AM - 3:00 PM', venue: 'Soundarabai Auditorium', desc: 'Industry expert cybersecurity session with Q&A.', color: 'border-cyan-600', dot: 'bg-cyan-400', glow: 'shadow-[0_0_12px_rgba(34,197,94,0.4)]' },
  { day: 'DAY 2', title: 'Masterclass', date: 'June 23', time: '9:30 AM - 3:00 PM', venue: 'Soundarabai Auditorium', desc: 'Advanced cybersecurity masterclass for students.', color: 'border-purple', dot: 'bg-purple', glow: 'shadow-[0_0_12px_rgba(111,53,255,0.4)]' },
  { day: 'DAY 3', title: 'CSS Battle', date: 'June 24', time: '10:00 AM - 3:00 PM', venue: 'Career Nexus Hub', desc: 'Recreate visual targets using only HTML/CSS. Team of 1-2.', color: 'border-lime-500', dot: 'bg-lime-400', glow: 'shadow-[0_0_12px_rgba(56,189,248,0.4)]' },
  { day: 'DAY 4', title: 'CTF (Capture The Flag)', date: 'June 25', time: '9:30 AM - 6:00 PM', venue: 'Career Nexus Hub', desc: 'Web, crypto, forensics, OSINT challenges. Team of 2-4.', color: 'border-red-500', dot: 'bg-red-400', glow: 'shadow-[0_0_12px_rgba(234,179,8,0.4)]' },
  { day: 'DAY 5', title: '24-Hour Hackathon', date: 'June 26', time: '8:00 AM - 8:00 AM+1', venue: 'Career Nexus Hub', desc: '24-hour build sprint to prototype solutions. Team of 2-4.', color: 'border-amber-500', dot: 'bg-amber-400', glow: 'shadow-[0_0_12px_rgba(239,68,68,0.4)]' },
];

function TimelineCard({ item, index }) {
  const isLeft = index % 2 === 0;

  return (
    <div className={`relative flex items-start md:items-center ${isLeft ? 'md:flex-row' : 'md:flex-row-reverse'}`}>
      {/* Card */}
      <div className={`flex-1 ${isLeft ? 'md:pr-10 md:text-right' : 'md:pl-10 md:text-left'} pl-10 md:pl-0`}>
        <div className={`card border ${item.color} p-4 sm:p-5 inline-block w-full md:max-w-sm ${isLeft ? 'md:ml-auto' : 'md:mr-auto'} transition-all duration-300 hover:scale-[1.02] hover:-translate-y-1 hover:shadow-lg hover:shadow-purple/10`}>
          <div className={`flex items-center gap-2 flex-wrap ${isLeft ? 'md:justify-end' : ''}`}>
            <span className="font-pixel text-xs text-purple-2">{item.day}</span>
            <span className="text-muted text-xs">{item.date}</span>
          </div>
          <h3 className="font-pixel text-sm sm:text-base mt-2">{item.title}</h3>
          <p className="text-muted text-xs mt-1">{item.venue}</p>
          <p className="text-muted text-xs mt-1">{item.time}</p>
          <p className="text-muted text-xs mt-2 leading-relaxed">{item.desc}</p>
          <Link
            to="/events"
            className={`inline-block mt-3 text-xs text-purple-2 hover:text-purple transition-colors font-pixel uppercase tracking-widest`}
          >
            View Details
          </Link>
        </div>
      </div>

      {/* Center dot — desktop only (absolute center) */}
      <div className="hidden md:flex absolute left-1/2 -translate-x-1/2 flex-col items-center z-10">
        <div className={`w-4 h-4 rounded-full ${item.dot} ${item.glow} border-2 border-bg`} />
      </div>

      {/* Mobile dot — left side */}
      <div className="md:hidden absolute left-0 top-6 flex flex-col items-center z-10">
        <div className={`w-3 h-3 rounded-full ${item.dot} ${item.glow}`} />
      </div>

      {/* Empty space for the other side on desktop */}
      <div className="hidden md:block flex-1" />
    </div>
  );
}

export default function EventTimeline() {
  return (
    <section className="flex flex-col gap-6">
      <div className="text-center">
        <p className="kicker">Event Schedule</p>
        <h2 className="mt-1">5 Days of Cyber Events</h2>
        <p className="text-muted text-xs sm:text-sm mt-2">June 22 - 26, 2026 | Sathyabama Institute of Science and Technology</p>
      </div>

      {/* Timeline container */}
      <div className="relative">
        {/* Center vertical line — desktop */}
        <div className="hidden md:block absolute left-1/2 -translate-x-px top-0 bottom-0 w-0.5 bg-gradient-to-b from-green-600/40 via-purple/40 to-red-600/40" />

        {/* Left vertical line — mobile */}
        <div className="md:hidden absolute left-1.5 top-6 bottom-6 w-px bg-gradient-to-b from-green-600/40 via-purple/40 to-red-600/40" />

        {/* Timeline items */}
        <div className="flex flex-col gap-6 md:gap-8">
          {TIMELINE_DATA.map((item, i) => (
            <TimelineCard key={item.day} item={item} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
