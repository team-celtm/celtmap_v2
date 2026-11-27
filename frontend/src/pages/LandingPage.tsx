import React, { useEffect, useState } from 'react';
import { motion as Motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import AppIcon from '../components/AppIcon';
import CeltmLogo from '../components/CeltmLogo';
import { useNavigation } from '../context/NavigationContext';

const featurePerson1 = '/landing/feature-person1.png';
const featurePerson2 = '/landing/feature-person2.png';
const course1 = '/landing/course1.jpg';
const course2 = '/landing/course2.jpg';
const course3 = '/landing/course3.jpg';

const heroProfiles = [
  {image:'/avatars/avatar-1.png',name:'Build',role:'Software engineering',accent:'bg-google-blue'},
  {image:'/avatars/avatar-2.png',name:'Discover',role:'Data reasoning',accent:'bg-google-red'},
  {image:'/avatars/avatar-3.png',name:'Create',role:'Applied AI',accent:'bg-google-yellow'},
  {image:'/avatars/avatar-4.png',name:'Communicate',role:'Technical leadership',accent:'bg-google-green'},
  {image:'/avatars/avatar-5.png',name:'Deliver',role:'Reliable systems',accent:'bg-google-blue'},
];

const platformCards = [
  {
    image: course1,
    title: 'Skill Intelligence Dashboard',
    body: 'Readiness, role-fit, and folio movement come together in one calm overview.',
    chip: 'Live signal',
    accent: 'bg-google-red',
  },
  {
    image: course2,
    title: 'Assessment & Practice',
    body: 'Practice with structure, review with clarity, and surface stronger evidence faster.',
    chip: 'Learning workspace',
    accent: 'bg-google-blue',
  },
  {
    image: course3,
    title: 'Evidence-Based Learning Path',
    body: 'Turn gaps from real sessions into targeted next steps instead of generic training.',
    chip: 'Next actions',
    accent: 'bg-google-green',
  },
];

const featureRows = [
  {
    badge: 'Current Product',
    title: 'One connected practice flow from dashboard intelligence to portfolio improvement.',
    body:
      'CELTM connects evidence, assessments, learning paths, and teacher feedback so users can see what improved, what still needs work, and what belongs in the folio next.',
    image: featurePerson1,
    imageTone: 'bg-[#ccb9ff]',
    reverse: false,
  },
  {
    badge: 'Website Direction',
    title: 'From potential to performance, made measurable with context.',
    body:
      'The platform is designed around CELTM’s model of potential, readiness, and context. That means the next best action is tied to evidence, not intuition alone.',
    image: featurePerson2,
    imageTone: 'bg-[#7fe0c5]',
    reverse: true,
  },
];

const ecosystemCards = [
  {
    title: 'Progressive Colleges',
    body: 'Institutions reimagining placement outcomes and real-world skill readiness.',
    badge: 'Placement signal',
  },
  {
    title: 'Future-Ready Businesses',
    body: 'Teams prioritizing validated capability, adaptability, and intelligence.',
    badge: 'Talent discovery',
  },
  {
    title: 'Innovation-Driven Policymakers',
    body: 'Leaders building scalable, skills-based workforce systems with better data.',
    badge: 'Regional systems',
  },
  {
    title: 'Strategic Partners',
    body: 'Collaborators shaping national talent ecosystems around clearer employability proof.',
    badge: 'Long-horizon growth',
  },
];

const faqs = [
  {
    question: 'What does CELTM actually help users do?',
    answer:
      'CELTM helps users practice, track readiness, improve targeted skills, and translate progress into clearer employability and folio proof.',
  },
  {
    question: 'How is this different from generic interview prep?',
    answer:
      'The workflow is connected. Evidence, assessment results, role fit, and learning paths all feed each other rather than living in separate tools.',
  },
  {
    question: 'Who is CELTM built for?',
    answer:
      'It is built for institutions, teams, and individuals working on measurable skill growth, stronger talent discovery, and better deployment decisions.',
  },
  {
    question: 'What is the core model behind the platform?',
    answer:
      'CELTM’s direction combines potential, readiness, and context to move from knowledge toward measurable employability.',
  },
];

const reveal = {
  hidden: { opacity: 0, y: 28 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.78, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const Marquee = ({ words }: { words: string[] }) => (
  <div className="flex overflow-hidden whitespace-nowrap py-12 bg-slate-900/5 border-y border-slate-900/10">
    <Motion.div
      initial={{ x: "-50%" }}
      animate={{ x: 0 }}
      transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
      className="flex gap-12 items-center"
    >
      {[...words, ...words].map((word, i) => (
        <span key={i} className="moving-text-animation text-4xl md:text-6xl font-black italic tracking-tighter text-slate-900/20 px-4 uppercase">
          {word}
        </span>
      ))}
    </Motion.div>
  </div>
);

const ProfileMarquee = ({ profiles }: { profiles: typeof heroProfiles }) => (
  <div className="flex overflow-hidden whitespace-nowrap py-14 w-full">
    <Motion.div
      initial={{ x: 0 }}
      animate={{ x: "-50%" }}
      transition={{ duration: 45, repeat: Infinity, ease: "linear" }}
      className="flex gap-8 items-center px-4"
    >
      {[...profiles, ...profiles].map((profile, i) => (
        <div 
          key={i} 
          className="relative h-72 w-96 shrink-0 overflow-hidden rounded-[2.5rem] bg-white shadow-xl border border-slate-100 group transition-transform hover:scale-[1.05] hover:z-20 cursor-default"
        >
          <img
            src={profile.image} 
            alt={profile.name} 
            className="h-full w-full object-cover transition-all duration-500 group-hover:scale-110"
            loading="lazy"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-6 text-white group-hover:from-black/90 transition-all">
            <p className="text-xl font-display font-bold text-white tracking-tight">{profile.name}</p>
            <p className="text-sm font-sans text-google-blue font-semibold tracking-wide">{profile.role}</p>
          </div>
          <div className={`absolute top-4 right-4 h-10 w-10 rounded-full ${profile.accent} border-4 border-white shadow-lg group-hover:scale-110 transition-transform`} />
        </div>
      ))}
    </Motion.div>
  </div>
);

export const LandingPage: React.FC = () => {
  const reduceMotion = useReducedMotion();
  const [isScrolled, setIsScrolled] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const { navigateToLogin } = useNavigation();

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="landing-page-root relative min-h-screen bg-[#fbf6f0] text-slate-950 transition-colors duration-300 overflow-x-hidden">
      {/* Theme-Matched Ambient Corner Gradients (Google Blue, Yellow, Green, Red) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {/* Top-Left Corner: Google Blue & Purple Ambient Bloom */}
        <div 
          className="absolute -top-32 -left-32 w-[600px] h-[600px] rounded-full blur-[120px] opacity-80"
          style={{
            background: 'radial-gradient(circle at center, rgba(66, 133, 244, 0.28) 0%, rgba(124, 58, 237, 0.12) 40%, transparent 72%)',
          }}
        />

        {/* Top-Right Corner: Google Yellow & Amber Warm Bloom */}
        <div 
          className="absolute -top-32 -right-32 w-[640px] h-[640px] rounded-full blur-[130px] opacity-85"
          style={{
            background: 'radial-gradient(circle at center, rgba(251, 188, 5, 0.32) 0%, rgba(234, 67, 53, 0.12) 45%, transparent 72%)',
          }}
        />

        {/* Bottom-Left Corner: Google Green & Emerald Organic Bloom */}
        <div 
          className="absolute -bottom-32 -left-32 w-[620px] h-[620px] rounded-full blur-[120px] opacity-75"
          style={{
            background: 'radial-gradient(circle at center, rgba(52, 168, 83, 0.26) 0%, rgba(66, 133, 244, 0.10) 45%, transparent 72%)',
          }}
        />

        {/* Bottom-Right Corner: Google Red & Coral Radiant Bloom */}
        <div 
          className="absolute -bottom-32 -right-32 w-[640px] h-[640px] rounded-full blur-[130px] opacity-80"
          style={{
            background: 'radial-gradient(circle at center, rgba(234, 67, 53, 0.25) 0%, rgba(251, 188, 5, 0.12) 45%, transparent 72%)',
          }}
        />
      </div>

      <Motion.nav
        initial={reduceMotion ? undefined : { opacity: 0, y: -18 }}
        animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className={`fixed inset-x-0 top-0 z-40 transition-all duration-500 ${
          isScrolled
            ? 'border-b border-[#e9dfd5] bg-[#fbf6f0]/86 shadow-[0_18px_44px_rgba(131,108,87,0.08)] backdrop-blur-xl'
            : 'bg-transparent'
        }`}
      >
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 md:px-8">
          <button 
            type="button" 
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} 
            className="inline-flex items-center text-left focus:outline-none"
          >
            <CeltmLogo className="h-12 text-slate-900" />
          </button>

          <div className="flex items-center gap-4">
            <Motion.div
              whileHover={reduceMotion ? undefined : { y: -2 }}
              whileTap={reduceMotion ? undefined : { scale: 0.985 }}
            >
              <button
                type="button"
                onClick={navigateToLogin}
                className="inline-flex items-center rounded-full bg-google-blue px-6 py-3 text-sm font-semibold text-white shadow-[0_22px_46px_rgba(66,133,244,0.26)] transition hover:brightness-110 cursor-pointer"
              >
                Enter Login Page
              </button>
            </Motion.div>
          </div>
        </div>
      </Motion.nav>

      <main>
        <section className="relative overflow-hidden px-5 pb-0 pt-28 md:px-8 md:pt-32">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-[-4rem] top-10 h-56 w-56 rounded-full bg-[#ffc5b5]/45 blur-[110px]" />
            <div className="absolute right-[-4rem] top-16 h-72 w-72 rounded-full bg-[#bfd1ff]/55 blur-[125px]" />
          </div>

          <div className="mx-auto max-w-6xl">
            <Motion.div
              variants={reveal}
              initial="hidden"
              animate="visible"
              className="mx-auto max-w-5xl text-center"
            >
              <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#6d7aa6] shadow-sm">
                <AppIcon name="auto_awesome" className="h-4 w-4" />
                Designed for long-horizon capability systems
              </p>

              <h1 className="landing-editorial mx-auto max-w-5xl text-5xl font-bold leading-[0.98] tracking-tight text-slate-950 sm:text-6xl lg:text-8xl">
                What if talent could
                <br />
                <span className="relative inline-block">
                  speak for itself?
                  <Motion.svg
                    initial={reduceMotion ? undefined : { pathLength: 0, opacity: 0 }}
                    animate={reduceMotion ? undefined : { pathLength: 1, opacity: 1 }}
                    transition={{ delay: 0.45, duration: 0.9, ease: 'easeOut' }}
                    className="absolute -bottom-2 left-2 h-4 w-[92%]"
                    viewBox="0 0 240 20"
                    fill="none"
                  >
                    <path
                      d="M4 13C64 4 176 4 236 14"
                      stroke="#ff8b96"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </Motion.svg>
                </span>
              </h1>

              <p className="mx-auto mt-7 max-w-3xl text-lg leading-8 text-slate-600">
                We built the system that listens. CELTM is building a skill-based intelligence
                layer that helps users discover who&apos;s ready, develop who&apos;s rising, and
                deploy who matters.
              </p>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
                <Motion.div
                  whileHover={reduceMotion ? undefined : { y: -3, scale: 1.02 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                >
                  <button
                    type="button"
                    onClick={navigateToLogin}
                    className="inline-flex items-center gap-2 rounded-full bg-google-blue px-7 py-4 text-sm font-semibold text-white shadow-[0_20px_46px_rgba(66,133,244,0.26)] transition hover:brightness-110 cursor-pointer"
                  >
                    CELTMAP
                    <AppIcon name="arrow_forward" className="h-4 w-4" />
                  </button>
                </Motion.div>

                <Motion.div
                  whileHover={reduceMotion ? undefined : { y: -3 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                >
                  <a
                    href="#platform"
                    className="inline-flex items-center gap-2 rounded-full border border-[#e4d8cb] bg-white/90 px-7 py-4 text-sm font-semibold text-slate-700 transition hover:border-[#cfd5ff] hover:text-[#4961ff]"
                  >
                    See the platform
                  </a>
                </Motion.div>
              </div>
            </Motion.div>
          </div>
          
          <div className="mt-14 w-screen relative left-1/2 -translate-x-1/2 z-10">
            <ProfileMarquee profiles={heroProfiles} />
          </div>
        </section>

        <div className="bg-white py-12">
          <Marquee words={["Authentic Performance", "Measurable Growth", "Deployable Ready", "Future Skills"]} />
        </div>

        {/* The New Talent Equation (Google Red Wave Section) */}
        <section className="relative overflow-hidden bg-google-red px-5 pt-28 pb-32 md:px-8 md:pt-36 md:pb-40">
          {/* Top Organic Wave Transition (from white #ffffff into red) */}
          <div className="pointer-events-none absolute top-0 left-0 right-0 overflow-hidden leading-none z-0">
            <svg viewBox="0 0 1440 100" preserveAspectRatio="none" fill="none" className="w-full h-16 sm:h-20 md:h-28">
              <path d="M0 0H1440V44C1080 10 720 90 360 44C180 20 60 40 0 44V0Z" fill="#ffffff" />
            </svg>
          </div>

          <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:items-center relative z-10">
            <Motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.3 }}
              variants={reveal}
              className="text-slate-950"
            >
              <p className="mb-5 inline-flex rounded-full border border-slate-950/18 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-900/70">
                The New Talent Equation
              </p>
              <h2 className="landing-editorial max-w-4xl text-4xl font-bold leading-[1.08] md:text-6xl">
                From potential to performance, made measurable.
              </h2>
              <p className="mt-6 max-w-2xl text-base leading-8 text-slate-900/72">
                CELTM works at the intersection of capability, readiness, and opportunity. The
                goal is not generic training. It is measurable workforce progress that can be
                surfaced, developed, and deployed with more clarity.
              </p>
            </Motion.div>

            <Motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              {[
                ['Potential', 'Innate capability and learning capacity'],
                ['Readiness', 'Current skill level and preparedness'],
                ['Context', 'Market demand and deployable fit'],
                ['True Employability', 'A clearer signal of who is ready now'],
              ].map(([title, body], index) => (
                <Motion.div
                  key={title}
                  whileHover={{ 
                    scale: 1.03, 
                    backgroundColor: '#ffffff',
                    boxShadow: '0 20px 40px rgba(0,0,0,0.1)',
                    transition: { duration: 0.2, ease: "easeOut" }
                  }}
                  transition={{
                    duration: 0.5,
                    delay: index * 0.05,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group cursor-pointer rounded-[2.2rem] border border-slate-950/10 bg-white/90 p-6 shadow-[0_16px_34px_rgba(138,85,63,0.12)] backdrop-blur-md will-change-transform"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex-1">
                      <p className="text-xl font-display font-bold text-slate-950 group-hover:text-google-blue transition-colors tracking-tight">{title}</p>
                      <p className="mt-1.5 text-sm leading-6 text-slate-700 font-sans font-normal">{body}</p>
                    </div>
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-slate-950/12 bg-white text-slate-800 shadow-sm group-hover:border-google-blue group-hover:text-google-blue group-hover:rotate-12 transition-all duration-300">
                      <span className="text-xl font-bold">{index < 3 ? '×' : '='}</span>
                    </div>
                  </div>
                </Motion.div>
              ))}
            </Motion.div>
          </div>

          {/* Bottom Organic Wave Transition (from red into cream #fffdf9) */}
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 overflow-hidden leading-none z-0">
            <svg viewBox="0 0 1440 100" preserveAspectRatio="none" fill="none" className="w-full h-16 sm:h-20 md:h-28">
              <path d="M0 56C360 10 720 90 1080 56C1260 40 1380 60 1440 56V100H0V56Z" fill="#fffdf9" />
            </svg>
          </div>
        </section>

        <section id="platform" className="bg-[#fffdf9] px-5 py-20 md:px-8">
          <div className="mx-auto max-w-6xl">
            <Motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              variants={reveal}
              className="mb-10 flex flex-col gap-6 md:flex-row md:items-end md:justify-between"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#7280ad]">
                  Inside CELTM
                </p>
                <h2 className="landing-editorial mt-3 text-4xl font-bold leading-tight text-slate-950 md:text-6xl">
                  Build skill signals with a cleaner, calmer product flow.
                </h2>
              </div>
            </Motion.div>

            <div className="grid gap-6 lg:grid-cols-3">
              {platformCards.map((card, index) => (
                <Motion.article
                  key={card.title}
                  initial={{ opacity: 0, y: 34 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{
                    duration: 0.72,
                    delay: index * 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  whileHover={reduceMotion ? undefined : { y: -8 }}
                  className="overflow-hidden rounded-[2rem] bg-[#15131f] text-white shadow-[0_24px_56px_rgba(20,16,31,0.18)] flex flex-col justify-between"
                >
                  <div className="relative h-64 overflow-hidden">
                    <img
                      src={card.image}
                      alt={card.title}
                      className="h-full w-full object-cover transition duration-500 hover:scale-[1.04]"
                      loading="lazy"
                    />
                  </div>
                  <div className="space-y-4 p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <span className={`inline-flex rounded-full px-4 py-1.5 text-xs font-semibold text-slate-950 ${card.accent}`}>
                        {card.chip}
                      </span>
                      <h3 className="landing-editorial text-3xl font-bold leading-tight mt-3">{card.title}</h3>
                      <p className="text-sm leading-7 text-white/72 mt-2">{card.body}</p>
                    </div>
                  </div>
                </Motion.article>
              ))}
            </div>
          </div>
        </section>

        <section id="stories" className="bg-[#fffdf9] px-5 pb-20 md:px-8">
          <div className="mx-auto max-w-6xl space-y-20">
            {featureRows.map((row) => (
              <Motion.div
                key={row.title}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
                className={`grid gap-12 md:grid-cols-2 md:items-center ${
                  row.reverse ? 'md:[&>*:first-child]:order-2' : ''
                }`}
              >
                <div className="space-y-5">
                  <span className="inline-flex rounded-full bg-[#e8ddff] px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#5b57bf]">
                    {row.badge}
                  </span>
                  <h2 className="landing-editorial text-4xl font-bold leading-tight text-slate-950 md:text-5xl">
                    {row.title}
                  </h2>
                  <p className="max-w-xl text-base leading-8 text-slate-600">
                    {row.body}
                  </p>
                </div>

                <div className="flex justify-center">
                  <div
                    className={`relative h-[27rem] w-full max-w-[28rem] overflow-hidden rounded-[2.4rem] ${row.imageTone} shadow-[0_22px_56px_rgba(116,96,85,0.14)]`}
                  >
                    <img
                      src={row.image}
                      alt={row.title}
                      className="h-full w-full object-cover object-top"
                      loading="lazy"
                    />
                  </div>
                </div>
              </Motion.div>
            ))}
          </div>
        </section>

        {/* Who We Work With (Google Green Wave Section) */}
        <section className="relative overflow-hidden bg-google-green px-5 pt-28 pb-36 md:px-8 md:pt-36 md:pb-44 mt-16">
          {/* Top Organic Wave Transition (from cream #fffdf9 into green) */}
          <div className="pointer-events-none absolute top-0 left-0 right-0 overflow-hidden leading-none z-0">
            <svg viewBox="0 0 1440 100" preserveAspectRatio="none" fill="none" className="w-full h-16 sm:h-20 md:h-28">
              <path d="M0 0H1440V44C1080 10 720 90 360 44C180 20 60 40 0 44V0Z" fill="#fffdf9" />
            </svg>
          </div>

          <div className="mx-auto grid max-w-6xl gap-12 md:grid-cols-[0.9fr_1.1fr] relative z-10 items-center">
            <Motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              variants={reveal}
            >
              <h2 className="landing-editorial text-4xl font-bold leading-tight text-slate-950 md:text-6xl">
                Who we work with shapes how the product scales.
              </h2>
              <p className="mt-5 max-w-md text-base leading-8 text-slate-950/80 font-medium">
                CELTM is built for institutions, teams, and ecosystem builders who want talent
                decisions to be grounded in signal, growth, and context.
              </p>
              <button
                type="button"
                onClick={navigateToLogin}
                className="mt-8 inline-flex items-center gap-2 rounded-full border-2 border-slate-950/20 bg-white/95 px-7 py-3.5 text-sm font-bold text-slate-950 shadow-md transition hover:bg-white hover:scale-105 active:scale-95 cursor-pointer"
              >
                Enter the workspace
                <AppIcon name="arrow_forward" className="h-4 w-4" />
              </button>
            </Motion.div>

            <div className="space-y-4">
              {ecosystemCards.map((card, index) => (
                <Motion.div
                  key={card.title}
                  initial={{ opacity: 0, y: 32 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  whileHover={{ 
                    scale: 1.025, 
                    backgroundColor: '#ffffff',
                    boxShadow: '0 20px 50px rgba(0,0,0,0.12)',
                    transition: { duration: 0.2, ease: "easeOut" }
                  }}
                  transition={{
                    duration: 0.6,
                    delay: index * 0.1,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group flex cursor-pointer items-center gap-6 rounded-[2.25rem] border border-white/60 bg-white/95 p-6 shadow-[0_20px_40px_rgba(33,56,51,0.08)] backdrop-blur-md will-change-transform"
                >
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4285F4] to-[#EA4335] text-white shadow-lg transition-transform group-hover:rotate-6">
                    <AppIcon
                      name={index === 0 ? 'school' : index === 1 ? 'architecture' : index === 2 ? 'language' : 'hub'}
                      className="h-7 w-7 text-white stroke-[2.2]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xl font-display font-bold text-slate-950 transition-colors group-hover:text-google-blue tracking-tight">
                        {card.title}
                      </p>
                      <span className="hidden rounded-full border border-slate-950/10 bg-slate-950/5 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-slate-700 sm:block">
                        {card.badge}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-6 font-sans text-slate-600">
                      {card.body}
                    </p>
                  </div>
                </Motion.div>
              ))}
            </div>
          </div>

          {/* Bottom Organic Wave Transition (from green into white #ffffff) */}
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 overflow-hidden leading-none z-0">
            <svg viewBox="0 0 1440 100" preserveAspectRatio="none" fill="none" className="w-full h-16 sm:h-20 md:h-28">
              <path d="M0 56C360 10 720 90 1080 56C1260 40 1380 60 1440 56V100H0V56Z" fill="#ffffff" />
            </svg>
          </div>
        </section>

        <section className="bg-white px-5 py-20 md:px-8">
          <div className="mx-auto max-w-3xl">
            <Motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              variants={reveal}
              className="text-center"
            >
              <h2 className="landing-editorial text-4xl font-bold leading-tight text-slate-950 md:text-6xl">
                Frequently asked questions
              </h2>
            </Motion.div>

            <div className="mt-10 space-y-4">
              {faqs.map((faq, index) => {
                const isOpen = openFaq === index;

                return (
                  <Motion.div
                    key={faq.question}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{
                      duration: 0.45,
                      delay: index * 0.04,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className={`overflow-hidden border transition-all duration-300 ${
                      isOpen
                        ? 'rounded-[2rem] border-[#d8ccc0] bg-white shadow-[0_12px_36px_rgba(131,108,87,0.08)]'
                        : 'rounded-full border-[#eadfd4] bg-white/80 hover:bg-white hover:border-[#ded1c3] shadow-sm'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : index)}
                      className="group flex w-full items-center justify-between gap-4 px-6 py-5 text-left focus:outline-none cursor-pointer active:scale-[0.99] transition-transform duration-150"
                    >
                      <span className={`font-display text-sm md:text-base tracking-tight transition-colors duration-200 ${
                        isOpen ? 'text-slate-950 font-bold' : 'text-slate-800 font-semibold group-hover:text-slate-950'
                      }`}>
                        {faq.question}
                      </span>
                      <Motion.span
                        animate={{ rotate: isOpen ? 45 : 0 }}
                        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${
                          isOpen
                            ? 'border-slate-800 bg-slate-900 text-white shadow-sm'
                            : 'border-slate-300 bg-slate-50 text-slate-700 group-hover:border-slate-400 group-hover:bg-slate-100'
                        }`}
                      >
                        <AppIcon name="add" className="h-4 w-4" />
                      </Motion.span>
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <Motion.div
                          key="answer-content"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="px-6 pb-6 pt-1 text-sm leading-7 text-slate-600 font-normal border-t border-slate-100/70 mt-1">
                            {faq.answer}
                          </div>
                        </Motion.div>
                      )}
                    </AnimatePresence>
                  </Motion.div>
                );
              })}
            </div>
          </div>
        </section>

        <section 
          className="landing-cta-section px-5 pb-20 md:px-8 transition-colors" 
          style={{ backgroundColor: '#fffdf9' }}
        >
          <div className="mx-auto max-w-6xl rounded-[2.6rem] bg-google-blue px-6 py-14 text-center text-white shadow-[0_26px_70px_rgba(66,133,244,0.3)] md:px-12 md:py-16">
            <Motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.25 }}
              variants={reveal}
            >
              <h2 className="landing-editorial text-4xl font-bold leading-tight md:text-6xl">
                Join CELTM and grow stronger skill signals.
              </h2>
              <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-white/78">
                Practice smarter, track readiness shifts, and turn better sessions into clearer
                portfolio evidence inside the workspace.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={navigateToLogin}
                  className="rounded-full bg-white px-7 py-4 text-sm font-semibold text-[#4961ff] transition hover:bg-[#f4f6ff] cursor-pointer"
                >
                  Enter Login Page
                </button>
                <a
                  href="https://www.celtm.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-white/24 px-7 py-4 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  Visit CELTM website
                </a>
              </div>
            </Motion.div>
          </div>
        </section>
      </main>

      <footer 
        className="border-t border-[#eadfd4] px-5 py-10 md:px-8" 
        style={{ backgroundColor: '#fffdf9' }}
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-md">
            <CeltmLogo className="h-11 text-slate-900" />
            <p className="mt-4 text-sm leading-7 text-slate-600">
              CELTM works at the intersection of capability, readiness, and opportunity, helping
              institutions, organizations, and individuals engage with more clarity and purpose.
            </p>
          </div>

          <div className="grid gap-8 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
                Contact
              </p>
              <div className="mt-4 space-y-2 text-sm text-slate-600">
                <p>+91 079-45930555</p>
                <p>team@celtm.com</p>
              </div>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
                Address
              </p>
              <div className="mt-4 space-y-2 text-sm text-slate-600">
                <p>E-704, Titanium City Center</p>
                <p>Nr Income Tax Office, Satellite</p>
                <p>Ahmedabad - 380015</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto mt-8 flex max-w-6xl flex-col gap-3 border-t border-[#eadfd4] pt-6 text-xs text-slate-500 md:flex-row md:items-center md:justify-between">
          <span>(c) 2026 CELTM Global Pvt Ltd. All rights reserved.</span>
          <span>Designed for long-horizon capability systems.</span>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;

