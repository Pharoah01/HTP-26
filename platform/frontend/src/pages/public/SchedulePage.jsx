import { useEffect, useState } from 'react';
import { eventsApi } from '../../api/index.js';

const DAY_INFO = {
  DAY1: { title: 'Expert Talk', desc: 'Industry expert session. Individual. Capacity: 160.' },
  DAY2: { title: 'Masterclass', desc: 'Students only. Individual. Capacity: 160.' },
  DAY3: { title: 'CSS Battle', desc: 'Team event. Recommended team size: 2.' },
  DAY4: { title: 'CTF', desc: 'Team event. Max 4/team. Capacity: 160 participants.' },
  DAY5: { title: '24H Hackathon', desc: 'Team event. Max 4/team. Capacity: 160 participants.' },
};

export default function SchedulePage() {
  const [events, setEvents] = useState([]);

  useEffect(() => {
    eventsApi.list().then((r) => setEvents(r.data.data.events)).catch(() => {});
  }, []);

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <section>
        <p className="kicker">5-Day Program</p>
        <h1 className="glow-title mt-2">Schedule</h1>
      </section>

      <div className="flex flex-col gap-3 sm:gap-4">
        {Object.entries(DAY_INFO).map(([day, info], i) => {
          const ev = events.find((e) => e.day === day);
          return (
            <div key={day} className="card flex flex-col sm:flex-row gap-3 sm:gap-4 items-start p-3 sm:p-4">
              <div className="font-pixel text-purple text-xs w-16 shrink-0 pt-1">DAY {i + 1}</div>
              <div className="flex flex-col gap-1 flex-1 min-w-0">
                <h3 className="text-sm truncate">{ev?.name || info.title}</h3>
                <p className="text-muted text-xs break-words">{info.desc}</p>
                {ev && <p className="text-xs text-purple-2 truncate">{ev.venue} · {new Date(ev.date).toLocaleDateString('en-IN')}</p>}
              </div>
              {ev && (
                <span className={`badge text-xs shrink-0 ${ev.isOpen ? 'badge-green' : 'badge-red'}`}>
                  {ev.isOpen ? 'Open' : 'Closed'}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
