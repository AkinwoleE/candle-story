import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";

const FEATURES = [
  {
    title: "Search a token",
    copy: "Type a name, a symbol, a Solana mint, or a CoinGecko id. Pick 24 hours, 7 days, 30 days, or your own dates.",
    image: "/mascot/spark-point.png",
    alt: "Spark pointing at the search",
  },
  {
    title: "Play the chart",
    copy: "The tape marks the biggest candles and the start of the slide. Press play, or scrub to a turn.",
    image: "/mascot/spark-think.png",
    alt: "Spark thinking beside the chart",
  },
  {
    title: "Meet the whale board",
    copy: "On Solana, the largest net sellers in the hours around the move show up with a size tier and a Solscan link.",
    image: "/mascot/spark-shocked.png",
    alt: "Spark looking surprised",
  },
  {
    title: "Open the clues",
    copy: "Headlines from around the same time. They sit beside the price. They are not a cause.",
    image: "/mascot/spark-peek.png",
    alt: "Spark peeking in",
  },
  {
    title: "See what moved with it",
    copy: "Compare the token with its CoinGecko baskets and a benchmark. Same direction, or a solo print.",
    image: "/mascot/spark-point.png",
    alt: "Spark pointing at the comparison",
  },
  {
    title: "Export the story",
    copy: "Cards at 1080 and 1200×675, plus a 16:9 or 9:16 video. Every file says Data by CoinGecko.",
    image: "/mascot/spark-celebrate.png",
    alt: "Spark celebrating an export",
  },
];

export function LandingPage() {
  return (
    <div className="mx-auto max-w-6xl px-3 pb-20 pt-4 sm:px-6">
      <header className="pill-nav sticky top-3 z-30 flex items-center justify-between gap-1.5 px-2 py-1.5 sm:gap-3 sm:px-3 sm:py-2">
        <Link href="/" className="flex shrink-0 items-center gap-1.5 font-serif text-base whitespace-nowrap sm:gap-2 sm:text-lg">
          <img src="/logo/logo-icon.svg" alt="" className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
          Candle Story
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-muted md:flex">
          <a href="#features">Features</a>
          <a href="#spark">Spark</a>
          <a href="#export">Export</a>
        </nav>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <Link href="/app" aria-label="Analytics Dashboard" className="cta px-3! py-2! text-sm leading-none whitespace-nowrap sm:px-[1.15rem]! sm:py-[0.7rem]! sm:text-base">
            <span className="sm:hidden">Dashboards</span>
            <span className="hidden sm:inline">Analytics Dashboard</span>
          </Link>
        </div>
      </header>

      <section className="mt-10 grid items-center gap-8 md:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="font-mono text-xs tracking-[0.22em] text-lavender uppercase">A desk for the move</p>
          <h1 className="mt-3 font-serif text-5xl leading-none text-ink sm:text-7xl">Every candle has a story. Spark helps you read it.</h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Search a token and a window. Get the price path, the wallets that sold, and the headlines from around the same time, ready to post.
          </p>
          <Link href="/app" className="cta mt-6 inline-block">
            Analytics Dashboard
          </Link>
        </div>
        <div className="soft-card flex items-end justify-center bg-paper-2 p-6">
          <img src="/mascot/spark-wave.png" alt="Spark the purple gecko waving hello" className="spark-outline h-80 w-auto object-contain sm:h-[28rem]" />
        </div>
      </section>

      <section id="features" className="mt-16 grid gap-5 md:grid-cols-2">
        {FEATURES.map((feature) => (
          <article key={feature.title} id={feature.title === "Export the story" ? "export" : undefined} className="soft-card grid gap-4 p-5 sm:grid-cols-[1fr_140px] sm:items-center">
            <div>
              <h2 className="font-serif text-3xl">{feature.title}</h2>
              <p className="mt-2 text-muted">{feature.copy}</p>
            </div>
            <img src={feature.image} alt={feature.alt} className="spark-outline mx-auto h-36 w-auto object-contain" />
          </article>
        ))}
      </section>

      <section id="spark" className="soft-card mt-16 grid items-center gap-6 p-6 md:grid-cols-[220px_1fr]">
        <img src="/mascot/spark-portrait.png" alt="Portrait of Spark" className="spark-outline mx-auto h-56 w-auto object-contain" />
        <div>
          <p className="font-mono text-xs tracking-[0.2em] text-lavender uppercase">Spark card</p>
          <h2 className="mt-2 font-serif text-4xl">Spark</h2>
          <p className="mt-2 text-lg text-muted">Your guide. A purple gecko with red star antennae. He pops in to explain the score, the tape, the whale board, and the clues, then stays still so you can read.</p>
        </div>
      </section>

      <section className="soft-card mt-16 bg-paper-2 px-6 py-12 text-center">
        <h2 className="font-serif text-4xl sm:text-6xl">Open the dashboard.</h2>
        <p className="mx-auto mt-3 max-w-lg text-muted">Search any token and get the story of its move in seconds. Powered by CoinGecko data.</p>
        <Link href="/app" className="cta mt-6 inline-block">
          Analytics Dashboard
        </Link>
      </section>

      <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 text-sm text-faint">
        <p>Data by CoinGecko</p>
        <p>Candle Story · MIT</p>
      </footer>
    </div>
  );
}
