import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, Mail, ShieldCheck } from "lucide-react";
import leaders from "../data/leaders.json";
import NotFound from "./NotFound";

const logo = "/images/ajp-emblem.png";

type LeaderMember = {
  slug: string;
  number: string;
  name: string;
  role: string;
  bio: string;
  portfolio: string;
  photoUrl?: string;
};

type MemberProfileProps = { slug: string };

export default function MemberProfile({ slug }: MemberProfileProps) {
  const [member, setMember] = useState<LeaderMember | null>(
    () => (leaders as LeaderMember[]).find((entry) => entry.slug === slug) ?? null
  );
  const [photoFailed, setPhotoFailed] = useState(false);

  useEffect(() => {
    setPhotoFailed(false);
    const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
    fetch(`${base}/api/public/content`)
      .then((response) => { if (!response.ok) throw new Error("Content unavailable"); return response.json(); })
      .then((data) => {
        if (Array.isArray(data.leaders)) {
          const matched = data.leaders.find((entry: LeaderMember) => entry.slug === slug) ?? null;
          setMember(matched);
          setPhotoFailed(false);
        }
      })
      .catch(() => {});
  }, [slug]);

  if (!member) return <NotFound />;

  const biography = member.bio.trim();
  const portfolio = member.portfolio.trim();
  const photoUrl = member.photoUrl?.trim() || "";
  const showPhoto = Boolean(photoUrl && !photoFailed);

  return (
    <main className="member-profile-page">
      <div className="topline">
        <span>Azad Janta Party <span className="topline-dot">/</span> AJP</span>
        <span className="topline-note"><span className="status-dot" /> Leadership profile</span>
      </div>
      <header className="site-header profile-header">
        <a className="brand" href="/#home" aria-label="Azad Janta Party home">
          <img src={logo} alt="Azad Janta Party torch emblem" />
          <span className="brand-copy"><strong>AZAD JANTA PARTY</strong><small>THE PEOPLE. THE FUTURE.</small></span>
        </a>
        <nav className="profile-nav" aria-label="Profile navigation">
          <a className="nav-link" href="/#leadership"><ArrowLeft size={15} /> All leadership</a>
          <a className="nav-cta" href="/#get-involved">Get involved <ArrowUpRight size={15} /></a>
        </nav>
      </header>

      <section className="member-profile-hero" aria-labelledby="member-heading">
        <div className="member-profile-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> AJP LEADERSHIP <span className="eyebrow-index">PROFILE {member.number}</span></div>
          <a className="member-back-link" href="/#leadership"><ArrowLeft size={14} /> Back to all leaders</a>
          <h1 id="member-heading">{member.name}</h1>
          <p className="member-profile-role">{member.role}</p>
          <p className="member-profile-intro">A member of the Azad Janta Party leadership. This page presents the role listed in AJP’s directory and provides space for an approved biography and further profile details.</p>
          <a className="text-link" href="mailto:jantapartyazad@gmail.com?subject=AJP%20leadership%20profile"><Mail size={15} /> Contact AJP about this profile <ArrowUpRight size={15} /></a>
        </div>
        <div
          className={`member-portrait-panel${showPhoto ? " has-photo" : ""}`}
          aria-label={showPhoto ? `Portrait of ${member.name}` : `Profile monogram for ${member.name}`}
        >
          {showPhoto ? (
            <>
              <img
                className="member-portrait-photo"
                src={photoUrl}
                alt={`Portrait of ${member.name}`}
                onError={() => setPhotoFailed(true)}
              />
              <div className="member-portrait-scrim" aria-hidden="true" />
            </>
          ) : (
            <>
              <div className="member-portrait-orbit member-portrait-orbit-one" />
              <div className="member-portrait-orbit member-portrait-orbit-two" />
              <div className="member-monogram">{member.name.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div>
            </>
          )}
          <span className="portrait-caption">AJP <span>·</span> {member.number}</span>
          <img className="portrait-party-mark" src={logo} alt="" />
        </div>
      </section>

      <section className="member-profile-details" aria-label="Member information">
        <div className="member-info-card">
          <span className="section-kicker">OFFICE / DEPARTMENT</span>
          <h2>{member.role}</h2>
          <p>
            {/president/i.test(member.role)
              ? `The AJP leadership directory identifies ${member.name} as the party’s ${member.role}.`
              : `The AJP leadership directory lists ${member.name} in ${member.role}.`}
            {" "}This profile is designed to hold verified information about their role and work with the party.
          </p>
        </div>
        <div className="member-info-card member-bio-card">
          <span className="section-kicker">BIOGRAPHY & PROFILE</span>
          <h2>{biography ? "About " + member.name : "An introduction in progress."}</h2>
          <p>{biography || "An official personal biography has not yet been provided. To keep this page accurate, we have not added unverified claims about personal background, education, experience or achievements."}</p>
          {portfolio && <div className="member-portfolio"><span>PORTFOLIO & RESPONSIBILITIES</span><p>{portfolio}</p></div>}
        </div>
        <div className="member-accuracy-note"><ShieldCheck size={18} /><p><strong>Accuracy matters.</strong> Authorized administrators can update approved biography, portfolio and portrait photo information through the AJP admin dashboard.</p></div>
      </section>

      <section className="member-next-step">
        <span className="section-kicker section-kicker-light">AZAD JANTA PARTY</span>
        <h2>Meet the people<br /><em>shaping AJP.</em></h2>
        <a className="text-link" href="/#leadership">Explore the full leadership team <span className="round-arrow"><ArrowLeft size={15} /></span></a>
      </section>
      <footer className="site-footer">
        <a className="footer-brand" href="/#home"><img src={logo} alt="" /><span>AZAD JANTA PARTY<small>AJP · EST. 3 OCTOBER 2026</small></span></a>
        <p className="footer-quote">“Money is a terrible master but an excellent servant.”</p>
        <a className="back-to-top" href="/#leadership">ALL LEADERS <span>↑</span></a>
        <div className="footer-bottom"><span>© 2026 AZAD JANTA PARTY</span><a href="mailto:jantapartyazad@gmail.com">JANTAPARTYAZAD@GMAIL.COM</a><span>MADE TO GROW WITH THE PEOPLE</span></div>
      </footer>
    </main>
  );
}
