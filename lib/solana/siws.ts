export function signInMessage(input: { domain: string; wallet: string; nonce: string; issuedAt: string; uri: string; chain: string }): string {
  return [
    `${input.domain} wants you to sign in with your Solana account:`,
    input.wallet,
    "",
    "Sign in to Candle Story.",
    "",
    `URI: ${input.uri}`,
    "Version: 1",
    `Chain: ${input.chain}`,
    `Nonce: ${input.nonce}`,
    `Issued At: ${input.issuedAt}`,
  ].join("\n");
}
