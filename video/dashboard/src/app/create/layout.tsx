import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CREATE — MathBits",
  description:
    "One-click CREATE: myth, quiz, or surprising number · Voice + Music · Valid artifacts · M8.8 quality gate · zero configuration.",
};

export default function CreateLayout({ children }: { children: React.ReactNode }) {
  return children;
}
