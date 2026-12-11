import type { Metadata } from "next";
import { PitchDeck } from "@/components/PitchDeck";

export const metadata: Metadata = {
  title: "AVI Realty · Thuyết trình mở đầu",
  description: "Thuyết trình mở đầu demo Giám sát truyền thông",
};

/** Lightweight HTML slide deck replacing the opening PDF. */
export default function PitchPage() {
  return <PitchDeck />;
}
