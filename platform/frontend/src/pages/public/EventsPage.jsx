import { useEffect, useState } from 'react';
import { eventsApi } from '../../api/index.js';
import EventCard from '../../components/events/EventCard.jsx';

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    eventsApi.list().then((r) => setEvents(r.data.data.events)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <section>
        <p className="kicker">Event Directory</p>
        <h1 className="glow-title mt-2">Hack The Planet Events</h1>
        <p className="text-muted text-sm mt-2">5 days. 5 events. Open any event for full details and registration.</p>
      </section>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
          {[...Array(5)].map((_, i) => <div key={i} className="skeleton" style={{ aspectRatio: '3/4' }} />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
          {events.map((ev) => <EventCard key={ev.id} event={ev} />)}
        </div>
      )}
    </div>
  );
}
