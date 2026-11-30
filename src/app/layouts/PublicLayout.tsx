import { Link, Outlet } from 'react-router-dom'
import { GraduationCap } from 'lucide-react'

export function PublicLayout() {
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8">
          <Link to="/" className="flex items-center gap-3 text-slate-950">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#123b68] text-white">
              <GraduationCap size={22} />
            </span>
            <div className="leading-tight">
              <p className="font-bold">North Valley Academy</p>
              <p className="text-xs text-slate-500">Knowledge • Character • Service</p>
            </div>
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="/#about" className="hover:text-slate-950">About</a>
            <a href="/#academics" className="hover:text-slate-950">Academics</a>
            <a href="/#life" className="hover:text-slate-950">Our values</a>
            <a href="/#admissions" className="hover:text-slate-950">Admissions</a>
            <Link to="/login" className="rounded-lg bg-[#123b68] px-4 py-2.5 text-white hover:bg-[#0d3157]">Portal Login</Link>
          </nav>
        </div>
        <nav aria-label="Mobile navigation" className="border-t border-slate-100 md:hidden">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-5 gap-y-2 px-5 py-3 text-sm font-medium text-slate-600">
            <a href="/#about" className="hover:text-slate-950">About</a>
            <a href="/#academics" className="hover:text-slate-950">Academics</a>
            <a href="/#life" className="hover:text-slate-950">Our values</a>
            <a href="/#admissions" className="hover:text-slate-950">Admissions</a>
            <Link to="/login" className="w-fit rounded-lg bg-[#123b68] px-3 py-2 text-white">Portal Login</Link>
          </div>
        </nav>
      </header>
      <Outlet />
    </div>
  )
}
