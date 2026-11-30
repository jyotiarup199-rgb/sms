import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, Heart, Sparkles, Users } from 'lucide-react'

const learningPillars = [
  {
    icon: BookOpen,
    title: 'Strong foundations',
    text: 'Build knowledge, ask thoughtful questions and develop the confidence to keep learning.',
  },
  {
    icon: Heart,
    title: 'Character and care',
    text: 'Grow in empathy, responsibility and respect for the people and world around us.',
  },
  {
    icon: Sparkles,
    title: 'Room to discover',
    text: 'Make space for creativity, new interests and the many ways every learner can shine.',
  },
]

export function HomePage() {
  return (
    <main>
      <section className="relative isolate overflow-hidden bg-[#102c46] text-white">
        <img
          src="/images/classroom.jpg"
          alt="Students learning together in a bright classroom"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0b2338]/95 via-[#0b2338]/85 to-[#0b2338]/35" />
        <div className="mx-auto grid min-h-[590px] max-w-7xl items-center gap-12 px-5 py-20 lg:grid-cols-[1.05fr_.95fr] lg:px-8">
          <div className="max-w-2xl">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm font-medium backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-teal-300" />
              Admissions open for 2026–27
            </p>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Room to wonder.
              <br />
              Support to thrive.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-200">
              At North Valley Academy, learning is about more than what happens in a
              classroom. We bring knowledge, character and service together to help
              each learner find their path.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <a
                href="#admissions"
                className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-5 py-3 font-semibold text-white transition hover:bg-teal-400"
              >
                Explore admissions <ArrowRight size={18} />
              </a>
              <a
                href="#about"
                className="rounded-lg border border-white/35 px-5 py-3 font-semibold transition hover:bg-white/10"
              >
                Discover our school
              </a>
            </div>
          </div>
          <div className="hidden lg:flex lg:items-end lg:justify-end">
            <div className="max-w-xs rounded-2xl border border-white/20 bg-[#102c46]/75 p-6 shadow-2xl backdrop-blur">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-teal-400/20 text-teal-200">
                <Users size={22} />
              </span>
              <p className="mt-5 text-xl font-semibold">Known, encouraged, inspired</p>
              <p className="mt-2 text-sm leading-6 text-slate-200">
                A welcoming school community where every learner is encouraged to
                take their next step.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="about" className="scroll-mt-24 bg-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 lg:grid-cols-2 lg:px-8 lg:py-24">
          <div className="relative">
            <img
              src="/images/independent-learning.jpg"
              alt="A student concentrating on a learning activity"
              className="h-[340px] w-full rounded-3xl object-cover shadow-lg sm:h-[430px]"
              loading="lazy"
            />
            <div className="absolute -bottom-5 right-5 rounded-2xl bg-white px-5 py-4 shadow-xl sm:right-8">
              <p className="text-sm font-bold uppercase tracking-wider text-teal-700">
                Knowledge • Character • Service
              </p>
              <p className="mt-1 text-sm text-slate-600">The values behind our name</p>
            </div>
          </div>
          <div className="lg:pl-4">
            <p className="text-sm font-bold uppercase tracking-[.2em] text-teal-700">
              Welcome to North Valley Academy
            </p>
            <h2 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:text-4xl">
              A school community with learning at its heart
            </h2>
            <p className="mt-5 leading-7 text-slate-600">
              We believe a great education helps young people understand the world
              and discover how they can contribute to it. That starts with
              thoughtful teaching, meaningful relationships and a community that
              makes space for every learner to grow.
            </p>
            <p className="mt-4 leading-7 text-slate-600">
              Our approach brings academic learning together with kindness,
              curiosity and a sense of responsibility—so students can build skills
              for today and confidence for the future.
            </p>
            <a
              href="#our-approach"
              className="mt-7 inline-flex items-center gap-2 font-semibold text-[#123b68] hover:text-teal-700"
            >
              What guides us <ArrowRight size={18} />
            </a>
          </div>
        </div>
      </section>

      <section id="academics" className="scroll-mt-24 bg-slate-50">
        <div className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-sm font-bold uppercase tracking-[.2em] text-teal-700">
              Learning at NVA
            </p>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Learning that builds confidence
            </h2>
            <p className="mt-4 leading-7 text-slate-600">
              A meaningful school experience nurtures the whole person. These
              guiding principles shape the way we think about learning and growth.
            </p>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {learningPillars.map(({ icon: Icon, title, text }) => (
              <article
                key={title}
                className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-teal-50 text-teal-700">
                  <Icon size={23} />
                </span>
                <h3 className="mt-5 text-xl font-bold text-slate-950">{title}</h3>
                <p className="mt-3 leading-7 text-slate-600">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="our-approach" className="scroll-mt-24 bg-white">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-20 lg:grid-cols-[.9fr_1.1fr] lg:items-center lg:px-8 lg:py-24">
          <div>
            <p className="text-sm font-bold uppercase tracking-[.2em] text-teal-700">
              More than the classroom
            </p>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Grow into your own possibilities
            </h2>
            <p className="mt-5 leading-7 text-slate-600">
              Each learner brings a different perspective, pace and set of
              interests. We value the small everyday moments—trying something new,
              helping a classmate, asking one more question—that build a lasting
              love of learning.
            </p>
            <p className="mt-4 leading-7 text-slate-600">
              Our school values are a reminder to look beyond individual success:
              learn with purpose, treat others with care and use your strengths to
              make a positive difference.
            </p>
          </div>
          <div id="life" className="scroll-mt-24 rounded-3xl bg-[#102c46] p-8 text-white sm:p-10">
            <p className="text-sm font-bold uppercase tracking-[.2em] text-teal-300">
              A whole-school outlook
            </p>
            <div className="mt-7 space-y-6">
              {[
                ['Learn with curiosity', 'Welcome ideas, explore questions and keep an open mind.'],
                ['Act with kindness', 'Build a community grounded in respect, empathy and belonging.'],
                ['Contribute with purpose', 'Recognise your strengths and use them in service of others.'],
              ].map(([title, text]) => (
                <div key={title} className="border-l-2 border-teal-400 pl-5">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-300">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="admissions" className="scroll-mt-24 bg-teal-50">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-16 sm:py-20 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-bold uppercase tracking-[.2em] text-teal-700">
              Admissions 2026–27
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Take the first step with us
            </h2>
            <p className="mt-4 leading-7 text-slate-600">
              Get to know our school, explore whether it is the right fit for your
              family and connect with us about the next steps in the admissions
              process.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-lg bg-[#123b68] px-5 py-3 font-semibold text-white transition hover:bg-[#0d3157]"
            >
              School portal <ArrowRight size={18} />
            </Link>
            <a
              href="#about"
              className="rounded-lg border border-slate-300 bg-white px-5 py-3 font-semibold text-slate-800 transition hover:border-teal-600"
            >
              Explore the school
            </a>
          </div>
        </div>
      </section>

      <footer className="bg-[#0b2338] text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-10 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <div>
            <p className="font-bold">North Valley Academy</p>
            <p className="mt-1 text-sm text-slate-300">Knowledge • Character • Service</p>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-200">
            <a href="#about" className="hover:text-white">About</a>
            <a href="#academics" className="hover:text-white">Learning</a>
            <a href="#life" className="hover:text-white">Our values</a>
            <a href="#admissions" className="hover:text-white">Admissions</a>
            <Link to="/login" className="hover:text-white">School portal</Link>
          </nav>
        </div>
      </footer>
    </main>
  )
}
