import { CurrencyBtc, Bank, Money, GlobeHemisphereWest, DeviceMobile, type Icon } from "@phosphor-icons/react";

// Destination types the transfer API understands (routes/transfers.ts).
export type ExternalDest = "BANK_WIRE" | "ACH" | "SEPA_INTERNATIONAL" | "ONLINE_PAYMENT";

export type WithdrawMethod = {
  slug: string; title: string; sub: string; icon: Icon; href: string;
  /** Set for methods that go through the transfer flow; crypto keeps its own flow. */
  dest?: ExternalDest;
};

export const WITHDRAW_METHODS: WithdrawMethod[] = [
  { slug: "crypto", title: "Crypto wallet", sub: "Send USDT or BTC to your own wallet", icon: CurrencyBtc, href: "/withdraw/crypto" },
  { slug: "bank-wire", title: "Bank wire", sub: "Domestic or international bank account", icon: Bank, href: "/withdraw/bank-wire", dest: "BANK_WIRE" },
  { slug: "ach", title: "ACH transfer", sub: "US bank account", icon: Money, href: "/withdraw/ach", dest: "ACH" },
  { slug: "sepa", title: "SEPA / SWIFT", sub: "European IBAN or worldwide SWIFT", icon: GlobeHemisphereWest, href: "/withdraw/sepa", dest: "SEPA_INTERNATIONAL" },
  { slug: "online", title: "Online wallet", sub: "PayPal, Wise, Revolut and more", icon: DeviceMobile, href: "/withdraw/online", dest: "ONLINE_PAYMENT" },
];

export const methodBySlug = (slug: string) => WITHDRAW_METHODS.find((m) => m.slug === slug);
export const methodByDest = (dest: string) => WITHDRAW_METHODS.find((m) => m.dest === dest);
