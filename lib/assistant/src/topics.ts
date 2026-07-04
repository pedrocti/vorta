export type TopicKey =
  | "why-no-fiat"
  | "how-to-deposit"
  | "what-is-trc20"
  | "kyc-walkthrough"
  | "2fa-setup"
  | "spot-a-scam"
  | "p2p-buying-guide";

const TOPICS: Record<TopicKey, string> = {
  "why-no-fiat":
    "Hi. You're here because you wanted to deposit fiat, and Vorta only takes crypto. Want me to explain the thinking behind that, or jump straight to how to buy USDT on a P2P exchange so you can deposit?",
  "how-to-deposit":
    "Happy to walk you through a deposit. The short version: pick an asset, get an address with a QR code, send from your external wallet, then click 'I've sent it' so an admin can confirm. Want me to go deeper on any of those steps, or are you ready to start?",
  "what-is-trc20":
    "TRC20 is USDT running on the Tron blockchain — currently the cheapest and fastest network to move USDT. Want me to explain what that means in practice, or go straight to how to send USDT on TRC20 to your Vorta address?",
  "kyc-walkthrough":
    "KYC on Vorta currently means uploading four documents: ID front, ID back, proof of address, and a selfie. Want me to walk you through what each one needs to look like, or are you ready to start?",
  "2fa-setup":
    "Setting up 2FA on Vorta takes about two minutes — scan a QR code with an authenticator app, enter the 6-digit code, save your backup codes. Want me to walk you through it, or do you have a specific question?",
  "spot-a-scam":
    "Good instinct. The most common crypto scams target P2P trades, fake support DMs, and 'recovery' offers. Want me to go through the patterns to recognize, or describe something specific that's worrying you?",
  "p2p-buying-guide":
    "Buying USDT on P2P is the standard way to fund a Vorta account from NGN, USD, or GBP. Want me to walk through it step by step, or do you already know the basics and have a specific question?",
};

export function isKnownTopic(topic: string): topic is TopicKey {
  return topic in TOPICS;
}

export const TOPIC_OPENERS: Readonly<Record<TopicKey, string>> = TOPICS;
