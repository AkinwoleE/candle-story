export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <p className="font-mono text-xs tracking-[0.22em] text-gold uppercase">Analytics desk</p>
      <h1 className="mt-4 font-serif text-6xl leading-none text-ink">Candle Story</h1>
      <p className="mt-6 max-w-xl text-lg text-muted">
        A one-page story of a crypto move, for creators and analysts. The desk is being set.
      </p>
      <p className="mt-10 font-mono text-xs tracking-wide text-faint">Data by CoinGecko</p>
    </main>
  );
}
