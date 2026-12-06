import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Reel Factory",
  description: "Personal AI Video Studio",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-900 text-white min-h-screen">
        <nav className="bg-gray-800 border-b border-gray-700 sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-8">
              <a href="/" className="text-xl font-bold text-white">AI Reel Factory</a>
              <div className="hidden md:flex gap-6">
                <a href="/" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Dashboard</a>
                <a href="/create" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Create Video</a>
                <a href="/jobs" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Jobs</a>
                <a href="/rendering" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Rendering</a>
                <a href="/virtual-studio" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Virtual Studio</a>
                <a href="/qa" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">QA</a>
                <a href="/visual" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Visual</a>
                <a href="/audio" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Audio</a>
                <a href="/content" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Content</a>
                <a href="/prompts" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Prompts</a>
                <a href="/analysis" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Analysis</a>
                <a href="/publishing" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Publishing</a>
                <a href="/analytics" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Analytics</a>
                <a href="/settings" className="text-gray-300 hover:text-white px-3 py-2 rounded-lg">Settings</a>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-400">v0.1.0</span>
            </div>
          </div>
        </nav>
        <main className="max-w-7xl mx-auto px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
