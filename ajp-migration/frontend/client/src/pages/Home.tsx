import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowDown, ArrowRight, ArrowUpRight, Banknote, BookOpen, CalendarDays, Cpu,
  Handshake, HeartHandshake, Mail, Menu, MonitorUp, ShieldCheck, Users, X,
} from "lucide-react";
import initialLeaders from "../data/leaders.json";

const logo = "/images/ajp-emblem.png";
const movementImage = "/images/ajp-vision-artwork.png";

const navigation = [
  { href: "#home", label: "Home" },
  { href: "#party", label: "The party" },
  { href: "#vision", label: "Our vision" },
  { href: "#leadership", label: "Leadership" },
  { href: "#press", label: "Press" },
  { href: "#contact", label: "Contact" },
];

const priorities = [
  {
    number: "01", title: "Economic empowerment", phrase: "Wealth for the common good.",
    copy: "An economy should open doors for ordinary people. AJP’s stated priority is to put prosperity to work for shared opportunity and broad-based wellbeing.",
    icon: Handshake, tone: "saffron",
  },
  {
    number: "02", title: "Education reform", phrase: "A stronger foundation for every future.",
    copy: "A knowledgeable generation is built through learning that equips people to think, participate and meet the challenges of a changing world.",
    icon: BookOpen, tone: "green",
  },
  {
    number: "03", title: "Technological advancement", phrase: "Opportunity in a connected India.",
    copy: "Technology can expand access when its benefits are within reach. AJP’s priority is to help bridge the digital divide and widen participation.",
    icon: MonitorUp, tone: "blue",
  },
  {
    number: "04", title: "Social unity", phrase: "One People, One Power.",
    copy: "A shared future depends on mutual respect and a strong sense of belonging. AJP’s vision is to strengthen the bonds that bring people together.",
    icon: ShieldCheck, tone: "maroon",
  },
];

const initialPressReleases = [
  {
    date: "03 OCT 2026", dateTime: "2026-10-03", category: "PARTY FOUNDATION", title: "Azad Janta Party announces its founding",
    copy: "Azad Janta Party (AJP) was officially founded on 3 October 2026 with a vision of empowerment and unity.",
    paragraphs: [
      "Azad Janta Party (AJP) was officially founded on 3 October 2026 with a vision of empowerment and unity. The foundation marks the beginning of the party’s public journey.",
      "AJP identifies economic empowerment, education reform, technological advancement and social unity as its priorities. The party says these themes express its vision for the work ahead.",
    ],
    number: "01",
  },
  {
    date: "THE ROAD AHEAD", category: "ELECTION READINESS", title: "AJP outlines its election-readiness focus",
    copy: "AJP is preparing for upcoming elections, focusing on its manifesto goals and community engagement.",
    paragraphs: [
      "Azad Janta Party is gearing up for the upcoming elections, with a focus on the goals set out in its manifesto and engagement with communities.",
      "The party’s stated focus is on preparing for the elections while bringing its manifesto goals and community engagement together in the work ahead.",
    ],
    number: "02",
  },
];

const leadershipDepartments = [
  { key: "defence", number: "01", title: "Defence Dept.", match: (text: string) => /defence/i.test(text) },
  { key: "it", number: "02", title: "IT Dept.", match: (text: string) => /\bit\b/i.test(text) },
  { key: "education", number: "03", title: "Education Dept.", match: (text: string) => /education/i.test(text) },
  { key: "sports", number: "04", title: "Sports Dept.", match: (text: string) => /sport/i.test(text) },
  { key: "peacemakers", number: "05", title: "Peacemakers", match: (text: string) => /peacemaker/i.test(text) },
];

type LeaderItem = {
  slug: string;
  number: string;
  name: string;
  role: string;
  bio: string;
  portfolio: string;
  photoUrl?: string;
};

