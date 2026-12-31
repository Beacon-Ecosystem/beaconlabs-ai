import { useEffect } from "react";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import content from "@shared/companyPages.json";

function CompanyPage({ kind }: { kind: "about" | "contact" }) {
  const page = content[kind];
  useEffect(() => { document.title = page.title; }, [page.title]);
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <Navbar />
      <main className="px-6 py-28">
        <article className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-white/[0.03] p-7 sm:p-10">
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.18em] text-[#00d4ff]">Beacon Labs</p>
          <h1 className="mb-6 text-4xl font-bold">{page.title}</h1>
          <p className="mb-8 text-lg leading-relaxed text-gray-300">{page.intro}</p>
          <div className="space-y-8 text-gray-300 leading-relaxed">
            <section>
              <h2 className="mb-2 text-xl font-semibold text-white">{kind === "contact" ? "Email and location" : "Contact and location"}</h2>
              <address className="not-italic">
                Beacon Labs, a Beacon Momentum LLC company<br />
                Cheshire, MA<br />
                <a className="break-all text-[#00d4ff] underline" href="mailto:admin@beaconmomentum.com">admin@beaconmomentum.com</a>
              </address>
            </section>
            {page.sections.map((s) => (
              <section key={s.heading}>
                <h2 className="mb-2 text-xl font-semibold text-white">{s.heading}</h2>
                <p>{s.text}</p>
              </section>
            ))}
          </div>
          <nav aria-label="Related pages" className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/10 pt-6 text-[#00d4ff] underline">
            <a href={kind === "about" ? "/contact" : "/about"}>{kind === "about" ? "Contact" : "About"}</a>
            <a href="/founder-brief">Founder briefing</a>
            <a href="/signal-check">Free Signal Check preview</a>
            <a href="/signal-check/full">Full Signal Check</a>
            <a href="/privacy">Privacy notice</a>
          </nav>
        </article>
      </main>
      <Footer />
    </div>
  );
}
export function About() { return <CompanyPage kind="about" />; }
export function Contact() { return <CompanyPage kind="contact" />; }
