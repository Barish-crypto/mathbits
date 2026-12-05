export default function Home() {
  return (
    <main className="min-h-screen bg-gray-900 text-white p-8">
      <h1 className="text-3xl font-bold mb-6">AI Reel Factory</h1>
      <p className="text-gray-400 mb-8">Personal AI Video Studio — 100 videos/day target</p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Videos", value: "0", color: "bg-blue-600" },
          { label: "In Progress", value: "0", color: "bg-yellow-600" },
          { label: "Completed", value: "0", color: "bg-green-600" },
          { label: "Failed", value: "0", color: "bg-red-600" },
        ].map((stat) => (
          <div key={stat.label} className={`${stat.color} rounded-lg p-4`}>
            <div className="text-sm opacity-80">{stat.label}</div>
            <div className="text-2xl font-bold">{stat.value}</div>
          </div>
        ))}
      </div>
      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <a href="/create" className="bg-blue-600 hover:bg-blue-700 rounded-lg p-4 text-center font-medium">
          Create New Video
        </a>
        <a href="/jobs" className="bg-gray-700 hover:bg-gray-600 rounded-lg p-4 text-center font-medium">
          View Jobs
        </a>
      </div>
    </main>
  );
}
