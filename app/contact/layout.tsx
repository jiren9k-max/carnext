import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Kontakt",
  description: "Pozovite CarNext Sarajevo, pišite na WhatsApp ili Viber, ili nas posjetite na adresi Kasindolska 58, Ilidža.",
}

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children
}