function LeaderAvatar({ name, photoUrl, className = "" }: { name: string; photoUrl?: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = photoUrl?.trim() || "";
  useEffect(() => { setFailed(false); }, [src]);
  const showPhoto = Boolean(src && !failed);
  return (
    <span className={`leader-initial ${className}${showPhoto ? " has-photo" : ""}`.trim()} aria-hidden="true">
      {showPhoto ? <img className="leader-avatar-img" src={src} alt="" onError={() => setFailed(true)} /> : name.charAt(0)}
    </span>
  );
}

type InquiryStatus = { state: "sending" | "success" | "error"; message: string };

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaders, setLeaders] = useState<LeaderItem[]>(initialLeaders as LeaderItem[]);
  const [pressReleases, setPressReleases] = useState(initialPressReleases);
  const [announcements, setAnnouncements] = useState<Array<{id:number;title:string;message:string;linkUrl:string;linkLabel:string}>>([]);
  useEffect(() => {
    const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
    fetch(`${base}/api/public/content`)
      .then((response) => { if (!response.ok) throw new Error("Could not load AJP content"); return response.json(); })
      .then((data) => {
        if (Array.isArray(data.leaders)) setLeaders(data.leaders);
        if (Array.isArray(data.pressReleases)) setPressReleases(data.pressReleases);
        if (Array.isArray(data.announcements)) setAnnouncements(data.announcements);
      })
      .catch((error) => console.warn("Using bundled AJP content because the API is unavailable:", error));
  }, []);
  const [activeInquiry, setActiveInquiry] = useState<string | null>(null);
  const [inquiryStatus, setInquiryStatus] = useState<Record<string, InquiryStatus>>({});
  const closeMenu = () => setMenuOpen(false);

  const submitInquiry = async (event: FormEvent<HTMLFormElement>, formId: string) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const email = String(formData.get("email") ?? "");
    if (activeInquiry) return;

    setActiveInquiry(formId);
    setInquiryStatus((current) => ({
      ...current,
      [formId]: { state: "sending", message: "Sending your enquiry to the party…" },
    }));

    try {
      const details = Object.fromEntries([...formData.entries()]
        .filter(([key]) => !["name", "email", "_subject", "Consent to email processing"].includes(key)));
      const apiBase = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
      const response = await fetch(`${apiBase}/api/enquiries`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ type: formId, name: String(formData.get("name") ?? ""), email, details, consent: true, website: "" }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || "The server could not accept the enquiry.");
      setInquiryStatus((current) => ({
        ...current,
        [formId]: { state: "success", message: "Thank you. Your enquiry has been received by AJP and is available to its administrators for follow-up." },
      }));
      form.reset();
    } catch {
      const message = "We could not submit your enquiry. Please check your connection and try again, or email jantapartyazad@gmail.com.";
      setInquiryStatus((current) => ({
        ...current,
        [formId]: {
          state: "error",
          message,
        },
      }));
    } finally {
      setActiveInquiry(null);
    }
  };

  return (
    <main>
      {announcements.length > 0 && <div className="topline" aria-label="AJP announcements"><span>{announcements[0].title}</span><span className="topline-note">{announcements[0].message} {announcements[0].linkUrl && <a href={announcements[0].linkUrl}>{announcements[0].linkLabel || "Learn more"}</a>}</span></div>}
      <div className="topline">
        <span>Azad Janta Party <span className="topline-dot">/</span> AJP</span>
        <span className="topline-note"><span className="status-dot" /> An introduction to the party</span>
      </div>

      <header className="site-header">
        <a className="brand" href="#home" aria-label="Azad Janta Party home" onClick={closeMenu}>
          <img src={logo} alt="Azad Janta Party torch emblem" />
          <span className="brand-copy"><strong>AZAD JANTA PARTY</strong><small>THE PEOPLE. THE FUTURE.</small></span>
        </a>
        <button className="menu-toggle" type="button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav className={menuOpen ? "main-nav is-open" : "main-nav"} aria-label="Main navigation">
          {navigation.map((item, index) => (
            <a className={index === 0 ? "nav-link nav-link-active" : "nav-link"} href={item.href} key={item.href} onClick={closeMenu}>{item.label}</a>
          ))}
          <a className="nav-cta" href="#get-involved" onClick={closeMenu}>Get involved <ArrowUpRight size={15} strokeWidth={1.8} /></a>
        </nav>
      </header>

      <section className="hero" id="home" aria-labelledby="hero-heading">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> AN INTRODUCTION <span className="eyebrow-index">01 / 05</span></div>
          <h1 id="hero-heading">A new chapter<br />begins <em>here.</em></h1>
          <p className="hero-description">Introducing the <strong>Azad Janta Party</strong> — its beginnings, its people, and a vision for a more empowered, connected and united future.</p>
          <a className="text-link" href="#vision">Explore our vision <span className="round-arrow"><ArrowDown size={16} /></span></a>
          <div className="hero-index-note"><span>INDEPENDENCE OF THOUGHT</span><span className="index-rule" /><span>EST. 2026</span></div>
        </div>
        <div className="hero-art" aria-label="Azad Janta Party emblem">
          <div className="hero-art-frame">
            <div className="art-caption"><span>THE PARTY EMBLEM</span><span>01 — AJP</span></div>
            <div className="logo-mat"><img src={logo} alt="Azad Janta Party torch emblem and wordmark" /></div>
            <div className="art-bottom"><span className="tricolour-mark"><i /><i /><i /></span><span>A PEOPLE'S PARTY</span></div>
          </div>
          <div className="hero-art-stamp"><span>AJP<br />2026</span></div>
        </div>
        <div className="hero-side-label">AJP <span>—</span> THE BEGINNING</div>
      </section>

      <section className="quote-band" aria-label="Party quote">
        <div className="quote-mark">“</div>
        <div className="quote-content"><span className="section-kicker section-kicker-light">A THOUGHT TO CARRY FORWARD</span><blockquote>Money is a terrible master<br className="quote-break" /> but an excellent servant.</blockquote></div>
        <div className="quote-side-note">AJP <span>•</span> EST. 2026</div>
      </section>

      <section className="party-section section-wrap" id="party" aria-labelledby="party-heading">
        <div className="section-label"><span>01</span> <span className="section-label-rule" /> THE PARTY</div>
        <div className="party-layout">
          <div className="party-heading-wrap"><span className="section-kicker">OUR BEGINNINGS</span><h2 id="party-heading">A name.<br /><em>A beginning.</em></h2></div>
          <div className="party-copy">
            <p className="party-intro">The Azad Janta Party begins its journey on <strong>3 October 2026.</strong></p>
            <p>Founded with a vision of empowerment and unity, AJP brings together an emerging public voice and a commitment to shared progress. This is the first chapter of a story shaped by people, purpose and participation.</p>
            <div className="founding-card"><div className="founding-icon"><CalendarDays size={19} strokeWidth={1.6} /></div><div><span>FOUNDING DATE</span><strong>3 October 2026</strong></div><span className="founding-year">2026</span></div>
          </div>
        </div>
        <div className="party-bottom-rule"><span>AZAD JANTA PARTY</span><span>INDEPENDENCE · SERVICE · PEOPLE</span></div>
      </section>

      <section className="vision-section" id="vision" aria-labelledby="vision-heading">
        <div className="vision-visual">
          <img src={movementImage} alt="Azad Janta Party artwork showing a leader, citizens, the Indian tricolour and the party motto" />
          <div className="vision-image-caption"><span>THE PROMISE OF A SHARED FUTURE</span><span>AZAD JANTA PARTY · 2026</span></div>
        </div>
        <div className="vision-content">
          <div className="section-label"><span>02</span> <span className="section-label-rule" /> VISION & PRIORITIES</div>
          <span className="section-kicker">A FUTURE BUILT TOGETHER</span>
          <h2 id="vision-heading">Progress with<br /><em>people at heart.</em></h2>
          <p className="vision-lede">AJP’s vision centres on empowerment and unity. These four priorities set out the direction the party wants to work towards.</p>
          <div className="priority-list">
            {priorities.map((item) => {
              const Icon = item.icon;
              return (
                <article className={`priority-card priority-${item.tone}`} key={item.number}>
                  <span className="priority-number">{item.number}</span>
                  <span className="priority-icon"><Icon size={19} strokeWidth={1.6} /></span>
                  <div className="priority-copy"><h3>{item.title}</h3><strong>{item.phrase}</strong><p>{item.copy}</p></div>
                  <ArrowUpRight className="priority-arrow" size={16} aria-hidden="true" />
                </article>
              );
            })}
          </div>
          <p className="vision-disclaimer">An introductory statement of priorities, based on information provided by the party.</p>
        </div>
      </section>

      <section className="leadership-section" id="leadership" aria-labelledby="leadership-heading">
        <div className="leadership-inner">
          <div className="section-label section-label-light"><span>03</span> <span className="section-label-rule" /> LEADERSHIP</div>
          <div className="leadership-heading-row">
            <div><span className="section-kicker section-kicker-light">THE PEOPLE BEHIND AJP</span><h2 id="leadership-heading">Meet the<br /><em>leadership.</em></h2></div>
            <p className="leadership-intro">Led by the Party President and organized across five core departments.</p>
          </div>
          {(() => {
            const president =
              leaders.find((l) => /president/i.test(l.role) && !/vice/i.test(l.role)) ??
              leaders.find((l) => l.slug === "ritesh-azad");
            const remaining = leaders.filter((l) => l.slug !== president?.slug);
            const assignedSlugs = new Set<string>();
            const sections = leadershipDepartments.map((dept) => {
              const members = remaining.filter((l) => {
                const label = `${l.role || ""} ${l.portfolio || ""}`;
                if (dept.match(label)) {
                  assignedSlugs.add(l.slug);
                  return true;
                }
                return false;
              });
              return { ...dept, members };
            });
            const otherMembers = remaining.filter((l) => !assignedSlugs.has(l.slug));

            return (
              <>
                {president && (
                  <a className="president-card" href={`/leadership/${president.slug}`} aria-label={`View ${president.name}, ${president.role}`}>
                    <div className="president-card-left">
                      <LeaderAvatar name={president.name} photoUrl={president.photoUrl} className="president-initial" />
                      <div>
                        <span className="section-kicker section-kicker-light">PARTY PRESIDENT · {president.number}</span>
                        <h3>{president.name}</h3>
                        <span className="leader-role">{president.role}</span>
                      </div>
                    </div>
                    <span className="president-card-action">VIEW PROFILE <ArrowUpRight className="leader-arrow" size={17} strokeWidth={1.6} aria-hidden="true" /></span>
                  </a>
                )}

                <div className="dept-sections">
                  {sections.map((section) => (
                    <div className="dept-block" key={section.key}>
                      <div className="dept-header">
                        <div className="dept-title-wrap">
                          <span className="dept-number">{section.number}</span>
                          <h3>{section.title}</h3>
                        </div>
                        <span className="dept-count">{section.members.length} {section.members.length === 1 ? "MEMBER" : "MEMBERS"}</span>
                      </div>
                      <div className="dept-grid">
                        {section.members.map((leader, idx) => (
                          <a className="leader-row dept-member-row" href={`/leadership/${leader.slug}`} key={leader.slug} aria-label={`View ${leader.name}, ${section.title}`}>
                            <span className="leader-number">{String(idx + 1).padStart(2, "0")}</span>
                            <LeaderAvatar name={leader.name} photoUrl={leader.photoUrl} />
                            <span className="dept-member-info">
                              <strong>{leader.name}</strong>
                              <span className="leader-role">{leader.role}</span>
                            </span>
                            <ArrowUpRight className="leader-arrow" size={17} strokeWidth={1.6} aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    </div>
                  ))}
                  {otherMembers.length > 0 && (
                    <div className="dept-block">
                      <div className="dept-header">
                        <div className="dept-title-wrap">
                          <span className="dept-number">06</span>
                          <h3>Other Leadership</h3>
                        </div>
                        <span className="dept-count">{otherMembers.length} {otherMembers.length === 1 ? "MEMBER" : "MEMBERS"}</span>
                      </div>
                      <div className="dept-grid">
                        {otherMembers.map((leader, idx) => (
                          <a className="leader-row dept-member-row" href={`/leadership/${leader.slug}`} key={leader.slug} aria-label={`View ${leader.name}, ${leader.role}`}>
                            <span className="leader-number">{String(idx + 1).padStart(2, "0")}</span>
                            <span className="leader-initial" aria-hidden="true">{leader.name.charAt(0)}</span>
                            <span className="dept-member-info">
                              <strong>{leader.name}</strong>
                              <span className="leader-role">{leader.role}</span>
                            </span>
                            <ArrowUpRight className="leader-arrow" size={17} strokeWidth={1.6} aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            );
          })()}
          <div className="leadership-footnote"><span>{leaders.length}</span> OFFICE HOLDERS ACROSS 5 DEPARTMENTS <span className="footnote-rule" /> AZAD JANTA PARTY</div>
        </div>
      </section>

      <section className="news-section section-wrap" id="press" aria-labelledby="press-heading">
        <div className="section-label"><span>04</span> <span className="section-label-rule" /> PRESS RELEASES</div>
        <div className="news-heading-row"><div><span className="section-kicker">OFFICIAL AJP ANNOUNCEMENTS</span><h2 id="press-heading">Press releases<br /><em>&amp; updates.</em></h2></div><p>Statements on the party’s founding and its election-readiness focus.</p></div>
        <div className="news-list">
          {pressReleases.map((item) => (
            <article className="news-card press-release-card" key={item.number}>
              <div className="news-card-top"><span>PRESS RELEASE · {item.category}</span><span>PR {item.number}</span></div>
              <div className="news-card-body">
                {item.dateTime ? <time dateTime={item.dateTime}>{item.date}</time> : <span className="press-release-dateline">{item.date}</span>}
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
                <details className="press-release-details">
                  <summary>Read full release</summary>
                  <div className="press-release-copy">{item.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
                </details>
              </div>
              <span className="news-card-accent" aria-hidden="true" />
            </article>
          ))}
        </div>
        <div className="press-contact-row"><span><Mail size={15} /> For press and media enquiries</span><a href="mailto:jantapartyazad@gmail.com?subject=Press%20enquiry%20-%20AJP">Email AJP <ArrowUpRight size={15} /></a></div>
      </section>

      <section className="get-involved-section section-wrap" id="get-involved" aria-labelledby="get-involved-heading">
        <div className="section-label"><span>05</span> <span className="section-label-rule" /> TAKE PART</div>
        <div className="involved-heading-row">
          <div><span className="section-kicker">GET INVOLVED WITH AJP</span><h2 id="get-involved-heading">Make your<br /><em>voice count.</em></h2></div>
          <p>Choose how you would like to connect. Submit a form and your enquiry will be securely recorded for the party administrators to review.</p>
        </div>
        <div className="involved-grid">
          <article className="involved-card">
            <div className="involved-card-heading"><span className="involved-icon"><HeartHandshake size={20} /></span><span className="section-kicker">LEND A HAND</span></div>
            <h3>Volunteer with AJP</h3>
            <p>Share your interest in supporting outreach, events, communications or other party activities.</p>
            <form className="involved-form" onSubmit={(event) => submitInquiry(event, "volunteer")}>
              <input type="hidden" name="_subject" value="AJP volunteer enquiry" />
              <label>Full name<input name="name" autoComplete="name" required /></label>
              <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
              <label>Area of interest<select name="Area of interest" defaultValue="Community outreach"><option>Community outreach</option><option>Events and local activities</option><option>Digital and social media</option><option>Research and communications</option><option>Other / open to helping</option></select></label>
              <label className="involved-consent"><input type="checkbox" name="Consent to email processing" value="Agreed" required /> I consent to AJP collecting these details to respond to my enquiry.</label>
              <button type="submit" className="involved-submit" disabled={activeInquiry === "volunteer"}>{activeInquiry === "volunteer" ? "Sending…" : "Send volunteer enquiry"} <ArrowUpRight size={15} /></button>
              {inquiryStatus.volunteer && <p className={`form-submit-message is-${inquiryStatus.volunteer.state}`} role="status" aria-live="polite">{inquiryStatus.volunteer.message}</p>}
            </form>
          </article>

          <article className="involved-card">
            <div className="involved-card-heading"><span className="involved-icon involved-icon-green"><Users size={20} /></span><span className="section-kicker">STAND WITH AJP</span></div>
            <h3>Become a member</h3>
            <p>Send a membership enquiry. The party can reply with any official joining process and next steps.</p>
            <form className="involved-form" onSubmit={(event) => submitInquiry(event, "membership")}>
              <input type="hidden" name="_subject" value="AJP membership enquiry" />
              <label>Full name<input name="name" autoComplete="name" required /></label>
              <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
              <label>City or district <span className="field-optional">OPTIONAL</span><input name="City or district" autoComplete="address-level2" /></label>
              <label className="involved-consent"><input type="checkbox" name="Consent to email processing" value="Agreed" required /> I consent to AJP collecting these details to respond to my enquiry.</label>
              <button type="submit" className="involved-submit" disabled={activeInquiry === "membership"}>{activeInquiry === "membership" ? "Sending…" : "Send membership enquiry"} <ArrowUpRight size={15} /></button>
              {inquiryStatus.membership && <p className={`form-submit-message is-${inquiryStatus.membership.state}`} role="status" aria-live="polite">{inquiryStatus.membership.message}</p>}
            </form>
          </article>

          <article className="involved-card involved-card-donation">
            <div className="involved-card-heading"><span className="involved-icon involved-icon-saffron"><Banknote size={20} /></span><span className="section-kicker">SUPPORT THE WORK</span></div>
            <h3>Donation enquiry</h3>
            <p>Ask the party about supporting its work and request official contribution information.</p>
            <form className="involved-form" onSubmit={(event) => submitInquiry(event, "donation")}>
              <input type="hidden" name="_subject" value="AJP donation information request" />
              <label>Full name<input name="name" autoComplete="name" required /></label>
              <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
              <label>Amount you would like information about (INR) <span className="field-optional">OPTIONAL</span><input name="Amount of interest (INR)" type="number" min="1" step="1" inputMode="numeric" placeholder="Leave blank if undecided" /></label>
              <label className="involved-consent"><input type="checkbox" name="Consent to email processing" value="Agreed" required /> I consent to AJP collecting these details to respond to my enquiry.</label>
              <button type="submit" className="involved-submit" disabled={activeInquiry === "donation"}>{activeInquiry === "donation" ? "Sending…" : "Send donation enquiry"} <ArrowUpRight size={15} /></button>
              {inquiryStatus.donation && <p className={`form-submit-message is-${inquiryStatus.donation.state}`} role="status" aria-live="polite">{inquiryStatus.donation.message}</p>}
            </form>
            <p className="donation-safety-note">This is an enquiry only—not a payment. No card or bank details are requested or collected here. The party can share its official contribution process by email.</p>
          </article>
        </div>
        <p className="involved-email-note"><Mail size={15} /> Your enquiry is stored in the AJP website database and is visible to authorized party administrators for follow-up. Please submit only information you consent to share with AJP.</p>
      </section>

      <section className="contact-section" id="contact" aria-labelledby="contact-heading">
        <div className="contact-decoration" aria-hidden="true"><span /><span /><span /></div>
        <div className="contact-inner">
          <div className="section-label section-label-light"><span>05</span> <span className="section-label-rule" /> CONTACT AJP</div>
          <div className="contact-layout">
            <div><span className="section-kicker section-kicker-light">STAY IN TOUCH</span><h2 id="contact-heading">Let’s build<br /><em>what comes next.</em></h2><p>For enquiries, updates or to connect with the party, reach AJP through the official contact channels below.</p></div>
            <div className="contact-links">
              <a className="contact-link" href="mailto:jantapartyazad@gmail.com"><span className="contact-link-icon"><Mail size={19} /></span><span><small>EMAIL THE PARTY</small><strong>jantapartyazad@gmail.com</strong></span><ArrowUpRight size={17} /></a>
              <a className="contact-link" href="https://www.instagram.com/azad_janta.party/" target="_blank" rel="noreferrer"><span className="contact-link-icon instagram-glyph">◎</span><span><small>FOLLOW ON INSTAGRAM</small><strong>@azad_janta.party</strong></span><ArrowUpRight size={17} /></a>
              <div className="contact-note"><Cpu size={16} /> Follow AJP for party news and announcements. Official channels are provided by the party.</div>
            </div>
          </div>
        </div>
      </section>

      <footer className="site-footer" id="site-footer">
        <a className="footer-brand" href="#home"><img src={logo} alt="" /><span>AZAD JANTA PARTY<small>AJP · EST. 3 OCTOBER 2026</small></span></a>
        <p className="footer-quote">“Money is a terrible master but an excellent servant.”</p>
        <a className="back-to-top" href="#home">BACK TO TOP <span>↑</span></a>
        <div className="footer-bottom"><span>© 2026 AZAD JANTA PARTY</span><a href="mailto:jantapartyazad@gmail.com">JANTAPARTYAZAD@GMAIL.COM</a><span>MADE TO GROW WITH THE PEOPLE</span></div>
      </footer>
    </main>
  );
}
