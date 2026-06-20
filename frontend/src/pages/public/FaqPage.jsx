import { useState } from 'react';

const FAQ_SECTIONS = [
  {
    title: 'General',
    items: [
      { q: 'Is there any registration fee?', a: 'No. All Hack The Planet 2026 events are completely free to participate.' },
      { q: 'Who can participate?', a: 'Hack The Planet 2026 is open to students and working professionals, subject to the eligibility criteria of each event. Working professionals can only register for Expert Talk.' },
      { q: 'Can I register for multiple events?', a: 'Yes. You may register for one or multiple events, provided you meet the eligibility requirements and seats are available.' },
      { q: 'Can I register on the event day?', a: 'No. Participants must register through the official registration portal before the deadline. Walk-in registrations are subject to availability and organizer discretion.' },
    ],
  },
  {
    title: 'Venue',
    items: [
      { q: 'Where will the event be conducted?', a: 'Sathyabama Institute of Science and Technology, Jeppiaar Nagar, SH 49A, Kamaraj Nagar, Semmancheri, Chennai, Tamil Nadu 600119, India.' },
      { q: 'Can the venue change?', a: 'Yes. If there is any change in the venue, all participants will be informed through the official WhatsApp group and registered email.' },
    ],
  },
  {
    title: 'Accommodation & Food',
    items: [
      { q: 'Do you provide accommodation?', a: 'No. Participants are requested to arrange their own accommodation.' },
      { q: 'Will lunch be provided?', a: 'Yes. Lunch will be provided to all participants on their respective event day(s).' },
      { q: 'Will breakfast and dinner be provided?', a: 'Breakfast and dinner will be provided only for participants of the ZeroX Hackathon.' },
    ],
  },
  {
    title: 'Event Participation',
    items: [
      { q: 'What should I bring to the event?', a: 'College ID or Government-issued ID, Registration QR Code, Laptop (if required), Laptop charger, and required accessories (mouse, extension board, etc.).' },
      { q: 'Is a laptop mandatory?', a: 'A laptop is mandatory for Masterclass, CSS Battle, Wargames CTF, and ZeroX Hackathon. It is not required for Expert Talk.' },
      { q: 'Can I change my team members after registration?', a: 'Team changes are restricted after registration. The Team Lead may remove a member before the event, which will unlock the team for a replacement. Once the event begins, no changes are permitted.' },
      { q: 'Can I participate individually in team events?', a: 'Solo participation is permitted for CSS Battle (team of 1) and Wargames CTF. Solo participation is not permitted for the ZeroX Hackathon (minimum 2 members required).' },
    ],
  },
  {
    title: 'Certificates & Prizes',
    items: [
      { q: 'Will certificates be provided?', a: 'Participation certificates will be issued only to participants who satisfy the attendance requirements of the respective event.' },
      { q: 'Will winners receive certificates or prizes?', a: 'Yes. Winners will receive certificates and cash prizes as announced for their respective events.' },
    ],
  },
  {
    title: 'Internet & Facilities',
    items: [
      { q: 'Will Wi-Fi be available?', a: 'Internet connectivity will be provided where applicable. Participants are encouraged to carry their own mobile hotspot as a backup.' },
      { q: 'Will charging points be available?', a: 'Limited charging facilities will be available. Participants are advised to arrive with fully charged devices.' },
    ],
  },
  {
    title: 'Communication',
    items: [
      { q: 'How will important announcements be communicated?', a: 'All official announcements, venue updates, schedules, and instructions will be shared through the official WhatsApp group and the registered email address.' },
      { q: 'Whom should I contact if I have questions?', a: 'For any queries, please contact the organizing team through the official communication channels mentioned on the website.' },
    ],
  },
  {
    title: 'Attendance & Conduct',
    items: [
      { q: 'Is attendance mandatory after registration?', a: 'Yes. Registered participants are expected to attend the event. Since seats are limited, participants who are unable to attend are requested to inform the organizers in advance.' },
      { q: 'Can the organizers modify the schedule?', a: 'Yes. The organizers reserve the right to modify the event schedule, venue, rules, timings, or other arrangements if necessary. Any changes will be communicated through official channels.' },
      { q: 'Will photography and videography take place?', a: 'Yes. Photographs and videos may be captured during the event for documentation and promotional purposes. By participating, you consent to the use of such media by the organizers.' },
      { q: 'Are participants expected to follow the event rules?', a: 'Yes. All participants must follow the event rules, venue regulations, and the instructions of the organizing team. Any misconduct may result in disqualification or removal from the event.' },
    ],
  },
];

export default function FaqPage() {
  const [openIndex, setOpenIndex] = useState(null);

  function toggle(key) {
    setOpenIndex(prev => prev === key ? null : key);
  }

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-4 flex flex-col gap-8">
      <div>
        <p className="kicker">Support</p>
        <h1 className="glow-title mt-2 text-2xl sm:text-3xl">Frequently Asked Questions</h1>
      </div>

      {FAQ_SECTIONS.map((section, si) => (
        <div key={si} className="flex flex-col gap-2">
          <h2 className="font-pixel text-xs text-purple-2 uppercase tracking-widest">{section.title}</h2>
          <div className="flex flex-col gap-1">
            {section.items.map((item, qi) => {
              const key = `${si}-${qi}`;
              const isOpen = openIndex === key;
              return (
                <div key={key} className="border border-border-accent">
                  <button
                    type="button"
                    onClick={() => toggle(key)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-purple/5 transition-colors"
                  >
                    <span className="text-xs sm:text-sm text-text leading-relaxed">{item.q}</span>
                    <span className="text-purple-2 shrink-0 text-sm">{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3 border-t border-border-accent/50">
                      <p className="text-xs sm:text-sm text-muted leading-relaxed pt-3">{item.a}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
