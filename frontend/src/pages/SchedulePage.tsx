import React, { useState, useMemo } from 'react';
import { usePortalPresentation } from '../context/PortalPresentation';
import { useNavigation } from '../context/NavigationContext';
import { useStaff } from '../context/StaffContext';
import { useLearner } from '../context/LearnerContext';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ModalPortal } from '../components/ui/ModalPortal';
import type { ScheduleEvent } from '../types';

interface ExtendedEvent extends ScheduleEvent {
  category?: string;
  status?: 'PENDING' | 'UPCOMING' | 'COMPLETED';
  theme?: 'purple' | 'rose' | 'fuchsia' | 'crimson' | 'teal' | 'slate' | 'emerald';
}

interface SchedulePageProps {
  onClose?: () => void;
}

export const SchedulePage: React.FC<SchedulePageProps> = ({ onClose }) => {
  const { SCHEDULE_EVENTS } = usePortalPresentation();
  const { setActiveTab } = useNavigation();
  const { assignments } = useStaff();
  const { data: learnerData } = useLearner();

  const [viewMode, setViewMode] = useState<'Weekly' | 'Daily' | 'Monthly'>('Weekly');
  const [showViewDropdown, setShowViewDropdown] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [activeSession, setActiveSession] = useState<ExtendedEvent | null>(null);

  useEscapeKey(() => {
    if (activeSession) setActiveSession(null);
    if (showViewDropdown) setShowViewDropdown(false);
  }, Boolean(activeSession || showViewDropdown));

  // Week calculation (Monday as start of week)
  const getWeekStart = (d: Date) => {
    const date = new Date(d);
    const day = (date.getDay() + 6) % 7; // 0: Mon, 6: Sun
    date.setDate(date.getDate() - day);
    date.setHours(0, 0, 0, 0);
    return date;
  };

  const weekStart = useMemo(() => getWeekStart(selectedDate), [selectedDate]);
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      return d;
    });
  }, [weekStart]);

  const weekEnd = useMemo(() => {
    const d = new Date(weekDays[6]);
    d.setHours(23, 59, 59, 999);
    return d;
  }, [weekDays]);

  // Month calculation
  const monthStart = useMemo(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1),
    [selectedDate]
  );
  const monthEnd = useMemo(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0),
    [selectedDate]
  );
  const firstDayOfMonth = (monthStart.getDay() + 6) % 7;
  const daysInMonth = monthEnd.getDate();

  // Navigation handlers
  const handlePrev = () => {
    const next = new Date(selectedDate);
    if (viewMode === 'Weekly') {
      next.setDate(next.getDate() - 7);
    } else if (viewMode === 'Daily') {
      next.setDate(next.getDate() - 1);
    } else {
      next.setMonth(next.getMonth() - 1);
    }
    setSelectedDate(next);
  };

  const handleNext = () => {
    const next = new Date(selectedDate);
    if (viewMode === 'Weekly') {
      next.setDate(next.getDate() + 7);
    } else if (viewMode === 'Daily') {
      next.setDate(next.getDate() + 1);
    } else {
      next.setMonth(next.getMonth() + 1);
    }
    setSelectedDate(next);
  };

  const handleToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    setSelectedDate(d);
  };

  // Compare day dates
  const isSameDay = (d1: Date, d2: Date) =>
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate();

  // Build complete enriched event calendar from real portal events:
  // Combines real assignments, assessment checkpoints, practice submissions, and proctored records
  const allEvents = useMemo<ExtendedEvent[]>(() => {
    return SCHEDULE_EVENTS.map((e, idx) => {
      const isAsmt = e.type.toLowerCase().includes('assessment');
      const isDone = learnerData?.roadmapProgress?.some(
        (r) => r.exercise_id === e.id && r.status === 'done'
      ) || e.type.toLowerCase().includes('completed') || e.type.toLowerCase().includes('reviewed');
      return {
        ...e,
        category: e.type || (isAsmt ? 'Assessment Checkpoint' : 'Coursework Milestone'),
        status: isDone ? 'COMPLETED' : 'UPCOMING',
        theme: isAsmt ? 'rose' : idx % 3 === 0 ? 'purple' : idx % 3 === 1 ? 'teal' : 'slate',
      };
    });
  }, [SCHEDULE_EVENTS, learnerData?.roadmapProgress]);

  const getEventsForDay = (d: Date) => {
    return allEvents.filter((e) => isSameDay(new Date(e.date), d));
  };

  const currentDayEvents = getEventsForDay(selectedDate);

  // Header display string
  const getHeaderLabel = () => {
    if (viewMode === 'Weekly') {
      const sDay = weekStart.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
      const eDay = weekEnd.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
      return `${sDay} — ${eDay}`;
    }
    if (viewMode === 'Daily') {
      return selectedDate.toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    return selectedDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  };

  // Gradient themes matching Stitch
  const getThemeClasses = (theme?: ExtendedEvent['theme']) => {
    switch (theme) {
      case 'purple':
        return {
          bg: 'bg-gradient-to-br from-[#a78bfa] to-[#818cf8]',
          text: 'text-white',
          tag: 'text-white/80',
          border: 'border-transparent',
          isWhite: true,
          initialBg: 'bg-surface-container-lowest text-secondary',
        };
      case 'rose':
        return {
          bg: 'bg-gradient-to-br from-[#fb7185] to-[#f43f5e]',
          text: 'text-white',
          tag: 'text-white/80',
          border: 'border-transparent',
          isWhite: true,
          initialBg: 'bg-surface-container-lowest text-[#f43f5e]',
        };
      case 'fuchsia':
        return {
          bg: 'bg-gradient-to-br from-[#c084fc] to-[#a855f7]',
          text: 'text-white',
          tag: 'text-white/80',
          border: 'border-transparent',
          isWhite: true,
          initialBg: 'bg-surface-container-lowest text-[#a855f7]',
        };
      case 'crimson':
        return {
          bg: 'bg-gradient-to-br from-[#f87171] to-[#ef4444]',
          text: 'text-white',
          tag: 'text-white/80',
          border: 'border-transparent',
          isWhite: true,
          initialBg: 'bg-surface-container-lowest text-[#ef4444]',
        };
      case 'teal':
        return {
          bg: 'bg-gradient-to-br from-[#2dd4bf] to-[#0ea5e9]',
          text: 'text-white',
          tag: 'text-white/80',
          border: 'border-transparent',
          isWhite: true,
          initialBg: 'bg-surface-container-lowest text-[#0ea5e9]',
        };
      case 'slate':
      default:
        return {
          bg: 'bg-gradient-to-br from-surface-dim to-outline-variant/50 dark:from-[#23232c] dark:to-[#17171c]',
          text: 'text-on-surface dark:text-white',
          tag: 'text-on-surface-variant/80 dark:text-white/70',
          border: 'border border-outline-variant/30',
          isWhite: false,
          initialBg: 'bg-surface-container-high dark:bg-white/20 text-on-surface dark:text-white',
        };
    }
  };

  // Standard gutter hours in Stitch: 6 PM, 7 PM, 8 PM, 9 PM
  const gutterHours = ['6 PM', '7 PM', '8 PM', '9 PM'];

  // Full day timeline hours for Daily View
  const dailyTimelineHours = [
    '08:00 AM',
    '10:00 AM',
    '12:00 PM',
    '02:00 PM',
    '04:00 PM',
    '06:00 PM',
    '08:00 PM',
  ];

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1600px] mx-auto text-on-surface">
      {/* Top Header Row Matching Stitch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 mb-6">
        <div>
          <h1 className="font-display-hero text-2xl sm:text-3xl lg:text-4xl font-bold text-on-surface dark:text-white tracking-tight">
            Your Calendar
          </h1>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* View Selector Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowViewDropdown(!showViewDropdown)}
              className="flex items-center gap-2 px-5 py-2 rounded-full bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 text-on-surface dark:text-white font-headline text-sm font-semibold shadow-xs hover:bg-surface-container-low transition-all cursor-pointer"
            >
              <span>{viewMode}</span>
              <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
                keyboard_arrow_down
              </span>
            </button>

            {showViewDropdown && (
              <div className="absolute right-0 top-11 w-36 rounded-2xl bg-surface-container-lowest dark:bg-[#16161c] border border-outline-variant/30 shadow-xl p-1.5 flex flex-col gap-1 z-30 animate-tab-fade">
                {(['Weekly', 'Daily', 'Monthly'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => {
                      setViewMode(mode);
                      setShowViewDropdown(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-left text-xs font-semibold transition-all cursor-pointer ${
                      viewMode === mode
                        ? 'bg-secondary text-white font-bold'
                        : 'text-on-surface dark:text-white hover:bg-surface-container-low'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Date Navigator Pill Matching Stitch */}
          <div className="flex items-center gap-1.5 bg-surface-container-lowest dark:bg-[#121215] p-1 rounded-full border border-outline-variant/30 shadow-xs">
            <button
              onClick={handlePrev}
              className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high transition-all cursor-pointer"
              title="Previous"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_left</span>
            </button>
            <span className="font-headline text-xs sm:text-sm font-semibold text-on-surface dark:text-white px-3 select-none min-w-[120px] text-center">
              {getHeaderLabel()}
            </span>
            <button
              onClick={handleNext}
              className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high transition-all cursor-pointer"
              title="Next"
            >
              <span className="material-symbols-outlined text-[18px]">chevron_right</span>
            </button>
          </div>

          {/* Today Button */}
          <button
            onClick={handleToday}
            className="px-4 py-2 rounded-full bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 text-on-surface dark:text-white font-headline text-xs sm:text-sm font-semibold shadow-xs hover:bg-surface-container-low transition-all cursor-pointer"
          >
            Today
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-all cursor-pointer ml-1"
              title="Close Calendar"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          )}
        </div>
      </div>

      {/* VIEW 1: WEEKLY VIEW (EXACT STITCH STRUCTURE) */}
      {viewMode === 'Weekly' && (
        <div className="bg-surface-container-lowest dark:bg-[#121215] rounded-[24px] border border-outline-variant/30 shadow-sm overflow-hidden flex flex-col">
          {/* Header Row: 80px gutter + 7 days */}
          <div className="grid grid-cols-[80px_repeat(7,1fr)] border-b border-outline-variant/20 bg-surface-container-lowest dark:bg-[#121215] overflow-x-auto min-w-[920px]">
            <div className="py-4 px-3 border-r border-outline-variant/20" />
            {weekDays.map((d, index) => {
              const isSelected = isSameDay(d, selectedDate);
              const dayName = d.toLocaleDateString(undefined, { weekday: 'short' });
              const dayNum = d.getDate();

              if (isSelected) {
                return (
                  <div
                    key={index}
                    onClick={() => setSelectedDate(d)}
                    className="py-4 text-center font-headline font-bold text-secondary text-sm sm:text-base bg-secondary-fixed/20 border-b-2 border-secondary border-r border-outline-variant/10 relative cursor-pointer select-none"
                  >
                    <span className="relative z-10">
                      {dayName} {dayNum}
                    </span>
                    <div className="absolute inset-0 bg-secondary-fixed/15 pointer-events-none" />
                  </div>
                );
              }

              return (
                <div
                  key={index}
                  onClick={() => setSelectedDate(d)}
                  className={`py-4 text-center font-headline font-semibold text-on-surface-variant text-sm sm:text-base cursor-pointer hover:bg-surface-container-low/60 transition-colors select-none ${
                    index < 6 ? 'border-r border-outline-variant/10' : ''
                  }`}
                >
                  {dayName} {dayNum}
                </div>
              );
            })}
          </div>

          {/* Body Grid: 80px time gutter + 7 columns */}
          <div className="relative grid grid-cols-[80px_repeat(7,1fr)] min-h-[640px] overflow-x-auto min-w-[920px]">
            {/* Left Time Gutter */}
            <div className="flex flex-col border-r border-outline-variant/20 select-none">
              {gutterHours.map((hour, hIdx) => (
                <div
                  key={hour}
                  className={`h-44 pt-3 pr-4 text-right font-headline text-xs sm:text-sm font-medium text-on-surface-variant/80 ${
                    hIdx < gutterHours.length - 1 ? 'border-b border-outline-variant/15' : ''
                  }`}
                >
                  {hour}
                </div>
              ))}
            </div>

            {/* 7 Days Columns */}
            {weekDays.map((d, colIdx) => {
              const events = getEventsForDay(d);
              const isSelected = isSameDay(d, selectedDate);

              return (
                <div
                  key={colIdx}
                  className={`relative p-2.5 flex flex-col gap-3 min-h-[640px] ${
                    colIdx < 6 ? 'border-r border-outline-variant/10' : ''
                  } ${isSelected ? 'bg-secondary-fixed/10' : ''}`}
                >
                  {/* Subtle horizontal guidelines matching Stitch */}
                  <div className="w-full h-44 border-b border-outline-variant/10 absolute top-0 left-0 pointer-events-none" />
                  <div className="w-full h-44 border-b border-outline-variant/10 absolute top-44 left-0 pointer-events-none" />
                  <div className="w-full h-44 border-b border-outline-variant/10 absolute top-[352px] left-0 pointer-events-none" />

                  {/* Render Event Cards or Empty Placeholder */}
                  {events.length === 0 ? (
                    <div className="h-[160px] flex items-center justify-center text-on-surface-variant/40 text-xs sm:text-sm font-medium border border-dashed border-outline-variant/30 rounded-[20px] select-none">
                      <span>No Sessions</span>
                    </div>
                  ) : (
                    events.map((ev) => {
                      const t = getThemeClasses(ev.theme);
                      return (
                        <div
                          key={ev.id}
                          onClick={() => setActiveSession(ev)}
                          className={`relative z-10 w-full rounded-[20px] p-4 flex flex-col justify-between h-[160px] shadow-sm hover:shadow-md hover:scale-[1.01] transition-all cursor-pointer overflow-hidden ${t.bg} ${t.text} ${t.border}`}
                        >
                          <div className="flex flex-col min-w-0">
                            <span
                              className={`text-[11px] font-mono font-semibold tracking-wide uppercase truncate ${t.tag}`}
                            >
                              {ev.category || ev.type}
                            </span>
                            <h3 className="font-headline font-bold text-sm sm:text-base leading-tight mt-1 truncate">
                              {ev.title}
                            </h3>
                            <span className={`text-[12px] font-mono mt-1 ${t.tag}`}>
                              {ev.time}
                            </span>
                          </div>

                          <div
                            className={`flex items-center justify-between pt-2 border-t ${
                              t.isWhite ? 'border-white/20' : 'border-on-surface/10'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                  t.isWhite ? 'ring-2 ring-white/30 ' + t.initialBg : t.initialBg
                                }`}
                              >
                                {ev.instructor ? ev.instructor.charAt(0).toUpperCase() : 'C'}
                              </div>
                              <span className="text-[12px] sm:text-[13px] font-medium truncate max-w-[85px]">
                                {ev.instructor}
                              </span>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider shrink-0 ${
                                t.isWhite ? 'bg-white/20 text-white' : 'bg-on-surface/10'
                              }`}
                            >
                              {ev.status || 'UPCOMING'}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: DAILY VIEW (STITCH LOOK AND FEEL) */}
      {viewMode === 'Daily' && (
        <div className="bg-surface-container-lowest dark:bg-[#121215] rounded-[24px] border border-outline-variant/30 shadow-sm overflow-hidden flex flex-col">
          {/* Top Day Bar for Switching Across Week */}
          <div className="grid grid-cols-7 border-b border-outline-variant/20 bg-surface-container-lowest dark:bg-[#121215] overflow-x-auto">
            {weekDays.map((d, index) => {
              const isSelected = isSameDay(d, selectedDate);
              const dayName = d.toLocaleDateString(undefined, { weekday: 'short' });
              const dayNum = d.getDate();

              if (isSelected) {
                return (
                  <div
                    key={index}
                    onClick={() => setSelectedDate(d)}
                    className="py-4 text-center font-headline font-bold text-secondary text-sm sm:text-base bg-secondary-fixed/20 border-b-2 border-secondary border-r border-outline-variant/10 relative cursor-pointer select-none"
                  >
                    <span className="relative z-10">
                      {dayName} {dayNum}
                    </span>
                    <div className="absolute inset-0 bg-secondary-fixed/15 pointer-events-none" />
                  </div>
                );
              }

              return (
                <div
                  key={index}
                  onClick={() => setSelectedDate(d)}
                  className={`py-4 text-center font-headline font-semibold text-on-surface-variant text-sm sm:text-base cursor-pointer hover:bg-surface-container-low/60 transition-colors select-none ${
                    index < 6 ? 'border-r border-outline-variant/10' : ''
                  }`}
                >
                  {dayName} {dayNum}
                </div>
              );
            })}
          </div>

          {/* Daily 2-Column Split: Hourly Timeline + Daily Focus Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-outline-variant/20">
            {/* Left 2 Cols: Timeline with Stitch Gutter & Cards */}
            <div className="lg:col-span-2 p-6 flex flex-col gap-6">
              <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
                <div>
                  <span className="text-xs font-mono font-bold text-secondary uppercase tracking-wider block">
                    Daily Schedule
                  </span>
                  <h3 className="font-headline font-bold text-lg text-on-surface dark:text-white">
                    {selectedDate.toLocaleDateString(undefined, {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-full bg-secondary-fixed/20 text-secondary text-xs font-mono font-bold">
                  {currentDayEvents.length} Milestones Scheduled
                </span>
              </div>

              {/* Timeline Grid */}
              <div className="flex flex-col divide-y divide-outline-variant/15">
                {dailyTimelineHours.map((hour) => {
                  // Match events to this hour slot
                  const hourEvents = currentDayEvents.filter((ev) => {
                    if (!ev.time) return false;
                    const clean = ev.time.trim().toUpperCase();
                    const targetPrefix = hour.slice(0, 2);
                    const targetMeridiem = hour.slice(-2);
                    return clean.includes(targetMeridiem) && clean.startsWith(targetPrefix);
                  });

                  return (
                    <div
                      key={hour}
                      className="py-4 grid grid-cols-[80px_1fr] gap-4 items-start relative"
                    >
                      <span className="font-headline text-xs sm:text-sm font-medium text-on-surface-variant/80 pt-2 text-right pr-3 select-none">
                        {hour.replace(':00', '')}
                      </span>

                      <div className="flex flex-col gap-3 min-w-0">
                        {hourEvents.length > 0 ? (
                          hourEvents.map((ev) => {
                            const t = getThemeClasses(ev.theme);
                            return (
                              <div
                                key={ev.id}
                                onClick={() => setActiveSession(ev)}
                                className={`rounded-[20px] p-5 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${t.bg} ${t.text} ${t.border}`}
                              >
                                <div className="space-y-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                        t.isWhite ? 'bg-white/20 text-white' : 'bg-on-surface/10'
                                      }`}
                                    >
                                      {ev.category || ev.type}
                                    </span>
                                    <span className={`text-xs font-mono ${t.tag}`}>
                                      {ev.time}
                                    </span>
                                  </div>
                                  <h4 className="font-headline font-bold text-base leading-snug truncate">
                                    {ev.title}
                                  </h4>
                                  <div className="flex items-center gap-2 text-xs opacity-90 pt-1">
                                    <div
                                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                        t.isWhite
                                          ? 'ring-1 ring-white/30 ' + t.initialBg
                                          : t.initialBg
                                      }`}
                                    >
                                      {ev.instructor ? ev.instructor.charAt(0).toUpperCase() : 'C'}
                                    </div>
                                    <span>Instructor: {ev.instructor}</span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`px-3 py-1 rounded-full text-xs font-mono font-bold tracking-wider ${
                                      t.isWhite ? 'bg-white/20 text-white' : 'bg-on-surface/10'
                                    }`}
                                  >
                                    {ev.status || 'UPCOMING'}
                                  </span>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveSession(ev);
                                    }}
                                    className="px-4 py-1.5 rounded-full bg-white text-secondary font-bold text-xs shadow-xs hover:bg-white/90 transition-all cursor-pointer"
                                  >
                                    Open
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="h-16 rounded-[18px] border border-dashed border-outline-variant/20 flex items-center px-4 text-xs font-mono text-on-surface-variant/40">
                            Available study & practice block
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Col: Today's Agenda & Focus */}
            <div className="p-6 flex flex-col gap-6 bg-surface-container-low/30">
              {/* Daily Focus Card matching Stitch secondary */}
              <div className="p-6 rounded-[22px] bg-gradient-to-br from-[#4648d4] to-[#7c3aed] text-white shadow-md flex flex-col gap-3">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-purple-200">
                  Daily Focus & Milestones
                </span>
                <h3 className="font-display font-bold text-xl leading-snug">
                  {currentDayEvents.length > 0
                    ? `${currentDayEvents.length} Milestones Scheduled`
                    : 'Open Day For Practice'}
                </h3>
                <p className="text-xs text-purple-100/80 leading-relaxed">
                  {currentDayEvents.length > 0
                    ? 'Review session prep, complete active assignments, and participate in peer code discussions to advance your verified scorecard.'
                    : 'No mandatory class sessions scheduled today. Use this window to sharpen weak capability dimensions in Practice.'}
                </p>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    onClick={() => {
                      setActiveTab('assessment');
                      onClose?.();
                    }}
                    className="w-full py-2.5 rounded-full bg-white text-secondary font-bold text-xs shadow hover:bg-purple-50 transition-all cursor-pointer text-center"
                  >
                    Open Assessments Hub
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab('practice');
                      onClose?.();
                    }}
                    className="w-full py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold text-xs transition-all cursor-pointer text-center border border-white/20"
                  >
                    Open Practice Exercises
                  </button>
                </div>
              </div>

              {/* Day Checklist */}
              <div className="flex flex-col gap-3">
                <h4 className="font-headline font-bold text-sm text-on-surface dark:text-white">
                  Scheduled for this Date
                </h4>
                {currentDayEvents.length === 0 ? (
                  <p className="text-xs text-on-surface-variant/60 font-mono italic">
                    No deadlines or live sessions on this day.
                  </p>
                ) : (
                  currentDayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => setActiveSession(ev)}
                      className="p-3.5 rounded-2xl bg-surface-container-lowest dark:bg-[#15151c] border border-outline-variant/30 flex items-center justify-between cursor-pointer hover:border-secondary/40 transition-all group"
                    >
                      <div className="min-w-0 pr-2">
                        <span className="font-bold text-xs block text-on-surface dark:text-white truncate group-hover:text-secondary transition-colors">
                          {ev.title}
                        </span>
                        <span className="text-[11px] text-on-surface-variant font-mono">
                          {ev.time} · {ev.instructor}
                        </span>
                      </div>
                      <span className="material-symbols-outlined text-secondary text-[18px]">
                        chevron_right
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: MONTHLY VIEW (STITCH LOOK AND FEEL) */}
      {viewMode === 'Monthly' && (
        <div className="bg-surface-container-lowest dark:bg-[#121215] rounded-[24px] border border-outline-variant/30 shadow-sm overflow-hidden flex flex-col">
          {/* Weekday headers matching Stitch */}
          <div className="grid grid-cols-7 border-b border-outline-variant/20 bg-surface-container-lowest dark:bg-[#121215]">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, idx) => (
              <div
                key={day}
                className={`py-4 text-center font-headline font-semibold text-on-surface-variant text-sm ${
                  idx < 6 ? 'border-r border-outline-variant/10' : ''
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          {/* 7-Column Month Grid */}
          <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-outline-variant/15">
            {/* Empty offset padding for days before day 1 */}
            {Array.from({ length: firstDayOfMonth }, (_, i) => (
              <div
                key={`empty-${i}`}
                className="min-h-[130px] bg-surface-container-low/20 p-2.5 opacity-30 select-none"
              />
            ))}

            {/* Days of current month */}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const dayDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), i + 1);
              const events = getEventsForDay(dayDate);
              const isSelected = isSameDay(dayDate, selectedDate);
              const isCurrent = isSameDay(dayDate, new Date());

              return (
                <div
                  key={i + 1}
                  onClick={() => setSelectedDate(dayDate)}
                  className={`min-h-[135px] p-2.5 flex flex-col justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-secondary-fixed/15'
                      : 'hover:bg-surface-container-low/50 dark:hover:bg-[#181822]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                        isCurrent
                          ? 'bg-secondary text-white shadow-xs'
                          : isSelected
                          ? 'bg-secondary-fixed text-on-secondary-fixed'
                          : 'text-on-surface dark:text-white'
                      }`}
                    >
                      {i + 1}
                    </span>
                    {events.length > 0 && (
                      <span className="w-2 h-2 rounded-full bg-secondary" />
                    )}
                  </div>

                  {/* Render mini Stitch cards in cell */}
                  <div className="flex flex-col gap-1.5 mt-1 overflow-hidden">
                    {events.slice(0, 2).map((ev) => {
                      const t = getThemeClasses(ev.theme);
                      return (
                        <div
                          key={ev.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveSession(ev);
                          }}
                          className={`rounded-[10px] p-1.5 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col gap-0.5 truncate ${t.bg} ${t.text}`}
                        >
                          <span className="text-[10px] font-bold leading-tight truncate">
                            {ev.title}
                          </span>
                          <span className={`text-[9px] font-mono ${t.tag}`}>{ev.time}</span>
                        </div>
                      );
                    })}

                    {events.length > 2 && (
                      <span className="text-[10px] font-mono text-on-surface-variant font-bold pl-1">
                        +{events.length - 2} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Month Footer */}
          <div className="p-4 border-t border-outline-variant/20 bg-surface-container-low/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-on-surface dark:text-white">Selected Date:</span>
              <span className="text-xs font-mono font-bold text-secondary">
                {selectedDate.toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
              <span className="text-xs text-on-surface-variant">
                ({currentDayEvents.length} milestones scheduled)
              </span>
            </div>

            <button
              onClick={() => setViewMode('Daily')}
              className="px-5 py-2 rounded-full bg-secondary text-white font-headline text-xs font-semibold shadow-xs hover:bg-secondary/90 transition-all cursor-pointer self-start sm:self-auto"
            >
              Open Daily View for This Date
            </button>
          </div>
        </div>
      )}

      {/* Interactive Session Detail Modal */}
      <ModalPortal isOpen={Boolean(activeSession)} onClose={() => setActiveSession(null)}>
        {activeSession && (
          <div className="w-full max-w-md bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 rounded-[28px] p-6 shadow-2xl flex flex-col gap-4 text-on-surface dark:text-white animate-scaleUp">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
              <span className="text-xs font-mono uppercase tracking-wider text-secondary font-bold">
                {activeSession.category || activeSession.type}
              </span>
              <button
                onClick={() => setActiveSession(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high dark:bg-white/10 flex items-center justify-center text-on-surface dark:text-white hover:bg-surface-container-highest transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <h2 className="font-headline font-bold text-xl text-on-surface dark:text-white">
                {activeSession.title}
              </h2>
              <div className="flex items-center gap-2 text-xs text-on-surface-variant mt-1">
                <span className="material-symbols-outlined text-[16px] text-secondary">
                  calendar_today
                </span>
                <span>
                  {new Date(activeSession.date).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}{' '}
                  at {activeSession.time}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-surface-container-low dark:bg-[#16161c] border border-outline-variant/20 flex flex-col gap-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant font-medium">Instructor / Faculty:</span>
                <span className="font-bold text-on-surface dark:text-white">
                  {activeSession.instructor}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant font-medium">Cohort / Class:</span>
                <span className="font-bold text-on-surface dark:text-white">
                  {activeSession.category || activeSession.location}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant font-medium">Status:</span>
                <span className="font-bold font-mono text-secondary">
                  {activeSession.status || 'UPCOMING'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => {
                  setActiveTab(
                    activeSession.type.toLowerCase().includes('assessment')
                      ? 'assessment'
                      : 'practice'
                  );
                  onClose?.();
                  setActiveSession(null);
                }}
                className="flex-1 py-2.5 px-4 rounded-full bg-secondary hover:bg-secondary/90 text-white font-semibold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                <span>
                  {activeSession.type.toLowerCase().includes('assessment')
                    ? 'Open Assessment'
                    : 'Open Practice Task'}
                </span>
              </button>
              <button
                onClick={() => setActiveSession(null)}
                className="py-2.5 px-4 rounded-full bg-surface-container-high dark:bg-white/10 hover:bg-surface-container-highest text-on-surface dark:text-white font-semibold text-xs transition-all cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
};
